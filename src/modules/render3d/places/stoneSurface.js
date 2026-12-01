// Dark rock seen from far above (places/surfaces.js 'stone'), baked once
// from code into DataTextures in the places' over-dark-paint form: the
// colour map's alpha is the share of the part's own colour (the rock) left,
// its colour the light of what shows where that share is gone (paler stone
// on a light stratum, the fresh rock of a stratum's chipped edge, a pale
// mineral vein, nothing in a fracture), in linear light; and a normal map
// for its relief.
// Large features first (a texel is about half a pixel at play size on a
// slab), and what survives a deep haze: strata as broad bands of slightly
// different value running along the map's v (they vary across u: on a
// part's faces whose normal is its own x they lie level, on its top they
// cross its z), each a ledge a little tilted so its edge reads as a step
// under the star, that edge chipped to paler rock in broken runs (light
// added reads where a darker band does not); a slow mottle along them; a
// few dark fractures crossing them; sparse thin veins on the diagonal. No
// speckle. Every feature wraps on both axes. Then the whole is balanced so
// a part keeps the mean of its plain colour.
// A generator: a `yield` every SLICE texels or so.

import { createSeededRandom } from '../asteroidMesh.js';

const clamp01 = (x) => Math.max(0, Math.min(1, x));
const smoothstep = (a, b, x) => {
  const t = clamp01((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};
const wrap = (i, n) => ((i % n) + n) % n;
const mix = (a, b, t) => a + (b - a) * t;
const toLinear = (c) =>
  c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
const toSrgb = (x) =>
  x <= 0.0031308 ? x * 12.92 : 1.055 * x ** (1 / 2.4) - 0.055;

// How many texels a slice of the bake works before it yields (the loader's
// few milliseconds a frame).
const SLICE = 4096;

// Periodic value noise in 0..1 over (u, v) in [0, 1): `cells`² seeded
// lattice points, wrapped (few enough to need no slices of their own).
function lattice(random, cells) {
  const grid = Float32Array.from({ length: cells * cells }, () => random());
  return (u, v) => {
    const x = u * cells;
    const y = v * cells;
    const x0 = Math.floor(x);
    const y0 = Math.floor(y);
    const sx = smoothstep(0, 1, x - x0);
    const sy = smoothstep(0, 1, y - y0);
    const i0 = wrap(x0, cells);
    const i1 = wrap(x0 + 1, cells);
    const j0 = wrap(y0, cells) * cells;
    const j1 = wrap(y0 + 1, cells) * cells;
    return mix(
      mix(grid[i0 + j0], grid[i1 + j0], sx),
      mix(grid[i0 + j1], grid[i1 + j1], sx),
      sy
    );
  };
}

// What shows where the rock's own colour is gone (sRGB): paler stone on a
// light stratum, the fresh rock of a stratum's chipped edge, a mineral vein.
const PALE = [0.21, 0.215, 0.225];
const CHIP = [0.34, 0.345, 0.355];
const VEIN = [0.46, 0.5, 0.54];
// The plain colour (linear luminance: the sets' dark slate) a part keeps the
// mean of.
const SLATE = 0.018;

// The rock's proportions, per tile: `bands` strata (fewest, most), none
// narrower than `minBand` of the tile, wandering `warp` texels; a dark
// stratum keeps 1 - `dark` of the rock's colour, a light one shows `light`
// of pale stone; `mottle` of slow variation along them; each stratum's edge
// `chip` of fresh rock, `chipWidth` texels, broken where `chipGaps` of its
// run is whole; `fractures` (`width` texels, up to `jag` off their line) and
// `veins` (`veinWidth`, `vein` of pale mineral); a stratum's ledge rises
// `step` (texels of height) across it, its edge `ramp` texels wide, its
// normal map `strength` times that.
export const STONE = Object.freeze({
  bands: [6, 8],
  minBand: 0.3,
  warp: 6,
  dark: 0.2,
  light: 0.15,
  mottle: 0.5,
  chip: 0.5,
  chipWidth: 2.2,
  chipGaps: 0.35,
  fractures: 3,
  width: 2.4,
  jag: 6,
  veins: 2,
  veinWidth: 1.6,
  vein: 0.14,
  step: 5,
  ramp: 3,
  strength: 1.4,
});

/**
 * Stone, tileable, `size`² texels, the same maps for the same `seed`: a
 * generator returning { map, normalMap } (over-dark-paint, places/surfaces.js).
 */
export function* bakeStoneSteps(THREE, seed, size = 256, look = STONE) {
  const random = createSeededRandom(seed);
  const n = size * size;
  const rows = Math.max(1, Math.floor(SLICE / size));

  // The strata: widths, values (each a step from its neighbour) and ledges.
  const count =
    look.bands[0] + Math.floor(random() * (look.bands[1] - look.bands[0] + 1));
  const weights = Array.from(
    { length: count },
    () => look.minBand + random() ** 2 * 2
  );
  const sum = weights.reduce((a, b) => a + b, 0);
  const starts = [];
  let edge = 0;
  weights.forEach((w) => {
    starts.push(edge);
    edge += (w / sum) * size;
  });
  const values = [];
  for (let i = 0; i < count; i += 1) {
    let b = random() * 2 - 1;
    const before = values[i - 1] ?? 9;
    if (Math.abs(b - before) < 0.6) b = before > 0 ? b - 0.8 : b + 0.8;
    values.push(Math.max(-1, Math.min(1, b)));
  }
  const levels = values.map(() => random());
  const warp = lattice(random, 3);
  const bend = lattice(random, 4);
  const mottle = lattice(random, 3);
  const slow = lattice(random, 6);
  const chipped = lattice(random, 12);
  yield;

  const value = new Float32Array(n);
  const height = new Float32Array(n);
  const lip = new Float32Array(n);
  for (let y = 0; y < size; y += 1) {
    if (y % rows === 0) yield;
    const v = y / size;
    for (let x = 0; x < size; x += 1) {
      const u = x / size;
      const at = wrap(
        x + (warp(u, v) - 0.5) * 2 * look.warp + (bend(u, v) - 0.5) * look.warp,
        size
      );
      let k = count - 1;
      while (k > 0 && at < starts[k]) k -= 1;
      const end = k + 1 < count ? starts[k + 1] : size;
      const t = (at - starts[k]) / (end - starts[k]);
      const i = x + y * size;
      value[i] =
        values[k] +
        ((mottle(u, v) - 0.5) * 0.7 + (slow(u, v) - 0.5) * 0.3) *
          2 *
          look.mottle;
      height[i] = (levels[k] * 0.6 + t * 0.4) * look.step;
      const near = Math.min(at - starts[k], end - at);
      const whole = smoothstep(
        look.chipGaps - 0.1,
        look.chipGaps + 0.1,
        chipped(u, v)
      );
      lip[i] =
        (1 - smoothstep(look.chipWidth * 0.5, look.chipWidth, near)) * whole;
    }
  }

  // Fractures across the strata (along u) and veins on the diagonal,
  // stamped as discs along their lines, wrapped.
  const crack = new Float32Array(n);
  const vein = new Float32Array(n);
  const stamp = (field, cx, cy, r, k) => {
    const reach = Math.ceil(r);
    for (let dy = -reach; dy <= reach; dy += 1) {
      const py = Math.round(cy) + dy;
      for (let dx = -reach; dx <= reach; dx += 1) {
        const px = Math.round(cx) + dx;
        const d = Math.hypot(px - cx, py - cy);
        const s = k * (1 - smoothstep(r * 0.45, r, d));
        const i = wrap(px, size) + wrap(py, size) * size;
        if (s > field[i]) field[i] = s;
      }
    }
  };
  for (let f = 0; f < look.fractures; f += 1) {
    yield;
    const x0 = random() * size;
    const y0 = ((f + 0.2 + random() * 0.6) / look.fractures) * size;
    const length = size * (0.3 + random() * 0.35);
    const slope = (random() - 0.5) * 0.5;
    const knots = Array.from(
      { length: Math.ceil(length / 16) + 2 },
      () => (random() - 0.5) * 2 * look.jag
    );
    for (let s = 0; s <= length; s += 0.7) {
      const q = s / 16;
      const j = Math.floor(q);
      const off = mix(knots[j], knots[j + 1], q - j);
      const taper = Math.sin((s / length) * Math.PI) ** 0.5;
      const x = x0 + s;
      const y = y0 + s * slope + off;
      stamp(crack, x, y, look.width * (0.4 + 0.6 * taper), 1);
    }
  }
  for (let f = 0; f < look.veins; f += 1) {
    yield;
    const x0 = ((f + random()) / look.veins) * size;
    const y0 = random() * size;
    const length = size * (0.4 + random() * 0.3);
    const angle = (random() < 0.5 ? -1 : 1) * (0.5 + random() * 0.5);
    const dx = Math.cos(angle);
    const dy = Math.sin(angle);
    const knots = Array.from(
      { length: Math.ceil(length / 12) + 2 },
      () => (random() - 0.5) * 8
    );
    for (let s = 0; s <= length; s += 0.7) {
      const q = s / 12;
      const j = Math.floor(q);
      const off = mix(knots[j], knots[j + 1], q - j);
      const taper = Math.sin((s / length) * Math.PI) ** 0.7;
      stamp(
        vein,
        x0 + s * dx - off * dy,
        y0 + s * dy + off * dx,
        look.veinWidth,
        taper
      );
    }
  }

  // The colour: the rock's share left (alpha) and what shows where it is
  // gone (linear), then balanced to the plain colour's mean.
  const keep = new Float32Array(n);
  const shown = new Float32Array(n * 3);
  const pale = PALE.map(toLinear);
  const fresh = CHIP.map(toLinear);
  const mineral = VEIN.map(toLinear);
  const lum = (c) => c[0] * 0.2126 + c[1] * 0.7152 + c[2] * 0.0722;
  let total = 0;
  let added = 0;
  for (let y = 0; y < size; y += 1) {
    if (y % rows === 0) yield;
    for (let x = 0; x < size; x += 1) {
      const i = x + y * size;
      const tone = Math.max(-1.2, Math.min(1.2, value[i]));
      let a = 1;
      const c = [0, 0, 0];
      const over = (w, colour) => {
        a *= 1 - w;
        for (let k = 0; k < 3; k += 1) c[k] = c[k] * (1 - w) + w * colour[k];
      };
      if (tone < 0) a *= 1 + tone * look.dark;
      else over(tone * look.light, pale);
      over(lip[i] * look.chip, fresh);
      over(vein[i] * look.vein, mineral);
      const dark = 1 - crack[i] * 0.75;
      a *= dark;
      for (let k = 0; k < 3; k += 1) c[k] *= dark;
      keep[i] = a;
      shown[i * 3] = c[0];
      shown[i * 3 + 1] = c[1];
      shown[i * 3 + 2] = c[2];
      total += a;
      added += lum(c);
      height[i] += lip[i] * 0.6 - crack[i] * 1.5;
    }
  }
  total /= n;
  added /= n * SLATE;
  // Over its plain mean: less of the rock's own colour; under: more light.
  const keepScale = total + added > 1 ? (1 - added) / total : 1;
  const addScale = total + added > 1 ? 1 : (1 - total) / added;

  const color = new Uint8Array(n * 4);
  const normal = new Uint8Array(n * 4);
  const ramp = look.ramp;
  const h = (x, y) => {
    // The ledges' edges eased over `ramp` texels along u.
    let s = 0;
    for (let d = -ramp; d <= ramp; d += 1) s += height[wrap(x + d, size) + y];
    return s / (ramp * 2 + 1);
  };
  for (let y = 0; y < size; y += 1) {
    if (y % rows === 0) yield;
    const row = y * size;
    const up = wrap(y + 1, size) * size;
    const down = wrap(y - 1, size) * size;
    for (let x = 0; x < size; x += 1) {
      const i = x + row;
      const p = i * 4;
      for (let k = 0; k < 3; k += 1)
        color[p + k] = Math.round(
          255 * toSrgb(clamp01(shown[i * 3 + k] * addScale))
        );
      color[p + 3] = Math.round(255 * clamp01(keep[i] * keepScale));
      const nx = -(h(x + 1, row) - h(x - 1, row)) * 0.5 * look.strength;
      const ny = -(h(x, up) - h(x, down)) * 0.5 * look.strength;
      const inv = 1 / Math.hypot(nx, ny, 1);
      normal[p] = Math.round(255 * (nx * inv * 0.5 + 0.5));
      normal[p + 1] = Math.round(255 * (ny * inv * 0.5 + 0.5));
      normal[p + 2] = Math.round(255 * (inv * 0.5 + 0.5));
      normal[p + 3] = 255;
    }
  }
  const texture = (data, srgb) => {
    const t = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.magFilter = THREE.LinearFilter;
    t.minFilter = THREE.LinearMipmapLinearFilter;
    t.generateMipmaps = true;
    t.anisotropy = 8;
    if (srgb) t.colorSpace = THREE.SRGBColorSpace;
    t.needsUpdate = true;
    return t;
  };
  return { map: texture(color, true), normalMap: texture(normal, false) };
}
