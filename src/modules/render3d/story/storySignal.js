// src/modules/render3d/story/storySignal.js
//
// The signal in the story scene (storyScene.js): a far star in the Field
// that pulses every `period` s and twinkles meanwhile. Three additive
// sprites in one group (the ending hides the group: endingHome.js): a tiny
// white core in a cool halo, a long thin cross turned a little off square,
// and shorter spikes between its arms. The spikes are drawn in their own
// textures, so they hold without bloom (?quality=low); a lens's glare
// (lens.js) rides with them.

import { Lens, glowSprite, paintTexture } from './lens.js';

// The signal: where it stands, its tint, the size of each sprite (world
// units; it is seen from 15000–19000 away), its pulse's period (s).
export const SIGNAL = {
  at: [15000, 150, -1500],
  color: '#97eaff',
  core: 1700,
  cross: 4400,
  between: 2400,
  turn: 0.21,
  period: 1.4,
  // The rocks it reaches (world units) and the tint on their side facing
  // it at the pulse's peak.
  reach: 5000,
  glow: 0.6,
};

/** The pulse (0..1): 1 on each whole period, when its sound plays. */
export function signalPulse(time) {
  return 0.5 + 0.5 * Math.cos((time * 2 * Math.PI) / SIGNAL.period);
}

/**
 * The twinkle on top of the pulse: a slow, gentle waver (about 1 ± 0.15)
 * from sines that never line up; `seed` sets each spike set apart.
 */
export function twinkle(time, seed) {
  return (
    1 +
    0.09 * Math.sin(time * 5.3 + seed) * Math.sin(time * 2.9 + 2 * seed) +
    0.06 * Math.sin(time * 8.7 + 3 * seed)
  );
}

// Spikes from the centre at `angles`, `length` (0..1 of the half-size)
// long, `width` texels thick at the root, thinning to a point.
function spikes(angles, length, width, n) {
  const dirs = angles.map((a) => [Math.cos(a), Math.sin(a)]);
  const w0 = (width / n) * 2;
  return (x, y) => {
    let sum = 0;
    for (const [dx, dy] of dirs) {
      const along = x * dx + y * dy;
      if (along <= 0 || along >= length) continue;
      const u = along / length;
      const across = Math.abs(x * dy - y * dx) / (w0 * (1 - 0.75 * u));
      sum += (1 - u) ** 1.6 * Math.exp(-across * across);
    }
    return sum;
  };
}

/** The star: a group at its place, with its sprites to play. */
export function buildSignal(THREE) {
  const tint = [151, 234, 255];
  const core = glowSprite(
    THREE,
    paintTexture(THREE, 128, tint, (x, y) => {
      const r = Math.hypot(x, y);
      return (
        Math.exp(-((r / 0.06) ** 2)) +
        0.5 * Math.exp(-r / 0.08) +
        0.28 * Math.max(0, 1 - r) ** 2.5
      );
    }),
    '#ffffff',
    0
  );
  const quarter = Math.PI / 2;
  const cross = glowSprite(
    THREE,
    paintTexture(
      THREE,
      512,
      tint,
      spikes([0, quarter, 2 * quarter, 3 * quarter], 1, 2.4, 512)
    ),
    '#d8f3ff',
    SIGNAL.turn
  );
  const eighth = Math.PI / 4;
  const between = glowSprite(
    THREE,
    paintTexture(
      THREE,
      256,
      tint,
      spikes(
        [1, 3, 5, 7].map((k) => k * eighth),
        1,
        1.6,
        256
      )
    ),
    SIGNAL.color,
    SIGNAL.turn
  );
  const group = new THREE.Group();
  group.position.set(...SIGNAL.at);
  const lens = new Lens(THREE);
  group.add(core, cross, between, lens.group);
  const point = group.position.clone();
  return { group, core, cross, between, lens, point, glow: { value: 0 } };
}

/**
 * The rocks near the star catch a little of it on the side facing it: a
 * tint added in their shader (no light), none while the star is hidden
 * (the ending reuses the rocks: endingHome.js).
 */
export function lightRocks(THREE, rocks, star) {
  const at = new THREE.Vector3(...SIGNAL.at);
  const where = { value: new THREE.Vector3() };
  const glow = { value: 0 };
  const tint = { value: new THREE.Color(SIGNAL.color) };
  rocks.onBeforeRender = (renderer, scene, camera) => {
    where.value.copy(at).applyMatrix4(camera.matrixWorldInverse);
    glow.value = star.group.visible ? star.glow.value : 0;
  };
  rocks.material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, {
      starWhere: where,
      starGlow: glow,
      starTint: tint,
    });
    shader.fragmentShader = shader.fragmentShader
      .replace(
        'void main() {',
        'uniform vec3 starWhere;\nuniform float starGlow;\nuniform vec3 starTint;\nvoid main() {'
      )
      .replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
        vec3 toStar = starWhere + vViewPosition;
        float starFar = length(toStar);
        float starNear = max(1.0 - starFar / ${SIGNAL.reach.toFixed(1)}, 0.0);
        totalEmissiveRadiance += starTint * starGlow * starNear * starNear
          * max(dot(normal, toStar / starFar), 0.0);`
      );
  };
}

/**
 * The star at `time` (s) through `camera` (set for this frame): its pulse,
 * the spikes' twinkle on top, the lens's glare unless `blockers` hide it.
 */
export function playSignal(star, time, camera, blockers) {
  const pulse = signalPulse(time);
  star.core.scale.setScalar(SIGNAL.core * (0.8 + 0.35 * pulse));
  star.core.material.opacity = 0.7 + 0.3 * pulse;
  const a = twinkle(time, 0.7);
  star.cross.scale.setScalar(SIGNAL.cross * (0.72 + 0.28 * pulse) * a);
  star.cross.material.opacity = (0.55 + 0.45 * pulse) * (0.85 + 0.15 * a);
  const b = twinkle(time, 2.3);
  star.between.scale.setScalar(SIGNAL.between * (0.6 + 0.4 * pulse) * b);
  star.between.material.opacity = (0.4 + 0.6 * pulse) * b * 0.8;
  star.glow.value = SIGNAL.glow * (0.5 + 0.5 * pulse);
  camera.updateMatrixWorld();
  star.lens.place(camera, star.point, (0.45 + 0.55 * pulse) * a, blockers);
}
