import { describe, expect, it, vi } from 'vitest';
import { createMenuRenderer } from '../../../src/modules/menu/rendering.js';
import THREE from '../../../src/modules/render3d/three.js';

describe('the menu renderer', () => {
  it('lets three make its context, with the attributes the menu asks for', () => {
    vi.stubGlobal('window', { innerWidth: 1280, innerHeight: 720 });
    try {
      const canvas = { getContext: vi.fn() };
      // Called with `new`: a function, not an arrow (Vitest 4).
      const WebGLRenderer = vi.fn(function (parameters) {
        this.parameters = parameters;
        this.capabilities = { isWebGL2: true };
        this.setPixelRatio = vi.fn();
        this.setSize = vi.fn();
        this.setClearColor = vi.fn();
      });
      const fake = Object.assign(Object.create(THREE), { WebGLRenderer });
      const renderer = createMenuRenderer(fake, canvas);
      // three listens for a lost context before it makes one; a context
      // made here first would come before that listener
      expect(canvas.getContext).not.toHaveBeenCalled();
      expect(renderer.parameters).toEqual({
        canvas,
        antialias: true,
        alpha: true,
        premultipliedAlpha: true,
        powerPreference: 'high-performance',
      });
    } finally {
      vi.unstubAllGlobals();
    }
  });
});
