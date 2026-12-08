import { describe, expect, it, vi } from 'vitest';
import { QUALITY_PRESETS } from '../../../src/core/qualityPresets.js';
import { takeSceneSky } from '../../../src/modules/render3d/hullModel.js';
import {
  watchContextRestore,
  wearSkies,
} from '../../../src/modules/render3d/renderSetup.js';
import {
  CAMERA_FAR,
  SpaceField,
} from '../../../src/modules/render3d/spaceField.js';
import { StoryScene } from '../../../src/modules/render3d/storyScene.js';
import THREE from '../../../src/modules/render3d/three.js';

describe('a restored graphics context', () => {
  it('bakes the far nebula again and rebuilds both reflection skies with one generator for every stage', () => {
    const scene = new THREE.Scene();
    const space = new SpaceField(THREE, scene);
    space.setLayers(QUALITY_PRESETS.low.spaceLayers);
    const restored = () =>
      renderer.domElement.dispatchEvent(new Event('webglcontextrestored'));
    const renderer = {
      domElement: new EventTarget(),
      getRenderTarget: () => null,
      setRenderTarget: vi.fn(),
      render: vi.fn(),
    };
    const dispose = vi.fn();
    // three names what it builds with Math.random: rebuilt seeded
    let inSeeded = false;
    const seeded = vi.fn((fn) => {
      inSeeded = true;
      try {
        return fn();
      } finally {
        inSeeded = false;
      }
    });
    // Called with `new`: a function, not an arrow (Vitest 4).
    const pmrem = vi.fn(function () {
      expect(inSeeded).toBe(true);
      return {
        fromScene: () => ({ texture: { fresh: true, dispose } }),
        dispose() {},
      };
    });
    const fake = Object.assign(Object.create(THREE), {
      PMREMGenerator: pmrem,
    });
    const first = { dispose: vi.fn() };
    scene.environment = first;
    const hullFirst = { dispose: vi.fn() };
    const hull = [{ envMap: hullFirst }, { envMap: hullFirst }];
    // a material that takes the scene's sky at its own strength carries it
    const steel = new THREE.MeshStandardMaterial({ envMapIntensity: 1.2 });
    const paint = new THREE.MeshStandardMaterial();
    takeSceneSky(scene, [steel, paint]);
    expect(steel.envMap).toBe(first);
    expect(paint.envMap).toBe(null);
    // the one screen's skies, worn by the game's scene and a second stage
    // (the menu's opening, its hull)
    const screen = {
      renderer,
      skies: { scene: first, hull: hullFirst },
      wearers: [],
    };
    wearSkies(screen, { scene, hullMaterials: hull, space });
    const opening = new THREE.Scene();
    const openingSpace = { invalidateBakes: vi.fn() };
    const menuHull = [{ envMap: null }];
    wearSkies(screen, {
      scene: opening,
      hullMaterials: menuHull,
      space: openingSpace,
    });
    expect(opening.environment).toBe(first);
    expect(menuHull[0].envMap).toBe(hullFirst);
    watchContextRestore(fake, screen, seeded);

    const camera = new THREE.PerspectiveCamera(50, 16 / 9, 10, CAMERA_FAR);
    camera.position.set(0, 550, 180);
    camera.lookAt(0, 0, 0);
    camera.updateMatrixWorld();
    scene.onBeforeRender(renderer, scene, camera);
    const farBakes = () =>
      renderer.setRenderTarget.mock.calls.filter(
        ([target]) => target === space.farTarget
      ).length;
    expect(farBakes()).toBe(1);
    scene.onBeforeRender(renderer, scene, camera);
    expect(farBakes()).toBe(1);

    restored();
    expect(seeded).toHaveBeenCalledTimes(1);
    expect(scene.environment.fresh).toBe(true);
    expect(first.dispose).toHaveBeenCalled();
    expect(hull.every((m) => m.envMap.fresh)).toBe(true);
    expect(hullFirst.dispose).toHaveBeenCalled();
    // both stages take the new skies, the opening's nebula bakes again
    expect(opening.environment).toBe(scene.environment);
    expect(menuHull[0].envMap.fresh).toBe(true);
    expect(openingSpace.invalidateBakes).toHaveBeenCalledTimes(1);
    expect(steel.envMap).toBe(scene.environment);
    expect(paint.envMap).toBe(null);
    // One generator for both skies and both stages: a second one after a
    // dispose in the same renderer frame drew the shared blur planes unsent,
    // black (renderSetup.js)
    expect(pmrem).toHaveBeenCalledTimes(1);
    scene.onBeforeRender(renderer, scene, camera);
    expect(farBakes()).toBe(2);
  });

  it("runs three's own restore, and every other listener, once and seeded", () => {
    const canvas = new EventTarget();
    const screen = { renderer: { domElement: canvas }, wearers: [] };
    let inSeeded = false;
    const seeded = (fn) => {
      inSeeded = true;
      try {
        return fn();
      } finally {
        inSeeded = false;
      }
    };
    screen.skies = { scene: { dispose() {} }, hull: { dispose() {} } };
    // Called with `new`: a function, not an arrow.
    const fake = Object.assign(Object.create(THREE), {
      PMREMGenerator: function () {
        return { fromScene: () => ({ texture: {} }), dispose() {} };
      },
    });
    watchContextRestore(fake, screen, seeded);
    // three's handler (its shadow map's materials, named with Math.random)
    // and the warm-up's: the capture listener runs before them at the canvas
    const seen = [];
    canvas.addEventListener('webglcontextrestored', () => seen.push(inSeeded));
    canvas.dispatchEvent(new Event('webglcontextrestored'));
    expect(seen).toEqual([true]);
  });

  it("draws the story's Wake in the field's current sky, not the one before a restore", () => {
    const field = new THREE.Scene();
    field.environment = { first: true };
    const story = new StoryScene({ THREE, scene: field });
    // the generator's first step: the stage, before the Wake is built
    story.buildSteps().next();
    expect(story.scene.environment).toBe(field.environment);
    field.environment = { fresh: true };
    story.scene.onBeforeRender();
    expect(story.scene.environment.fresh).toBe(true);
  });
});
