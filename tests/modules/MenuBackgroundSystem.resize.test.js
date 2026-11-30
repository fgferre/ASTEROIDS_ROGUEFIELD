import { describe, expect, it, vi } from 'vitest';
import MenuBackgroundSystem from '../../src/modules/MenuBackgroundSystem.js';
import { createTestContainer } from '../__helpers__/test-container.js';

// The menu sizes nothing (the renderer sizes the one canvas and its chain):
// its stage's cameras take the canvas's shape on the frame it is drawn.
function menuWithStubs() {
  const random = createTestContainer('menu-resize').resolve('random');
  const system = new MenuBackgroundSystem({ random });
  Object.assign(system, {
    ready: true,
    isActive: false,
    loadingState: { isLoading: false, isReady: true },
    syncHullPreview: vi.fn(),
    camera: {
      aspect: 1,
      position: { x: 0, y: 0, z: 100 },
      updateProjectionMatrix: vi.fn(),
      lookAt: vi.fn(),
    },
    hullPreview: { update: vi.fn() },
    opening: { update: vi.fn(), rest: vi.fn(), applyQuality: vi.fn() },
  });
  return system;
}

describe('MenuBackgroundSystem stage size and stop', () => {
  it("takes the canvas's shape each frame, applies the preset on start, and rests on stop", () => {
    vi.stubGlobal('window', { location: { search: '' } });
    try {
      const system = menuWithStubs();
      system.start();
      expect(system.opening.applyQuality).toHaveBeenCalledTimes(1);

      const view = { height: 720, canvasWidth: 2560, canvasHeight: 1440 };
      system.update(1 / 60, view);
      expect(system.camera.aspect).toBeCloseTo(16 / 9);
      expect(system.camera.updateProjectionMatrix).toHaveBeenCalledTimes(1);
      expect(system.opening.update).toHaveBeenCalledWith(
        1 / 60,
        system.hullReducedMotion,
        720,
        16 / 9
      );
      // the same shape: the projection stays
      system.update(1 / 60, view);
      expect(system.camera.updateProjectionMatrix).toHaveBeenCalledTimes(1);

      system.stop();
      expect(system.opening.rest).toHaveBeenCalledTimes(1);
    } finally {
      vi.unstubAllGlobals();
    }
  });
});
