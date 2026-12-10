import { afterEach, describe, expect, it, vi } from 'vitest';
import { WebGLPrograms } from 'three/src/renderers/webgl/WebGLPrograms.js';
import { createEventBusMock } from '../../__helpers__/mocks.js';
import Renderer3D from '../../../src/modules/render3d/Renderer3D.js';
import { retakeSceneSky } from '../../../src/modules/render3d/hullModel.js';
import { PLACE_SETS } from '../../../src/modules/render3d/places/index.js';
import {
  ENDING_PLACES,
  PlaceSets,
  placesWanted,
} from '../../../src/modules/render3d/places/placeSets.js';
import { Preparer } from '../../../src/modules/render3d/prepare.js';
import { surfaceMaps } from '../../../src/modules/render3d/places/surfaces.js';
import { setStage } from '../../../src/modules/render3d/sceneSetup.js';
import { travelLeg } from '../../../src/modules/render3d/travelScene.js';
import { buildWake } from '../../../src/modules/render3d/travel/wake.js';
import THREE from '../../../src/modules/render3d/three.js';
import { drain } from '../../../src/core/seededMathRandom.js';

// three's own program keys (WebGLPrograms) as a renderer drawing into the
// composer's target would make them, in a scene with a key light casting
// shadows: two materials with one key share one program.
function programKeys() {
  const programs = new WebGLPrograms(
    {
      getRenderTarget: () => ({}),
      state: { buffers: { depth: { getReversed: () => false } } },
      toneMapping: 0,
      outputColorSpace: 'srgb',
      shadowMap: { enabled: true, type: 1 },
    },
    { get: () => null },
    { has: () => false },
    {
      logarithmicDepthBuffer: false,
      precision: 'highp',
      getMaxPrecision: (p) => p,
    },
    {},
    { numPlanes: 0, numIntersection: 0 }
  );
  const none = [];
  const lights = {
    sun: none,
    directional: [{}],
    point: none,
    spot: none,
    spotLightMap: none,
    rectArea: none,
    hemi: [{}],
    sunShadowMap: none,
    directionalShadowMap: [{}],
    pointShadowMap: none,
    spotShadowMap: none,
    numSpotLightShadowsWithMaps: 0,
    numLightProbes: 0,
  };
  const scene = new THREE.Scene();
  return (object, material = object.material) =>
    programs.getProgramCacheKey(
      programs.getParameters(material, lights, [{}], scene, object, [])
    );
}

// What `root` draws with, as programs: each mesh in its material as it is
// and, `fading`, blended where a set's surface fades (placeSets.js apply).
function keysOf(root, key, fading = true) {
  const keys = new Set();
  root.traverse((object) => {
    if (!object.isMesh) return;
    const { material } = object;
    keys.add(key(object));
    if (fading && material.depthWrite && !material.userData.blended) {
      const fading = material.clone();
      fading.transparent = true;
      fading.onBeforeCompile = material.onBeforeCompile;
      fading.customProgramCacheKey = material.customProgramCacheKey;
      keys.add(key(object, fading));
    }
  });
  return keys;
}

// The materials a set has of its own, outside the kit's shared kinds.
const OWN = (material) =>
  !material.customProgramCacheKey().startsWith('place-');

// A preparer on a renderer that compiles and draws nothing (prepare.test.js
// pins what it asks of a real one).
function preparerOn(scene) {
  return new Preparer({
    THREE,
    renderer: {
      extensions: { has: () => false },
      shadowMap: {},
      setRenderTarget() {},
      compile() {},
      initTexture() {},
      render() {},
    },
    target: () => null,
    scene,
    camera: new THREE.PerspectiveCamera(),
    variants: () => [{ shadows: true, surfaceMaps: true }],
    setVariant() {},
  });
}

// Renderer3D with only its places (on a preparer) and the events it hears.
function rendererWithPlaces() {
  const eventBus = createEventBusMock();
  const enemies = { waveManager: { mode: { sector: null } } };
  const renderer = new Renderer3D({
    eventBus,
    enemies,
    'three-stream': { seeded: (fn) => fn() },
  });
  const scene = new THREE.Scene();
  const places = new PlaceSets(THREE, scene, new THREE.Color());
  places.prepareWith(preparerOn(scene));
  renderer.three = { camera: {}, backdrop: { places } };
  renderer.biome = { enterLayer: vi.fn() };
  renderer.camera = { trigger: vi.fn() };
  renderer.ending = { warm: vi.fn(), warmHome: vi.fn(), active: false };
  // a frame's turn, many times over: everything wanted gets ready
  const frames = (n = 4000) => {
    for (let i = 0; i < n && places.making.size; i += 1) {
      renderer.preparer.step(0);
    }
  };
  renderer.preparer = places.preparer;
  const playSector = (id) => {
    enemies.waveManager.mode.sector = { id, layers: [1, 5] };
    eventBus.emit('wave-started', { wave: 1 });
  };
  return { renderer, eventBus, places, frames, playSector };
}

describe('place sets built on demand', () => {
  afterEach(() => vi.restoreAllMocks());

  it('builds none until a moment wants one', () => {
    const places = new PlaceSets(THREE, new THREE.Scene(), new THREE.Color());
    expect(places.built.size).toBe(0);
    expect(places.need('debris-wake').id).toBe('debris-wake');
    expect([...places.built.keys()]).toEqual(['debris-wake']);
  });

  it('adds no program of the shared kinds when built late: the anchors hold them', () => {
    const key = programKeys();
    const places = new PlaceSets(THREE, new THREE.Scene(), new THREE.Color());
    const anchored = keysOf(places.anchors.group, key, false);
    const added = {};
    Object.keys(PLACE_SETS).forEach((id) => {
      const set = places.need(id);
      const shared = new THREE.Group();
      set.object.traverse((object) => {
        if (object.isMesh && !OWN(object.material)) {
          shared.add(object.clone());
        }
      });
      added[id] = [...keysOf(shared, key)].filter((k) => !anchored.has(k));
    });
    Object.entries(added).forEach(([id, keys]) => expect(keys, id).toEqual([]));
  });

  it('shows a set needed at once plain and ready, and bakes it after in its own job, swapped in whole', () => {
    const { places } = rendererWithPlaces();
    const set = places.need('salvage-lanes');
    const mattes = () => {
      const found = [];
      set.object.traverse((o) => {
        if (o.isMesh && o.material.userData.placeKind === 'matte')
          found.push(o);
      });
      return found;
    };
    const shade = (mesh) => new Set(mesh.geometry.getAttribute('aShade').array);
    const [matte] = mattes();
    const plainCount = mattes().length;
    expect(places.built.get('salvage-lanes')).toBe(set);
    expect(places.making.has('salvage-lanes')).toBe(false);
    expect([...shade(matte)].sort((a, b) => a - b)).toEqual([0, 255]);
    const bake = places.baking.get('salvage-lanes');
    // behind what was queued before it (no set was being made here)
    expect(places.preparer.jobs.at(-1)).toBe(bake);
    for (let i = 0; i < 200000 && places.baking.size; i += 1) {
      places.preparer.step(0);
    }
    expect(places.baking.size).toBe(0);
    // the same meshes (their materials, so their programs), the baked
    // geometry in them, no twin left behind
    expect(mattes()).toHaveLength(plainCount);
    expect(mattes()[0]).toBe(matte);
    expect(shade(matte).size).toBeGreaterThan(10);
  });

  it("bakes a set shown plain before the next sector's set is made, after the warm-up", () => {
    const { places, playSector } = rendererWithPlaces();
    const warm = places.preparer.prepare({
      id: 'warm',
      *build() {
        yield;
        return null;
      },
      objects: () => [],
    });
    // no journey made it: shown plain at once, the next one queued first
    playSector('debris-wake');
    const next = places.making.get('salvage-lanes');
    const bake = places.baking.get('debris-wake');
    expect(places.preparer.jobs).toEqual([warm, bake, next]);
    for (let i = 0; i < 200000 && places.baking.size; i += 1) {
      places.preparer.step(0);
    }
    expect(places.built.has('salvage-lanes')).toBe(false);
  });

  it('wants the launch, its journey, the run, the next sector and the ending', () => {
    expect(placesWanted({ offered: 'debris-wake' })).toEqual(['debris-wake']);
    // a journey has both its ends
    expect(placesWanted({ offered: 'salvage-lanes' }).sort()).toEqual([
      'debris-wake',
      'salvage-lanes',
    ]);
    expect(placesWanted({ sector: 'prime-gate' })).toEqual([
      'prime-gate',
      'furnace-drift',
    ]);
    // the last sector: the ending's three cuts
    expect(placesWanted({ sector: 'the-crucible' }).sort()).toEqual(
      [...ENDING_PLACES].sort()
    );
    expect(ENDING_PLACES.sort()).toEqual(
      ['quarantine-grid', 'the-crucible', 'wardens-reach'].sort()
    );
    expect(placesWanted({})).toEqual([]);
  });

  it('prepares the sector the menu offers in the background', () => {
    const { renderer, eventBus, places, frames } = rendererWithPlaces();
    renderer.offerSector('debris-wake');
    expect(places.making.has('debris-wake')).toBe(true);
    eventBus.emit('sector-picked', { sector: 'prime-gate' });
    // the first pick is left behind, the new one and its journey's start made
    expect(places.making.has('debris-wake')).toBe(false);
    expect([...places.making.keys()].sort()).toEqual([
      'prime-gate',
      'salvage-lanes',
    ]);
    expect(places.built.size).toBe(0);
    frames();
    expect([...places.built.keys()].sort()).toEqual([
      'prime-gate',
      'salvage-lanes',
    ]);
  });

  it("has the next sector's place ready while the sector plays, and leaves the one behind", () => {
    const { places, frames, playSector } = rendererWithPlaces();
    playSector('debris-wake');
    // its own at once (no journey made it), the next in the background
    expect(places.built.has('debris-wake')).toBe(true);
    expect(places.making.has('salvage-lanes')).toBe(true);
    frames();
    expect(places.built.has('salvage-lanes')).toBe(true);

    const left = places.built.get('debris-wake');
    const geometries = [];
    left.object.traverse((o) => o.geometry && geometries.push(o.geometry));
    const disposed = geometries.map((g) => vi.spyOn(g, 'dispose'));
    const materials = left.materials.map((m) => vi.spyOn(m, 'dispose'));
    playSector('salvage-lanes');
    expect(places.built.has('debris-wake')).toBe(false);
    expect(places.list.some((set) => set.id === 'debris-wake')).toBe(false);
    expect(left.object.parent).toBe(null);
    disposed.forEach((spy) => expect(spy).toHaveBeenCalled());
    materials.forEach((spy) => expect(spy).toHaveBeenCalled());
    expect(places.making.has('prime-gate')).toBe(true);
  });

  it('leaving, keeps the maps something else still wears (the Ring’s plating) and disposes its own', () => {
    const { places, frames, playSector } = rendererWithPlaces();
    playSector('debris-wake');
    frames();
    const [material] = places.built.get('debris-wake').materials;
    const own = new THREE.DataTexture(new Uint8Array(4), 1, 1);
    const kept = new THREE.DataTexture(new Uint8Array(4), 1, 1);
    kept.userData.kept = true;
    material.map = own;
    material.alphaMap = kept;
    const ownDisposed = vi.spyOn(own, 'dispose');
    const keptDisposed = vi.spyOn(kept, 'dispose');
    playSector('salvage-lanes');
    expect(ownDisposed).toHaveBeenCalled();
    expect(keptDisposed).not.toHaveBeenCalled();
  });

  it("leaving, keeps its family's maps: the next set wearing them shows them", () => {
    const { places, playSector } = rendererWithPlaces();
    playSector('dense-core');
    for (let i = 0; i < 200000 && places.baking.size; i += 1) {
      places.preparer.step(0);
    }
    const stone = drain(surfaceMaps(THREE, 'stone'));
    const worn = places.built
      .get('dense-core')
      .materials.filter((m) => m.placeSurfaceMap === stone.map);
    expect(worn.length).toBeGreaterThan(0);
    const disposed = [stone.map, stone.normalMap].map((map) =>
      vi.spyOn(map, 'dispose')
    );
    places.dispose('dense-core');
    expect(places.built.has('dense-core')).toBe(false);
    disposed.forEach((spy) => expect(spy).not.toHaveBeenCalled());
  });

  it('keeps a place while it shows, and lets it go after', () => {
    const { places, playSector } = rendererWithPlaces();
    playSector('debris-wake');
    places.setLook({ from: null, to: { backdrop: 'debris-wake' }, mix: 1 });
    playSector('prime-gate');
    expect(places.built.has('debris-wake')).toBe(true);
    places.setLook({ from: null, to: { backdrop: 'prime-gate' }, mix: 1 });
    playSector('prime-gate');
    expect(places.built.has('debris-wake')).toBe(false);
  });

  it('makes both ends of a journey ready as it starts', () => {
    const { renderer, places } = rendererWithPlaces();
    renderer.travel = {
      start(to) {
        this.active = true;
        this.leg = travelLeg(to);
      },
    };
    renderer.startCinematic = () => true;
    renderer.ready = () => true;
    renderer.playTravel({ to: 'furnace-drift', durationMs: 1000 });
    expect(places.built.has('prime-gate')).toBe(true);
    expect(places.built.has('furnace-drift')).toBe(true);
  });

  it('has the ending its three places, made at once where they were not', () => {
    const { renderer, places } = rendererWithPlaces();
    renderer.startCinematic = () => true;
    renderer.ending.start = vi.fn(() => true);
    renderer.playEndingBeat('opens', 1000);
    ENDING_PLACES.forEach((id) => expect(places.built.has(id), id).toBe(true));
    expect(renderer.ending.warm).toHaveBeenCalledTimes(1);
  });

  it("frees what a set made and leaves what it borrowed: the twin's Wake, the sky", () => {
    const scene = new THREE.Scene();
    scene.environment = new THREE.DataTexture(new Uint8Array(4), 1, 1);
    const places = new PlaceSets(THREE, scene, new THREE.Color());
    const set = places.need('the-crucible');
    const wake = buildWake(THREE);
    const slip = set.slip(wake);
    const borrowed = [];
    slip.object.traverse((o) => o.userData.borrowed && borrowed.push(o));
    expect(borrowed.length).toBeGreaterThan(0);
    const kept = borrowed.map((o) => vi.spyOn(o.geometry, 'dispose'));
    const maps = borrowed
      .map((o) => o.material.map)
      .filter(Boolean)
      .map((map) => vi.spyOn(map, 'dispose'));
    const star = set.materials.find((m) => m.uniforms?.uMap);
    const starMap = vi.spyOn(star.uniforms.uMap.value, 'dispose');
    const sky = scene.environment;
    const skyDisposed = vi.spyOn(sky, 'dispose');
    const taker = set.materials.find((m) => m.envMap === sky);

    places.dispose('the-crucible');
    kept.forEach((spy) => expect(spy).not.toHaveBeenCalled());
    maps.forEach((spy) => expect(spy).not.toHaveBeenCalled());
    expect(starMap).toHaveBeenCalled();
    expect(skyDisposed).not.toHaveBeenCalled();
    // a sky rebuilt later is no longer handed to the set's materials
    if (taker) {
      scene.environment = new THREE.DataTexture(new Uint8Array(4), 1, 1);
      retakeSceneSky(scene);
      expect(taker.envMap).toBe(sky);
    }
    expect(places.built.has('the-crucible')).toBe(false);
  });

  it("is hidden on the menu's stage when built after it came on", () => {
    const scene = new THREE.Scene();
    const places = new PlaceSets(THREE, scene, new THREE.Color());
    const t = {
      scene,
      shared: new Set(),
      onStage: null,
      hid: [],
      rockViews: { rocks: { meshes: {}, clear: vi.fn() } },
      flashes: { clear: vi.fn() },
      biomes: {},
    };
    const stage = { props: [], enter: vi.fn(), leave: vi.fn() };
    setStage(t, stage);
    const set = places.need('debris-wake');
    places.setLook({ from: null, to: { backdrop: 'debris-wake' }, mix: 1 });
    const shown = (object) => {
      for (let up = object; up; up = up.parent) if (!up.visible) return false;
      return true;
    };
    expect(set.object.visible).toBe(true);
    expect(shown(set.object)).toBe(false);
    // nothing shows on the stage: a place no longer wanted goes
    expect(places.showing('debris-wake')).toBe(false);
    setStage(t, null);
    expect(shown(set.object)).toBe(true);
  });
});
