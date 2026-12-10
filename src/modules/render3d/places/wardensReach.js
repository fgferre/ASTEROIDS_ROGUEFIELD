// Null Boundary (wardens-reach; docs/ROTEIRO.md "Os lugares" 9): the break
// itself. The broken Ring's torn end stays where the field always shows it
// (this set keeps it); across the gap its other end faces it, and between
// them a disc of ground-up matter turns slowly in the Ring's plane. In the
// victory's wake (FieldBackdrop.setWake) the far end lights as the Ring
// does and the disc brightens and turns faster, pulled back toward it.

import { createSeededRandom } from '../asteroidMesh.js';
import { mergeStatic } from '../mergeStatic.js';
import { ringMaterial } from '../ring/ringMaterial.js';
import { ringParts } from '../ring/ringParts.js';
import { RING } from '../ring/ringShape.js';
import { gradientDisc } from './kit.js';
import { rock } from './pieces.js';

// proposta 12/11: the gap between the two ends (Ring units of arc), the
// modules of the far end shown, and the disc (radius, turn per second).
const GAP = 240;
const FAR_END_MODULES = 18;
const DISC = { radius: 750, spin: 0.02, rocks: 360 };
// proposta 12/11: at full wake the disc turns `spin` times faster and its
// dust glows `gain` times brighter, toward `color`.
const DISC_WAKE = { spin: 6, gain: 2.2, color: '#d8d0ff' };
// What the disc's rock is (1/12, "texturas, materiais, detalhes"): the
// 'stone' family, a rock's tile about one and a half times its width so it
// shows one to three strata (`tiles`: [size up to, tile]); three kinds in
// broad bands that wind across the disc (`band` set units a turn, `edge`
// of the band's swing to the darker basalt or the paler dust), each kind a
// pair of tones, all darker and duller than the play's rocks. From a draw of
// its own (`seed`), so no rock that stood before moves. Each rock is the
// game's own rock shape (pieces.js rock): its few big facets from `facets`
// across, the cheapest under it. Every rock at least `host` across is a
// boulder, one or two more `lumps` (share of its size) grown into it, sunk
// to `grown` of its size off its middle so the whole reads as one broken
// mass, and `gather` chips (octahedra `chip` across) lie round it, thickest
// near it, out to `reach` of its size.
const ROCK = {
  seed: 1931,
  tiles: [
    [8, 24],
    [13, 40],
    [19, 64],
    [Infinity, 100],
  ],
  band: 170,
  edge: 0.35,
  kinds: [
    ['#141317', '#18171c'],
    ['#302b2f', '#2d292b'],
    ['#5e5559', '#5a5252'],
  ],
  facets: 12,
  host: 24,
  lumps: [0.5, 0.75],
  grown: [0.3, 0.5],
  gather: 5,
  chip: [1.5, 5],
  reach: [1.4, 3.6],
};
// The seven boxes are wreckage torn from the Ring: a hull plate bent up
// along a tear, on its ribs, plain dark paint (no stone), within the old
// box's 64 by 40.
const WRECK = { hull: '#37353a', frame: '#242328' };

// The far end: the torn end's first modules mirrored across the middle of
// the gap (faces turned back the right way round).
function farEnd(THREE, mirror) {
  const geometry = mergeStatic(
    THREE,
    ringParts(THREE, { lod: 0, from: 0, to: FAR_END_MODULES })
  );
  const c = Math.cos(2 * mirror);
  const s = Math.sin(2 * mirror);
  ['position', 'normal'].forEach((name) => {
    const attribute = geometry.getAttribute(name);
    for (let i = 0; i < attribute.count; i += 1) {
      const x = attribute.getX(i);
      const z = attribute.getZ(i);
      attribute.setX(i, c * x + s * z);
      attribute.setZ(i, s * x - c * z);
    }
  });
  const attributes = Object.values(geometry.attributes);
  for (let i = 0; i < geometry.getAttribute('position').count; i += 3) {
    attributes.forEach((attribute) => {
      for (let k = 0; k < attribute.itemSize; k += 1) {
        const a = attribute.array[(i + 1) * attribute.itemSize + k];
        attribute.array[(i + 1) * attribute.itemSize + k] =
          attribute.array[(i + 2) * attribute.itemSize + k];
        attribute.array[(i + 2) * attribute.itemSize + k] = a;
      }
    });
  }
  geometry.computeBoundingSphere();
  return geometry;
}

// The disc's rock: which kind stands where, its tones and tiles, and the
// boulders and chips its big rocks gather (ROCK).
function rockKinds(kit) {
  const draw = createSeededRandom(ROCK.seed);
  const kinds = ROCK.kinds.map((pair) => pair.map((css) => kit.tone(css)));
  let tile = null;
  const tileFor = (size) => {
    const next = ROCK.tiles.find(([most]) => size < most)[1];
    if (next !== tile) kit.surface('stone', { tile: next });
    tile = next;
  };
  const tone = (kind) => kinds[kind][draw() < 0.5 ? 0 : 1];
  const kindAt = ([x, , z]) => {
    const f = Math.sin(Math.hypot(x, z) / ROCK.band + Math.atan2(z, x));
    if (f > ROCK.edge) return 0;
    return f < -ROCK.edge ? 2 : 1;
  };
  const near = ({ at, size }, from, to, lift) => {
    const angle = draw() * Math.PI * 2;
    const d = size * (from + draw() ** 1.5 * (to - from));
    return [
      at[0] + Math.cos(angle) * d,
      at[1] + (draw() - 0.5) * size * lift,
      at[2] + Math.sin(angle) * d,
    ];
  };
  const turn = () => [draw() * 6, draw() * 6, draw() * 6];
  let shape = 0;
  const boulder = (parts, host) => {
    const lumps = draw() < 0.5 ? 1 : 2;
    for (let i = 0; i < lumps; i += 1) {
      const s =
        host.size * (ROCK.lumps[0] + draw() * (ROCK.lumps[1] - ROCK.lumps[0]));
      tileFor(s);
      rock(
        kit,
        parts,
        tone(host.kind),
        near(host, ...ROCK.grown, 0.3),
        [s, s * (0.6 + draw() * 0.4), s * (0.7 + draw() * 0.5)],
        turn(),
        { shape: (shape += 1) }
      );
    }
    tileFor(ROCK.chip[1]);
    for (let i = 0; i < ROCK.gather; i += 1) {
      const s = ROCK.chip[0] + draw() * (ROCK.chip[1] - ROCK.chip[0]);
      kit.put(
        parts,
        kit.unit.octahedron,
        tone(host.kind),
        near(host, ...ROCK.reach, 0.6),
        [s, s * (0.5 + draw() * 0.5), s * (0.7 + draw() * 0.5)],
        turn()
      );
    }
  };
  return { kindAt, tileFor, tone, boulder };
}

// One of the seven wrecks in its own frame (kit.moved puts it where its box
// stood): a hull plate bent up along a tear, on two ribs, one torn off
// short; the odd ones a smaller, flatter piece of the same plate on one rib
// (1/12: the truss read as a box with sticks). Plain paint.
function wreck(kit, i) {
  const parts = [];
  const hull = kit.tone(WRECK.hull);
  const frame = kit.tone(WRECK.frame);
  const box = (color, at, size, turn) => kit.box(parts, color, at, size, turn);
  if (i % 2 === 0) {
    box(hull, [-14, 0, 0], [36, 3, 40]);
    box(hull, [17, 5, 1], [30, 3, 37], [0, 0, 0.38]);
    box(frame, [-18, -4, -11], [44, 6, 5]);
    box(frame, [-18, -4, 11], [44, 6, 5]);
    box(frame, [16, 1, -11], [28, 6, 5], [0, 0, 0.38]);
    box(frame, [-43, -4, 14], [12, 5, 5], [0, 0.6, 0]);
  } else {
    box(hull, [-8, 0, 0], [40, 3, 30], [0, 0.1, 0]);
    box(hull, [19, 3, 2], [18, 3, 24], [0, 0.1, 0.3]);
    box(frame, [-6, -4, 4], [48, 5, 5], [0, 0.1, 0]);
  }
  parts.forEach((part) => {
    part.tile = 0;
  });
  return parts;
}

export function buildWardensReach(THREE, kit) {
  const { tone, random } = kit;
  const mirror = RING.stump + GAP / RING.radius / 2;

  // The far end, in the Ring's own material and haze.
  const { material, uniforms } = ringMaterial(THREE);
  uniforms.uHaze.value = kit.haze;
  kit.materials.set('ring', material);
  const end = new THREE.Mesh(farEnd(THREE, mirror), material);
  end.renderOrder = -10;

  // The disc in the gap: rubble thickest in two arms, and its dust. Each
  // rock keeps its old draws; its kind, stone and what gathers round it
  // come from the stone's own (rockKinds).
  const rubble = kit.parts();
  const stone = rockKinds(kit);
  const hosts = [];
  for (let i = 0; i < DISC.rocks; i += 1) {
    const r = DISC.radius * (0.15 + 0.85 * Math.sqrt(random()));
    const arm =
      (i % 2) * Math.PI + (r / DISC.radius) * 2.4 + (random() - 0.5) * 1.1;
    const size = 4 + random() ** 3 * 26;
    const at = [
      Math.cos(arm) * r,
      (random() - 0.5) * 40 * (1 - r / DISC.radius),
      Math.sin(arm) * r,
    ];
    const kind = stone.kindAt(at);
    stone.tileFor(size);
    rock(
      kit,
      rubble,
      stone.tone(kind),
      at,
      [size, size * (0.5 + random() * 0.5), size * (0.6 + random() * 0.6)],
      [random() * 6, random() * 6, random() * 6],
      { shape: i, detail: size < ROCK.facets ? 0 : 1 }
    );
    if (size >= ROCK.host) hosts.push({ at, size, kind });
  }
  hosts.forEach((host) => stone.boulder(rubble, host));
  for (let i = 0; i < 7; i += 1) {
    const a = random() * 6.3;
    const r = DISC.radius * (0.3 + random() * 0.6);
    const at = [Math.cos(a) * r, 0, Math.sin(a) * r];
    const turn = [random(), random() * 6, random()];
    rubble.push(...kit.moved(wreck(kit, i), at, turn));
  }
  const dust = kit.parts();
  kit.put(
    dust,
    gradientDisc(
      THREE,
      (r, a) => {
        const spiral = 0.55 + 0.45 * Math.cos(2 * a - r * 4.8);
        return Math.sin(Math.PI * Math.min(1, (r - 0.1) / 0.9)) * spiral * 0.5;
      },
      { rings: 10, sides: 64, hole: 0.1 }
    ),
    tone('#9c8cff', 0.9),
    [0, -6, 0],
    DISC.radius * 1.1
  );
  const disc = new THREE.Group();
  disc.add(kit.mesh(rubble), kit.mesh(dust, 'glow', 'dust'));
  const dustColor = kit.materials.get('dust').color;
  const dustWake = tone(DISC_WAKE.color, DISC_WAKE.gain);
  const white = new THREE.Color(1, 1, 1);
  disc.position.set(
    Math.cos(mirror) * RING.radius,
    -20,
    Math.sin(mirror) * RING.radius
  );

  // In the Ring's frame, placed and followed the way the Ring is.
  const object = new THREE.Group();
  object.rotation.x = -RING.tilt;
  object.add(end, disc);
  // The disc's turn, summed so a change of speed does not jump it.
  let turned = 0;
  let last = null;
  return {
    layers: [{ object, anchor: RING.centre, follow: RING.follow }],
    update(time, wake) {
      turned =
        last === null
          ? time * DISC.spin
          : turned +
            (time - last) * DISC.spin * (1 + (DISC_WAKE.spin - 1) * wake);
      last = time;
      disc.rotation.y = turned;
      uniforms.uWake.value = wake;
      dustColor.copy(white).lerp(dustWake, wake);
    },
  };
}
