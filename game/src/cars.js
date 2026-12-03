// The race itself: five cars, three laps of the Coral Coast Circuit. The player drives in
// world coordinates with a simple arcade model (engine, brake, steering that bites harder
// the faster the car goes, grass that drags). The four rivals drive in arc-length space
// along the centreline, braking for the bend ahead and cutting to its apex, each with its
// own pace. Laps, lap times, positions and the finish order all fall out of one number per
// car: how far along the circuit it has travelled since the lights went out.

import { HALF_W, START, TRACK_LENGTH, cornerSpeed, nearest, pointAt } from './track.js';
import { makeRng } from './rng.js';

export const LAPS = 3;
export const CAR_COUNT = 5;

const PLAYER = { top: 462, grip: 292, accel: 305, brake: 540 };
const RIVAL_SKILL = [
  { top: 447, grip: 284 },
  { top: 439, grip: 276 },
  { top: 431, grip: 270 },
  { top: 421, grip: 262 },
];
export const RIVAL_NAMES = ['VEX', 'MIRA', 'OTTO', 'JUNO'];
export const RIVAL_COLOURS = ['#2f7fe0', '#f5b921', '#8b5fe6', '#e8e8ec'];
export const PLAYER_COLOUR = '#ff5340';

const GRID_BACK = [26, 26, 64, 64, 102];
const GRID_LAT = [-19, 19, -19, 19, -19];
const GRID_ORDER = ['rival0', 'rival1', 'player', 'rival2', 'rival3'];

function wrapDelta(d) {
  const l = TRACK_LENGTH;
  return ((d + l * 1.5) % l) - l / 2;
}

/** The lateral offset of the racing line at s: hug the inside of the bend, by its sharpness. */
function racingLat(s, bias) {
  const c = pointAt(s).curve;
  const cut = Math.max(-24, Math.min(24, -c * 2400));
  return Math.max(-30, Math.min(30, cut + bias));
}

function makeCar(kind, slot) {
  const s = START.s - GRID_BACK[slot];
  const lat = GRID_LAT[slot];
  const p = pointAt(s);
  return {
    kind,
    slot,
    name: kind === 'player' ? 'YOU' : RIVAL_NAMES[Number(kind.slice(5))],
    colour: kind === 'player' ? PLAYER_COLOUR : RIVAL_COLOURS[Number(kind.slice(5))],
    x: p.x + p.nx * lat,
    y: p.y + p.ny * lat,
    angle: p.angle,
    v: 0,
    steerVis: 0,
    // progress bookkeeping: continuous arc length travelled, and the lap it makes
    prevS: s,
    prog: 0,
    hint: START.index,
    lat,
    latBias: 0,
    finished: false,
    finishTime: 0,
    lineCrossed: false,
    lapTimes: [],
    lapStart: 0,
    offTrack: false,
    rumble: 0,
  };
}

export function createRace(seed) {
  const rng = makeRng(seed * 31 + 7);
  const cars = GRID_ORDER.map((kind, slot) => makeCar(kind, slot));
  cars.forEach((car, i) => {
    if (car.kind !== 'player') car.latBias = (i - 2) * 4 + (rng() - 0.5) * 5;
  });
  const player = cars.find((c) => c.kind === 'player');
  return {
    cars,
    player,
    phase: 'count', // count -> run -> done
    countT: 0,
    lastCount: 4,
    time: 0,
    events: [],
    seed,
  };
}

export function carLap(car) {
  return Math.min(LAPS, Math.floor(Math.max(0, raceDist(car)) / TRACK_LENGTH) + 1);
}

/** Distance past the start line: progress is timed from the grid slot, races from the line. */
export function raceDist(car) {
  return car.prog - GRID_BACK[car.slot];
}

export function standings(race) {
  return [...race.cars].sort((a, b) => {
    if (a.finished && b.finished) return a.finishTime - b.finishTime;
    if (a.finished) return -1;
    if (b.finished) return 1;
    return raceDist(b) - raceDist(a);
  });
}

export function playerPosition(race) {
  return standings(race).indexOf(race.player) + 1;
}

/** The player's autopilot: the input a steady driver would give, used by staged screenshots.
 *  It drives to a touring pace, not the car's limit — a mid-pack run makes a better picture
 *  than a walkover, and the car's real pace is for the person holding the keys. */
const DEMO = { grip: 262, top: 428 };
export function autopilotInput(race) {
  const car = race.player;
  const look = 46 + car.v * 0.34;
  const aheadS = car.prevS + look;
  const target = pointAt(aheadS);
  const latT = racingLat(aheadS, 0);
  const tx = target.x + target.nx * latT;
  const ty = target.y + target.ny * latT;
  let diff = Math.atan2(ty - car.y, tx - car.x) - car.angle;
  while (diff > Math.PI) diff -= 2 * Math.PI;
  while (diff < -Math.PI) diff += 2 * Math.PI;
  const steer = Math.max(-1, Math.min(1, diff * 2.4));
  let limit = Infinity;
  for (const d of [0, 50, 110, 190]) limit = Math.min(limit, cornerSpeed(car.prevS + d, DEMO.grip, DEMO.top));
  return {
    left: steer < -0.08,
    right: steer > 0.08,
    steer,
    up: car.v < limit - 6,
    down: car.v > limit + 26,
  };
}

function stepPlayer(race, dt, input) {
  const car = race.player;
  const steer = input.steer !== undefined ? input.steer : (input.left ? -1 : 0) + (input.right ? 1 : 0);
  car.steerVis += (steer - car.steerVis) * Math.min(1, dt * 10);
  if (race.phase === 'run' || race.phase === 'done') {
    if (input.up) car.v += PLAYER.accel * (1 - car.v / PLAYER.top) * dt;
    if (input.down) car.v -= PLAYER.brake * dt;
    car.v -= car.v * 0.22 * dt; // rolling drag
    if (car.offTrack && car.v > 148) car.v -= 300 * dt; // grass drags hard
    if (car.v < 0) car.v = 0;
    const bite = Math.min(1, car.v / 130) * (1 - 0.32 * (car.v / PLAYER.top));
    car.angle += car.steerVis * 2.55 * bite * dt * (car.v > 4 ? 1 : 0);
    car.x += Math.cos(car.angle) * car.v * dt;
    car.y += Math.sin(car.angle) * car.v * dt;
  }
  const n = nearest(car.x, car.y, car.hint);
  car.hint = n.index;
  car.offTrack = n.dist > HALF_W - 4;
  car.rumble = car.offTrack && car.v > 60 ? Math.min(1, car.rumble + dt * 6) : Math.max(0, car.rumble - dt * 6);
  const ds = wrapDelta(n.s - car.prevS);
  if (Math.abs(ds) < 120) {
    const before = Math.floor(Math.max(0, raceDist(car)) / TRACK_LENGTH);
    car.prog += ds;
    const after = Math.floor(Math.max(0, raceDist(car)) / TRACK_LENGTH);
    if (!car.lineCrossed && raceDist(car) >= 0) { car.lineCrossed = true; car.lapStart = race.time; }
    if (race.phase !== 'count' && after > before) onLap(race, car);
  }
  car.prevS = n.s;
  car.lat = n.lateral;
}

function stepRival(race, dt, car) {
  const skill = RIVAL_SKILL[Number(car.kind.slice(5))];
  if (race.phase === 'run' || race.phase === 'done') {
    let limit = Infinity;
    for (const d of [0, 45, 100, 175]) limit = Math.min(limit, cornerSpeed(car.prevS + d, skill.grip, skill.top));
    // Do not rear-end the car ahead: match its pace and swing wide instead.
    for (const other of race.cars) {
      if (other === car) continue;
      const gap = raceDist(other) - raceDist(car);
      if (gap > 0 && gap < 40 && Math.abs(other.lat - car.lat) < 22) {
        limit = Math.min(limit, other.v + 8);
      }
    }
    if (car.v < limit) car.v = Math.min(limit, car.v + 235 * dt * (1 - car.v / skill.top));
    else car.v = Math.max(limit, car.v - 470 * dt);
    const latT = racingLat(car.prevS + 52, car.latBias) + Math.sin(car.prevS * 0.004 + car.slot * 2.1) * 3;
    car.lat += Math.max(-26 * dt, Math.min(26 * dt, (latT - car.lat) * dt * 1.7));
    const before = Math.floor(Math.max(0, raceDist(car)) / TRACK_LENGTH);
    car.prog += car.v * dt;
    const after = Math.floor(Math.max(0, raceDist(car)) / TRACK_LENGTH);
    if (!car.lineCrossed && raceDist(car) >= 0) { car.lineCrossed = true; car.lapStart = race.time; }
    if (race.phase !== 'count' && after > before) onLap(race, car);
  }
  const s = START.s - GRID_BACK[car.slot] + car.prog;
  const p = pointAt(s);
  car.x = p.x + p.nx * car.lat;
  car.y = p.y + p.ny * car.lat;
  car.angle = p.angle + Math.max(-0.3, Math.min(0.3, (racingLat(s + 52, car.latBias) - car.lat) * 0.012));
  car.prevS = ((s % TRACK_LENGTH) + TRACK_LENGTH) % TRACK_LENGTH;
  car.offTrack = false;
}

function onLap(race, car) {
  const lapTime = race.time - car.lapStart;
  car.lapTimes.push(lapTime);
  car.lapStart = race.time;
  if (raceDist(car) >= LAPS * TRACK_LENGTH && !car.finished) {
    car.finished = true;
    car.finishTime = race.time;
    if (car.kind === 'player' && race.phase === 'run') {
      race.events.push('finish');
      race.phase = 'done';
      race.doneT = 0;
    }
  } else if (car.kind === 'player' && race.phase === 'run') {
    race.events.push(carLap(car) === LAPS ? 'finalLap' : 'lap');
  }
}

/** Simple car-to-car contact for the player: a nudge and a scrub of speed, never a spin. */
function collide(race) {
  const p = race.player;
  for (const other of race.cars) {
    if (other === p) continue;
    const dx = p.x - other.x;
    const dy = p.y - other.y;
    const d = Math.hypot(dx, dy);
    if (d > 0.01 && d < 30) {
      const push = (30 - d) / 30;
      p.x += (dx / d) * push * 3.2;
      p.y += (dy / d) * push * 3.2;
      p.v *= 1 - push * 0.05;
    }
  }
}

/** One fixed step of the whole race. Input: {up, down, left, right} (or an autopilot's). */
export function stepRace(race, dt, input) {
  race.events.length = 0;
  if (race.phase === 'count') {
    race.countT += dt;
    const shown = 3 - Math.floor(race.countT);
    if (shown !== race.lastCount && shown >= 0) {
      race.lastCount = shown;
      race.events.push(shown === 0 ? 'go' : 'beep');
    }
    if (race.countT >= 3) {
      race.phase = 'run';
      race.time = 0;
      race.cars.forEach((c) => { c.lapStart = 0; });
    }
  } else {
    race.time += dt;
    if (race.phase === 'done') race.doneT = (race.doneT ?? 0) + dt;
  }
  const effective = race.phase === 'count' ? { up: false, down: false, left: false, right: false, steer: 0 } : input;
  stepPlayer(race, dt, effective);
  for (const car of race.cars) if (car.kind !== 'player') stepRival(race, dt, car);
  collide(race);
  return race.events;
}

/** Speed shown on the dash: a flattering but honest scale, km/h. */
export function kmh(car) {
  return Math.round(car.v * 0.52);
}

export function formatTime(t) {
  if (!Number.isFinite(t) || t === 0) return '--:--.--';
  const m = Math.floor(t / 60);
  const s = t - m * 60;
  return `${m}:${s.toFixed(2).padStart(5, '0')}`;
}

export function bestLap(car) {
  return car.lapTimes.length ? Math.min(...car.lapTimes) : 0;
}
