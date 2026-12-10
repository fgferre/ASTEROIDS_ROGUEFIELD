import { DepthTexture } from 'three';
import { describe, expect, it, vi } from 'vitest';
import { StoryScene } from '../../../src/modules/render3d/storyScene.js';
import THREE from '../../../src/modules/render3d/three.js';

// The story as built and playing, with only what its end touches: the
// Ring's haze, the camera, the sun lens and the rig's sun, its shadow map
// drawn once.
function playingStory() {
  const sun = new THREE.DirectionalLight();
  sun.castShadow = true;
  sun.shadow.autoUpdate = false;
  sun.shadow.map = new THREE.WebGLRenderTarget(4, 4);
  sun.shadow.map.depthTexture = new DepthTexture(4, 4);
  const story = Object.create(StoryScene.prototype);
  Object.assign(story, {
    active: true,
    cued: null,
    t: {
      backdrop: {
        ring: {
          uniforms: { uHaze: { value: new THREE.Color() }, uHazeDepth: {} },
        },
      },
    },
    giveBack: vi.fn(),
    sunLens: { group: new THREE.Group() },
    hazeWas: { color: new THREE.Color(), depth: 0 },
    baseFov: null,
    rig: { sun },
  });
  return { story, shadow: sun.shadow };
}

describe('the story', () => {
  it("frees the sun's shadow map as it ends, to draw it again into the same target the next time it shows", () => {
    const { story, shadow } = playingStory();
    const target = shadow.map;
    const freed = vi.fn();
    target.addEventListener('dispose', freed);
    story.stop();
    expect(freed).toHaveBeenCalledTimes(1);
    expect(shadow.map).toBe(target);
    expect(shadow.map.depthTexture).not.toBeNull();
    expect(shadow.needsUpdate).toBe(true);
  });

  it("draws the sun's shadow through a whole frame of its scene, and leaves it owed to the story's first frame", () => {
    const calls = [];
    const readBuffer = {};
    const { story, shadow } = playingStory();
    shadow.needsUpdate = false;
    Object.assign(story, { scene: new THREE.Scene() });
    Object.assign(story.t, {
      camera: new THREE.PerspectiveCamera(),
      composer: { readBuffer },
      renderer: {
        setRenderTarget: (target) => calls.push(['target', target]),
        render: (scene, camera) => {
          calls.push(['render', scene, camera, shadow.needsUpdate]);
          shadow.needsUpdate = false;
        },
      },
    });
    story.drawShadow();
    expect(calls).toEqual([
      ['target', readBuffer],
      ['render', story.scene, story.t.camera, true],
      ['target', null],
    ]);
    expect(shadow.needsUpdate).toBe(true);
  });

  it("draws a freed sun's shadow as it starts, after the ship is borrowed; not a kept one", () => {
    const calls = [];
    const readBuffer = {};
    const { story, shadow } = playingStory();
    shadow.needsUpdate = false;
    Object.assign(story, {
      scene: new THREE.Scene(),
      build: vi.fn(),
      ear: { reset: vi.fn() },
      borrow: () => calls.push('borrow'),
    });
    Object.assign(story.t, {
      camera: new THREE.PerspectiveCamera(),
      composer: { readBuffer },
      renderer: {
        setRenderTarget: vi.fn(),
        render: () => {
          calls.push('draw');
          shadow.needsUpdate = false;
        },
      },
    });
    story.start();
    expect(calls).toEqual(['borrow']);
    calls.length = 0;
    story.stop();
    story.start();
    expect(calls).toEqual(['borrow', 'draw']);
  });
});
