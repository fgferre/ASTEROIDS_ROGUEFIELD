// Debris Wake (docs/ROTEIRO.md "Os lugares" 1): far outside the Ring, in the
// tail of its wreckage. The whole Ring small and broken in the distance, a
// cold small star off in a corner, and what the Ring let go of — torn
// panels, trusses, a module — drifting between them and the field. One piece
// in three carries the count's mark, a band across it, dark until the count
// passes: the Quarry Maw tallying the wreck piece by piece, left to right;
// when the Maw goes offline they give a last flash and go out, the nearest
// first (the stone goes uncounted).

import { createSeededRandom } from '../asteroidMesh.js';
import { gradientDisc } from './kit.js';
import { deckBox, hatch, pipeRun, ringBand, under, vent } from './pieces.js';

// proposta 12/11: the Ring's radius and its gap (radians), and the wreck's
// three depths (depth, follow, pieces, spread [x, z]).
const RING = { radius: 520, gap: [1.15, 2.05] };
const WRECK = [
  { depth: 900, follow: 0.18, count: 7, spread: [2600, 1900] },
  { depth: 1500, follow: 0.32, count: 16, spread: [2800, 2000] },
  { depth: 2300, follow: 0.55, count: 20, spread: [3400, 2400] },
];
// The count's marks (his pick on cenario-1, 20/11): one every `every`
// pieces; the count crosses the wreck `rate` times a second, from `margin`
// short of its left side to `margin` past its right, in `groups` steps
// across; a mark comes up over `rise` of the crossing as the count reaches
// it, at `peak`, and fades over `fade` behind it. proposta 12/11: the wake
// at which each depth's marks give a last `flash` and fade out over `fade`
// (`out` + `step` per depth).
const MARKS = {
  every: 3,
  groups: 6,
  rate: 0.16,
  margin: 0.25,
  rise: 0.08,
  fade: 0.3,
  peak: 1.25,
};
const DARK = { out: 0.1, step: 0.2, fade: 0.25, flash: 2.6 };
// The Ring's running lights as small fixtures near the deck's middle, each
// laying a tight cool pool on the plating round it (ringBand `lamp`).
const RING_LAMP = { side: 0.15, size: 0.55, reach: 95, lift: 18 };
// The Ring's decks painted in runs of `run` modules (fewest, most), each
// a zone — a darker one, the band's own paint (null), a worn lighter grey —
// now and then (`paintedShare`) a faded livery: dull red, faded blue.
const RING_RUNS = {
  run: [4, 9],
  zones: ['#434a55', null, '#6e7888'],
  painted: ['#5c4843', '#4a586c'],
  paintedShare: 0.25,
};
// A lit mark on a near panel tints its own plate a little round the band
// (a line light following the mark's gain), `reach` and `lift` of the
// piece's size.
const MARK_LIGHT = { reach: 0.3, lift: 0.05 };
// What the wreck is made of (1/12, Salvage Lanes' level): the worn plating
// (surfaces.js) on its plates, drums and the Ring's decks, `tile` and `ring`
// set units a repeat; the thin bars (trusses, ribs, rims) keep plain paint,
// and so does what lies in a light's pool (a lit mark's plate, the Ring's
// decks within `pool` of a lamp), so the pool keeps its level. Each piece
// is a torn stretch of hull, dressed by its depth (`level`: the nearest
// most, the deepest the surface alone) and never where a mark is: a marked
// piece wears the surface and nothing else. A torn panel (a `tornShare` of
// them per depth) loses a strip `torn` of its size along the edge away from
// its rim, in steps, its ribs and a stringer showing in the gaps; it wears
// one or two paint zones of a livery (a faded stripe, an old registration
// block, a darker bay); the nearest a scorched corner (`scorch` of them),
// a hatch or a vent (`fitting`), a cable stub hanging off the tear
// (`cable`); a share `painted` of them still wear a livery colour all
// over. Of the Ring's modules out of its lamps' pools, `deck` carry a
// raised plate down the middle, a hatch or a locker.
const DRESS = {
  tile: 90,
  ring: 60,
  pool: 48,
  level: [2, 1, 0],
  torn: 0.1,
  tornShare: [0.75, 0.4],
  scorch: 0.5,
  fitting: 0.45,
  cable: 0.4,
  painted: 0.3,
  deck: [0.22, 0.32, 0.4],
};
// The paint, inside the set's narrow dark range: the livery's survivors
// (dull red, faded blue, faded ochre, a worn lighter trim), a darker bay,
// scorch, the fittings' greys; on the Ring, its hatches and lids.
const PAINT = {
  livery: ['#3c2925', '#29374a', '#433a28', '#464c56'],
  bay: '#191b20',
  scorch: '#0f1012',
  lid: '#3d434d',
  pipe: '#262a31',
  ringHatch: '#3f4753',
  ringLid: '#6b7585',
};

// A part too small for a shadow edge to show across it, kept whole by the
// bake (pieces.js `fitted`); `plain` keeps it in plain paint.
function whole(part, plain = false) {
  part.whole = true;
  if (plain) part.tile = 0;
  return part;
}

// A torn panel's dressing (piece()'s frame: the plate in x-z, `d` deep,
// its rim at +z, its ribs under it): the steps of its torn edge (the -z
// strip `t` deep its plate gave up) and a stringer showing through them,
// its paint zones (boxes a hair thicker than the plate, so either face
// shows them) and, on the nearest, the scorch, a fitting and a cable.
function tornPanel(kit, out, size, d, t, level, fit, paint) {
  const s = size;
  const h = s * 0.05;
  const pick = (list) => list[Math.floor(fit() * list.length)];
  if (t) {
    for (let x = -s / 2; x < s / 2 - 1e-6; ) {
      const w = Math.min(s / 2 - x, s * (0.1 + fit() * 0.16));
      const keep = t * pick([0, 0.3, 0.6, 1]);
      if (keep) {
        const z = -d / 2 + t - keep / 2;
        whole(kit.box(out, paint.body, [x + w / 2, 0, z], [w, h, keep]));
      }
      x += w;
    }
    const run = s * (0.45 + fit() * 0.35);
    whole(
      kit.box(
        out,
        paint.dark,
        [(fit() - 0.5) * (s - run), -s * 0.035, -d / 2 + t * 0.55],
        [run, s * 0.03, s * 0.03]
      ),
      true
    );
  }
  // the zones, inside the plate's face (its rim side to its tear)
  const z0 = -d / 2 + t;
  const deep = d / 2 - z0;
  const zone = (color, x, w, z, depth, lift = 1.12) =>
    whole(kit.box(out, color, [x, 0, z], [w, h * lift, depth]));
  const zones = ['stripe', 'block', 'bay'];
  const count = level === 2 ? 2 : 1;
  const first = Math.floor(fit() * 3);
  for (let k = 0; k < count; k += 1) {
    const kind = zones[(first + k) % 3];
    if (kind === 'stripe') {
      const w = s * (0.1 + fit() * 0.07);
      const x = (fit() - 0.5) * (s - w) * 0.8;
      zone(paint.livery, x, w, z0 + deep / 2, deep - s * 0.004);
    } else if (kind === 'block') {
      const w = s * (0.22 + fit() * 0.12);
      const depth = deep * (0.35 + fit() * 0.2);
      const side = fit() < 0.5 ? -1 : 1;
      const x = side * (s / 2 - w / 2 - s * 0.002);
      zone(paint.block, x, w, d / 2 - depth / 2 - s * 0.002, depth, 1.17);
    } else {
      const w = s * (0.28 + fit() * 0.14);
      const depth = deep * 0.45;
      zone(
        paint.bay,
        (fit() - 0.5) * s * 0.3,
        w,
        z0 + deep * 0.45,
        depth,
        1.08
      );
    }
  }
  if (level < 2) return;
  const side = fit() < 0.5 ? -1 : 1;
  if (fit() < DRESS.scorch) {
    const x = side * s * 0.33;
    const z = z0 + deep * 0.2;
    zone(paint.scorch, x, s * 0.24, z, deep * 0.3, 1.24);
    zone(
      paint.scorch,
      x - side * s * 0.1,
      s * 0.12,
      z + deep * 0.12,
      deep * 0.2,
      1.24
    );
  }
  const top = h * 0.64;
  const at = [-side * s * (0.12 + fit() * 0.14), top, z0 + deep * 0.42];
  const roll = fit();
  if (roll < DRESS.fitting * 0.5) {
    hatch(kit, out, at, [s * 0.2, s * 0.15], {
      color: paint.bay,
      lid: paint.lid,
      turn: fit() < 0.5 ? 0 : Math.PI / 2,
    });
  } else if (roll < DRESS.fitting) {
    vent(kit, out, at, [s * 0.22, s * 0.13], {
      color: paint.lid,
      dark: paint.bay,
    });
  }
  if (t && fit() < DRESS.cable) {
    const x = (fit() - 0.5) * s * 0.6;
    const r = s * 0.012;
    const from = out.length;
    pipeRun(
      kit,
      out,
      [
        [x, top + r, z0 + s * 0.08],
        [x, top + r, z0 - s * 0.02],
        [x + s * 0.04, -s * 0.03, z0 - s * 0.12],
        [x + s * 0.03, -s * 0.09, z0 - s * 0.18],
      ],
      r,
      { color: paint.pipe }
    );
    out.slice(from).forEach((part) => (part.tile = 0));
  }
}

// One wreck piece in its own frame, `size` across: a torn panel (plate, a
// lighter rim along one edge, ribs under it), a truss (two rails, braces) or
// a module (a drum with an end plate). `mark` (parts, or null) takes the
// count's mark in the same frame, in `glow`: a band across the panel near
// its rim, a sleeve on a rail, a ring round the drum — thicker than what it
// is on, so it shows from either side. `dress` (null on a marked piece):
// { level, fit, paint } dresses it (DRESS); `lit` keeps its plate in plain
// paint (a lit mark's pool on it).
function piece(kit, shades, kind, size, mark, glow, dress, lit) {
  const { random } = kit;
  const [plainBody, dark, rim] = shades;
  const body = dress && kind !== 'truss' ? dress.paint.body : plainBody;
  const out = kit.parts();
  const plain = (part) => (part.tile = 0);
  if (kind === 'truss') {
    const L = size * 1.6;
    [-1, 1].forEach((s) =>
      plain(
        kit.box(
          out,
          rim,
          [0, 0, s * size * 0.12],
          [L, size * 0.04, size * 0.04]
        )
      )
    );
    for (let x = -L / 2; x <= L / 2; x += size * 0.22) {
      plain(
        kit.box(out, body, [x, 0, 0], [size * 0.03, size * 0.03, size * 0.26])
      );
      plain(
        kit.box(
          out,
          dark,
          [x + size * 0.11, 0, 0],
          [size * 0.03, size * 0.03, size * 0.34],
          [0, 0.9, 0]
        )
      );
    }
    if (mark) {
      kit.box(
        mark,
        glow,
        [size * 0.3, 0, size * 0.12],
        [size * 0.3, size * 0.075, size * 0.075]
      );
    }
  } else if (kind === 'module') {
    kit.put(
      out,
      kit.unit.drum(8),
      body,
      [0, 0, 0],
      [size * 0.3, size, size * 0.3],
      [0, 0, Math.PI / 2]
    );
    kit.box(
      out,
      rim,
      [size * 0.52, 0, 0],
      [size * 0.06, size * 0.7, size * 0.7]
    );
    plain(
      kit.box(
        out,
        dark,
        [-size * 0.3, size * 0.3, 0],
        [size * 0.5, size * 0.06, size * 0.9]
      )
    );
    // a band of the livery round the drum, at the end away from the mark's
    if (dress && dress.level > 0) {
      whole(
        kit.put(
          out,
          kit.unit.drum(8),
          dress.paint.livery,
          [-size * 0.22, 0, 0],
          [size * 0.305, size * 0.14, size * 0.305],
          [0, 0, Math.PI / 2]
        )
      );
    }
    if (mark) {
      kit.put(
        mark,
        kit.unit.drum(8),
        glow,
        [size * 0.18, 0, 0],
        [size * 0.32, size * 0.13, size * 0.32],
        [0, 0, Math.PI / 2]
      );
    }
  } else {
    const d = size * (0.4 + random() * 0.4);
    const torn =
      dress && dress.level > 0 && dress.fit() < DRESS.tornShare[2 - dress.level]
        ? size * DRESS.torn
        : 0;
    // a lit mark's plate in two: plain paint as far as its light reaches
    // (MARK_LIGHT `reach` round the band), the plating past it
    const cut = lit
      ? Math.max(-d / 2, d / 2 - size * (0.14 + MARK_LIGHT.reach + 0.02))
      : -d / 2 + torn;
    if (cut > -d / 2 + torn) {
      kit.box(
        out,
        body,
        [0, 0, (cut - d / 2 + torn) / 2],
        [size, size * 0.05, cut + d / 2 - torn]
      );
    }
    const plate = kit.box(
      out,
      body,
      [0, 0, (cut + d / 2) / 2],
      [size, size * 0.05, d / 2 - cut]
    );
    if (lit) plain(plate);
    plain(
      kit.box(
        out,
        rim,
        [0, size * 0.03, d / 2],
        [size * 0.96, size * 0.05, size * 0.05]
      )
    );
    for (let x = -size * 0.4; x < size * 0.45; x += size * 0.27) {
      plain(
        kit.box(
          out,
          dark,
          [x, -size * 0.05, 0],
          [size * 0.05, size * 0.07, d * 0.95]
        )
      );
    }
    if (dress && dress.level > 0) {
      const { level, fit, paint } = dress;
      tornPanel(kit, out, size, d, torn, level, fit, paint);
    }
    if (mark) {
      kit.box(
        mark,
        glow,
        [0, 0, d / 2 - size * 0.14],
        [size * 0.92, size * 0.075, size * 0.11]
      );
    }
  }
  return out;
}

export function buildDebrisWake(THREE, kit) {
  const { tone, random } = kit;

  // The whole Ring, small, leaning so it reads as a ring, its gap wide open
  // and a few of its modules drifting away from the torn ends.
  const hull = kit.parts();
  const lights = kit.parts();
  const ringTones = [tone('#56606f'), tone('#636e7e'), tone('#4b5462')];
  kit.surface('plating', { tile: DRESS.ring });
  const deckFit = createSeededRandom(RING.radius);
  const [strip, hatched, locker] = DRESS.deck;
  ringBand(kit, hull, lights, {
    radius: RING.radius,
    count: 96,
    width: 44,
    thick: 14,
    gap: RING.gap,
    tones: ringTones,
    light: tone('#a8c4ff', 0.7),
    lightEvery: 9,
    lamp: RING_LAMP,
    dress: (own, [length, thick, wide]) => {
      const top = thick / 2;
      const roll = deckFit();
      const z = (deckFit() < 0.5 ? -1 : 1) * wide * 0.22;
      if (roll < strip) {
        whole(
          kit.box(
            own,
            ringTones[Math.floor(deckFit() * 3)],
            [0, top + thick * 0.06, 0],
            [length * 0.8, thick * 0.12, wide * 0.3]
          )
        );
      } else if (roll < hatched) {
        hatch(kit, own, [0, top, z], [length * 0.4, wide * 0.26], {
          color: tone(PAINT.ringHatch),
          lid: tone(PAINT.ringLid),
        });
      } else if (roll < locker) {
        deckBox(
          kit,
          own,
          [0, top, z],
          [length * 0.36, thick * 0.4, wide * 0.2],
          {
            color: ringTones[2],
            lid: tone(PAINT.ringLid),
          }
        );
      }
      own.forEach((part) => (part.dressed = true));
    },
  });
  // In a lamp's pool the decks keep their plain paint and carry nothing.
  const lamps = lights.map(({ matrix: { elements: e } }) => [
    e[12],
    e[13],
    e[14],
  ]);
  const inPool = ({ matrix: { elements: e } }) =>
    lamps.some(
      ([x, y, z]) => Math.hypot(e[12] - x, e[13] - y, e[14] - z) < DRESS.pool
    );
  const decks = hull.filter((part) => !(part.dressed && inPool(part)));
  decks.forEach((part) => inPool(part) && (part.tile = 0));
  hull.length = 0;
  hull.push(...decks);
  // The decks painted in runs of a few modules each (RING_RUNS), out of
  // the pools; a deck is the part as wide as the band.
  const step = (Math.PI * 2) / 96;
  const runOf = [];
  const runFit = createSeededRandom(RING.radius + 1);
  while (runOf.length < 96) {
    const [few, most] = RING_RUNS.run;
    const paint =
      runFit() < RING_RUNS.paintedShare
        ? RING_RUNS.painted[Math.floor(runFit() * RING_RUNS.painted.length)]
        : RING_RUNS.zones[Math.floor(runFit() * RING_RUNS.zones.length)];
    const left = few + Math.floor(runFit() * (most - few + 1));
    for (let j = 0; j < left; j += 1) runOf.push(paint && tone(paint));
  }
  hull.forEach((part) => {
    const e = part.matrix.elements;
    if (part.dressed || inPool(part) || Math.hypot(e[8], e[9], e[10]) < 30) {
      return;
    }
    const a = (Math.atan2(e[14], e[12]) + Math.PI * 2) % (Math.PI * 2);
    const paint = runOf[Math.floor(a / step) % 96];
    if (paint) part.color = paint;
  });
  const along = (RING.radius * Math.PI * 2) / 96;
  for (let i = 0; i < 7; i += 1) {
    const end = i % 2 ? RING.gap[0] : RING.gap[1];
    const a = end + (i % 2 ? 1 : -1) * (0.1 + (i >> 1) * 0.09);
    const r = RING.radius * (1.04 + random() * 0.14 + (i >> 1) * 0.05);
    kit.box(
      hull,
      ringTones[i % 3],
      [Math.cos(a) * r, (random() - 0.5) * 60, Math.sin(a) * r],
      [along * 0.9, 14, 44],
      [random() * 2, -(a + Math.PI / 2) + random(), random() * 2]
    );
  }
  const ring = new THREE.Group();
  ring.add(kit.mesh(hull), kit.mesh(lights, 'glow'));
  ring.rotation.set(0.72, 0.3, 0.12, 'YXZ');

  // The cold star: a small hard point, a tight glow, a faint short halo.
  const star = kit.parts();
  kit.put(
    star,
    gradientDisc(
      THREE,
      (r) =>
        r < 0.05 ? 1.8 : 0.5 * Math.exp(-(r - 0.05) * 30) + 0.06 * (1 - r),
      { rings: 16, sides: 40 }
    ),
    tone('#cfe0ff', 2),
    [0, 0, 0],
    360
  );

  // The wreck, at three depths: dark, quiet, edges a shade lighter so the
  // shapes read, the nearest with the most contrast between its plate and
  // its rim and ribs, the deepest darker and bluer; the marks a cold pale
  // blue, far from the orbs' gold.
  const shadesOf = [
    ['#30353e', '#1a1d23', '#566072'],
    ['#2a2f37', '#1c1f25', '#4b5361'],
    ['#252a34', '#1b1e25', '#434b5a'],
  ].map((layer) => layer.map((css) => tone(css)));
  const markTone = tone('#a9c6ff');
  const kinds = ['panel', 'panel', 'truss', 'panel', 'module'];
  const marks = [];
  kit.surface('plating', { tile: DRESS.tile });
  const livery = PAINT.livery.map((css) => tone(css));
  const layers = WRECK.map(({ depth, follow, count, spread }, n) => {
    const wreck = kit.parts();
    const groups = Array.from({ length: MARKS.groups }, () => kit.parts());
    const fit = createSeededRandom(depth);
    // a deeper layer's paint a step darker, as its shades are
    const k = 1 - n * 0.12;
    // a share `painted` of the dressed pieces still wear a livery colour
    // all over (its first three: not the light trim)
    const paintOf = () => ({
      body:
        DRESS.level[n] > 0 && fit() < DRESS.painted
          ? livery[Math.floor(fit() * 3)].clone().multiplyScalar(k)
          : shadesOf[n][0],
      dark: shadesOf[n][1],
      livery: livery[Math.floor(fit() * livery.length)]
        .clone()
        .multiplyScalar(k),
      block: livery[Math.floor(fit() * livery.length)]
        .clone()
        .multiplyScalar(k),
      bay: tone(PAINT.bay, k),
      scorch: tone(PAINT.scorch),
      lid: tone(PAINT.lid, k),
      pipe: tone(PAINT.pipe, k),
    });
    for (let i = 0; i < count; i += 1) {
      const size = (70 + random() ** 2 * 120) * (1 - n * 0.15);
      const at = [
        (random() - 0.5) * spread[0],
        (random() - 0.5) * 300,
        (random() - 0.5) * spread[1],
      ];
      const turn = [random() * 6, random() * 6, random() * 6];
      const mark = i % MARKS.every === 1 ? kit.parts() : null;
      const kind = kinds[(i + n) % kinds.length];
      const level = DRESS.level[n];
      const dress = mark ? null : { level, fit, paint: paintOf() };
      const lit = Boolean(mark) && n === 0 && kind === 'panel';
      const out = piece(
        kit,
        shadesOf[n],
        kind,
        size,
        mark,
        markTone,
        dress,
        lit
      );
      if (lit) {
        kit.light(mark[0], {
          reach: size * MARK_LIGHT.reach,
          lift: size * MARK_LIGHT.lift,
          strip: true,
        });
      }
      wreck.push(...kit.moved(out, at, turn));
      if (mark) {
        const across = at[0] / spread[0] + 0.5;
        const g = Math.min(MARKS.groups - 1, Math.floor(across * MARKS.groups));
        groups[g].push(...kit.moved(mark, at, turn));
      }
    }
    const object = new THREE.Group();
    object.add(kit.mesh(wreck));
    groups.forEach((parts, g) => {
      if (!parts.length) return;
      const name = `marks-${n}-${g}`;
      object.add(kit.mesh(parts, 'glow', name));
      marks.push({ material: kit.materials.get(name), n, g });
    });
    return { object, anchor: under(depth), follow };
  });

  return {
    layers: [
      {
        object: kit.mesh(star, 'glow'),
        anchor: under(4100, -1900, -1250),
        follow: 0.96,
      },
      { object: ring, anchor: under(3400, 1250, -500), follow: 0.9 },
      ...layers,
    ],
    update(time, wake) {
      const { margin, groups, rise, fade, peak } = MARKS;
      const count = ((time * MARKS.rate) % 1) * (1 + 2 * margin) - margin;
      for (let k = 0; k < marks.length; k += 1) {
        const { material, n, g } = marks[k];
        const out = (wake - DARK.out - n * DARK.step) / DARK.fade;
        if (out > 0) {
          material.color.setScalar(DARK.flash * Math.max(0, 1 - out) ** 2);
          continue;
        }
        const since = count - (g + 0.5) / groups;
        const lit =
          since < -rise
            ? 0
            : since < 0
              ? 1 + since / rise
              : Math.max(0, 1 - since / fade);
        material.color.setScalar(peak * lit);
      }
    },
  };
}
