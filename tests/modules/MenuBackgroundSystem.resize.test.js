import { describe, expect, it, vi } from 'vitest';
import MenuBackgroundSystem from '../../src/modules/MenuBackgroundSystem.js';
import { createTestContainer } from '../__helpers__/test-container.js';

function menuWithStubs() {
  const random = createTestContainer('menu-resize').resolve('random');
  const system = new MenuBackgroundSystem({ random });
  Object.assign(system, {
    ready: true,
    isActive: false,
    loadingState: { isLoading: false, isReady: true },
    clock: { start: vi.fn(), stop: vi.fn(), getDelta: vi.fn() },
    syncHullPreview: vi.fn(),
    camera: { aspect: 1, updateProjectionMatrix: vi.fn() },
    getAspectRatio: () => 1.5,
    opening: { resize: vi.fn(), release: vi.fn(), applyQuality: vi.fn() },
  });
  return system;
}

describe('MenuBackgroundSystem resize and stop', () => {
  it('ignores a resize while stopped, applies the size on start, and releases on stop', () => {
    vi.stubGlobal(
      'requestAnimationFrame',
      vi.fn(() => 1)
    );
    vi.stubGlobal('cancelAnimationFrame', vi.fn());
    vi.stubGlobal('window', {
      innerWidth: 1280,
      innerHeight: 760,
      devicePixelRatio: 2,
      location: { search: '' },
    });
    try {
      const system = menuWithStubs();
      system.handleResize();
      expect(system.opening.resize).not.toHaveBeenCalled();

      system.start();
      expect(system.opening.applyQuality).toHaveBeenCalledTimes(1);
      // the window in drawing-buffer pixels, the device's ratio read again
      expect(system.opening.resize).toHaveBeenCalledWith(
        2560,
        1520,
        expect.objectContaining({ pixelRatio: expect.any(Number) }),
        2
      );

      system.stop();
      expect(system.opening.release).toHaveBeenCalledTimes(1);
    } finally {
      vi.unstubAllGlobals();
    }
  });
});
