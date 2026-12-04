// How a place set takes light (kit.js header, "how a set takes light"):
// the recipe's numbers and its bake, done when a set settles (kit.settle):
// the layers' lights resolved, their light table, and each matte part cut
// finer where light changes across it, its corners carrying what reaches
// them (SCULPT_ATTRIBUTES), read by kit.js's `place-matte` program.

import { keyDirection } from '../renderSetup.js';
import { laySurface } from './surfaces.js';

// The star on the matte (kit.js header): `grain` the finest even cut of a
// face seen from above, as a share of its layer's size (shadow edges are cut
// `edgeCuts` times finer still, a face asked every `probe` grains); only a
// part at least `caster` grains wide across throws a shadow (the star's or
// a lamp's), the star's only `keyReach` grains far (a thinner or farther one would draw a smudge,
// not a shadow); `contact` rays `contactReach` grains long darken a hemmed-in
// corner down to `contact` of its light; a face out of the key darkens
// `shade` of the way toward `shadeLevel` of itself in the haze's hue (only
// ever darker); an edge facing the key gets `edge` of the key's light as a
// thin line. The key is `keyGain` times what it gives the play, the sky's
// light `ambient` of it, `ambientTint` of the way to the haze's hue, its
// sheen `sheenOut` where the key is cut off; a lamp's head is `lampSize` of
// its reach across (its shadows' soft edge). The star is baked for each
// frame (the matte under one parent) as it rests when its set settles; a
// frame turned off that rest (a journey's pose) loses its baked star as the
// key, seen from it, moves `turned` of its cosine away, and a frame its set
// moves inside its layer (a spin, a lock that opens) takes the star live
// from then on, eased in over `live` seconds, so it never pulses.
export const SCULPT = {
  grain: 1 / 32,
  edgeCuts: 1,
  probe: 0.6,
  caster: 0.5,
  keyReach: 10,
  contactReach: 2.5,
  contact: 0.4,
  shade: 0.55,
  shadeLevel: 0.45,
  keyGain: 1.5,
  ambient: 0.75,
  ambientTint: 0.75,
  sheenOut: 0.3,
  lampSize: 0.002,
  edge: 0.03,
  turned: 0.02,
  live: 1,
};
// A lamp on the matte: its light falls off over its reach as
// (1 - x²)² / (1 + `core` x²), a round pool brightest under the lamp;
// `diffuse` and `specular` (a glint of `shininess`) of it land on the metal,
// its brightest never above `peak` (the pool keeps its shape: the whole
// pool is scaled, never clipped flat); panel lines every `panel` of its
// reach darken it to `panelDark`; `channels` glow materials may own lights;
// a lightPoint reaches `reach` of its size unless the set says; a pool
// peaks no farther than `far` of its reach (its peak stays above the
// shader's 0.01 floor there, which would flatten it).
export const LAMP = {
  core: 24,
  peak: 0.12,
  diffuse: 22,
  specular: 2,
  shininess: 20,
  panel: 0.18,
  panelDark: 0.45,
  channels: 8,
  reach: 14,
  far: 0.75,
};
// What a matte vertex carries for the recipe: [size, bytes (8: a 0..1
// byte, 32: a float), the value that means "nothing"]. aShade: the key,
// contact and lamp that reach it, and its frame's row in the light table + 1
// (a whole byte, not a share: 0 is none); aEdgeLit: how much its face's three edges
// face the key; aEdge: its distance to them; aPanel: where it lies on its
// box face; aLightIndex: its light's row in the kit's light table + 1 (0,
// also what a missing attribute reads, is none); aSurface: where it lies on
// its set's surface maps (surfaces.js laySurface; -1e4: none, a part put
// before its set chose a surface, which keeps its plain paint).
export const SCULPT_ATTRIBUTES = {
  aShade: [4, 8, [1, 1, 0, 0]],
  aEdgeLit: [4, 8, [0, 0, 0, 0]],
  aEdge: [3, 32, [1e4, 1e4, 1e4]],
  aPanel: [2, 32, [-1, -1]],
  aLightIndex: [1, 32, [0]],
  aSurface: [2, 32, [-1e4, -1e4]],
};
export const GLSL_SIZE = ['float', 'float', 'vec2', 'vec3', 'vec4'];

// A part (kit.put) as mergeStatic takes it: its own copy, placed, its
// surface laid (surfaces.js) when its set gave it a tile.
export function placed({ geometry, matrix, color, tile }) {
  const copy = (
    geometry.index ? geometry.toNonIndexed() : geometry.clone()
  ).applyMatrix4(matrix);
  if (tile) laySurface(copy, matrix, tile);
  return { geometry: copy, color, flat: !copy.userData.smooth };
}

/**
 * `lights` (lightLayers') as a float texture the matte reads (a place is a
 * few thousand units across: half floats would move a far pool a unit or
 * more off its bake), a row each (their `row`): [at, reach], [aim or a line's half, cone or 2], [tint,
 * channel + where its pool peaks, as a fraction of its reach]; and in a
 * fourth column, row `f` for frame `f` of `frames`, how far that frame has
 * turned off its baked star (turnFrames fills it as the frames move).
 */
export function lightTable(THREE, lights, frames = 0) {
  const rows = Math.max(1, lights.length, frames);
  const values = new Float32Array(rows * 16);
  lights.forEach((light, row) => {
    light.row = row;
    values.set(
      [
        ...light.at,
        light.reach,
        ...(light.half ?? light.aim),
        light.half ? 2 : light.cone,
        ...light.tint,
        // its channel, and as the fraction how near (of its reach) its pool
        // is brightest: the nearest broad face it lights (sculpt), else its
        // lift
        light.channel +
          Math.min(
            LAMP.far,
            (Number.isFinite(light.standoff) ? light.standoff : light.lift) /
              light.reach
          ),
      ],
      row * 16
    );
  });
  const texture = new THREE.DataTexture(
    values,
    4,
    rows,
    THREE.RGBAFormat,
    THREE.FloatType
  );
  texture.needsUpdate = true;
  return texture;
}

/**
 * Each of `frames` (lightLayers') as far turned off its baked star as it
 * stands now, into `table`'s fourth column (lightTable): the key seen from
 * it moved off the baked one (a journey's pose), or — from the moment its
 * set first moves it inside its layer, eased over SCULPT.live seconds —
 * fully, for good (a spin would bring the shadows in and out). `now` in ms.
 */
// A matrix's turning part (its 3×3), as indices of its elements.
const TURN = [0, 1, 2, 4, 5, 6, 8, 9, 10];
export function turnFrames(frames, table, now) {
  const data = table.image.data;
  let changed = false;
  frames.forEach((frame, f) => {
    const { mesh, root, rest, key, world, inner } = frame;
    const m = mesh.matrixWorld.elements;
    const x = m[0] * key[0] + m[4] * key[1] + m[8] * key[2];
    const y = m[1] * key[0] + m[5] * key[1] + m[9] * key[2];
    const z = m[2] * key[0] + m[6] * key[1] + m[10] * key[2];
    const facing =
      (x * world[0] + y * world[1] + z * world[2]) / (Math.hypot(x, y, z) || 1);
    if (frame.since === null) {
      inner.copy(root.matrixWorld).invert().multiply(mesh.matrixWorld);
      const e = inner.elements;
      if (TURN.some((i) => Math.abs(e[i] - rest[i]) > 1e-5)) {
        frame.since = now;
      }
    }
    const live =
      frame.since === null
        ? 0
        : Math.min(1, (now - frame.since) / (SCULPT.live * 1000));
    const turned = Math.fround(
      Math.max(live, Math.min(1, Math.max(0, (1 - facing) / SCULPT.turned)))
    );
    const at = (f * 4 + 3) * 4;
    if (data[at] !== turned) {
      data[at] = turned;
      changed = true;
    }
  });
  if (changed) table.needsUpdate = true;
}

// A segment from `a` along `d` (t in [t0, t1]) crossing the box min..max.
function slabHit(a, d, min, max, t0, t1) {
  let near = t0;
  let far = t1;
  for (let k = 0; k < 3; k += 1) {
    if (Math.abs(d[k]) < 1e-12) {
      if (a[k] < min[k] || a[k] > max[k]) return false;
      continue;
    }
    let ta = (min[k] - a[k]) / d[k];
    let tb = (max[k] - a[k]) / d[k];
    if (ta > tb) [ta, tb] = [tb, ta];
    if (ta > near) near = ta;
    if (tb < far) far = tb;
    if (near > far) return false;
  }
  return true;
}

// A segment from `a` along `d` (t in (0, 1)) crossing triangle p, q, r
// (Möller–Trumbore), the triangle at `o` in the flat list `tris`.
function triangleHit(a, d, tris, o) {
  const e1x = tris[o + 3] - tris[o];
  const e1y = tris[o + 4] - tris[o + 1];
  const e1z = tris[o + 5] - tris[o + 2];
  const e2x = tris[o + 6] - tris[o];
  const e2y = tris[o + 7] - tris[o + 1];
  const e2z = tris[o + 8] - tris[o + 2];
  const px = d[1] * e2z - d[2] * e2y;
  const py = d[2] * e2x - d[0] * e2z;
  const pz = d[0] * e2y - d[1] * e2x;
  const det = e1x * px + e1y * py + e1z * pz;
  if (Math.abs(det) < 1e-12) return false;
  const inv = 1 / det;
  const sx = a[0] - tris[o];
  const sy = a[1] - tris[o + 1];
  const sz = a[2] - tris[o + 2];
  const u = (sx * px + sy * py + sz * pz) * inv;
  if (u < 0 || u > 1) return false;
  const qx = sy * e1z - sz * e1y;
  const qy = sz * e1x - sx * e1z;
  const qz = sx * e1y - sy * e1x;
  const v = (d[0] * qx + d[1] * qy + d[2] * qz) * inv;
  if (v < 0 || u + v > 1) return false;
  const t = (e2x * qx + e2y * qy + e2z * qz) * inv;
  return t > 0 && t < 1;
}

/**
 * A part as something that blocks light: its box in the layer's space
 * (`min`, `max`), and either its own box exactly (a box part: `inverse`
 * into its unit box) or its placed triangles (`tris`, any other shape).
 */
export function occluderOf(THREE, part, copy) {
  const { geometry } = part;
  if (!geometry.boundingBox) geometry.computeBoundingBox();
  const world = geometry.boundingBox.clone().applyMatrix4(part.matrix);
  const box = geometry.type === 'BoxGeometry';
  // its second-largest extent: how wide a shadow it can throw
  const extents = box
    ? [0, 1, 2].map((k) =>
        new THREE.Vector3().setFromMatrixColumn(part.matrix, k).length()
      )
    : world.max.toArray().map((c, k) => c - world.min.getComponent(k));
  return {
    width: extents.sort((a, b) => b - a)[1],
    min: world.min.toArray(),
    max: world.max.toArray(),
    inverse: box ? part.matrix.clone().invert().elements : null,
    local: box
      ? [geometry.boundingBox.min.toArray(), geometry.boundingBox.max.toArray()]
      : null,
    tris: box ? null : copy.getAttribute('position').array,
  };
}

const localA = [0, 0, 0];
const localD = [0, 0, 0];
/** Whether the segment `from`..`to` crosses one of `occluders`. */
export function blocked(occluders, from, to) {
  const d = [to[0] - from[0], to[1] - from[1], to[2] - from[2]];
  for (const occluder of occluders) {
    if (!slabHit(from, d, occluder.min, occluder.max, 0, 1)) continue;
    const m = occluder.inverse;
    if (m) {
      for (let k = 0; k < 3; k += 1) {
        localA[k] =
          m[k] * from[0] + m[4 + k] * from[1] + m[8 + k] * from[2] + m[12 + k];
        localD[k] = m[k] * d[0] + m[4 + k] * d[1] + m[8 + k] * d[2];
      }
      // A box the segment starts inside is one the surface overlaps (plates
      // laid over each other, a part sunk in another): it hides that
      // surface, it does not shade it.
      const [lo, hi] = occluder.local;
      if (
        localA[0] > lo[0] &&
        localA[0] < hi[0] &&
        localA[1] > lo[1] &&
        localA[1] < hi[1] &&
        localA[2] > lo[2] &&
        localA[2] < hi[2]
      ) {
        continue;
      }
      if (slabHit(localA, localD, lo, hi, 0, 1)) return true;
      continue;
    }
    const { tris } = occluder;
    for (let o = 0; o < tris.length; o += 9) {
      if (triangleHit(from, d, tris, o)) return true;
    }
  }
  return false;
}

// The occluders whose boxes meet the box min..max.
function near(occluders, min, max) {
  return occluders.filter(
    (o) =>
      o.min[0] <= max[0] &&
      o.max[0] >= min[0] &&
      o.min[1] <= max[1] &&
      o.max[1] >= min[1] &&
      o.min[2] <= max[2] &&
      o.max[2] >= min[2]
  );
}

/** A lamp's falloff at `x` of its reach (as the matte shader has it). */
export function lampFall(x) {
  if (x >= 1) return 0;
  const k = 1 - x * x;
  return (k * k) / (1 + LAMP.core * x * x);
}

// The point of `light` that lights `p`: its source, or the nearest point of
// its line.
function sourceFor(light, p) {
  if (!light.half) return light.at;
  const h = light.half;
  const hh = h[0] * h[0] + h[1] * h[1] + h[2] * h[2];
  const t = Math.max(
    -1,
    Math.min(
      1,
      ((p[0] - light.at[0]) * h[0] +
        (p[1] - light.at[1]) * h[1] +
        (p[2] - light.at[2]) * h[2]) /
        Math.max(hh, 1e-9)
    )
  );
  return [
    light.at[0] + h[0] * t,
    light.at[1] + h[1] * t,
    light.at[2] + h[2] * t,
  ];
}

// How much `light` gives a face with normal `n` at `p` (0: none).
function lightAt(light, p, n) {
  const s = sourceFor(light, p);
  const to = [s[0] - p[0], s[1] - p[1], s[2] - p[2]];
  const dist = Math.hypot(to[0], to[1], to[2]) || 1e-6;
  const facing = (n[0] * to[0] + n[1] * to[1] + n[2] * to[2]) / dist;
  if (facing <= 0 || dist >= light.reach) return 0;
  let cone = 1;
  if (!light.half) {
    const along =
      -(light.aim[0] * to[0] + light.aim[1] * to[1] + light.aim[2] * to[2]) /
      dist;
    const x = Math.min(1, Math.max(0, (along - light.cone) / 0.25));
    cone = x * x * (3 - 2 * x);
  }
  return lampFall(dist / light.reach) * facing * cone;
}

/**
 * The layers of a held list (kit.defer): for each matte mesh, the frame it
 * stands in (the meshes under one parent, which move together) with its
 * lights resolved in that frame's space, the lamps' housings added to the
 * frame's first matte mesh, its matte parts as occluders (a light only lights
 * and is only blocked by the matte of its own frame) and the bake's scale
 * (its whole layer's, the meshes under one top object); the key and the up
 * as the frame rests now, in its own space; `channels` gathers the glow
 * materials that own lights. `layers`, a Map from mesh to its frame's
 * layer, and `frames`, what turnFrames follows of each (its row: `frame`).
 */
export function* lightLayers(THREE, list, channels) {
  const byRoot = new Map();
  list.forEach((entry) => {
    let root = entry.mesh;
    while (root.parent) root = root.parent;
    if (!byRoot.has(root)) byRoot.set(root, []);
    byRoot.get(root).push(entry);
  });
  const layers = new Map();
  const frames = [];
  const world = keyDirection(THREE);
  const rotation = new THREE.Matrix4();
  const v = new THREE.Vector3();
  for (const [root, entries] of byRoot) {
    root.updateMatrixWorld(true);
    const byFrame = new Map();
    entries.forEach((entry) => {
      const parent = entry.mesh.parent ?? entry.mesh;
      if (!byFrame.has(parent)) byFrame.set(parent, []);
      byFrame.get(parent).push(entry);
    });
    const own = [];
    const min = [Infinity, Infinity, Infinity];
    const max = [-Infinity, -Infinity, -Infinity];
    for (const frameEntries of byFrame.values()) {
      const mattes = frameEntries.filter(
        (e) => e.mesh.material.userData.placeKind === 'matte'
      );
      if (!mattes.length) continue;
      const lights = resolveLights(THREE, frameEntries, mattes[0], channels);
      const occluders = [];
      for (const { parts } of mattes) {
        for (const part of parts) {
          const occluder = occluderOf(
            THREE,
            part,
            part.geometry.type === 'BoxGeometry' ? null : placed(part).geometry
          );
          occluder.housing = part.housing ?? null;
          part.occluder = occluder;
          occluders.push(occluder);
          for (let k = 0; k < 3; k += 1) {
            min[k] = Math.min(min[k], occluder.min[k]);
            max[k] = Math.max(max[k], occluder.max[k]);
          }
          yield;
        }
      }
      // The emitter's own mount and housing never shadow it.
      lights.forEach((light) => {
        light.occluders = light.blocks
          ? occluders.filter(
              (o) =>
                o.housing !== light &&
                !(
                  light.at[0] >= o.min[0] - 1e-6 &&
                  light.at[0] <= o.max[0] + 1e-6 &&
                  light.at[1] >= o.min[1] - 1e-6 &&
                  light.at[1] <= o.max[1] + 1e-6 &&
                  light.at[2] >= o.min[2] - 1e-6 &&
                  light.at[2] <= o.max[2] + 1e-6
                )
            )
          : [];
      });
      // The frame as it rests: the key and the up in its own space.
      const { mesh } = mattes[0];
      rotation.extractRotation(mesh.matrixWorld).invert();
      const frame = {
        mesh,
        root,
        rest: new THREE.Matrix4()
          .copy(root.matrixWorld)
          .invert()
          .multiply(mesh.matrixWorld).elements,
        key: v.copy(world).applyMatrix4(rotation).normalize().toArray(),
        world: world.toArray(),
        inner: new THREE.Matrix4(),
        since: null,
      };
      const layer = {
        occluders,
        lights,
        key: frame.key,
        up: v.set(0, 1, 0).applyMatrix4(rotation).normalize().toArray(),
        frame: frames.length,
      };
      frames.push(frame);
      own.push(layer);
      mattes.forEach((entry) => layers.set(entry.mesh, layer));
    }
    const size = Math.hypot(max[0] - min[0], max[1] - min[1], max[2] - min[2]);
    const grain = size * SCULPT.grain;
    own.forEach((layer) => {
      layer.occluders.forEach((o) => {
        o.caster = o.width >= grain * SCULPT.caster;
      });
      layer.casters = layer.occluders.filter((o) => o.caster);
      layer.grain = grain;
      layer.keyReach = grain * SCULPT.keyReach;
    });
  }
  return { layers, frames };
}

// The lights of one frame's `entries`, in its space, their housings added to
// its matte entry `matte`.
function resolveLights(THREE, entries, matte, channels) {
  const rotation = new THREE.Matrix4();
  const v = new THREE.Vector3();
  const lights = [];
  entries.forEach(({ mesh, parts }) => {
    parts.forEach((part) => {
      if (!part.light) return;
      let channel = channels.indexOf(mesh.material);
      if (channel < 0 && channels.length < LAMP.channels) {
        channels.push(mesh.material);
        channel = channels.length - 1;
      }
      if (channel < 0) return;
      const { light } = part;
      const record = {};
      light.housing.forEach(({ geometry, color, local }) =>
        matte.parts.push({
          geometry,
          color,
          matrix: part.matrix.clone().multiply(local),
          tile: part.tile,
          housing: record,
        })
      );
      rotation.extractRotation(part.matrix);
      const up = v.set(0, 1, 0).applyMatrix4(rotation).toArray();
      const at = v
        .setFromMatrixPosition(part.matrix)
        .toArray()
        .map((c, k) => c + up[k] * light.lift);
      lights.push(
        Object.assign(record, {
          at,
          reach: light.reach,
          aim: v.copy(light.aim).applyMatrix4(rotation).normalize().toArray(),
          cone: light.cone,
          half: light.strip
            ? v
                .setFromMatrixColumn(part.matrix, 0)
                .setLength(
                  light.strip === true ? v.length() / 2 : light.strip / 2
                )
                .toArray()
            : null,
          tint: [part.color.r, part.color.g, part.color.b].map(
            (c) => c * light.strength
          ),
          channel,
          lift: light.lift,
          standoff: Infinity,
          blocks: light.blocks,
          // the occluders near each receiving part (sculpt fills it)
          near: new Map(),
        })
      );
    });
  });
  return lights;
}

// Offsets of the soft-shadow rays (radians off the key; ×20 lamp sizes).
const SOFT = [
  [0.012, 0.012],
  [-0.012, 0.012],
  [0.012, -0.012],
  [-0.012, -0.012],
];

// The point of triangle `t` ([a, b, c]) nearest `p` (Ericson, Real-Time
// Collision Detection 5.1.5).
function closestOnTriangle(p, [a, b, c]) {
  const sub = (u, v) => [u[0] - v[0], u[1] - v[1], u[2] - v[2]];
  const dot = (u, v) => u[0] * v[0] + u[1] * v[1] + u[2] * v[2];
  const along = (u, d, k) => [
    u[0] + d[0] * k,
    u[1] + d[1] * k,
    u[2] + d[2] * k,
  ];
  const ab = sub(b, a);
  const ac = sub(c, a);
  const ap = sub(p, a);
  const d1 = dot(ab, ap);
  const d2 = dot(ac, ap);
  if (d1 <= 0 && d2 <= 0) return a;
  const bp = sub(p, b);
  const d3 = dot(ab, bp);
  const d4 = dot(ac, bp);
  if (d3 >= 0 && d4 <= d3) return b;
  const vc = d1 * d4 - d3 * d2;
  if (vc <= 0 && d1 >= 0 && d3 <= 0) return along(a, ab, d1 / (d1 - d3));
  const cp = sub(p, c);
  const d5 = dot(ab, cp);
  const d6 = dot(ac, cp);
  if (d6 >= 0 && d5 <= d6) return c;
  const vb = d5 * d2 - d1 * d6;
  if (vb <= 0 && d2 >= 0 && d6 <= 0) return along(a, ac, d2 / (d2 - d6));
  const va = d3 * d6 - d5 * d4;
  if (va <= 0 && d4 - d3 >= 0 && d5 - d6 >= 0) {
    return along(b, sub(c, b), (d4 - d3) / (d4 - d3 + (d5 - d6)));
  }
  const denom = 1 / (va + vb + vc);
  return along(along(a, ab, vb * denom), ac, vc * denom);
}

// A tangent frame's six contact rays around normal `n`, 35° off the face.
function contactRays(n) {
  const t =
    Math.abs(n[1]) < 0.9
      ? normalized(cross(n, [0, 1, 0]))
      : normalized(cross(n, [1, 0, 0]));
  const b = cross(n, t);
  const rays = [];
  const up = Math.sin((35 * Math.PI) / 180);
  const out = Math.cos((35 * Math.PI) / 180);
  for (let i = 0; i < 6; i += 1) {
    const a = (i / 6) * Math.PI * 2;
    const c = Math.cos(a) * out;
    const s = Math.sin(a) * out;
    rays.push([0, 1, 2].map((k) => n[k] * up + t[k] * c + b[k] * s));
  }
  return rays;
}
function cross(a, b) {
  return [
    a[1] * b[2] - a[2] * b[1],
    a[2] * b[0] - a[0] * b[2],
    a[0] * b[1] - a[1] * b[0],
  ];
}
function normalized(a) {
  const l = Math.hypot(a[0], a[1], a[2]) || 1;
  return [a[0] / l, a[1] / l, a[2] / l];
}
const quantum = (p) => p.map((c) => Math.round(c * 100)).join(',');

/**
 * `copy` (a part placed: kit.js placed) of `part`, baked for `layer`
 * (lightLayers): its faces cut finer where the star or its lamp draws an
 * edge across them (never a `whole` part's: pieces.js fittings), each
 * corner carrying what reaches it (SCULPT_ATTRIBUTES).
 * A generator: a `yield` after each step, where the driver (prepare.js)
 * may stop on its own budget.
 */
export function* sculpt(THREE, copy, part, layer) {
  const { occluders, casters, lights, key, up, grain, keyReach, frame } = layer;
  const pos = copy.geometry.getAttribute('position').array;
  const ownColor = copy.geometry.getAttribute('color')?.array ?? null;
  const ownSurface = copy.geometry.getAttribute('aSurface')?.array ?? null;
  const ownNormal = copy.geometry.getAttribute('normal').array;
  const box = part.geometry.type === 'BoxGeometry';
  const inverse = box ? part.matrix.clone().invert().elements : null;
  const scale = box
    ? [0, 1, 2].map((k) =>
        Math.hypot(
          part.matrix.elements[k * 4],
          part.matrix.elements[k * 4 + 1],
          part.matrix.elements[k * 4 + 2]
        )
      )
    : null;
  const self = part.occluder;
  const own = occluders.filter((o) => o !== self);
  const lo = [Infinity, Infinity, Infinity];
  const hi = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < pos.length; i += 3) {
    for (let k = 0; k < 3; k += 1) {
      lo[k] = Math.min(lo[k], pos[i + k]);
      hi[k] = Math.max(hi[k], pos[i + k]);
    }
  }
  const reach = grain * SCULPT.contactReach;
  const contactNear = near(
    own,
    lo.map((c) => c - reach),
    hi.map((c) => c + reach)
  );
  const keyNear = near(
    casters.filter((o) => o !== self),
    lo.map((c, k) => Math.min(c, c + key[k] * keyReach)),
    hi.map((c, k) => Math.max(c, c + key[k] * keyReach))
  );
  const eps = grain * 0.01;
  const nearLights = lights.filter((light) => {
    const r =
      light.reach +
      (light.half
        ? Math.hypot(light.half[0], light.half[1], light.half[2])
        : 0);
    return [0, 1, 2].every(
      (k) => light.at[k] > lo[k] - r && light.at[k] < hi[k] + r
    );
  });
  const keyT = normalized(
    cross(key, Math.abs(key[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0])
  );
  const keyB = cross(keyT, key);

  // Real edges: an edge two faces of this part share at a bend, or that only
  // one face has; the diagonal of a flat quad is none.
  const tris = pos.length / 9;
  const normals = [];
  const edges = new Map();
  for (let t = 0; t < tris; t += 1) {
    const o = t * 9;
    const p = [0, 1, 2].map((j) => [
      pos[o + j * 3],
      pos[o + j * 3 + 1],
      pos[o + j * 3 + 2],
    ]);
    const n = normalized(
      cross(
        p[1].map((c, k) => c - p[0][k]),
        p[2].map((c, k) => c - p[0][k])
      )
    );
    normals.push(n);
    for (let j = 0; j < 3; j += 1) {
      const a = quantum(p[(j + 1) % 3]);
      const b = quantum(p[(j + 2) % 3]);
      const id = a < b ? `${a}|${b}` : `${b}|${a}`;
      if (!edges.has(id)) edges.set(id, []);
      edges.get(id).push({ t, j });
    }
  }
  const edgeLit = Array.from({ length: tris }, () => [0, 0, 0]);
  const edgeReal = Array.from({ length: tris }, () => [false, false, false]);
  edges.forEach((sharing) => {
    sharing.forEach(({ t, j }) => {
      const n = normals[t];
      const other = sharing.find((s) => s.t !== t);
      const m = other ? normals[other.t] : n;
      if (other && n[0] * m[0] + n[1] * m[1] + n[2] * m[2] > 0.99) return;
      const bevel = normalized(n.map((c, k) => c + m[k]));
      const facing = Math.max(
        0,
        bevel[0] * key[0] + bevel[1] * key[1] + bevel[2] * key[2]
      );
      edgeReal[t][j] = true;
      edgeLit[t][j] = facing * facing;
    });
  });

  const out = {
    position: [],
    normal: [],
    color: ownColor ? [] : null,
    aShade: [],
    aEdgeLit: [],
    aEdge: [],
    aPanel: [],
    aLightIndex: [],
    aSurface: [],
  };
  const memo = new Map();
  for (let t = 0; t < tris; t += 1) {
    const o = t * 9;
    const corners = [0, 1, 2].map((j) => [
      pos[o + j * 3],
      pos[o + j * 3 + 1],
      pos[o + j * 3 + 2],
    ]);
    // Each corner's surface place, own colour (if any) and normal, carried
    // as one list (all affine across the face: a cut's midpoints are exact).
    const colors = [0, 1, 2].map((j) => {
      const at = o + j * 3;
      const v = (t * 3 + j) * 2;
      const normal = copy.flat
        ? normals[t]
        : [ownNormal[at], ownNormal[at + 1], ownNormal[at + 2]];
      const surface = ownSurface
        ? [ownSurface[v], ownSurface[v + 1]]
        : SCULPT_ATTRIBUTES.aSurface[2];
      return ownColor
        ? [
            ...surface,
            ownColor[at],
            ownColor[at + 1],
            ownColor[at + 2],
            ...normal,
          ]
        : [...surface, ...normal];
    });
    const n = normals[t];
    const area =
      Math.hypot(
        ...cross(
          corners[1].map((c, k) => c - corners[0][k]),
          corners[2].map((c, k) => c - corners[0][k])
        )
      ) / 2;
    const rays = contactRays(n);
    const facingKey = n[0] * key[0] + n[1] * key[1] + n[2] * key[2];
    // How much of the star reaches a point.
    const keyAt = (p) => {
      const id = `${quantum(p)}|${quantum(n)}`;
      if (memo.has(id)) return memo.get(id);
      const from = p.map((c, k) => c + n[k] * eps);
      // Four rays a little apart: the star and a lamp's head have a size,
      // so their shadows have a soft edge.
      let keyLit = 0;
      if (facingKey > 0) {
        SOFT.forEach(([a, b]) => {
          const to = from.map(
            (c, k) => c + (key[k] + keyT[k] * a + keyB[k] * b) * keyReach
          );
          if (!blocked(keyNear, from, to)) keyLit += 1 / SOFT.length;
        });
      }
      memo.set(id, keyLit);
      return keyLit;
    };
    // How hemmed in by the parts around a corner is (1: open).
    const contactAt = (p) => {
      const id = `c${quantum(p)}|${quantum(n)}`;
      if (memo.has(id)) return memo.get(id);
      const from = p.map((c, k) => c + n[k] * eps);
      let hits = 0;
      rays.forEach((ray) => {
        if (
          blocked(
            contactNear,
            from,
            from.map((c, k) => c + ray[k] * reach)
          )
        )
          hits += 1;
      });
      const value = 1 - (1 - SCULPT.contact) * (hits / rays.length);
      memo.set(id, value);
      return value;
    };
    // How much of `light` reaches a point past what stands in its way (its
    // reach, its cone and the faces turned away are the shader's).
    const reaches = (p, light) => {
      if (!light || lightAt(light, p, n) <= 0) return 1;
      const id = `${quantum(p)}|${quantum(n)}|${light.row}`;
      if (memo.has(id)) return memo.get(id);
      if (!light.near.has(part)) {
        light.near.set(
          part,
          near(
            light.occluders.filter((oc) => oc !== self && oc.caster),
            lo.map((c, k) =>
              Math.min(
                c,
                light.at[k] - (light.half ? Math.abs(light.half[k]) : 0)
              )
            ),
            hi.map((c, k) =>
              Math.max(
                c,
                light.at[k] + (light.half ? Math.abs(light.half[k]) : 0)
              )
            )
          )
        );
      }
      const occluding = light.near.get(part);
      const from = p.map((c, k) => c + n[k] * eps);
      const source = sourceFor(light, p);
      const r = light.reach * SCULPT.lampSize * 60;
      let value = 0;
      SOFT.forEach(([a, b]) => {
        const to = [source[0] + a * r, source[1], source[2] + b * r];
        if (!blocked(occluding, from, to)) value += 1 / SOFT.length;
      });
      memo.set(id, value);
      return value;
    };
    // The lights that reach a triangle, the one that gives it most first
    // (judged at its middle, past what blocks it). One light per triangle.
    const lightsOn = (p) => {
      const middle = [0, 1, 2].map((k) => (p[0][k] + p[1][k] + p[2][k]) / 3);
      return nearLights
        .map((light) => {
          const source = sourceFor(light, middle);
          const q = closestOnTriangle(source, p);
          const give = lightAt(light, q, n);
          const clear = reaches(q, light);
          // the nearest broad face it reaches: where its pool peaks
          if (give > 0 && clear > 0.5 && area > (light.reach * 0.12) ** 2) {
            light.standoff = Math.min(
              light.standoff,
              Math.hypot(...source.map((c, k) => c - q[k]))
            );
          }
          return { light, give: give * (0.15 + 0.85 * clear) };
        })
        .filter(({ give }) => give > 2e-6)
        .sort((a, b) => b.give - a.give)
        .map(({ light }) => light);
    };
    // Edge distances (to the original face's real edges) and panel place.
    const edgeAt = (p) =>
      [0, 1, 2].map((j) => {
        if (!edgeReal[t][j]) return 1e4;
        const a = corners[(j + 1) % 3];
        const b = corners[(j + 2) % 3];
        const ab = b.map((c, k) => c - a[k]);
        const ap = p.map((c, k) => c - a[k]);
        const c = cross(ab, ap);
        return (
          Math.hypot(c[0], c[1], c[2]) / (Math.hypot(ab[0], ab[1], ab[2]) || 1)
        );
      });
    let face = -1;
    if (box) {
      const local = corners.map((p) =>
        [0, 1, 2].map(
          (k) =>
            inverse[k] * p[0] +
            inverse[4 + k] * p[1] +
            inverse[8 + k] * p[2] +
            inverse[12 + k]
        )
      );
      face =
        [0, 1, 2].find((k) => local.every((q) => Math.abs(q[k]) > 0.499)) ?? -1;
    }
    const panelAt = (p) => {
      if (face < 0) return [-1, -1];
      const q = [0, 1, 2].map(
        (k) =>
          inverse[k] * p[0] +
          inverse[4 + k] * p[1] +
          inverse[8 + k] * p[2] +
          inverse[12 + k]
      );
      const u = (face + 1) % 3;
      const w = (face + 2) % 3;
      return [(q[u] + 0.5) * scale[u], (q[w] + 0.5) * scale[w]];
    };
    const seen = n[0] * up[0] + n[1] * up[1] + n[2] * up[2] > 0.3;
    const emit = (p, c, light) => {
      const s = [keyAt(p), contactAt(p), reaches(p, light)];
      const e = edgeAt(p);
      const panel = panelAt(p);
      out.position.push(...p);
      out.normal.push(...c.slice(-3));
      if (out.color) out.color.push(...c.slice(2, 5));
      out.aSurface.push(c[0], c[1]);
      out.aLightIndex.push(light ? light.row + 1 : 0);
      out.aShade.push(
        ...[s[0], s[1], s[2]].map((v) => Math.round(v * 255)),
        frame + 1
      );
      out.aEdgeLit.push(...[...edgeLit[t], 0].map((v) => Math.round(v * 255)));
      out.aEdge.push(...e);
      out.aPanel.push(...panel);
    };
    const mid = (a, b) => a.map((c, k) => (c + b[k]) / 2);
    // A face is cut only where what reaches it changes across it: its
    // corners and a lattice `grain` apart inside it are asked, and it is
    // kept whole if they all agree.
    const differs = function* (p, longest, light) {
      const steps = Math.max(1, Math.ceil(longest / (grain * SCULPT.probe)));
      const first = [keyAt(p[0]), reaches(p[0], light)];
      for (let i = 0; i <= steps; i += 1) {
        for (let j = 0; i + j <= steps; j += 1) {
          const q = [0, 1, 2].map(
            (k) =>
              p[0][k] +
              ((p[1][k] - p[0][k]) * i) / steps +
              ((p[2][k] - p[0][k]) * j) / steps
          );
          if (
            Math.abs(keyAt(q) - first[0]) > 0.4 ||
            Math.abs(reaches(q, light) - first[1]) > 0.4
          ) {
            return true;
          }
          yield;
        }
      }
      return false;
    };
    // The face and its cuts, a stack of [corners, their colours].
    const stack = [[corners, colors]];
    while (stack.length) {
      const [p, c] = stack.pop();
      const longest = Math.max(
        ...[0, 1, 2].map((j) => {
          const a = p[j];
          const b = p[(j + 1) % 3];
          return Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
        })
      );
      const reaching = lightsOn(p);
      const light = reaching[0] ?? null;
      const cut =
        !part.whole &&
        seen &&
        ((reaching.length > 1 && longest > grain) ||
          (longest > grain / 2 ** SCULPT.edgeCuts &&
            (yield* differs(p, longest, light))));
      if (!cut) {
        p.forEach((q, j) => emit(q, c[j], light));
        yield;
        continue;
      }
      const m = [mid(p[0], p[1]), mid(p[1], p[2]), mid(p[2], p[0])];
      const mc = [mid(c[0], c[1]), mid(c[1], c[2]), mid(c[2], c[0])];
      stack.push(
        [
          [p[0], m[0], m[2]],
          [c[0], mc[0], mc[2]],
        ],
        [
          [m[0], p[1], m[1]],
          [mc[0], c[1], mc[1]],
        ],
        [
          [m[2], m[1], p[2]],
          [mc[2], mc[1], c[2]],
        ],
        [
          [m[0], m[1], m[2]],
          [mc[0], mc[1], mc[2]],
        ]
      );
    }
    yield;
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute(
    'position',
    new THREE.Float32BufferAttribute(out.position, 3)
  );
  geometry.setAttribute(
    'normal',
    new THREE.Float32BufferAttribute(out.normal, 3)
  );
  if (out.color)
    geometry.setAttribute(
      'color',
      new THREE.Float32BufferAttribute(out.color, 3)
    );
  Object.entries(SCULPT_ATTRIBUTES).forEach(([name, [size, bits]]) =>
    geometry.setAttribute(
      name,
      bits === 8
        ? new THREE.BufferAttribute(new Uint8Array(out[name]), size, true)
        : new THREE.Float32BufferAttribute(out[name], size)
    )
  );
  return { ...copy, geometry };
}

/**
 * Sculpted parts (sculpt's) merged into one geometry a slice at a time, as
 * kit.js merge does (each part's colour times its own vertex colours), the
 * recipe's attributes with them.
 */
export function* mergeSculpted(THREE, parts) {
  const total = parts.reduce(
    (sum, { geometry }) => sum + geometry.getAttribute('position').count,
    0
  );
  const position = new Float32Array(total * 3);
  const normal = new Float32Array(total * 3);
  const color = new Float32Array(total * 3);
  const sculpted = Object.entries(SCULPT_ATTRIBUTES).map(
    ([name, [size, bits]]) => ({
      name,
      size,
      bits,
      array: new (bits === 8 ? Uint8Array : Float32Array)(total * size),
    })
  );
  let offset = 0;
  for (const { geometry, color: tint } of parts) {
    const count = geometry.getAttribute('position').count;
    position.set(geometry.getAttribute('position').array, offset * 3);
    normal.set(geometry.getAttribute('normal').array, offset * 3);
    const own = geometry.getAttribute('color')?.array;
    const [r, g, b] = tint ? [tint.r, tint.g, tint.b] : [1, 1, 1];
    for (let i = 0; i < count; i += 1) {
      const o = (offset + i) * 3;
      color[o] = r * (own ? own[i * 3] : 1);
      color[o + 1] = g * (own ? own[i * 3 + 1] : 1);
      color[o + 2] = b * (own ? own[i * 3 + 2] : 1);
    }
    sculpted.forEach(({ name, size, array }) =>
      array.set(geometry.getAttribute(name).array, offset * size)
    );
    offset += count;
    yield;
  }
  const merged = new THREE.BufferGeometry();
  merged.setAttribute('position', new THREE.BufferAttribute(position, 3));
  merged.setAttribute('normal', new THREE.BufferAttribute(normal, 3));
  merged.setAttribute('color', new THREE.BufferAttribute(color, 3));
  sculpted.forEach(({ name, size, bits, array }) =>
    merged.setAttribute(
      name,
      new THREE.BufferAttribute(array, size, bits === 8)
    )
  );
  return merged;
}
