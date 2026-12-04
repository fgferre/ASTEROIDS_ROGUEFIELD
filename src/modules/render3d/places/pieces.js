// Pieces more than one place's set is built from (places/kit.js parts).
// A lamp is lightPoint: a fixture (kit.js header, "how a set takes light").

import { createAsteroidGeometry } from '../asteroidMesh.js';
import { gradientDisc } from './kit.js';
import { LAMP } from './lighting.js';

// The cold light in the second chapter's cracks (its three places share it).
export const SEAM_LIGHT = '#bfeeff';
// proposta 12/11: a star's disc as a share of its corona's radius.
const STAR_DISC = 0.4;

// The gameplay camera leans this much (cameraRig.js TILT): what sits
// `depth` under the point it aims at shows at the middle of the screen
// this much further up the field.
const LEAN = Math.tan((18 * Math.PI) / 180);

/** A layer's anchor `depth` under the view's middle, moved by (dx, dz). */
export function under(depth, dx = 0, dz = 0) {
  return [dx, -depth, dz - depth * LEAN];
}

/**
 * The Ring seen whole from far off: modules round a circle of `radius` in
 * the x-z plane over the angles [from, to] (radians, +x toward +z), `count`
 * slots over the full turn, each a deck `width` across and `thick` deep with
 * a keel under it; slots inside `gap` ([from, to]) are missing and the ones
 * at its edges hang loose. Every `lightEvery`th slot carries a dead running
 * light (dim) onto `lights`; `lamp` places it: { side (off the deck's
 * middle, of `width`), size (of `thick`), and kit.light's options }.
 * `dress(own, size, lit)`, if given, fits each module out (the fittings
 * below): parts put on `own` in the module's frame (x along the Ring, z
 * across it, its deck's top at y = thick / 2; `size` its [along, thick,
 * across]; `lit` whether its lamp stands on it), moved with it.
 */
export function ringBand(kit, parts, lights, options) {
  const {
    radius,
    count,
    width,
    thick,
    from = 0,
    to = Math.PI * 2,
    gap = null,
    tones,
    light,
    lightEvery = 7,
    lamp: { side: lampSide = 0.45, size: lampSize = 0.8, ...lamp } = {},
    dress = null,
  } = options;
  const { random } = kit;
  const step = (Math.PI * 2) / count;
  const along = radius * step;
  for (let a = from; a < to - step * 0.5; a += step) {
    const mid = a + step / 2;
    const inGap = gap && mid > gap[0] && mid < gap[1];
    if (inGap) continue;
    const edge = gap
      ? Math.min(Math.abs(mid - gap[0]), Math.abs(mid - gap[1])) / step
      : 99;
    const loose = edge < 2.5 ? (2.5 - edge) / 2.5 : 0;
    const r = radius + loose * (random() - 0.3) * width * 1.5;
    const y = loose * (random() - 0.5) * width;
    const turn = [
      loose * (random() - 0.5) * 0.9,
      -(mid + Math.PI / 2) + loose * (random() - 0.5) * 0.6,
      loose * (random() - 0.5) * 0.9,
    ];
    const at = [Math.cos(mid) * r, y, Math.sin(mid) * r];
    const tone = tones[Math.floor(random() * tones.length)];
    kit.box(parts, tone, at, [along * 0.94, thick, width], turn);
    const keel = [Math.cos(mid) * r, y - thick * 0.9, Math.sin(mid) * r];
    kit.box(parts, tones[0], keel, [along * 0.7, thick, width * 0.45], turn);
    const lit = Boolean(
      lights && light && Math.floor(mid / step) % lightEvery === 0
    );
    if (dress) {
      const own = kit.parts();
      dress(own, [along * 0.94, thick, width], lit);
      parts.push(...kit.moved(own, at, turn));
    }
    if (lit) {
      const side = width * lampSide * (random() < 0.5 ? -1 : 1);
      lightPoint(
        kit,
        lights,
        light,
        [
          Math.cos(mid) * (r + side),
          y + thick * 0.55,
          Math.sin(mid) * (r + side),
        ],
        thick * lampSize,
        { reach: width * 1.4, strength: 1.5, ...lamp }
      );
    }
  }
}

/**
 * A crack of light lying in the x-z plane: a jagged chain of thin strips
 * from x = -`length` / 2 to +`length` / 2 at `at`, each `width` across and
 * up to `jag` off the line, thinning to its ends, with `branches` short
 * ones leaving it. `parts` takes the crack as it rests, `gape` the same
 * line `GAPE` times as wide: what shows once it has opened (seams()).
 */
const GAPE = 5; // proposta 12/11
export function crack(kit, parts, gape, color, at, options) {
  const { length, width, jag, steps = 10, branches = 2 } = options;
  const { random } = kit;
  const strip = (x0, z0, x1, z1, w) => {
    const dx = x1 - x0;
    const dz = z1 - z0;
    const middle = [at[0] + (x0 + x1) / 2, at[1], at[2] + (z0 + z1) / 2];
    const turn = [0, -Math.atan2(dz, dx), 0];
    const run = Math.hypot(dx, dz) * 1.04;
    kit.box(parts, color, middle, [run, 1, w], turn);
    kit.box(gape, color, middle, [run, 1, w * GAPE], turn);
  };
  let x = -length / 2;
  let z = 0;
  for (let i = 0; i < steps; i += 1) {
    const nx = x + length / steps;
    const nz = i === steps - 1 ? 0 : (random() - 0.5) * 2 * jag;
    const k = Math.sin(((i + 0.5) / steps) * Math.PI);
    strip(x, z, nx, nz, width * (0.35 + 0.65 * k));
    if (i > 0 && i < steps - 1 && random() < branches / steps) {
      const side = random() < 0.5 ? -1 : 1;
      const reach = (length / steps) * (0.6 + random() * 0.6);
      strip(x, z, x + reach * 0.6, z + side * reach, width * 0.4);
    }
    x = nx;
    z = nz;
  }
}

/**
 * A place's cracks (crack()'s `parts` and `gape`) as lights of their own,
 * `name`d: `rest` their brightness while the place holds, `open` once it
 * has given way (the victory shot's wake, 0..1), when the wide line shows
 * too. Returns { object, give(time, wake) }.
 */
export function seams(kit, parts, gape, name, { rest, open }) {
  const object = new kit.THREE.Group();
  object.add(
    kit.mesh(parts, 'glow', name),
    kit.mesh(gape, 'glow', `${name}-open`)
  );
  const line = kit.materials.get(name);
  const wide = kit.materials.get(`${name}-open`);
  return {
    object,
    give(time, wake) {
      const breath = 0.88 + 0.12 * Math.sin(time * 0.9);
      line.color.setScalar((rest + (open - rest) * wake) * breath);
      wide.color.setScalar(open * 0.55 * wake);
    },
  };
}

/**
 * A star (gradientDisc): its disc darkened `limb` toward its edge, its
 * corona falling off `falloff` fast over a faint `tail`.
 */
export function starGlow(THREE, { limb, falloff, tail, rings, sides }) {
  return gradientDisc(
    THREE,
    (r) =>
      r < STAR_DISC
        ? 1 - limb * (r / STAR_DISC) ** 3
        : 0.3 * Math.exp(-(r - STAR_DISC) * falloff) + tail * (1 - r),
    { rings, sides }
  );
}

// A lamp fixture's shapes, in units of its size, made once per kit: the
// lens (the glowing part, on `parts`) and its housing (a dark squat drum
// under it and a cross of guard bars over it, on its layer's matte). From
// straight above it reads as a bright round lens quartered by the guard in a
// dark ring, never as a bare square.
const FIXTURES = new WeakMap();
function fixture(kit) {
  if (!FIXTURES.has(kit)) {
    const { THREE, tone } = kit;
    const lens = new THREE.CylinderGeometry(0.62, 0.62, 0.4, 10);
    lens.translate(0, 0.15, 0);
    const base = new THREE.CylinderGeometry(1, 1.15, 0.5, 10);
    const steel = tone('#1c1f23');
    FIXTURES.set(kit, {
      lens,
      housing: [
        { geometry: base, color: steel, position: [0, -0.15, 0] },
        {
          geometry: kit.unit.box,
          color: steel,
          position: [0, 0.42, 0],
          scale: [2.1, 0.14, 0.16],
        },
        {
          geometry: kit.unit.box,
          color: steel,
          position: [0, 0.42, 0],
          scale: [0.16, 0.14, 2.1],
        },
      ],
    });
  }
  return FIXTURES.get(kit);
}

/**
 * A lamp (a running light, a work light, a beacon) of `size` at `at`: its
 * lens on `parts` in `color`, its housing on its layer's matte, and its light
 * on the metal around it (kit.light; `light` overrides reach — default
 * LAMP.reach sizes —, aim, cone, lift, strength, blocks). Returns the lens.
 */
export function lightPoint(kit, parts, color, at, size, light = {}) {
  const { lens, housing } = fixture(kit);
  const part = kit.put(parts, lens, color, at, size);
  return kit.light(part, { reach: size * LAMP.reach, housing, ...light });
}

/**
 * A crystal: a `sides`-sided prism `length` long and `radius` thick,
 * pointed at its tip, standing along +y from its foot at the origin; its
 * vertex colour runs from `foot` (k) to 1 at the tip, so it reads as lit
 * from inside toward its point.
 */
export function crystal(THREE, length, radius, sides = 6, foot = 0.25) {
  // Written out triangle by triangle (an open cylinder for the body, an open
  // cone for the point, as three lays them, less the cone's empty
  // triangles): the Crystal Choir makes hundreds of these as the game loads.
  const tip = Math.min(length * 0.3, radius * 2.2);
  const top = length - tip;
  const count = sides * 9;
  const positions = new Float32Array(count * 3);
  const normals = new Float32Array(count * 3);
  const colors = new Float32Array(count * 3);
  let o = 0;
  const vertex = (x, y, z) => {
    positions[o] = x;
    positions[o + 1] = y;
    positions[o + 2] = z;
    o += 3;
  };
  for (let j = 0; j < sides; j += 1) {
    const a0 = (j / sides) * Math.PI * 2;
    const a1 = ((j + 1) / sides) * Math.PI * 2;
    const [s0, c0, s1, c1] = [
      Math.sin(a0),
      Math.cos(a0),
      Math.sin(a1),
      Math.cos(a1),
    ];
    const [upper, lower] = [radius * 0.9, radius];
    vertex(upper * s0, top, upper * c0);
    vertex(lower * s0, 0, lower * c0);
    vertex(upper * s1, top, upper * c1);
    vertex(lower * s0, 0, lower * c0);
    vertex(lower * s1, 0, lower * c1);
    vertex(upper * s1, top, upper * c1);
  }
  for (let j = 0; j < sides; j += 1) {
    const a0 = (j / sides) * Math.PI * 2;
    const a1 = ((j + 1) / sides) * Math.PI * 2;
    const upper = radius * 0.9;
    vertex(upper * Math.sin(a0), top, upper * Math.cos(a0));
    vertex(upper * Math.sin(a1), top, upper * Math.cos(a1));
    vertex(0, length, 0);
  }
  // Each facet a shade of its own, so the faces read; the colour runs up
  // from `foot` toward the point.
  const p = positions;
  for (let i = 0; i < count * 3; i += 9) {
    const [bx, by, bz] = [p[i + 3], p[i + 4], p[i + 5]];
    const [cbx, cby, cbz] = [p[i + 6] - bx, p[i + 7] - by, p[i + 8] - bz];
    const [abx, aby, abz] = [p[i] - bx, p[i + 1] - by, p[i + 2] - bz];
    let nx = cby * abz - cbz * aby;
    let ny = cbz * abx - cbx * abz;
    let nz = cbx * aby - cby * abx;
    const size = Math.hypot(nx, ny, nz) || 1;
    [nx, ny, nz] = [nx / size, ny / size, nz / size];
    const facet = 0.35 + 0.65 * Math.abs(nx * 0.8 + nz * 0.6);
    for (let v = 0; v < 9; v += 3) {
      normals[i + v] = nx;
      normals[i + v + 1] = ny;
      normals[i + v + 2] = nz;
      const k = (foot + (1 - foot) * (p[i + v + 1] / length) ** 1.5) * facet;
      colors.fill(k, i + v, i + v + 3);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  return geometry;
}

// The fittings (30/11, "texturas, materiais, detalhes"): the small things a
// derelict's decks are dressed with, merged into its layer's matte like any
// part, so the bake gives each its contact shade, its lit edge and, where it
// is wide enough, its shadow; worn by the set's surface (kit.surface). Each
// stands in the caller's frame: `at` the middle of its foot on the surface
// it stands on (y up), `turn` radians about y, sizes in the caller's units,
// its paint a colour (a part's vertex colour). The ones that scatter draw
// from `random`: pass a dressing stream of the set's own, so adding them
// leaves the order of the set's main stream (kit.random) as it was.

// Parts made in a fitting's own frame, then moved to `at`, turned `turn`,
// kept whole by the bake (lighting.js sculpt `whole`: a fitting is too small
// for a shadow edge across it to show; cutting it only costs corners).
function fitted(kit, parts, at, turn, make) {
  const own = kit.parts();
  make(own);
  own.forEach((part) => (part.whole = true));
  parts.push(...kit.moved(own, at, [0, turn, 0]));
  return parts;
}

/**
 * A `w` × `d` stretch of deck broken into panels of mixed sizes (along x,
 * across z): most raised a little (`lift` of their shorter side, unevenly),
 * a share `bays` sunk dark, a few left flush. `colors`: { plate: [...],
 * bay }.
 */
export function panels(kit, parts, at, [w, d], options) {
  const {
    colors,
    lift = 0.05,
    bays = 0.15,
    smallest = 0.22,
    turn = 0,
    random = kit.random,
  } = options;
  const least = Math.max(w, d) * smallest;
  return fitted(kit, parts, at, turn, (own) => {
    const panel = (x0, z0, x1, z1, depth) => {
      const sw = x1 - x0;
      const sd = z1 - z0;
      if (
        depth < 4 &&
        Math.max(sw, sd) > least * 2 &&
        !(depth > 1 && random() < 0.25)
      ) {
        const t = 0.32 + random() * 0.36;
        if (sw > sd) {
          panel(x0, z0, x0 + sw * t, z1, depth + 1);
          panel(x0 + sw * t, z0, x1, z1, depth + 1);
        } else {
          panel(x0, z0, x1, z0 + sd * t, depth + 1);
          panel(x0, z0 + sd * t, x1, z1, depth + 1);
        }
        return;
      }
      const short = Math.min(sw, sd);
      const gap = short * 0.08;
      const middle = [(x0 + x1) / 2, 0, (z0 + z1) / 2];
      const roll = random();
      if (roll < bays) {
        middle[1] = short * 0.005;
        kit.box(own, colors.bay, middle, [sw - gap, short * 0.01, sd - gap]);
        return;
      }
      if (roll < bays + 0.12) return;
      const h = short * lift * (0.5 + random());
      middle[1] = h / 2;
      const plate = colors.plate[Math.floor(random() * colors.plate.length)];
      kit.box(own, plate, middle, [sw - gap, h, sd - gap]);
    };
    panel(-w / 2, -d / 2, w / 2, d / 2, 0);
  });
}

/**
 * An access hatch `w` × `d`: a raised frame, its lid a step proud of it in
 * `lid` (lighter: it catches the light), a hinge bar along one side.
 */
export function hatch(kit, parts, at, [w, d], { color, lid, turn = 0 }) {
  const h = Math.min(w, d) * 0.1;
  return fitted(kit, parts, at, turn, (own) => {
    kit.box(own, color, [0, h / 2, 0], [w, h, d]);
    kit.box(own, lid, [0, h * 1.2, 0], [w * 0.74, h * 0.6, d * 0.74]);
    kit.box(own, color, [0, h * 1.3, -d * 0.42], [w * 0.5, h * 0.8, d * 0.1]);
  });
}

/**
 * A vent grille `w` × `d`: a dark well in a low frame, `slats` bars across
 * it (along x).
 */
export function vent(kit, parts, at, [w, d], options) {
  const { color, dark, turn = 0 } = options;
  const slats = options.slats ?? Math.max(3, Math.round(d / (w * 0.2)));
  const h = Math.min(w, d) * 0.08;
  return fitted(kit, parts, at, turn, (own) => {
    kit.box(own, dark, [0, h / 2, 0], [w, h, d]);
    const pitch = (d * 0.84) / slats;
    for (let i = 0; i < slats; i += 1) {
      const z = -d * 0.42 + pitch * (i + 0.5);
      kit.box(own, color, [0, h * 1.1, z], [w * 0.86, h * 0.5, pitch * 0.42]);
    }
  });
}

/**
 * A pipe run through `points` ([x, y, z] in the caller's frame), square in
 * section (from above a pipe is a line and its shade), `radius` thick, a
 * collar at each bend and a flange every `flange` of its length (none: 0).
 */
export function pipeRun(kit, parts, points, radius, options) {
  const { color, collar = color, flange = 0 } = options;
  const own = kit.parts();
  for (let i = 0; i + 1 < points.length; i += 1) {
    const [a, b] = [points[i], points[i + 1]];
    const dx = b[0] - a[0];
    const dy = b[1] - a[1];
    const dz = b[2] - a[2];
    const flat = Math.hypot(dx, dz);
    const length = Math.hypot(flat, dy);
    const turn = [0, -Math.atan2(dz, dx), Math.atan2(dy, flat)];
    const middle = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2];
    kit.box(own, color, middle, [length, radius * 2, radius * 2], turn);
    if (flange > 0) {
      const count = Math.floor(length / flange);
      for (let k = 1; k <= count; k += 1) {
        const s = k / (count + 1);
        kit.box(
          own,
          collar,
          [a[0] + dx * s, a[1] + dy * s, a[2] + dz * s],
          [radius * 0.9, radius * 2.7, radius * 2.7],
          turn
        );
      }
    }
    if (i > 0) kit.box(own, collar, a, radius * 3.2, turn);
  }
  own.forEach((part) => (part.whole = true));
  parts.push(...own);
  return parts;
}

/**
 * A deck box (a locker, a winch housing, a junction box) `w` × `h` × `d`:
 * its body, a lid inset on it, a smaller box at one end.
 */
export function deckBox(kit, parts, at, [w, h, d], { color, lid, turn = 0 }) {
  return fitted(kit, parts, at, turn, (own) => {
    kit.box(own, color, [0, h / 2, 0], [w, h, d]);
    kit.box(own, lid, [0, h * 1.04, 0], [w * 0.8, h * 0.08, d * 0.76]);
    kit.box(own, color, [w * 0.56, h * 0.3, 0], [w * 0.14, h * 0.6, d * 0.5]);
  });
}

/**
 * A cargo frame on a deck: `cols` × `rows` cells of `cell` ([along x, high,
 * across z]), a dark floor, posts at the corners and rails along the rows,
 * a container in a cell where `random` passes `fill`, in one of `colors`
 * (a few crooked, as left).
 */
export function cargoFrame(kit, parts, at, options) {
  const {
    cols,
    rows,
    cell: [cw, ch, cd],
    frame,
    floor,
    colors,
    fill = 0.6,
    turn = 0,
    random = kit.random,
  } = options;
  const w = cols * cw;
  const d = rows * cd;
  const post = Math.min(cw, cd) * 0.08;
  return fitted(kit, parts, at, turn, (own) => {
    kit.box(own, floor, [0, ch * 0.03, 0], [w, ch * 0.06, d]);
    for (let j = 0; j <= rows; j += 1) {
      const z = -d / 2 + j * cd;
      kit.box(own, frame, [0, ch * 1.02, z], [w, post, post]);
      for (let i = 0; i <= cols; i += 1) {
        kit.box(own, frame, [-w / 2 + i * cw, ch * 0.52, z], [post, ch, post]);
      }
    }
    for (let j = 0; j < rows; j += 1) {
      for (let i = 0; i < cols; i += 1) {
        if (random() > fill) continue;
        const color = colors[Math.floor(random() * colors.length)];
        const skew = random() < 0.2 ? (random() - 0.5) * 0.3 : 0;
        kit.box(
          own,
          color,
          [-w / 2 + (i + 0.5) * cw, ch * 0.46, -d / 2 + (j + 0.5) * cd],
          [cw * 0.9, ch * 0.8, cd * 0.82],
          [0, skew, 0]
        );
      }
    }
  });
}

/**
 * A torn-open stretch `length` (along x) × `width` (across z), `depth`
 * deep: the hull's ribs every `step` across it, standing from its floor to
 * its deck, some snapped short on one side; stringers along it, broken off;
 * the plating's torn edges at either end, bent in. `bar` the ribs' width,
 * a share of `step`.
 */
export function ribCage(kit, parts, at, [length, width, depth], options) {
  const {
    color,
    floor,
    edge = color,
    step,
    bar: share = 0.18,
    turn = 0,
    random = kit.random,
  } = options;
  const bar = step * share;
  return fitted(kit, parts, at, turn, (own) => {
    kit.box(own, floor, [0, -depth, 0], [length, bar * 0.6, width * 0.9]);
    const count = Math.max(2, Math.round(length / step));
    for (let i = 0; i <= count; i += 1) {
      const x = -length / 2 + (i / count) * length;
      const snapped = random() < 0.35 ? (random() < 0.5 ? -1 : 1) : 0;
      const reach = snapped ? 0.3 + random() * 0.4 : 1;
      // the deck beam across, short where it snapped
      const span = width * reach;
      const from = snapped ? snapped * (width / 2 - span / 2) : 0;
      kit.box(own, color, [x, -bar / 2, from], [bar, bar, span]);
      // the frames down each side to the floor
      [-1, 1].forEach((side) =>
        kit.box(
          own,
          color,
          [x, -depth / 2, (side * width) / 2],
          [bar, depth, bar]
        )
      );
      if (snapped) {
        kit.box(
          own,
          color,
          [x, -bar - random() * depth * 0.3, from + snapped * -span * 0.5],
          [bar, bar, width * 0.12],
          [random() - 0.5, 0, 0]
        );
      }
    }
    [-0.25, 0.25].forEach((z) => {
      const gone = 0.25 + random() * 0.5;
      const end = random() < 0.5 ? -1 : 1;
      const run = length * (1 - gone);
      kit.box(
        own,
        color,
        [(end * (length - run)) / 2, -depth * 0.45, z * width],
        [run, bar * 0.8, bar * 0.8]
      );
    });
    // torn plating at both ends, bent down into the gap
    [-1, 1].forEach((end) => {
      for (let z = -width / 2; z < width / 2; ) {
        const piece = width * (0.1 + random() * 0.16);
        const reach = step * (0.3 + random() * 0.9);
        kit.box(
          own,
          edge,
          [end * (length / 2 - reach / 2), -reach * 0.15, z + piece / 2],
          [reach, bar * 0.5, piece * 0.94],
          [0, 0, end * (0.15 + random() * 0.35)]
        );
        z += piece;
      }
    });
  });
}

/**
 * An antenna stub `height` tall: a mast and a crossbar; `broken` snaps it
 * part way, the top hanging off at an angle.
 */
export function antenna(kit, parts, at, height, options) {
  const { color, broken = false, turn = 0, random = kit.random } = options;
  const t = height * 0.05;
  return fitted(kit, parts, at, turn, (own) => {
    kit.box(own, color, [0, t, 0], [t * 6, t * 2, t * 6]);
    const stand = broken ? height * (0.35 + random() * 0.3) : height;
    kit.box(own, color, [0, stand / 2, 0], [t, stand, t]);
    if (!broken) {
      kit.box(
        own,
        color,
        [0, height * 0.8, 0],
        [height * 0.4, t * 0.8, t * 0.8]
      );
      return;
    }
    const rest = height - stand;
    const lean = 0.6 + random() * 0.8;
    kit.box(
      own,
      color,
      [Math.sin(lean) * rest * 0.5, stand + Math.cos(lean) * rest * 0.5, 0],
      [t * 0.9, rest, t * 0.9],
      [0, 0, -lean]
    );
  });
}

/**
 * A hazard band `w` × `d` painted on a surface (a hair proud of it): a
 * band of `color` crossed by `stripes` slanted dark bars inside it.
 */
export function hazardBand(kit, parts, at, [w, d], options) {
  const {
    color,
    dark,
    stripes = Math.max(2, Math.round(w / d)),
    turn = 0,
  } = options;
  const h = d * 0.04;
  return fitted(kit, parts, at, turn, (own) => {
    kit.box(own, color, [0, h / 2, 0], [w, h, d]);
    const span = w - d;
    for (let i = 0; i < stripes; i += 1) {
      const x = stripes > 1 ? -span / 2 + (i / (stripes - 1)) * span : 0;
      kit.box(
        own,
        dark,
        [x, h * 1.1, 0],
        [d * 0.28, h * 0.4, d * 1.1],
        [0, Math.PI / 4, 0]
      );
    }
  });
}

// A scenery rock's shapes (1/12): the game's own rock (asteroidMesh.js)
// from these seeds, picked by eye for a clear lump with no deep pit, at
// `detail` 1 (80 triangles: a few big facets) or 0 (20: a chip too small
// to show its form), recentred and sized to the unit ball the icosahedron
// it replaces filled. Made once per seed and detail, shared by every set.
const ROCK_SEEDS = [1, 7, 13, 16];
const rockShapes = new Map();
function rockShape(THREE, shape, detail) {
  const seed = ROCK_SEEDS[shape % ROCK_SEEDS.length];
  const key = `${seed}:${detail}`;
  if (!rockShapes.has(key)) {
    const geometry = createAsteroidGeometry(THREE, seed, { detail });
    geometry.computeBoundingBox();
    const middle = geometry.boundingBox.getCenter(new THREE.Vector3());
    geometry.translate(-middle.x, -middle.y, -middle.z);
    geometry.computeBoundingSphere();
    const k = 1 / geometry.boundingSphere.radius;
    geometry.scale(k, k, k);
    geometry.computeBoundingSphere();
    rockShapes.set(key, geometry);
  }
  return rockShapes.get(key);
}

/**
 * A loose rock, an irregular lump in the game's own rock shape: `shape`
 * (any whole number) picks one of a few (ROCK_SEEDS), `detail` 1 or 0;
 * `color`, `at`, `scale` and `turn` as kit.put takes them. A matte part
 * like any other: it wears the set's surface. Returns the part.
 */
export function rock(kit, parts, color, at, scale, turn, options = {}) {
  const { shape = 0, detail = 1 } = options;
  const geometry = rockShape(kit.THREE, shape, detail);
  return kit.put(parts, geometry, color, at, scale, turn);
}
