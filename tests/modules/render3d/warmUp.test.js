import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AFFIX_IDS } from '../../../src/data/enemies/affixes.js';
import { ALL_HULLS } from '../../../src/data/shipModels.js';
import { QUALITY_PRESETS } from '../../../src/core/qualityPresets.js';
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
import { INSTANCED_KINDS } from '../../../src/modules/render3d/instancedMachines.js';
import { PlaceSets } from '../../../src/modules/render3d/places/placeSets.js';
import { PlayerMirror } from '../../../src/modules/render3d/playerMirror.js';
import { compileScene } from '../../../src/modules/render3d/warmUp.js';
import { createEventBusMock } from '../../__helpers__/mocks.js';
import { createCanvasDocumentStub } from '../../__helpers__/stubs.js';
import {
  cleanupGlobalState,
  setupGlobalMocks,
} from '../../__helpers__/setup.js';
import THREE from '../../../src/modules/render3d/three.js';

const seeded = (fn) => fn();

// Renderer3D with its WebGL side swapped for a recorder: every material a
// compile sees is remembered.
function warmable() {
  const player = new PlayerSystem({
    eventBus: createEventBusMock(),
    input: { takeStepFrame: () => ({}) },
  });
  const renderer = new Renderer3D({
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
  const pass = () => ({ enabled: false });
  const variants = [];
  const shadowMap = { enabled: true };
  renderer.three = {
    scene,
    overlay: new THREE.Scene(),
    camera: new THREE.PerspectiveCamera(),
    key: { castShadow: true },
    renderer: {
      shadowMap,
      setRenderTarget: vi.fn(),
      compile: (root) => {
        variants.push(
          `${shadowMap.enabled}/${renderer.three.player.surfaceMaps}`
        );
        root.traverse(
          (object) => object.material && compiled.add(object.material)
        );
      },
      render: vi.fn(),
    },
    composer: { readBuffer: {}, render: vi.fn() },
    renderPass: {},
    overlayPass: {},
    // the passes and the bloom as the preset sets them (syncPasses)
    bloomPass: { ...pass(), nMips: QUALITY_PRESETS.ultra.bloomMips },
    smaaPass: pass(),
    impactPass: pass(),
    biomes: { targets: {} },
    bloomUrl: true,
    enemies: new EnemyMirror(THREE, scene, seeded, null),
    player: new PlayerMirror(THREE, scene, seeded),
    backdrop: { places: new PlaceSets(THREE, scene, new THREE.Color()) },
  };
  return { renderer, compiled, batches, variants };
}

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

  it('compiles every view kind, look, hull and burn, then pools the views', async () => {
    vi.useFakeTimers();
    const { renderer, compiled, batches } = warmable();
    const { enemies, player, scene, composer } = renderer.three;
    const create = vi.spyOn(enemies, 'create');
    const bind = vi.spyOn(enemies, 'bind');
    const rebuild = vi.spyOn(player, 'rebuild');
    const progress = [];
    // The story is untold here: its freighter is made too, in slices.
    renderer.story = {
      buildSlice: vi
        .fn()
        .mockReturnValueOnce(false)
        .mockReturnValueOnce(false)
        .mockReturnValue(true),
      warm: vi.fn(),
    };
    // The ending waits for the way to the Crucible.
    renderer.ending = { warm: vi.fn(), warmHome: vi.fn() };

    const done = renderer.warmUp((value) => progress.push(value));
    await vi.runAllTimersAsync();
    await done;
    vi.useRealTimers();
    expect(renderer.story.buildSlice).toHaveBeenCalledTimes(3);
    expect(renderer.story.warm).toHaveBeenCalledTimes(1);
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
    expect(rebuild.mock.calls.map(([, hull]) => hull.id)).toEqual(
      ALL_HULLS.map((hull) => hull.id)
    );

    // every material the scene holds, and every dissolve twin, was compiled
    scene.traverse((object) => {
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
    expect(enemies.views.size).toBe(0);
    expect(enemies.dissolve.count).toBe(0);
    expect(composer.render).toHaveBeenCalledTimes(1);

    expect(progress.at(-1)).toBe(1);
    progress.forEach((value, i) =>
      expect(value).toBeGreaterThan(i ? progress[i - 1] : 0)
    );
  });

  it("builds only the place of the menu's launch, and keeps the shared place programs compiled", async () => {
    vi.useFakeTimers();
    const { renderer, compiled } = warmable();
    renderer.story = { buildSlice: () => true, warm: vi.fn() };
    const { places } = renderer.three.backdrop;
    // Quick Launch's sector (app.js): its journey leaves from the Debris Wake
    renderer.offerSector('salvage-lanes');
    const done = renderer.warmUp(() => {});
    await vi.runAllTimersAsync();
    await done;
    vi.useRealTimers();
    expect([...places.built.keys()]).toEqual(['salvage-lanes']);
    // the journey's other end waits for its turn in the background
    expect([...places.making.keys()]).toEqual(['debris-wake']);
    places.anchors.materials.forEach((material) =>
      expect(compiled.has(material)).toBe(true)
    );
  });

  it('a draw that throws gives the views their visibility and the passes back', async () => {
    vi.useFakeTimers();
    const { renderer } = warmable();
    const { enemies, composer, impactPass } = renderer.three;
    renderer.story = { buildSlice: () => true, warm: vi.fn() };
    composer.render.mockImplementation(() => {
      throw new Error('draw');
    });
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
    const compiled = new WeakMap();
    INSTANCED_KINDS.forEach((kind) => {
      expect(VIEW_KINDS).toContain(kind);
      const [plain, elite] = enemies.warm(kind, () =>
        compileScene(renderer, compiled)
      );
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
