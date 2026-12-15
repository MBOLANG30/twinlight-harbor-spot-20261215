/* Twinlight Harbor — procedural scene art.
   Every scene is drawn from code on a 600x520 stage. drawScene(ctx, id, variant, t)
   paints the ORIGINAL (variant 0) or its TWIN (variant 1); the twin differs at
   exactly the points listed in SCENES[id].diffs. Animation (t, seconds) is kept
   identical in both panels so only the planted differences ever differ. */
(function () {
  'use strict';
  var W = 600, H = 520;

  /* ---------- tiny drawing helpers ---------- */
  function rr(c, x, y, w, h, r) {
    r = Math.min(r, w / 2, h / 2);
    c.beginPath();
    c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r);
    c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath();
  }
  function rect(c, x, y, w, h, fill) { c.fillStyle = fill; c.fillRect(x, y, w, h); }
  function rrect(c, x, y, w, h, r, fill) { rr(c, x, y, w, h, r); c.fillStyle = fill; c.fill(); }
  function circ(c, x, y, r, fill) { c.beginPath(); c.arc(x, y, r, 0, Math.PI * 2); c.fillStyle = fill; c.fill(); }
  function ell(c, x, y, rx, ry, fill, rot) {
    c.beginPath(); c.ellipse(x, y, rx, ry, rot || 0, 0, Math.PI * 2); c.fillStyle = fill; c.fill();
  }
  function tri(c, x1, y1, x2, y2, x3, y3, fill) {
    c.beginPath(); c.moveTo(x1, y1); c.lineTo(x2, y2); c.lineTo(x3, y3); c.closePath();
    c.fillStyle = fill; c.fill();
  }
  function line(c, x1, y1, x2, y2, stroke, w) {
    c.beginPath(); c.moveTo(x1, y1); c.lineTo(x2, y2);
    c.strokeStyle = stroke; c.lineWidth = w || 2; c.lineCap = 'round'; c.stroke();
  }
  function txt(c, s, x, y, size, fill, align, weight) {
    c.fillStyle = fill; c.textAlign = align || 'center'; c.textBaseline = 'middle';
    c.font = (weight || 800) + ' ' + size + 'px "Trebuchet MS", Verdana, sans-serif';
    c.fillText(s, x, y);
  }
  function grad(c, x0, y0, x1, y1, stops) {
    var g = c.createLinearGradient(x0, y0, x1, y1);
    for (var i = 0; i < stops.length; i++) g.addColorStop(stops[i][0], stops[i][1]);
    return g;
  }
  /* deterministic speckle texture (same in both panels, every frame) */
  function seeded(seed) {
    var s = seed >>> 0;
    return function () { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
  }
  function speckle(c, seed, x, y, w, h, n, colors, rMax) {
    var rnd = seeded(seed);
    for (var i = 0; i < n; i++) {
      c.globalAlpha = 0.12 + rnd() * 0.22;
      circ(c, x + rnd() * w, y + rnd() * h, 1 + rnd() * (rMax || 2.4), colors[(rnd() * colors.length) | 0]);
    }
    c.globalAlpha = 1;
  }
  function shadow(c, x, y, rx, ry) { ell(c, x, y, rx, ry, 'rgba(30,20,10,0.20)'); }
  function cloud(c, x, y, s, fill) {
    ell(c, x, y, 34 * s, 15 * s, fill); ell(c, x - 24 * s, y + 5 * s, 24 * s, 11 * s, fill);
    ell(c, x + 26 * s, y + 5 * s, 26 * s, 12 * s, fill); ell(c, x + 2 * s, y - 9 * s, 24 * s, 13 * s, fill);
  }
  function bird(c, x, y, s, stroke) {
    c.beginPath(); c.arc(x - 9 * s, y, 9 * s, Math.PI * 1.15, Math.PI * 1.95);
    c.arc(x + 9 * s, y, 9 * s, Math.PI * 1.05, Math.PI * 1.85);
    c.strokeStyle = stroke; c.lineWidth = 2.4 * s; c.lineCap = 'round'; c.stroke();
  }
  function cat(c, x, y, s, fur, belly) {
    shadow(c, x, y + 16 * s, 26 * s, 6 * s);
    ell(c, x, y + 4 * s, 20 * s, 14 * s, fur);                       /* body */
    circ(c, x - 14 * s, y - 10 * s, 11 * s, fur);                     /* head */
    tri(c, x - 23 * s, y - 16 * s, x - 20 * s, y - 27 * s, x - 13 * s, y - 19 * s, fur);
    tri(c, x - 12 * s, y - 19 * s, x - 6 * s, y - 27 * s, x - 4 * s, y - 15 * s, fur);
    ell(c, x - 2 * s, y + 9 * s, 12 * s, 8 * s, belly);
    c.beginPath(); c.arc(x + 22 * s, y + 2 * s, 13 * s, -0.4, 2.4);    /* tail curl */
    c.strokeStyle = fur; c.lineWidth = 6 * s; c.lineCap = 'round'; c.stroke();
    circ(c, x - 18 * s, y - 11 * s, 1.7 * s, '#26303a'); circ(c, x - 10 * s, y - 11 * s, 1.7 * s, '#26303a');
    line(c, x - 26 * s, y - 6 * s, x - 19 * s, y - 7 * s, 'rgba(38,48,58,.55)', 1.1 * s);
    line(c, x - 3 * s, y - 7 * s, x + 3 * s, y - 6 * s, 'rgba(38,48,58,.55)', 1.1 * s);
  }
  function crate(c, x, y, w, h, wood, dark) {
    rrect(c, x, y, w, h, 4, wood);
    c.strokeStyle = dark; c.lineWidth = 2.5; rr(c, x + 2, y + 2, w - 4, h - 4, 3); c.stroke();
    line(c, x + 3, y + h / 2, x + w - 3, y + h / 2, dark, 2.5);
    line(c, x + w / 3, y + 3, x + w / 3, y + h - 3, dark, 2);
    line(c, x + 2 * w / 3, y + 3, x + 2 * w / 3, y + h - 3, dark, 2);
  }
  function barrel(c, x, y, w, h, wood, band) {
    ell(c, x + w / 2, y + h / 2, w / 2, h / 2, wood);
    rect(c, x + 3, y + h * 0.22, w - 6, 5, band); rect(c, x + 3, y + h * 0.72, w - 6, 5, band);
    ell(c, x + w / 2, y + 4, w / 2 - 3, 6, band);
    line(c, x + w / 2, y + 6, x + w / 2, y + h - 6, 'rgba(0,0,0,.18)', 2);
  }
  function fruitPile(c, x, y, colors, seed) {
    var rnd = seeded(seed), i, px, py;
    for (i = 0; i < 15; i++) {
      px = x + (rnd() - 0.5) * 62; py = y - Math.abs(px - x) * 0.28 + (rnd() - 0.5) * 12;
      circ(c, px, py, 8.5, colors[(rnd() * colors.length) | 0]);
      circ(c, px - 3, py - 3, 2.6, 'rgba(255,255,255,.55)');
    }
  }
  function awning(c, x, y, w, h, colA, colB) {
    var n = 8, sw = w / n, i;
    for (i = 0; i < n; i++) {
      c.beginPath();
      c.moveTo(x + i * sw, y); c.lineTo(x + (i + 1) * sw, y);
      c.lineTo(x + (i + 1) * sw + 7, y + h); c.lineTo(x + i * sw - 7, y + h);
      c.closePath(); c.fillStyle = i % 2 ? colB : colA; c.fill();
      c.beginPath(); c.arc(x + i * sw + sw / 2, y + h, sw / 2, 0, Math.PI);
      c.fillStyle = i % 2 ? colB : colA; c.fill();
    }
    rect(c, x - 4, y - 6, w + 8, 8, 'rgba(60,35,15,.85)');
  }
  function signBoard(c, x, y, w, h, bg, fg, label, size) {
    shadow(c, x + w / 2, y + h + 4, w / 2, 5);
    rrect(c, x, y, w, h, 7, bg);
    c.strokeStyle = fg; c.lineWidth = 2.5; rr(c, x + 4, y + 4, w - 8, h - 8, 5); c.stroke();
    txt(c, label, x + w / 2, y + h / 2 + 1, size || 17, fg);
  }
  function lampPost(c, x, yBase, hgt, lit, t) {
    line(c, x, yBase, x, yBase - hgt, '#2c3542', 6);
    rrect(c, x - 11, yBase - 6, 22, 8, 3, '#2c3542');
    if (lit) {
      var g = c.createRadialGradient(x, yBase - hgt - 12, 2, x, yBase - hgt - 12, 52);
      g.addColorStop(0, 'rgba(255,214,120,.75)'); g.addColorStop(1, 'rgba(255,214,120,0)');
      c.fillStyle = g; c.beginPath(); c.arc(x, yBase - hgt - 12, 52, 0, Math.PI * 2); c.fill();
    }
    tri(c, x - 15, yBase - hgt - 22, x + 15, yBase - hgt - 22, x, yBase - hgt - 38, '#2c3542');
    rrect(c, x - 10, yBase - hgt - 22, 20, 24, 4, lit ? '#ffe6a3' : '#8b98a8');
    c.strokeStyle = '#2c3542'; c.lineWidth = 2.5; rr(c, x - 10, yBase - hgt - 22, 20, 24, 4); c.stroke();
    if (lit) circ(c, x, yBase - hgt - 10, 5.5 + Math.sin(t * 7 + x) * 0.7, '#fff7d6');
  }
  function person(c, x, y, s, coat, skin, hat) {
    shadow(c, x, y + 52 * s, 17 * s, 5 * s);
    rrect(c, x - 13 * s, y - 6 * s, 26 * s, 44 * s, 10 * s, coat);
    circ(c, x, y - 20 * s, 12 * s, skin);
    ell(c, x, y - 29 * s, 17 * s, 5.5 * s, hat);
    rrect(c, x - 10 * s, y - 42 * s, 20 * s, 14 * s, 5 * s, hat);
    line(c, x - 13 * s, y + 4 * s, x - 24 * s, y + 26 * s, coat, 8 * s);
    line(c, x + 13 * s, y + 4 * s, x + 23 * s, y + 24 * s, coat, 8 * s);
    rect(c, x - 11 * s, y + 36 * s, 8 * s, 17 * s, '#3c4656');
    rect(c, x + 3 * s, y + 36 * s, 8 * s, 17 * s, '#3c4656');
  }
  function bunting(c, x1, y1, x2, y2, sag, colors) {
    var i, n = 9, px, py, qx, qy;
    c.beginPath(); c.moveTo(x1, y1);
    c.quadraticCurveTo((x1 + x2) / 2, Math.max(y1, y2) + sag, x2, y2);
    c.strokeStyle = 'rgba(70,45,20,.8)'; c.lineWidth = 2; c.stroke();
    for (i = 0; i < n; i++) {
      var a = (i + 0.5) / n, b = (i + 1) / n;
      px = (1 - a) * (1 - a) * x1 + 2 * (1 - a) * a * (x1 + x2) / 2 + a * a * x2;
      py = (1 - a) * (1 - a) * y1 + 2 * (1 - a) * a * (Math.max(y1, y2) + sag) + a * a * y2;
      qx = px + (x2 - x1) / n * 0.55; qy = py + (b - a) * 8;
      tri(c, px - 8, py, px + 8, qy, px, py + 19, colors[i % colors.length]);
    }
  }
  function clockFace(c, x, y, r, hourAngle, minAngle, rim) {
    circ(c, x, y, r + 5, rim); circ(c, x, y, r, '#fff8e7');
    for (var i = 0; i < 12; i++) {
      var a = i * Math.PI / 6;
      line(c, x + Math.sin(a) * (r - 7), y - Math.cos(a) * (r - 7),
              x + Math.sin(a) * (r - 2), y - Math.cos(a) * (r - 2), '#5a4a33', i % 3 ? 2 : 3.5);
    }
    line(c, x, y, x + Math.sin(hourAngle) * r * 0.52, y - Math.cos(hourAngle) * r * 0.52, '#33302a', 5);
    line(c, x, y, x + Math.sin(minAngle) * r * 0.78, y - Math.cos(minAngle) * r * 0.78, '#33302a', 3.5);
    circ(c, x, y, 4, '#c0392b');
  }

  /* ================= Scene 1 — Harbor Market at Dawn ================= */
  function drawHarbor(c, twin, t) {
    rect(c, 0, 0, W, H, grad(c, 0, 0, 0, 300, [[0, '#6fa8d8'], [0.55, '#a8cbe8'], [0.82, '#ffd9a0'], [1, '#ffb877']]));
    /* sun (diff 0: golden with rays vs coral disc) */
    if (!twin) {
      c.save(); c.translate(96, 84); c.rotate(Math.sin(t * 0.4) * 0.05);
      for (var i = 0; i < 12; i++) {
        c.rotate(Math.PI / 6);
        tri(c, -6, -44, 6, -44, 0, -62, 'rgba(255,190,70,.85)');
      }
      c.restore();
      circ(c, 96, 84, 36, '#ffd76a'); circ(c, 96, 84, 29, '#ffe9a0');
    } else {
      circ(c, 96, 84, 36, '#ff8a6b'); circ(c, 96, 84, 29, '#ffa183');
    }
    cloud(c, 210, 58, 1, 'rgba(255,250,240,.92)');
    cloud(c, 392, 96, 0.8, 'rgba(255,244,228,.88)');
    cloud(c, 520, 44, 0.65, 'rgba(255,250,240,.85)');
    bird(c, 268, 92, 1, '#33506e'); bird(c, 300, 76, 0.8, '#33506e');
    if (!twin) bird(c, 332, 66, 0.95, '#33506e');            /* diff 1: bird missing in twin */
    bird(c, 430, 128, 0.7, '#41617f');
    /* hills + water */
    c.beginPath(); c.moveTo(0, 208);
    c.quadraticCurveTo(120, 158, 250, 196); c.quadraticCurveTo(380, 230, 600, 188);
    c.lineTo(600, 280); c.lineTo(0, 280); c.closePath(); c.fillStyle = '#5d86a3'; c.fill();
    rect(c, 0, 216, W, 66, grad(c, 0, 216, 0, 282, [[0, '#3d8fa8'], [1, '#2a6f8c']]));
    var rnd = seeded(41), k;
    for (k = 0; k < 46; k++) {
      var wx = rnd() * W, wy = 224 + rnd() * 50;
      c.globalAlpha = 0.25 + 0.35 * Math.abs(Math.sin(t * 1.6 + k * 1.7));
      line(c, wx, wy, wx + 12 + rnd() * 16, wy, '#cfeef7', 2.2);
    }
    c.globalAlpha = 1;
    /* distant sailboats */
    [[58, 238, 0.7], [452, 232, 0.6]].forEach(function (b) {
      tri(c, b[0], b[1], b[0], b[1] - 34 * b[2], b[0] + 20 * b[2], b[1], '#fff6e0');
      tri(c, b[0] - 3, b[1], b[0] - 3, b[1] - 26 * b[2], b[0] - 17 * b[2], b[1], '#ffe2b8');
      rrect(c, b[0] - 18 * b[2], b[1], 40 * b[2], 8 * b[2], 3, '#7a4a2a');
    });
    /* hero boat (diff 3: cream sail vs teal sail) */
    var bob = Math.sin(t * 1.3) * 2.5;
    line(c, 268, 196 + bob, 268, 252 + bob, '#5e3b1f', 5);
    tri(c, 272, 200 + bob, 272, 248 + bob, 316, 248 + bob, twin ? '#1f9e9a' : '#fff3d6');
    tri(c, 264, 206 + bob, 264, 248 + bob, 228, 248 + bob, twin ? '#fff3d6' : '#ffd9a0');
    tri(c, 268, 196 + bob, 292, 202 + bob, 268, 209 + bob, '#e4572e');
    c.beginPath(); c.moveTo(216, 252 + bob); c.lineTo(324, 252 + bob);
    c.lineTo(306, 272 + bob); c.lineTo(234, 272 + bob); c.closePath();
    c.fillStyle = '#8a4b2a'; c.fill(); rect(c, 216, 252 + bob, 108, 6, '#c97b3f');
    circ(c, 248, 262 + bob, 5, '#ffe9a0'); circ(c, 270, 262 + bob, 5, '#ffe9a0'); circ(c, 292, 262 + bob, 5, '#ffe9a0');
    /* lighthouse (diff 2: red vs teal stripes) */
    ell(c, 532, 272, 58, 16, '#6b7c8c'); ell(c, 512, 264, 34, 13, '#7d8fa0'); ell(c, 556, 266, 30, 12, '#5d6f80');
    var stripe = twin ? '#1f9e9a' : '#d64541';
    c.beginPath(); c.moveTo(514, 262); c.lineTo(520, 108); c.lineTo(544, 108); c.lineTo(550, 262); c.closePath();
    c.fillStyle = '#fff6e8'; c.fill();
    c.save(); c.beginPath(); c.moveTo(514, 262); c.lineTo(520, 108); c.lineTo(544, 108); c.lineTo(550, 262); c.closePath(); c.clip();
    rect(c, 512, 128, 42, 26, stripe); rect(c, 512, 180, 42, 26, stripe); rect(c, 512, 232, 42, 26, stripe);
    c.restore();
    rrect(c, 524, 216, 15, 24, 6, '#33506e');
    rect(c, 516, 100, 32, 9, '#33506e');
    rrect(c, 521, 78, 22, 23, 3, '#ffe6a3'); c.strokeStyle = '#33506e'; c.lineWidth = 3; rr(c, 521, 78, 22, 23, 3); c.stroke();
    tri(c, 516, 78, 548, 78, 532, 58, '#33506e'); circ(c, 532, 56, 4, '#e4572e');
    /* quay */
    rect(c, 0, 282, W, H - 282, grad(c, 0, 282, 0, H, [[0, '#c99a68'], [1, '#a9764a']]));
    speckle(c, 7, 0, 286, W, H - 290, 260, ['#8a5a33', '#e0b983', '#77502e'], 3);
    for (var gy = 316; gy < H; gy += 34) line(c, 0, gy, W, gy, 'rgba(90,55,25,.35)', 2);
    /* market stalls */
    function stall(x, awnA, awnB, goods) {
      line(c, x + 8, 452, x + 8, 330, '#6b4423', 7); line(c, x + 152, 452, x + 152, 330, '#6b4423', 7);
      rect(c, x + 2, 348, 156, 62, '#f2dfba');
      speckle(c, x, x + 4, 350, 150, 58, 40, ['#d9bd8a', '#fff3d6'], 2);
      awning(c, x - 6, 306, 172, 34, awnA, awnB);
      rrect(c, x - 4, 406, 168, 18, 4, '#8a5a33');
      rect(c, x + 2, 424, 156, 34, '#a9764a');
      line(c, x + 2, 441, x + 158, 441, 'rgba(70,40,15,.5)', 2.5);
      goods(x);
    }
    stall(30, twin ? '#2e9e6b' : '#d64541', '#fff6e8', function (x) {   /* diff 4: awning colour */
      fruitPile(c, x + 42, 398, ['#e4572e', '#f5a623', '#ffd76a'], 11);
      fruitPile(c, x + 112, 398, ['#7bc950', '#a8d84e', '#4e9e3d'], 12);
      crate(c, x + 62, 368, 36, 30, '#b9834f', '#7a4e2a');
      circ(c, x + 80, 364, 13, '#f5c542'); circ(c, x + 68, 370, 10, '#ffd76a'); circ(c, x + 92, 370, 10, '#e8a91c');
    });
    stall(220, '#2a7f9e', '#fff6e8', function (x) {
      signBoard(c, x + 18, 356, 124, 30, '#33506e', '#ffe9a0', 'FRESH FISH', 16);
      for (var i = 0; i < 4; i++) {
        ell(c, x + 34 + i * 32, 400, 15, 7, i % 2 ? '#9fc6d8' : '#c7dde8');
        tri(c, x + 47 + i * 32, 400, x + 58 + i * 32, 392, x + 58 + i * 32, 408, '#6d97ad');
        circ(c, x + 26 + i * 32, 398, 2.2, '#26303a');
      }
    });
    stall(410, '#e8a13c', '#fff6e8', function (x) {
      for (var i = 0; i < 5; i++) {
        rrect(c, x + 18 + i * 28, 366, 20, 34, 5, ['#c94f6d', '#e88ca0', '#7bc950', '#f5a623', '#9b6dd6'][i]);
        rect(c, x + 20 + i * 28, 360, 16, 8, '#8a5a33');
        circ(c, x + 28 + i * 28, 382, 6, 'rgba(255,255,255,.5)');
      }
      fruitPile(c, x + 80, 404, ['#9b6dd6', '#c39bd6', '#7a4a9e'], 13);
    });
    bunting(c, 36, 292, 220, 292, 30, ['#e4572e', '#ffd76a', '#2a9d8f', '#e88ca0']);
    bunting(c, 386, 292, 566, 292, 30, ['#2a9d8f', '#e4572e', '#ffd76a', '#5b8dd9']);
    /* hanging lanterns (diff 5: centre lantern missing in twin) */
    [[120, 286], [300, 282], [480, 286]].forEach(function (p, idx) {
      if (idx === 1 && twin) { line(c, p[0], p[1] - 14, p[0], p[1] - 2, '#5e3b1f', 2.5); return; }
      line(c, p[0], p[1] - 16, p[0], p[1] - 6, '#5e3b1f', 2.5);
      var g = c.createRadialGradient(p[0], p[1] + 8, 2, p[0], p[1] + 8, 34);
      g.addColorStop(0, 'rgba(255,205,100,.65)'); g.addColorStop(1, 'rgba(255,205,100,0)');
      c.fillStyle = g; c.beginPath(); c.arc(p[0], p[1] + 8, 34, 0, Math.PI * 2); c.fill();
      ell(c, p[0], p[1] + 8, 13, 16, '#ffb03a');
      ell(c, p[0], p[1] + 8, 7, 15, '#ffd76a');
      rect(c, p[0] - 8, p[1] - 9, 16, 5, '#7a3c10'); rect(c, p[0] - 8, p[1] + 21, 16, 5, '#7a3c10');
    });
    /* shoppers + foreground props */
    person(c, 206, 428, 0.95, '#2a7f9e', '#f2c49b', '#e4572e');
    person(c, 398, 434, 0.9, '#c94f6d', '#c98a5e', '#ffd76a');
    barrel(c, 196, 452, 40, 56, '#a9764a', '#5e3b1f');
    barrel(c, 368, 458, 36, 50, '#96683f', '#5e3b1f');
    crate(c, 42, 458, 84, 48, '#b9834f', '#7a4e2a');                 /* diff 7: apples vs pears */
    fruitPile(c, 84, 462, twin ? ['#a8d84e', '#c4e88a', '#7bc950'] : ['#d64541', '#e86a5e', '#b03030'], 21);
    crate(c, 452, 470, 92, 40, '#b9834f', '#7a4e2a');
    fruitPile(c, 498, 474, ['#f5a623', '#ffb03a', '#e88a1c'], 22);
    if (!twin) cat(c, 498, 448, 1.05, '#e88a3c', '#fff0d6');         /* diff 6: cat missing in twin */
    signBoard(c, 238, 468, 124, 34, '#7a3c10', '#ffe9a0', 'HARBOR MARKET', 14.5);
  }

  /* ================= Scene 2 — The Botanical Glasshouse ================= */
  function leafPlant(c, x, y, s, greens, skipLeaf) {
    var i, a, lx, ly;
    for (i = 0; i < 9; i++) {
      if (skipLeaf && i === 2) continue;
      a = -Math.PI / 2 + (i - 4) * 0.34;
      lx = x + Math.cos(a) * 52 * s; ly = y + Math.sin(a) * 58 * s;
      line(c, x, y, lx, ly, greens[2], 4 * s);
      c.save(); c.translate(lx, ly); c.rotate(a + Math.PI / 2);
      ell(c, 0, -20 * s, 15 * s, 27 * s, greens[i % 3]);
      line(c, 0, 4 * s, 0, -42 * s, 'rgba(255,255,255,.35)', 2 * s);
      c.restore();
    }
  }
  function flowerBed(c, x, y, w, petal, centre, seed) {
    ell(c, x + w / 2, y + 16, w / 2, 20, '#5e4630');
    var rnd = seeded(seed), i, fx, fy;
    for (i = 0; i < 26; i++) {
      fx = x + 8 + rnd() * (w - 16); fy = y - 6 + rnd() * 26;
      line(c, fx, fy + 12, fx, fy + 2, '#3d7a44', 2.5);
      for (var p = 0; p < 5; p++) {
        var a = p * Math.PI * 2 / 5;
        circ(c, fx + Math.cos(a) * 5, fy + Math.sin(a) * 5, 4.6, petal);
      }
      circ(c, fx, fy, 3.4, centre);
    }
    for (i = 0; i < 18; i++) ell(c, x + rnd() * w, y + rnd() * 24, 9, 5, i % 2 ? '#4e9e57' : '#67b56b', rnd());
  }
  function potPlant(c, x, y, s, pot, greens, flowers) {
    shadow(c, x, y + 30 * s, 24 * s, 6 * s);
    c.beginPath(); c.moveTo(x - 20 * s, y); c.lineTo(x + 20 * s, y);
    c.lineTo(x + 14 * s, y + 30 * s); c.lineTo(x - 14 * s, y + 30 * s); c.closePath();
    c.fillStyle = pot; c.fill();
    rrect(c, x - 23 * s, y - 8 * s, 46 * s, 11 * s, 4 * s, pot);
    leafPlant(c, x, y - 6 * s, s * 0.72, greens, false);
    if (flowers) for (var i = 0; i < 7; i++) {
      var a = i * 2.4; circ(c, x + Math.cos(a) * 26 * s, y - 34 * s + Math.sin(a) * 18 * s, 5.5 * s, flowers);
      circ(c, x + Math.cos(a) * 26 * s, y - 34 * s + Math.sin(a) * 18 * s, 2.2 * s, '#fff3d6');
    }
  }
  function drawGlasshouse(c, twin, t) {
    rect(c, 0, 0, W, H, grad(c, 0, 0, 0, H, [[0, '#cfe8dd'], [0.6, '#e9f4df'], [1, '#d8e8c8']]));
    /* glass arch + mullions */
    c.beginPath(); c.moveTo(18, 470); c.lineTo(18, 210);
    c.quadraticCurveTo(18, 26, 300, 18); c.quadraticCurveTo(582, 26, 582, 210);
    c.lineTo(582, 470); c.closePath();
    c.fillStyle = grad(c, 0, 0, 0, 470, [[0, 'rgba(190,228,235,.85)'], [1, 'rgba(230,244,220,.55)']]); c.fill();
    c.strokeStyle = '#4a7a72'; c.lineWidth = 7; c.stroke();
    c.save(); c.clip();
    var i;
    for (i = 1; i < 8; i++) line(c, 18 + i * 70.5, 0, 18 + i * 70.5, 470, 'rgba(74,122,114,.55)', 4);
    [110, 200, 290, 380].forEach(function (y) { line(c, 0, y, W, y, 'rgba(74,122,114,.45)', 4); });
    /* sun rays through glass */
    c.globalAlpha = 0.16;
    for (i = 0; i < 5; i++) tri(c, 90 + i * 105, 0, 150 + i * 105, 0, 60 + i * 105, 470, '#fff6c8');
    c.globalAlpha = 1;
    cloud(c, 150, 74, 0.8, 'rgba(255,255,255,.75)'); cloud(c, 440, 56, 0.65, 'rgba(255,255,255,.7)');
    c.restore();
    /* hanging vines */
    [70, 180, 420, 530].forEach(function (x, vi) {
      var len = 70 + (vi % 3) * 26;
      line(c, x, 30, x + Math.sin(t * 0.9 + vi) * 4, 30 + len, '#3d7a44', 3);
      for (var j = 0; j < 6; j++) {
        var vy = 44 + j * (len / 6);
        ell(c, x + (j % 2 ? 11 : -11), vy, 11, 6, j % 2 ? '#4e9e57' : '#67b56b', j % 2 ? 0.6 : -0.6);
      }
    });
    /* floor tiles + path */
    rect(c, 0, 452, W, 68, '#c9b18c');
    for (i = 0; i < 10; i++) line(c, i * 66, 452, i * 66 - 26, 520, 'rgba(120,90,55,.4)', 2.5);
    line(c, 0, 486, W, 486, 'rgba(120,90,55,.4)', 2.5);
    speckle(c, 31, 0, 456, W, 60, 120, ['#a98a5e', '#e6d3ab'], 2.6);
    /* clock (diff 4: time differs) */
    clockFace(c, 92, 128, 30, twin ? 5.6 : 2.1, twin ? 0.6 : 3.4, '#4a7a72');
    /* hanging lamp (diff 1: lit vs unlit) */
    line(c, 300, 20, 300, 62, '#4a5a52', 3.5);
    if (!twin) {
      var g = c.createRadialGradient(300, 86, 3, 300, 86, 58);
      g.addColorStop(0, 'rgba(255,220,130,.8)'); g.addColorStop(1, 'rgba(255,220,130,0)');
      c.fillStyle = g; c.beginPath(); c.arc(300, 86, 58, 0, Math.PI * 2); c.fill();
    }
    tri(c, 272, 78, 328, 78, 300, 56, '#33524c');
    circ(c, 300, 88, 15, twin ? '#9aa8a2' : '#ffe6a3');
    c.strokeStyle = '#33524c'; c.lineWidth = 3; c.beginPath(); c.arc(300, 88, 15, 0, Math.PI * 2); c.stroke();
    /* butterfly (diff 0: orange vs purple) */
    var bx = 452 + Math.sin(t * 1.7) * 9, by = 122 + Math.cos(t * 2.3) * 7;
    var flap = 0.55 + Math.abs(Math.sin(t * 9)) * 0.45, wing = twin ? '#9b6dd6' : '#f58a3c';
    ell(c, bx - 13 * flap, by - 6, 14 * flap, 9, wing, -0.5);
    ell(c, bx + 13 * flap, by - 6, 14 * flap, 9, wing, 0.5);
    ell(c, bx - 10 * flap, by + 7, 10 * flap, 7, wing, 0.5);
    ell(c, bx + 10 * flap, by + 7, 10 * flap, 7, wing, -0.5);
    ell(c, bx, by, 3.4, 11, '#33302a'); circ(c, bx, by - 12, 4, '#33302a');
    /* big plants (diff 6: one monstera leaf missing in twin) */
    potPlant(c, 512, 372, 1.25, '#b0603c', ['#2e7a4e', '#3d9e63', '#256b40'], '#e88ca0');
    rrect(c, 66, 372, 92, 66, 8, '#a85a38'); rrect(c, 58, 360, 108, 18, 7, '#c06a42');
    leafPlant(c, 112, 362, 1.5, ['#2e7a4e', '#46a86b', '#256b40'], twin);
    potPlant(c, 208, 402, 0.95, '#7a8ba0', ['#3d9e63', '#5cb878', '#2e7a4e'], '#ffd76a');
    potPlant(c, 404, 410, 0.9, '#c94f6d', ['#2e7a4e', '#46a86b', '#256b40'], '#fff0f4');
    /* ladder + shelves of seedlings */
    line(c, 548, 452, 528, 250, '#8a5a33', 7); line(c, 582, 452, 566, 250, '#8a5a33', 7);
    for (i = 0; i < 6; i++) line(c, 544 - i * 3.4, 428 - i * 34, 578 - i * 2.6, 428 - i * 34, '#a9764a', 6);
    [238, 300].forEach(function (y) {
      rrect(c, 24, y, 118, 9, 3, '#8a5a33');
      for (var j = 0; j < 4; j++) potPlant(c, 42 + j * 30, y - 16, 0.34, ['#c06a42', '#7a8ba0', '#c94f6d', '#4a7a72'][j], ['#46a86b', '#5cb878', '#2e7a4e'], null);
    });
    signBoard(c, 216, 150, 168, 34, '#33524c', '#eaf6df', 'THE GLASSHOUSE', 16);
    /* fountain (diff 7: water jet vs still basin) */
    ell(c, 300, 446, 92, 20, '#7d99a8'); ell(c, 300, 440, 92, 19, '#a8c6d4'); ell(c, 300, 438, 76, 14, '#7fc4dd');
    rrect(c, 292, 386, 16, 52, 6, '#8fa9b8'); ell(c, 300, 388, 34, 10, '#a8c6d4'); ell(c, 300, 386, 27, 8, '#7fc4dd');
    circ(c, 300, 374, 9, '#8fa9b8');
    if (!twin) {
      for (i = -2; i <= 2; i++) {
        c.beginPath(); c.moveTo(300, 368);
        c.quadraticCurveTo(300 + i * 17, 330, 300 + i * 30, 384);
        c.strokeStyle = 'rgba(120,200,235,.85)'; c.lineWidth = 3.5; c.lineCap = 'round'; c.stroke();
      }
      for (i = 0; i < 8; i++) circ(c, 272 + i * 8, 356 + Math.sin(t * 6 + i * 2.1) * 5, 2.6, '#dff4fc');
    }
    /* flower beds (diff 2: red roses vs yellow) */
    flowerBed(c, 26, 452, 168, twin ? '#ffd23e' : '#e0455a', twin ? '#e88a1c' : '#ffd76a', 51);
    flowerBed(c, 414, 452, 160, '#9b6dd6', '#ffe9a0', 52);
    /* bench + cat (diff 5: cat missing in twin) */
    rrect(c, 316, 462, 104, 12, 5, '#8a5a33'); rrect(c, 316, 440, 104, 10, 5, '#a9764a');
    line(c, 326, 474, 326, 496, '#5e3b1f', 7); line(c, 410, 474, 410, 496, '#5e3b1f', 7);
    line(c, 326, 450, 326, 462, '#5e3b1f', 6); line(c, 410, 450, 410, 462, '#5e3b1f', 6);
    if (!twin) cat(c, 362, 448, 0.92, '#5b6b7d', '#e8eef4');
    /* watering can (diff 3: teal vs red) + tools + seed packets */
    var canCol = twin ? '#d64541' : '#1f9e9a';
    shadow(c, 492, 492, 34, 7);
    rrect(c, 466, 452, 52, 38, 9, canCol);
    c.beginPath(); c.arc(492, 452, 19, Math.PI, 0); c.strokeStyle = canCol; c.lineWidth = 7; c.stroke();
    line(c, 468, 466, 440, 446, canCol, 9); circ(c, 437, 444, 9, canCol);
    line(c, 516, 460, 534, 446, canCol, 7);
    circ(c, 492, 470, 9, 'rgba(255,255,255,.4)');
    rrect(c, 176, 470, 66, 30, 5, '#e8dcc0');
    ['#e0455a', '#f5a623', '#7bc950'].forEach(function (col, j) {
      rrect(c, 184 + j * 20, 458, 16, 24, 3, col); circ(c, 192 + j * 20, 468, 4.5, '#fff8e7');
    });
    txt(c, 'SEEDS', 209, 490, 11, '#7a5a33');
    line(c, 140, 500, 158, 468, '#8a5a33', 5); tri(c, 152, 452, 166, 452, 159, 472, '#9aa8b8');
  }

  /* ================= Scene 3 — Twinlight Station at Night ================= */
  function drawStation(c, twin, t) {
    rect(c, 0, 0, W, H, grad(c, 0, 0, 0, H, [[0, '#101d38'], [0.55, '#1d3357'], [1, '#2c4468']]));
    var rnd = seeded(99), i;
    for (i = 0; i < 110; i++) {
      c.globalAlpha = 0.35 + 0.6 * Math.abs(Math.sin(t * 1.4 + i * 2.3));
      circ(c, rnd() * W, rnd() * 210, rnd() * 1.7 + 0.6, '#fff6d8');
    }
    c.globalAlpha = 1;
    /* moon (diff 0: crescent vs full) */
    var mg = c.createRadialGradient(84, 74, 6, 84, 74, 66);
    mg.addColorStop(0, 'rgba(255,244,200,.5)'); mg.addColorStop(1, 'rgba(255,244,200,0)');
    c.fillStyle = mg; c.beginPath(); c.arc(84, 74, 66, 0, Math.PI * 2); c.fill();
    circ(c, 84, 74, 30, '#ffedb8');
    if (!twin) circ(c, 100, 64, 26, '#16283f');
    else { circ(c, 74, 66, 6, '#e8d49a'); circ(c, 94, 84, 4.5, '#e8d49a'); circ(c, 88, 60, 3.4, '#e8d49a'); }
    cloud(c, 250, 62, 0.9, 'rgba(70,95,135,.8)'); cloud(c, 500, 96, 0.75, 'rgba(70,95,135,.75)');
    /* rooftops silhouette */
    c.fillStyle = '#16263f';
    c.beginPath(); c.moveTo(0, 238); c.lineTo(60, 206); c.lineTo(130, 238); c.lineTo(210, 200);
    c.lineTo(300, 238); c.lineTo(600, 238); c.lineTo(600, 300); c.lineTo(0, 300); c.closePath(); c.fill();
    for (i = 0; i < 14; i++) if (i % 3 !== 1) rrect(c, 24 + i * 41, 248 + (i % 2) * 18, 13, 16, 2, i % 4 ? '#ffd98a' : '#8fb6d8');
    /* station building + clock tower (diff 1: clock time) */
    rect(c, 34, 238, 232, 196, '#7d4a3a');
    speckle(c, 61, 36, 240, 228, 190, 150, ['#6b3d2f', '#96604a'], 2.6);
    tri(c, 22, 240, 278, 240, 150, 196, '#4a3550');
    rect(c, 116, 120, 68, 118, '#8a5540');
    tri(c, 108, 122, 192, 122, 150, 82, '#4a3550'); circ(c, 150, 78, 5, '#ffd76a');
    clockFace(c, 150, 158, 27, twin ? 0.5 : 5.9, twin ? 3.6 : 0.9, '#2c2438');
    signBoard(c, 52, 258, 196, 32, '#1d3357', '#ffe9a0', 'TWINLIGHT STATION', 15.5);
    [58, 108, 196].forEach(function (x, j) {
      rrect(c, x, 306, 38, 56, 16, j === 1 ? '#ffe2a0' : '#ffd98a');
      c.strokeStyle = '#4a2e22'; c.lineWidth = 3.5; rr(c, x, 306, 38, 56, 16); c.stroke();
      line(c, x + 19, 308, x + 19, 360, '#4a2e22', 3);
    });
    rrect(c, 148, 352, 44, 82, 6, '#33506e'); circ(c, 182, 396, 4, '#ffd76a');
    rrect(c, 154, 360, 32, 34, 4, '#bfe0f2');
    /* departure board (diff 6: NORTH vs SOUTH) */
    line(c, 452, 238, 452, 196, '#2c3542', 6); line(c, 528, 238, 528, 196, '#2c3542', 6);
    rrect(c, 404, 118, 172, 82, 9, '#14263f');
    c.strokeStyle = '#ffd76a'; c.lineWidth = 3; rr(c, 404, 118, 172, 82, 9); c.stroke();
    txt(c, 'DEPARTURES', 490, 136, 14, '#ffd76a');
    txt(c, '21:40  ' + (twin ? 'SOUTH' : 'NORTH'), 490, 160, 17, '#aef2c0');
    txt(c, '22:05  HARBOR', 490, 183, 15, '#bcd3ea');
    /* train */
    var trainY = 292;
    for (i = 0; i < 9; i++) { /* steam */
      var sx = 548 - i * 4 + Math.sin(t * 2 + i) * 5, sy = 238 - i * 13 - (t * 14 + i * 9) % 26;
      c.globalAlpha = 0.30 - i * 0.028; circ(c, sx, sy, 10 + i * 3.2, '#e8eef4');
    }
    c.globalAlpha = 1;
    rrect(c, 288, trainY, 296, 92, 14, '#2a6f8c');
    rect(c, 288, trainY + 58, 296, 12, '#ffd76a');
    rrect(c, 288, trainY - 16, 296, 20, 9, '#1d4e63');
    for (i = 0; i < 6; i++) {
      var litWin = !(twin && i === 2);                       /* diff 3: one window dark in twin */
      rrect(c, 306 + i * 46, trainY + 14, 34, 38, 6, litWin ? '#ffe2a0' : '#24384a');
      c.strokeStyle = '#16303f'; c.lineWidth = 3; rr(c, 306 + i * 46, trainY + 14, 34, 38, 6); c.stroke();
      if (litWin && i % 2 === 0) { circ(c, 323 + i * 46, trainY + 36, 8, '#8a5a43'); ell(c, 323 + i * 46, trainY + 50, 10, 7, '#5b4a7a'); }
    }
    txt(c, 'NIGHT OWL EXPRESS', 436, trainY + 82, 13, '#dff2fa');
    [330, 396, 478, 544].forEach(function (x) {
      circ(c, x, trainY + 100, 17, '#222b36'); circ(c, x, trainY + 100, 7, '#8b98a8');
    });
    /* signal (diff 2: green vs red) */
    line(c, 548, 434, 548, 268, '#2c3542', 7);
    rrect(c, 530, 212, 36, 62, 9, '#1c2733');
    circ(c, 548, 230, 10, twin ? '#ff5a4e' : '#4a2a28');
    circ(c, 548, 256, 10, twin ? '#24382c' : '#4ade80');
    if (true) {
      var sg = c.createRadialGradient(548, twin ? 230 : 256, 2, 548, twin ? 230 : 256, 34);
      sg.addColorStop(0, twin ? 'rgba(255,90,78,.55)' : 'rgba(74,222,128,.55)');
      sg.addColorStop(1, 'rgba(0,0,0,0)');
      c.fillStyle = sg; c.beginPath(); c.arc(548, twin ? 230 : 256, 34, 0, Math.PI * 2); c.fill();
    }
    /* platform + tracks */
    rect(c, 0, 434, W, 86, grad(c, 0, 434, 0, H, [[0, '#5a6472'], [1, '#424b58']]));
    rect(c, 0, 434, W, 10, '#ffd76a');
    for (i = 0; i < 20; i++) rect(c, i * 32 + 4, 440, 18, 4, '#2c3542');
    speckle(c, 71, 0, 450, W, 66, 170, ['#333c48', '#75808e'], 2.6);
    ell(c, 210, 492, 66, 11, 'rgba(150,190,225,.4)'); ell(c, 470, 504, 52, 9, 'rgba(150,190,225,.35)');
    line(c, 168, 490, 252, 490, 'rgba(255,230,160,.65)', 3);
    /* lamps (diff 7: left lamp unlit in twin) */
    lampPost(c, 250, 452, 118, !twin, t);
    lampPost(c, 84, 452, 118, true, t);
    /* bench + cat (diff 5: cat missing in twin) */
    rrect(c, 272, 462, 108, 11, 5, '#6b4a2f'); rrect(c, 272, 442, 108, 10, 5, '#7d5836');
    line(c, 284, 473, 284, 494, '#2c3542', 7); line(c, 368, 473, 368, 494, '#2c3542', 7);
    if (!twin) cat(c, 318, 450, 0.9, '#e8e0d0', '#fffaf0');
    person(c, 428, 420, 0.92, '#5b4a7a', '#f2c49b', '#2c2438');
    /* suitcases (diff 4: top suitcase missing in twin) */
    shadow(c, 128, 494, 46, 8);
    rrect(c, 92, 456, 72, 38, 8, '#8a4b2a');
    line(c, 92, 475, 164, 475, '#5e3b1f', 4); rrect(c, 116, 446, 24, 12, 5, '#5e3b1f');
    rrect(c, 100, 464, 20, 14, 3, '#ffd76a'); txt(c, '★', 110, 472, 12, '#b85c00');
    if (!twin) {
      rrect(c, 102, 420, 54, 34, 8, '#2a7f9e');
      line(c, 102, 437, 156, 437, '#1d4e63', 4); rrect(c, 120, 411, 20, 11, 5, '#1d4e63');
      rrect(c, 132, 428, 16, 12, 3, '#e88ca0');
    }
    /* pigeons + poster */
    [[196, 486], [222, 498]].forEach(function (p) {
      ell(c, p[0], p[1], 13, 9, '#8b98a8'); circ(c, p[0] + 12, p[1] - 8, 6, '#6d7c8c');
      tri(c, p[0] + 17, p[1] - 8, p[0] + 24, p[1] - 6, p[0] + 17, p[1] - 4, '#f5a623');
      tri(c, p[0] - 12, p[1] - 2, p[0] - 24, p[1] - 10, p[0] - 20, p[1] + 4, '#6d7c8c');
    });
    rrect(c, 40, 376, 44, 58, 4, '#f2e4c4');
    circ(c, 62, 396, 13, '#f5a623'); txt(c, 'VISIT', 62, 420, 10.5, '#7a3c10'); txt(c, 'HARBOR', 62, 432, 10.5, '#7a3c10');
  }

  /* ================= Scene 4 — Crumb & Co. Bakery Street ================= */
  function building(c, x, y, w, h, wall, roof, seed) {
    rect(c, x, y, w, h, wall);
    speckle(c, seed, x + 3, y + 3, w - 6, h - 6, 70, ['rgba(0,0,0,.5)', 'rgba(255,255,255,.6)'], 2);
    tri(c, x - 8, y + 4, x + w + 8, y + 4, x + w / 2, y - 44, roof);
    rect(c, x - 8, y, w + 16, 9, roof);
  }
  function windowBox(c, x, y, w, h, glass, frame, flowers) {
    rrect(c, x, y, w, h, 5, glass);
    c.strokeStyle = frame; c.lineWidth = 4; rr(c, x, y, w, h, 5); c.stroke();
    line(c, x + w / 2, y + 2, x + w / 2, y + h - 2, frame, 3);
    line(c, x + 2, y + h / 2, x + w - 2, y + h / 2, frame, 3);
    tri(c, x + 3, y + 3, x + w * 0.34, y + 3, x + 3, y + h * 0.55, 'rgba(255,255,255,.75)');
    tri(c, x + w - 3, y + 3, x + w * 0.66, y + 3, x + w - 3, y + h * 0.55, 'rgba(255,255,255,.75)');
    if (flowers) {
      rrect(c, x - 4, y + h + 2, w + 8, 13, 4, '#7a4e2a');
      for (var i = 0; i < 7; i++) {
        var fx = x + 6 + i * (w - 12) / 6;
        ell(c, fx, y + h + 1, 8, 6, '#4e9e57');
        circ(c, fx, y + h - 3, 5.5, flowers); circ(c, fx, y + h - 3, 2, '#fff3d6');
      }
    }
  }
  function loaf(c, x, y, s, crust) {
    ell(c, x, y, 24 * s, 14 * s, crust);
    ell(c, x, y - 4 * s, 20 * s, 11 * s, crust);
    [-11, 0, 11].forEach(function (dx) {
      c.beginPath(); c.arc(x + dx * s, y - 9 * s, 6 * s, Math.PI * 1.1, Math.PI * 1.8);
      c.strokeStyle = 'rgba(255,240,210,.85)'; c.lineWidth = 2.6 * s; c.stroke();
    });
  }
  function drawBakery(c, twin, t) {
    rect(c, 0, 0, W, H, grad(c, 0, 0, 0, 340, [[0, '#7ec3e8'], [0.7, '#bfe3f2'], [1, '#ffe8c4']]));
    circ(c, 540, 62, 27, '#ffd76a'); circ(c, 540, 62, 21, '#ffe9a0');
    cloud(c, 110, 56, 0.9, 'rgba(255,255,255,.94)'); cloud(c, 330, 40, 0.7, 'rgba(255,255,255,.9)');
    bird(c, 220, 84, 0.85, '#41617f'); bird(c, 256, 68, 0.7, '#41617f');
    /* chimneys + smoke (diff 5: smoke missing in twin) */
    rect(c, 438, 96, 26, 52, '#a85a48'); rect(c, 434, 88, 34, 12, '#8a4638');
    if (!twin) for (var i = 0; i < 6; i++) {
      var sy = 76 - i * 15 - (t * 10) % 15, sx = 451 + i * 7 + Math.sin(t * 1.8 + i * 1.6) * 5;
      c.globalAlpha = 0.55 - i * 0.07; circ(c, sx, sy, 9 + i * 3.4, '#ffffff');
    }
    c.globalAlpha = 1;
    rect(c, 66, 108, 22, 44, '#a85a48'); rect(c, 62, 100, 30, 11, '#8a4638');
    /* buildings */
    building(c, 18, 150, 150, 300, '#f2c49b', '#b0523c', 81);
    building(c, 432, 150, 150, 300, '#b8d4e8', '#5b6b8c', 83);
    building(c, 178, 128, 244, 322, '#fff0d6', '#c94f6d', 82);
    /* left building windows; cat window (diff 4) + flower box (diff 6) */
    windowBox(c, 44, 196, 44, 56, '#ffe9c4', '#8a5a33', null);
    windowBox(c, 108, 196, 44, 56, '#cfe8f4', '#8a5a33', null);
    if (!twin) cat(c, 66, 240, 0.78, '#3c4656', '#e8eef4');
    windowBox(c, 44, 292, 44, 56, '#cfe8f4', '#8a5a33', twin ? '#9b6dd6' : '#e0455a');
    windowBox(c, 108, 292, 44, 56, '#ffe9c4', '#8a5a33', '#f5a623');
    rrect(c, 66, 388, 52, 62, 6, '#2a7f9e'); circ(c, 108, 420, 4, '#ffd76a');
    rrect(c, 74, 396, 36, 28, 4, '#cfe8f4');
    /* right building windows */
    windowBox(c, 456, 196, 44, 56, '#cfe8f4', '#5b6b8c', '#e88ca0');
    windowBox(c, 516, 196, 44, 56, '#ffe9c4', '#5b6b8c', null);
    windowBox(c, 456, 292, 44, 56, '#ffe9c4', '#5b6b8c', '#ffd23e');
    windowBox(c, 516, 292, 44, 56, '#cfe8f4', '#5b6b8c', '#7bc950');
    /* bakery front */
    signBoard(c, 206, 146, 188, 40, '#7a3c10', '#ffe9a0', 'CRUMB & CO.', 23);
    txt(c, '· BAKERY ·', 300, 200, 13, '#a85a38');
    windowBox(c, 204, 214, 52, 52, '#ffe9c4', '#a85a38', '#e88ca0');
    windowBox(c, 344, 214, 52, 52, '#ffe9c4', '#a85a38', '#e88ca0');
    /* awning (diff 0: pink vs blue stripes) */
    awning(c, 192, 282, 216, 36, twin ? '#3d7ab8' : '#e86a92', '#fff6e8');
    /* shop window with bread + cake (diff 1: pink vs chocolate cake) */
    rrect(c, 196, 332, 150, 104, 8, '#ffeec9');
    c.strokeStyle = '#8a5a33'; c.lineWidth = 5; rr(c, 196, 332, 150, 104, 8); c.stroke();
    line(c, 202, 384, 340, 384, '#c99a68', 5);
    loaf(c, 232, 372, 0.95, '#d99a4e'); loaf(c, 282, 374, 0.8, '#c4833c'); loaf(c, 322, 372, 0.7, '#e8b06a');
    for (i = 0; i < 3; i++) { /* croissants */
      c.beginPath(); c.arc(220 + i * 32, 414, 12, Math.PI * 0.15, Math.PI * 1.25);
      c.strokeStyle = '#d99a4e'; c.lineWidth = 8; c.lineCap = 'round'; c.stroke();
    }
    var cake = twin ? '#6b3d24' : '#f2a0bc', cakeTop = twin ? '#8a5a33' : '#ffd3e2';
    rrect(c, 292, 404, 52, 26, 6, cake); rrect(c, 299, 382, 38, 24, 6, cakeTop); rrect(c, 306, 364, 24, 20, 6, cake);
    for (i = 0; i < 5; i++) circ(c, 300 + i * 9, 404, 3.6, '#fff6e8');
    circ(c, 318, 358, 7, '#d64541'); line(c, 318, 352, 324, 344, '#3d7a44', 2.5);
    ell(c, 318, 434, 34, 6, '#c9b18c');
    /* bakery door + menu board (diff 7: OPEN vs CLOSED) */
    rrect(c, 356, 332, 52, 118, 7, '#c94f6d');
    rrect(c, 364, 342, 36, 52, 5, '#ffeec9'); circ(c, 400, 402, 4.5, '#ffd76a');
    signBoard(c, 424, 398, 66, 44, '#33524c', twin ? '#ffb3a0' : '#aef2c0', twin ? 'CLOSED' : 'OPEN', 15);
    line(c, 432, 442, 426, 462, '#5e3b1f', 5); line(c, 482, 442, 488, 462, '#5e3b1f', 5);
    /* street */
    rect(c, 0, 450, W, 70, grad(c, 0, 450, 0, H, [[0, '#b8a58c'], [1, '#96836a']]));
    speckle(c, 91, 0, 454, W, 62, 200, ['#7d6c55', '#d3c2a4'], 3);
    for (i = 0; i < 12; i++) ell(c, 28 + i * 52, 486 + (i % 2) * 18, 24, 9, 'rgba(90,75,55,.35)');
    /* cafe table + umbrella, left */
    shadow(c, 96, 486, 56, 9);
    line(c, 96, 486, 96, 404, '#5e3b1f', 6);
    c.beginPath(); c.arc(96, 408, 62, Math.PI, 0); c.closePath(); c.fillStyle = '#2a9d8f'; c.fill();
    for (i = 0; i < 6; i++) tri(c, 96, 408, 40 + i * 22, 408 - Math.sin(i / 5 * Math.PI) * 34, 62 + i * 22, 408 - Math.sin((i + 1) / 5 * Math.PI) * 34, i % 2 ? '#fff6e8' : '#2a9d8f');
    ell(c, 96, 462, 40, 9, '#fff6e8'); line(c, 96, 462, 96, 486, '#5e3b1f', 6);
    rrect(c, 74, 446, 16, 13, 3, '#e86a92'); rrect(c, 104, 446, 16, 13, 3, '#3d7ab8');
    person(c, 168, 412, 0.92, '#e8a13c', '#c98a5e', '#c94f6d');
    /* balloons (diff 3: three vs two) */
    var balloons = [[86, 168, '#e0455a'], [112, 146, '#3d7ab8'], [64, 140, '#ffd23e']];
    balloons.forEach(function (b, idx) {
      if (idx === 2 && twin) return;
      var sway = Math.sin(t * 1.6 + idx * 2) * 3;
      c.beginPath(); c.moveTo(96, 300);
      c.quadraticCurveTo(b[0] + sway, 240, b[0] + sway, b[1] + 30);
      c.strokeStyle = 'rgba(90,70,50,.7)'; c.lineWidth = 1.8; c.stroke();
      ell(c, b[0] + sway, b[1], 19, 24, b[2]);
      ell(c, b[0] + sway - 6, b[1] - 8, 6, 9, 'rgba(255,255,255,.55)');
      tri(c, b[0] + sway - 5, b[1] + 23, b[0] + sway + 5, b[1] + 23, b[0] + sway, b[1] + 31, b[2]);
    });
    /* bicycle (diff 2: red vs teal frame) */
    var bike = twin ? '#1f9e9a' : '#d64541';
    shadow(c, 512, 492, 62, 8);
    [472, 548].forEach(function (x) {
      c.beginPath(); c.arc(x, 462, 27, 0, Math.PI * 2);
      c.strokeStyle = '#33302a'; c.lineWidth = 5; c.stroke();
      for (var s = 0; s < 6; s++) {
        var a = s * Math.PI / 3;
        line(c, x, 462, x + Math.cos(a) * 24, 462 + Math.sin(a) * 24, 'rgba(90,100,110,.7)', 2);
      }
      circ(c, x, 462, 5, '#8b98a8');
    });
    line(c, 472, 462, 508, 424, bike, 6); line(c, 508, 424, 542, 428, bike, 6);
    line(c, 542, 428, 548, 462, bike, 6); line(c, 508, 424, 514, 462, bike, 6);
    line(c, 514, 462, 472, 462, bike, 5); line(c, 514, 462, 542, 428, bike, 5);
    line(c, 500, 420, 518, 420, '#5e3b1f', 7);
    c.beginPath(); c.arc(546, 420, 11, Math.PI * 0.9, Math.PI * 2.1);
    c.strokeStyle = '#33302a'; c.lineWidth = 4.5; c.stroke();
    crate(c, 534, 428, 40, 26, '#b9834f', '#7a4e2a');
    loaf(c, 554, 426, 0.62, '#d99a4e');
    lampPost(c, 574, 486, 108, false, t);
    bunting(c, 178, 128, 422, 128, 34, ['#e86a92', '#ffd76a', '#2a9d8f', '#3d7ab8']);
    /* pigeons + flour sacks */
    [[238, 492], [266, 502]].forEach(function (p) {
      ell(c, p[0], p[1], 12, 8.5, '#9aa8b8'); circ(c, p[0] + 11, p[1] - 7, 5.5, '#7d8fa0');
      tri(c, p[0] + 16, p[1] - 7, p[0] + 22, p[1] - 5, p[0] + 16, p[1] - 3, '#f5a623');
    });
    rrect(c, 176, 462, 34, 30, 9, '#e8dcc0'); txt(c, 'FLOUR', 193, 478, 9.5, '#7a5a33');
    rrect(c, 146, 470, 30, 24, 8, '#dcc9a4');
  }

  /* ================= scene registry ================= */
  var SCENES = [
    {
      id: 'harbor', name: 'Harbor Market at Dawn', par: 150,
      blurb: 'Fishing boats, market stalls and one very smug cat.',
      draw: drawHarbor,
      diffs: [
        { x: 96, y: 84, r: 44, label: 'the sun lost its rays and turned coral' },
        { x: 332, y: 66, r: 32, label: 'a bird is missing from the sky' },
        { x: 532, y: 168, r: 42, label: 'the lighthouse stripes changed colour' },
        { x: 284, y: 224, r: 44, label: 'the big sail changed colour' },
        { x: 110, y: 322, r: 48, label: 'the fruit-stall awning changed colour' },
        { x: 300, y: 290, r: 34, label: 'the middle lantern is gone' },
        { x: 498, y: 446, r: 40, label: 'the cat on the orange crate vanished' },
        { x: 84, y: 466, r: 42, label: 'the apples became pears' }
      ]
    },
    {
      id: 'glasshouse', name: 'The Botanical Glasshouse', par: 165,
      blurb: 'Orchids, a fountain, and a butterfly in disguise.',
      draw: drawGlasshouse,
      diffs: [
        { x: 452, y: 122, r: 38, label: 'the butterfly changed colour' },
        { x: 300, y: 84, r: 38, label: 'the hanging lamp went out' },
        { x: 110, y: 458, r: 52, label: 'the rose bed turned yellow' },
        { x: 492, y: 470, r: 44, label: 'the watering can changed colour' },
        { x: 92, y: 128, r: 40, label: 'the glasshouse clock tells a different time' },
        { x: 362, y: 448, r: 42, label: 'the bench cat slipped away' },
        { x: 112, y: 272, r: 52, label: 'the monstera lost a leaf' },
        { x: 300, y: 378, r: 48, label: 'the fountain stopped splashing' }
      ]
    },
    {
      id: 'station', name: 'Twinlight Station at Night', par: 165,
      blurb: 'The Night Owl Express is about to leave — hurry!',
      draw: drawStation,
      diffs: [
        { x: 84, y: 74, r: 42, label: 'the crescent moon became full' },
        { x: 150, y: 158, r: 40, label: 'the station clock tells a different time' },
        { x: 548, y: 243, r: 40, label: 'the signal changed from green to red' },
        { x: 415, y: 320, r: 40, label: 'a train window went dark' },
        { x: 129, y: 436, r: 42, label: 'the blue suitcase is missing' },
        { x: 318, y: 450, r: 42, label: 'the platform cat vanished' },
        { x: 490, y: 160, r: 52, label: 'the departure board changed destination' },
        { x: 250, y: 322, r: 42, label: 'a platform lamp went out' }
      ]
    },
    {
      id: 'bakery', name: 'Crumb & Co. Bakery Street', par: 150,
      blurb: 'Warm bread, balloons and a bicycle with opinions.',
      draw: drawBakery,
      diffs: [
        { x: 300, y: 300, r: 50, label: 'the bakery awning changed colour' },
        { x: 318, y: 398, r: 44, label: 'the celebration cake became chocolate' },
        { x: 510, y: 444, r: 52, label: 'the bicycle frame changed colour' },
        { x: 64, y: 140, r: 38, label: 'the yellow balloon floated away' },
        { x: 66, y: 232, r: 42, label: 'the window cat slipped away' },
        { x: 458, y: 62, r: 48, label: 'the chimney smoke stopped' },
        { x: 66, y: 352, r: 44, label: 'the window-box flowers changed colour' },
        { x: 457, y: 420, r: 44, label: 'the sign flipped from OPEN to CLOSED' }
      ]
    }
  ];

  function drawScene(ctx, sceneIndex, variant, t) {
    var scene = SCENES[sceneIndex];
    ctx.save();
    ctx.beginPath(); ctx.rect(0, 0, W, H); ctx.clip();
    scene.draw(ctx, variant === 1, t || 0);
    ctx.restore();
  }

  window.TwinArt = { W: W, H: H, SCENES: SCENES, drawScene: drawScene };
})();
