// src/modules/render3d/story/storyRocks.js
//
// The Field's edge in the story scene (storyScene.js): rocks adrift on the
// dust sea ahead of the Wake, round the signal. Three faceted stones cut
// from the game's own rock (asteroidMesh.js), one instanced draw each, all
// on one material, laid out by a seeded draw, and a few big ones nearer the
// Wake. The Wake's rig lights them as it lights the hull; in their own
// shader (hazeRocks) the side turned from the low star takes the sky's
// violet and the far ones melt into the horizon's colour.

import { createAsteroidGeometry, createSeededRandom } from '../asteroidMesh.js';
import { STORY_SKY } from './storySky.js';

// proposta 18/11: how many, where (a box ahead of the Wake, world units
// about it: x from..to, z half-width, y about the sea's top), how big.
// 01/12: the stones' seeds and each one's share of the field; `near`: the
// big ones nearer the Wake ([x, y, z, size], placed clear of the signal and
// the hull in every shot); `shade`: how much of the sky's violet the side
// away from the star takes; `haze`: the horizon's colour reaches 63% this
// far from the eye (world units).
export const FIELD_ROCKS = {
  count: 90,
  x: [9000, 40000],
  z: 14000,
  y: [-2100, 200],
  size: [50, 420],
  color: '#3a3136',
  stones: [3.7, 11.2, 27.9],
  share: [0.5, 0.3],
  near: [
    [7000, -100, 4200, 430],
    [6000, 200, -3000, 300],
    [8500, -1300, -5200, 560],
    [14000, -500, 9000, 520],
  ],
  shade: 0.5,
  haze: 60000,
};

// A stone of `seed`, faceted: each face its own normal.
function stone(THREE, seed) {
  const round = createAsteroidGeometry(THREE, seed, { detail: 2 });
  const geometry = round.toNonIndexed();
  round.dispose();
  geometry.computeVertexNormals();
  return geometry;
}

/**
 * The rocks: the first stone's InstancedMesh, the others its children, on
 * one material (one program).
 */
export function buildFieldRocks(THREE) {
  const random = createSeededRandom(1811.7);
  const pick = createSeededRandom(412.3);
  const { count, x, z, y, size, stones, share, near } = FIELD_ROCKS;
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const e = new THREE.Euler();
  const at = new THREE.Vector3();
  const s = new THREE.Vector3();
  // Each rock's stone and matrix: the field's draw in its old order, so
  // every rock keeps its place, then the near ones.
  const laid = stones.map(() => []);
  const kind = () => {
    const u = pick();
    if (u < share[0]) return 0;
    return u < share[0] + share[1] ? 1 : 2;
  };
  for (let i = 0; i < count; i += 1) {
    at.set(
      x[0] + (x[1] - x[0]) * random(),
      y[0] + (y[1] - y[0]) * random(),
      (random() * 2 - 1) * z
    );
    const r = size[0] + (size[1] - size[0]) * random() ** 2;
    s.set(r * (0.8 + 0.5 * random()), r * (0.7 + 0.4 * random()), r);
    q.setFromEuler(e.set(random() * 6.3, random() * 6.3, random() * 6.3));
    laid[kind()].push(m.compose(at, q, s).clone());
  }
  near.forEach(([nx, ny, nz, r], i) => {
    s.set(r * (0.9 + 0.3 * pick()), r * (0.65 + 0.2 * pick()), r);
    q.setFromEuler(e.set(pick() * 6.3, pick() * 6.3, pick() * 6.3));
    laid[i % stones.length].push(m.compose(at.set(nx, ny, nz), q, s).clone());
  });
  const material = new THREE.MeshStandardMaterial({
    color: new THREE.Color(FIELD_ROCKS.color),
    roughness: 0.92,
    metalness: 0.05,
  });
  const meshes = stones.map((seed, k) => {
    const mesh = new THREE.InstancedMesh(
      stone(THREE, seed),
      material,
      laid[k].length
    );
    laid[k].forEach((matrix, i) => mesh.setMatrixAt(i, matrix));
    mesh.frustumCulled = false;
    return mesh;
  });
  const rocks = meshes[0];
  rocks.add(...meshes.slice(1));
  return rocks;
}

/**
 * The sky's light on the rocks, in their shader after `lightRocks` (the
 * signal's tint, storySignal.js), on its uniforms' update: the side away
 * from the star takes the sky's violet, and the far ones melt into the
 * horizon's colour, warm toward the star as the sky is.
 */
export function hazeRocks(THREE, rocks) {
  const sun = new THREE.Vector3(...STORY_SKY.sun).normalize();
  const uniforms = {
    rockSun: { value: new THREE.Vector3() },
    rockShade: {
      value: new THREE.Color(STORY_SKY.high).multiplyScalar(FIELD_ROCKS.shade),
    },
    rockHorizon: { value: new THREE.Color(STORY_SKY.horizon) },
    rockWarm: { value: new THREE.Color(STORY_SKY.warm) },
  };
  const signal = rocks.onBeforeRender;
  const update = function (renderer, scene, camera, ...rest) {
    signal.call(rocks, renderer, scene, camera, ...rest);
    uniforms.rockSun.value
      .copy(sun)
      .transformDirection(camera.matrixWorldInverse);
  };
  rocks.traverse((mesh) => {
    mesh.onBeforeRender = update;
  });
  const { material } = rocks;
  const tint = material.onBeforeCompile;
  material.onBeforeCompile = (shader, renderer) => {
    tint(shader, renderer);
    Object.assign(shader.uniforms, uniforms);
    shader.fragmentShader = shader.fragmentShader
      .replace(
        'void main() {',
        'uniform vec3 rockSun;\nuniform vec3 rockShade;\nuniform vec3 rockHorizon;\nuniform vec3 rockWarm;\nvoid main() {'
      )
      .replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
        totalEmissiveRadiance += diffuseColor.rgb * rockShade
          * (0.5 - 0.5 * dot(normal, rockSun));`
      )
      .replace(
        '#include <fog_fragment>',
        `#include <fog_fragment>
        vec3 rockLook = normalize(-vViewPosition);
        vec3 rockSky = mix(rockHorizon, rockWarm,
          pow(max(dot(rockLook, rockSun), 0.0), 6.0));
        gl_FragColor.rgb = mix(gl_FragColor.rgb, rockSky,
          1.0 - exp(-length(vViewPosition) / ${FIELD_ROCKS.haze.toFixed(1)}));`
      );
  };
}
