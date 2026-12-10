// A piece of the 3D world made ready in the background (PLAN.md front 6):
// built in slices, its programs compiled without blocking, its textures and
// buffers uploaded, a little each frame from the game's own frame
// (Renderer3D), so nothing compiles or uploads in a visible burst when it
// first shows. Compiling in the middle of play once froze a frame for
// 150 ms (warmUp.js); here every phase is cut into steps that fit a small
// budget, and a frame that already ran long gets none of it.
//
// A job: `build()` a generator whose return value is the thing (each
// `yield` a place it may pause), `objects(thing)` the roots to make ready
// (in `scene` once built: the hidden draws need its lights), `scene` and
// `camera` it will be drawn with (the preparer's own by default), `maps`
// whether its programs follow the surface maps switch, `seeded` the
// Math.random stream it is built in (its own by default: ownStream),
// `stage(work)` (optional) runs each step of it with the scene set as it
// will be drawn and puts it back (the story's, with the Ring and the ship
// it borrows: their lights count), `owed` (optional) whether it is owed to
// what the screen shows now (step), and `onReady(thing)`. Phases, in order:
// build, compile (each program variant the presets can switch to, one at a
// time, the current last), textures (one a frame),
// upload (a hidden draw of a few meshes into a tiny target), ready.

import RandomService from '../../core/RandomService.js';
import { IS_DEV } from '../../core/env.js';
import { createSeeded } from '../../core/seededMathRandom.js';
import { publishPrepareStep } from '../../utils/PerformanceMonitor.js';

// proposta 30/11: the work a frame may take (ms), and the frame that gets
// none (its own draw took this long already: a fight wants the time more
// than the next place does). The rest is how much one step does: objects
// compiled at once (a few without parallel compiling, where each one
// links on the main thread at its first draw), textures uploaded, meshes
// drawn hidden. A job owed to the screen (a set shown plain) still
// unready after owedGraceMs gets a turn of its own on every frame, a long
// one too, which grows owedRampMs a second up to owedMaxMs: on a machine
// three times slower or more its work outgrows a 3 ms share (a 6x slower
// CPU left one set plain over a minute), and what shows plain must take its
// light in bounded time. A faster machine finishes it inside the grace and
// never pays the turn.
export const PREPARE = Object.freeze({
  budgetMs: 3,
  longMs: 12,
  owedGraceMs: 10000,
  owedRampMs: 4,
  owedMaxMs: 14,
  compileChunk: 24,
  compileChunkBlocking: 2,
  texturesPerFrame: 1,
  uploadChunk: 3,
});

// The layer the hidden draws see: the job's meshes and the scene's lights,
// nothing else of the scene.
export const HIDDEN_LAYER = 31;

const PHASES = ['build', 'compile', 'textures', 'upload', 'ready'];

/**
 * A Math.random stream of its own for a build named `id`, from a fixed hash
 * of the name (never a fork of a stream whose position depends on what was
 * built before it): what loaded earlier never changes what is built now.
 * As seededMathRandom's `seeded(fn)`.
 */
export function ownStream(id) {
  const random = new RandomService(`prepare:${id}`);
  return createSeeded(() => random.float());
}

// The drawables of `roots` (what renderer.compile prepares a program for),
// each once (a root may lie under another).
function drawablesOf(roots) {
  const found = new Set();
  roots.forEach((root) =>
    root.traverse((object) => {
      if (
        object.material &&
        (object.isMesh || object.isPoints || object.isLine || object.isSprite)
      ) {
        found.add(object);
      }
    })
  );
  return [...found];
}

// What renderer.compile walks: only `list` (lights come from the target
// scene).
function only(list) {
  return {
    traverse: (visit) => list.forEach(visit),
    traverseVisible() {},
  };
}

// The textures `objects` draw with, the scene's sky (envMap) apart: it is
// the scene's, uploaded already.
function texturesOf(objects) {
  const found = new Set();
  const take = (value) => value?.isTexture && found.add(value);
  objects.forEach((object) =>
    [object.material].flat().forEach((material) => {
      Object.entries(material).forEach(([key, value]) => {
        if (key !== 'envMap') take(value);
      });
      Object.values(material.uniforms ?? {}).forEach((uniform) =>
        take(uniform?.value)
      );
    })
  );
  return [...found];
}

export class Preparer {
  /**
   * `renderer` (three's), `target()` the render target the frames draw
   * into (programs are keyed on it), `scene` and `camera` a job's by
   * default, `variants(maps)` the program variants the presets switch
   * between ({ shadows, surfaceMaps }, the current last; `maps` false:
   * the current surface maps in each), `setVariant(variant)` puts one on
   * (null: the current back), `canvas` the one its dev reading is published
   * on (publishPrepareStep: none in the tests).
   */
  constructor({
    THREE,
    renderer,
    target,
    scene,
    camera,
    variants,
    setVariant,
    canvas,
  }) {
    this.THREE = THREE;
    this.renderer = renderer;
    this.target = target;
    this.scene = scene;
    this.camera = camera;
    this.variants = variants;
    this.setVariant = setVariant;
    this.canvas = canvas;
    this.jobs = [];
    this.tiny = null;
    this.eye = null;
  }

  /** Starts `spec` (see above) in the background; returns its job. */
  prepare(spec) {
    const job = {
      spec,
      id: spec.id,
      phase: 'build',
      seeded: spec.seeded ?? ownStream(spec.id),
      scene: spec.scene ?? this.scene,
      camera: spec.camera ?? this.camera,
      iterator: null,
      thing: null,
      objects: [],
      variants: [],
      at: 0,
      pending: 0,
      textures: [],
      since: performance.now(),
    };
    this.jobs.push(job);
    return job;
  }

  /** Whether `job` is ready to show. */
  isReady(job) {
    return job.phase === 'ready';
  }

  /**
   * The frame's turn (Renderer3D, after the frame is drawn): about
   * PREPARE.budgetMs of the jobs' work, in the order they came; none when
   * this frame took `frameMs` ≥ PREPARE.longMs. Before it, the turn of an
   * owed job past its grace (see PREPARE).
   */
  step(frameMs = 0) {
    // a lost context takes nothing: a job would end ready, nothing made
    if (this.renderer.getContext?.().isContextLost()) return;
    this.owe();
    if (frameMs >= PREPARE.longMs || this.jobs.length === 0) return;
    const until = performance.now() + PREPARE.budgetMs;
    for (let i = 0; i < this.jobs.length && performance.now() < until; ) {
      const job = this.jobs[i];
      this.advance(job, until);
      if (job.phase === 'ready') this.jobs.splice(i, 1);
      else i += 1;
    }
  }

  // Each owed job past PREPARE.owedGraceMs on, PREPARE.budgetMs and
  // owedRampMs more each second after it, up to owedMaxMs.
  owe() {
    for (let i = 0; i < this.jobs.length; ) {
      const job = this.jobs[i];
      const now = performance.now();
      const late = now - job.since - PREPARE.owedGraceMs;
      if (job.spec.owed && late >= 0) {
        const ms = PREPARE.budgetMs + (late / 1000) * PREPARE.owedRampMs;
        this.advance(job, now + Math.min(ms, PREPARE.owedMaxMs));
        if (job.phase === 'ready') {
          this.jobs.splice(i, 1);
          continue;
        }
      }
      i += 1;
    }
  }

  /**
   * Every phase left of `job` at once: for the thing needed before it is
   * ready (a held frame under a transition). Returns its thing.
   */
  finish(job) {
    if (job.phase !== 'ready' && job.phase !== 'dropped') {
      this.advance(job, Infinity, true);
    }
    this.leave(job);
    return job.thing;
  }

  /**
   * One phase of `job` at once, its build about `ms` of it: the loading
   * cover's step (warmUp.js), whose bar repaints between calls. True once
   * ready.
   */
  slice(job, ms) {
    if (job.phase === 'ready' || job.phase === 'dropped') return true;
    const until = performance.now() + ms;
    this.advance(job, until, job.phase !== 'build', true);
    if (job.phase === 'ready') this.leave(job);
    return job.phase === 'ready';
  }

  /** Every job left at once, in order (a held frame), those a job's end
   * starts too. */
  drain() {
    while (this.jobs.length) this.finish(this.jobs[0]);
  }

  /** `jobs` (those still waiting) to the front, in that order. */
  first(jobs) {
    const front = jobs.filter((job) => this.jobs.includes(job));
    this.jobs = [...front, ...this.jobs.filter((job) => !front.includes(job))];
  }

  /**
   * Whether programs compile off the main thread here
   * (KHR_parallel_shader_compile): without it each one links on the main
   * thread when it is compiled or first drawn.
   */
  get parallel() {
    return Boolean(
      this.renderer.extensions?.has('KHR_parallel_shader_compile')
    );
  }

  /**
   * The graphics context came back (warmUp.js rewarm): what the jobs under
   * way had compiled, uploaded and drawn is gone, so each past its build
   * compiles again. A compile the driver held settles once the context is
   * back (three's new state no longer knows its program), so `pending`
   * comes down on its own.
   */
  restart() {
    this.jobs.forEach((job) => {
      if (job.phase === 'build') return;
      job.phase = 'compile';
      job.at = 0;
    });
  }

  /** `job` is no longer wanted: nothing more is done for it. */
  drop(job) {
    this.leave(job);
    job.phase = 'dropped';
  }

  leave(job) {
    const i = this.jobs.indexOf(job);
    if (i >= 0) this.jobs.splice(i, 1);
  }

  // `job` on until `until` (performance.now) or a wait on the compiler;
  // `now` runs everything, blocking; `once` one phase only.
  advance(job, until, now = false, once = false) {
    while (job.phase !== 'ready') {
      const phase = job.phase;
      const work = () => this[phase](job, until, now);
      const from = IS_DEV ? performance.now() : 0;
      const done = job.seeded(() =>
        job.spec.stage ? job.spec.stage(work) : work()
      );
      // dev: what a real machine's long frame spent here (npm run sonda)
      if (IS_DEV && this.canvas) {
        publishPrepareStep(this.canvas, {
          ms: performance.now() - from,
          job: job.id,
          phase,
          held: now,
        });
      }
      if (done) {
        job.phase = PHASES[PHASES.indexOf(phase) + 1];
        job.at = 0;
        if (job.phase === 'ready') job.spec.onReady?.(job.thing);
      }
      if (once || (!now && (!done || performance.now() >= until))) return;
    }
  }

  build(job, until, now) {
    job.iterator ??= job.spec.build();
    do {
      const step = job.iterator.next();
      if (step.done) {
        job.thing = step.value;
        job.objects = drawablesOf(job.spec.objects(job.thing));
        job.variants = this.variants(Boolean(job.spec.maps));
        return true;
      }
    } while (now || performance.now() < until);
    return false;
  }

  // A chunk of the objects in one variant a step, the current variant
  // last. With parallel compiling the driver builds them off the main
  // thread (compileAsync) and the phase ends once every one is ready;
  // without it a program links at its first draw (the hidden draws below),
  // so the chunks are small. A variant is waited for before the next
  // starts: three's compileAsync watches each material's current program,
  // which the next variant's compile replaces, so a light variant started
  // on top would report a heavy one ready while the driver still builds it
  // (the hidden draw then links it on the main thread, the freeze this
  // exists to avoid). The current variant last, so the hidden draws find
  // every material on the program they draw with.
  compile(job, until, now) {
    const { renderer } = this;
    const parallel = !now && this.parallel;
    const size = now
      ? Infinity
      : parallel
        ? PREPARE.compileChunk
        : PREPARE.compileChunkBlocking;
    const { objects, variants } = job;
    while (job.at < objects.length * variants.length) {
      const variant = variants[Math.floor(job.at / objects.length)];
      const from = job.at % objects.length;
      if (parallel && from === 0 && job.pending > 0) return false;
      const chunk = objects.slice(from, from + size);
      job.at += chunk.length;
      this.setVariant(variant);
      renderer.setRenderTarget(this.target());
      try {
        if (parallel) {
          const built = renderer.compileAsync(
            only(chunk),
            job.camera,
            job.scene
          );
          job.pending += 1;
          // settled either way: a compile that failed must not hold the queue
          const settled = () => (job.pending -= 1);
          built.then(settled, settled);
        } else renderer.compile(only(chunk), job.camera, job.scene);
      } finally {
        this.setVariant(null);
        // the frames' shadow pass keys its depth programs on the lights
        // last set up (before the frame sets its own up): a variant's must
        // not outlive its compile, or the next frame links a caster's depth
        // program again, keyed on no shadow-casting light
        if (variant !== variants.at(-1)) this.setUp(job, job.camera);
        renderer.setRenderTarget(null);
      }
      if (!now && performance.now() >= until) return false;
    }
    // at once: a program still building finishes at its first draw
    return now || job.pending === 0;
  }

  textures(job, until, now) {
    if (job.at === 0) job.textures = texturesOf(job.objects);
    const count = now ? Infinity : PREPARE.texturesPerFrame;
    for (let n = 0; n < count && job.at < job.textures.length; n += 1) {
      this.renderer.initTexture(job.textures[job.at]);
      job.at += 1;
    }
    return job.at >= job.textures.length;
  }

  upload(job, until, now) {
    const meshes = job.objects;
    const size = now ? Infinity : PREPARE.uploadChunk;
    const chunk = meshes.slice(job.at, job.at + size);
    job.at += chunk.length;
    if (chunk.length) this.drawHidden(job, chunk);
    return job.at >= meshes.length;
  }

  /**
   * The lights of `job`'s scene set up as they are now, seen by `camera`:
   * the shadow pass keys its depth programs on the lights the scene's last
   * render or compile set up, and a compile in a variant that is not the
   * current one leaves them set up its way.
   */
  setUp(job, camera) {
    this.renderer.compile(only([]), camera, job.scene);
  }

  /**
   * `meshes` drawn once into a tiny target, unculled and shown for the
   * draw, in the job's scene with its lights (so each program is the one
   * the frame will use, the light count included) and nothing else of it:
   * their buffers upload, each program links, and a mesh that casts a
   * shadow builds its depth program in the key's shadow pass. Everything
   * changed is put back.
   */
  drawHidden(job, meshes) {
    const { THREE, renderer } = this;
    this.tiny ??= new THREE.WebGLRenderTarget(4, 4);
    this.eye ??= new THREE.PerspectiveCamera();
    const eye = this.eye.copy(job.camera);
    eye.layers.set(HIDDEN_LAYER);
    const saved = [];
    const keep = (object, field, value) => {
      saved.push(object, field, object[field]);
      object[field] = value;
    };
    let casts = false;
    meshes.forEach((mesh) => {
      keep(mesh.layers, 'mask', 0);
      mesh.layers.set(HIDDEN_LAYER);
      keep(mesh, 'frustumCulled', false);
      casts ||= mesh.castShadow;
      for (let up = mesh; up; up = up.parent) {
        if (!up.visible) keep(up, 'visible', true);
      }
    });
    job.scene.traverse((object) => {
      if (!object.isLight) return;
      object.layers.enable(HIDDEN_LAYER);
      if (object.castShadow && object.shadow) {
        keep(object.shadow.camera.layers, 'mask', 0);
        object.shadow.camera.layers.set(HIDDEN_LAYER);
      }
    });
    // no caster here: the shadow maps keep what the frame drew
    if (!casts) {
      keep(renderer.shadowMap, 'autoUpdate', false);
      keep(renderer.shadowMap, 'needsUpdate', false);
    }
    try {
      renderer.setRenderTarget(this.tiny);
      // set up as the scene is now (setUp), or a caster's depth program is
      // built for lights no frame draws with (a Warden's linked again at its
      // entrance)
      this.setUp(job, eye);
      renderer.render(job.scene, eye);
    } finally {
      for (let i = saved.length - 3; i >= 0; i -= 3) {
        saved[i][saved[i + 1]] = saved[i + 2];
      }
      renderer.setRenderTarget(null);
    }
  }
}
