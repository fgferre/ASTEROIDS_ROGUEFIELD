// Quarantine Grid (docs/ROTEIRO.md "Os lugares" 8): in the shadow of a dark
// planet. The planet hangs whole in a corner, far off: its night side turned
// to the field, a thin crescent where the sun is behind it, thin air round
// its limb; on the dark side the specks of dead cities and one hot crack
// round most of the globe; it turns slowly. Across it, at two depths, the
// quarantine lattice, its beacons pulsing amber at the nodes. When the
// Interdictor goes offline the boundary opens: the beacons go out and the
// lattices sag away into the dark, the nearer first.

import { createSeededRandom } from '../asteroidMesh.js';
import { bakePlanetMap } from '../bakedMaps.js';
import { lightPoint, under } from './pieces.js';

// proposta 21/11 ("B · Mundo que teve gente, rachado"): the planet's radius,
// the depth of its top under the field (above the far nebula, which hides
// what is deeper) and its place off the view's middle; the share of the
// camera's travel it follows (near 1: far off); its turn (rad/s) and tilt.
const PLANET = {
  radius: 680,
  depth: 2550,
  at: [-1500, -700],
  follow: 0.97,
  spin: 0.015,
  tilt: [0.5, 0, 0.35],
  air: 1.035,
};
// The sun behind it (the direction its lit ground faces) and its look: rock
// albedo, day side, the night's faint fill and the glow toward the
// terminator, dead cities, the crack, the limb and the air, the haze.
const SUN = [0.42, -0.8, -0.45];
const LOOK = {
  rock: ['#afaba5', 1],
  day: 0.7,
  fill: 0.035,
  term: 0.2,
  city: ['#e0f3ff', 0.16],
  crack: ['#ff935d', 0.55],
  rim: ['#ffe5c6', 0.4],
  air: 0.5,
  haze: 0.1,
};
// the lattices' spacing and depth; the beacons' pulse (seconds).
const LATTICES = [
  { depth: 1000, spacing: 340, lines: [9, 7], follow: 0.3 },
  { depth: 1700, spacing: 520, lines: [9, 7], follow: 0.5 },
];
const PULSE = { period: 2.6, low: 0.45 };
// Each beacon's light on the metal (kit.js header, "how a set takes
// light"): a small fixture (`size` per lattice, far smaller than an orb) on
// its node whose amber warms the node and fades along each rod, `reach` of
// its lattice's spacing (beacons stand on every other node, so two pools
// meet only at the dark node between them, where both are near nothing),
// shining from `lift` of its reach above the lens. `strength` per lattice keeps the pool under the
// recipe's cap (LAMP.peak) at the pulse's top, so the light on the metal
// pulses with the beacon, and the deeper lattice lies quieter.
const BEACON = {
  size: [5, 4],
  reach: 0.8,
  lift: 0.35,
  strength: [0.085, 0.055],
};
// proposta 12/11: the open boundary — each lattice's beacons out and its
// fall done over `span` of the wake (the beacons out in its first half),
// the farther `step` later; it sinks
// `sink` (a share of its depth) and tips `tip` radians as it goes.
const FALL = { span: 0.55, step: 0.25, sink: 0.35, tip: 0.1 };

// What the lattice is made of (1/12, Salvage Lanes' level): the plating's
// repeat (surfaces.js) along the rods, long so a 5-unit rod reads as members
// with a seam now and then, and short on the nodes and their fittings.
const TILE = { rod: 300, node: 60 };
// The lattice's paint, in its narrow dark range: the rods' steel, the
// clamps and caps a lighter worn trim, the service housings darker, a
// faded warning yellow and its black bars, the cables darker still.
const PAINT = {
  trim: '#4e463d',
  collar: '#3d3832',
  housing: '#2c2824',
  lid: '#4a443c',
  hazard: '#7a5c2c',
  bar: '#0e0d0c',
  cable: '#181614',
};
// The junctions, from a stream of their own (`seed` per lattice): every node
// clamps its rods (`clamp` across, `reach` from its middle; the far lattice
// none, where they would be a pixel); the unlit ones are a warning-striped
// housing (`hazard`), a housing with a service box (`service`) or a plain
// junction under a cap; the beaconed ones keep a clear top for their pool.
// Along the rods a collar at each span's middle (near lattice), a splice
// sleeve in its place on `sleeve` of the spans, a cable down `cable` of them.
const DRESS = [
  { seed: 0x9a7d, clamp: 11, reach: 25, hazard: 0.35, service: 0.3 },
  { seed: 0x9a7e, clamp: 0, hazard: 0.35, service: 0 },
];
const SPAN = { collar: [10, 10, 9], sleeve: 0.2, cable: 0.15 };

const VERTEX = `
varying vec3 vNormal;
varying vec3 vLocal;
varying vec3 vView;
void main() {
  vLocal = normal;
  vNormal = normalize(mat3(modelMatrix) * normal);
  vec4 world = modelMatrix * vec4(position, 1.0);
  vView = normalize(cameraPosition - world.xyz);
  gl_Position = projectionMatrix * viewMatrix * world;
}`;
// The ground: the map read in the planet's own turning frame, lit by the
// fixed sun; cities only on the night side, the crack everywhere.
const GROUND = `
uniform sampler2D uMap;
uniform vec3 uSun;
uniform float uSpin;
uniform float uOpacity;
uniform vec3 uRock;
uniform vec3 uCity;
uniform vec3 uCrack;
uniform vec3 uRim;
uniform vec3 uHaze;
varying vec3 vNormal;
varying vec3 vLocal;
varying vec3 vView;
void main() {
  vec3 n = normalize(vNormal);
  float c = cos(uSpin);
  float s = sin(uSpin);
  vec3 p = normalize(vec3(c * vLocal.x - s * vLocal.z, vLocal.y,
    s * vLocal.x + c * vLocal.z));
  vec2 uv = vec2(atan(p.z, p.x) / 6.2831853 + 0.5,
    asin(clamp(p.y, -1.0, 1.0)) / 3.1415927 + 0.5);
  vec4 ground = texture2D(uMap, uv);
  float lit = dot(n, uSun);
  float day = smoothstep(-0.02, 0.35, lit);
  float night = 1.0 - smoothstep(-0.2, 0.02, lit);
  float near = smoothstep(-0.55, 0.15, lit);
  vec3 color = uRock * ground.r * (${LOOK.day.toFixed(2)} * day
    + ${LOOK.fill.toFixed(3)} + ${LOOK.term.toFixed(2)} * near * near);
  color += uCity * ground.g * night + uCrack * ground.b;
  float edge = pow(1.0 - max(dot(n, vView), 0.0), 3.0);
  float toward = smoothstep(-0.35, 0.5, lit);
  color += uRim * edge * mix(0.03, 1.0, toward * toward);
  gl_FragColor = vec4(mix(color, uHaze, ${LOOK.haze.toFixed(2)}), uOpacity);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;
// The air outside the limb: a back-face shell, brightest toward the sun.
const AIR = `
uniform vec3 uSun;
uniform vec3 uRim;
uniform float uOpacity;
varying vec3 vNormal;
varying vec3 vLocal;
varying vec3 vView;
void main() {
  vec3 n = normalize(vNormal);
  float inner = sqrt(1.0 - 1.0 / ${(PLANET.air * PLANET.air).toFixed(4)});
  float k = pow(smoothstep(0.0, inner, max(dot(-n, vView), 0.0)), 5.0);
  float toward = smoothstep(-0.35, 0.55, dot(n, uSun));
  gl_FragColor = vec4(uRim * ${LOOK.air.toFixed(2)} * k
    * mix(0.04, 1.0, toward * toward) * uOpacity, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

// A shader material the set fades like its others (PlaceSets.apply sets
// `opacity`; the mesh hands it to the shader as it draws).
function faded(THREE, kit, name, options) {
  const material = new THREE.ShaderMaterial({
    vertexShader: VERTEX,
    transparent: true,
    ...options,
  });
  material.uniforms.uOpacity = { value: 1 };
  kit.materials.set(name, material);
  return material;
}

function planet(THREE, kit) {
  // the shader's own levels, as the approved mock-up set them: sRGB hexes
  // read to those linear values
  const color = ([css, k]) => new THREE.Color(css).multiplyScalar(k);
  const sun = { value: new THREE.Vector3(...SUN).normalize() };
  const rim = { value: color(LOOK.rim) };
  const ground = faded(THREE, kit, 'planet', {
    fragmentShader: GROUND,
    uniforms: {
      uMap: { value: bakePlanetMap(THREE, 18) },
      uSun: sun,
      uSpin: { value: 0 },
      uRock: { value: color(LOOK.rock) },
      uCity: { value: color(LOOK.city) },
      uCrack: { value: color(LOOK.crack) },
      uRim: rim,
      uHaze: { value: kit.haze },
    },
  });
  // it draws after the space behind it (its stars and clouds, which would
  // ghost through it), still behind the lattices and the play
  ground.userData.blended = true;
  const air = faded(THREE, kit, 'planet-air', {
    fragmentShader: AIR,
    depthWrite: false,
    side: THREE.BackSide,
    blending: THREE.AdditiveBlending,
    uniforms: { uSun: sun, uRim: rim },
  });
  const sphere = new THREE.SphereGeometry(1, 48, 32);
  const body = new THREE.Mesh(sphere, ground);
  body.scale.setScalar(PLANET.radius);
  body.renderOrder = -7.5;
  const shell = new THREE.Mesh(sphere, air);
  shell.scale.setScalar(PLANET.radius * PLANET.air);
  shell.renderOrder = -7;
  [body, shell].forEach((mesh) => {
    const { uniforms } = mesh.material;
    mesh.onBeforeRender = () => {
      uniforms.uOpacity.value = mesh.material.opacity;
    };
  });
  const turned = new THREE.Group();
  turned.rotation.set(...PLANET.tilt);
  turned.add(body, shell);
  turned.position.y = -PLANET.radius;
  const object = new THREE.Group();
  object.add(turned);
  return { object, spin: ground.uniforms.uSpin };
}

// A small part kept whole by the bake, as pieces.js's fittings are.
function fit(kit, parts, color, at, size, turn) {
  kit.box(parts, color, at, size, turn).whole = true;
}

// A junction's dressing at `at` (the node's middle; its diamond's top at
// y 9, its corners along the rods at 18.4): clamps where the rods enter,
// then its kind's top. `lit`: a beacon stands on it.
function junction(kit, parts, p, at, dress, lit, own) {
  const [x, , z] = at;
  const diamond = [0, Math.PI / 4, 0];
  const { clamp, reach } = dress;
  if (clamp) {
    fit(kit, parts, p.trim, [x, -6, z], [reach * 2, clamp, clamp]);
    fit(kit, parts, p.trim, [x, 0, z], [clamp, clamp, reach * 2]);
  }
  if (lit) return;
  const roll = own();
  if (roll < dress.hazard) {
    // faded warning stripes across its top: a yellow plate, black bars
    fit(kit, parts, p.hazard, [x, 9.4, z], [24, 0.8, 24], diamond);
    [-7, 0, 7].forEach((d) => {
      const length = (17 - Math.abs(d)) * 1.7;
      fit(kit, parts, p.bar, [x + d, 9.9, z], [4, 0.6, length]);
    });
  } else if (roll < dress.hazard + dress.service) {
    // a service box bolted on one shoulder, its lid inset
    const side = own() < 0.5 ? -1 : 1;
    const box = [x + side * 5, 13, z - side * 4];
    fit(kit, parts, p.housing, box, [13, 8, 10], diamond);
    fit(kit, parts, p.lid, [box[0], 17.4, box[2]], [9, 1, 6], diamond);
  } else {
    // a plain junction: a cap plate, a bolt at either end along the x rod
    fit(kit, parts, p.trim, [x, 10, z], [16, 2, 16], diamond);
    if (clamp) {
      [-1, 1].forEach((s) =>
        fit(kit, parts, p.collar, [x + s * 14.5, 9.8, z], [3.6, 1.6, 3.6])
      );
    }
  }
}

// The rods' spans between nodes (near lattice): a collar at each span's
// middle or a splice sleeve, and a cable beside a few, clipped by the
// collar. `along`: 'z' for the rods along z (at y 0), 'x' (at y -6).
function span(kit, parts, p, a, b, along, own) {
  const mid = [(a[0] + b[0]) / 2, along === 'z' ? 0 : -6, (a[2] + b[2]) / 2];
  const [cw, ch, cl] = SPAN.collar;
  const size = (cross, high, length) =>
    along === 'z' ? [cross, high, length] : [length, high, cross];
  const aside = (d) =>
    along === 'z' ? [mid[0] + d, mid[1], mid[2]] : [mid[0], mid[1], mid[2] + d];
  const length = Math.abs(along === 'z' ? b[2] - a[2] : b[0] - a[0]);
  if (own() < SPAN.cable) {
    const cable = aside(5.5);
    cable[1] -= 1;
    fit(kit, parts, p.cable, cable, size(3, 3, length - 56));
    fit(kit, parts, p.collar, aside(2.75), size(cw + 5.5, ch, cl));
    return;
  }
  if (own() < SPAN.sleeve) {
    fit(kit, parts, p.collar, mid, size(8, 8, 34));
    return;
  }
  fit(kit, parts, p.collar, mid, size(cw, ch, cl));
}

function lattice(kit, beams, beacons, { spacing, lines: [nx, nz] }, level) {
  const { tone, random } = kit;
  const own = createSeededRandom(DRESS[level].seed);
  const p = Object.fromEntries(
    Object.entries(PAINT).map(([name, css]) => [name, tone(css)])
  );
  const steel = tone('#2e2a26');
  const node = tone('#3a352f');
  const amber = tone('#ff9030', 1.5 - level * 0.4);
  const sx = ((nx - 1) * spacing) / 2;
  const sz = ((nz - 1) * spacing) / 2;
  const reach = spacing * BEACON.reach;
  const light = {
    reach,
    lift: reach * BEACON.lift,
    strength: BEACON.strength[level],
  };
  kit.surface('plating', { tile: TILE.rod });
  for (let i = 0; i < nx; i += 1) {
    kit.box(beams, steel, [i * spacing - sx, 0, 0], [5, 5, sz * 2 + spacing]);
  }
  for (let j = 0; j < nz; j += 1) {
    kit.box(beams, steel, [0, -6, j * spacing - sz], [sx * 2 + spacing, 5, 5]);
  }
  kit.surface('plating', { tile: TILE.node });
  const at = (i, j) => [i * spacing - sx, 0, j * spacing - sz];
  for (let i = 0; i < nx; i += 1) {
    for (let j = 0; j < nz; j += 1) {
      const body = kit.box(
        beams,
        node,
        at(i, j),
        [26, 18, 26],
        [0, Math.PI / 4, 0]
      );
      kit.put(
        beams,
        kit.unit.drum(6),
        steel,
        [at(i, j)[0], -40, at(i, j)[2]],
        [5, 80, 5]
      );
      const lit = (i + j) % 2 === 0 && random() < 0.8;
      if (lit) {
        // a beaconed node keeps its plain paint, so its pool is the
        // approved one (the plating's wear would darken it)
        body.tile = 0;
        lightPoint(
          kit,
          beacons,
          amber,
          [at(i, j)[0], 12, at(i, j)[2]],
          BEACON.size[level],
          light
        );
      }
      junction(kit, beams, p, at(i, j), DRESS[level], lit, own);
    }
  }
  if (level > 0) return;
  for (let i = 0; i < nx; i += 1) {
    for (let j = 0; j + 1 < nz; j += 1) {
      span(kit, beams, p, at(i, j), at(i, j + 1), 'z', own);
    }
  }
  for (let j = 0; j < nz; j += 1) {
    for (let i = 0; i + 1 < nx; i += 1) {
      span(kit, beams, p, at(i, j), at(i + 1, j), 'x', own);
    }
  }
}

export function buildQuarantineGrid(THREE, kit) {
  const world = planet(THREE, kit);
  const layers = [
    {
      object: world.object,
      anchor: under(PLANET.depth, ...PLANET.at),
      follow: PLANET.follow,
    },
  ];
  const fences = LATTICES.map((spec, level) => {
    const beams = kit.parts();
    const beacons = kit.parts();
    lattice(kit, beams, beacons, spec, level);
    const object = new THREE.Group();
    object.add(kit.mesh(beams), kit.mesh(beacons, 'glow', `beacons-${level}`));
    object.rotation.set(0, 0.2 + level * 0.12, 0);
    layers.push({ object, anchor: under(spec.depth), follow: spec.follow });
    return {
      object,
      beacons: kit.materials.get(`beacons-${level}`),
      sink: spec.depth * FALL.sink,
    };
  });
  return {
    layers,
    update(time, wake) {
      world.spin.value = time * PLANET.spin;
      const wave = 0.5 + 0.5 * Math.sin((time * Math.PI * 2) / PULSE.period);
      const pulse = PULSE.low + (1 - PULSE.low) * wave;
      for (let level = 0; level < fences.length; level += 1) {
        const { object, beacons, sink } = fences[level];
        const t = (Math.min(1, wake) - level * FALL.step) / FALL.span;
        const down = Math.min(1, Math.max(0, t));
        const eased = down * down * (3 - 2 * down);
        beacons.color.setScalar(pulse * Math.max(0, 1 - 2 * Math.max(0, t)));
        object.position.y = -sink * eased;
        object.rotation.z = FALL.tip * eased;
      }
    },
  };
}
