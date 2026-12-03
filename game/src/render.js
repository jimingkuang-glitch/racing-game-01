// Everything the player sees, drawn on one canvas in a fixed 1280x720 world the boot code
// scales to the window: mown grass, the ribbon of tarmac with its kerbs and start line,
// trees and tyre stacks, five little cars, and the furniture of a race — lap counter,
// position, lap times, a big speed readout, a minimap, countdown, banners, and the title
// and results screens that bookend it.

import { FIELD, HALF_W, SAMPLES, START, TRACK_LENGTH, pointAt } from './track.js';
import { LAPS, bestLap, carLap, formatTime, kmh, playerPosition, raceDist, standings } from './cars.js';
import { makeRng } from './rng.js';

const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';
const INK = '#eef3f6';
const MUTED = '#9fb2bd';
const CORAL = '#ff5340';

// Grass speckle and grandstand crowd, placed once from fixed seeds (never from Math.random,
// so a screenshot is the same picture every time it is taken).
const SPECKLE = (() => {
  const rng = makeRng(4242);
  const dots = [];
  for (let i = 0; i < 700; i += 1) dots.push({ x: rng() * FIELD.width, y: rng() * FIELD.height, r: 1 + rng() * 2.2, a: 0.03 + rng() * 0.05, light: rng() > 0.5 });
  return dots;
})();
const CROWD = (() => {
  const rng = makeRng(777);
  const dots = [];
  const colours = ['#f2f2f2', '#ffd23e', '#ff8a5c', '#7ec8f7', '#f78fb3', '#b8f77e', '#e8e8ec'];
  for (let row = 0; row < 5; row += 1) {
    for (let col = 0; col < 34; col += 1) {
      dots.push({ dx: 10 + col * 5.9 + rng() * 2, dy: 12 + row * 6.4, c: colours[Math.floor(rng() * colours.length)] });
    }
  }
  return dots;
})();

function rr(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function panel(ctx, x, y, w, h) {
  rr(ctx, x, y, w, h, 10);
  ctx.fillStyle = 'rgba(8, 15, 20, 0.66)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.16)';
  ctx.lineWidth = 1;
  ctx.stroke();
}

function text(ctx, str, x, y, size, colour, align = 'left', weight = 700, spacing = 0) {
  ctx.fillStyle = colour;
  ctx.font = `${weight} ${size}px ${FONT}`;
  ctx.textAlign = align;
  ctx.textBaseline = 'alphabetic';
  if (spacing > 0 && 'letterSpacing' in ctx) ctx.letterSpacing = `${spacing}px`;
  ctx.fillText(str, x, y);
  if (spacing > 0 && 'letterSpacing' in ctx) ctx.letterSpacing = '0px';
}

function drawGrass(ctx, decor) {
  ctx.fillStyle = '#3f9a4e';
  ctx.fillRect(0, 0, FIELD.width, FIELD.height);
  ctx.save();
  ctx.translate(FIELD.width / 2, FIELD.height / 2);
  ctx.rotate(-0.32);
  for (let i = -12; i < 12; i += 1) {
    if (i % 2 === 0) continue;
    ctx.fillStyle = 'rgba(255, 255, 255, 0.05)';
    ctx.fillRect(i * 92, -900, 92, 1800);
  }
  ctx.restore();
  for (const d of SPECKLE) {
    ctx.fillStyle = d.light ? `rgba(255,255,255,${d.a})` : `rgba(0,60,10,${d.a})`;
    ctx.beginPath();
    ctx.arc(d.x, d.y, d.r, 0, Math.PI * 2);
    ctx.fill();
  }
  for (const s of decor.sands) {
    ctx.save();
    ctx.translate(s.x, s.y);
    ctx.rotate(s.rot);
    ctx.fillStyle = '#c8a86a';
    ctx.beginPath();
    ctx.ellipse(0, 0, s.rx + 6, s.ry + 6, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#dcbd7d';
    ctx.beginPath();
    ctx.ellipse(0, 0, s.rx, s.ry, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
  // The infield pond.
  const p = decor.pond;
  ctx.fillStyle = '#8a6f45';
  ctx.beginPath();
  ctx.ellipse(p.x, p.y, p.rx + 7, p.ry + 7, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#3d8bc2';
  ctx.beginPath();
  ctx.ellipse(p.x, p.y, p.rx, p.ry, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.20)';
  ctx.beginPath();
  ctx.ellipse(p.x - 12, p.y - 8, p.rx * 0.5, p.ry * 0.42, -0.3, 0, Math.PI * 2);
  ctx.fill();
  // Painted on the infield grass, as circuits do.
  ctx.save();
  ctx.translate(648, 338);
  ctx.rotate(-0.045);
  text(ctx, 'CORAL COAST', 0, 0, 54, 'rgba(255,255,255,0.13)', 'center', 800, 2);
  text(ctx, 'GRAND PRIX', 0, 34, 25, 'rgba(255,255,255,0.11)', 'center', 800, 10);
  ctx.restore();
}

function pathOf(samples, offset) {
  const pts = [];
  for (const sm of samples) pts.push([sm.x + sm.nx * offset, sm.y + sm.ny * offset]);
  return pts;
}

function strokePath(ctx, pts, close = true) {
  ctx.beginPath();
  pts.forEach(([x, y], i) => (i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y)));
  if (close) ctx.closePath();
  ctx.stroke();
}

function drawTrack(ctx) {
  const pts = SAMPLES.map((sm) => [sm.x, sm.y]);
  // Kerbs: alternating red and white, one arc-length beat at a time.
  for (let i = 0; i < SAMPLES.length; i += 1) {
    const a = SAMPLES[i];
    const b = SAMPLES[(i + 1) % SAMPLES.length];
    ctx.strokeStyle = Math.floor(a.s / 27) % 2 === 0 ? '#d23b2e' : '#f0efe9';
    ctx.lineWidth = HALF_W * 2 + 15;
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
    ctx.stroke();
  }
  ctx.lineJoin = 'round';
  ctx.strokeStyle = '#33373d';
  ctx.lineWidth = HALF_W * 2 + 2;
  strokePath(ctx, pts);
  ctx.strokeStyle = '#3d4249';
  ctx.lineWidth = HALF_W * 2 - 12;
  strokePath(ctx, pts);
  ctx.strokeStyle = 'rgba(0,0,0,0.07)';
  ctx.lineWidth = 34;
  strokePath(ctx, pts);
  // White edge lines.
  ctx.strokeStyle = 'rgba(240,244,246,0.92)';
  ctx.lineWidth = 3.5;
  strokePath(ctx, pathOf(SAMPLES, HALF_W - 4));
  strokePath(ctx, pathOf(SAMPLES, -(HALF_W - 4)));
  drawStartLine(ctx);
  drawGantry(ctx);
}

function drawStartLine(ctx) {
  const p = pointAt(START.s);
  const rows = 2;
  const cols = 10;
  const depth = 15;
  const w = (HALF_W * 2) / cols;
  for (let r = 0; r < rows; r += 1) {
    for (let c = 0; c < cols; c += 1) {
      const along = -HALF_W + c * w;
      const back = -depth / 2 + r * (depth / rows);
      const cx = p.x + p.nx * along + p.tx * back;
      const cy = p.y + p.ny * along + p.ty * back;
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(p.angle);
      ctx.fillStyle = (r + c) % 2 === 0 ? '#14161a' : '#f4f4f0';
      ctx.fillRect(-w / 2, -depth / rows / 2, w, depth / rows);
      ctx.restore();
    }
  }
}

function drawGantry(ctx) {
  // The gantry stands just past the line, so the checkers and the banner each read cleanly.
  const p = pointAt(START.s + 20);
  for (const side of [-1, 1]) {
    const x = p.x + p.nx * side * (HALF_W + 9);
    const y = p.y + p.ny * side * (HALF_W + 9);
    ctx.fillStyle = '#22262c';
    ctx.beginPath();
    ctx.arc(x, y, 5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#454c55';
    ctx.beginPath();
    ctx.arc(x, y, 2.6, 0, Math.PI * 2);
    ctx.fill();
  }
  const bw = HALF_W * 2 + 18;
  ctx.save();
  ctx.translate(p.x, p.y);
  ctx.rotate(p.angle);
  ctx.fillStyle = 'rgba(10, 14, 18, 0.88)';
  rr(ctx, -7, -bw / 2, 14, bw, 4);
  ctx.fill();
  ctx.save();
  ctx.rotate(Math.PI / 2);
  text(ctx, 'CORAL COAST GP', 0, 4.5, 10.5, '#ffffff', 'center', 800, 1);
  ctx.restore();
  ctx.restore();
}

function drawDecorations(ctx, decor) {
  // Grandstand in the infield, facing the home straight.
  const st = decor.stand;
  ctx.fillStyle = 'rgba(0,0,0,0.20)';
  rr(ctx, st.x + 5, st.y + 7, st.w, st.h, 8);
  ctx.fill();
  ctx.fillStyle = '#7a828c';
  rr(ctx, st.x, st.y, st.w, st.h, 8);
  ctx.fill();
  ctx.fillStyle = '#565e68';
  rr(ctx, st.x, st.y, st.w, 15, 8);
  ctx.fill();
  text(ctx, 'GRANDSTAND', st.x + st.w / 2, st.y + 11.5, 9, '#e8edf1', 'center', 800, 2);
  for (const d of CROWD) {
    ctx.fillStyle = d.c;
    ctx.fillRect(st.x + d.dx, st.y + d.dy, 3.4, 3.4);
  }
  // Tyre stacks on the outsides of bends.
  for (const t of decor.tyres) {
    const rings = ['#e8e8e8', '#d23b2e', '#e8e8e8'];
    rings.forEach((c, i) => {
      ctx.fillStyle = c;
      ctx.beginPath();
      ctx.arc(t.x, t.y, 7.5 - i * 0.7, 0, Math.PI * 2);
      ctx.fill();
    });
    ctx.fillStyle = '#22262c';
    ctx.beginPath();
    ctx.arc(t.x, t.y, 3, 0, Math.PI * 2);
    ctx.fill();
  }
  // Trees last among the scenery, so their canopies shade the grass, never the road
  // (they are placed clear of it).
  for (const t of decor.trees) {
    ctx.fillStyle = 'rgba(0,0,0,0.18)';
    ctx.beginPath();
    ctx.ellipse(t.x + 5, t.y + 7, t.r * 1.05, t.r * 0.7, 0, 0, Math.PI * 2);
    ctx.fill();
    const greens = ['#2e7d32', '#359846', '#43a047'];
    ctx.fillStyle = greens[Math.floor(t.tone * 3) % 3];
    ctx.beginPath();
    ctx.arc(t.x, t.y, t.r, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = greens[(Math.floor(t.tone * 3) + 1) % 3];
    ctx.beginPath();
    ctx.arc(t.x - t.r * 0.3, t.y - t.r * 0.25, t.r * 0.66, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.13)';
    ctx.beginPath();
    ctx.arc(t.x - t.r * 0.38, t.y - t.r * 0.4, t.r * 0.3, 0, Math.PI * 2);
    ctx.fill();
  }
}

export function drawCar(ctx, car, isPlayer, time) {
  ctx.save();
  ctx.translate(car.x, car.y);
  ctx.fillStyle = 'rgba(0,0,0,0.28)';
  ctx.beginPath();
  ctx.ellipse(2.5, 4, 19, 10.5, car.angle, 0, Math.PI * 2);
  ctx.fill();
  ctx.rotate(car.angle);
  if (car.rumble > 0.25) ctx.translate((Math.sin(time * 90) * 1.1) * car.rumble, (Math.cos(time * 83) * 1.1) * car.rumble);
  // Wheels; the front pair turns with the steering.
  ctx.fillStyle = '#14161a';
  const wheel = (x, y, steer) => {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(steer);
    rr(ctx, -4.6, -2.6, 9.2, 5.2, 2);
    ctx.fill();
    ctx.restore();
  };
  wheel(11.5, -10.6, car.steerVis * 0.42);
  wheel(11.5, 10.6, car.steerVis * 0.42);
  wheel(-12, -10.6, 0);
  wheel(-12, 10.6, 0);
  // Rear wing and nose wing.
  ctx.fillStyle = '#22262c';
  rr(ctx, -19.5, -11, 4.6, 22, 2);
  ctx.fill();
  rr(ctx, 16.8, -11.5, 3.6, 23, 2);
  ctx.fill();
  // Body: a tapered single-seater silhouette.
  ctx.fillStyle = car.colour;
  ctx.beginPath();
  ctx.moveTo(20, 0);
  ctx.quadraticCurveTo(15, -6.4, 6, -7.6);
  ctx.lineTo(-13, -9.2);
  ctx.quadraticCurveTo(-18.5, -8.6, -18.5, 0);
  ctx.quadraticCurveTo(-18.5, 8.6, -13, 9.2);
  ctx.lineTo(6, 7.6);
  ctx.quadraticCurveTo(15, 6.4, 20, 0);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = 'rgba(0,0,0,0.25)';
  ctx.lineWidth = 1;
  ctx.stroke();
  // Centre stripe and cockpit.
  ctx.fillStyle = 'rgba(255,255,255,0.88)';
  ctx.fillRect(2, -2.1, 17, 4.2);
  ctx.fillStyle = '#191d23';
  ctx.beginPath();
  ctx.ellipse(-3.5, 0, 8.6, 5.9, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = isPlayer ? '#ffd23e' : '#f2f2f2';
  ctx.beginPath();
  ctx.arc(-3.5, 0, 3.3, 0, Math.PI * 2);
  ctx.fill();
  // Number roundel.
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(-13.5, 0, 4.4, 0, Math.PI * 2);
  ctx.fill();
  text(ctx, String(car.slot + 1), -13.5, 3.1, 8, '#14161a', 'center', 800);
  ctx.restore();
  if (isPlayer) {
    // A marker over the player's car, bobbing gently: you, here.
    const bob = Math.sin(time * 3.2) * 2.2;
    ctx.save();
    ctx.translate(car.x, car.y - 30 + bob);
    ctx.fillStyle = '#ffd23e';
    ctx.strokeStyle = 'rgba(0,0,0,0.35)';
    ctx.beginPath();
    ctx.moveTo(0, 7);
    ctx.lineTo(-6.5, -3);
    ctx.lineTo(6.5, -3);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }
}

function drawMinimap(ctx, race) {
  const x = 16;
  const y = FIELD.height - 138;
  const w = 178;
  const h = 122;
  panel(ctx, x, y, w, h);
  let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
  for (const sm of SAMPLES) {
    minX = Math.min(minX, sm.x); maxX = Math.max(maxX, sm.x);
    minY = Math.min(minY, sm.y); maxY = Math.max(maxY, sm.y);
  }
  const sc = Math.min((w - 22) / (maxX - minX), (h - 22) / (maxY - minY));
  const ox = x + (w - (maxX - minX) * sc) / 2;
  const oy = y + (h - (maxY - minY) * sc) / 2;
  const map = (px, py) => [ox + (px - minX) * sc, oy + (py - minY) * sc];
  ctx.strokeStyle = '#596270';
  ctx.lineWidth = 5;
  strokePath(ctx, SAMPLES.map((sm) => map(sm.x, sm.y)));
  ctx.strokeStyle = '#d7dee5';
  ctx.lineWidth = 1.4;
  strokePath(ctx, SAMPLES.map((sm) => map(sm.x, sm.y)));
  const sp = pointAt(START.s);
  const [sx, sy] = map(sp.x, sp.y);
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(sx - 1, sy - 4, 2, 8);
  for (const car of race.cars) {
    const [cx, cy] = map(car.x, car.y);
    ctx.fillStyle = car.colour;
    ctx.beginPath();
    ctx.arc(cx, cy, car.kind === 'player' ? 4 : 3.2, 0, Math.PI * 2);
    ctx.fill();
    if (car.kind === 'player') {
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1.4;
      ctx.stroke();
    }
  }
  text(ctx, 'CIRCUIT', x + 10, y + 15, 9, MUTED, 'left', 800, 2);
}

function drawHud(ctx, race, time) {
  const player = race.player;
  const lap = carLap(player);
  const pos = playerPosition(race);
  // Lap and position, top left.
  panel(ctx, 16, 16, 168, 84);
  text(ctx, `LAP ${lap}/${LAPS}`, 30, 52, 30, INK, 'left', 800);
  const suffix = ['ST', 'ND', 'RD', 'TH', 'TH'][pos - 1];
  text(ctx, `${pos}${suffix}`, 30, 86, 21, pos === 1 ? '#ffd23e' : CORAL, 'left', 800);
  text(ctx, 'POSITION', 92, 86, 10, MUTED, 'left', 700, 1);
  // Lap progress bar under the lap panel.
  const frac = Math.max(0, Math.min(1, (raceDist(player) % TRACK_LENGTH) / TRACK_LENGTH));
  ctx.fillStyle = 'rgba(255,255,255,0.14)';
  rr(ctx, 16, 106, 168, 6, 3);
  ctx.fill();
  ctx.fillStyle = CORAL;
  rr(ctx, 16, 106, 168 * frac, 6, 3);
  ctx.fill();
  // Times, top right.
  panel(ctx, FIELD.width - 216, 16, 200, 84);
  const cur = player.finished
    ? (player.lapTimes[player.lapTimes.length - 1] ?? 0)
    : (race.phase === 'run' || race.phase === 'done' ? race.time - player.lapStart : 0);
  text(ctx, 'TIME', FIELD.width - 202, 38, 10, MUTED, 'left', 700, 1);
  text(ctx, formatTime(race.time), FIELD.width - 202, 62, 20, INK, 'left', 800);
  text(ctx, `BEST ${formatTime(bestLap(player))}`, FIELD.width - 202, 86, 12.5, '#ffd23e', 'left', 700);
  text(ctx, `LAP ${formatTime(cur)}`, FIELD.width - 96, 86, 12.5, MUTED, 'left', 700);
  // Speed, bottom right: the number a racing game is judged by at a glance.
  panel(ctx, FIELD.width - 196, FIELD.height - 118, 180, 102);
  const v = kmh(player);
  text(ctx, String(v), FIELD.width - 106, FIELD.height - 44, 52, INK, 'center', 800);
  text(ctx, 'km/h', FIELD.width - 106, FIELD.height - 24, 11, MUTED, 'center', 700, 2);
  ctx.fillStyle = 'rgba(255,255,255,0.14)';
  rr(ctx, FIELD.width - 182, FIELD.height - 108, 152, 7, 3.5);
  ctx.fill();
  ctx.fillStyle = v > 190 ? CORAL : '#57c465';
  rr(ctx, FIELD.width - 182, FIELD.height - 108, 152 * Math.min(1, player.v / 462), 7, 3.5);
  ctx.fill();
  if (player.offTrack && race.phase === 'run') {
    text(ctx, 'OFF TRACK!', FIELD.width - 106, FIELD.height - 128, 14, '#ff7a6b', 'center', 800, 1);
  }
  drawMinimap(ctx, race);
}

function banner(ctx, str, sub, colour = '#ffffff') {
  ctx.fillStyle = 'rgba(6, 12, 16, 0.45)';
  ctx.fillRect(0, FIELD.height / 2 - 64, FIELD.width, 128);
  text(ctx, str, FIELD.width / 2, FIELD.height / 2 + 16, 62, colour, 'center', 800, 2);
  if (sub) text(ctx, sub, FIELD.width / 2, FIELD.height / 2 + 48, 16, MUTED, 'center', 700, 2);
}

function checkers(ctx, x, y, w, h, cell) {
  for (let r = 0; r < Math.floor(h / cell); r += 1) {
    for (let c = 0; c < Math.floor(w / cell); c += 1) {
      ctx.fillStyle = (r + c) % 2 === 0 ? '#14161a' : '#f4f4f0';
      ctx.fillRect(x + c * cell, y + r * cell, cell, cell);
    }
  }
}

function drawTitle(ctx, time) {
  ctx.fillStyle = 'rgba(5, 18, 10, 0.52)';
  ctx.fillRect(0, 0, FIELD.width, FIELD.height);
  const cx = FIELD.width / 2;
  checkers(ctx, cx - 190, 148, 380, 26, 13);
  text(ctx, 'CORAL COAST', cx, 268, 76, '#ffffff', 'center', 800, 2);
  text(ctx, 'GRAND PRIX', cx, 316, 34, CORAL, 'center', 800, 14);
  text(ctx, 'Three laps of the harbour circuit · five cars · one winner', cx, 356, 17, '#cfe0d8', 'center', 600);
  panel(ctx, cx - 250, 396, 500, 108);
  text(ctx, 'DRIVE', cx - 226, 424, 12, MUTED, 'left', 800, 2);
  text(ctx, '↑ / W  accelerate        ↓ / S  brake', cx - 226, 452, 16.5, INK, 'left', 600);
  text(ctx, '← → / A D  steer          R  restart race', cx - 226, 480, 16.5, INK, 'left', 600);
  if (Math.floor(time * 1.6) % 2 === 0) {
    text(ctx, 'PRESS ENTER OR CLICK TO RACE', cx, 566, 21, '#ffd23e', 'center', 800, 2);
  }
}

function drawResults(ctx, race) {
  ctx.fillStyle = 'rgba(5, 14, 10, 0.55)';
  ctx.fillRect(0, 0, FIELD.width, FIELD.height);
  const cx = FIELD.width / 2;
  const w = 560;
  const h = 356;
  const x = cx - w / 2;
  const y = 168;
  panel(ctx, x, y, w, h);
  checkers(ctx, x, y, w, 20, 10);
  text(ctx, 'RACE RESULTS', cx, y + 62, 30, INK, 'center', 800, 3);
  text(ctx, 'CORAL COAST GRAND PRIX · 3 LAPS', cx, y + 88, 12, MUTED, 'center', 700, 2);
  const rows = standings(race);
  rows.forEach((car, i) => {
    const ry = y + 118 + i * 38;
    if (car.kind === 'player') {
      ctx.fillStyle = 'rgba(255, 83, 64, 0.16)';
      rr(ctx, x + 14, ry - 24, w - 28, 32, 6);
      ctx.fill();
    }
    text(ctx, `${i + 1}`, x + 44, ry, 19, i === 0 ? '#ffd23e' : INK, 'center', 800);
    ctx.fillStyle = car.colour;
    rr(ctx, x + 66, ry - 14, 26, 12, 3);
    ctx.fill();
    text(ctx, car.kind === 'player' ? 'YOU' : car.name, x + 106, ry, 17, INK, 'left', 800, 1);
    const detail = car.finished ? formatTime(car.finishTime) : `${LAPS - carLap(car)} lap${LAPS - carLap(car) === 1 ? '' : 's'} to go`;
    text(ctx, detail, x + w - 150, ry, 16, MUTED, 'right', 700);
    text(ctx, `best ${formatTime(bestLap(car))}`, x + w - 30, ry, 13, MUTED, 'right', 600);
  });
  text(ctx, 'PRESS ENTER TO RACE AGAIN', cx, y + h - 18, 14, '#ffd23e', 'center', 800, 2);
}

function drawConfetti(ctx, time) {
  const rng = makeRng(2024);
  const colours = ['#ff5340', '#ffd23e', '#57c465', '#2f7fe0', '#f78fb3', '#ffffff'];
  for (let i = 0; i < 110; i += 1) {
    const bx = rng() * FIELD.width;
    const speed = 34 + rng() * 60;
    const off = rng() * FIELD.height;
    const y = ((off + time * speed) % (FIELD.height + 30)) - 15;
    const x = bx + Math.sin(time * 1.7 + i) * 14;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(time * (1 + (i % 5) * 0.4) + i);
    ctx.fillStyle = colours[i % colours.length];
    ctx.fillRect(-4, -2.4, 8, 4.8);
    ctx.restore();
  }
}

/**
 * One whole frame. `screen` is title | race | over; the race underneath always draws, so
 * the title and results sit over the circuit they are about.
 */
export function drawFrame(ctx, { race, decor, screen, time }) {
  drawGrass(ctx, decor);
  drawTrack(ctx);
  drawDecorations(ctx, decor);
  const ordered = [...race.cars].sort((a, b) => a.y - b.y);
  for (const car of ordered) drawCar(ctx, car, car.kind === 'player', time);
  if (screen === 'title') {
    drawTitle(ctx, time);
    return;
  }
  drawHud(ctx, race, time);
  if (race.phase === 'count') {
    const shown = Math.max(1, 3 - Math.floor(race.countT));
    banner(ctx, String(shown), 'GET READY', '#ffd23e');
  } else if (race.phase === 'run' && race.time < 0.8) {
    banner(ctx, 'GO!', '', '#57c465');
  } else if (race.phase === 'run' && carLap(race.player) === LAPS && race.player.lapTimes.length === LAPS - 1 && race.time - race.player.lapStart < 3) {
    banner(ctx, 'FINAL LAP', '', '#ffd23e');
  }
  if (screen !== 'over' && race.phase === 'done' && (race.doneT ?? 0) < 3.2) {
    const pos = playerPosition(race);
    banner(ctx, 'FINISH!', `YOU FINISHED ${pos}${['ST', 'ND', 'RD', 'TH', 'TH'][pos - 1]}`, '#ffffff');
    drawConfetti(ctx, time);
  }
  if (screen === 'over') {
    drawConfetti(ctx, time);
    drawResults(ctx, race);
  }
}
