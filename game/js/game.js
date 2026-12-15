/* Twinlight Harbor — spot-the-difference game logic.
   Two near-identical procedural pictures side by side; click (or keyboard-pick)
   every planted difference. Four scenes, hints, a magnifier lens, scoring,
   stars, synthesized sound — all offline, no assets, no network. */
(function () {
  'use strict';
  var Art = window.TwinArt, W = Art.W, H = Art.H;
  var $ = function (id) { return document.getElementById(id); };
  var canvases = [$('canvasLeft'), $('canvasRight')];
  var ctxs = canvases.map(function (cv) { return cv.getContext('2d'); });
  var params = new URLSearchParams(location.search);

  var state = {
    screen: 'title',          /* title | playing | paused | help | complete | final */
    scene: 0,
    found: {},                /* diffIndex -> found-at timestamp (s) */
    foundCount: 0,
    score: 0, sceneScore: 0,
    mistakes: 0, sceneMistakes: 0,
    hintsLeft: 3, hintsUsed: 0,
    elapsed: 0, timePenalty: 0, lastTick: null,
    lens: false, lensPanel: 1, lensX: 300, lensY: 260, mouseIn: false,
    cursor: { panel: 0, x: 300, y: 260, visible: false },
    hintIdx: -1, hintUntil: 0,
    wrong: [],                /* {panel,x,y,at} */
    confetti: [],
    stars: [0, 0, 0, 0], best: 0,
    muted: false, streak: 0,
    frozenT: params.has('t') ? parseFloat(params.get('t')) : null
  };
  try { state.best = parseInt(localStorage.getItem('twinlight-best') || '0', 10) || 0; } catch (e) { /* offline file play */ }

  /* ---------- synthesized sound (WebAudio, no files) ---------- */
  var audioCtx = null;
  function tone(freq, at, dur, type, gain) {
    if (state.muted) return;
    try {
      if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
      if (audioCtx.state === 'suspended') audioCtx.resume();
      var o = audioCtx.createOscillator(), g = audioCtx.createGain();
      var start = audioCtx.currentTime + at;
      o.type = type || 'sine'; o.frequency.setValueAtTime(freq, start);
      g.gain.setValueAtTime(0.0001, start);
      g.gain.exponentialRampToValueAtTime(gain || 0.16, start + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, start + dur);
      o.connect(g); g.connect(audioCtx.destination);
      o.start(start); o.stop(start + dur + 0.05);
    } catch (e) { /* sound is decoration; never break play */ }
  }
  var sfx = {
    found: function () { tone(880, 0, 0.18, 'sine', 0.18); tone(1174, 0.09, 0.22, 'sine', 0.18); tone(1568, 0.18, 0.3, 'triangle', 0.14); },
    wrong: function () { tone(196, 0, 0.22, 'sawtooth', 0.07); tone(147, 0.08, 0.26, 'sawtooth', 0.07); },
    hint: function () { tone(1318, 0, 0.16, 'triangle', 0.14); tone(1760, 0.12, 0.24, 'triangle', 0.12); },
    click: function () { tone(660, 0, 0.07, 'triangle', 0.08); },
    complete: function () { [523, 659, 784, 1046, 1318].forEach(function (f, i) { tone(f, i * 0.13, 0.34, 'triangle', 0.16); }); }
  };

  /* ---------- offscreen renders for the magnifier lens ---------- */
  var lensCache = [null, null];
  function refreshLensCache() {
    lensCache = [0, 1].map(function (variant) {
      var cv = document.createElement('canvas');
      cv.width = W * 2; cv.height = H * 2;
      var cx = cv.getContext('2d'); cx.scale(2, 2);
      Art.drawScene(cx, state.scene, variant, 1.25);
      return cv;
    });
  }

  /* ---------- HUD ---------- */
  function scene() { return Art.SCENES[state.scene]; }
  function totalDiffs() { return scene().diffs.length; }
  function leftCount() { return totalDiffs() - state.foundCount; }
  function fmtTime(sec) {
    sec = Math.max(0, Math.floor(sec));
    return Math.floor(sec / 60) + ':' + ('0' + (sec % 60)).slice(-2);
  }
  function updateHud() {
    $('sceneName').textContent = scene().name;
    $('leftCount').textContent = leftCount();
    $('dividerBadge').textContent = leftCount();
    $('foundCount').textContent = state.foundCount + ' / ' + totalDiffs();
    $('scoreCount').textContent = state.score;
    $('timeCount').textContent = fmtTime(state.elapsed + state.timePenalty);
    $('mistakeCount').textContent = state.mistakes;
    $('hintCount').textContent = state.hintsLeft;
    $('hintBtn').disabled = state.hintsLeft <= 0 || state.screen !== 'playing';
    $('lensBtn').setAttribute('aria-pressed', state.lens ? 'true' : 'false');
    $('muteBtn').setAttribute('aria-pressed', state.muted ? 'true' : 'false');
    $('muteBtn').textContent = state.muted ? 'Muted' : 'Sound';
    $('sceneProgress').textContent = 'Scene ' + (state.scene + 1) + ' of ' + Art.SCENES.length;
    var pips = $('pips');
    if (pips.childElementCount !== totalDiffs()) {
      pips.innerHTML = '';
      for (var i = 0; i < totalDiffs(); i++) {
        var d = document.createElement('span'); d.className = 'pip'; pips.appendChild(d);
      }
    }
    for (var j = 0; j < pips.children.length; j++) {
      pips.children[j].className = 'pip' + (state.found[j] !== undefined ? ' on' : '');
    }
  }
  var toastTimer = null;
  function toast(msg) {
    if (params.has('shot')) return; /* clean deterministic screenshots */
    var el = $('toast'); el.textContent = msg; el.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { el.classList.remove('show'); }, 2600);
  }

  /* ---------- scene flow ---------- */
  function startScene(index, keepScore) {
    state.scene = Math.max(0, Math.min(Art.SCENES.length - 1, index));
    state.found = {}; state.foundCount = 0;
    state.sceneScore = 0; state.sceneMistakes = 0;
    state.hintsLeft = 3; state.hintsUsed = 0;
    state.elapsed = 0; state.timePenalty = 0; state.lastTick = null;
    state.hintIdx = -1; state.wrong = []; state.confetti = []; state.streak = 0;
    state.cursor = { panel: 0, x: 300, y: 260, visible: false };
    if (!keepScore) { state.score = 0; state.mistakes = 0; }
    state.screen = 'playing';
    hideOverlay(); refreshLensCache(); updateHud();
    toast(scene().name + ' — find ' + totalDiffs() + ' differences!');
  }
  function starsForScene() {
    var s = 3;
    if (state.sceneMistakes >= 3 || state.hintsUsed >= 2) s = 2;
    if (state.sceneMistakes >= 6 || state.hintsUsed >= 3) s = 1;
    if (state.elapsed + state.timePenalty > scene().par * 1.8 && s > 1) s -= 1;
    return Math.max(1, s);
  }
  function completeScene() {
    var bonus = Math.max(0, Math.round((scene().par - (state.elapsed + state.timePenalty)) * 2));
    state.score += bonus; state.sceneScore += bonus;
    state.stars[state.scene] = Math.max(state.stars[state.scene], starsForScene());
    state.screen = state.scene === Art.SCENES.length - 1 ? 'final' : 'complete';
    sfx.complete(); launchConfetti();
    if (state.score > state.best) {
      state.best = state.score;
      try { localStorage.setItem('twinlight-best', String(state.best)); } catch (e) { /* ignore */ }
    }
    updateHud();
    setTimeout(function () {
      if (state.screen === 'complete' || state.screen === 'final') showComplete(bonus);
    }, params.has('shot') ? 0 : 1100);
  }
  function launchConfetti() {
    var colors = ['#ffd76a', '#e86a92', '#2a9d8f', '#5b8dd9', '#f58a3c'];
    for (var i = 0; i < 130; i++) {
      state.confetti.push({
        panel: i % 2, x: Math.random() * W, y: -20 - Math.random() * 180,
        vx: (Math.random() - 0.5) * 36, vy: 90 + Math.random() * 130,
        r: 3 + Math.random() * 5, rot: Math.random() * 6.28, vr: (Math.random() - 0.5) * 7,
        color: colors[i % colors.length]
      });
    }
  }

  /* ---------- picking ---------- */
  function nowSec() { return performance.now() / 1000; }
  function pick(panel, x, y) {
    if (state.screen !== 'playing') return false;
    var diffs = scene().diffs, best = -1, bestDist = 1e9;
    for (var i = 0; i < diffs.length; i++) {
      if (state.found[i] !== undefined) continue;
      var d = Math.hypot(x - diffs[i].x, y - diffs[i].y);
      if (d <= diffs[i].r + 8 && d < bestDist) { best = i; bestDist = d; }
    }
    if (best >= 0) {
      state.found[best] = nowSec(); state.foundCount++;
      state.streak++;
      var pts = 100 + Math.min(50, (state.streak - 1) * 10);
      state.score += pts; state.sceneScore += pts;
      if (state.hintIdx === best) state.hintIdx = -1;
      sfx.found();
      toast('Found it — ' + diffs[best].label + '  (+' + pts + ')');
      updateHud();
      if (state.foundCount >= totalDiffs()) completeScene();
      return true;
    }
    state.mistakes++; state.sceneMistakes++; state.streak = 0;
    state.score = Math.max(0, state.score - 25);
    state.timePenalty += 5;
    state.wrong.push({ panel: panel, x: x, y: y, at: nowSec() });
    var fig = panel === 0 ? $('panelLeft') : $('panelRight');
    fig.classList.remove('shake'); void fig.offsetWidth; fig.classList.add('shake');
    sfx.wrong();
    toast('Not there — −25 points, +5 seconds. ' + leftCount() + ' still hiding.');
    updateHud();
    return false;
  }
  function useHint() {
    if (state.screen !== 'playing' || state.hintsLeft <= 0) return;
    var open = [];
    scene().diffs.forEach(function (d, i) { if (state.found[i] === undefined) open.push(i); });
    if (!open.length) return;
    state.hintIdx = open[(Math.random() * open.length) | 0];
    state.hintUntil = nowSec() + 3.2;
    state.hintsLeft--; state.hintsUsed++;
    state.score = Math.max(0, state.score - 50);
    sfx.hint(); toast('Hint: watch the pulsing ring… (−50)');
    updateHud();
  }

  /* ---------- overlays ---------- */
  function showOverlay(html) {
    $('overlayCard').innerHTML = html;
    $('overlay').classList.add('show');
  }
  function hideOverlay() { $('overlay').classList.remove('show'); }
  function starRow(n) {
    var s = '';
    for (var i = 0; i < 3; i++) s += '<span class="' + (i < n ? '' : 'off') + '">★</span>';
    return '<div class="big-stars">' + s + '</div>';
  }
  function galleryHtml() {
    return '<div class="gallery">' + Art.SCENES.map(function (sc, i) {
      var stars = state.stars[i] ? '<div class="stars">' + '★★★'.slice(0, state.stars[i]) + '</div>' : '';
      return '<div class="scene-card" data-scene="' + i + '" role="button" tabindex="0">' +
        '<canvas width="300" height="260" data-thumb="' + i + '"></canvas>' +
        '<b>' + (i + 1) + '. ' + sc.name + '</b><span>' + sc.diffs.length + ' differences</span>' + stars + '</div>';
    }).join('') + '</div>';
  }
  function paintThumbs() {
    document.querySelectorAll('canvas[data-thumb]').forEach(function (cv) {
      var cx = cv.getContext('2d'); cx.save(); cx.scale(0.5, 0.5);
      Art.drawScene(cx, parseInt(cv.getAttribute('data-thumb'), 10), 0, 1.25);
      cx.restore();
    });
    document.querySelectorAll('.scene-card').forEach(function (card) {
      var go = function () { sfx.click(); startScene(parseInt(card.getAttribute('data-scene'), 10), false); };
      card.addEventListener('click', go);
      card.addEventListener('keydown', function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); go(); } });
    });
  }
  function showTitle() {
    state.screen = 'title';
    showOverlay(
      '<h2>Twinlight Harbor</h2>' +
      '<p class="tagline">Two pictures, side by side — nearly identical. <b>Spot every difference</b> hiding between the original and its twin.</p>' +
      galleryHtml() +
      '<div class="row"><button class="primary" id="playBtn" type="button">▶ Play scene 1</button>' +
      '<button class="ghost" id="howBtn" type="button">How to play</button></div>' +
      '<p style="margin-top:12px;font-size:13.5px">Mouse or keyboard · 3 hints per scene · magnifier lens · wrong clicks cost points and time' +
      (state.best ? ' · Best score: <b>' + state.best + '</b>' : '') + '</p>'
    );
    paintThumbs();
    $('playBtn').addEventListener('click', function () { sfx.click(); startScene(0, false); });
    $('howBtn').addEventListener('click', function () { sfx.click(); showHelp('title'); });
    updateHud();
  }
  function showHelp(backTo) {
    var was = state.screen;
    state.screen = 'help';
    showOverlay(
      '<h2>How to play</h2>' +
      '<p>Each scene shows an <b>ORIGINAL</b> picture and its <b>TWIN</b>. ' +
      'The twin hides <b>8 differences</b>: things missing, recoloured, moved or changed. ' +
      'The big counter always shows how many are <b>LEFT</b>.</p>' +
      '<div class="help-grid">' +
      '<div><b>Mouse</b> — click a difference in either picture. A gold ring marks it in both.</div>' +
      '<div><b>Keyboard</b> — <kbd>←↑↓→</kbd> move the crosshair, <kbd>Enter</kbd> picks, <kbd>Tab</kbd> switches picture.</div>' +
      '<div><b>Hint</b> (<kbd>H</kbd>) — a pulsing ring circles one hiding difference. 3 per scene, −50 pts.</div>' +
      '<div><b>Lens</b> (<kbd>M</kbd>) — magnifier follows your mouse for close inspection.</div>' +
      '<div><b>Wrong click</b> — −25 points and +5 seconds. Look before you leap!</div>' +
      '<div><b>Stars</b> — finish fast with few mistakes and hints to earn ★★★ per scene.</div>' +
      '</div>' +
      '<div class="row"><button class="primary" id="backBtn" type="button">' +
      (backTo === 'title' ? 'Back to scenes' : 'Back to the hunt') + '</button></div>'
    );
    $('backBtn').addEventListener('click', function () {
      sfx.click();
      if (backTo === 'title') showTitle();
      else { state.screen = was === 'help' ? 'playing' : was; hideOverlay(); updateHud(); }
    });
    updateHud();
  }
  function showPause() {
    if (state.screen !== 'playing') return;
    state.screen = 'paused';
    showOverlay(
      '<h2>Paused</h2><p>' + scene().name + ' — ' + state.foundCount + ' of ' + totalDiffs() +
      ' found, ' + leftCount() + ' still hiding. The clock is stopped.</p>' +
      '<div class="row"><button class="primary" id="resumeBtn" type="button">▶ Resume</button>' +
      '<button class="ghost" id="restartBtn" type="button">Restart scene</button>' +
      '<button class="ghost" id="quitBtn" type="button">Scene gallery</button></div>'
    );
    $('resumeBtn').addEventListener('click', function () { sfx.click(); state.screen = 'playing'; state.lastTick = null; hideOverlay(); updateHud(); });
    $('restartBtn').addEventListener('click', function () { sfx.click(); startScene(state.scene, true); });
    $('quitBtn').addEventListener('click', function () { sfx.click(); showTitle(); });
    updateHud();
  }
  function showComplete(bonus) {
    var last = state.scene === Art.SCENES.length - 1;
    var totalStars = state.stars.reduce(function (a, b) { return a + b; }, 0);
    showOverlay(
      '<h2>' + (last ? 'Harbor Master!' : 'Scene complete!') + '</h2>' +
      starRow(state.stars[state.scene]) +
      '<p>' + (last
        ? 'Every twin in Twinlight Harbor has been unmasked. Final score below — can you beat it with fewer hints?'
        : 'All ' + totalDiffs() + ' differences in <b>' + scene().name + '</b> found. ' +
          (bonus > 0 ? 'Speed bonus +' + bonus + '.' : '')) + '</p>' +
      '<div class="score-lines">' +
      '<div><label>SCORE</label><strong>' + state.score + '</strong></div>' +
      '<div><label>TIME</label><strong>' + fmtTime(state.elapsed + state.timePenalty) + '</strong></div>' +
      '<div><label>MISTAKES</label><strong>' + state.mistakes + '</strong></div>' +
      '<div><label>STARS</label><strong>' + totalStars + ' / 12</strong></div>' +
      (state.best ? '<div><label>BEST</label><strong>' + state.best + '</strong></div>' : '') +
      '</div>' +
      (last ? galleryHtml() : '') +
      '<div class="row">' +
      (last
        ? '<button class="primary" id="againBtn" type="button">↻ Play again</button>'
        : '<button class="primary" id="nextBtn" type="button">Next scene: ' + Art.SCENES[state.scene + 1].name + ' ▶</button>') +
      '<button class="ghost" id="replayBtn" type="button">Replay scene</button>' +
      '<button class="ghost" id="galleryBtn" type="button">Scene gallery</button></div>'
    );
    if (last) paintThumbs();
    var next = $('nextBtn'), again = $('againBtn');
    if (next) next.addEventListener('click', function () { sfx.click(); startScene(state.scene + 1, true); });
    if (again) again.addEventListener('click', function () { sfx.click(); state.stars = [0, 0, 0, 0]; startScene(0, false); });
    $('replayBtn').addEventListener('click', function () { sfx.click(); startScene(state.scene, true); });
    $('galleryBtn').addEventListener('click', function () { sfx.click(); showTitle(); });
  }

  /* ---------- rendering ---------- */
  function drawMarker(c, d, age, t) {
    var pop = age < 0.35 ? 1 + Math.sin(age / 0.35 * Math.PI) * 0.35 : 1;
    var r = (d.r * 0.78 + 6) * pop;
    c.beginPath(); c.arc(d.x, d.y, r, 0, Math.PI * 2);
    c.strokeStyle = 'rgba(255,255,255,.95)'; c.lineWidth = 7; c.stroke();
    c.beginPath(); c.arc(d.x, d.y, r, 0, Math.PI * 2);
    c.strokeStyle = '#f5a623'; c.lineWidth = 4; c.stroke();
    var bx = d.x + r * 0.72, by = d.y - r * 0.72;
    circBadge(c, bx, by, 11);
    c.beginPath();
    c.moveTo(bx - 5, by); c.lineTo(bx - 1.5, by + 4); c.lineTo(bx + 5.5, by - 4.5);
    c.strokeStyle = '#fff'; c.lineWidth = 3; c.lineCap = 'round'; c.lineJoin = 'round'; c.stroke();
  }
  function circBadge(c, x, y, r) {
    c.beginPath(); c.arc(x, y, r, 0, Math.PI * 2);
    c.fillStyle = '#3d9e57'; c.fill();
    c.strokeStyle = '#fff'; c.lineWidth = 2.5; c.stroke();
  }
  function render(t) {
    var wall = nowSec();
    for (var panel = 0; panel < 2; panel++) {
      var c = ctxs[panel];
      Art.drawScene(c, state.scene, panel, t);
      /* found markers on BOTH panels */
      scene().diffs.forEach(function (d, i) {
        if (state.found[i] !== undefined) drawMarker(c, d, wall - state.found[i], t);
      });
      /* hint pulse on both panels */
      if (state.hintIdx >= 0 && wall < state.hintUntil) {
        var hd = scene().diffs[state.hintIdx];
        var pulse = 1 + Math.sin(wall * 7) * 0.16;
        c.beginPath(); c.arc(hd.x, hd.y, (hd.r + 14) * pulse, 0, Math.PI * 2);
        c.strokeStyle = 'rgba(90,200,255,.95)'; c.lineWidth = 5;
        c.setLineDash([12, 8]); c.lineDashOffset = -wall * 40; c.stroke(); c.setLineDash([]);
        c.beginPath(); c.arc(hd.x, hd.y, (hd.r + 26) * pulse, 0, Math.PI * 2);
        c.strokeStyle = 'rgba(90,200,255,.4)'; c.lineWidth = 3; c.stroke();
      }
      /* wrong-click X marks */
      state.wrong = state.wrong.filter(function (w) { return wall - w.at < 0.9; });
      state.wrong.forEach(function (w) {
        if (w.panel !== panel) return;
        var a = 1 - (wall - w.at) / 0.9, s = 15;
        c.globalAlpha = a;
        c.beginPath();
        c.moveTo(w.x - s, w.y - s); c.lineTo(w.x + s, w.y + s);
        c.moveTo(w.x + s, w.y - s); c.lineTo(w.x - s, w.y + s);
        c.strokeStyle = '#e63946'; c.lineWidth = 7; c.lineCap = 'round'; c.stroke();
        c.globalAlpha = 1;
      });
      /* keyboard crosshair */
      if (state.cursor.visible && state.cursor.panel === panel && state.screen === 'playing') {
        var cu = state.cursor;
        c.beginPath(); c.arc(cu.x, cu.y, 24, 0, Math.PI * 2);
        c.strokeStyle = 'rgba(255,255,255,.95)'; c.lineWidth = 5; c.stroke();
        c.beginPath(); c.arc(cu.x, cu.y, 24, 0, Math.PI * 2);
        c.strokeStyle = '#7a3c10'; c.lineWidth = 2.5; c.stroke();
        [[0, -34, 0, -14], [0, 14, 0, 34], [-34, 0, -14, 0], [14, 0, 34, 0]].forEach(function (l) {
          c.beginPath(); c.moveTo(cu.x + l[0], cu.y + l[1]); c.lineTo(cu.x + l[2], cu.y + l[3]);
          c.strokeStyle = '#fff'; c.lineWidth = 4; c.lineCap = 'round'; c.stroke();
        });
        c.beginPath(); c.arc(cu.x, cu.y, 3.5, 0, Math.PI * 2); c.fillStyle = '#e63946'; c.fill();
      }
      /* magnifier lens */
      if (state.lens && state.mouseIn && state.lensPanel === panel && state.screen === 'playing') {
        var R = 92, zoom = 2.1, src = lensCache[panel];
        if (src) {
          c.save();
          c.beginPath(); c.arc(state.lensX, state.lensY, R, 0, Math.PI * 2); c.clip();
          var sw = (R * 2 / zoom) * 2, sh = (R * 2 / zoom) * 2;
          c.drawImage(src, state.lensX * 2 - sw / 2, state.lensY * 2 - sh / 2, sw, sh,
                      state.lensX - R, state.lensY - R, R * 2, R * 2);
          /* markers stay visible inside the lens */
          scene().diffs.forEach(function (d, i) {
            if (state.found[i] === undefined) return;
            var mx = state.lensX + (d.x - state.lensX) * zoom;
            var my = state.lensY + (d.y - state.lensY) * zoom;
            c.beginPath(); c.arc(mx, my, (d.r * 0.78 + 6) * zoom, 0, Math.PI * 2);
            c.strokeStyle = '#f5a623'; c.lineWidth = 5; c.stroke();
          });
          c.restore();
          c.beginPath(); c.arc(state.lensX, state.lensY, R, 0, Math.PI * 2);
          c.strokeStyle = '#7a4a16'; c.lineWidth = 7; c.stroke();
          c.beginPath(); c.arc(state.lensX, state.lensY, R - 5, 0, Math.PI * 2);
          c.strokeStyle = 'rgba(255,230,170,.9)'; c.lineWidth = 2.5; c.stroke();
          c.beginPath();
          c.moveTo(state.lensX + R * 0.68, state.lensY + R * 0.68);
          c.lineTo(state.lensX + R * 0.68 + 34, state.lensY + R * 0.68 + 34);
          c.strokeStyle = '#7a4a16'; c.lineWidth = 15; c.lineCap = 'round'; c.stroke();
          c.beginPath(); c.arc(state.lensX, state.lensY, 3, 0, Math.PI * 2);
          c.fillStyle = 'rgba(230,57,70,.9)'; c.fill();
        }
      }
      /* confetti */
      state.confetti.forEach(function (p) {
        if (p.panel !== panel) return;
        c.save(); c.translate(p.x, p.y); c.rotate(p.rot);
        c.fillStyle = p.color; c.fillRect(-p.r / 2, -p.r / 2, p.r, p.r * 0.62);
        c.restore();
      });
    }
  }
  var lastFrame = null;
  function frame(ts) {
    var t = state.frozenT !== null ? state.frozenT : ts / 1000;
    if (state.screen === 'playing') {
      if (state.lastTick !== null) state.elapsed += Math.min(0.1, (ts - state.lastTick) / 1000);
      state.lastTick = ts;
      if ((frame.n = (frame.n || 0) + 1) % 12 === 0) updateHud();
    } else state.lastTick = null;
    if (lastFrame !== null && state.confetti.length) {
      var dt = Math.min(0.05, (ts - lastFrame) / 1000);
      state.confetti.forEach(function (p) {
        p.x += p.vx * dt + Math.sin(ts / 300 + p.rot) * 0.6;
        p.y += p.vy * dt; p.rot += p.vr * dt;
      });
      state.confetti = state.confetti.filter(function (p) { return p.y < H + 30; });
    }
    lastFrame = ts;
    render(t);
    requestAnimationFrame(frame);
  }

  /* ---------- input ---------- */
  function toStage(cv, e) {
    var r = cv.getBoundingClientRect();
    return {
      x: (e.clientX - r.left) / r.width * W,
      y: (e.clientY - r.top) / r.height * H
    };
  }
  canvases.forEach(function (cv, panel) {
    cv.addEventListener('pointerdown', function (e) {
      var p = toStage(cv, e);
      state.cursor = { panel: panel, x: p.x, y: p.y, visible: false };
      pick(panel, p.x, p.y);
    });
    cv.addEventListener('pointermove', function (e) {
      var p = toStage(cv, e);
      state.lensPanel = panel; state.lensX = p.x; state.lensY = p.y; state.mouseIn = true;
    });
    cv.addEventListener('pointerleave', function () { state.mouseIn = false; });
  });
  document.addEventListener('keydown', function (e) {
    var k = e.key;
    if (state.screen === 'playing') {
      var step = e.shiftKey ? 38 : 15, cu = state.cursor;
      if (k.indexOf('Arrow') === 0) {
        e.preventDefault(); cu.visible = true;
        if (k === 'ArrowLeft') cu.x -= step;
        if (k === 'ArrowRight') cu.x += step;
        if (k === 'ArrowUp') cu.y -= step;
        if (k === 'ArrowDown') cu.y += step;
        cu.x = Math.max(8, Math.min(W - 8, cu.x));
        cu.y = Math.max(8, Math.min(H - 8, cu.y));
      } else if (k === 'Tab') {
        e.preventDefault(); cu.panel = 1 - cu.panel; cu.visible = true;
        toast('Keyboard crosshair: ' + (cu.panel === 0 ? 'ORIGINAL' : 'TWIN') + ' picture');
      } else if (k === 'Enter' || k === ' ') {
        if (document.activeElement && document.activeElement.tagName === 'BUTTON') return;
        e.preventDefault(); cu.visible = true; pick(cu.panel, cu.x, cu.y);
      } else if (k === 'h' || k === 'H') useHint();
      else if (k === 'm' || k === 'M') toggleLens();
      else if (k === 'p' || k === 'P' || k === 'Escape') showPause();
      else if (k === '?') showHelp('playing');
    } else if (state.screen === 'paused' && (k === 'p' || k === 'P' || k === 'Escape')) {
      state.screen = 'playing'; state.lastTick = null; hideOverlay(); updateHud();
    }
  });
  function toggleLens() {
    state.lens = !state.lens;
    toast(state.lens ? 'Magnifier on — move your mouse over a picture.' : 'Magnifier off.');
    updateHud();
  }
  $('hintBtn').addEventListener('click', useHint);
  $('lensBtn').addEventListener('click', function () { sfx.click(); toggleLens(); });
  $('pauseBtn').addEventListener('click', function () { sfx.click(); showPause(); });
  $('helpBtn').addEventListener('click', function () { sfx.click(); showHelp(state.screen === 'title' ? 'title' : 'playing'); });
  $('muteBtn').addEventListener('click', function () { state.muted = !state.muted; if (!state.muted) sfx.click(); updateHud(); });
  $('menuBtn').addEventListener('click', function () { sfx.click(); showTitle(); });

  /* ---------- boot (+ deterministic screenshot/test states) ---------- */
  function bootFromParams() {
    var sc = parseInt(params.get('scene') || '0', 10) || 0;
    if (params.has('shot') || params.has('scene')) {
      startScene(sc, false);
      var found = parseInt(params.get('found') || '0', 10) || 0;
      for (var i = 0; i < Math.min(found, totalDiffs()); i++) {
        state.found[i] = nowSec() - 10; state.foundCount++;
      }
      state.score = parseInt(params.get('score') || String(found * 110), 10) || 0;
      state.elapsed = parseFloat(params.get('time') || '47');
      state.mistakes = parseInt(params.get('mistakes') || '1', 10) || 0;
      state.sceneMistakes = state.mistakes;
      if (params.get('hint') === '1') {
        var open = [];
        scene().diffs.forEach(function (d, j) { if (state.found[j] === undefined) open.push(j); });
        if (open.length) {
          state.hintIdx = open[0]; state.hintUntil = nowSec() + 600;
          state.hintsLeft = 2; state.hintsUsed = 1;
        }
      }
      if (params.get('lens') === '1') {
        state.lens = true; state.mouseIn = true; state.lensPanel = 1;
        var lensIdx = parseInt(params.get('lensdiff') || String(found), 10) || 0;
        var target = scene().diffs[Math.max(0, Math.min(lensIdx, totalDiffs() - 1))];
        state.lensX = target.x; state.lensY = target.y;
      }
      if (params.get('cursor') === '1') {
        state.cursor = { panel: 0, x: 300, y: 300, visible: true };
      }
      var screen = params.get('screen');
      if (screen === 'complete') {
        scene().diffs.forEach(function (d, j) {
          if (state.found[j] === undefined) { state.found[j] = nowSec() - 10; state.foundCount++; }
        });
        state.stars[state.scene] = 3;
        if (state.scene === Art.SCENES.length - 1) state.stars = [3, 3, 2, 3];
        state.best = Math.max(state.best, state.score);
        state.screen = state.scene === Art.SCENES.length - 1 ? 'final' : 'complete';
        launchConfetti();
        showComplete(96);
      } else if (screen === 'gallery') {
        state.score = 0; state.elapsed = 0; state.mistakes = 0; state.sceneMistakes = 0;
        state.found = {}; state.foundCount = 0; state.hintsLeft = 3;
        showTitle();
      }
      else if (screen === 'help') showHelp('playing');
      updateHud();
    } else {
      refreshLensCache();
      showTitle();
    }
  }
  bootFromParams();
  requestAnimationFrame(frame);

  /* small test/inspection surface (also handy for curious players in devtools) */
  window.__twin = {
    state: function () {
      return {
        screen: state.screen, scene: state.scene, sceneName: scene().name,
        found: state.foundCount, total: totalDiffs(), left: leftCount(),
        score: state.score, mistakes: state.mistakes, hintsLeft: state.hintsLeft,
        lens: state.lens, elapsed: Math.round(state.elapsed + state.timePenalty)
      };
    },
    diffs: function () { return scene().diffs.map(function (d) { return { x: d.x, y: d.y, r: d.r, label: d.label }; }); },
    pick: pick, hint: useHint, startScene: startScene,
    toggleLens: toggleLens, showTitle: showTitle
  };
})();
