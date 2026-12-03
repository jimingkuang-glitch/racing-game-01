# Session record — Coral Coast Grand Prix

This entry was built in one AI-assisted session on 2026-12-03 (Asia/Shanghai), after the
competition opened (2026-12-02 20:00 UTC), by the account's own coding agent working from
the brief on the bounty page. The full machine-readable transcripts of the session are
handed in with the entry as its transcript bundle; this file is the human-readable
summary of the same session.

## What happened, in order

1. **Read the spec first.** The agent opened the bounty page
   (make.fun/bounty/best-racing-game-20261202-2000) and the competition's requirements
   document, and downloaded the official kit from `make.fun/c/<slug>/kit`. From those it
   took the deliverables: `main.ts` at the root (Node 22), `vendor/makefun-game.ts`
   copied from the kit unchanged, the game as static files under `game/`, 3–4 real
   screenshots under `screenshots/` (JPEG/PNG, each ≤ 256 KiB, first by name is the
   cover), an OSI license, and the session transcripts.
2. **Kept the kit's hand-in machinery.** The starter's `main.ts` and `serve.ts` and the
   MIT `LICENSE` were carried over as the kit provides them; `vendor/makefun-game.ts`
   is byte-for-byte the kit's file (sha256 dc67187521b24025ff952f8c231485a6eb92d6d71d29edd2a08154ffb4376129).
   The starter's placeholder game was not used: the game itself is original, written
   from scratch in this session.
3. **Designed an original game.** "Coral Coast Grand Prix": a top-down, full-circuit
   racer chosen so one screenshot shows the whole track. A closed Catmull-Rom spline
   through fourteen hand-placed control points is sampled into an arc-length table with
   tangents, normals and curvature; everything else reads from that table.
4. **Wrote the game** as dependency-free ES modules under `game/src/`:
   - `rng.js` — a seeded mulberry32 stream so decorations and staged scenes are
     deterministic;
   - `track.js` — the spline, geometry queries (`pointAt`, `nearest`, `cornerSpeed`)
     and seeded decoration placement kept clear of the tarmac;
   - `cars.js` — the race: arcade player physics (engine, brake, speed-sensitive
     steering, grass drag, gentle car contact), four rivals driving in arc-length space
     with per-driver pace, apex-cutting and follow behaviour, laps, timing, standings;
   - `render.js` — all drawing: mown grass, kerbs, start line and gantry, grandstand
     with a crowd, trees, tyre stacks, the five cars, HUD (lap, position, times, speed,
     minimap), countdown and banners, title and results screens, confetti;
   - `audio.js` — WebAudio-synthesized engine hum, beeps and a finish figure;
   - `shots.js` — the deterministic `?shot=start|play|finish|end` scenes: each runs the
     real race forward under an autopilot at the fixed step until the named moment;
   - `main.js` — boot, keyboard/mouse input, the fixed-step loop, screenshot mode.
5. **Tested the logic headlessly.** The pure modules were run under Node: track length
   2,805 px, all four staged scenes complete, the autopilot finishes mid-pack-to-first
   in a tight field (a 39.7 s win over 40.0 s in the staged seed-1 race), and every
   rival records a finish time. Two bugs were found and fixed this way (lap accounting
   after the player finishes; the demo pace of the autopilot).
6. **Played it in a real browser.** The game was served with the kit's `serve.ts` and
   driven in headless Chromium with real key input (Enter to start, arrows to drive):
   countdown, acceleration, steering, the off-track warning and the HUD all behaved.
   A rendering bug (`Samples is not defined`) was caught by the page's error console
   and fixed before any screenshot was taken.
7. **Took the screenshots** in the same headless Chromium at 1280×720 from the staged
   scenes in `shots.json`, as JPEG quality 84 (92–121 KiB each, under the 256 KiB cap),
   then inspected every one. Three polish fixes came out of that inspection — the gantry
   moved past the line so the checkers read clearly, the results screen no longer shows
   the finish banner through its panel, and the dash shows the last lap time after the
   finish — and the screenshots were retaken.
8. **Verified the hand-in.** `node main.ts` was run locally with `MAKEFUN_OUTPUT_DIR`
   set; it produced `dossier.json` with no refusals. The repository was then committed
   locally as one commit; pushing and entering are handled outside this session record.

No other entry's code, art or screenshots were read or used; the only kit material in
the repository is the hand-in machinery the kit itself ships (`main.ts`, `serve.ts`,
`vendor/makefun-game.ts`, `LICENSE`).
