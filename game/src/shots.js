// The screenshot scenes behind ?shot=start|play|finish|end&seed=N. Each one runs the real
// race forward from a fresh grid under the autopilot, at the fixed step, until it reaches
// the moment its name promises — so a screenshot is the game itself at that moment, and
// the same seed always stages the same frame.

import { STEP, TRACK_LENGTH } from './track.js';
import { LAPS, autopilotInput, createRace, raceDist, stepRace } from './cars.js';

function run(race, seconds) {
  const steps = Math.floor(seconds / STEP);
  for (let i = 0; i < steps; i += 1) stepRace(race, STEP, autopilotInput(race));
}

/** Run until `done(race)` or the step budget runs out; returns true when it got there. */
function runUntil(race, done, maxSeconds) {
  const steps = Math.floor(maxSeconds / STEP);
  for (let i = 0; i < steps; i += 1) {
    stepRace(race, STEP, autopilotInput(race));
    if (done(race)) return true;
  }
  return false;
}

/**
 * Stage the named scene on a fresh race of `seed` and say what to draw:
 * { race, screen, time } — time is the animation clock the renderer is handed, fixed per
 * scene so confetti and the title's blink land the same way in every capture.
 */
export function stageShot(name, seed) {
  const race = createRace(seed);
  if (name === 'play') {
    // A lap and a half in: the field has strung out, the player is mid-pack in traffic.
    runUntil(race, (r) => raceDist(r.player) > TRACK_LENGTH * 1.45, 90);
    return { race, screen: 'race', time: 26.4 };
  }
  if (name === 'finish') {
    // The player crosses the line at the end of lap three: banner up, confetti falling.
    runUntil(race, (r) => r.phase === 'done', 240);
    race.doneT = 0.6;
    return { race, screen: 'race', time: 31.7 };
  }
  if (name === 'end') {
    // The whole race run out, every car home, results on the board.
    runUntil(race, (r) => r.phase === 'done' && r.cars.every((c) => c.finished), 300);
    if (race.phase !== 'done') run(race, 30);
    return { race, screen: 'over', time: 44.2 };
  }
  // start: the grid under the title, nobody moving yet.
  return { race, screen: 'title', time: 12.3 };
}
