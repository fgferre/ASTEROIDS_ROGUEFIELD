// Prime Gate (docs/ROTEIRO.md "Os lugares" 3): right against the Ring's
// outer wall. The wall fills the view below the field, plate after plate,
// running lines along it, its rim edge across the top with space past it;
// in it a gate with power after a thousand years: its frame lined with
// light and lamps, guide lights leading to it, its shaft lit from inside.
// When Warden Prime yields the gate lets one hull through: its frame turns
// like a lock coming undone and the shaft and the guides flare.

import { createSeededRandom } from '../asteroidMesh.js';
import { gradientDisc } from './kit.js';
import { deckBox, hatch, lightPoint, pipeRun, under, vent } from './pieces.js';

// proposta 12/11: the wall's plates (cell size, extent, rim) and the gate
// (centre, aperture radius), in the wall's own units.
const WALL = { cell: [210, 150], x: [-2400, 2400], z: [-470, 1500] };
const GATE = { at: [520, 330], radius: 300 };
// proposta 12/11: the open gate — the frame's turn (radians: half a side),
// the shaft and guides `flare` times brighter, the turn done by `turned`
// of the wake and the flare starting at `from`.
const OPEN = { turn: Math.PI / 8, flare: 2.6, turned: 0.7, from: 0.25 };
// The light on the metal (kit.js header, "how a set takes light"): the rim
// lamps are floods turned out over the approach (`out` of the way from down
// to level), so each lays a pool on the rim's outer half and past its edge
// onto the plates at its foot, the inner half left to the cyan lip; the
// deepest shaft ring lights the shaft's wall above it, fading up to the lip.
const LIGHT = {
  out: 0.8,
  lamp: { reach: 440, lift: 70, strength: 0.8, cone: 0.26 },
  shaft: { reach: 220, lift: 0, strength: 3, strip: true },
};
// The plates sink darker away from the gate, so the eye rests on it: their
// full tone within `from` of its centre, `low` of it past `to`.
const DIM = { from: 450, to: 1200, low: 0.25 };

// What the wall is made of (1/12, Salvage Lanes' level): the plating's
// repeat (surfaces.js) on the plates, the gate's frame and the fittings.
const TILE = { wall: 320, frame: 220, fitting: 140 };
// The wall's livery, read from the game camera with squinted eyes: big
// fields of plates in a paint of their own ([x0, x1, z0, z1] of the plates'
// middles, two tones each), only near the gate, where the plates keep their
// tone (DIM: farther off the haze takes any step) — a faded warm field over
// the gate, and the approach `lane` between the guide lights, a lighter
// worn grey leading in, its last column (under the lamp's pool, where the
// chevrons are) left in the plates' own paint.
const ZONES = [
  { at: [120, 960, -260, 190], paint: ['#33241b', '#36271d'] },
  { at: [-1300, -100, 190, 490], paint: ['#5c6168', '#5f646b'], lane: true },
  { at: [-100, 300, 190, 490], lane: true },
];
// The service trenches between plate rows (on a seam: `z` across, `x`
// down), `wide` across, their pipes `pipe` thick: one along the upper deck,
// two branches off it, one down to the approach, one to the gate's foot.
// The plates along them are painted `border`, darker than the deck, so the
// wall reads in three values: lane, plain deck, trench borders.
const TRENCH = {
  border: '#0a0b0d',
  wide: 60,
  pipe: 8,
  runs: [
    { z: -260, from: -1560, to: 1800 },
    { x: -300, from: -260, to: 190 },
    { x: 330, from: -260, to: -110 },
  ],
};
// Faded hazard chevrons on the approach, pointing in: on the lane's plates
// in the columns whose middles are `at`, `per` plate, each arm `wide`.
const CHEVRONS = { at: [15, -195], per: [-45, 5, 55], wide: 20 };
// The dressing's paint: a few aged colours in the wall's narrow dark range.
const PAINT = {
  trim: '#24282d',
  steel: '#2b2f34',
  pipe: '#363a3f',
  rust: '#4a3424',
  collar: '#44474c',
  bay: '#08090b',
  lid: '#2a2e33',
  hazard: '#4a3218',
};
// How thick the plates' fittings stand: `near` the share of plates fitted
// out at the gate, `far` past `reach` of it.
const FIT = { near: 0.85, far: 0.04, from: 450, reach: 1200 };
// The rim edge and the ribs as built pieces (seen close on the journey's
// pass, they read as one plain bar each): the rim in `sections` of two
// paints, a collar `collar` wide over each joint, a worn trim plate on each
// section's top and a pipe along its inner face, `pipe` thick at `lift`; a
// clamp `clamp` wide over each rib at every plate row, none within `clear`
// of the gate (its lamps' pools).
const RIM = {
  sections: 11,
  paint: ['#1e2227', '#1a1d21'],
  collar: 16,
  pipe: 7,
  lift: 72,
  clamp: 14,
  clear: 760,
};

export function buildPrimeGate(THREE, kit) {
  const { tone, random } = kit;
  const fit = createSeededRandom(0x6a7e);
  const p = Object.fromEntries(
    Object.entries(PAINT).map(([name, css]) => [name, tone(css)])
  );
  const wall = kit.parts();
  const lit = kit.parts();
  // proposta 12/11: plates a shade darker so rocks and the ship read.
  const plates = [
    tone('#121418'),
    tone('#16191d'),
    tone('#0f1114'),
    tone('#1a1d21'),
  ];
  const recess = tone('#08090b');
  const trench = tone(TRENCH.border);
  const rib = tone('#1e2227');
  const line = tone('#7fe6ff', 0.16);
  // proposta 12/11: the gate's light — frame, lamps, shaft, guides.
  const gateLine = tone('#a8f0ff', 0.5);
  const lamp = tone('#eaf8ff', 1.2);
  const shaft = tone('#5fd8f0', 0.5);
  const guide = tone('#9fe8ff', 0.6);
  const zones = ZONES.map((zone) => ({
    ...zone,
    paint: zone.paint?.map((css) => tone(css)),
  }));

  const [cw, cz] = WALL.cell;
  const fromGate = (x, z) => Math.hypot(x - GATE.at[0], z - GATE.at[1]);
  const nearGate = (x, z) => fromGate(x, z) < GATE.radius * 1.55;
  const dim = (x, z) => {
    const k = Math.min(
      1,
      Math.max(0, (fromGate(x, z) - DIM.from) / (DIM.to - DIM.from))
    );
    return 1 - (1 - DIM.low) * k * k * (3 - 2 * k);
  };
  const zoneOf = (x, z) =>
    zones.find(({ at }) => x > at[0] && x < at[1] && z > at[2] && z < at[3]);
  // A plate's edges, drawn back from a trench along its seam.
  const half = TRENCH.wide / 2;
  const trimmed = (x0, x1, z0, z1) => {
    const e = [x0, x1, z0, z1];
    TRENCH.runs.forEach((t) => {
      const across = t.z === undefined ? [0, 1] : [2, 3];
      const along = t.z === undefined ? [2, 3] : [0, 1];
      const mid = (e[along[0]] + e[along[1]]) / 2;
      if (mid < t.from || mid > t.to) return;
      const seam = t.z ?? t.x;
      if (Math.abs(e[across[0]] - 6 - seam) < 1) e[across[0]] = seam + half;
      if (Math.abs(e[across[1]] + 6 - seam) < 1) e[across[1]] = seam - half;
    });
    return e;
  };
  kit.surface('plating', { tile: TILE.wall });
  const deck = [];
  for (let x = WALL.x[0]; x < WALL.x[1]; x += cw) {
    for (let z = WALL.z[0] + 60; z < WALL.z[1]; z += cz) {
      const cx = x + cw / 2;
      const cz0 = z + cz / 2;
      if (nearGate(cx, cz0)) continue;
      const deep = random() < 0.1;
      const h = deep ? 10 : 18 + random() * 22;
      const zone = zoneOf(cx, cz0);
      const pick = deep ? 0 : Math.floor(random() * plates.length);
      const [x0, x1, z0, z1] = trimmed(x + 6, x + cw - 6, z + 6, z + cz - 6);
      // a plate drawn back from a trench takes the trench borders' paint
      const border = x1 - x0 < cw - 12 || z1 - z0 < cz - 12;
      const paint = border
        ? trench
        : zone?.paint
          ? zone.paint[pick % 2]
          : plates[pick];
      kit.box(
        wall,
        deep ? recess : paint.clone().multiplyScalar(dim(cx, cz0)),
        [(x0 + x1) / 2, h / 2 - (deep ? 14 : 0), (z0 + z1) / 2],
        [x1 - x0, h, z1 - z0]
      );
      if (!deep) deck.push({ x0, x1, z0, z1, top: h, lane: zone?.lane });
    }
  }
  // Ribs across the plates every few columns, and the rim edge.
  for (let x = WALL.x[0]; x <= WALL.x[1]; x += cw * 4) {
    kit.box(
      wall,
      rib,
      [x, 34, (WALL.z[0] + WALL.z[1]) / 2],
      [28, 40, WALL.z[1] - WALL.z[0]]
    );
  }
  const span = WALL.x[1] - WALL.x[0];
  kit.box(wall, plates[2], [0, -10, WALL.z[0] - 25], [span, 70, 70]);
  rimAndRibs(kit, wall, p, dim, fromGate);
  kit.surface('plating', { tile: TILE.fitting });
  trenches(kit, wall, p, dim);
  deck.forEach((plate) => dressPlate(kit, wall, plate, p, dim, fit));
  // Running lines along the wall, dashed.
  [140, 560, 1080].forEach((z, n) => {
    for (let x = WALL.x[0]; x < WALL.x[1]; x += 340) {
      if (random() < 0.15) continue;
      if (
        Math.abs(z - GATE.at[1]) < GATE.radius * 1.6 &&
        Math.abs(x - GATE.at[0]) < GATE.radius * 1.7
      )
        continue;
      kit.box(lit, line, [x + 150, 46, z + n * 3], [290, 3, 5]);
    }
  });

  // The gate: an octagonal frame raised off the wall, clamps round it, the
  // shaft walls down into the dark, lamps at its corners and a lit edge.
  // The frame and its lights turn as one (`frame`, `frameLit`); the shaft
  // and the guides flare (`open`).
  const frame = kit.parts();
  const frameLit = kit.parts();
  const open = kit.parts();
  const [gx, gz] = GATE.at;
  const r = GATE.radius;
  const sides = 8;
  kit.surface('plating', { tile: TILE.frame });
  for (let i = 0; i < sides; i += 1) {
    const a = ((i + 0.5) / sides) * Math.PI * 2;
    const tangent = [0, -(a + Math.PI / 2), 0];
    const len = 2 * Math.tan(Math.PI / sides);
    const at = (k, y) => [
      gx + Math.cos(a) * r * k,
      y,
      gz + Math.sin(a) * r * k,
    ];
    kit.box(
      frame,
      rib,
      at(1.24, 50),
      [len * r * 1.24 + 8, 100, r * 0.42],
      tangent
    );
    kit.box(
      frame,
      p.trim,
      at(1.38, 90),
      [len * r * 0.7, 36, r * 0.12],
      tangent
    );
    kit.box(wall, recess, at(1.03, -150), [len * r * 1.03, 300, 16], tangent);
    // The lit lip on top of the frame, and a fainter one round its rim.
    kit.box(frameLit, gateLine, at(1.07, 102), [len * r * 1.07, 3, 6], tangent);
    kit.box(
      frameLit,
      gateLine.clone().multiplyScalar(0.4),
      at(1.44, 102),
      [len * r * 1.44, 3, 5],
      tangent
    );
    // Rings of light down the shaft, brighter the deeper: lit from inside.
    [-50, -120, -190].forEach((y, d) => {
      const ring = kit.box(
        open,
        shaft.clone().multiplyScalar(0.35 + d * 0.3),
        at(1.0, y),
        [len * r, 4, 8],
        tangent
      );
      if (d === 2) kit.light(ring, LIGHT.shaft);
    });
    const corner = (i / sides) * Math.PI * 2;
    lightPoint(
      kit,
      frameLit,
      lamp,
      [gx + Math.cos(corner) * r * 1.42, 128, gz + Math.sin(corner) * r * 1.42],
      12,
      {
        ...LIGHT.lamp,
        aim: [Math.cos(corner) * LIGHT.out, -1, Math.sin(corner) * LIGHT.out],
      }
    );
    if (i % 2 === 0) {
      kit.box(frame, rib, at(1.75, 30), [r * 0.62, 50, 60], [0, -a, 0]);
    }
  }
  kit.surface('plating', { tile: TILE.fitting });
  gateFittings(kit, frame, p);
  // The shaft's light, deep in the opening, and its spill on the wall.
  kit.put(
    open,
    gradientDisc(THREE, (k) => 0.12 + 0.88 * (1 - k) ** 3, {
      rings: 8,
      sides: 32,
    }),
    shaft,
    [gx, -260, gz],
    r
  );
  kit.put(
    open,
    gradientDisc(THREE, (k) => 0.12 * (1 - k) ** 2, {
      rings: 8,
      sides: 40,
      hole: 0.55,
    }),
    shaft,
    [gx, 120, gz],
    r * 2.4
  );
  // Guide lights along the wall leading in to the gate, brightening.
  for (let x = gx - r * 1.9, n = 0; n < 9; x -= 150, n += 1) {
    [-1, 1].forEach((s) =>
      kit.box(
        open,
        guide.clone().multiplyScalar(1 - n * 0.09),
        [x, 60, gz + s * r * 0.45],
        [40, 3, 9]
      )
    );
  }

  // The frame turns about the gate's centre. Its parts keep their place on
  // the wall (the light is baked from where the parts are, kit.js header),
  // and two groups carry the turn about the centre.
  const lock = new THREE.Group();
  lock.position.set(gx, 0, gz);
  const pivot = new THREE.Group();
  pivot.position.set(-gx, 0, -gz);
  pivot.add(kit.mesh(frame), kit.mesh(frameLit, 'glow'));
  lock.add(pivot);
  const object = new THREE.Group();
  object.add(
    kit.mesh(wall),
    kit.mesh(lit, 'glow'),
    kit.mesh(open, 'glow', 'gate-open'),
    lock
  );
  object.rotation.set(0, 0.14, 0);
  const flare = kit.materials.get('gate-open');
  return {
    layers: [{ object, anchor: under(1400), follow: 0.4 }],
    update(time, wake) {
      const k = Math.min(1, wake);
      const turn = Math.min(1, k / OPEN.turned);
      lock.rotation.y = OPEN.turn * turn * turn * (3 - 2 * turn);
      const up = Math.max(0, (k - OPEN.from) / (1 - OPEN.from));
      flare.color.setScalar(1 + (OPEN.flare - 1) * up);
    },
  };
}

// The rim edge in sections with collars, trim plates and a pipe, and the
// ribs' clamps (RIM); the rim's sections at the wall's tile, the rest at
// the fittings'.
function rimAndRibs(kit, wall, p, dim, fromGate) {
  const span = WALL.x[1] - WALL.x[0];
  const long = span / RIM.sections;
  const z = WALL.z[0] + 20;
  const paint = RIM.paint.map((css) => kit.tone(css));
  for (let i = 0; i < RIM.sections; i += 1) {
    kit.box(
      wall,
      paint[i % 2],
      [WALL.x[0] + (i + 0.5) * long, 50, z],
      [long, 110, 60]
    );
  }
  kit.surface('plating', { tile: TILE.fitting });
  for (let i = 0; i < RIM.sections; i += 1) {
    const x = WALL.x[0] + (i + 0.5) * long;
    kit.box(wall, p.trim, [x, 106, z], [long - 60, 3, 34]).whole = true;
    if (i > 0) {
      kit.box(
        wall,
        p.steel,
        [x - long / 2, 52, z],
        [RIM.collar, 116, 68]
      ).whole = true;
    }
  }
  pipeRun(
    kit,
    wall,
    [
      [WALL.x[0], RIM.lift, z + 30 + RIM.pipe],
      [WALL.x[1], RIM.lift, z + 30 + RIM.pipe],
    ],
    RIM.pipe,
    { color: p.pipe, collar: p.collar, flange: long }
  );
  const [, cz] = WALL.cell;
  for (let x = WALL.x[0]; x <= WALL.x[1]; x += WALL.cell[0] * 4) {
    for (let s = WALL.z[0] + 60 + cz; s < WALL.z[1]; s += cz) {
      if (fromGate(x, s) < RIM.clear) continue;
      if (TRENCH.runs.some((t) => t.z !== undefined && Math.abs(t.z - s) < 40))
        continue;
      kit.box(
        wall,
        p.trim.clone().multiplyScalar(Math.max(0.8, dim(x, s))),
        [x, 34, s],
        [36, 46, RIM.clamp]
      ).whole = true;
    }
  }
}

// The service trenches (TRENCH): a dark floor between the drawn-back
// plates, two pipes along it (one in old rust paint), a junction box where
// a branch meets the main run and where a run ends.
function trenches(kit, wall, p, dim) {
  const { wide, pipe: r } = TRENCH;
  const ends = [];
  TRENCH.runs.forEach((t, n) => {
    const across = t.z === undefined;
    const point = (s, o, y) => (across ? [t.x + o, y, s] : [s, y, t.z + o]);
    const mid = (t.from + t.to) / 2;
    const length = t.to - t.from;
    const [mx, , mz] = point(mid, 0, 0);
    const tone = dim(mx, mz);
    kit.box(
      wall,
      p.bay,
      point(mid, 0, -2),
      across ? [wide, 4, length] : [length, 4, wide]
    ).whole = true;
    [-1, 1].forEach((side) =>
      pipeRun(
        kit,
        wall,
        [point(t.from, side * 14, r), point(t.to, side * 14, r)],
        r,
        {
          color: (side < 0 ? p.rust : p.pipe).clone().multiplyScalar(tone),
          collar: p.collar.clone().multiplyScalar(tone),
          flange: 420,
        }
      )
    );
    if (n > 0) ends.push(point(t.from, 0, 0), point(t.to, 0, 0));
  });
  ends.forEach(([x, , z]) =>
    deckBox(kit, wall, [x, 0, z], [wide * 1.1, 26, wide * 1.1], {
      color: p.steel.clone().multiplyScalar(dim(x, z)),
      lid: p.lid.clone().multiplyScalar(dim(x, z)),
    })
  );
}

// One plate's fittings, more of them near the gate: on the approach its
// chevrons; elsewhere an inset access panel,
// a hatch, a vent grille, tie-down points or a junction box.
function dressPlate(kit, wall, plate, p, dim, fit) {
  const { x0, x1, z0, z1, top, lane } = plate;
  const x = (x0 + x1) / 2;
  const z = (z0 + z1) / 2;
  const w = x1 - x0;
  const d = z1 - z0;
  const k = dim(x, z);
  const c = (color) => color.clone().multiplyScalar(k);
  const near = Math.min(
    1,
    Math.max(
      0,
      (Math.hypot(x - GATE.at[0], z - GATE.at[1]) - FIT.from) /
        (FIT.reach - FIT.from)
    )
  );
  const share = FIT.near + (FIT.far - FIT.near) * near;
  if (lane) {
    const upper = z < GATE.at[1];
    // each chevron's arm on this plate, its point on the lane's middle
    if (CHEVRONS.at.some((m) => Math.abs(m - x) < 5)) {
      CHEVRONS.per.forEach((o) => {
        const [a, b] = upper
          ? [
              [x + o - 50, z0 + 22],
              [x + o + 10, z1 - 14],
            ]
          : [
              [x + o + 10, z0 + 14],
              [x + o - 50, z1 - 22],
            ];
        const dx = b[0] - a[0];
        const dz = b[1] - a[1];
        kit.box(
          wall,
          c(p.hazard),
          [(a[0] + b[0]) / 2, top + 0.8, (a[1] + b[1]) / 2],
          [Math.hypot(dx, dz), 1.6, CHEVRONS.wide],
          [0, -Math.atan2(dz, dx), 0]
        ).whole = true;
      });
    }
    return;
  }
  if (fit() > share) return;
  const roll = fit();
  const ox = (fit() - 0.5) * w * 0.3;
  const oz = (fit() - 0.5) * d * 0.3;
  const at = [x + ox, top, z + oz];
  if (roll < 0.3 || near > 0.8) {
    kit.box(wall, c(p.trim), [x, top + 1.5, z], [w * 0.64, 3, d * 0.56]).whole =
      true;
  } else if (roll < 0.5) {
    hatch(kit, wall, at, [66, 66], { color: c(p.steel), lid: c(p.lid) });
  } else if (roll < 0.7) {
    vent(kit, wall, at, [96, 58], { color: c(p.pipe), dark: p.bay });
  } else if (roll < 0.85) {
    [-1, 1].forEach((s) => {
      const tx = x + s * (w / 2 - 22);
      const tz = z - s * (d / 2 - 22);
      kit.box(wall, p.bay, [tx, top + 0.5, tz], [22, 1, 22]).whole = true;
      kit.box(wall, c(p.steel), [tx, top + 2.5, tz], [22, 5, 7]).whole = true;
    });
  } else if (near < 0.6) {
    deckBox(kit, wall, at, [58, 24, 40], {
      color: c(p.steel),
      lid: c(p.lid),
      turn: fit() < 0.5 ? 0 : Math.PI / 2,
    });
  }
}

// The gate frame's fittings, turning with it: an inset plate along each
// side of the rim's top (no mount at the lamps: any part near one dims its
// whole pool, measured 1/12; their own fixture carries them), a
// piston on each clamp out to its shoe, and a strut off the rim to a foot
// between the clamps.
function gateFittings(kit, frame, p) {
  const [gx, gz] = GATE.at;
  const r = GATE.radius;
  const sides = 8;
  const len = 2 * Math.tan(Math.PI / sides) * r;
  // a point `k` of the radius out along angle `a`, `t` across it
  const out = (a, k, y, t = 0) => [
    gx + Math.cos(a) * r * k - Math.sin(a) * t,
    y,
    gz + Math.sin(a) * r * k + Math.cos(a) * t,
  ];
  for (let i = 0; i < sides; i += 1) {
    const a = ((i + 0.5) / sides) * Math.PI * 2;
    kit.box(
      frame,
      i % 2 ? p.trim : p.steel,
      out(a, 1.2, 101),
      [len * 0.8, 2.4, r * 0.17],
      [0, -(a + Math.PI / 2), 0]
    );
    if (i % 2 === 0) {
      kit.box(frame, p.steel, out(a, 1.74, 67), [110, 22, 24], [0, -a, 0]);
      kit.box(frame, p.collar, out(a, 1.97, 67), [56, 12, 12], [0, -a, 0]);
      kit.box(frame, p.pipe, out(a, 2.03, 65), [26, 30, 46], [0, -a, 0]);
    } else {
      kit.box(frame, p.steel, out(a, 1.53, 36), [50, 18, 18], [0, -a, 0]);
      kit.box(frame, p.pipe, out(a, 1.62, 20), [24, 40, 34], [0, -a, 0]);
    }
  }
}
