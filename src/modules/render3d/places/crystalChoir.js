// Crystal Choir (docs/ROTEIRO.md "Os lugares" 5): a seam in the Ring's
// structure. Its two walls step down in terraces to a crack lit from
// inside; giant crystals grow from the terraces and the floor toward the
// light above, glowing from within: each cluster a spray of shards from one
// foot (his picks on cenario-3 and -4, 21/11: colour B, fans of shards), a
// few small violet ones on the terraces. The crack itself runs jagged along
// the floor and up onto the terraces; it gapes when the Prism Crown goes dark.

import { createSeededRandom } from '../asteroidMesh.js';
import { gradientDisc } from './kit.js';
import { SEAM_LIGHT, crack, crystal, seams, under } from './pieces.js';

// proposta 12/11: the seam's half-width at the top, each terrace's step
// across and down, its floor's depth (local units).
const SEAM = { half: 360, step: 250, drop: 270, tiers: 3, floor: -1150 };
// A cluster's fan: `shards` round its tall crystals, which stand `grow` times
// what they did, their scatter from a draw of its own (`seed`) so the rest of
// the place keeps its layout; every other shard is detail, built only when
// the quality preset asks for it (PlaceSets.setDetail: not on low). The violet clusters: `count`,
// their crystals, size and scatter `seed`. A faint `glow` at each foot.
const FAN = { shards: 12, grow: 1.2, seed: 31 };
const VIOLET = { count: 8, crystals: 4, size: 170, seed: 77 };
const FOOT_GLOW = 0.16;
// The light the crystals and cracks lay on the stone (kit.js header, "how
// a set takes light"). A cluster's pool: its reach `terrace` or `floor`
// times its size (past the fan's own shadow on the stone), shining from
// `lift` of its reach over its foot, `strength`; a foot nearer a lit one
// than `apart` of their two reaches stays unlit. A terrace crack's light:
// a line along each of its pieces, `reach` and `lift` in world units, its
// `cone` kept narrow so it stays on the crack's lips.
const POOL = { terrace: 2.2, floor: 1.3, lift: 0.25, strength: 3, apart: 0.35 };
const LIP = { reach: 200, lift: 1, strength: 1.5 };
// What the stone is made of (1/12, "texturas, materiais, detalhes"): the
// 'stone' family, `slab` set units a tile on the walls and floor, `scree` on
// the loose rock; each tier its own few tones, top to bottom (a block takes
// one by the draw that picked its tone before); the loose rock's own draw
// (`seed`), so nothing that stood before moves: `foot` pieces per unit of a
// cluster's size round each foot, on its halo's faint rim, the first a
// `boulder` (that share of the cluster's size, at most that big), on the
// floor only pieces up to `small` and only in the strip `floor` (set units
// off the seam's middle); `crack` the chance of a piece beside each run of
// a terrace crack, clear of it opened; a raised `shelf` on some top-tier
// blocks (`rise` high, set back from the edge) and a fallen block on the
// middle tier at each side (the first free of `spots` along it), both out
// of every halo and every lit foot's bright pool (`pool` of its reach).
const STONE = { slab: 360, scree: 70 };
const TIER_TONES = [
  ['#2b3035', '#34393e', '#262b30', '#3d4044'],
  ['#1f252b', '#272d33', '#1b2026', '#2e3236'],
  ['#15191e', '#1b2025', '#13171b', '#202429'],
];
const SCREE = {
  seed: 913,
  foot: 0.02,
  boulder: [0.2, 110],
  floor: [200, 290],
  crack: 0.5,
  shelf: 0.5,
  rise: 50,
  pool: 0.5,
  small: 40,
  spots: 75,
};

export function buildCrystalChoir(THREE, kit) {
  const { tone, random } = kit;
  const rock = kit.parts();
  const glow = kit.parts();
  const crystals = kit.parts();
  const later = [];
  const tiers = TIER_TONES.map((row) => row.map((css) => tone(css)));
  const floorTone = tone('#1b1f24');
  const frost = tone('#3d4a56');
  const seamGlow = tone('#8fe4ff', 0.42);
  const ice = tone('#00b4f0', 0.55);
  const violet = tone('#7a4cff', 0.6);
  const footGlow = new Map([
    [ice, tone('#5fe2ff', FOOT_GLOW)],
    [violet, tone('#a07cff', FOOT_GLOW)],
  ]);
  const halo = gradientDisc(THREE, (r) => (1 - r) ** 2, {
    rings: 3,
    sides: 16,
  });

  // The walls, terrace by terrace, broken into blocks along the seam.
  const length = 3600;
  const block = 320;
  const blocks = [];
  kit.surface('stone', { tile: STONE.slab });
  [-1, 1].forEach((side) => {
    for (let k = 0; k < SEAM.tiers; k += 1) {
      const inner = SEAM.half + (SEAM.tiers - 1 - k) * SEAM.step;
      const top = -k * SEAM.drop;
      for (let z = -length / 2; z < length / 2; z += block) {
        const jut = (random() - 0.3) * 90;
        const edge = inner - jut;
        const outer = 2300;
        const height = 220 + random() * 60;
        const color = tiers[k][Math.floor(random() * 4)];
        const lift = random() * 20;
        kit.box(
          rock,
          color,
          [(side * (edge + outer)) / 2, top - height / 2 + lift, z + block / 2],
          [outer - edge, height, block - 18]
        );
        blocks.push({
          side,
          k,
          edge,
          top: top + lift,
          z0: z + 9,
          z1: z + block - 9,
        });
      }
    }
  });
  // The seam's floor.
  kit.box(
    rock,
    floorTone,
    [0, SEAM.floor - 40, 0],
    [SEAM.half * 2 + 200, 80, length]
  );
  // The light in the crack: soft, wide, no hard line (a thin bright line
  // would read as a beam).
  kit.put(
    glow,
    gradientDisc(THREE, (r) => (1 - r) ** 1.6, { rings: 8, sides: 40 }),
    seamGlow,
    [0, SEAM.floor + 2, 0],
    [240, 1, length * 0.55]
  );

  // Crystal clusters: on the terrace edges leaning across the seam, and on
  // the floor standing up into it. Each is a fan of thin shards spread round
  // its lean, the longest in the middle, then its few tall crystals.
  const shard = createSeededRandom(FAN.seed);
  const put = (parts, length0, radius, at, turn, body) =>
    kit.put(parts, crystal(THREE, length0, radius, 6, 0.08), body, at, 1, turn);
  const fan = (foot, lean, scale, body) => {
    for (let i = 0; i < FAN.shards; i += 1) {
      const t = i / FAN.shards;
      const length0 =
        scale * (0.18 + shard() ** 1.5 * 0.55) * (1 - 0.35 * Math.abs(t - 0.5));
      const radius = length0 * (0.06 + shard() * 0.05);
      const spread = (t - 0.5) * 1.9 + (shard() - 0.5) * 0.35;
      const shape = [
        length0,
        radius,
        [
          foot[0] + (shard() - 0.5) * scale * 0.22,
          foot[1],
          foot[2] + (shard() - 0.5) * scale * 0.4,
        ],
        [
          (shard() - 0.5) * 1.1 + spread * 0.5,
          (shard() - 0.5) * 0.6,
          lean + spread,
        ],
        body,
      ];
      if (i % 2) later.push(shape);
      else put(crystals, ...shape);
    }
  };
  const feet = [];
  const cluster = (foot, lean, count, scale, body = ice, draw = random) => {
    const root = kit.put(
      glow,
      halo,
      footGlow.get(body),
      [foot[0], foot[1] + 3, foot[2]],
      [scale * 0.42, 1, scale * 0.5]
    );
    feet.push({ root, foot, scale });
    fan(foot, lean, scale * FAN.grow, body);
    for (let i = 0; i < count; i += 1) {
      const length0 = scale * (0.45 + draw() * 0.75) * FAN.grow;
      const radius = length0 * (0.07 + draw() * 0.04);
      const geometry = crystal(THREE, length0, radius, 6, 0.08);
      const at = [
        foot[0] + (draw() - 0.5) * scale * 0.35,
        foot[1],
        foot[2] + (draw() - 0.5) * scale * 0.5,
      ];
      kit.put(crystals, geometry, body, at, 1, [
        (draw() - 0.5) * 0.6,
        (draw() - 0.5) * 0.5,
        lean + (draw() - 0.5) * 0.5,
      ]);
    }
  };
  for (let i = 0; i < 12; i += 1) {
    const side = i % 2 === 0 ? -1 : 1;
    const k = Math.floor(random() * SEAM.tiers);
    const inner = SEAM.half + (SEAM.tiers - 1 - k) * SEAM.step;
    const z = (random() - 0.5) * length * 0.85;
    cluster(
      [side * (inner + 30), -k * SEAM.drop, z],
      side * 0.95,
      4 + Math.floor(random() * 3),
      420
    );
  }
  for (let i = 0; i < 5; i += 1) {
    const z = (i / 4 - 0.5) * length * 0.8 + (random() - 0.5) * 200;
    cluster(
      [(random() - 0.5) * 300, SEAM.floor, z],
      (random() - 0.5) * 0.9,
      5,
      760
    );
  }
  // The violet clusters, small, on the terraces (placed by their index).
  const lilac = createSeededRandom(VIOLET.seed);
  for (let i = 0; i < VIOLET.count; i += 1) {
    const side = i % 2 === 0 ? 1 : -1;
    const k = i % SEAM.tiers;
    const inner = SEAM.half + (SEAM.tiers - 1 - k) * SEAM.step;
    const z = (((i * 0.618) % 1) - 0.5) * length * 0.8;
    cluster(
      [side * (inner + 90 + (i % 3) * 60), -k * SEAM.drop, z],
      side * 0.5,
      VIOLET.crystals,
      VIOLET.size,
      violet,
      lilac
    );
  }
  // Each cluster's light on the stone at its foot, the biggest first; a
  // foot too near one already lit stays dark (two pools would cut each
  // other), so the pools keep dark stone between them.
  const lit = [];
  feet
    .sort((a, b) => b.scale - a.scale)
    .forEach(({ root, foot, scale }) => {
      const reach = scale * (foot[1] > SEAM.floor ? POOL.terrace : POOL.floor);
      const near = lit.some(
        (o) =>
          Math.hypot(...foot.map((c, k) => c - o.foot[k])) <
          (o.reach + reach) * POOL.apart
      );
      if (near) return;
      lit.push({ foot, reach });
      kit.light(root, {
        reach,
        lift: reach * POOL.lift,
        strength: POOL.strength,
      });
    });

  // proposta 12/11: the crack along the floor, and smaller ones that have
  // climbed onto the terraces. Built along x, then turned along the seam.
  const cracked = kit.parts();
  const gaping = kit.parts();
  const cold = tone(SEAM_LIGHT);
  // The floor's crack lights nothing of its own: the floor is its clusters'
  // pools. A terrace crack's light lies on its own lips, a line along each
  // piece, so it follows the zigzag.
  crack(kit, cracked, gaping, cold, [0, SEAM.floor + 6, 0], {
    length: length * 0.8,
    width: 13,
    jag: 90,
    steps: 26,
    branches: 7,
  });
  for (let i = 0; i < 8; i += 1) {
    const side = i % 2 === 0 ? -1 : 1;
    const k = 1 + (i % 2);
    const inner = SEAM.half + (SEAM.tiers - 1 - k) * SEAM.step;
    const at = [
      (i / 7 - 0.5) * length * 0.75,
      -k * SEAM.drop + 8,
      side * (inner + 140 + random() * 160),
    ];
    const run = 380 + random() * 300;
    const from = cracked.length;
    crack(kit, cracked, gaping, cold, at, { length: run, width: 6, jag: 46 });
    cracked
      .slice(from)
      .forEach((piece) => kit.light(piece, { strip: true, ...LIP }));
  }
  // Turned along the seam here, not as a group of their own: a light lands
  // only on the stone that shares its frame (kit.js header, "frames").
  kit.moved(cracked, [0, 0, 0], [0, Math.PI / 2, 0]);
  kit.moved(gaping, [0, 0, 0], [0, Math.PI / 2, 0]);
  const cracks = seams(kit, cracked, gaping, 'choir-seams', {
    rest: 0.16,
    open: 1.15,
  });

  scree(kit, rock, { blocks, feet, lit, cracked, tiers, frost });

  const object = new THREE.Group();
  object.add(
    kit.mesh(rock),
    kit.mesh(crystals, 'gem'),
    kit.mesh(glow, 'glow'),
    ...cracks.object.children
  );
  object.rotation.set(0, 0.32, 0);
  return {
    layers: [{ object, anchor: under(1000), follow: 0.4 }],
    detail() {
      const fine = kit.parts();
      later.forEach((shape) => put(fine, ...shape));
      const mesh = kit.mesh(fine, 'gem');
      object.add(mesh);
      return [mesh];
    },
    update: cracks.give,
  };
}

// The loose rock (1/12): rubble round each cluster's foot, some fallen
// down the step below it, standing in the foot's pool on purpose (a piece
// bars a little of its light, as anything in front of a lamp does); a piece
// here and there beside a terrace crack, clear of it opened; a raised shelf
// set back on some top-tier blocks and a fallen block on the middle tier at
// each side where there is room, their whole footprint clear of every
// crack, halo and lit foot's bright pool. All of it matte rock in the
// walls' mesh, from a draw of its own.
function scree(kit, rock, { blocks, feet, lit, cracked, tiers, frost }) {
  const { unit } = kit;
  const draw = createSeededRandom(SCREE.seed);
  const wedge = unit.drum(3);
  // The cracks as segments, each with the half width it opens to.
  const lines = cracked.map(({ matrix }) => {
    const e = matrix.elements;
    const run = Math.hypot(e[0], e[1], e[2]);
    return {
      x: e[12],
      y: e[13],
      z: e[14],
      dx: e[0] / run,
      dz: e[2] / run,
      half: run / 2,
      open: Math.hypot(e[8], e[9], e[10]) * 2.5,
    };
  });
  const offCrack = (x, z, margin) =>
    lines.every((l) => {
      const reach = l.half + l.open + margin;
      if (Math.abs(x - l.x) > reach || Math.abs(z - l.z) > reach) return true;
      const along = Math.max(
        -l.half,
        Math.min(l.half, (x - l.x) * l.dx + (z - l.z) * l.dz)
      );
      return (
        Math.hypot(x - l.x - along * l.dx, z - l.z - along * l.dz) >
        l.open + margin
      );
    });
  const offHalo = (x, z, grow = 0.8) =>
    feet.every(
      ({ foot, scale }) =>
        ((x - foot[0]) / (scale * 0.42)) ** 2 +
          ((z - foot[2]) / (scale * 0.5)) ** 2 >
        grow * grow
    );
  // Whether a footprint (x0..x1, z0..z1 at height y) keeps out of every
  // halo and every lit foot's bright pool, `pool` of its reach: a big part
  // there would cut the light.
  const clear = (x0, x1, z0, z1, y) => {
    const near = (foot) => [
      Math.max(x0, Math.min(x1, foot[0])),
      Math.max(z0, Math.min(z1, foot[2])),
    ];
    return (
      feet.every(({ foot }) => offHalo(...near(foot), 1.1)) &&
      lit.every(({ foot, reach }) => {
        const [x, z] = near(foot);
        return (
          Math.hypot(x - foot[0], y - foot[1], z - foot[2]) > reach * SCREE.pool
        );
      })
    );
  };
  // The stone's top under (x, z) for a piece `size` across: the highest
  // block there, or for a small one the floor's strip between the seam's
  // glow and the foot of the lowest step (a stone on the glow itself, or a
  // big one in the steps' shade against it, reads as a black hole).
  const topAt = (x, z, size) => {
    const margin = size * 0.6;
    let best = null;
    blocks.forEach((b) => {
      if (Math.sign(x) !== b.side || Math.abs(x) < b.edge + margin) return;
      if (z < b.z0 + margin || z > b.z1 - margin) return;
      if (!best || b.top > best.top) best = b;
    });
    if (best) return best.top;
    const off = Math.abs(x);
    return size <= SCREE.small &&
      off > SCREE.floor[0] &&
      off < SCREE.floor[1] - margin
      ? SEAM.floor
      : null;
  };
  const piece = (x, z, size, color, below = Infinity) => {
    const y = topAt(x, z, size);
    if (y === null || y > below) return false;
    const roll = draw();
    const flat = 0.7 + draw() * 0.45;
    const turn = [
      (draw() - 0.5) * 0.9,
      draw() * Math.PI * 2,
      (draw() - 0.5) * 0.9,
    ];
    const across = size * (0.7 + draw() * 0.5);
    if (roll < 0.45) {
      kit.put(
        rock,
        unit.rock,
        color,
        [x, y + size * flat * 0.15, z],
        [size * 0.55, size * flat * 0.55, across * 0.55],
        turn
      );
    } else if (roll < 0.8) {
      kit.box(
        rock,
        color,
        [x, y + size * flat * 0.3, z],
        [size, size * flat, across],
        turn
      );
    } else {
      kit.put(
        rock,
        wedge,
        color,
        [x, y + size * flat * 0.3, z],
        [size * 0.6, across, size * flat * 0.6],
        [Math.PI / 2, turn[1], turn[2]]
      );
    }
    return true;
  };

  kit.surface('stone', { tile: STONE.scree });
  feet.forEach(({ foot, scale }) => {
    const count = Math.round(scale * SCREE.foot);
    // only small scree on the floor (topAt): no boulder there
    const floor = foot[1] <= SEAM.floor;
    const rim = floor ? 0.6 : 0.8;
    let put = floor ? 1 : 0;
    for (let tries = 0; put < count && tries < count * 8; tries += 1) {
      const angle = draw() * Math.PI * 2;
      const r = rim + draw() ** 1.5 * 0.8;
      const x = foot[0] + Math.cos(angle) * scale * 0.42 * r;
      const z = foot[2] + Math.sin(angle) * scale * 0.5 * r;
      // the first a boulder big enough to cast, the rest scree
      const size = put
        ? Math.min(80, scale * (0.07 + draw() * 0.08) * (2 - r))
        : Math.min(SCREE.boulder[1], scale * SCREE.boulder[0]);
      if (!offHalo(x, z, rim) || !offCrack(x, z, size)) continue;
      const near = r < 1.2 ? frost : tiers[0][Math.floor(draw() * 4)];
      if (piece(x, z, size, floor ? frost : near, foot[1] + 25)) put += 1;
    }
  });
  lines.forEach((l) => {
    if (l.y < SEAM.floor + 50 || draw() > SCREE.crack) return;
    const side = draw() < 0.5 ? -1 : 1;
    const size = 22 + draw() * 20;
    const off = l.open + size + draw() * 30;
    const along = (draw() - 0.5) * l.half;
    const x = l.x + along * l.dx - side * off * l.dz;
    const z = l.z + along * l.dz + side * off * l.dx;
    if (offCrack(x, z, size * 0.7) && offHalo(x, z))
      piece(x, z, size, tiers[0][Math.floor(draw() * 4)]);
  });

  kit.surface('stone', { tile: STONE.slab });
  blocks.forEach((b) => {
    if (b.k !== 0 || draw() > SCREE.shelf) return;
    const back = b.edge + 130 + draw() * 120;
    const mid = (b.z0 + b.z1) / 2 + (draw() - 0.5) * 20;
    const rise = SCREE.rise * (0.7 + draw() * 0.6);
    const long = b.z1 - b.z0 - 30 - draw() * 40;
    const [x0, x1] = b.side > 0 ? [back, 2300] : [-2300, -back];
    if (!clear(x0, x1, mid - long / 2, mid + long / 2, b.top)) return;
    kit.box(
      rock,
      tiers[0][Math.floor(draw() * 4)],
      [(x0 + x1) / 2, b.top + rise / 2, mid],
      [x1 - x0, rise, long]
    );
  });
  // the fallen block: the first free spot along the side's middle tier,
  // from a drawn start (none where the side has no room)
  [-1, 1].forEach((side) => {
    const x = side * (SEAM.half + SEAM.step + 110);
    const start = draw();
    for (let i = 0; i < SCREE.spots; i += 1) {
      const z = (((start + i / SCREE.spots) % 1) - 0.5) * 3000;
      const y = topAt(x, z, 100);
      if (y === null || y > -SEAM.drop + 25 || !offCrack(x, z, 120)) continue;
      if (!clear(x - 90, x + 90, z - 90, z + 90, y)) continue;
      kit.box(
        rock,
        tiers[0][Math.floor(draw() * 4)],
        [x, y + 30, z],
        [150, 80, 110],
        [0.18 + draw() * 0.15, draw() * Math.PI, side * (0.2 + draw() * 0.15)]
      );
      break;
    }
  });
}
