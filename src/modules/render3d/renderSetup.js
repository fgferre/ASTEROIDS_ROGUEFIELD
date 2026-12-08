// src/modules/render3d/renderSetup.js
//
// What the game (sceneSetup.js) and the menu's opening (menu/openingScene.js)
// both draw with, built here and nowhere else (tests/process/
// oneRenderSetup.test.js): the renderer's colour settings, the scene lights,
// the reflection skies and the post chain, and how a quality preset and the
// Graphics settings size and switch that chain (applyQualityToChain, sizeChain).
// One WebGL context (PLAN.md §5): one renderer, one chain and one pair of
// skies, made once (sceneSetup.js setupScreen); the chain draws whichever
// stage is on screen, the game's scene or the menu's opening with its hull
// over it (Renderer3D.showStage). One picture path: the scene in linear
// HDR, the bloom, three's Linear curve and sRGB at the end.

import { KEY_LIGHT_DIR, PALETTE } from '../../data/constants/palette.js';
import { colorOf } from './batches.js';
import {
  buildHullEnvironment,
  retakeSceneSky,
  useHullEnvironment,
} from './hullModel.js';
import { SCENE_READ, createImpactPass } from './impactPass.js';
import { POINT_DECAY } from './three.js';

const KEY_ELEVATION = (40 * Math.PI) / 180;
export const BLOOM = { strength: 0.9, radius: 0.6, threshold: 0.75 };
// The scene draws in linear HDR and is bloomed there; three's Linear curve
// (the exposure and a clamp, no shoulder: the owner chose today's picture
// over a curve's, 27/11) and sRGB come once, at the composer's end
// (toneAtEnd).
const EXPOSURE = 1;
const WARDEN_LIGHT_DISTANCE = 420;
// What only the key's shadow pass draws (instancedMachines.js: the machines
// the shadow budget picks): three takes the shadow camera's layers once they
// hold one past layer 0, and the game camera sees layer 0 alone.
export const SHADOW_ONLY_LAYER = 1;
// Where the key sits along its direction when nothing places it (no shadow).
const KEY_DISTANCE = 1000;
// proposta 18/10: Settings > Bloom Intensity scales the preset's strength
// (Bloom off is the toggle, which drops the pass).
const BLOOM_INTENSITY = { low: 0.6, normal: 1, high: 1.4 };

/** The key light's direction: from the upper left, 40° up (KEY_LIGHT_DIR). */
export function keyDirection(THREE) {
  return new THREE.Vector3(
    KEY_LIGHT_DIR.x * Math.cos(KEY_ELEVATION),
    Math.sin(KEY_ELEVATION),
    KEY_LIGHT_DIR.y * Math.cos(KEY_ELEVATION)
  );
}

/**
 * A WebGL2 renderer on `canvas` with the game's colour settings; its size
 * and pixel ratio stay the caller's. Its draw counts cover a whole frame,
 * every pass: the caller resets `info` once a frame (the probe reads them:
 * publishRendererInfo). Every frame reaches the
 * canvas through the post chain's last pass, one opaque quad: multisampling
 * would cost memory and change no pixel. three makes the context itself,
 * listening for its loss first.
 */
export function createRenderer(THREE, canvas) {
  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: false,
    alpha: false,
    powerPreference: 'high-performance',
  });
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.LinearToneMapping;
  renderer.toneMappingExposure = EXPOSURE;
  renderer.info.autoReset = false;
  renderer.setClearColor(colorOf(THREE, PALETTE.background), 1);
  return renderer;
}

/**
 * The game's lights in `scene`: a warm key from the upper left, a cool fill
 * from below right, a hemisphere so the dark sides never go void. `shadow`
 * (KEY_SHADOW's shape) readies the key's shadow box, cast or not by the
 * preset (Renderer3D.applyShadows); `warden` adds the boss's point light,
 * dark until a Warden fights. Returns the lights and the key's direction.
 */
export function buildSceneLights(
  THREE,
  scene,
  { shadow = null, warden = false } = {}
) {
  const key = new THREE.DirectionalLight(
    colorOf(THREE, '#fff1e2'),
    1.6 * Math.PI
  );
  const keyDir = keyDirection(THREE);
  key.position.copy(keyDir).multiplyScalar(shadow?.distance ?? KEY_DISTANCE);
  key.shadow.camera.layers.enable(SHADOW_ONLY_LAYER);
  if (shadow) {
    key.shadow.bias = shadow.bias;
    key.shadow.normalBias = shadow.normalBias;
    key.shadow.camera.near = shadow.distance - shadow.depth;
    key.shadow.camera.far = shadow.distance + shadow.depth;
  }
  const fill = new THREE.DirectionalLight(
    colorOf(THREE, PALETTE.neutral),
    0.35 * Math.PI
  );
  fill.position.set(0.7, 0.3, 0.65);
  const hemi = new THREE.HemisphereLight(
    colorOf(THREE, '#2a3346'),
    colorOf(THREE, '#050608'),
    0.3 * Math.PI
  );
  scene.add(key, key.target, fill, hemi);
  const wardenLight = warden
    ? new THREE.PointLight(
        colorOf(THREE, PALETTE.boss),
        0,
        WARDEN_LIGHT_DISTANCE,
        POINT_DECAY
      )
    : null;
  if (wardenLight) scene.add(wardenLight);
  return { key, keyDir, fill, hemi, wardenLight };
}

// The scene's and the player hull's reflection skies from one PMREMGenerator,
// disposed once after both. Its blur planes are shared by every generator
// and disposed with any; the renderer sends a geometry once per frame count,
// which only Renderer3D's frame advances (info.autoReset is off), so a
// second generator after a dispose in the same count drew unsent planes:
// a black sky (22/11).
export function buildSkies(THREE, renderer) {
  const pmrem = new THREE.PMREMGenerator(renderer);
  const skies = {
    scene: buildEnvironment(THREE, pmrem),
    hull: buildHullEnvironment(THREE, pmrem),
  };
  pmrem.dispose();
  return skies;
}

/**
 * The skies made once on the renderer (buildSkies) put on a stage's things:
 * `scene` takes the scene's sky, `hullMaterials` the hull's; kept on
 * `screen` so a restored context dresses them again (watchContextRestore),
 * and `space`'s baked maps bake again then.
 */
export function wearSkies(screen, { scene, hullMaterials, space }) {
  scene.environment = screen.skies.scene;
  useHullEnvironment(hullMaterials, screen.skies.hull);
  screen.wearers.push({ scene, hullMaterials, space });
}

// After a lost graphics context comes back, what was generated on the GPU is
// empty: the two reflection maps are built again, with one generator, and
// every stage that wears them (wearSkies) takes the new ones; the nebulas'
// maps bake again. Seeded, as every build, and the whole restore with it:
// three names what it makes with Math.random, and its own handler (listening
// since the renderer was made) builds its shadow map's materials anew. A
// capture listener runs first at the canvas: it stops the event and
// dispatches a copy inside one seeded call, where three's handler, this one
// and the warm-up's (warmUp.js rewarm) run.
export function watchContextRestore(THREE, screen, seeded) {
  const canvas = screen.renderer.domElement;
  let copying = false;
  canvas.addEventListener(
    'webglcontextrestored',
    (event) => {
      if (copying) return;
      event.stopImmediatePropagation();
      copying = true;
      try {
        seeded(() => canvas.dispatchEvent(new Event(event.type)));
      } finally {
        copying = false;
      }
    },
    true
  );
  canvas.addEventListener('webglcontextrestored', () => {
    screen.skies.scene.dispose();
    screen.skies.hull.dispose();
    screen.skies = buildSkies(THREE, screen.renderer);
    screen.wearers.forEach(({ scene, hullMaterials, space }) => {
      scene.environment = screen.skies.scene;
      retakeSceneSky(scene);
      useHullEnvironment(hullMaterials, screen.skies.hull);
      space.invalidateBakes();
    });
  });
}

// A dim reflection environment so metal reads as metal: black below, a
// cool sky, one warm patch where the key light is.
function buildEnvironment(THREE, pmrem) {
  const sky = new THREE.SphereGeometry(100, 32, 16);
  const position = sky.getAttribute('position');
  const colors = new Float32Array(position.count * 3);
  const keyDir = keyDirection(THREE);
  const dir = new THREE.Vector3();
  for (let i = 0; i < position.count; i += 1) {
    dir.fromBufferAttribute(position, i).normalize();
    const up = Math.max(0, dir.y);
    const warm = Math.pow(Math.max(0, dir.dot(keyDir)), 24);
    colors[i * 3] = 0.03 * up + 0.3 * warm;
    colors[i * 3 + 1] = 0.045 * up + 0.27 * warm;
    colors[i * 3 + 2] = 0.07 * up + 0.24 * warm;
  }
  sky.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  const envScene = new THREE.Scene();
  envScene.add(
    new THREE.Mesh(
      sky,
      new THREE.MeshBasicMaterial({
        vertexColors: true,
        side: THREE.BackSide,
      })
    )
  );
  return pmrem.fromScene(envScene, 0.02).texture;
}

// Last step of the composer, the tone curve (SCENE_READ) and linear → sRGB
// (the passes work in linear HDR; three tone-maps and encodes only what it
// draws to the screen), on frames the impact pass, which ends in the same
// step, does not run.
const OUTPUT_SHADER = {
  uniforms: {
    tDiffuse: { value: null },
    tBloom: { value: null },
    uBloom: { value: 0 },
    toneMappingExposure: { value: 1 },
  },
  vertexShader: `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`,
  fragmentShader: `
${SCENE_READ}
varying vec2 vUv;
void main() {
  gl_FragColor = sRGBTransferOETF(vec4(sceneAt(vUv), 1.0));
}`,
};

// The bloom's last step, its half-res result blended over the whole scene
// target, moves into the read of the pass after it (impactPass.js
// SCENE_READ): one full-screen read and write less per frame at native
// resolution, where a horde of lit machines already fills the GPU (PLAN.md
// 0a.8). The bloom's copy draw is hidden; `passes` add its result on frames
// it ran.
function foldBloom(bloomPass, passes) {
  bloomPass.blendMaterial.visible = false;
  passes.forEach(({ uniforms }) => {
    uniforms.tBloom.value = bloomPass.renderTargetsHorizontal[0].texture;
    Object.defineProperty(uniforms.uBloom, 'value', {
      get: () => (bloomPass.enabled ? 1 : 0),
    });
  });
}

// The composer's end steps (`passes`) tone-map with three's Linear (SCENE_READ)
// at the renderer's exposure, read every frame: the ending sets it per shot,
// and what three draws to the screen itself (the travel veil) gets the same.
// Left out of three's own tone mapping, which would define the curve a
// second time in one that draws to the screen (SMAA off).
function toneAtEnd(renderer, passes) {
  passes.forEach(({ material, uniforms }) => {
    material.toneMapped = false;
    Object.defineProperty(uniforms.toneMappingExposure, 'value', {
      get: () => renderer.toneMappingExposure,
    });
  });
}

// After the sRGB step (`encoders`, one per frame) only SMAA reads the
// picture: it waits in a target with no depth buffer instead of the
// composer's second one, which carried a depth nobody reads. Half-float
// still, so SMAA finds the same edges (an 8-bit one saves ~1 ms more at
// 2560×1600 on an M1 but flips a few hundred edge pixels). The buffers no
// longer swap: readBuffer stays the scene's, and SMAA, always last, reads
// writeBuffer.
function displayTarget(THREE, composer, encoders, smaaPass) {
  const scene = composer.renderTarget1;
  const display = new THREE.WebGLRenderTarget(scene.width, scene.height, {
    minFilter: THREE.LinearFilter,
    magFilter: THREE.LinearFilter,
    format: THREE.RGBAFormat,
    type: THREE.HalfFloatType,
    depthBuffer: false,
  });
  composer.renderTarget2.dispose();
  composer.renderTarget2 = display;
  composer.readBuffer = scene;
  composer.writeBuffer = display;
  [...encoders, smaaPass].forEach((pass) => {
    pass.needsSwap = false;
  });
  smaaPass.render = (renderer, writeBuffer) =>
    THREE.SMAAPass.prototype.render.call(
      smaaPass,
      renderer,
      writeBuffer,
      writeBuffer
    );
}

/**
 * The post chain: a stage's scene through its camera in linear HDR
 * (`renderPass`), then its overlay (`overlayPass`, the menu's hull; off when
 * the stage has none) over it in the same target, its depth its own, so it
 * is bloomed, tone-mapped and encoded as the world is: both take the stage
 * on screen (Renderer3D.showStage), the chain and its targets stay one. The
 * overlay draws into the scene target (readBuffer), never the display one
 * displayTarget makes, or it vanishes. Then the bloom (folded into the end
 * step, unused mips black: setBloomMips), the impact pass or the plain
 * output (tone curve and sRGB), SMAA on 8-bit edges. Sized `width` ×
 * `height` drawing-buffer pixels (composer.setSize takes the same),
 * whatever the renderer's pixel ratio. Which passes run follows
 * applyQualityToChain (the impact pass: ImpactKick.apply); the output pass
 * runs when the impact pass does not.
 */
export function buildPostChain(THREE, renderer, { width, height }) {
  const target = new THREE.WebGLRenderTarget(width, height, {
    minFilter: THREE.LinearFilter,
    magFilter: THREE.LinearFilter,
    format: THREE.RGBAFormat,
    type: THREE.HalfFloatType,
  });
  const composer = new THREE.EffectComposer(renderer, target);
  composer.setPixelRatio(1);
  const renderPass = new THREE.RenderPass(null, null);
  composer.addPass(renderPass);
  const overlayPass = new THREE.RenderPass(null, null);
  overlayPass.clear = false;
  overlayPass.clearDepth = true;
  overlayPass.enabled = false;
  composer.addPass(overlayPass);
  const bloomPass = new THREE.UnrealBloomPass(
    new THREE.Vector2(width, height),
    BLOOM.strength,
    BLOOM.radius,
    BLOOM.threshold
  );
  bloomPass.blackMip = new THREE.DataTexture(new Uint8Array(4), 1, 1);
  bloomPass.blackMip.needsUpdate = true;
  composer.addPass(bloomPass);
  const impactPass = createImpactPass(THREE);
  composer.addPass(impactPass);
  // the impact pass ends in the sRGB step: one of the two runs, never both
  const outputPass = new THREE.ShaderPass(OUTPUT_SHADER);
  Object.defineProperty(outputPass, 'enabled', {
    get: () => !impactPass.enabled,
  });
  composer.addPass(outputPass);
  foldBloom(bloomPass, [impactPass, outputPass]);
  toneAtEnd(renderer, [impactPass, outputPass]);
  const smaaPass = new THREE.SMAAPass();
  // its weights read only the edges' red and green: two bytes a pixel, not
  // four (8-bit as in r128; three makes the target half-float since r158)
  smaaPass._edgesRT.texture.type = THREE.UnsignedByteType;
  smaaPass._edgesRT.texture.format = THREE.RGFormat;
  smaaPass._edgesRT.texture.internalFormat = 'RG8';
  composer.addPass(smaaPass);
  displayTarget(THREE, composer, [impactPass, outputPass], smaaPass);
  composer.setSize(width, height);
  return { composer, renderPass, overlayPass, bloomPass, impactPass, smaaPass };
}

// r128's UnrealBloomPass blurs a fixed five mips (two draws each) and its
// composite samples all five: fewer `mips` end the blur loop early and point
// the composite's unused slots at `pass.blackMip` (a black texel, made with
// the chain). The active targets are resized to the composer's (`width` ×
// `height`, skipped before the first).
export function setBloomMips(pass, mips, width, height) {
  if (pass.nMips === mips) return;
  pass.nMips = mips;
  const { uniforms } = pass.compositeMaterial;
  pass.renderTargetsVertical.forEach((target, i) => {
    uniforms[`blurTexture${i + 1}`].value =
      i < mips ? target.texture : pass.blackMip;
  });
  if (width > 0) pass.setSize(width, height);
}

/**
 * The Graphics settings (Settings → Graphics values) as the chain reads
 * them; none given, the defaults. Post-Processing off drops the effects
 * (bloom, SMAA, the impact pass), never the composer: the scene still draws
 * at the preset's size and ends in the tone curve and sRGB.
 */
export function readGraphics(values = {}) {
  return {
    postProcessing: values.postProcessing !== false,
    bloom: values.bloom !== false,
    bloomLevel:
      BLOOM_INTENSITY[values.bloomIntensity] ?? BLOOM_INTENSITY.normal,
    smaa: values.antialiasing !== 'None',
    aberration: values.chromaticAberration !== false,
  };
}

/**
 * A quality preset (core/qualityPresets.js) and the Graphics settings
 * (readGraphics) on the one post chain. `chain` holds its passes
 * (bloomPass, smaaPass), its size (sizeChain) and the dev `?bloom=0`
 * (bloomUrl: sceneSetup.js). Sets `chain.kicks` (the impact pass may kick)
 * and `chain.grain` (its grain and vignette), read by ImpactKick.apply.
 */
export function applyQualityToChain(chain, preset, graphics) {
  const { bloomPass, smaaPass } = chain;
  const on = graphics.postProcessing;
  setBloomMips(bloomPass, preset.bloomMips, chain.width, chain.height);
  bloomPass.enabled = graphics.bloom && on && chain.bloomUrl !== false;
  smaaPass.enabled = graphics.smaa && on && preset.smaa;
  chain.kicks = on && preset.impactPass;
  chain.grain = on && preset.filmGrain;
}

/**
 * A quality preset on a stage's lights, the game's and the menu's alike:
 * its BiomeController (`biomes`) writes the bloom strength (`level` × the
 * preset's, the Bloom Intensity setting or the dev `?bloom=<n>`) and the
 * fill and hemisphere scales on its next update.
 */
export function applyQualityToLights(biomes, preset, level) {
  biomes.targets.bloomBase = BLOOM.strength * level * preset.bloomScale;
  biomes.targets.fillScale = preset.fillScale;
  biomes.targets.hemiScale = preset.hemiScale;
  biomes.applied = null;
}

/**
 * The canvas at `width` × `height` drawing-buffer pixels (the window × the
 * device's ratio `dpr`, the renderer's own ratio left at 1), the chain at ×
 * min(1, the preset's pixelRatio cap / `dpr`): its last pass scales up.
 * `view.width`/`height` become the chain's pixels. False when nothing
 * changed.
 */
export function sizeChain(view, renderer, width, height, preset, dpr) {
  const scale = Math.min(1, preset.pixelRatio / (dpr || 1));
  if (
    width === view.canvasWidth &&
    height === view.canvasHeight &&
    scale === view.scale
  ) {
    return false;
  }
  view.canvasWidth = width;
  view.canvasHeight = height;
  view.scale = scale;
  view.width = Math.max(1, Math.round(width * scale));
  view.height = Math.max(1, Math.round(height * scale));
  renderer.setSize(width, height, false);
  view.composer.setSize(view.width, view.height);
  return true;
}
