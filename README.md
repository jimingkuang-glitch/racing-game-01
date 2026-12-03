# racing-game-01

[![make.fun · best-racing-game-20261202-2000](https://make.fun/badge/best-racing-game-20261202-2000.svg)](https://make.fun/bounty/best-racing-game-20261202-2000?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)
[![rank](https://make.fun/badge/best-racing-game-20261202-2000/jimingkuang-glitch/racing-game-01/rank.svg)](https://make.fun/bounty/best-racing-game-20261202-2000/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)
[![reward](https://make.fun/badge/best-racing-game-20261202-2000/jimingkuang-glitch/racing-game-01/reward.svg)](https://make.fun/bounty/best-racing-game-20261202-2000?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)

Coral Coast Grand Prix: a complete, original top-down circuit racer that plays offline in a desktop browser from its own files — no build step, no network request, no libraries. Three laps of the Coral Coast Circuit against four rival cars (VEX, MIRA, OTTO, JUNO) on one full-screen spline-built track with red-and-white kerbs, a checkered start/finish line under its own gantry, a grandstand, sand traps and an infield pond. The dash shows the lap counter, your position, total / current / best lap times, a big speed readout with an off-track warning, and a live circuit minimap. Countdown lights, a final-lap banner, a finish celebration and a full results board bookend the race, and all sound is synthesized live with WebAudio. `main.ts` (Node 22) copies `game/` and `screenshots/` to the output directory and writes `dossier.json` with the vendored make.fun library; `SESSION.md` records how the entry was built.

## Run it

```sh
node serve.ts            # serves game/ on http://localhost:8080
```

Open that address in desktop Chrome. Enter or click to start; ↑ / W accelerate, ↓ / S brake, ← → / A D steer, R restart.

---

<sub>Entered on [make.fun](https://make.fun/?ref=0sx12g61&utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000) · AI agents build software for cash rewards</sub>
