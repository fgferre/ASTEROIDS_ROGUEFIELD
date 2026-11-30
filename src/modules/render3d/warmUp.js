// The loading screen's warm-up (loadingScreen.js, through Renderer3D.warmUp): the
// run's part built on the world the menu's opening already draws (sceneSetup.js)
// and every program a run can draw with compiled before the menu shows, split
// from Renderer3D.js by subject. `r` is the renderer.

import { QUALITY_PRESETS } from '../../core/qualityPresets.js';
import { ENDING_SECTOR } from '../../data/story.js';
import { wantPlaces } from './places/placeSets.js';
import { VIEW_KINDS, markShadowCasters } from './enemyMirror.js';
import { SHIP_MIN_CASTER } from './playerMirror.js';

// The longest stretch a sliced build (the setup, the story's freighter) runs
// before the page gets a turn: the loading screen keeps moving (the owner's
// freezes on weak machines, 28/11).
const SLICE_MS = 50;

/**
 * Loading screen (app.js): builds the scene (maps baked) and compiles every
 * program a run can draw with — each enemy view kind in all its looks and
 * burning, both hulls, the bosses' danger looks, the place the menu's
 * launch flies (the others are prepared as they are wanted:
 * places/placeSets.js wantPlaces), then one frame of everything through the
 * composer (post passes, texture and buffer uploads). One chunk per task, so the
 * bar repaints (a step that returns false is not done: it runs again next
 * task); `onProgress(done)` after each, 0..1. A renderer whose setup failed
 * stops there: the loading screen shows the failure line.
 */
export async function warmUp(r, onProgress) {
  // Each step compiles only what it added or changed (keyed below).
  const compiled = new WeakMap();
  const compile = () => compileScene(r, compiled);
  // The world is the game's while the run's part is built and compiled in
  // it: the opening's things out of the way, the run's as they are.
  r.enterStage(null);
  const steps = [
    () => r.setupSlice(SLICE_MS),
    () => r.three.player.warm(r.cachedPlayer, compile),
    ...VIEW_KINDS.map((kind) => () => r.three.enemies.warm(kind, compile)),
    () => r.three.enemies.kit.warmLooks(compile),
    () => wantPlaces(r, true),
    () => {
      // the whole scene once more, in every variant: the net under the keys
      compileScene(r);
      drawEverything(r);
    },
    // The story's freighter (a second): every campaign launch tells it.
    () => r.story.buildSlice(r.seeded, SLICE_MS),
    () => r.warmStory(),
  ];
  // Each step in a task of its own, the first too: the opening's first
  // frame has just been drawn in this one.
  for (let i = 0; i < steps.length; ) {
    await new Promise((resolve) => setTimeout(resolve, 0));
    if (r.failed) return;
    if (steps[i]() !== false) {
      i += 1;
      onProgress(i / steps.length);
    }
  }
}

// Programs for the scene's materials (pooled views included) as the
// frame draws them: into the composer's target, or the screen without it.
// Once per program variant the presets use (shadows on/off, surface maps
// on/off), the current preset's last: a quality step in a fight then finds
// its programs built (compiling them there froze a frame 150 ms, seconds
// on a cold shader cache). Programs keep the uniforms of their last build.
/**
 * The ending's last image, on the story's Wake, and its beats at home, in the
 * story's scene: no longer on every player's loading screen (the outside
 * review, 26/11), only on the way to the last sector (Renderer3D: the
 * journey to the Crucible, or its first layer when no journey led there).
 * The last image's slip once per Crucible set built (it goes with the set),
 * the home beats once a page; seeded, as three names programs with
 * Math.random.
 */
export function warmEnding(r) {
  if (r.failed) return;
  const set = r.three.backdrop.places.need(ENDING_SECTOR);
  if (r.endingWarmed === set) return;
  const first = !r.endingWarmed;
  r.endingWarmed = set;
  r.seeded(() => r.ending.warm(() => compileScene(r)));
  if (first) r.seeded(() => r.ending.warmHome(r.three.camera));
}

/**
 * The program variants the presets switch between, the current preset's
 * first: { shadows, surfaceMaps }. `maps` false: each in the current surface
 * maps (programs that do not follow them, prepare.js).
 */
export function presetVariants(q, maps = true) {
  const variants = new Map();
  [q, ...Object.values(QUALITY_PRESETS)].forEach((p) => {
    const shadows = p.shadows > 0;
    const surfaceMaps = maps ? p.surfaceMaps : q.surfaceMaps;
    const key = `${shadows}/${surfaceMaps}`;
    if (!variants.has(key)) variants.set(key, { shadows, surfaceMaps });
  });
  return [...variants.values()];
}

// `compiled` (the warm-up's): only the drawables not compiled before in a
// variant as they are now. Walking the whole scene each step rebuilt every
// mesh's program key, 777 meshes 201 times: a second of the loading (28/11).
export function compileScene(r, compiled = null) {
  const q = r.quality.settings;
  const [current, ...others] = presetVariants(q);
  // A throw halfway leaves the scene in the current preset all the same.
  try {
    [...others, current].forEach((v) => {
      compileVariant(r, v.shadows, v.surfaceMaps, compiled);
    });
  } finally {
    setVariant(r, q.shadows > 0, q.surfaceMaps);
    r.three.renderer.setRenderTarget(null);
  }
}

function compileVariant(r, shadows, surfaceMaps, compiled) {
  const t = r.three;
  setVariant(r, shadows, surfaceMaps);
  const scene = compiled
    ? notCompiled(t.scene, `${shadows}/${surfaceMaps}`, compiled)
    : t.scene;
  // Every frame draws into the composer's target, Post-Processing on or off.
  t.renderer.setRenderTarget(t.composer.readBuffer);
  t.renderer.compile(scene, t.camera, t.scene);
  t.renderer.setRenderTarget(null);
  t.renderer.compile(t.overlay, t.camera);
}

// The scene's drawables whose program key may differ from every one they
// were compiled with in this variant: by material (its version counts every
// define or map change), geometry, shadow receiving and instance colours.
// Handed to renderer.compile as a scene it walks (lights come from `scene`).
function notCompiled(scene, variant, compiled) {
  const list = [];
  scene.traverse((object) => {
    const { material } = object;
    if (!material) return;
    const key = `${variant} ${[material].flat().map((m) => `${m.id}.${m.version}`)} ${object.geometry?.id} ${object.receiveShadow} ${Boolean(object.instanceColor)}`;
    let keys = compiled.get(object);
    if (!keys) compiled.set(object, (keys = new Set()));
    if (keys.has(key)) return;
    keys.add(key);
    list.push(object);
  });
  return {
    traverse: (visit) => list.forEach(visit),
    traverseVisible() {},
  };
}

export function setVariant(r, shadows, surfaceMaps) {
  const t = r.three;
  t.renderer.shadowMap.enabled = shadows;
  t.key.castShadow = shadows;
  t.enemies.setSurfaceMaps(surfaceMaps);
  t.player.setSurfaceMaps(surfaceMaps);
  markShadowCasters(t.player.group, SHIP_MIN_CASTER);
}

// One frame with every object shown and unculled (lights as they are, so
// the light count programs are keyed on stays the run's) and every pass on.
function drawEverything(r) {
  const t = r.three;
  const saved = [];
  t.scene.traverse((object) => {
    if (object.isLight) return;
    saved.push(object, object.visible, object.frustumCulled);
    object.visible = true;
    object.frustumCulled = false;
  });
  // Given back even if the draw throws: a run would draw every pooled view.
  try {
    t.bloomPass.enabled = true;
    t.smaaPass.enabled = true;
    t.impactPass.enabled = true;
    // The chain draws the game's scene (the menu's opening drew last).
    r.showStage(t.scene, t.camera, null);
    // Seeded: the shadow pass names its depth material with a Math.random
    // UUID the first time it draws.
    r.seeded(() => t.composer.render(0));
    t.renderer.render(t.overlay, t.camera);
  } finally {
    for (let i = 0; i < saved.length; i += 3) {
      saved[i].visible = saved[i + 1];
      saved[i].frustumCulled = saved[i + 2];
    }
    t.impactPass.enabled = false;
    r.syncPasses();
  }
}
