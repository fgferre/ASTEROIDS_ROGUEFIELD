// src/modules/render3d/story/storyRocks.js
//
// The Field's edge in the story scene (storyScene.js): the game's own
// asteroids (enemies/rocks.js: its shapes, its views, its stone material and
// surface maps), drawn instanced in the story's scene (rockInstances.js) and
// lit by the Wake's rig. The near ones are the game's iron kind: in this
// light (the low star behind the eye, a pale key ahead, the dust sea's
// violet below, no sky to reflect) a plain rock takes the star and the key
// on both sides and reads flat, while the iron's sheen gives a warm lit
// side, a dark body and violet under it. Two planes: a few near rocks big
// enough to show their craters, and far groups low on the horizon, hazed.
// They tumble slowly, on the story's own clock.

import { createSeededRandom } from '../asteroidMesh.js';
import { RockInstances } from '../rockInstances.js';

// 01/12: placed as seen from `eye` (the deck the signal and Ring shots look
// out from, world units about the Wake): `az` degrees to starboard of the
// bow, `el` degrees above level, `d` away. `near`: [az, el, d, radius,
// shape seed], the game's iron kind, its finish (`nearFinish`: roughness,
// metalness) a little duller: the game's own reads wet at this size. Placed
// by hand: the Ring shot's in its lower right corner, leaving the frame, the
// signal shot's at its left, clear of the signal, its streak, the hull and
// the Ring's ends in every shot (the reactors shot sees them beside or
// behind the stern). `far`: groups of `count` round
// [az, el] (`spread` degrees about it) below the signal's streak and away
// from the Ring's broken ends, `d` away, radii in `size`, their colour
// lifted violet toward the horizon's haze by `haze` ([colour, gain] × the
// game's rock: at a few pixels a rock's colour is its haze). `tumble`:
// radians a second. `notInEnding`: the rocks (by order laid, near first)
// the ending's beats at home leave out (endingScene.js): its wide views
// from behind the stern, the Wake turning away, see them against her hull
// (the three near ones to starboard, the far group by the bridge's masts,
// one far rock by her bow).
export const FIELD_ROCKS = {
  eye: [-420, 700, -40],
  near: [
    [43, -12.5, 8000, 470, 5],
    [30, -7.5, 15000, 420, 1],
    [22, -9, 12000, 380, 4],
    [-22, -4, 6500, 250, 2],
  ],
  nearKind: 'iron',
  nearFinish: [0.6, 0.4],
  far: {
    groups: [
      { at: [-24, -3.6], count: 7 },
      { at: [6, -3.4], count: 6 },
      { at: [24, -3.2], count: 7 },
    ],
    spread: [3, 0.5],
    d: [32000, 40000],
    size: [160, 360],
    haze: ['#b8a0ff', 2],
  },
  tumble: [0.02, 0.07],
  notInEnding: [0, 1, 2, 11, 17, 18, 19, 20, 21, 22, 23],
};

/**
 * The rocks of the game's `rockViews` laid in a group of their own: `group`
 * goes into the story's scene; `turn(seconds, ending)` tumbles them that
 * far on, the ending's (true) without those it leaves out.
 */
export function buildFieldRocks(THREE, rockViews) {
  const { rocks: world, rockFamilies } = rockViews;
  const group = new THREE.Group();
  const shapes = world.meshes.stone
    .slice(0, world.fixed)
    .map((mesh) => mesh.geometry);
  const rocks = new RockInstances(THREE, group, shapes, {
    stone: keptMaps(THREE, rockFamilies.stone),
  });
  // Far outside the rig's shadow: a shadow pass of their own is draws for
  // nothing.
  rocks.meshes.stone.forEach((mesh) => {
    mesh.castShadow = false;
  });
  const random = createSeededRandom(1811.7);
  const between = ([a, b]) => a + (b - a) * random();
  const eye = new THREE.Vector3(...FIELD_ROCKS.eye);
  const toward = (az, el, d) => {
    const a = THREE.MathUtils.degToRad(az);
    const e = THREE.MathUtils.degToRad(el);
    return new THREE.Vector3(
      Math.cos(e) * Math.cos(a),
      Math.sin(e),
      Math.cos(e) * Math.sin(a)
    )
      .multiplyScalar(d)
      .add(eye);
  };
  const laid = [];
  const lay = (at, r, seed, variant, tint = null) => {
    const view = rockViews.createRock();
    view.seed = seed;
    rockViews.bindRock(view, { id: `story-rock-${laid.length}`, variant });
    if (tint) view.rock.base.multiply(tint);
    const { object } = view;
    object.position.copy(at);
    // round as the game draws them: a stretched rock read as a box
    object.scale.setScalar(r);
    object.rotation.set(random() * 6.3, random() * 6.3, random() * 6.3);
    laid.push({
      view,
      inEnding: !FIELD_ROCKS.notInEnding.includes(laid.length),
      rest: object.quaternion.clone(),
      axis: new THREE.Vector3(
        random() - 0.5,
        random() - 0.5,
        random() - 0.5
      ).normalize(),
      rate: between(FIELD_ROCKS.tumble) * (random() < 0.5 ? -1 : 1),
    });
  };
  FIELD_ROCKS.near.forEach(([az, el, d, r, seed]) => {
    lay(toward(az, el, d), r, seed, FIELD_ROCKS.nearKind);
    laid.at(-1).view.rock.surface.splice(0, 2, ...FIELD_ROCKS.nearFinish);
  });
  const far = FIELD_ROCKS.far;
  const haze = new THREE.Color(far.haze[0]).multiplyScalar(far.haze[1]);
  far.groups.forEach(({ at: [az, el], count }) => {
    for (let n = 0; n < count; n += 1) {
      const a = random() * Math.PI * 2;
      const u = random();
      const at = toward(
        az + Math.cos(a) * u * far.spread[0],
        el + Math.sin(a) * u * far.spread[1],
        between(far.d)
      );
      const r = far.size[0] + (far.size[1] - far.size[0]) * random() ** 2;
      lay(at, r, Math.floor(random() * 100000), 'common', haze);
    }
  });
  const spin = new THREE.Quaternion();
  const turn = (seconds, ending = false) => {
    rocks.begin();
    laid.forEach(({ view, inEnding, rest, axis, rate }) => {
      if (ending && !inEnding) return;
      const { object } = view;
      object.quaternion
        .copy(rest)
        .multiply(spin.setFromAxisAngle(axis, rate * seconds));
      object.updateMatrixWorld();
      rocks.push(view);
    });
    rocks.end();
  };
  turn(0);
  return { group, turn };
}

// The game's stone with its surface maps on every preset, as the Wake and
// the Ring keep theirs: on the lowest the shared stone drops them and two
// dozen rocks in a cinematic became smooth wet lumps. Its shader, uniforms
// and maps are the stone's own (one program on the presets with maps).
function keptMaps(THREE, stone) {
  const material = new THREE.MeshStandardMaterial({ vertexColors: true });
  Object.assign(material.defines, stone.defines, {
    ROCK_NORMAL: '',
    ROCK_SURFACE: '',
  });
  material.userData = stone.userData;
  material.onBeforeCompile = stone.onBeforeCompile;
  return material;
}
