// What a place set's hard surfaces are made of (kit.js `surface`): a
// family of baked maps the one `place-matte` program wears — the Wake's
// plating bake (travel/wakeSurface.js, from code, no image files) in its
// over-dark-paint form: a colour map whose alpha is the share of the part's
// own vertex colour (its paint) left, shaded, and whose colour is the bare
// steel's or rust's own light where the paint is gone; and a normal map for
// its relief. Baked once per family, shared by every set that chose it. A
// set that chose none wears the neutral maps (all paint, no relief) and the
// program skips them: it looks exactly as it did before families.
// The maps lie on each face in the face's own plane, in the part's own axes
// (kit.put's turn), `tile` set units per repeat, at an offset of the part's
// own (from where it stands, not from the set's random stream), so the
// plates of neighbouring parts never line up like tiles.
//
// A new family is a bake and a name here: { bake(THREE) generator → { map,
// normalMap } (over-dark-paint), relief (the normal map's strength), calm
// (how much of its contrast it drops under the arena), and for a material
// in layers a `grain`: the normal of its layers in the part's own axes,
// which every face of the part then takes its u along (laySurface) }.
// A family's maps, and the neutral ones, live for the page (about half a
// megabyte each, in memory and on the GPU): marked `userData.kept`, so a set
// leaving (placeSets.dispose) never frees what the next set, or the broken
// Ring (ring/brokenRing.js), still wears.

import { WAKE_PLATING, bakeWakeHullSteps } from '../travel/wakeSurface.js';
import { bakeStoneSteps } from './stoneSurface.js';

// Worn plating seen from far above (Salvage Lanes, 30/11): the Wake's bake
// with fewer, larger plates per tile, seams and hatch frames `line` times
// wider so they hold at play size, no stencils (white letters would be the
// brightest thing under the fight), wear where water and hands put it —
// chipped and rusted along the seams and run down from them, the plates
// between left mostly clean (`zones` low) — its bare steel and rust `bare`
// as bright (a little over the dark paint: worn edges, not specks), its
// plates a little mottled and its shade lifted `level` so the paint keeps
// its mean. 256²: a tile is half a freighter's beam, a texel about half a
// pixel at play size on the nearest one; a bigger map would only feed
// mipmaps nobody sees. Under the arena the surface calms `calm` of the way
// to its own mean (kit.js), so the play reads over it.
const PLATING_LOOK = {
  ...WAKE_PLATING,
  plates: [6, 2.2],
  line: 7,
  labels: 0,
  chip: 0.76,
  wear: 1.6,
  zones: 0.25,
  mottle: 0.15,
  scratches: 6,
  runs: 10,
  runWidth: 3,
  bare: 0.8,
  level: 1.15,
  strength: 1.2,
  over: true,
  finishMap: false,
};
// Dark rock (Crystal Choir, 1/12): strata, fractures, a few veins
// (stoneSurface.js), its relief the strata's ledges; a part painted the
// sets' slate or darker keeps its plain mean, a lighter one comes out a
// little darker. Its strata are planes through each part, dipping `grain`
// (in the part's own axes: tilted off its up, so a top seen from above is
// crossed by bands, not one stratum), so a band runs on round a block's
// edges and a rock's own turn is its own dip. A tile carries six to eight
// strata along the grain; on a top they stretch about twice. Measured
// (Crystal Choir): 360 set units on slabs 250–1500 wide; 70 on loose rock
// 10–100 across, so a piece shows one to three bands.
export const SURFACES = {
  plating: {
    bake: (THREE) => bakeWakeHullSteps(THREE, 0x51a9, 256, PLATING_LOOK),
    relief: 0.5,
    calm: 0.4,
  },
  stone: {
    bake: (THREE) => bakeStoneSteps(THREE, 0x5703, 256),
    relief: 0.8,
    calm: 0.35,
    grain: [0.5, 1, 0.25],
  },
};

const baked = new Map();
let neutral = null;
// Whether the sets' surfaces show their relief: off on the lowest preset
// (placeSets.setDetail), which keeps the colour map (paint, wear, rust: what
// reads at play size) and skips the normal map's fetch and frame.
let relief = true;
export function setSurfaceRelief(on) {
  relief = on;
}
/** A family's relief as the matte takes it now. */
export const reliefOf = (maps) => (relief ? maps.relief : 0);

// Worn for the page's life: never freed with a set (above).
function kept(texture) {
  texture.userData.kept = true;
  return texture;
}

// A 1×1 texture of one RGBA texel.
function texel(THREE, rgba, srgb) {
  const texture = new THREE.DataTexture(
    new Uint8Array(rgba),
    1,
    1,
    THREE.RGBAFormat
  );
  if (srgb) texture.colorSpace = THREE.SRGBColorSpace;
  texture.needsUpdate = true;
  return kept(texture);
}

/** The maps of no family: all paint, flat, no relief. */
export function neutralSurface(THREE) {
  neutral ??= {
    map: texel(THREE, [0, 0, 0, 255], true),
    normalMap: texel(THREE, [128, 128, 255, 255], false),
    relief: 0,
    calm: 0,
    on: 0,
  };
  return neutral;
}

/**
 * The maps of `family` (SURFACES), baked the first time a set asks (a
 * generator: a `yield` between the bake's slices), then kept for every set
 * and the page's life.
 */
export function* surfaceMaps(THREE, family) {
  if (!baked.has(family)) {
    const { bake, relief, calm } = SURFACES[family];
    const { map, normalMap } = yield* bake(THREE);
    baked.set(family, {
      map: kept(map),
      normalMap: kept(normalMap),
      relief,
      calm,
      on: 1,
    });
  }
  return baked.get(family);
}

// Where a part stands, as two shares in [0, 1): its maps' offset.
function offsetOf(e) {
  let h = 2166136261;
  for (const c of [e[12], e[13], e[14]]) {
    h ^= Math.round(c * 8) | 0;
    h = Math.imul(h, 16777619);
  }
  const a = (h >>> 0) / 4294967296;
  const b = (Math.imul(h ^ (h >>> 15), 2246822507) >>> 0) / 4294967296;
  return [a, b];
}

/**
 * How the parts put now with `family` at `tile` are laid (kit.js keeps it
 * on each part): the tile, or for a family with a grain { tile, grain }.
 */
export function layOf(family, tile) {
  const { grain } = SURFACES[family];
  return grain && tile ? { tile, grain } : tile;
}

const unit = (a) => {
  const l = Math.hypot(a[0], a[1], a[2]) || 1;
  return [a[0] / l, a[1] / l, a[2] / l];
};
const cross = (a, b) => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];

/**
 * The surface coordinates (`aSurface`) of `geometry`, a part already placed
 * by `matrix` (non-indexed), `tile` units a repeat (kit.js `surface`; `lay`
 * is layOf's): each face laid in its own plane along the part's own axes;
 * with a grain, u along the grain on every face (the strata planes through
 * the part, so a band runs on round its edges) and v along whichever of two
 * axes across the grain lies more in the face (a face parallel to the
 * strata is one stratum, its v still running).
 */
export function laySurface(geometry, matrix, lay) {
  const { tile, grain } = typeof lay === 'number' ? { tile: lay } : lay;
  const position = geometry.getAttribute('position');
  const pos = position.array;
  const e = matrix.elements;
  const axes = [0, 4, 8].map((o) => {
    const l = Math.hypot(e[o], e[o + 1], e[o + 2]) || 1;
    return [e[o] / l, e[o + 1] / l, e[o + 2] / l];
  });
  const [su, sv] = offsetOf(e);
  const out = new Float32Array((pos.length / 3) * 2);
  const dot = (a, x, y, z) => a[0] * x + a[1] * y + a[2] * z;
  const strata =
    grain &&
    unit(
      [0, 1, 2].map((c) => axes.reduce((t, a, i) => t + a[c] * grain[i], 0))
    );
  let across = null;
  if (strata) {
    const side = Math.abs(dot(strata, ...axes[0])) < 0.9 ? axes[0] : axes[2];
    const first = unit(cross(strata, side));
    across = [first, cross(strata, first)];
  }
  for (let o = 0; o < pos.length; o += 9) {
    const ax = pos[o + 3] - pos[o];
    const ay = pos[o + 4] - pos[o + 1];
    const az = pos[o + 5] - pos[o + 2];
    const bx = pos[o + 6] - pos[o];
    const by = pos[o + 7] - pos[o + 1];
    const bz = pos[o + 8] - pos[o + 2];
    const n = [ay * bz - az * by, az * bx - ax * bz, ax * by - ay * bx];
    let u;
    let v;
    if (strata) {
      u = strata;
      v =
        Math.abs(dot(across[0], ...n)) <= Math.abs(dot(across[1], ...n))
          ? across[0]
          : across[1];
    } else {
      const along = axes.map((a) => Math.abs(dot(a, n[0], n[1], n[2])));
      const k = along.indexOf(Math.max(...along));
      u = axes[(k + 1) % 3];
      v = axes[(k + 2) % 3];
    }
    for (let j = 0; j < 3; j += 1) {
      const x = pos[o + j * 3] - e[12];
      const y = pos[o + j * 3 + 1] - e[13];
      const z = pos[o + j * 3 + 2] - e[14];
      out[(o / 3 + j) * 2] = dot(u, x, y, z) / tile + su;
      out[(o / 3 + j) * 2 + 1] = dot(v, x, y, z) / tile + sv;
    }
  }
  geometry.setAttribute('aSurface', new position.constructor(out, 2));
  return geometry;
}
