// Coral Coast Grand Prix: boot, input and the fixed-step loop. The world is a fixed
// 1280x720; the canvas fills the window and the world is scaled to fit, letterboxed on
// the harbour green. With ?shot=start|play|finish|end the boot stages that scene instead
// of the title and holds it, which is how the entry's screenshots are taken.

import { FIELD, STEP, buildDecor } from './track.js';
import { LAPS, autopilotInput, carLap, createRace, stepRace } from './cars.js';
import { drawFrame } from './render.js';
import { stageShot } from './shots.js';
import { Sound } from './audio.js';

const params = new URLSearchParams(location.search);
const seed = Number(params.get('seed') ?? 1) || 1;
const shot = params.get('shot');

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const status = document.getElementById('status');
const sound = new Sound();
const decor = buildDecor(seed);

let viewW = 0;
let viewH = 0;
function resize() {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  viewW = window.innerWidth;
  viewH = window.innerHeight;
  canvas.width = Math.round(viewW * dpr);
  canvas.height = Math.round(viewH * dpr);
}
window.addEventListener('resize', resize);
resize();

function draw(state, time) {
  const scale = Math.min(viewW / FIELD.width, viewH / FIELD.height);
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.fillStyle = '#0d2417';
  ctx.fillRect(0, 0, viewW, viewH);
  ctx.translate((viewW - FIELD.width * scale) / 2, (viewH - FIELD.height * scale) / 2);
  ctx.scale(scale, scale);
  drawFrame(ctx, { race: state.race, decor, screen: state.screen, time });
  ctx.setTransform(1, 0, 0, 1, 0, 0);
}

// --- screenshot mode: stage the scene, hold it, say when it is ready ---
if (shot !== null) {
  const staged = stageShot(shot, seed);
  draw(staged, staged.time);
  window.__SHOT_READY = true;
  // Hold the same frame (the window may be resized before the capture lands).
  window.addEventListener('resize', () => draw(staged, staged.time));
} else {
  // --- the live game ---
  const keys = new Set();
  let race = createRace(seed);
  let screen = 'title';
  let lastStatus = '';

  const input = () => ({
    up: keys.has('arrowup') || keys.has('w'),
    down: keys.has('arrowdown') || keys.has('s'),
    left: keys.has('arrowleft') || keys.has('a'),
    right: keys.has('arrowright') || keys.has('d'),
  });

  function startRace() {
    race = createRace(seed);
    screen = 'race';
  }

  window.addEventListener('keydown', (e) => {
    const k = e.key.toLowerCase();
    if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(k)) e.preventDefault();
    sound.unlock();
    if (k === 'enter' && screen !== 'race') startRace();
    else if (k === 'r' && screen === 'race') startRace();
    keys.add(k);
  });
  window.addEventListener('keyup', (e) => keys.delete(e.key.toLowerCase()));
  canvas.addEventListener('pointerdown', () => {
    sound.unlock();
    if (screen !== 'race') startRace();
  });

  let last = performance.now();
  let acc = 0;
  let clock = 0;
  function frame(now) {
    requestAnimationFrame(frame);
    let dt = (now - last) / 1000;
    last = now;
    if (dt > 0.25) dt = 0.25;
    clock += dt;
    if (screen === 'race') {
      acc += dt;
      let steps = 0;
      while (acc >= STEP && steps < 6) {
        const drive = race.phase === 'done' && (race.doneT ?? 0) > 3.2 ? autopilotInput(race) : input();
        const events = stepRace(race, STEP, drive);
        for (const ev of events) {
          if (ev === 'beep') sound.beep();
          else if (ev === 'go') sound.go();
          else if (ev === 'finish') sound.finish();
        }
        acc -= STEP;
        steps += 1;
      }
      if (race.phase === 'done' && (race.doneT ?? 0) > 3.2) screen = 'over';
      sound.engineLevel(race.player.v / 462, race.phase === 'run');
      const msg = race.phase === 'done'
        ? 'Race finished. Results on screen.'
        : `Lap ${carLap(race.player)} of ${LAPS}.`;
      if (msg !== lastStatus) {
        lastStatus = msg;
        status.textContent = msg;
      }
    }
    draw({ race, screen }, clock);
  }
  requestAnimationFrame(frame);
}
