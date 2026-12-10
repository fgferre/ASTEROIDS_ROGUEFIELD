import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AFFIX_IDS } from '../../../src/data/enemies/affixes.js';
import { ALL_HULLS } from '../../../src/data/shipModels.js';
import { QUALITY_PRESETS } from '../../../src/core/qualityPresets.js';
import { runModeFor } from '../../../src/core/runMode.js';
import { enemiesFor } from '../../../src/data/layers.js';
import { SECTORS } from '../../../src/data/sectors.js';
import PlayerSystem from '../../../src/modules/PlayerSystem.js';
import Renderer3D from '../../../src/modules/render3d/Renderer3D.js';
import {
  CapsuleBatch,
  PointBatch,
  RibbonBatch,
} from '../../../src/modules/render3d/batches.js';
import {
  EnemyMirror,
  KNOWN_KINDS,
  VARIANT_LOOKS,
  VIEW_KINDS,
} from '../../../src/modules/render3d/enemyMirror.js';
import { kindJob } from '../../../src/modules/render3d/enemyWarm.js';
import { INSTANCED_KINDS } from '../../../src/modules/render3d/instancedMachines.js';
import {
  launchMode,
  sectorKinds,
} from '../../../src/modules/render3d/launchNeeds.js';
import { PlaceSets } from '../../../src/modules/render3d/places/placeSets.js';
import { PlayerMirror } from '../../../src/modules/render3d/playerMirror.js';
import {
  compileScene,
  createPreparer,
  warmEnding,
  watchRestore,
} from '../../../src/modules/render3d/warmUp.js';
import { createEventBusMock } from '../../__helpers__/mocks.js';
import { createCanvasDocumentStub } from '../../__helpers__/stubs.js';
import {
  cleanupGlobalState,
  setupGlobalMocks,
} from '../../__helpers__/setup.js';
import THREE from '../../../src/modules/render3d/three.js';

const seeded = (fn) => fn();

// Renderer3D with its WebGL side swapped for a recorder: every material a
// compile sees is remembered. `parallel`: the driver compiles off the main
// thread (KHR_parallel_shader_compile).
function warmable({ parallel = false } = {}) {
  const eventBus = createEventBusMock();
  const player = new PlayerSystem({
    eventBus: createEventBusMock(),
    input: { takeStepFrame: () => ({}) },
  });
  const renderer = new Renderer3D({
    eventBus,
    player,
    'three-stream': { seeded },
  });
  const scene = new THREE.Scene();
  const compiled = new Set();
  const batches = [
    new RibbonBatch(THREE, 16).object,
    new CapsuleBatch(THREE, 16).mesh,
    new PointBatch(THREE, 16).object,
  ];
  scene.add(...batches);
  // a pass records whether it drew to the screen (renderToScreen)
  const pass = () => {
    const made = { enabled: false, renderToScreen: false, toScreen: [] };
    made.render = vi.fn(() => made.toScreen.push(made.renderToScreen));
    return made;
  };
  // the passes and the bloom as the preset sets them (syncPasses)
  const bloomPass = { ...pass(), nMips: QUALITY_PRESETS.ultra.bloomMips };
  const impactPass = pass();
  const outputPass = pass();
  const smaaPass = pass();
  const variants = [];
  const shadowMap = { enabled: true };
  const compile = (root) => {
    variants.push(`${shadowMap.enabled}/${renderer.three.player.surfaceMaps}`);
    root.traverse((object) => object.material && compiled.add(object.material));
  };
  renderer.three = {
    THREE,
    scene,
    overlay: new THREE.Scene(),
    camera: new THREE.PerspectiveCamera(),
    key: { castShadow: true },
    renderer: {
      shadowMap,
      extensions: { has: () => parallel },
      setRenderTarget: vi.fn(),
      compile,
      compileAsync: (root) => {
        compile(root);
        return Promise.resolve();
      },
      initTexture: vi.fn(),
      render: vi.fn(),
    },
    composer: {
      readBuffer: {},
      writeBuffer: {},
      render: vi.fn(),
      passes: [{}, {}, bloomPass, impactPass, outputPass, smaaPass],
    },
    renderPass: {},
    overlayPass: {},
    bloomPass,
    smaaPass,
    impactPass,
    biomes: { targets: {} },
    bloomUrl: true,
    enemies: new EnemyMirror(THREE, scene, seeded, null),
    player: new PlayerMirror(THREE, scene, seeded),
    backdrop: {
      places: new PlaceSets(THREE, scene, new THREE.Color()),
      ring: { object: new THREE.Group(), offset: new THREE.Vector3() },
    },
  };
  renderer.preparer = createPreparer(renderer, renderer.three);
  renderer.three.backdrop.places.prepareWith(renderer.preparer);
  // The story, untold here: its freighter is built in slices.
  const story = {
    built: false,
    building: null,
    scene: new THREE.Scene(),
    slices: 0,
    // the Ring and the ship stand in it while it plays
    borrow: vi.fn(),
    giveBack: vi.fn(),
    *buildSteps() {
      for (; story.slices < 3; story.slices += 1) yield;
      story.scene.add(new THREE.Mesh(undefined, new THREE.MeshBasicMaterial()));
      story.built = true;
    },
  };
  renderer.story = story;
  // The ending waits for the way to the Crucible.
  renderer.ending = { warm: vi.fn(), warmHome: vi.fn() };
  return { renderer, compiled, batches, variants, eventBus };
}

// The loading cover's warm-up, to its end; its progress values.
async function cover(renderer) {
  vi.useFakeTimers();
  const progress = [];
  const done = renderer.warmUp((value) => progress.push(value));
  await vi.runAllTimersAsync();
  await done;
  vi.useRealTimers();
  return progress;
}

// What the first sector of the launch a menu offers by default shows
// (Renderer3D.offered null, in the campaign's place: a Descent's).
const OFFERED = (() => {
  const { common, bosses } = sectorKinds(launchMode('campaign', null));
  return [...common, ...bosses].sort();
})();

// The kinds pooled ready for a spawn.
const pooled = (enemies) =>
  [...enemies.pools.keys()].filter((kind) => enemies.pools.get(kind).length);

describe('Renderer3D.warmUp', () => {
  beforeEach(() => {
    setupGlobalMocks();
    // the affix badges and the hull liveries bake into canvases
    vi.stubGlobal('document', createCanvasDocumentStub());
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    cleanupGlobalState();
  });

  it("under the cover builds the hulls, the launch's place and what its first sector shows, and queues the rest", async () => {
    const { renderer } = warmable({ parallel: true });
    const { enemies, player } = renderer.three;
    const rebuild = vi.spyOn(player, 'rebuild');
    const progress = await cover(renderer);
    expect(rebuild.mock.calls.map(([, hull]) => hull.id)).toEqual(
      ALL_HULLS.map((hull) => hull.id)
    );
    // a launch pressed the moment the menu shows finds its enemies ready
    expect(pooled(enemies).sort()).toEqual(OFFERED);
    // no campaign launch offered: the story waits in the queue
    expect(renderer.story.built).toBe(false);
    expect(progress.at(-1)).toBe(1);
    progress.forEach((value, i) =>
      expect(value).toBeGreaterThan(i ? progress[i - 1] : 0)
    );
    const ids = renderer.preparer.jobs.map((job) => job.id);
    expect(ids.sort()).toEqual(
      [
        ...VIEW_KINDS.filter((kind) => !OFFERED.includes(kind)).map(
          (kind) => `enemy:${kind}`
        ),
        'story',
        'story:ship-out',
      ].sort()
    );
  });

  it("makes the story ready under the cover when the menu's launch tells it", async () => {
    const { renderer } = warmable({ parallel: true });
    // a campaign launch (a new pilot's Quick Launch) tells the story
    renderer.offerSector('salvage-lanes');
    await cover(renderer);
    expect(renderer.story.built).toBe(true);
    const ids = renderer.preparer.jobs.map((job) => job.id);
    expect(ids).not.toContain('story');
    expect(ids).not.toContain('story:ship-out');
  });

  it('without parallel compiling makes the whole queue ready under the cover', async () => {
    const { renderer } = warmable({ parallel: false });
    await cover(renderer);
    expect(renderer.preparer.jobs).toHaveLength(0);
    expect(renderer.story.built).toBe(true);
    expect(pooled(renderer.three.enemies).sort()).toEqual(
      [...VIEW_KINDS].sort()
    );
  });

  it('compiles every view kind, look, hull and burn by the time the queue has drained, then pools the views', async () => {
    const { renderer, compiled, batches } = warmable();
    const { enemies, scene, composer } = renderer.three;
    const create = vi.spyOn(enemies, 'create');
    const bind = vi.spyOn(enemies, 'bind');
    await cover(renderer);
    renderer.preparer.drain();
    expect(renderer.preparer.jobs).toHaveLength(0);
    expect(renderer.story.built).toBe(true);
    expect(renderer.story.borrow).toHaveBeenCalled();
    expect(renderer.story.giveBack).toHaveBeenCalledTimes(
      renderer.story.borrow.mock.calls.length
    );
    expect(renderer.ending.warm).not.toHaveBeenCalled();
    expect(renderer.ending.warmHome).not.toHaveBeenCalled();

    const kinds = create.mock.calls.map(([kind]) => kind);
    for (const kind of [...KNOWN_KINDS, 'boss-choir', 'boss-null']) {
      expect(kinds, kind).toContain(kind);
    }
    const variants = bind.mock.calls
      .filter(([view]) => view.kind === 'asteroid')
      .map(([, enemy]) => enemy.variant);
    expect(variants.sort()).toEqual(Object.keys(VARIANT_LOOKS).sort());

    // every material the scene holds, and every dissolve twin, was compiled
    scene.traverse((object) => {
      if (object.material) expect(compiled.has(object.material)).toBe(true);
    });
    renderer.story.scene.traverse((object) => {
      if (object.material) expect(compiled.has(object.material)).toBe(true);
    });
    batches.forEach((batch) => expect(compiled.has(batch.material)).toBe(true));
    // the instanced rocks' shared materials, the rim and glow batches
    // the affix badges, baked before the first Elite shows them
    expect(Object.keys(enemies.badges).sort()).toEqual([...AFFIX_IDS].sort());
    // and their sprite program, built here: the first Elite draws no new one
    const badgeSprites = [];
    scene.traverse((object) => object.isSprite && badgeSprites.push(object));
    expect(badgeSprites.length).toBeGreaterThan(0);
    badgeSprites.forEach((sprite) =>
      expect(compiled.has(sprite.material)).toBe(true)
    );
    expect(
      badgeSprites.some((sprite) =>
        Object.values(enemies.badges).includes(sprite.material)
      )
    ).toBe(true);
    Object.values(enemies.rockFamilies).forEach((material) =>
      expect(compiled.has(material)).toBe(true)
    );
    expect(compiled.has(enemies.rimBatch.object.material)).toBe(true);
    expect(compiled.has(enemies.glows.mesh.material)).toBe(true);
    // the bosses' danger looks, worn only on a first attack: a beam, a zone
    const looks = [...compiled].filter((material) => material.uniforms?.uWarn);
    expect(looks.some((material) => material.uniforms.uFront)).toBe(true);
    expect(looks.some((material) => material.uniforms.uStyle)).toBe(true);
    // the Bulwark's plate as broken, and burning broken
    expect(compiled.has(enemies.kit.darkMaterial)).toBe(true);
    const burntDark = [...enemies.pools.get('bulwark')].some((view) =>
      view.dissolve?.twins.has(enemies.kit.darkMaterial)
    );
    expect(burntDark).toBe(true);
    let twins = 0;
    enemies.pools.forEach((pool) =>
      pool.forEach((view) => {
        expect(view.object.visible).toBe(false);
        view.dissolve?.twins.forEach((twin) => {
          twins += 1;
          expect(compiled.has(twin)).toBe(true);
        });
      })
    );
    expect(twins).toBeGreaterThan(0);
    // the stand-ins the twins compiled on are gone, the looks out of the scene
    scene.traverse((object) =>
      expect(object.material?.dissolveKey).toBeUndefined()
    );
    expect(enemies.views.size).toBe(0);
    expect(enemies.dissolve.count).toBe(0);
    expect(composer.render).toHaveBeenCalledTimes(1);
  });

  it("builds only the place of the menu's launch, and keeps the shared place programs compiled", async () => {
    const { renderer, compiled } = warmable();
    const { places } = renderer.three.backdrop;
    // Quick Launch's sector (app.js): its journey leaves from the Debris Wake
    renderer.offerSector('salvage-lanes');
    await cover(renderer);
    expect([...places.built.keys()]).toEqual(['salvage-lanes']);
    // shown plain at once, baked under the cover (bakeLater, coverJobs)
    expect(places.baking.size).toBe(0);
    // the journey's other end waits for its turn in the background, first
    expect([...places.making.keys()]).toEqual(['debris-wake']);
    expect(renderer.preparer.jobs[0]).toBe(places.making.get('debris-wake'));
    places.anchors.materials.forEach((material) =>
      expect(compiled.has(material)).toBe(true)
    );
  });

  it("puts a pick's needs first in what the cover left", async () => {
    const { renderer, eventBus } = warmable({ parallel: true });
    renderer.offerSector(null, 'descent');
    await cover(renderer);
    const ids = () => renderer.preparer.jobs.map((job) => job.id);
    const needs = (mode) => {
      const { common, bosses } = sectorKinds(mode);
      return [...common, ...bosses].map((kind) => `enemy:${kind}`);
    };
    const descent = needs(launchMode('descent'));
    descent.forEach((id) => expect(ids()).not.toContain(id));
    eventBus.emit('sector-picked', { sector: 'wardens-reach' });
    const reach = needs(launchMode('campaign', 'wardens-reach')).filter(
      (id) => !descent.includes(id)
    );
    expect(reach.length).toBeGreaterThan(0);
    const enemyIds = ids().filter((id) => id.startsWith('enemy:'));
    expect(enemyIds.slice(0, reach.length)).toEqual(reach);
    // its places before them, the story it tells after
    expect(ids()[0]).toMatch(/^place:/);
    expect(ids().indexOf('story')).toBe(ids().indexOf(reach.at(-1)) + 1);
  });

  it("puts a picked mode's needs first", async () => {
    const { renderer, eventBus } = warmable({ parallel: true });
    const kinds = (menuMode) => {
      const { common, bosses } = sectorKinds(launchMode(menuMode));
      return [...common, ...bosses];
    };
    // Quick Launch flies Boss Rush: the cover makes its first Warden ready
    renderer.offerSector(null, 'bossrush');
    await cover(renderer);
    eventBus.emit('mode-picked', { mode: 'descent' });
    const rush = kinds('bossrush');
    const descent = kinds('descent')
      .filter((kind) => !rush.includes(kind))
      .map((kind) => `enemy:${kind}`);
    expect(descent.length).toBeGreaterThan(0);
    const ids = renderer.preparer.jobs.map((job) => job.id);
    expect(ids.slice(0, descent.length)).toEqual(descent);
  });

  it("finishes a later chapter's needs as its first layer starts", async () => {
    const { renderer, eventBus } = warmable({ parallel: true });
    await cover(renderer);
    const mode = runModeFor({});
    renderer.cachedEnemies = { waveManager: { mode } };
    renderer.biome = { enterLayer: vi.fn() };
    eventBus.emit('game-started', { mode });
    // the first layer of the Descent's second chapter
    const { common: first } = sectorKinds(mode);
    let layer = mode.firstLayer;
    while (sectorKinds(mode, layer).common.every((k) => first.includes(k))) {
      layer += 1;
    }
    eventBus.emit('wave-started', { wave: layer });
    const { common, bosses } = sectorKinds(mode, layer);
    expect(pooled(renderer.three.enemies)).toEqual(
      expect.arrayContaining([...common, ...bosses])
    );
  });

  it("builds the story before the ending's warm-up stands on its Wake", async () => {
    const { renderer } = warmable({ parallel: true });
    // a launch that tells no story: the cover leaves it to the queue
    await cover(renderer);
    expect(renderer.story.built).toBe(false);
    renderer.three.backdrop.places.need = vi.fn(() => ({}));
    const built = [];
    renderer.ending.warm = vi.fn(() => built.push(renderer.story.built));
    warmEnding(renderer);
    expect(built).toEqual([true]);
  });

  describe('a launch', () => {
    const LAUNCHES = {
      'a campaign start': { sector: SECTORS[0].id },
      'a later sector': { sector: 'the-crucible' },
      Descent: {},
      'the Daily Field': { daily: true },
      'Boss Rush': { bossRush: true },
    };
    Object.entries(LAUNCHES).forEach(([name, start]) => {
      it(`makes ready what ${name}'s first sector can show before it shows`, async () => {
        const { renderer, eventBus } = warmable({ parallel: true });
        await cover(renderer);
        const mode = runModeFor(start);
        eventBus.emit('game-started', { mode });
        const { enemies } = renderer.three;
        const { common, bosses } = sectorKinds(mode);
        // with what the cover made for the menu's launch
        expect(pooled(enemies).sort()).toEqual(
          [...new Set([...OFFERED, ...common, ...bosses])].sort()
        );
        // its rocks, its first layers' enemies, its boss
        const plan = mode.layerPlan(mode.firstLayer, 0);
        expect(common).toContain('asteroid');
        plan.roster.forEach(({ role }) =>
          enemiesFor(role, plan.castLayer ?? mode.firstLayer).forEach(
            ({ id }) => expect(common).toContain(id)
          )
        );
        expect(bosses.length).toBeGreaterThan(0);
        // with parallel compiling the rest goes on in play
        expect(renderer.preparer.jobs.length).toBeGreaterThan(0);
      });
    });

    it("brings each boss's minions and what its enemies spawn", () => {
      // Boss Rush's first Warden is Prime, whose escorts are Drones and Hunters
      const rush = sectorKinds(runModeFor({ bossRush: true }));
      expect(rush.bosses).toEqual(['boss']);
      expect(rush.common).toEqual(expect.arrayContaining(['drone', 'hunter']));
      // a Descent's first chapter: Mites in formation, the Herald of Dust
      const descent = sectorKinds(runModeFor({}));
      expect(descent.common).toContain('mite');
      expect(descent.bosses).toEqual(
        expect.arrayContaining(['herald-dust', 'boss'])
      );
      // a Sower lays Tethers (`mine`)
      const sowers = Object.values(LAUNCHES).find((start) =>
        sectorKinds(runModeFor(start)).common.includes('sower')
      );
      if (sowers) {
        expect(sectorKinds(runModeFor(sowers)).common).toContain('mine');
      }
    });

    it('without parallel compiling finishes whatever is still in the making', async () => {
      const { renderer, eventBus } = warmable({ parallel: false });
      await cover(renderer);
      // a place the menu asked for after the cover
      renderer.offerSector('wardens-reach');
      expect(renderer.preparer.jobs.length).toBeGreaterThan(0);
      eventBus.emit('game-started', { mode: runModeFor({}) });
      expect(renderer.preparer.jobs).toHaveLength(0);
    });

    it('with it, finishes only what its first sector can show', async () => {
      const { renderer, eventBus } = warmable({ parallel: true });
      await cover(renderer);
      const mode = runModeFor({ bossRush: true });
      eventBus.emit('game-started', { mode });
      const { common, bosses } = sectorKinds(mode);
      expect(pooled(renderer.three.enemies).sort()).toEqual(
        [...new Set([...OFFERED, ...common, ...bosses])].sort()
      );
      // the rest steps on in play, a little each frame
      const left = renderer.preparer.jobs.length;
      expect(left).toBeGreaterThan(0);
      renderer.preparer.step(0);
      expect(renderer.preparer.jobs.length).toBeLessThanOrEqual(left);
    });
  });

  it('draws the end steps to the screen once too, as a preset without SMAA draws them', async () => {
    const { renderer } = warmable();
    const { composer, bloomPass, smaaPass } = renderer.three;
    const [, , , impactPass, outputPass] = composer.passes;
    await cover(renderer);
    // the impact pass and the plain output: their screen programs, built
    // here, not at the first step to Medium or Low in a fight
    expect(impactPass.toScreen).toEqual([true]);
    expect(outputPass.toScreen).toEqual([true]);
    expect(impactPass.renderToScreen).toBe(false);
    expect(outputPass.renderToScreen).toBe(false);
    expect(bloomPass.render).not.toHaveBeenCalled();
    expect(smaaPass.render).not.toHaveBeenCalled();
    // before the composer's own frame, whose last pass covers what they
    // wrote: the screen shows that frame, never theirs
    const [frame] = composer.render.mock.invocationCallOrder;
    expect(impactPass.render.mock.invocationCallOrder[0]).toBeLessThan(frame);
    expect(outputPass.render.mock.invocationCallOrder[0]).toBeLessThan(frame);
  });

  it('a draw that throws gives the views their visibility and the passes back', async () => {
    const { renderer } = warmable();
    const { enemies, composer, impactPass } = renderer.three;
    composer.render.mockImplementation(() => {
      throw new Error('draw');
    });
    vi.useFakeTimers();
    const done = renderer.warmUp(() => {});
    const settled = expect(done).rejects.toThrow('draw');
    await vi.runAllTimersAsync();
    await settled;
    vi.useRealTimers();
    enemies.pools.forEach((pool) =>
      pool.forEach((view) => expect(view.object.visible).toBe(false))
    );
    expect(impactPass.enabled).toBe(false);
  });

  it('a warm-up step compiles only the drawables new or changed since the last', () => {
    const { renderer, batches } = warmable();
    const { renderer: gl } = renderer.three;
    const seen = [];
    gl.compile = (root) => {
      const list = [];
      root.traverse((object) => object.material && list.push(object));
      seen.push(list);
    };
    const compiled = new WeakMap();
    compileScene(renderer, compiled);
    expect(seen[0]).toEqual(expect.arrayContaining(batches));
    seen.length = 0;
    // (the surface-mapped materials change with each variant: they come again)
    compileScene(renderer, compiled);
    batches.forEach((batch) => expect(seen.flat()).not.toContain(batch));
    seen.length = 0;
    batches[0].material.needsUpdate = true;
    compileScene(renderer, compiled);
    // once into the composer's target per variant
    expect(seen.flat().filter((object) => batches.includes(object))).toEqual([
      batches[0],
      batches[0],
      batches[0],
    ]);
  });

  it("compiles the instanced kinds' instanced meshes, body and shadow caster", () => {
    const { renderer } = warmable();
    const { enemies, renderer: gl } = renderer.three;
    const seen = new Set();
    gl.compile = (root) =>
      root.traverse((object) => object.isInstancedMesh && seen.add(object));
    INSTANCED_KINDS.forEach((kind) => {
      expect(VIEW_KINDS).toContain(kind);
      const job = renderer.preparer.prepare(kindJob(enemies, kind));
      renderer.preparer.finish(job);
      const [plain, elite] = enemies.pools.get(kind).slice(-2);
      const body = plain.object.getObjectByProperty('isMesh', true);
      const drawn = [...seen].filter((o) => o.geometry === body.geometry);
      expect(drawn.some((o) => !o.castShadow)).toBe(true);
      expect(drawn.some((o) => o.castShadow)).toBe(true);
      // its glows with their instance colours, and the Elite's ring
      plain.object.traverse((o) => {
        if (!o.material?.userData.glow) return;
        expect(
          [...seen].some((m) => m.geometry === o.geometry && m.instanceColor)
        ).toBe(true);
      });
      const ring = elite.eliteRing.geometry;
      expect([...seen].some((o) => o.geometry === ring)).toBe(true);
    });
  });

  it('leaves nothing of a view kind a frame could draw before its job is ready', () => {
    const { renderer } = warmable();
    const { enemies, scene } = renderer.three;
    // a frame links the program of whatever it draws: a part shown before
    // the job compiled it (an Interdictor's field) was linked in a fight
    const shown = (object) => {
      for (let o = object; o?.visible; o = o.parent)
        if (o === scene) return true;
      return false;
    };
    VIEW_KINDS.forEach((kind) => {
      const job = renderer.preparer.prepare(kindJob(enemies, kind));
      renderer.preparer.slice(job, Infinity);
      expect(job.phase, kind).toBe('compile');
      expect(job.objects.filter(shown), kind).toEqual([]);
      renderer.preparer.finish(job);
    });
  });

  it('a compile that throws leaves the current preset on', () => {
    const { renderer } = warmable();
    const { renderer: gl, key, player } = renderer.three;
    gl.compile = () => {
      throw new Error('compile');
    };
    expect(() => compileScene(renderer)).toThrow('compile');
    expect(gl.shadowMap.enabled).toBe(true);
    expect(key.castShadow).toBe(true);
    expect(player.surfaceMaps).toBe(true);
    expect(gl.setRenderTarget).toHaveBeenLastCalledWith(null);
  });

  it('warms the ending once, on the journey to the Crucible only', () => {
    const { renderer } = warmable();
    renderer.ready();
    renderer.ending = {
      // compiled and drawn into the composer's target
      warm: vi.fn((compile) => {
        compile();
      }),
      warmHome: vi.fn(),
    };
    renderer.travel = { start: vi.fn() };
    renderer.startCinematic = () => true;
    renderer.playTravel({ to: 'debris-wake', durationMs: 1000 });
    expect(renderer.ending.warm).not.toHaveBeenCalled();
    renderer.playTravel({ to: 'the-crucible', durationMs: 1000 });
    renderer.playTravel({ to: 'the-crucible', durationMs: 1000 });
    expect(renderer.ending.warm).toHaveBeenCalledTimes(1);
    expect(renderer.ending.warmHome).toHaveBeenCalledTimes(1);
  });

  it("warms the ending as the Crucible's first layer starts with no journey (?final=1)", () => {
    const eventBus = createEventBusMock();
    const renderer = new Renderer3D({
      eventBus,
      enemies: { waveManager: { mode: { sector: { id: 'the-crucible' } } } },
      'three-stream': { seeded },
    });
    const crucible = {};
    renderer.three = {
      camera: {},
      backdrop: { places: { keep: vi.fn(), need: vi.fn(() => crucible) } },
    };
    renderer.graphics = { postProcessing: true };
    renderer.biome = { enterLayer: vi.fn() };
    renderer.camera = { trigger: vi.fn() };
    renderer.ending = { warm: vi.fn(), warmHome: vi.fn() };
    eventBus.emit('wave-started', { wave: 19 });
    eventBus.emit('wave-started', { wave: 20 });
    expect(renderer.ending.warm).toHaveBeenCalledTimes(1);
    expect(renderer.ending.warmHome).toHaveBeenCalledTimes(1);
  });

  it('warms the ending as it starts when no way to the Crucible did (?content=)', () => {
    const { renderer } = warmable();
    renderer.ready();
    renderer.ending = { warm: vi.fn(), warmHome: vi.fn(), start: vi.fn() };
    renderer.startCinematic = () => true;
    renderer.playEndingBeat('opens', 1000);
    renderer.playEndingBeat('twin', 1000, 'severance');
    expect(renderer.ending.warm).toHaveBeenCalledTimes(1);
    expect(renderer.ending.start).toHaveBeenCalledTimes(2);
  });

  it('a restored context makes ready again what the warm-up made, building nothing again', async () => {
    const { renderer, compiled } = warmable({ parallel: true });
    const { enemies, scene } = renderer.three;
    await cover(renderer);
    renderer.preparer.drain();
    const create = vi.spyOn(enemies, 'create');
    const pools = [...enemies.pools.values()].map((pool) => pool.length);
    const twins = [];
    enemies.pools.forEach((pool) =>
      pool.forEach((view) => view.dissolve?.twins.forEach((t) => twins.push(t)))
    );
    const looks = [...compiled].filter((material) => material.uniforms?.uWarn);
    renderer.endingWarmed = {};
    // the new context knows no program
    compiled.clear();
    const canvas = new EventTarget();
    watchRestore(renderer, canvas);
    canvas.dispatchEvent(new Event('webglcontextrestored'));
    const ids = renderer.preparer.jobs.map((job) => job.id);
    expect(ids).toEqual(['restored', 'story', 'story:ship-out']);
    renderer.preparer.drain();
    expect(renderer.preparer.jobs).toHaveLength(0);
    scene.traverse((object) => {
      if (object.material) expect(compiled.has(object.material)).toBe(true);
    });
    renderer.story.scene.traverse((object) => {
      if (object.material) expect(compiled.has(object.material)).toBe(true);
    });
    expect(twins.length).toBeGreaterThan(0);
    twins.forEach((twin) => expect(compiled.has(twin)).toBe(true));
    looks.forEach((look) => expect(compiled.has(look)).toBe(true));
    // nothing built again, nothing left in the scene, the pools as they were
    expect(create).not.toHaveBeenCalled();
    expect([...enemies.pools.values()].map((pool) => pool.length)).toEqual(
      pools
    );
    scene.traverse((object) =>
      expect(object.material?.dissolveKey).toBeUndefined()
    );
    expect(renderer.endingWarmed).toBe(null);
  });

  it('compiles every preset program variant, the current preset last', () => {
    const { renderer, variants } = warmable();
    compileScene(renderer);
    // scene and overlay per variant; ultra (shadows, maps) last
    expect(variants.filter((_, i) => i % 2 === 0)).toEqual([
      'false/true',
      'false/false',
      'true/true',
    ]);
    expect(renderer.three.renderer.shadowMap.enabled).toBe(true);
    expect(renderer.three.key.castShadow).toBe(true);
    expect(renderer.three.player.surfaceMaps).toBe(true);
  });
});
