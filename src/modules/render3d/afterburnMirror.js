// The Afterburn's burning strip in 3D (Maneuver synergy, see
// CardEffects.dropAfterburnPoints): the line a dash leaves on the ground,
// drawn into Renderer3D's shared batches. It belongs to the floor and stays
// where the dash passed, apart from the ship's jet: a soft ember-red glow on
// the floor over the whole reach it burns (the card's radius each side), a
// hot band along the line with a white-amber core while fresh, and embers
// and sparks popping up off it and falling back. Each point cools on its own
// life, white-amber → amber → orange → dull red, and is out with it.
// Jitter: glint of the point's place, phased by its own life (as the ion
// trail), so a strip looks the same at the same moment of the run.

import { glint, rgbOf, sceneX, sceneZ } from './batches.js';

const FLOOR_H = 0.6;
const BAND_H = 1.4;
// The floor glow, one soft light per point (they overlap along the line):
// size × the reach, alpha fresh and its crackle (± part, re-rolled
// FLOOR_FLICKER times a second), gain.
const FLOOR_SIZE = 3;
const FLOOR_ALPHA = 0.11;
const FLOOR_CRACKLE = 0.3;
const FLOOR_FLICKER = 14;
const FLOOR_GAIN = 1;
// The hot band and its core: [width fresh, width cold, gain]; the band's
// open ends taper off over BAND_CAP px. The band is ragged like a seam of
// coals: its width and gain at each point and between two points vary by ±
// BAND_JAG, re-rolled as the floor crackles.
const BAND = [7, 4, 1.1];
const CORE = [2.2, 1, 1.7];
const BAND_CAP = 4;
const BAND_JAG = 0.3;
// The last part of a point's life (× its life) fades it out, no pop.
const OUT_FADE = 0.12;
// Embers per point: their hop (period s, [min, + up to]), how many show
// (chance fresh, cold), how far out across the reach, height [min, + up to],
// size [min, + up to], gain.
const EMBERS = 3;
const EMBER_PERIOD = [0.15, 0.16];
const EMBER_SHOW = [0.8, 0.3];
const EMBER_SPREAD = 0.8;
const EMBER_RISE = [3, 10];
const EMBER_SIZE = [1.6, 1.4];
const EMBER_GAIN = 3.4;
// One spark per point: shows in the first SPARK_SNAP of a hop, at most this
// often (fresh), [min, + up to] px long.
const SPARK_SNAP = 0.35;
const SPARK_SHOW = 0.5;
const SPARK_LENGTH = [5, 7];

// Hot → cold, k 1 → 0.
const HEAT = ['#fff1cf', '#ffb347', '#ff5a14', '#5a0f04'];
const scratch = [0, 0, 0];
const dir = { x: 1, y: 0 };

// The colour of heat k into `scratch` (pushes copy it at once).
function heatOf(stops, k) {
  const t = (1 - Math.min(1, Math.max(0, k))) * (stops.length - 1);
  const i = Math.min(stops.length - 2, Math.floor(t));
  const f = t - i;
  for (let c = 0; c < 3; c += 1) {
    scratch[c] = stops[i][c] + (stops[i + 1][c] - stops[i][c]) * f;
  }
  return scratch;
}

const outFade = (k) => Math.min(1, k / OUT_FADE);
const bandWidth = ([hot, cold], k) => cold + (hot - cold) * k;
const bandGain = (k) => BAND[2] * (0.3 + 0.7 * k) * outFade(k);
const coreGain = (k) => CORE[2] * k * k;
const seedOf = (p) => p.x * 0.731 + p.y * 1.37;
// The band's jag at a point (seed, life left of maxLife), n: which roll.
const jag = (seed, p, n) =>
  1 +
  BAND_JAG *
    2 *
    (glint(seed + n, Math.floor((p.maxLife - p.life) * FLOOR_FLICKER)) - 0.5);

// The unit direction of the line at point i: its own segment, else the next.
function lineAt(list, i) {
  const b = list[i];
  const a = b.joined && i > 0 ? list[i - 1] : null;
  const c = list[i + 1]?.joined ? list[i + 1] : null;
  const from = a ?? b;
  const to = a ? b : c ?? b;
  const len = Math.hypot(to.x - from.x, to.y - from.y);
  dir.x = len ? (to.x - from.x) / len : 1;
  dir.y = len ? (to.y - from.y) / len : 0;
  return dir;
}

// One stretch of a layer from (ax, ay) to (bx, by), widths and gains per end.
function stretch(ribbons, ax, ay, bx, by, h, rgb, wa, ga, wb, gb) {
  const len = Math.hypot(bx - ax, by - ay);
  if (len < 0.01) return;
  const ux = (bx - ax) / len;
  const uy = (by - ay) / len;
  ribbons.tubeQuad(
    sceneX(ax),
    sceneZ(ay),
    ux,
    uy,
    wa / 2,
    ga,
    sceneX(bx),
    sceneZ(by),
    ux,
    uy,
    wb / 2,
    gb,
    h,
    rgb
  );
}

// The band, ragged in two stretches, and its core between two joined points.
function pushSegment(ribbons, stops, a, b) {
  const ka = a.life / a.maxLife;
  const kb = b.life / b.maxLife;
  const k = (ka + kb) / 2;
  const sa = seedOf(a);
  const sb = seedOf(b);
  const sm = sa + sb * 0.5;
  const mx = (a.x + b.x) / 2;
  const my = (a.y + b.y) / 2;
  const wa = bandWidth(BAND, ka) * jag(sa, a, 0);
  const ga = bandGain(ka) * jag(sa, a, 1);
  const wm = bandWidth(BAND, k) * jag(sm, b, 0);
  const gm = bandGain(k) * jag(sm, b, 1);
  const wb = bandWidth(BAND, kb) * jag(sb, b, 0);
  const gb = bandGain(kb) * jag(sb, b, 1);
  const rgb = heatOf(stops, k);
  stretch(ribbons, a.x, a.y, mx, my, BAND_H, rgb, wa, ga, wm, gm);
  stretch(ribbons, mx, my, b.x, b.y, BAND_H, rgb, wm, gm, wb, gb);
  stretch(
    ribbons,
    a.x,
    a.y,
    b.x,
    b.y,
    BAND_H,
    heatOf(stops, Math.min(1, k + 0.25)),
    bandWidth(CORE, ka),
    coreGain(ka),
    bandWidth(CORE, kb),
    coreGain(kb)
  );
}

// A run's open end at point p: the band tapers off along (ux, uy).
function pushCap(ribbons, stops, p, ux, uy) {
  const k = p.life / p.maxLife;
  stretch(
    ribbons,
    p.x,
    p.y,
    p.x + ux * BAND_CAP,
    p.y + uy * BAND_CAP,
    BAND_H,
    heatOf(stops, k),
    bandWidth(BAND, k) * jag(seedOf(p), p, 0),
    bandGain(k) * jag(seedOf(p), p, 1),
    bandWidth(BAND, k) * 0.5,
    0
  );
}

// Point b's floor glow over the reach, crackling a little.
function pushFloor(glow, stops, reach, b, seed) {
  const k = b.life / b.maxLife;
  const age = b.maxLife - b.life;
  const crackle = glint(seed, Math.floor(age * FLOOR_FLICKER)) - 0.5;
  glow.push(
    b.x,
    FLOOR_H,
    b.y,
    heatOf(stops, k * 0.6),
    FLOOR_SIZE * reach * (0.85 + 0.15 * k),
    FLOOR_ALPHA *
      (0.4 + 0.6 * k) *
      (1 + 2 * FLOOR_CRACKLE * crackle) *
      outFade(k),
    FLOOR_GAIN
  );
}

// Point b's embers hop off the floor and fall back; one may snap a spark.
// (nx, ny): across the line.
function pushEmbers(batches, stops, reach, b, seed, nx, ny) {
  const k = b.life / b.maxLife;
  const age = b.maxLife - b.life;
  const show = EMBER_SHOW[1] + (EMBER_SHOW[0] - EMBER_SHOW[1]) * k;
  for (let j = 0; j <= EMBERS; j += 1) {
    const period = EMBER_PERIOD[0] + EMBER_PERIOD[1] * glint(seed, j + 1);
    const clock = age / period + glint(seed, j + 2);
    const hop = Math.floor(clock);
    const p = clock - hop;
    const roll = (n) => glint(seed + hop * 7.13, j * 3.7 + n);
    const across = (roll(1) - 0.5) * 2 * EMBER_SPREAD * reach;
    const along = (roll(2) - 0.5) * 8;
    const x = b.x + nx * across - ny * along;
    const y = b.y + ny * across + nx * along;
    if (j === EMBERS) {
      // the spark: a quick snap out of the floor in its first moment
      if (roll(0) > SPARK_SHOW * k || p > SPARK_SNAP) continue;
      const angle = roll(3) * Math.PI * 2;
      const length = SPARK_LENGTH[0] + SPARK_LENGTH[1] * roll(4);
      const run = p / SPARK_SNAP;
      const sx = Math.cos(angle) * length;
      const sy = Math.sin(angle) * length;
      batches.ribbons.streak(
        x + sx * run * 1.5,
        y + sy * run * 1.5,
        x + sx * (0.5 + run * 1.5),
        y + sy * (0.5 + run * 1.5),
        FLOOR_H + 2 + 8 * run,
        heatOf(stops, Math.min(1, k + 0.4)),
        1,
        2.6 * (1 - run)
      );
      continue;
    }
    if (roll(0) > show) continue;
    const rise = (EMBER_RISE[0] + EMBER_RISE[1] * roll(3)) * (0.5 + 0.5 * k);
    batches.glow.push(
      x,
      FLOOR_H + rise * 4 * p * (1 - p),
      y,
      heatOf(stops, Math.min(1, k + 0.2 * (1 - p))),
      (EMBER_SIZE[0] + EMBER_SIZE[1] * roll(4)) * (0.7 + 0.3 * k),
      (0.5 + 0.5 * (1 - p)) * (0.35 + 0.65 * k) * outFade(k),
      EMBER_GAIN
    );
  }
}

/**
 * The Afterburn's live strip (`trail`, CardEffects' afterburnTrail) over the
 * `reach` it burns (the card's radius).
 */
export function mirrorAfterburn(THREE, trail, reach, batches) {
  const { ribbons, glow } = batches;
  const stops = HEAT.map((css) => rgbOf(THREE, css));
  for (let i = 0; i < trail.length; i += 1) {
    const b = trail[i];
    const seed = seedOf(b);
    const { x: ux, y: uy } = lineAt(trail, i);
    const joined = i > 0 && b.joined;
    const next = trail[i + 1]?.joined;
    pushFloor(glow, stops, reach, b, seed);
    if (joined) pushSegment(ribbons, stops, trail[i - 1], b);
    if (!joined && next) pushCap(ribbons, stops, b, -ux, -uy);
    if (joined && !next) pushCap(ribbons, stops, b, ux, uy);
    pushEmbers(batches, stops, reach, b, seed, -uy, ux);
  }
}
