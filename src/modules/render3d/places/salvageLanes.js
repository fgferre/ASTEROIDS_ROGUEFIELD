// Salvage Lanes (docs/ROTEIRO.md "Os lugares" 2): the cargo route, a
// graveyard of freighters. Three enormous dead freighters lie in file at
// three depths — each a clear hull from above: a long plated body, a pointed
// bow, a bridge tower and an engine block at the stern — dark, a few running
// lights still dimly on; past them the Ring, larger than from the wake.
// When the Gatekeeper opens the gate the lane opens: down the file, nearest
// first, the freighters' running lights come up and a line of lane lights
// along each spine lights the way on.

import { createSeededRandom } from '../asteroidMesh.js';
import { slab } from '../enemies/shapes.js';
import {
  antenna,
  cargoFrame,
  deckBox,
  hatch,
  hazardBand,
  lightPoint,
  panels,
  pipeRun,
  ribCage,
  ringBand,
  under,
  vent,
} from './pieces.js';

// proposta 12/11: the lane lights (one every `every` of the length, `dash`
// of it long), and the open lane: running lights `gain` times brighter, the
// lane lights at `lit`, each freighter `step` of the wake after the nearer
// one over `rise`, breathing by `breath` every `period` seconds.
const LANE = { every: 0.06, dash: 0.03 };
const OPEN = { gain: 2.4, lit: 0.9, step: 0.2, rise: 0.35 };
const BREATH = { breath: 0.2, period: 1.8 };
// The bridge lamp (shares of the beam): on an arm `out` toward the bow at
// `high`, shining from `lift` above it, reaching `reach`.
const LAMP_ARM = { out: 0.3, high: 0.8, lift: 0.45, reach: 2.6 };
// The Ring's lamps (pieces.js ringBand `lamp`): inboard on their deck, not
// hanging off its edge, a warm pool round them on its plating (world units).
const RING_LAMP = { side: 0.12, size: 0.6, reach: 216, lift: 30 };
// The plating's repeat (surfaces.js), as a share of a freighter's beam and
// of a Ring module's width.
const TILE = { beam: 0.5, ring: 0.6 };
// The dressing's paint (30/11, his "plain, sem profundidade"): a few aged
// colours, restrained under the haze — steel plates a shade either side of
// the deck, dark bays, faded hazard orange, dull container reds.
const PAINT = {
  plates: ['#2b2e32', '#24272b', '#303337'],
  bay: '#121416',
  trim: '#383b3f',
  pipe: '#2e3135',
  collar: '#3b3e42',
  lid: '#36393d',
  hazard: '#6e4a2a',
  stripe: '#1b1c1e',
  crates: ['#4d2723', '#45302a', '#383d3b', '#2f3a40'],
};

// One dead freighter along x (bow at +x), `length` long and `beam` across.
// `torn` (shares of the length) strips the plating off a stretch amidships,
// its frames bare. Its fittings scatter from `fit`, a stream of its own.
function freighter(
  kit,
  hull,
  lights,
  lane,
  { length: L, beam: B, torn = null },
  fit
) {
  const { THREE, tone, random } = kit;
  kit.surface('plating', { tile: B * TILE.beam });
  const steel = [tone('#25282c'), tone('#222529'), tone('#282b2f')];
  const dark = tone('#17191c');
  const deck = tone('#2c2f33');
  const dead = tone('#8fe0d0', 0.55);
  const amber = tone('#ffb460', 0.9);
  const half = B / 2;
  // The hull from above: a flat stern, straight sides, a long taper to a
  // blunt point.
  const plan = [
    [-L / 2, -half],
    [0.22 * L, -half],
    [0.44 * L, -half * 0.45],
    [L / 2, -half * 0.1],
    [L / 2, half * 0.1],
    [0.44 * L, half * 0.45],
    [0.22 * L, half],
    [-L / 2, half],
  ];
  const tornAt = (x) => torn && x / L + 0.5 > torn[0] && x / L + 0.5 < torn[1];
  // The keel body, under everything.
  kit.put(
    hull,
    slab(THREE, plan, -B * 0.42, -B * 0.06, B * 0.05),
    dark,
    [0, 0, 0]
  );
  // The deck plating in long plates, seams between; where torn, the plates
  // are gone and the hull's ribs stand bare over the dark keel below (`gap`,
  // the stretch torn, which the pipes and the trim break off at).
  const plates = 7;
  let gap = null;
  for (let i = 0; i < plates; i += 1) {
    const x0 = -L / 2 + (i / plates) * L * 0.94;
    const x1 = -L / 2 + ((i + 1) / plates) * L * 0.94 - L * 0.008;
    const mid = (x0 + x1) / 2;
    const w =
      mid > 0.22 * L
        ? half * (1 - ((mid - 0.22 * L) / (0.28 * L)) * 0.7)
        : half;
    if (tornAt(mid)) {
      gap = [gap?.[0] ?? x0, x1, Math.max(gap?.[2] ?? 0, w)];
      continue;
    }
    kit.box(
      hull,
      steel[i % 3],
      [mid, -B * 0.02, 0],
      [x1 - x0, B * 0.08, w * 1.86]
    );
  }
  if (gap) {
    ribCage(
      kit,
      hull,
      [(gap[0] + gap[1]) / 2, B * 0.02, 0],
      [gap[1] - gap[0], gap[2] * 1.86, B * 0.075],
      {
        color: steel[0],
        floor: tone(PAINT.bay),
        edge: steel[2],
        step: B * 0.2,
        random: fit,
      }
    );
  }
  // A raised spine and two long covered cargo bays either side of it; the
  // spine, a girder, still spans the tear (the lane's lights run on it).
  kit.box(hull, deck, [-0.02 * L, B * 0.05, 0], [L * 0.62, B * 0.07, B * 0.12]);
  // One bay stands open (its cover gone, its containers left in their
  // frame); the others' covers are dressed (bays()).
  [-1, 1].forEach((side) => {
    for (let x = -0.28 * L; x < 0.2 * L; x += 0.17 * L) {
      if (tornAt(x + 0.08 * L)) continue;
      const at = [x + 0.08 * L, B * 0.06, side * half * 0.5];
      if (side === 1 && x === -0.28 * L) {
        openBay(kit, hull, at, [0.15 * L, half * 0.62], B, fit);
        continue;
      }
      kit.box(hull, steel[1], at, [0.15 * L, B * 0.1, half * 0.62]);
      coverTop(
        kit,
        hull,
        [at[0], B * 0.11, at[2]],
        [0.15 * L, half * 0.62],
        B,
        fit
      );
    }
  });
  // The bridge: a stepped tower over the stern, a mast on top.
  kit.box(
    hull,
    steel[2],
    [-0.37 * L, B * 0.18, 0],
    [0.09 * L, B * 0.36, B * 0.78]
  );
  kit.box(hull, deck, [-0.38 * L, B * 0.42, 0], [0.06 * L, B * 0.16, B * 0.56]);
  kit.box(
    hull,
    dark,
    [-0.385 * L, B * 0.65, 0],
    [B * 0.04, B * 0.34, B * 0.18]
  );
  // The engine block past the stern, four nozzles out of it.
  kit.box(
    hull,
    steel[0],
    [-0.52 * L, -B * 0.1, 0],
    [0.06 * L, B * 0.44, B * 0.94]
  );
  [-0.33, -0.11, 0.11, 0.33].forEach((z) =>
    kit.put(
      hull,
      kit.unit.drum(8),
      dark,
      [-0.56 * L, -B * 0.1, z * B],
      [B * 0.1, 0.05 * L, B * 0.1],
      [0, 0, Math.PI / 2]
    )
  );
  fittings(kit, hull, L, B, fit, gap);
  // Running lights: a handful still dimly on along the sides; the bridge's.
  for (let x = -0.3 * L; x < 0.4 * L; x += L * 0.14) {
    if (random() < 0.5) continue;
    const side = random() < 0.5 ? -1 : 1;
    lightPoint(kit, lights, dead, [x, B * 0.04, side * half * 0.98], B * 0.02);
  }
  // The bridge's lamp on an arm off the mast, toward the bow: high enough
  // that its pool spills off the bridge top over the shoulders onto the
  // decks around it, the mast's vane and the bridge throwing their shadows
  // aft across it.
  kit.box(
    hull,
    dark,
    [-0.385 * L + (B * LAMP_ARM.out) / 2, B * LAMP_ARM.high, 0],
    [B * LAMP_ARM.out, B * 0.025, B * 0.025]
  );
  lightPoint(
    kit,
    lights,
    amber,
    [-0.385 * L + B * LAMP_ARM.out, B * LAMP_ARM.high, 0],
    B * 0.025,
    { reach: B * LAMP_ARM.reach, lift: B * LAMP_ARM.lift }
  );
  // The lane lights, dark until the gate opens: dashes down the spine.
  const go = tone('#9fffe0');
  // Their light lies along the lane, declared once on one dash; it starts
  // past the bridge lamp's pool (a face takes one light: a dark lane there
  // would cut a notch in the amber).
  const dashes = [];
  for (let x = -0.32 * L; x < 0.3 * L; x += L * LANE.every) {
    dashes.push(
      kit.box(lane, go, [x, B * 0.09, 0], [L * LANE.dash, 2, B * 0.035])
    );
  }
  kit.light(dashes[6], { reach: B * 0.3, strip: L * 0.52 });
}

// The stretches of x0..x1 the torn `gap` ([from, to]) leaves, broken off
// a little short of it.
function spans(x0, x1, gap) {
  if (!gap || gap[1] <= x0 || gap[0] >= x1) return [[x0, x1]];
  const pull = (gap[1] - gap[0]) * 0.04;
  return [
    [x0, gap[0] - pull],
    [gap[1] + pull, x1],
  ].filter(([a, b]) => b - a > pull);
}

// The set's paint, its colours as the kit takes them.
function paintOf(kit) {
  const { tone } = kit;
  return {
    plates: PAINT.plates.map((css) => tone(css)),
    crates: PAINT.crates.map((css) => tone(css)),
    ...Object.fromEntries(
      Object.entries(PAINT)
        .filter(([, css]) => typeof css === 'string')
        .map(([name, css]) => [name, tone(css)])
    ),
  };
}

// A cargo bay with its cover gone: a dark floor, a coaming round it, the
// containers left in their frame. `at` the cover's middle, `size` its
// [along, across].
function openBay(kit, hull, at, [len, wide], B, fit) {
  const p = paintOf(kit);
  const [x, , z] = at;
  const deck = B * 0.02;
  const rim = B * 0.11;
  kit.box(hull, p.bay, [x, deck + B * 0.004, z], [len, B * 0.008, wide]);
  [-1, 1].forEach((end) => {
    kit.box(
      hull,
      p.plates[1],
      [x, (deck + rim) / 2, z + (end * wide) / 2],
      [len, rim - deck, B * 0.018]
    );
    kit.box(
      hull,
      p.plates[1],
      [x + (end * len) / 2, (deck + rim) / 2, z],
      [B * 0.018, rim - deck, wide]
    );
  });
  cargoFrame(kit, hull, [x, deck + B * 0.008, z], {
    cols: 4,
    rows: 2,
    cell: [len / 4, B * 0.07, wide / 2],
    frame: p.pipe,
    floor: p.bay,
    colors: p.crates,
    fill: 0.6,
    random: fit,
  });
  hazardBand(kit, hull, [x - len / 2, rim, z], [wide * 0.9, B * 0.022], {
    color: p.hazard,
    dark: p.stripe,
    turn: Math.PI / 2,
  });
}

// A bay cover's top (`at` its middle, `size` its [along, across]): raised
// panels and a dark bay or two, some with a vent or a hatch, a faded hazard
// band at one end on a few.
function coverTop(kit, hull, at, [len, wide], B, fit) {
  const p = paintOf(kit);
  const banded = fit() < 0.45;
  const end = fit() < 0.5 ? -1 : 1;
  const band = banded ? len * 0.1 : 0;
  panels(
    kit,
    hull,
    [at[0] - (end * band) / 2, at[1], at[2]],
    [(len - band) * 0.94, wide * 0.88],
    { colors: { plate: p.plates, bay: p.bay }, lift: 0.04, random: fit }
  );
  if (banded) {
    hazardBand(
      kit,
      hull,
      [at[0] + end * (len / 2 - band / 2), at[1], at[2]],
      [wide * 0.86, band * 0.7],
      { color: p.hazard, dark: p.stripe, turn: Math.PI / 2 }
    );
  }
  const roll = fit();
  const spot = [at[0] + (fit() - 0.5) * len * 0.5, at[1] + B * 0.008, at[2]];
  if (roll < 0.35) {
    vent(kit, hull, spot, [B * 0.07, B * 0.11], { color: p.pipe, dark: p.bay });
  } else if (roll < 0.65) {
    hatch(kit, hull, spot, [B * 0.1, B * 0.1], {
      color: p.plates[1],
      lid: p.lid,
    });
  }
}

// The small things on a freighter's decks, bridge and engine block: pipe
// runs along the spine and the deck edges, a trim of worn steel along each
// edge, the bow's deck broken into panels with hatches, vents, a winch and
// broken antennas, the bridge's tiers fitted out under the lamp, vents and a
// hazard band on the engine block.
function fittings(kit, hull, L, B, fit, gap) {
  const p = paintOf(kit);
  const deck = B * 0.02;
  const r = B * 0.011;
  const pipe = { color: p.pipe, collar: p.collar, flange: L * 0.05 };
  [-1, 1].forEach((side) => {
    // along the spine, turning out onto the bow deck, and along the deck's
    // edge, with its worn trim: each broken off where the hull is torn
    const spine = spans(-0.31 * L, 0.21 * L, gap);
    const edge = spans(-0.3 * L, 0.2 * L, gap);
    spine.forEach(([x0, x1], k) =>
      pipeRun(
        kit,
        hull,
        [
          [x0, deck + r, side * B * 0.075],
          [x1, deck + r, side * B * 0.075],
          ...(k === spine.length - 1
            ? [
                [0.25 * L, deck + r, side * B * 0.16],
                [0.34 * L, deck + r, side * B * 0.16],
              ]
            : []),
        ],
        r,
        pipe
      )
    );
    edge.forEach(([x0, x1], k) => {
      pipeRun(
        kit,
        hull,
        [
          [x0, deck + r, side * B * 0.432],
          [x1, deck + r, side * B * 0.432],
          ...(k === edge.length - 1
            ? [[0.235 * L, deck + r, side * B * 0.37]]
            : []),
        ],
        r * 0.8,
        pipe
      );
    });
    spans(-0.5 * L, 0.42 * L, gap).forEach(([x0, x1]) =>
      kit.box(
        hull,
        p.trim,
        [(x0 + x1) / 2, deck + B * 0.005, side * B * 0.458],
        [x1 - x0, B * 0.012, B * 0.014]
      )
    );
    // blisters off the hull's side (tanks, sponsons, a boat deck), so its
    // edge is never one straight line
    for (let x = -0.32 * L; x < 0.18 * L; x += L * (0.05 + fit() * 0.05)) {
      if (fit() < 0.35) continue;
      const out = B * (0.03 + fit() * 0.04);
      const high = B * (0.04 + fit() * 0.05);
      kit.box(
        hull,
        p.plates[Math.floor(fit() * 3)],
        [
          x,
          deck - high / 2 + B * 0.01,
          side * (B * 0.465 + out / 2 - B * 0.01),
        ],
        [L * (0.015 + fit() * 0.035), high, out]
      );
    }
    // the stern deck: a pipe from the bridge to the engines, a hatch
    pipeRun(
      kit,
      hull,
      [
        [-0.415 * L, deck + r, side * B * 0.2],
        [-0.45 * L, deck + r, side * B * 0.2],
        [-0.47 * L, deck + r, side * B * 0.3],
        [-0.49 * L, deck + r, side * B * 0.3],
      ],
      r,
      pipe
    );
    hatch(kit, hull, [-0.3 * L, deck, side * B * 0.25], [0.03 * L, B * 0.16], {
      color: p.plates[1],
      lid: p.lid,
    });
    // the bow
    vent(kit, hull, [0.27 * L, deck, side * B * 0.3], [B * 0.07, B * 0.1], {
      color: p.pipe,
      dark: p.bay,
    });
    antenna(kit, hull, [0.425 * L, deck, side * B * 0.05], B * 0.16, {
      color: p.pipe,
      broken: side > 0,
      random: fit,
    });
    // the bridge's lower tier: lockers and a vent along its sides
    deckBox(
      kit,
      hull,
      [-0.395 * L, B * 0.36, side * B * 0.335],
      [B * 0.12, B * 0.05, B * 0.07],
      { color: p.plates[0], lid: p.lid }
    );
    vent(
      kit,
      hull,
      [-0.363 * L, B * 0.36, side * B * 0.335],
      [B * 0.08, B * 0.07],
      {
        color: p.pipe,
        dark: p.bay,
      }
    );
    // its upper tier, round the mast
    vent(
      kit,
      hull,
      [-0.365 * L, B * 0.5, side * B * 0.18],
      [B * 0.06, B * 0.1],
      {
        color: p.pipe,
        dark: p.bay,
      }
    );
    antenna(
      kit,
      hull,
      [-0.4 * L, B * 0.5, side * B * 0.21],
      B * (side > 0 ? 0.16 : 0.24),
      {
        color: p.pipe,
        broken: side < 0,
        random: fit,
      }
    );
    // the engine block's top
    vent(
      kit,
      hull,
      [-0.52 * L, B * 0.12, side * B * 0.26],
      [B * 0.2, B * 0.14],
      {
        color: p.pipe,
        dark: p.bay,
      }
    );
  });
  // the bow deck's middle: a band across where the bays end, panels, a
  // hatch, a winch
  hazardBand(kit, hull, [0.228 * L, deck, 0], [B * 0.62, B * 0.035], {
    color: p.hazard,
    dark: p.stripe,
    turn: Math.PI / 2,
  });
  panels(kit, hull, [0.305 * L, deck, 0], [0.09 * L, B * 0.42], {
    colors: { plate: p.plates, bay: p.bay },
    lift: 0.05,
    random: fit,
  });
  hatch(kit, hull, [0.375 * L, deck, 0], [B * 0.12, B * 0.12], {
    color: p.plates[1],
    lid: p.lid,
  });
  deckBox(
    kit,
    hull,
    [0.405 * L, deck, -B * 0.1],
    [B * 0.08, B * 0.05, B * 0.06],
    {
      color: p.plates[0],
      lid: p.lid,
    }
  );
  // the lower tier's front, under the lamp: a vent and a hatch
  vent(kit, hull, [-0.3375 * L, B * 0.36, -B * 0.2], [B * 0.1, B * 0.14], {
    color: p.pipe,
    dark: p.bay,
  });
  hatch(kit, hull, [-0.3375 * L, B * 0.36, B * 0.2], [B * 0.1, B * 0.1], {
    color: p.plates[1],
    lid: p.lid,
  });
  hatch(kit, hull, [-0.4 * L, B * 0.5, -B * 0.02], [B * 0.07, B * 0.07], {
    color: p.plates[1],
    lid: p.lid,
  });
  // the engine block's rear edge and the pipe across its top
  hazardBand(kit, hull, [-0.546 * L, B * 0.12, 0], [B * 0.8, B * 0.03], {
    color: p.hazard,
    dark: p.stripe,
    turn: Math.PI / 2,
  });
  pipeRun(
    kit,
    hull,
    [
      [-0.5 * L, B * 0.12 + r, -B * 0.4],
      [-0.5 * L, B * 0.12 + r, B * 0.4],
    ],
    r,
    pipe
  );
}

// A Ring module fitted out (ringBand `dress`): worn trim along its edges, a
// raised plate down its middle (beside the lamp where it has one), now and
// then a vent, a hatch, a faded hazard band or two containers.
function ringModule(kit, fit) {
  const p = paintOf(kit);
  return (own, [along, thick, wide], lit) => {
    const top = thick / 2;
    [-1, 1].forEach((side) =>
      kit.box(
        own,
        p.trim,
        [0, top + thick * 0.06, side * wide * 0.45],
        [along * 0.98, thick * 0.12, wide * 0.05]
      )
    );
    const roll = fit();
    const z = lit ? wide * 0.28 : 0;
    if (roll < 0.55) {
      kit.box(
        own,
        p.plates[Math.floor(fit() * 3)],
        [0, top + thick * 0.06, z],
        [along * 0.8, thick * 0.12, wide * 0.26]
      );
    } else if (roll < 0.7) {
      vent(kit, own, [0, top, z], [along * 0.4, wide * 0.22], {
        color: p.pipe,
        dark: p.bay,
      });
    } else if (roll < 0.82) {
      hatch(kit, own, [0, top, z], [along * 0.36, wide * 0.24], {
        color: p.plates[1],
        lid: p.lid,
      });
    } else if (roll < 0.9) {
      hazardBand(kit, own, [0, top, -z], [wide * 0.6, along * 0.2], {
        color: p.hazard,
        dark: p.stripe,
        turn: Math.PI / 2,
      });
    } else {
      [-0.2, 0.2].forEach((dx) =>
        kit.box(
          own,
          p.crates[Math.floor(fit() * p.crates.length)],
          [dx * along, top + thick * 0.35, z - wide * 0.15],
          [along * 0.36, thick * 0.7, wide * 0.18]
        )
      );
    }
  };
}

// A freighter's parts, lights and lane lights, placed in a layer.
function placed(kit, { hull, lights, lane }, at, turn, shape) {
  const h = kit.parts();
  const l = kit.parts();
  const g = kit.parts();
  freighter(kit, h, l, g, shape, createSeededRandom(shape.length));
  hull.push(...kit.moved(h, at, [0.06, turn, 0.04]));
  lights.push(...kit.moved(l, at, [0.06, turn, 0.04]));
  lane.push(...kit.moved(g, at, [0.06, turn, 0.04]));
}

export function buildSalvageLanes(THREE, kit) {
  const { tone } = kit;
  // Each layer's lights and lane lights in materials of their own, `n`
  // freighters from the nearest.
  const layer = (depth, follow, n, fill) => {
    const parts = { hull: kit.parts(), lights: kit.parts(), lane: kit.parts() };
    fill(parts);
    const object = new THREE.Group();
    object.add(
      kit.mesh(parts.hull),
      kit.mesh(parts.lights, 'glow', `running-${n}`),
      kit.mesh(parts.lane, 'glow', `lane-${n}`)
    );
    return { object, anchor: under(depth), follow };
  };
  const layers = [
    // The farthest freighter and, past it, the Ring: nearer than from the
    // wake, a broad arc.
    layer(3000, 0.75, 2, (parts) => {
      placed(kit, parts, [-700, 0, -500], 0.4, {
        length: 2900,
        beam: 380,
      });
      const band = kit.parts();
      const bandLights = kit.parts();
      kit.surface('plating', { tile: 120 * TILE.ring });
      ringBand(kit, band, bandLights, {
        radius: 1700,
        count: 140,
        width: 120,
        thick: 28,
        gap: [2.0, 2.3],
        tones: [tone('#2a3038'), tone('#323a44'), tone('#272c33')],
        light: tone('#ffc27a', 1.2),
        lightEvery: 13,
        lamp: RING_LAMP,
        dress: ringModule(kit, createSeededRandom(1700)),
      });
      parts.hull.push(...kit.moved(band, [1300, 100, 600], [0.9, 0.5, 0.15]));
      parts.lights.push(
        ...kit.moved(bandLights, [1300, 100, 600], [0.9, 0.5, 0.15])
      );
    }),
    layer(1800, 0.5, 1, (parts) =>
      placed(kit, parts, [450, 0, -150], 0.36, {
        length: 2100,
        beam: 280,
        torn: [0.4, 0.62],
      })
    ),
    layer(1000, 0.3, 0, (parts) =>
      placed(kit, parts, [-420, 0, 330], 0.44, {
        length: 1400,
        beam: 190,
      })
    ),
  ];
  const running = [0, 1, 2].map((n) => kit.materials.get(`running-${n}`));
  const lanes = [0, 1, 2].map((n) => kit.materials.get(`lane-${n}`));
  lanes.forEach((lane) => lane.color.setScalar(0));
  return {
    layers,
    update(time, wake) {
      const breath =
        1 -
        BREATH.breath *
          (0.5 + 0.5 * Math.cos((time * Math.PI * 2) / BREATH.period));
      for (let n = 0; n < 3; n += 1) {
        const open = Math.min(
          1,
          Math.max(0, (wake - n * OPEN.step) / OPEN.rise)
        );
        running[n].color.setScalar(1 + (OPEN.gain - 1) * open);
        lanes[n].color.setScalar(OPEN.lit * open * breath);
      }
    },
  };
}
