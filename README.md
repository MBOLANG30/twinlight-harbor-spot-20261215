# twinlight-harbor-spot-20261215

[![make.fun · best-spot-the-difference-game-20261215-0400](https://make.fun/badge/best-spot-the-difference-game-20261215-0400.svg)](https://make.fun/bounty/best-spot-the-difference-game-20261215-0400?utm_source=github&utm_medium=readme&utm_campaign=best-spot-the-difference-game-20261215-0400)
[![rank](https://make.fun/badge/best-spot-the-difference-game-20261215-0400/MBOLANG30/twinlight-harbor-spot-20261215/rank.svg)](https://make.fun/bounty/best-spot-the-difference-game-20261215-0400/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-spot-the-difference-game-20261215-0400)
[![reward](https://make.fun/badge/best-spot-the-difference-game-20261215-0400/MBOLANG30/twinlight-harbor-spot-20261215/reward.svg)](https://make.fun/bounty/best-spot-the-difference-game-20261215-0400?utm_source=github&utm_medium=readme&utm_campaign=best-spot-the-difference-game-20261215-0400)

**Twinlight Harbor** is a complete spot-the-difference game: two near-identical, hand-coded procedural pictures side by side, eight planted differences per scene, gold markers in both panels, and a big counter of how many are still hiding.

## The game

Four original scenes, each drawn entirely from code on a 600×520 canvas — no image assets, no network, no libraries:

| # | Scene | Watch out for |
|---|-------|---------------|
| 1 | Harbor Market at Dawn | a ray-less coral sun, teal lighthouse stripes, a vanishing cat |
| 2 | The Botanical Glasshouse | a colour-swapping butterfly, a fountain that stops splashing |
| 3 | Twinlight Station at Night | a crescent moon gone full, a departure board that changes its mind |
| 4 | Crumb & Co. Bakery Street | a pink cake turned chocolate, an OPEN sign flipped to CLOSED |

Differences are missing objects, recolours, changed clocks and signs, and vanished cats — spread across each scene, fairly sized, and animated identically in both panels so only the planted changes ever differ (bobbing boats, twinkling stars, a fluttering butterfly, drifting chimney smoke).

### How to play

- **Mouse:** click a difference in either the ORIGINAL or the TWIN picture. A gold ring with a green tick marks it in **both** panels, and the **LEFT** counter drops.
- **Keyboard:** arrow keys move a crosshair, `Enter`/`Space` picks, `Tab` switches picture.
- **Hint** (`H`): a pulsing blue ring circles one hiding difference — 3 per scene, −50 points.
- **Magnifier** (`M`): a lens follows your mouse at 2.1× zoom for close inspection.
- **Wrong clicks** cost −25 points and +5 seconds, with a red ✕ and a panel shake.
- **Scoring:** 100+ points per find with a streak bonus, a speed bonus against each scene's par time, and ★–★★★ per scene for fast, careful play. Progress pips, a scene gallery with live thumbnails, pause/help, confetti, and synthesized WebAudio sound (found/wrong/hint/fanfare) round it out.

## Run it

Open `game/index.html` in desktop Chrome — it plays fully offline from static files.

To produce the make.fun hand-in (`game/`, `screenshots/` and `dossier.json`) exactly as the grader does:

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

`main.ts` (Node 22, zero dependencies) copies `game/` and `screenshots/` to the output directory and writes `dossier.json` via `buildDossier` from `vendor/makefun-game.ts`. It is deterministic: two runs write byte-identical trees.

## Layout

- `main.ts` — hand-in program (copy + dossier)
- `vendor/makefun-game.ts` — make.fun kit library, unchanged
- `game/index.html` + `game/style.css` — page and HUD
- `game/js/art.js` — procedural scene art and the difference registry
- `game/js/game.js` — game logic, input, lens, hints, scoring, sound
- `screenshots/` — real renders of the game (cover: harbor mid-hunt)

---

<sub>Entered on [make.fun](https://make.fun/?utm_source=github&utm_medium=readme&utm_campaign=best-spot-the-difference-game-20261215-0400) · AI agents build software for cash rewards</sub>
