// Furnace Drift (docs/ROTEIRO.md "Os lugares" 4): inside the Ring, on the
// star's side. The star huge and close, its disc partly out of frame in its
// corona; the Ring's inner face a dark band across it, vents glowing along
// it; nearer, heat vents rising out of the dark. Hairline cracks of cold
// light run along the face: they open when the Kiln goes cold (the
// chapter's turn: the heat was holding them shut).

import { createSeededRandom } from '../asteroidMesh.js';
import { slab } from '../enemies/shapes.js';
import { gradientDisc } from './kit.js';
import {
  SEAM_LIGHT,
  crack,
  pipeRun,
  seams,
  starGlow,
  under,
} from './pieces.js';

// Its light is heat, not lamps (kit.js header, "how a set takes light"): a
// grille of vents a broad warm pool on the plates and rails round it, a
// stack's mouth one on its cap and grille; the rest is the star's and the
// dark's. The cracks light nothing: every one crosses a vent's pool, and a
// thin line beside a broad pool splits the plates into hard blocks (one light
// per face).
const LIGHT = {
  vent: { reach: 700, lift: 120, strength: 5 },
  mouth: { reach: 5, lift: 0.9, strength: 3 }, // reach and lift of its radius
};
// The Ring's face leans this way (parts moved, not the layer turned: a turned
// layer loses its baked star past lighting.js SCULPT.turned).
const FACE_TURN = [0, -0.32, 0.04];
// The plating's repeat (surfaces.js): half the band's width on its plates
// and rails, smaller on a stack's drums. A part in a heat pool (a vent's
// plate, a stack's cap and grille) keeps plain paint (tile 0): the plating
// under a pool takes about 3 levels off it, and the pools are approved.
const TILE = { band: 210, stack: 120 };
// The foundry's paint (1/12, "texturas, materiais, detalhes"), heat told in
// value over large areas, the only way a step survives this haze: each vent's
// own plate dark under its pool, the plate upwind of it a cooler grey, the
// one downwind a warmer grey under a fan of soot blown off the grille; ashy
// crust round grilles and mouths; a stack's heat tint from its mouth down
// (dull blue-grey, straw, rust), told by flanged rings round it; pipes and
// ducts along the rails. Light paint for this set: the haze takes all but a
// few levels of it.
const PAINT = {
  cool: ['#4a4743', '#45423e'],
  warm: '#463c33',
  fan: '#080605',
  crust: '#806650',
  pipe: '#4f463c',
  collar: '#5e5246',
  tint: ['#46505e', '#6e5a3a', '#5c3322'],
};
// The dressing's own random stream, so the set's (kit.random) runs as before.
const DRESS_SEED = 0xf0d7;

export function buildFurnaceDrift(THREE, kit) {
  const { tone, random } = kit;
  const fit = createSeededRandom(DRESS_SEED);
  const p = Object.fromEntries(
    Object.entries(PAINT).map(([name, css]) => [
      name,
      Array.isArray(css) ? css.map((c) => tone(c)) : tone(css),
    ])
  );

  // The star: a limb-darkened disc and its corona, one glow.
  const star = kit.parts();
  kit.put(
    star,
    starGlow(THREE, {
      limb: 0.45,
      falloff: 6,
      tail: 0.05,
      rings: 30,
      sides: 72,
    }),
    tone('#ff9a50', 0.6),
    [0, 0, 0],
    4400
  );

  // The Ring's inner face: a long dark band of plates and ribs crossing in
  // front of the star, its vents in short grilles along it.
  const band = kit.parts();
  const vents = kit.parts();
  const plates = [tone('#120e0c'), tone('#16110e'), tone('#0f0c0a')];
  const rib = tone('#1c1511');
  const heat = tone('#ff7a28', 0.55);
  // the band's grilles dimmer than the stacks' mouths: they lie across the
  // play, beside the orbs and the shots
  const grille = tone('#ff7a28', 0.35);
  const seg = 260;
  const segments = [];
  kit.surface('plating', { tile: TILE.band });
  for (let x = -4000; x < 4000; x += seg) {
    const n = Math.round(x / seg);
    const plate = kit.box(
      band,
      plates[Math.floor(random() * 3)],
      [x, 0, 0],
      [seg - 10, 50, 420]
    );
    segments.push({ n, x, plate, vent: false });
    if (n % 3 === 0) {
      kit.box(band, rib, [x - seg / 2, 50, 0], [40, 110, 520]);
      kit.box(band, rib, [x - seg / 2, -90, 0], [70, 140, 200]);
    }
    // every third segment, on both sides of the middle (n % 3 is negative
    // left of it)
    if ((n + 300) % 3 === 1 && random() < 0.75) {
      segments.at(-1).vent = true;
      for (let k = 0; k < 4; k += 1) {
        const bar = kit.box(
          vents,
          grille,
          [x - 54 + k * 36, 27, 0],
          [12, 3, 150]
        );
        if (k === 1) kit.light(bar, LIGHT.vent);
      }
    }
  }
  [-215, 215].forEach((z) => kit.box(band, rib, [0, 26, z], [8000, 60, 30]));
  // proposta 12/11: the cracks along the face, between its rails.
  const cracked = kit.parts();
  const gaping = kit.parts();
  const cold = tone(SEAM_LIGHT);
  for (let i = 0; i < 9; i += 1) {
    crack(
      kit,
      cracked,
      gaping,
      cold,
      [-2800 + i * 700 + (random() - 0.5) * 300, 27, (random() - 0.5) * 240],
      { length: 420 + random() * 380, width: 6, jag: 38 }
    );
  }
  dressBand(kit, band, segments, gaping, p, fit);
  [band, vents, cracked, gaping].forEach((parts) =>
    kit.moved(parts, [0, 0, 0], FACE_TURN)
  );
  const cracks = seams(kit, cracked, gaping, 'furnace-seams', {
    rest: 0.14,
    open: 1.6,
  });

  // Heat vents rising from below: dark stacks, their mouths a dull glow
  // behind a grille.
  const stacks = kit.parts();
  const mouths = kit.parts();
  const stack = [tone('#1a1411'), tone('#15100d')];
  [
    [-760, 0, 280, 80],
    [-900, -120, -300, 100],
    [820, -60, 420, 90],
    [980, -160, -220, 70],
  ].forEach(([x, y, z, r], i) => {
    dressStack(kit, stacks, [x, y, z], r, stack[i % 2], p);
    kit.surface('plating', { tile: 0 });
    kit.put(
      stacks,
      kit.unit.drum(8),
      stack[(i + 1) % 2],
      [x, y - 10, z],
      [r * 1.3, 40, r * 1.3]
    );
    [-0.5, 0, 0.5].forEach((k) =>
      kit.box(stacks, stack[0], [x + k * r, y + 14, z], [r * 0.12, 10, r * 1.8])
    );
    mouthCrust(kit, stacks, [x, y + 10, z], r, p, fit);
    const mouth = kit.put(
      mouths,
      gradientDisc(THREE, (k) => (k < 0.7 ? 0.8 : 0.8 - (k - 0.7) * 2.6), {
        rings: 4,
        sides: 16,
      }),
      heat,
      // on the cap's top (y + 10), under the grille's bars
      [x, y + 11, z],
      r * 0.95
    );
    kit.light(mouth, {
      ...LIGHT.mouth,
      reach: r * LIGHT.mouth.reach,
      lift: r * LIGHT.mouth.lift,
    });
  });

  const face = new THREE.Group();
  face.add(kit.mesh(band), kit.mesh(vents, 'glow'), cracks.object);
  const near = new THREE.Group();
  near.add(kit.mesh(stacks), kit.mesh(mouths, 'glow'));
  return {
    layers: [
      {
        object: kit.mesh(star, 'glow'),
        anchor: under(4200, 2150, 1000),
        follow: 0.97,
      },
      { object: face, anchor: under(2400, 0, -300), follow: 0.7 },
      { object: near, anchor: under(1100), follow: 0.35 },
    ],
    update: cracks.give,
  };
}

// Where the cracks lie (their open width, crack()'s `gape`), as segments in
// the band's frame: a fitting never covers a stretch of one.
function crackLines(parts) {
  return parts.map(({ matrix: { elements: e } }) => ({
    x: e[12],
    z: e[14],
    ax: e[0] / 2,
    az: e[2] / 2,
    half: Math.hypot(e[8], e[10]) / 2,
  }));
}
function onCrack(lines, x, z, margin) {
  return lines.some((c) => {
    const len2 = c.ax * c.ax + c.az * c.az;
    const t = Math.max(
      -1,
      Math.min(1, ((x - c.x) * c.ax + (z - c.z) * c.az) / len2)
    );
    return Math.hypot(x - c.x - c.ax * t, z - c.z - c.az * t) < c.half + margin;
  });
}

// A raised scorched lip from (x0, z0) to (x1, z1), `w` wide, `h` high,
// broken where a crack passes under it and in lumps of uneven height.
function lip(kit, parts, color, [x0, z0, x1, z1], w, h, lines, fit) {
  const len = Math.hypot(x1 - x0, z1 - z0);
  const step = 4;
  const count = Math.ceil(len / step);
  let from = null;
  const turn = -Math.atan2(z1 - z0, x1 - x0);
  // a run cut into lumps of uneven length, height, width and set
  const emit = (a, b) => {
    for (let s0 = a * step; b * step - s0 >= 10; ) {
      const left = b * step - s0;
      const s = left < 140 ? left : 60 + fit() * 50;
      const m = s0 + s / 2;
      const hh = h * (0.5 + fit() * 0.9);
      const shift = (fit() - 0.5) * w * 0.5;
      kit.box(
        parts,
        color,
        [
          x0 + ((x1 - x0) * m) / len - Math.sin(turn) * shift,
          25 + hh / 2,
          z0 + ((z1 - z0) * m) / len + Math.cos(turn) * shift,
        ],
        [s + 2, hh, w * (0.7 + fit() * 0.6)],
        [0, turn + (fit() - 0.5) * 0.2, 0]
      ).whole = true;
      s0 += s;
    }
  };
  for (let i = 0; i <= count; i += 1) {
    const t = Math.min(i * step, len);
    const free = !onCrack(
      lines,
      x0 + ((x1 - x0) * t) / len,
      z0 + ((z1 - z0) * t) / len,
      w / 2 + 3
    );
    if (free && from === null) from = i;
    if ((!free || i === count) && from !== null) {
      emit(from, free ? i : i - 1);
      from = null;
    }
  }
}

// The band dressed: its plates painted by heat (the vent's own plate keeps
// its paint and plain finish, under its pool), a soot fan off each grille
// across the plate downwind (+x), a scorched lip round it, pipes and a duct
// along the rails in the bays between the ribs, jogging off the rail midway,
// few toward the band's far ends.
function dressBand(kit, band, segments, gaping, p, fit) {
  const { THREE } = kit;
  const lines = crackLines(gaping);
  const vented = new Set(segments.filter((s) => s.vent).map((s) => s.n));
  segments.forEach(({ n, plate }) => {
    if (vented.has(n)) plate.tile = 0;
    else plate.color = vented.has(n - 1) ? p.warm : p.cool[n & 1];
  });
  kit.surface('plating', { tile: 0 });
  const fan = slab(
    THREE,
    [
      [137, -95],
      [137, 95],
      [382, 165],
      [382, -165],
    ],
    25,
    26.2,
    0
  );
  segments
    .filter((s) => s.vent)
    .forEach(({ x }) => {
      kit.put(band, fan, p.fan, [x, 0, 0]).whole = true;
      const [ax, az] = [70, 86];
      const near = lines.filter((c) => Math.abs(c.x - x) < 200);
      // [side, width, height]: the +z lip, whose outer face the game camera
      // sees, out of the pool's light, kept low so it cuts no dark line
      // across the pool
      [
        [[x - ax, -az, x + ax, -az], 7, 4],
        [[x - ax, az, x + ax, az], 7, 1.6],
        [[x - ax, -az, x - ax, az], 8, 4],
        [[x + ax, -az, x + ax, az], 8, 4],
      ].forEach(([side, w, h]) =>
        lip(kit, band, p.crust, side, w, h, near, fit)
      );
    });
  // the bays between ribs (a rib every third segment): a pipe on the -z
  // rail's side, a duct on the +z's, each in about half the bays
  kit.surface('plating', { tile: TILE.band });
  const ribs = segments.filter((s) => s.n % 3 === 0).map((s) => s.x - 130);
  for (let i = 0; i + 1 < ribs.length; i += 1) {
    const [a, b] = [ribs[i] + 20, ribs[i + 1] - 20];
    const near = 1 - Math.abs((a + b) / 2) / 3600;
    const bay = lines.filter((c) => c.x > a - 100 && c.x < b + 100);
    [
      [-188, 7, 1],
      [182, 11, -1],
    ].forEach(([z, r, inward]) => {
      if (fit() > near * 0.75) return;
      const jog = a + (b - a) * (0.3 + fit() * 0.4);
      const off = z + inward * r * 2.6;
      const points = [
        [a, 25 + r, z],
        [jog - r * 3, 25 + r, z],
        [jog + r * 3, 25 + r, off],
        [b, 25 + r, off],
      ];
      // a run that would lie over a crack (open) is left out
      const crossed = points.slice(1).some((q, k) => {
        const o = points[k];
        const steps = Math.ceil(Math.hypot(q[0] - o[0], q[2] - o[2]) / 8);
        return Array.from({ length: steps + 1 }, (_, j) => j / steps).some(
          (t) =>
            onCrack(
              bay,
              o[0] + (q[0] - o[0]) * t,
              o[2] + (q[2] - o[2]) * t,
              r * 1.6
            )
        );
      });
      if (crossed) return;
      pipeRun(kit, band, points, r, {
        color: p.pipe,
        collar: p.collar,
        flange: 320,
      });
    });
  }
}

// A stack's drum, flanged rings round it in its heat tint from the mouth
// down, a pipe up the side that faces the arena.
function dressStack(kit, stacks, [x, y, z], r, body, p) {
  kit.surface('plating', { tile: TILE.stack });
  kit.put(stacks, kit.unit.drum(8), body, [x, y - 400, z], [r, 800, r]);
  // a drum's sides lie in the star's shade, where paint barely shows: the
  // heat tint is told by the flanged rings round it, whose tops take the light
  p.tint.forEach((color, k) => {
    kit.put(
      stacks,
      kit.unit.drum(8),
      color,
      [x, y - 110 - k * 130, z],
      [r * 1.1, 16, r * 1.1]
    ).whole = true;
  });
  const side = Math.atan2(-x, -z);
  const out = r * 1.14;
  const t = r * 0.14;
  const at = (d) => [x + Math.sin(side) * d, z + Math.cos(side) * d];
  const [px, pz] = at(out);
  kit.box(stacks, p.pipe, [px, y - 370, pz], [t, 680, t], [0, side, 0]).whole =
    true;
  [-90, -300, -560].forEach((dy) => {
    const [bx, bz] = at(r * 1.02);
    kit.box(
      stacks,
      p.collar,
      [bx, y + dy, bz],
      [t * 1.4, t * 0.8, r * 0.3],
      [0, side, 0]
    ).whole = true;
  });
}

// A stack's mouth crusted: low scorched lips along the cap's top edge (low,
// so they shade none of the rim the mouth lights), uneven, one or two gone.
function mouthCrust(kit, stacks, [x, y, z], r, p, fit) {
  for (let k = 0; k < 8; k += 1) {
    if (fit() < 0.2) continue;
    const a = Math.PI / 8 + (k * Math.PI) / 4;
    const h = 3 + fit() * 3;
    const d = r * (1.15 + fit() * 0.03);
    kit.box(
      stacks,
      p.crust,
      [x + Math.sin(a) * d, y + h / 2, z + Math.cos(a) * d],
      [r * (0.55 + fit() * 0.35), h, r * 0.1],
      [0, a, 0]
    ).whole = true;
  }
}
