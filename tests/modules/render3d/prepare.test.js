import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  HIDDEN_LAYER,
  PREPARE,
  Preparer,
  ownStream,
} from '../../../src/modules/render3d/prepare.js';
import THREE from '../../../src/modules/render3d/three.js';

// the current one last (warmUp.js presetVariants)
const VARIANTS = [
  { shadows: false, surfaceMaps: true },
  { shadows: true, surfaceMaps: true },
];

// A clock the test moves: each build step and each compile takes 1 ms.
function clock() {
  let now = 0;
  vi.spyOn(performance, 'now').mockImplementation(() => now);
  return { tick: (ms) => (now += ms) };
}

// three's renderer as the preparer uses it, recording what it is asked;
// `parallel`: KHR_parallel_shader_compile, its compiles settled by hand.
function rendererDouble(time, { parallel = false } = {}) {
  const settle = [];
  const gl = {
    extensions: { has: () => parallel },
    shadowMap: { enabled: true, autoUpdate: true, needsUpdate: false },
    compiled: [],
    drawn: [],
    textures: [],
    setRenderTarget: vi.fn(),
    compile: vi.fn((root) => {
      time.tick(1);
      root.traverse((object) => gl.compiled.push(object));
    }),
    compileAsync: vi.fn((root) => {
      gl.compile(root);
      return new Promise((resolve) => settle.push(resolve));
    }),
    initTexture: vi.fn((texture) => gl.textures.push(texture)),
    render: vi.fn((scene, camera) => {
      // what a draw through `camera` would show: visible, on its layers
      scene.traverseVisible((object) => {
        if (object.isMesh && object.layers.test(camera.layers)) {
          gl.drawn.push(object);
        }
      });
    }),
  };
  return { gl, settle };
}

// A job: `meshes` meshes (the first with a map) built one a step (1 ms on
// `time`) into `scene`, hidden.
function spec(scene, meshes = 7, time = null) {
  const map = new THREE.DataTexture(new Uint8Array(4), 1, 1);
  return {
    id: 'test',
    scene,
    *build() {
      const group = new THREE.Group();
      group.visible = false;
      for (let i = 0; i < meshes; i += 1) {
        const material = new THREE.MeshBasicMaterial(i ? {} : { map });
        group.add(new THREE.Mesh(new THREE.BufferGeometry(), material));
        time?.tick(1);
        yield;
      }
      scene.add(group);
      return group;
    },
    objects: (group) => [group],
    onReady: vi.fn(),
  };
}

function preparerOn(gl, scene) {
  const setVariant = vi.fn();
  const preparer = new Preparer({
    THREE,
    renderer: gl,
    target: () => 'composer',
    scene,
    camera: new THREE.PerspectiveCamera(),
    variants: () => VARIANTS,
    setVariant,
  });
  return { preparer, setVariant };
}

describe('prepare: a piece of the world made ready in the background', () => {
  afterEach(() => vi.restoreAllMocks());

  it('advances a bounded step a frame, phase by phase, and reports ready', () => {
    const time = clock();
    const { gl } = rendererDouble(time);
    const scene = new THREE.Scene();
    const s = spec(scene, 7, time);
    const { preparer } = preparerOn(gl, scene);
    const job = preparer.prepare(s);
    const phases = [];
    let frames = 0;
    while (!preparer.isReady(job) && frames < 100) {
      const from = performance.now();
      preparer.step(5);
      frames += 1;
      phases.push(job.phase);
      // a frame's work ends within a step of the budget
      expect(performance.now() - from).toBeLessThanOrEqual(
        PREPARE.budgetMs + 1
      );
    }
    expect(preparer.isReady(job)).toBe(true);
    expect(frames).toBeGreaterThan(5);
    expect(phases).toContain('compile');
    expect(phases).toContain('upload');
    expect(s.onReady).toHaveBeenCalledTimes(1);
    expect(s.onReady).toHaveBeenCalledWith(job.thing);
    // every mesh compiled in each variant, its map uploaded, drawn once
    expect(gl.compiled).toHaveLength(7 * VARIANTS.length);
    expect(gl.textures).toHaveLength(1);
    expect(gl.drawn).toHaveLength(7);
    expect(preparer.jobs).toHaveLength(0);
  });

  it('gives no time to a frame that already ran long', () => {
    const time = clock();
    const { gl } = rendererDouble(time);
    const scene = new THREE.Scene();
    const { preparer } = preparerOn(gl, scene);
    const job = preparer.prepare(spec(scene));
    preparer.step(PREPARE.longMs);
    expect(job.iterator).toBe(null);
    preparer.step(PREPARE.longMs - 1);
    expect(job.iterator).not.toBe(null);
  });

  it('gives a job owed to the screen a growing turn of every frame, long ones too, once past its grace', () => {
    const time = clock();
    const { gl } = rendererDouble(time);
    const scene = new THREE.Scene();
    const { preparer } = preparerOn(gl, scene);
    const owed = preparer.prepare({ ...spec(scene, 400, time), owed: true });
    const other = preparer.prepare(spec(scene, 400, time));
    const turn = () => {
      const from = performance.now();
      preparer.step(PREPARE.longMs);
      return performance.now() - from;
    };
    // within its grace it waits as any job: no time on a long frame
    expect(turn()).toBe(0);
    time.tick(PREPARE.owedGraceMs);
    expect(turn()).toBe(PREPARE.budgetMs);
    // a second later (the turns' own ms on top): owedRampMs more, to a step
    time.tick(1000);
    const grown = turn() - PREPARE.budgetMs - PREPARE.owedRampMs;
    expect(grown).toBeGreaterThanOrEqual(0);
    expect(grown).toBeLessThanOrEqual(1);
    time.tick(60000);
    expect(turn()).toBe(PREPARE.owedMaxMs);
    expect(owed.phase).toBe('build');
    // the rest keeps the long frame's rule
    expect(other.iterator).toBe(null);
  });

  it('compiles a little at a time without parallel compiling, the current variant last', () => {
    const time = clock();
    const { gl } = rendererDouble(time);
    const scene = new THREE.Scene();
    const { preparer, setVariant } = preparerOn(gl, scene);
    const job = preparer.prepare(spec(scene));
    while (['build', 'compile'].includes(job.phase)) preparer.step(0);
    gl.compile.mock.calls.forEach(([root]) => {
      let n = 0;
      root.traverse(() => (n += 1));
      expect(n).toBeLessThanOrEqual(PREPARE.compileChunkBlocking);
    });
    // each compile in a variant, then the current one back; into the
    // target the frames draw into
    const set = setVariant.mock.calls.map(([v]) => v);
    expect(set.filter(Boolean)[0]).toBe(VARIANTS[0]);
    expect(set.filter(Boolean).at(-1)).toBe(VARIANTS[1]);
    expect(set.at(-1)).toBe(null);
    expect(gl.setRenderTarget).toHaveBeenCalledWith('composer');
  });

  it('waits for the driver with parallel compiling, then goes on', async () => {
    const time = clock();
    const { gl, settle } = rendererDouble(time, { parallel: true });
    const scene = new THREE.Scene();
    const { preparer } = preparerOn(gl, scene);
    const job = preparer.prepare(spec(scene));
    for (let i = 0; i < 20; i += 1) preparer.step(0);
    expect(job.phase).toBe('compile');
    expect(gl.compileAsync).toHaveBeenCalled();
    // a variant at a time
    for (let i = 0; i < VARIANTS.length; i += 1) {
      settle.splice(0).forEach((resolve) => resolve());
      await Promise.resolve();
      await Promise.resolve();
      preparer.step(0);
    }
    expect(job.phase).not.toBe('compile');
  });

  it('with parallel compiling waits for a variant before it starts the next', async () => {
    const time = clock();
    const { gl, settle } = rendererDouble(time, { parallel: true });
    const scene = new THREE.Scene();
    const { preparer, setVariant } = preparerOn(gl, scene);
    const job = preparer.prepare(spec(scene));
    for (let i = 0; i < 20; i += 1) preparer.step(0);
    // three's compileAsync watches each material's current program, which
    // the next variant's compile would replace
    const started = () => setVariant.mock.calls.map(([v]) => v).filter(Boolean);
    expect(new Set(started())).toEqual(new Set([VARIANTS[0]]));
    settle.splice(0).forEach((resolve) => resolve());
    await Promise.resolve();
    await Promise.resolve();
    preparer.step(0);
    expect(started().at(-1)).toBe(VARIANTS[1]);
    expect(job.phase).toBe('compile');
  });

  it('a compile that fails does not hold the queue', async () => {
    const time = clock();
    const { gl } = rendererDouble(time, { parallel: true });
    gl.compileAsync.mockImplementation(() => {
      const failed = Promise.reject(new Error('lost context'));
      failed.catch(() => {});
      return failed;
    });
    const scene = new THREE.Scene();
    const { preparer } = preparerOn(gl, scene);
    const job = preparer.prepare(spec(scene));
    for (let i = 0; i < 40 && job.phase !== 'ready'; i += 1) {
      preparer.step(0);
      await new Promise((resolve) => queueMicrotask(resolve));
      await new Promise((resolve) => queueMicrotask(resolve));
    }
    expect(job.pending).toBe(0);
    expect(job.phase).not.toBe('compile');
  });

  it('finishes at once when the thing is needed before it is ready', () => {
    const time = clock();
    const { gl } = rendererDouble(time, { parallel: true });
    const scene = new THREE.Scene();
    const { preparer } = preparerOn(gl, scene);
    const s = spec(scene);
    const job = preparer.prepare(s);
    preparer.step(0);
    const thing = preparer.finish(job);
    expect(preparer.isReady(job)).toBe(true);
    expect(thing).toBe(job.thing);
    expect(s.onReady).toHaveBeenCalledTimes(1);
    expect(gl.drawn).toHaveLength(7);
    expect(preparer.jobs).toHaveLength(0);
  });

  it('uploads by a hidden draw: only its meshes, with the lights, everything put back', () => {
    const time = clock();
    const { gl } = rendererDouble(time);
    const scene = new THREE.Scene();
    const key = new THREE.DirectionalLight();
    key.castShadow = true;
    const other = new THREE.Mesh(
      new THREE.BufferGeometry(),
      new THREE.MeshBasicMaterial()
    );
    scene.add(key, other);
    const { preparer } = preparerOn(gl, scene);
    const job = preparer.prepare(spec(scene, 2));
    preparer.finish(job);
    expect(gl.drawn).not.toContain(other);
    expect(gl.drawn).toHaveLength(2);
    expect(key.layers.isEnabled(HIDDEN_LAYER)).toBe(true);
    expect(key.shadow.camera.layers.mask).toBe(1);
    job.thing.traverse((object) => {
      if (!object.isMesh) return;
      expect(object.layers.mask).toBe(1);
      expect(object.frustumCulled).toBe(true);
    });
    expect(job.thing.visible).toBe(false);
    // no caster drawn: the frame's shadow map is left as it is
    expect(gl.shadowMap.autoUpdate).toBe(true);
  });

  it("sets the scene's lights up as they are now before a hidden draw", () => {
    const time = clock();
    const { gl } = rendererDouble(time);
    const scene = new THREE.Scene();
    const { preparer } = preparerOn(gl, scene);
    // the compile phase ends on a variant that is not the current one; the
    // shadow pass keys depth programs on the lights last set up
    const order = [];
    gl.compile.mockImplementation((root, camera, target) => {
      let count = 0;
      root.traverse(() => (count += 1));
      order.push(count ? 'compile' : target === scene && 'lights');
    });
    gl.render.mockImplementation(() => order.push('draw'));
    preparer.finish(preparer.prepare(spec(scene, 2)));
    expect(order.slice(-2)).toEqual(['lights', 'draw']);
  });

  it("leaves no variant's lights set up for the next frame", () => {
    const time = clock();
    const { gl } = rendererDouble(time);
    const scene = new THREE.Scene();
    const { preparer, setVariant } = preparerOn(gl, scene);
    // the shadow pass keys its depth programs on the lights last set up,
    // before the frame sets its own: a variant's would link a twin
    let on = 'current';
    let lights = 'current';
    setVariant.mockImplementation((variant) => {
      on = variant && variant !== VARIANTS.at(-1) ? 'other' : 'current';
    });
    const compile = gl.compile.getMockImplementation();
    gl.compile.mockImplementation((...args) => {
      lights = on;
      compile(...args);
    });
    const job = preparer.prepare(spec(scene));
    while (job.phase !== 'ready') {
      preparer.step(0);
      expect(lights).toBe('current');
    }
  });

  it('builds a dropped job no further', () => {
    const time = clock();
    const { gl } = rendererDouble(time);
    const scene = new THREE.Scene();
    const { preparer } = preparerOn(gl, scene);
    const job = preparer.prepare(spec(scene));
    preparer.drop(job);
    preparer.step(0);
    expect(job.iterator).toBe(null);
    expect(preparer.jobs).toHaveLength(0);
  });

  it('waits out a lost context, then compiles again what a job had made', () => {
    const time = clock();
    const { gl } = rendererDouble(time);
    let lost = false;
    gl.getContext = () => ({ isContextLost: () => lost });
    const scene = new THREE.Scene();
    const { preparer } = preparerOn(gl, scene);
    const job = preparer.prepare(spec(scene, 3));
    // a phase a call
    while (job.phase !== 'upload') preparer.slice(job, 1000);
    const made = gl.compiled.length;
    lost = true;
    for (let i = 0; i < 20; i += 1) preparer.step(0);
    expect(job.phase).toBe('upload');
    lost = false;
    preparer.restart();
    expect(job.phase).toBe('compile');
    while (!preparer.isReady(job)) preparer.step(0);
    // every mesh compiled once more in each variant, built once
    expect(gl.compiled.length - made).toBe(made);
  });

  it('gives each build its own stream, whatever was drawn before', () => {
    // three names what it makes from Math.random: the stream's draws
    const uuid = () => new THREE.Group().uuid;
    const first = ownStream('place:debris-wake')(uuid);
    ownStream('place:salvage-lanes')(uuid);
    expect(ownStream('place:debris-wake')(uuid)).toBe(first);
    expect(ownStream('place:prime-gate')(uuid)).not.toBe(first);
  });
});
