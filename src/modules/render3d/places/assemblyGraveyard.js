// Assembly Graveyard (docs/ROTEIRO.md "Os lugares" 7): the shipyards, where
// the same chassis is built again and again and never finished. A line of
// slips recedes into the haze, each holding the SAME hull in the same gantry
// cradle, each one step further on — a bare keel, then ribs, then stringers,
// then plating — and past the most nearly finished one the line starts again
// at a bare keel. The crane on each slip stands at its work front, the work
// lights still on and the welding under it flickering. When the Foundry
// Mother stops, the line is still: the welding dies and the work lights go
// out down the yard.

import { createSeededRandom } from '../asteroidMesh.js';
import { lightPoint, under } from './pieces.js';

// proposta 12/11: the chassis (length, beam), its frames, and the slips'
// progress, nearest first: how far along the length (from the stern) the
// ribs, the stringers and the plating have got.
const LENGTH = 540;
const BEAM = 125;
const FRAMES = 16;
const HOOP = 6;
const SLIPS = [
  { ribs: 0.14, stringers: 0, plating: 0 },
  { ribs: 0.62, stringers: 0, plating: 0 },
  { ribs: 1, stringers: 0.55, plating: 0 },
  { ribs: 1, stringers: 1, plating: 0.45 },
  { ribs: 1, stringers: 1, plating: 0.86 },
  { ribs: 0.14, stringers: 0, plating: 0 },
];
// proposta 12/11: one slip to the next, in a chassis' own frame (x toward
// the bow, y up, z across to its right): side by side, each a step deeper.
const STEP = [80, -230, 330];
const MID = (SLIPS.length - 1) / 2;
// proposta 12/11: the welding's flicker (two rates per second, its `low`
// share), gone by `weldOut` of the wake; the work lights left at `dead`
// once out, going out from `workFrom` to `workOut` of the wake.
const STILL = {
  rates: [17, 6.3],
  low: 0.35,
  weldOut: 0.3,
  dead: 0.06,
  workFrom: 0.15,
  workOut: 0.75,
};
// The tower lamps' places along each slip, as a share of its length.
const TOWERS = [-0.52, 0, 0.52];
// How the yard takes its lamps' light (kit.js header, the recipe), world
// units. Each slip is lit at its work front and dark between: the star comes
// from the upper left, so there the right-hand tower lamp (`across`) is a spot
// leaning in over the hull, its reach past the keel so the pool holds across
// keel and ribs and its cone gives it an edge; the left-hand one (`beside`)
// lays a pool on its own rail; the crane's shines from high over its beam (a
// spot on the keel, the beam's shadow across it); a weld (no fixture) has a
// short reach of its own. Every other tower lamp (`rail`) and the transfer
// rail's lamps keep a small pool on their rail. Each `strength` sets its pool's
// brightest just at the lamps' cap (lighting.js LAMP.peak) on the cradle's
// dark steel, so the pools go out with the work lights (STILL) instead of
// staying lit under dead lamps.
const LIT = {
  across: {
    reach: 300,
    lift: 4,
    aim: [0, -0.9, -1],
    cone: 0.75,
    strength: 0.11,
  },
  beside: { reach: 140, lift: 10, strength: 0.11 },
  rail: { reach: 120, lift: 10, strength: 0.11 },
  crane: { reach: 360, lift: 30, cone: 0.6, strength: 0.11 },
  weld: { reach: 60, lift: 0, strength: 0.025, housing: [] },
  transfer: { reach: 42, lift: 3, cone: 0, strength: 0.2 },
};
// What the yard is made of (1/12, Salvage Lanes' level): the worn plating
// (surfaces.js) at `tile` of the beam a repeat on its broad parts (plates,
// keel, piles, decks), its thin bars in plain paint. The rails are lattice
// girders: an outer chord `span` of the beam outboard and `drop` below the
// rail, diagonals `bar` thick every `panel` of the rail. The hull
// is hung in primer by runs of bays, the bay at the work front bare steel,
// the one behind it scorched by the welding.
const DRESS = { tile: 0.4, span: 0.1, drop: 0.05, bar: 0.032, panel: 1 / 10 };
// The paint, inside the yard's narrow dark range: faded primer reds (mid,
// worn pale, dark), bare new steel, its older dulled strakes, weld scorch, a dark grating, the
// girders' lattice a shade under the rails, a faded
// hazard ochre on the moving machinery.
const PAINT = {
  primer: ['#5a2e25', '#704033', '#34201b'],
  bare: '#5c5f57',
  rim: '#40433e',
  scorch: '#2b2420',
  grating: '#2c2e2a',
  lattice: '#1f211e',
  hazard: '#5c4226',
  block: '#262724',
};
// Each slip's own dressing, nearest first, so the five seen do not repeat:
// its primer runs bay by bay from the stern (`runs`: indexes into
// PAINT.primer), plates `loose` on the ribs past the plating, the side its
// crane's trolley stands (`trolley`), the sides a plate pile stands at the
// stern (`piles`) and whether a scaffold stage runs beside the work front.
// The most nearly finished hull (the fourth seen) is where the eye rests: it
// carries the most, in the palest primer; the dressing thins away from it.
const SLIP_DRESS = [
  { runs: [], loose: 0, trolley: 1, piles: [], scaffold: false },
  { runs: [], loose: 0, trolley: -1, piles: [], scaffold: false },
  { runs: [], loose: 3, trolley: 1, piles: [-1], scaffold: false },
  {
    runs: [2, 2, 0, 0, 2],
    loose: 4,
    trolley: -1,
    piles: [1],
    scaffold: true,
  },
  {
    runs: [2, 2, 0, 1, 1, 1, 1, 1, 1, 0, 1, 1],
    loose: 3,
    trolley: 1,
    piles: [-1, 1],
    scaffold: true,
  },
  { runs: [], loose: 0, trolley: -1, piles: [], scaffold: false },
];

// A part too small for a shadow edge to show across it: kept whole by the
// bake (pieces.js `fitted`).
function whole(part) {
  part.whole = true;
  return part;
}

// A pile of plates waiting to be hung, on a skid at `at` (slip frame),
// turned `turn` about y: a few plates, each a little smaller, a little
// askew.
function platePile(kit, parts, at, turn, colors, fit) {
  const B = BEAM;
  const own = kit.parts();
  kit.box(own, kit.tone(PAINT.block), [0, 0, 0], [B * 0.4, B * 0.04, B * 0.3]);
  const count = 3 + Math.floor(fit() * 2);
  for (let i = 0; i < count; i += 1) {
    kit.box(
      own,
      colors[Math.floor(fit() * colors.length)],
      [(fit() - 0.5) * B * 0.04, B * (0.035 + i * 0.03), 0],
      [B * (0.36 - i * 0.03), B * 0.025, B * (0.26 - i * 0.02)],
      [0, (fit() - 0.5) * 0.25, 0]
    );
  }
  own.forEach(whole);
  parts.push(...kit.moved(own, at, [0, turn, 0]));
}

// One chassis on its slip, bow at +x, the deck edges at y = 0, built as far
// as `progress` says, in its gantry cradle with the crane at the work front.
function slip(kit, frame, lights, welds, progress, dress, fit) {
  const { ribs, stringers, plating } = progress;
  const { tone } = kit;
  const L = LENGTH;
  const B = BEAM;
  const steel = tone('#62665a');
  const edge = tone('#73776a');
  const keelTone = tone('#4c5048');
  const primer = PAINT.primer.map((c) => tone(c));
  const bare = tone(PAINT.bare);
  const scorch = tone(PAINT.scorch);
  const cradle = tone('#373a35');
  const work = tone('#ff8a3a', 1.3);
  const weld = tone('#ffcf9a', 2);
  // the worn plating on the broad parts, plain paint on the thin bars
  const tiled = (on) =>
    kit.surface('plating', { tile: on ? B * DRESS.tile : 0 });
  tiled(true);
  // The plan: a blunt stern, a full body, a long taper to a pointed bow.
  const half = (s) =>
    (B / 2) * Math.min(1, s < 0.6 ? 0.78 + s * 0.6 : (1 - s) / 0.4) ** 0.8;
  const depth = (s) => B * 0.5 * (0.6 + 0.4 * Math.min(1, (1 - s) * 3));
  const xOf = (s) => (s - 0.5) * L;
  // The keel, end to end, with its stem rising at the bow and the sternpost.
  kit.box(frame, keelTone, [0, -B * 0.5, 0], [L * 0.98, B * 0.1, B * 0.14]);
  kit.box(
    frame,
    keelTone,
    [L * 0.48, -B * 0.25, 0],
    [B * 0.06, B * 0.55, B * 0.06],
    [0, 0, 0.5]
  );
  kit.box(
    frame,
    keelTone,
    [-L * 0.49, -B * 0.27, 0],
    [B * 0.06, B * 0.5, B * 0.08]
  );
  const bay = L / FRAMES;
  // The plating's paint bay by bay: the slip's primer runs between strakes
  // of bare steel along the deck edges (`k` the hoop's first and last), the
  // bay at the work front bare steel, the one behind it scorched.
  const plated = Math.min(FRAMES - 1, Math.ceil(plating * FRAMES - 0.5));
  const rim = tone(PAINT.rim);
  const plateTone = (f, k) => {
    if (f === plated - 1) return bare;
    if (f === plated - 2) return scorch;
    if (k === 0 || k === HOOP - 1) return rim;
    return primer[dress.runs[f] ?? 0];
  };
  // A few plates hung loose on the ribs ahead of the plating, askew.
  const ribbed = Math.ceil(ribs * FRAMES - 0.5);
  for (let i = 0; i < dress.loose && ribbed > plated; i += 1) {
    const f = plated + Math.floor(fit() * Math.min(5, ribbed - plated));
    const k = 1 + Math.floor(fit() * (HOOP - 2));
    const s = (f + 0.5) / FRAMES;
    const p0 = Math.PI * (1 + k / HOOP);
    const p1 = Math.PI * (1 + (k + 1) / HOOP);
    const z0 = Math.cos(p0) * half(s);
    const y0 = Math.sin(p0) * depth(s);
    const z1 = Math.cos(p1) * half(s);
    const y1 = Math.sin(p1) * depth(s);
    kit.box(
      frame,
      fit() < 0.5 ? bare : primer[0],
      [xOf(s) + bay * (fit() - 0.5) * 0.3, (y0 + y1) * 0.53, (z0 + z1) * 0.53],
      [bay * 0.8, B * 0.025, Math.hypot(z1 - z0, y1 - y0) * 0.9],
      [Math.atan2(-(y1 - y0), z1 - z0), (fit() - 0.5) * 0.5, 0]
    );
  }
  tiled(false);
  for (let f = 0; f < FRAMES; f += 1) {
    const s = (f + 0.5) / FRAMES;
    const x = xOf(s);
    const w = half(s);
    const h = depth(s);
    for (let k = 0; k < HOOP; k += 1) {
      const p0 = Math.PI * (1 + k / HOOP);
      const p1 = Math.PI * (1 + (k + 1) / HOOP);
      const z0 = Math.cos(p0) * w;
      const y0 = Math.sin(p0) * h;
      const z1 = Math.cos(p1) * w;
      const y1 = Math.sin(p1) * h;
      const len = Math.hypot(z1 - z0, y1 - y0);
      const tilt = Math.atan2(-(y1 - y0), z1 - z0);
      const mid = [x, (y0 + y1) / 2, (z0 + z1) / 2];
      // A U-frame from one deck edge round under the keel to the other.
      if (s < ribs) {
        kit.box(
          frame,
          steel,
          mid,
          [B * 0.05, B * 0.06, len * 1.05],
          [tilt, 0, 0]
        );
      }
      // The shell plating, laid outside the frames bay by bay from the stern.
      if (s < plating && f < FRAMES - 1) {
        const out = 1.06;
        tiled(true);
        kit.box(
          frame,
          plateTone(f, k),
          [x + bay / 2, mid[1] * out, mid[2] * out],
          [bay * 1.01, B * 0.02, len * 1.02],
          [tilt, 0, 0]
        );
        tiled(false);
      }
    }
  }
  // Stringers along the deck edges and the bilges, frame to frame.
  [
    [1, 0, edge],
    [-1, 0, edge],
    [1, -0.8, steel],
    [-1, -0.8, steel],
  ].forEach(([side, k, color]) => {
    for (let f = 0; f < FRAMES - 1; f += 1) {
      const sa = (f + 0.5) / FRAMES;
      const sb = (f + 1.5) / FRAMES;
      if (sb > stringers + 1e-6) break;
      const za = side * half(sa) * (k ? 0.62 : 1);
      const zb = side * half(sb) * (k ? 0.62 : 1);
      const ya = k * depth(sa);
      const yb = k * depth(sb);
      const dx = xOf(sb) - xOf(sa);
      kit.box(
        frame,
        color,
        [(xOf(sa) + xOf(sb)) / 2, (ya + yb) / 2, (za + zb) / 2],
        [Math.hypot(dx, zb - za), B * 0.045, B * 0.045],
        [0, Math.atan2(-(zb - za), dx), 0]
      );
    }
  });
  // The cradle: a crane rail either side on towers, the same on every slip,
  // a work light on each tower top.
  const reach = B * 0.82;
  const top = B * 0.32;
  const front = plating || stringers || ribs;
  const at = xOf(Math.min(front, 0.97));
  const hero = TOWERS.reduce((a, b) =>
    Math.abs(b * L - at) < Math.abs(a * L - at) ? b : a
  );
  [-1, 1].forEach((side) => {
    kit.box(
      frame,
      cradle,
      [0, top, side * reach],
      [L * 1.12, B * 0.05, B * 0.06]
    );
    [-0.52, 0.52].forEach((t) => {
      kit.box(
        frame,
        cradle,
        [t * L, top - B * 0.4, side * reach],
        [B * 0.08, B * 0.8, B * 0.08]
      );
    });
    // The rail as a lattice girder: an outer chord, diagonals between them
    // and a post at each end, on its outboard side (the lamps lean inboard).
    const out = side * (reach + B * DRESS.span);
    const low = top - B * DRESS.drop;
    const bar = B * DRESS.bar;
    const z = (side * reach + out) / 2;
    const lattice = tone(PAINT.lattice);
    whole(kit.box(frame, lattice, [0, low, out], [L * 1.12, bar, bar]));
    const panels = Math.round(1.12 / DRESS.panel);
    const panel = (L * 1.12) / panels;
    for (let i = 0; i < panels; i += 1) {
      const x = (i / panels - 0.5) * L * 1.12;
      if (i === 0 || i === panels - 1) {
        whole(
          kit.box(
            frame,
            lattice,
            [(i ? 0.5 : -0.5) * L * 1.12, (top + low) / 2, z],
            [bar, bar, B * DRESS.span]
          )
        );
      }
      const flip = i % 2 ? 1 : -1;
      whole(
        kit.box(
          frame,
          lattice,
          [x + panel / 2, (top + low) / 2, z],
          [Math.hypot(panel, B * DRESS.span), bar * 0.9, bar * 0.9],
          [0, flip * Math.atan2(B * DRESS.span, panel), 0]
        )
      );
    }
    // A landing on the stern tower's top, outboard of the girder, a faded
    // hazard trim on its outer edge and a ladder flight down from it (none
    // at the bow: the yard's upper edge stays as it was against the play).
    [-0.52].forEach((t) => {
      const pad = out + side * B * 0.14;
      tiled(true);
      kit.box(
        frame,
        tone(PAINT.grating),
        [t * L, low - B * 0.02, pad],
        [B * 0.3, B * 0.03, B * 0.2]
      );
      tiled(false);
      whole(
        kit.box(
          frame,
          tone(PAINT.hazard),
          [t * L, low - B * 0.005, pad + side * B * 0.09],
          [B * 0.3, B * 0.02, B * 0.03]
        )
      );
      const ladder = t * L - Math.sign(t) * B * 0.3;
      whole(
        kit.box(
          frame,
          cradle,
          [ladder, low - B * 0.12, pad],
          [B * 0.3, B * 0.02, B * 0.08],
          [0, 0, Math.sign(t) * 0.5]
        )
      );
    });
    // The crane's end truck gripping this rail, no higher than its top (the
    // tower lamps' pools lie along it).
    whole(
      kit.box(
        frame,
        cradle,
        [at, top - B * 0.01, side * reach],
        [B * 0.24, B * 0.07, B * 0.15]
      )
    );
    TOWERS.forEach((t) =>
      lightPoint(
        kit,
        lights,
        work,
        [t * L, top + B * 0.06, side * reach],
        6,
        t !== hero ? LIT.rail : side > 0 ? LIT.across : LIT.beside
      )
    );
  });
  // The travelling crane, parked over the work front, its lights on and the
  // welding under it.
  kit.box(
    frame,
    cradle,
    [at, top + B * 0.06, 0],
    [B * 0.12, B * 0.07, reach * 2.1]
  );
  lightPoint(kit, lights, work, [at, top + B * 0.12, 0], 7, LIT.crane);
  // Its trolley, parked off the lamp along the beam, in faded hazard ochre,
  // the hook block hanging under it on its falls.
  const tz = dress.trolley * reach * 0.55;
  whole(
    kit.box(
      frame,
      tone(PAINT.hazard),
      [at, top + B * 0.12, tz],
      [B * 0.2, B * 0.07, B * 0.18]
    )
  );
  whole(
    kit.box(
      frame,
      tone(PAINT.block),
      [at + B * 0.06, top + B * 0.165, tz],
      [B * 0.07, B * 0.03, B * 0.12]
    )
  );
  whole(
    kit.box(
      frame,
      cradle,
      [at - B * 0.13, top - B * 0.12, tz],
      [B * 0.03, B * 0.4, B * 0.03]
    )
  );
  whole(
    kit.box(
      frame,
      tone(PAINT.block),
      [at - B * 0.13, top - B * 0.34, tz],
      [B * 0.1, B * 0.08, B * 0.1]
    )
  );
  // A scaffold stage along the hull's port side at the work front, its
  // ledgers across it each frame.
  if (dress.scaffold) {
    const s = Math.min(front, 0.97);
    const z = -(half(s) + B * 0.14);
    tiled(true);
    kit.box(
      frame,
      tone(PAINT.grating),
      [at - bay, -B * 0.04, z],
      [bay * 3, B * 0.025, B * 0.11]
    );
    tiled(false);
    for (let i = -1; i <= 1; i += 1) {
      whole(
        kit.box(
          frame,
          cradle,
          [at - bay + i * bay, -B * 0.02, z],
          [B * 0.035, B * 0.035, B * 0.18]
        )
      );
    }
  }
  // Plate piles waiting by the stern.
  tiled(true);
  dress.piles.forEach((side) =>
    platePile(
      kit,
      frame,
      [-L * 0.4 - fit() * L * 0.06, -B * 0.32, side * B * 0.62],
      (fit() - 0.5) * 0.4,
      [primer[2], primer[0], rim],
      fit
    )
  );
  tiled(false);
  [-0.6, 0.15, 0.5].forEach((z, i) =>
    lightPoint(
      kit,
      welds,
      weld,
      [at - bay * 0.4, -B * (0.15 + 0.12 * i), z * half(Math.min(front, 0.97))],
      4,
      LIT.weld
    )
  );
}

export function buildAssemblyGraveyard(THREE, kit) {
  const { tone } = kit;
  const frame = kit.parts();
  const lights = kit.parts();
  const welds = kit.parts();
  SLIPS.forEach((progress, i) => {
    const f = kit.parts();
    const l = kit.parts();
    const w = kit.parts();
    slip(kit, f, l, w, progress, SLIP_DRESS[i], createSeededRandom(4100 + i));
    const at = STEP.map((d) => d * (i - MID));
    frame.push(...kit.moved(f, at));
    lights.push(...kit.moved(l, at));
    welds.push(...kit.moved(w, at));
  });
  // The line: one transfer rail under the sterns, slip to slip and on into
  // the haze past the last, a dim light at each slip.
  const [a, b, c] = STEP;
  const run = Math.hypot(a, b, c);
  const n = SLIPS.length + 1.5;
  const stern = [-LENGTH * 0.6, -BEAM * 0.55, 0];
  kit.box(
    frame,
    tone('#30332f'),
    stern.map((v, k) => v + STEP[k] * ((n - 1.5) / 2 - MID)),
    [run * n, BEAM * 0.06, BEAM * 0.12],
    [0, Math.atan2(-c, a), Math.atan2(b, Math.hypot(a, c))]
  );
  for (let i = 0; i <= SLIPS.length; i += 1) {
    lightPoint(
      kit,
      lights,
      tone('#ff8a3a', 0.9),
      stern.map(
        (v, k) => v + STEP[k] * (i - MID) + (k === 1 ? BEAM * 0.06 : 0)
      ),
      5,
      LIT.transfer
    );
  }
  const yard = [frame, lights, welds].map((parts) =>
    kit.moved(parts, [0, 0, 260], [0.05, Math.PI / 2 + 0.12, 0])
  );
  const object = new THREE.Group();
  object.add(
    kit.mesh(yard[0]),
    kit.mesh(yard[1], 'glow', 'yard-work'),
    kit.mesh(yard[2], 'glow', 'yard-weld')
  );
  const work = kit.materials.get('yard-work');
  const weld = kit.materials.get('yard-weld');
  const [fast, slow] = STILL.rates;
  return {
    layers: [{ object, anchor: under(1500), follow: 0.45 }],
    update(time, wake) {
      const k = Math.min(1, wake);
      const flicker =
        STILL.low +
        (1 - STILL.low) *
          Math.abs(Math.sin(time * fast) * Math.sin(time * slow + 1.3));
      weld.color.setScalar(flicker * Math.max(0, 1 - k / STILL.weldOut));
      const out = Math.min(
        1,
        Math.max(0, (k - STILL.workFrom) / (STILL.workOut - STILL.workFrom))
      );
      work.color.setScalar(1 - (1 - STILL.dead) * out);
    },
  };
}
