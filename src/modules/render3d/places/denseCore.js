// Resonance Chamber (dense-core; docs/ROTEIRO.md "Os lugares" 6): a vast
// chamber inside the Ring. Massive ribs arch under the field from wall to
// wall, one after another into the distance, deep dark between them; the
// chamber's wall plates cling to the high sides and fall away into the dark
// below; the amber comes from thin cracks along the ribs and from deep
// under them, seen between. Deeper still, cold light shows through long
// cracks in the chamber's floor: what the Choir sings shut. They gape when
// the hymn breaks.

import { createSeededRandom } from '../asteroidMesh.js';
import { gradientDisc } from './kit.js';
import { SEAM_LIGHT, crack, seams, under } from './pieces.js';

// proposta 12/11: the ribs' arc (centre height, radius, angles from wall
// to wall through the bottom), their count, spacing and section; the wall
// plates reach from each end down to `wallDown` (angle, from the end).
const RIBS = {
  centre: 420,
  radius: 1900,
  from: 192,
  to: 348,
  count: 8,
  gap: 520,
  segments: 22,
  web: 190,
  depth: 150,
  flange: 330,
  wallDown: 34,
};
// The star's side of each flange (kit.js header, "how a set takes light"):
// nothing lies under the ribs to take a shadow, so the flange takes its own.
// Its star side stands a step `height` up to `end` (across, from its
// middle), its edge a bevel `tilt` degrees toward the star, `bevel` thick;
// the cracks at the step's foot light the shelf in its shadow.
const STEP = {
  height: 70,
  end: 80,
  tilt: 40,
  bevel: 16,
  crackLight: { reach: 150, strength: 1.8 },
};
// What the ribs are made of (1/12, "texturas, materiais, detalhes"): the
// 'stone' family, `tile` set units a repeat, every segment laid with its
// strata's normal across the rib (`segment`), so the bands run along the
// curve; `scree` on the loose rock. Each rib its own stone, whole (`pick`:
// 0 dark, 1 mid, 2 ashen), flange and step one value, its stratum a little
// lighter, the rim lighter still.
const STONE = { tile: 360, scree: 70 };
const RIB_STONE = {
  flange: ['#2f2720', '#3e342c', '#4a3e33'],
  ledge: ['#342b24', '#433830', '#504338'],
  rim: ['#463a2f', '#554739', '#625242'],
  pick: [1, 2, 0, 1, 2, 0, 1, 2],
};
// The wear (its own draw, `seed`): along each step's top a harder stratum
// `height` high, `front` back from the rim, `width` across, wandering
// slowly, a `jog` at most between segments; on it, in `run`s of a few
// segments, a thinner one (`share` of its width), `ore` of those runs a seam
// of rusty ore; a rim broken off on `notch` of the segments, `keep` of it
// left; `clusters` of rubble a rib, `pieces` each, `size` across.
const WEAR = {
  seed: 0xdc0e,
  ledge: {
    front: 18,
    width: [50, 110],
    jog: 6,
    height: 12,
    upper: {
      start: 0.15,
      run: [3, 7],
      share: [0.45, 0.65],
      back: 8,
      height: 10,
      ore: 0.35,
    },
  },
  notch: 0.1,
  keep: [0.35, 0.6],
  rubble: { clusters: 5, pieces: [3, 6], size: [12, 30] },
  ore: '#4e3522',
};

export function buildDenseCore(THREE, kit) {
  const { tone, random } = kit;
  const frame = kit.parts();
  const glow = kit.parts();
  const ribTones = [tone('#332c25'), tone('#2d2721'), tone('#38302a')];
  const flangeTones = RIB_STONE.flange.map((css) => tone(css));
  const rimTones = RIB_STONE.rim.map((css) => tone(css));
  const ledgeTones = RIB_STONE.ledge.map((css) => tone(css));
  const oreTone = tone(WEAR.ore);
  const plateTones = [tone('#211c18'), tone('#1c1815'), tone('#251f1a')];
  const ember = tone('#ff9a3a', 0.4);
  const DEG = Math.PI / 180;
  const { centre, radius: R, segments } = RIBS;
  const a0 = RIBS.from * DEG;
  const a1 = RIBS.to * DEG;
  const da = (a1 - a0) / segments;
  const seg = R * da;
  const arc = (a, r) => [Math.cos(a) * r, centre + Math.sin(a) * r];
  const z0 = (-(RIBS.count - 1) / 2) * RIBS.gap;
  const along = (a) => a + Math.PI / 2;
  const rTop = R - RIBS.web / 2 - 14;
  const tilt = STEP.tilt * DEG;
  const bevelEnd = -RIBS.flange / 2 + STEP.height / Math.tan(tilt);
  // A segment's box in the stone's axes: its own x radial, y across the rib,
  // z along it (`size` given as [along, radial, across], as the rib reads),
  // tipped `tip` about its length.
  const segment = (color, at, [l, h, w], a, tip = 0) =>
    kit.box(
      frame,
      color,
      at,
      [h, w, l],
      [Math.PI / 2 + tip, Math.PI / 2, along(a), 'ZXY']
    );
  // The rim's bevel at `a` on the rib at `z`, `share` of a segment long.
  const rimRadius = rTop - STEP.height / 2 + (Math.cos(tilt) * STEP.bevel) / 2;
  const rimPiece = (color, a, z, share) =>
    segment(
      color,
      [
        ...arc(a, rimRadius),
        z +
          (-RIBS.flange / 2 + bevelEnd) / 2 +
          (Math.sin(tilt) * STEP.bevel) / 2,
      ],
      [
        da * (rTop - STEP.height / 2) * 1.02 * share,
        STEP.bevel,
        STEP.height / Math.sin(tilt),
      ],
      a,
      -tilt
    );
  const ribs = [];
  kit.surface('stone', { tile: STONE.tile });

  for (let i = 0; i < RIBS.count; i += 1) {
    const z = z0 + i * RIBS.gap;
    const ribTone = ribTones[i % ribTones.length];
    const flangeTone = flangeTones[RIB_STONE.pick[i]];
    const rimTone = rimTones[RIB_STONE.pick[i]];
    const rib = { z, flangeTone, rimTone, parts: [], lit: new Set() };
    ribs.push(rib);
    let lit = -2;
    for (let j = 0; j < segments; j += 1) {
      const a = a0 + (j + 0.5) * da;
      // The rib: a deep web, a broad inner flange, an outer cap (an I).
      const [x, y] = arc(a, R);
      segment(ribTone, [x, y, z], [seg * 1.03, RIBS.web, RIBS.depth], a);
      const [fx, fy] = arc(a, R - RIBS.web / 2);
      const flange = segment(
        flangeTone,
        [fx, fy, z],
        [seg * 1.03, 28, RIBS.flange],
        a
      );
      // The flange's star side raised a step, its edge bevelled toward the
      // star (the rim); the step's lee face throws its shadow on the shelf.
      const [sx, sy] = arc(a, rTop - STEP.height / 2);
      const step = segment(
        flangeTone,
        [sx, sy, z + (bevelEnd + STEP.end) / 2],
        [da * rTop * 1.01, STEP.height, STEP.end - bevelEnd],
        a
      );
      const rim = rimPiece(rimTone, a, z, 1);
      rib.parts.push({ a, flange, step, rim });
      const [cx, cy] = arc(a, R + RIBS.web / 2);
      segment(ribTone, [cx, cy, z], [seg * 1.03, 24, RIBS.flange * 0.7], a);
      // A crack of light here and there at the step's foot, warming the
      // shelf in its shadow (one of two side by side lights: their pools
      // would meet in a hard seam, one light per face).
      if (random() < 0.1) {
        const [gx, gy] = arc(a, rTop - 2);
        const off = (random() - 0.5) * 10;
        const crackLight = kit.box(
          glow,
          ember,
          [gx, gy, z + STEP.end + 10 + off],
          [seg * (0.25 + random() * 0.3), 2, 3],
          [0, (random() - 0.5) * 0.04, along(a), 'ZYX']
        );
        if (lit !== j - 1) {
          kit.light(crackLight, { ...STEP.crackLight, strip: true });
          lit = j;
          rib.lit.add(j);
        }
      }
      // The wall between this rib and the next: plates high on the sides
      // only, thinning out as the wall falls away.
      if (i === RIBS.count - 1) continue;
      const fromEnd = Math.min(a - a0, a1 - a) / DEG;
      if (fromEnd > RIBS.wallDown || random() < fromEnd / RIBS.wallDown)
        continue;
      const [px, py] = arc(a, R + RIBS.web / 2 + 30);
      segment(
        plateTones[Math.floor(random() * plateTones.length)],
        [px, py, z + RIBS.gap / 2],
        [seg * 0.96, 34, RIBS.gap - RIBS.depth - 20],
        a
      );
    }
  }
  // The shelf under a lit ember crack stays plain: a surface there would
  // take from its pool.
  ribs.forEach((rib) =>
    rib.lit.forEach((j) => {
      rib.parts[j].flange.tile = 0;
    })
  );

  // The rock's wear (1/12), from a draw of its own so nothing that stood
  // before moves: a harder stratum along each step's top, its edge eroded
  // back and forth; a rim broken off here and there; rubble at the foot of
  // the stratum and under each break. None of it near a lit ember (a raised
  // part there would take from its pool).
  const draw = createSeededRandom(WEAR.seed);
  const stepTop = rTop - STEP.height;
  // A loose stone `size` across resting at radius `r` on the arc at `a`.
  const piece = (color, a, r, z, size) => {
    const flat = 0.5 + draw() * 0.3;
    const scale = [size, size * flat, size * (0.7 + draw() * 0.5)];
    const turn = [
      (draw() - 0.5) * 0.4,
      draw() * Math.PI * 2,
      along(a) + (draw() - 0.5) * 0.4,
    ];
    if (draw() < 0.8)
      kit.put(
        frame,
        kit.unit.rock,
        color,
        [...arc(a, r), z],
        scale.map((s) => s * 0.55),
        turn
      );
    else kit.box(frame, color, [...arc(a, r), z], scale, turn);
  };
  ribs.forEach((rib, i) => {
    const near = (j) =>
      rib.lit.has(j - 1) || rib.lit.has(j) || rib.lit.has(j + 1);
    const phase = [draw(), draw()].map((p) => p * Math.PI * 2);
    const ledgeTone = ledgeTones[RIB_STONE.pick[i]];
    const { width: span, height, front: back, upper } = WEAR.ledge;
    const front = rib.z + bevelEnd + back;
    const feet = [];
    let run = 0;
    let seam = ledgeTone;
    rib.parts.forEach(({ a, rim }, j) => {
      const width =
        span[0] +
        (span[1] - span[0]) *
          (0.5 +
            0.3 * Math.sin(j * 0.45 + phase[0]) +
            0.08 * Math.sin(j * 1.3 + phase[1])) +
        (draw() - 0.5) * WEAR.ledge.jog;
      segment(
        ledgeTone,
        [...arc(a, stepTop - height / 2), front + width / 2],
        [da * stepTop * 1.01, height, width],
        a
      );
      feet.push(front + width);
      // a thinner stratum on it, in runs of a few segments
      if (run === 0 && draw() < upper.start) {
        run = upper.run[0] + Math.floor(draw() * (upper.run[1] - upper.run[0]));
        seam = draw() < upper.ore ? oreTone : ledgeTone;
      }
      if (run > 0) {
        run -= 1;
        const top =
          width * (upper.share[0] + draw() * (upper.share[1] - upper.share[0]));
        segment(
          seam,
          [
            ...arc(a, stepTop - height - upper.height / 2),
            front + upper.back + top / 2,
          ],
          [da * (stepTop - height) * 1.01, upper.height, top],
          a
        );
      }
      if (near(j) || draw() > WEAR.notch) return;
      // the break: what is left of the rim at one end, its rubble below
      frame.splice(frame.indexOf(rim), 1);
      const keep = WEAR.keep[0] + draw() * (WEAR.keep[1] - WEAR.keep[0]);
      const side = draw() < 0.5 ? -1 : 1;
      rimPiece(rib.rimTone, a + (side * (1 - keep) * da) / 2, rib.z, keep);
      kit.surface('stone', { tile: STONE.scree });
      for (let k = 0; k < 2; k += 1) {
        const size = 16 + draw() * 16;
        piece(
          rib.flangeTone,
          a - (side * (keep + draw() * (1 - keep)) * da) / 2,
          rTop - size * 0.25,
          rib.z + (-RIBS.flange / 2 + bevelEnd) / 2 + (draw() - 0.5) * 40,
          size
        );
      }
      kit.surface('stone', { tile: STONE.tile });
    });
    kit.surface('stone', { tile: STONE.scree });
    for (let c = 0; c < WEAR.rubble.clusters; c += 1) {
      const j = Math.floor(draw() * segments);
      if (near(j)) continue;
      const [p0, p1] = WEAR.rubble.pieces;
      const count = p0 + Math.floor(draw() * (p1 - p0 + 1));
      for (let k = 0; k < count; k += 1) {
        const [s0, s1] = WEAR.rubble.size;
        const size = s0 + draw() ** 2 * (s1 - s0);
        piece(
          ledgeTone,
          a0 + (j + 0.5 + (draw() - 0.5) * 0.8) * da,
          stepTop - size * 0.25,
          Math.min(
            feet[j] + size * (0.7 + draw() * 1.6),
            rib.z + STEP.end - size * 0.7
          ),
          size
        );
      }
    }
    kit.surface('stone', { tile: STONE.tile });
  });
  // The deep light under the chamber, seen between the ribs: soft pools.
  for (let k = 0; k < 3; k += 1) {
    kit.put(
      glow,
      gradientDisc(THREE, (r) => (1 - r) ** 2, { rings: 8, sides: 32 }),
      tone('#ff8a30', 0.35 - k * 0.08),
      [(random() - 0.5) * 900, centre - R - 700 - k * 300, (k - 1) * 1200],
      [1500 + k * 300, 1, 1100]
    );
  }

  // proposta 12/11: the cracks in the floor, running down the chamber
  // under the ribs. Built along x, then turned along the chamber.
  const cracked = kit.parts();
  const gaping = kit.parts();
  const cold = tone(SEAM_LIGHT);
  [-520, 60, 610].forEach((x, i) =>
    crack(kit, cracked, gaping, cold, [(i - 1) * 500, centre - R - 420, x], {
      length: 2600 + random() * 900,
      width: 15,
      jag: 150,
      steps: 20,
      branches: 6,
    })
  );
  const cracks = seams(kit, cracked, gaping, 'chamber-seams', {
    rest: 0.2,
    open: 0.95,
  });
  cracks.object.rotation.y = Math.PI / 2;

  const object = new THREE.Group();
  object.add(kit.mesh(frame), kit.mesh(glow, 'glow'), cracks.object);
  object.rotation.set(0, 0.22, 0);
  return {
    layers: [{ object, anchor: under(380), follow: 0.3 }],
    update: cracks.give,
  };
}
