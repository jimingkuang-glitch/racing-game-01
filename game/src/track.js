// The Coral Coast Circuit: a closed Catmull-Rom spline through fourteen control points,
// sampled once into an arc-length table every rule reads from — where the tarmac is, how
// sharp the next bend is, and where the start line sits. Decorations (trees, tyre stacks,
// sand traps, the grandstand, the infield pond) are placed from the same seeded stream and
// kept clear of the racing surface by distance checks against the samples.

import { makeRng, range } from './rng.js';

export const FIELD = { width: 1280, height: 720 };

/** Half the track's width: the tarmac runs this far either side of the centreline. */
export const HALF_W = 44;

/** The simulation's fixed step, in seconds: 60 updates a second whatever the display's rate. */
export const STEP = 1 / 60;

// Control points drawn on a 1280x720 drafting board, then stretched about its centre so
// the circuit fills the field with a car's width of grass to spare on every side.
const BOARD = [
  [300, 585], [560, 610], [830, 590], [1010, 520],
  [1095, 400], [1035, 265], [1105, 150], [905, 105],
  [720, 175], [545, 110], [350, 130], [185, 225],
  [140, 380], [185, 505],
];
const CONTROL = BOARD.map(([x, y]) => [624 + (x - 624) * 1.07, 357 + (y - 357) * 1.10]);

const PER_SEGMENT = 20;

// The closed spline, sampled evenly in its parameter and then re-walked by arc length.
function sampleSpline() {
  const pts = [];
  const n = CONTROL.length;
  for (let i = 0; i < n; i += 1) {
    const p0 = CONTROL[(i + n - 1) % n];
    const p1 = CONTROL[i];
    const p2 = CONTROL[(i + 1) % n];
    const p3 = CONTROL[(i + 2) % n];
    for (let j = 0; j < PER_SEGMENT; j += 1) {
      const t = j / PER_SEGMENT;
      const t2 = t * t;
      const t3 = t2 * t;
      pts.push([
        0.5 * (2 * p1[0] + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
        0.5 * (2 * p1[1] + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3),
      ]);
    }
  }
  return pts;
}

function buildTable() {
  const raw = sampleSpline();
  const count = raw.length;
  const samples = [];
  let length = 0;
  for (let i = 0; i < count; i += 1) {
    const [x, y] = raw[i];
    if (i > 0) length += Math.hypot(x - raw[i - 1][0], y - raw[i - 1][1]);
    samples.push({ x, y, s: length });
  }
  const total = length + Math.hypot(samples[0].x - samples[count - 1].x, samples[0].y - samples[count - 1].y);
  for (let i = 0; i < count; i += 1) {
    const a = samples[(i + count - 1) % count];
    const b = samples[(i + 1) % count];
    let tx = b.x - a.x;
    let ty = b.y - a.y;
    const m = Math.hypot(tx, ty) || 1;
    tx /= m;
    ty /= m;
    samples[i].tx = tx;
    samples[i].ty = ty;
    samples[i].nx = ty; // normal: the tangent turned a quarter turn, used consistently everywhere
    samples[i].ny = -tx;
    samples[i].angle = Math.atan2(ty, tx);
  }
  const ds = (total / count) || 1;
  for (let i = 0; i < count; i += 1) {
    const a = samples[(i + count - 1) % count];
    const b = samples[(i + 1) % count];
    let d = b.angle - a.angle;
    while (d > Math.PI) d -= 2 * Math.PI;
    while (d < -Math.PI) d += 2 * Math.PI;
    samples[i].curve = d / (2 * ds); // signed curvature, per pixel
  }
  return { samples, total };
}

const TABLE = buildTable();

export const SAMPLES = TABLE.samples;
export const TRACK_LENGTH = TABLE.total;

/** The sample nearest the start gantry on the home straight: the start/finish line. */
export const START = (() => {
  let best = 0;
  let bestD = Infinity;
  for (let i = 0; i < SAMPLES.length; i += 1) {
    const d = Math.hypot(SAMPLES[i].x - 420, SAMPLES[i].y - 625);
    if (d < bestD) { bestD = d; best = i; }
  }
  return { index: best, s: SAMPLES[best].s };
})();

function wrapS(s) {
  let v = s % TRACK_LENGTH;
  if (v < 0) v += TRACK_LENGTH;
  return v;
}

/** The sample index whose arc length is at or just below s. */
function indexAt(s) {
  const v = wrapS(s);
  let lo = 0;
  let hi = SAMPLES.length - 1;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (SAMPLES[mid].s <= v) lo = mid; else hi = mid - 1;
  }
  return lo;
}

/** A point on the circuit at arc length s: position, heading and signed curvature. */
export function pointAt(s) {
  const i = indexAt(s);
  const a = SAMPLES[i];
  const b = SAMPLES[(i + 1) % SAMPLES.length];
  const segLen = ((b.s - a.s + TRACK_LENGTH) % TRACK_LENGTH) || 1;
  const f = Math.min(1, Math.max(0, (wrapS(s) - a.s) / segLen));
  return {
    x: a.x + (b.x - a.x) * f,
    y: a.y + (b.y - a.y) * f,
    tx: a.tx + (b.tx - a.tx) * f,
    ty: a.ty + (b.ty - a.ty) * f,
    nx: a.nx + (b.nx - a.nx) * f,
    ny: a.ny + (b.ny - a.ny) * f,
    angle: a.angle,
    curve: a.curve + (b.curve - a.curve) * f,
  };
}

/**
 * The nearest centreline sample to (x, y). With a hint, only a window around it is searched
 * (a car cannot teleport); without one the whole table is scanned. Returns the sample's
 * index, the distance, the arc length and the signed lateral offset along the normal.
 */
export function nearest(x, y, hint) {
  const count = SAMPLES.length;
  let best = -1;
  let bestD2 = Infinity;
  const scan = (i) => {
    const sm = SAMPLES[i];
    const d2 = (sm.x - x) * (sm.x - x) + (sm.y - y) * (sm.y - y);
    if (d2 < bestD2) { bestD2 = d2; best = i; }
  };
  if (hint === undefined || hint < 0) {
    for (let i = 0; i < count; i += 1) scan(i);
  } else {
    for (let k = -30; k <= 30; k += 1) scan(((hint + k) % count + count) % count);
  }
  const sm = SAMPLES[best];
  const lateral = (x - sm.x) * sm.nx + (y - sm.y) * sm.ny;
  return { index: best, dist: Math.sqrt(bestD2), s: sm.s, lateral };
}

/** The fastest sane speed (px/s) for the bend at arc length s: grip over curvature. */
export function cornerSpeed(s, grip, topSpeed) {
  const c = Math.abs(pointAt(s).curve);
  if (c < 1e-6) return topSpeed;
  return Math.min(topSpeed, Math.sqrt(grip / c));
}

/** Decorations placed once per seed, always clear of the tarmac. */
export function buildDecor(seed) {
  const rng = makeRng(seed * 7919 + 13);
  const clear = (x, y, margin) => {
    for (let i = 0; i < SAMPLES.length; i += 4) {
      const sm = SAMPLES[i];
      if (Math.hypot(sm.x - x, sm.y - y) < HALF_W + margin) return false;
    }
    return true;
  };
  const trees = [];
  let guard = 0;
  while (trees.length < 46 && guard < 900) {
    guard += 1;
    const x = range(rng, 30, FIELD.width - 30);
    const y = range(rng, 30, FIELD.height - 30);
    if (!clear(x, y, 30)) continue;
    if (trees.some((t) => Math.hypot(t.x - x, t.y - y) < 44)) continue;
    trees.push({ x, y, r: range(rng, 13, 24), tone: rng() });
  }
  const tyres = [];
  for (let i = 0; i < SAMPLES.length; i += 7) {
    const sm = SAMPLES[i];
    if (Math.abs(sm.curve) < 0.0028) continue;
    const side = sm.curve > 0 ? -1 : 1; // outside of the bend
    const x = sm.x + sm.nx * side * (HALF_W + 17);
    const y = sm.y + sm.ny * side * (HALF_W + 17);
    if (x < 16 || y < 16 || x > FIELD.width - 16 || y > FIELD.height - 16) continue;
    if (tyres.some((t) => Math.hypot(t.x - x, t.y - y) < 30)) continue;
    tyres.push({ x, y });
  }
  const sands = [
    { x: 105, y: 205, rx: 62, ry: 40, rot: 0.6 },
    { x: 1175, y: 120, rx: 56, ry: 36, rot: -0.4 },
    { x: 1180, y: 470, rx: 50, ry: 34, rot: 0.3 },
  ].filter((s) => clear(s.x, s.y, -6));
  return {
    trees,
    tyres,
    sands,
    stand: { x: 452, y: 452, w: 216, h: 46 },
    pond: { x: 330, y: 330, rx: 52, ry: 34 },
  };
}
