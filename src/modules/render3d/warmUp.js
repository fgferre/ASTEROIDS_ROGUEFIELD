// The loading screen's warm-up (loadingScreen.js, through Renderer3D.warmUp): the
// run's part built on the world the menu's opening already draws (sceneSetup.js)
// and what the menu's launch needs first made ready before the menu shows; the
// rest queued for the menu's frames (the queue, below), so the cover does not
// grow with every chapter. Split from Renderer3D.js by subject. `r` is the
// renderer.

import { QUALITY_PRESETS } from '../../core/qualityPresets.js';
import { ENDING_SECTOR } from '../../data/story.js';
import { placesWanted, wantPlaces } from './places/placeSets.js';
import { VIEW_KINDS, markShadowCasters } from './enemyMirror.js';
import { kindJob } from './enemyWarm.js';
import { launchMode, sectorKinds } from './launchNeeds.js';
import { SHIP_MIN_CASTER } from './playerMirror.js';
import { Preparer } from './prepare.js';

// The longest stretch a sliced build (the setup, the story's freighter) runs
// before the page gets a turn: the loading screen keeps moving (the owner's
// freezes on weak machines, 28/11).
const SLICE_MS = 50;

/**
 * Loading screen (app.js): builds the run's part of the scene (maps baked),
 * every hull and the place the menu's launch flies (the others are prepared
 * as they are wanted: places/placeSets.js wantPlaces), one frame of
 * everything through the composer (post passes, texture and buffer uploads),
 * then queues every enemy view kind, the bosses' danger looks and the story
 * (queueWarmUp) and makes ready, of that queue, what the cover owes
 * (coverJobs). One chunk per task, so the bar repaints (a step that returns
 * false is not done: it runs again next task); `onProgress(done)` after
 * each, 0..1, the steps its first half, the queue's jobs the second. A
 * renderer whose setup failed stops there: the loading screen shows the
 * failure line.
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
    () => wantPlaces(r, true),
    () => {
      // the whole scene once more, in every variant: the net under the keys
      compileScene(r);
      drawEverything(r);
    },
    () => queueWarmUp(r),
  ];
  // Each chunk in a task of its own, the first too: the opening's first
  // frame has just been drawn in this one.
  const each = async (count, chunk, from) => {
    for (let i = 0; i < count; ) {
      await new Promise((resolve) => setTimeout(resolve, 0));
      if (r.failed) return;
      if (chunk(i) !== false) {
        i += 1;
        onProgress(from + i / count / 2);
      }
    }
  };
  await each(steps.length, (i) => steps[i](), 0);
  if (r.failed) return;
  const jobs = coverJobs(r);
  await each(jobs.length, (i) => r.preparer.slice(jobs[i], SLICE_MS), 0.5);
}

// What the cover makes ready of the queue: the bake of the place it shows,
// and all the menu's launch shows before its first fight (its first sector's kinds, the story it tells), so
// a launch pressed the moment the menu shows finds it ready and freezes
// nothing. Where programs cannot compile off the main thread
// (Preparer.parallel) the whole queue, those first: there the rest would
// link in a burst at the launch (launchQueue).
function coverJobs(r) {
  const q = r.warmQueue;
  // the bake of a place the cover showed plain (placeSets.bakeLater), so
  // the menu opens on it baked
  const bakes = [...(r.three?.backdrop.places.baking.values() ?? [])];
  const first = [...bakes, ...offeredJobs(r)];
  if (r.preparer.parallel) return first;
  return [...new Set([...first, ...q.kinds.values(), q.looks, ...q.story])];
}

// The jobs the menu's launch (r.offered, r.offeredMode:
// Renderer3D.offerSector) needs before its first fight.
function offeredJobs(r) {
  return [
    ...needsOf(r.warmQueue, launchMode(r.offeredMode, r.offered)),
    // a campaign launch tells the story
    ...(r.offered ? r.warmQueue.story : []),
  ];
}

/**
 * The preparer (prepare.js) of renderer `r` once its run's part `t` is
 * built: the frames draw into the composer's target, in the current preset,
 * and a job compiles every variant the presets switch to.
 */
export function createPreparer(r, t) {
  return new Preparer({
    THREE: t.THREE,
    renderer: t.renderer,
    target: () => t.composer.readBuffer,
    scene: t.scene,
    camera: t.camera,
    variants: (maps) => presetVariants(r.quality.settings, maps),
    setVariant: (variant) => {
      const q = r.quality.settings;
      setVariant(
        r,
        variant ? variant.shadows : q.shadows > 0,
        variant ? variant.surfaceMaps : q.surfaceMaps
      );
    },
    canvas: t.canvas,
  });
}

/**
 * The rest of the warm-up as jobs of `r.preparer` (r.warmQueue): every enemy
 * view kind (enemyWarm.js), the bosses' danger looks, the story. They run on
 * the menu's frames (Renderer3D.renderStage), the menu's launch's needs
 * first (rankQueue); a launch finishes its own (launchQueue). Nothing here
 * is given back once made.
 */
export function queueWarmUp(r) {
  const { preparer, three: t } = r;
  const kinds = new Map(
    VIEW_KINDS.map((kind) => [kind, preparer.prepare(kindJob(t.enemies, kind))])
  );
  const looks = preparer.prepare(looksJob(t.enemies.kit));
  const story = [true, false].map((shown) =>
    preparer.prepare(storyJob(r, shown))
  );
  r.warmQueue = { kinds, looks, story };
  rankQueue(r);
}

/**
 * `r` (its preparer made) makes ready again on `canvas`'s restored context
 * (rewarm). Before, under the loading cover, a restore has its skies back
 * only (renderSetup.js watchContextRestore, which runs this one seeded).
 */
export function watchRestore(r, canvas) {
  canvas.addEventListener('webglcontextrestored', () => rewarm(r));
}

/**
 * A lost graphics context come back (watchRestore): every program, texture
 * and buffer is gone, and three
 * makes each again at its first draw, a fight's next boss or burn linking
 * on the spot. What the warm-up made ready is made ready again by the
 * preparer, in its frames' budget, from what is kept (nothing is built
 * again): the jobs under way compile again; everything in the scene (the
 * pooled views, the places, the ship, the batches), the burns' stand-ins,
 * the danger looks and the impact pass (drawn only on a kick) in one job,
 * first; the story's jobs anew. The Wake's sun draws its shadow again and
 * the ending warms again on the way to it.
 */
export function rewarm(r) {
  const { preparer, three: t, warmQueue: q } = r;
  if (r.story?.rig) r.story.rig.sun.shadow.needsUpdate = true;
  r.endingWarmed = null;
  preparer.restart();
  const ready = (job) => preparer.isReady(job);
  const kept = [];
  if (q) {
    q.kinds.forEach((job) => ready(job) && kept.push(...job.thing.standIns));
    if (ready(q.looks)) kept.push(q.looks.thing);
  }
  const scene = preparer.prepare(restoredJob(t, kept));
  preparer.first([scene]);
  if (q) {
    q.story = q.story.map((job, i) =>
      ready(job) ? preparer.prepare(storyJob(r, i === 0)) : job
    );
  }
}

// The scene as it is, with what was made ready apart from it (`kept`) and a
// stand-in of the impact pass in a hidden group of it until ready.
function restoredJob(t, kept) {
  const { THREE } = t;
  return {
    id: 'restored',
    maps: true,
    *build() {
      const group = new THREE.Group();
      group.visible = false;
      const quad = new THREE.PlaneGeometry(2, 2);
      group.add(...kept, new THREE.Mesh(quad, t.impactPass.material));
      t.scene.add(group);
      yield;
      return group;
    },
    objects: () => [t.scene],
    onReady: (group) => {
      group.removeFromParent();
      group.children.at(-1).geometry.dispose();
      group.clear();
    },
  };
}

// The jobs a run in `mode` needs before its sector shows from layer `from`
// on (its first sector by default): its enemies, then its bosses and
// Heralds, and their danger looks.
function needsOf(q, mode, from) {
  const { common, bosses } = sectorKinds(mode, from);
  return [...common, ...bosses]
    .map((kind) => q.kinds.get(kind))
    .concat(q.looks);
}

/**
 * The menu's launch (r.offered, r.offeredMode: Renderer3D.offerSector) first
 * in the queue: the places it flies to, then what its first sector shows.
 * Called again as the player picks another.
 */
export function rankQueue(r) {
  if (!r.warmQueue) return;
  const places = r.three.backdrop.places;
  const ids = placesWanted({ offered: r.offered });
  r.preparer.first([
    ...ids.map((id) => places.making.get(id)).filter(Boolean),
    ...offeredJobs(r),
  ]);
}

/**
 * A run in `mode` starts ('game-started', under the launch's transition, a
 * held frame): what its first sector can show is finished now if the menu's
 * frames have not. The rest goes on in play only where programs compile off
 * the main thread (KHR_parallel_shader_compile): there a job's compile
 * costs a fight nothing and its steps fit the frame's budget. Without it a
 * program links on the main thread when it is compiled or first drawn, the
 * freeze a fight must never get (a quality step once froze one 150 ms), so
 * everything left is finished here.
 */
export function launchQueue(r, mode) {
  if (!r.warmQueue || !mode) return;
  readySector(r, mode);
  if (!r.preparer.parallel) r.preparer.drain();
}

/**
 * What a run in `mode` can show in its sector from layer `from` on (its
 * first by default) finished now if not yet: a launch's (launchQueue), and
 * each layer's as it starts (Renderer3D 'wave-started', under the layer's
 * title), for the chapter a long run reaches before the queue got to it.
 */
export function readySector(r, mode, from) {
  if (!r.warmQueue || !mode) return;
  needsOf(r.warmQueue, mode, from).forEach((job) => r.preparer.finish(job));
}

/** The story about to play (Renderer3D.playStory): ready now if not yet. */
export function readyStory(r) {
  r.warmQueue?.story.forEach((job) => r.preparer.finish(job));
}

// The bosses' danger looks, worn only on a first attack (telegraph.js
// spareLooks): in the scene, hidden, until the job has compiled and
// uploaded them.
function looksJob(kit) {
  return {
    id: 'looks',
    *build() {
      const group = kit.spareLooks();
      group.visible = false;
      kit.scene.add(group);
      yield;
      return group;
    },
    objects: (group) => [group],
    onReady: (group) => group.removeFromParent(),
  };
}

// The story's freighter (storyScene.js), built where it stopped if a
// transition built some of it meanwhile, compiled in its own scene's
// lights: the Ring and the ship stand in it while it plays (borrow), the
// ship `shown` or not (its engines light the Ring only while shown: one
// light fewer in the shots before it leaves the hangar).
function storyJob(r, shown) {
  const { story, three: t } = r;
  return {
    id: shown ? 'story' : 'story:ship-out',
    scene: story.scene,
    // the ship's programs follow the surface maps
    maps: true,
    *build() {
      while (!story.built) {
        story.building ??= story.buildSteps();
        if (story.building.next().done) story.building = null;
        yield;
      }
      return story;
    },
    objects: () => [
      story.scene,
      t.backdrop.ring.object,
      ...(shown ? [t.player.group] : []),
    ],
    // each step with the Ring and the ship in it, as it plays (their
    // lights key its programs), then back as they were: the menu's Ring
    // keeps its pose
    stage: (work) => {
      const ring = t.backdrop.ring;
      const { follow } = ring;
      const offset = ring.offset.clone();
      const rotation = ring.object.rotation.clone();
      const scale = ring.object.scale.clone();
      const ship = t.player.group.visible;
      story.borrow();
      t.player.group.visible = shown;
      try {
        return work();
      } finally {
        t.player.group.visible = ship;
        story.giveBack();
        ring.follow = follow;
        ring.offset.copy(offset);
        ring.object.rotation.copy(rotation);
        ring.object.scale.copy(scale);
      }
    },
  };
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
  // the last image stands on the story's Wake and the beats at home in the
  // story's scene: built now if the queue has not got to the story (a
  // launch that tells none, the Crucible flown before the queue drained)
  readyStory(r);
  const first = !r.endingWarmed;
  r.endingWarmed = set;
  r.seeded(() => r.ending.warm(() => compileScene(r)));
  if (first) r.seeded(() => r.ending.warmHome(r.three.camera));
}

/**
 * The program variants the presets switch between, the current preset's
 * last (a material keeps the program of its last compile: the one the next
 * frame draws with): { shadows, surfaceMaps }. `maps` false: each in the
 * current surface maps (programs that do not follow them, prepare.js).
 */
export function presetVariants(q, maps = true) {
  const variants = new Map();
  [...Object.values(QUALITY_PRESETS), q].forEach((p) => {
    const shadows = p.shadows > 0;
    const surfaceMaps = maps ? p.surfaceMaps : q.surfaceMaps;
    const key = `${shadows}/${surfaceMaps}`;
    // set again: the current preset's moves to the end
    variants.delete(key);
    variants.set(key, { shadows, surfaceMaps });
  });
  return [...variants.values()];
}

// `compiled` (the warm-up's): only the drawables not compiled before in a
// variant as they are now. Walking the whole scene each step rebuilt every
// mesh's program key, 777 meshes 201 times: a second of the loading (28/11).
export function compileScene(r, compiled = null) {
  const q = r.quality.settings;
  // A throw halfway leaves the scene in the current preset all the same.
  try {
    presetVariants(q).forEach((v) => {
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
    r.seeded(() => {
      drawEndsToScreen(t);
      t.composer.render(0);
    });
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

// The chain's end steps (after the bloom: the impact pass, the plain output)
// drawn once to the screen as a preset without SMAA (Medium, Low) draws
// them: there they write the screen's colours, a program of their own, which
// the frame above (SMAA last) never builds. Without it the first step to
// such a preset linked it in the middle of a fight (Low to Medium, every run
// measured on 8/12; 100 ms the one time the shader cache was cold). Drawn
// before that frame, in the same task: its SMAA covers every pixel they
// wrote, so what the screen shows is that frame's, as before.
function drawEndsToScreen(t) {
  const { passes, readBuffer, writeBuffer } = t.composer;
  passes.slice(passes.indexOf(t.bloomPass) + 1).forEach((pass) => {
    if (pass === t.smaaPass) return;
    const { renderToScreen } = pass;
    pass.renderToScreen = true;
    try {
      pass.render(t.renderer, writeBuffer, readBuffer);
    } finally {
      pass.renderToScreen = renderToScreen;
    }
  });
}
