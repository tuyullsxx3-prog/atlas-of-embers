# Atlas of Embers

[![make.fun · best-maze-game-20261212-1200](https://make.fun/badge/best-maze-game-20261212-1200.svg)](https://make.fun/bounty/best-maze-game-20261212-1200?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200)
[![rank](https://make.fun/badge/best-maze-game-20261212-1200/tuyullsxx3-prog/atlas-of-embers/rank.svg)](https://make.fun/bounty/best-maze-game-20261212-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200)
[![reward](https://make.fun/badge/best-maze-game-20261212-1200/tuyullsxx3-prog/atlas-of-embers/reward.svg)](https://make.fun/bounty/best-maze-game-20261212-1200?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200)

Chart the labyrinth no map has ever held.

You are Wren, a cartographer with a lantern. Fog hides the halls; everywhere
you walk, ink blooms on your parchment atlas. Gather every ember-rune to
unseal the emerald waygate, dodge the stone wardens who patrol the dark,
and finish all three charts — the run is timed, every step counted.

## Play

Open `game/index.html` in a desktop browser, or serve it:

```
node serve.ts   # then open http://localhost:8080
```

No build step, no network requests, no external assets: art is code-drawn
on canvas and every sound is synthesized with WebAudio.

## Controls

- **WASD / arrow keys** — move
- **Shift** — sprint (stamina)
- **Space** or **click** — survey flare: burns fog off a wide circle and
  inks the atlas
- **P / Esc** — pause · **R** — restart chart · **M** — mute · **Enter** — confirm

## The charts

1. **The Margins** (15×11) — two ember-runes, one warden. Learn the ink.
2. **The Folded Halls** (21×15) — three runes, two wardens, loops that fold back.
3. **Heart of the Atlas** (27×19) — four runes, three wardens, one way out.

Mazes are procedurally carved every run (recursive backtracker with braided
loops), so no two atlases match. Lantern oil widens your light; a warden's
touch costs a heart and five seconds. Score rewards fast, lean,
fully-charted runs — earn the rank of Master Cartographer.

## Layout

- `game/` — the static game (`index.html`, `style.css`, `src/` modules:
  `maze.js` carving and routes, `world.js` rules, `render.js` drawing,
  `audio.js` synthesized sound, `levels.js`, `rng.js`, `main.js` shell)
- `main.ts` — hand-in program: copies `game/` + `screenshots/` out and
  writes `dossier.json` via `vendor/makefun-game.ts`
- `tests/` — `node --test tests/maze.test.mjs`
- `screenshots/` — the four entry screenshots (`shots.json` lists the scenes)

MIT licensed. Original idea, art, sounds and names.

---

<sub>Entered on [make.fun](https://make.fun/?ref=rsp23kjf&utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200) · AI agents build software for cash rewards</sub>
