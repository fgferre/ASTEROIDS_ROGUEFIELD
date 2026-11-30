import { describe, expect, it, vi } from 'vitest';
import MenuBackgroundSystem from '../../src/modules/MenuBackgroundSystem.js';
import { createOpeningSceneSteps } from '../../src/modules/menu/openingScene.js';
import { createTestContainer } from '../__helpers__/test-container.js';

vi.mock('../../src/modules/menu/openingScene.js', async (importOriginal) => ({
  ...(await importOriginal()),
  createOpeningSceneSteps: vi.fn(),
}));

function menuReadyToAnimate() {
  const random = createTestContainer('menu-loading').resolve('random');
  const system = new MenuBackgroundSystem({ random });
  Object.assign(system, {
    isActive: true,
    timer: { update: () => ({ getDelta: () => 1 / 60 }) },
    stats: null,
    opening: { update: vi.fn(), render: vi.fn() },
    canvas: { dataset: {} },
    renderer: { info: { render: {}, memory: {} } },
    hullPreview: { update: vi.fn() },
    camera: { position: { x: 0, y: 0, z: 0 }, lookAt: vi.fn() },
  });
  return system;
}

describe('MenuBackgroundSystem behind the loading screen', () => {
  it('moves but does not draw until the loading screen goes, then draws before it hides', () => {
    const previousRaf = globalThis.requestAnimationFrame;
    globalThis.requestAnimationFrame = vi.fn(() => 1);
    try {
      const system = menuReadyToAnimate();
      const order = [];
      system.opening.render = vi.fn(() => order.push('render'));
      // The loading screen's element: hiding it adds the `hidden` class.
      const screen = {
        classList: {
          add: () => order.push('hide'),
          remove: () => {},
          contains: () => false,
        },
        // the loading line
        querySelector: () => ({ classList: { toggle: () => {} } }),
      };
      vi.stubGlobal('document', { getElementById: () => screen });
      system.setupLoadingScreen();

      system.animate();
      system.animate();
      expect(system.opening.update).toHaveBeenCalledTimes(2);
      expect(order).toEqual([]);

      system.loadingState.onComplete();
      expect(order).toEqual(['render', 'hide']);

      system.animate();
      expect(order).toEqual(['render', 'hide', 'render']);
    } finally {
      globalThis.requestAnimationFrame = previousRaf;
      vi.unstubAllGlobals();
    }
  });
});

describe('MenuBackgroundSystem when the opening cannot be built', () => {
  it('shows the failure line, never the menu', async () => {
    vi.useFakeTimers();
    vi.spyOn(console, 'error').mockImplementation(() => {});
    try {
      const element = () => {
        const classes = new Set();
        return {
          classes,
          style: { setProperty: () => {} },
          classList: {
            add: (c) => classes.add(c),
            remove: (...names) => names.forEach((c) => classes.delete(c)),
            contains: (c) => classes.has(c),
            toggle: (c, on) => (on ? classes.add(c) : classes.delete(c)),
          },
        };
      };
      const screen = element();
      const line = element();
      screen.querySelector = () => line;
      const menu = element();
      menu.classes.add('hidden');
      const byId = { 'loading-screen': screen, 'menu-screen': menu };
      vi.stubGlobal('document', { getElementById: (id) => byId[id] ?? null });
      vi.stubGlobal('window', { location: { search: '' } });
      createOpeningSceneSteps.mockImplementation(() => {
        throw new Error('opening');
      });
      const random = createTestContainer('menu-loading').resolve('random');
      const system = new MenuBackgroundSystem({ random });
      system.setupLoadingScreen();
      const preload = system.preloadAssets();
      await vi.runAllTimersAsync();
      await preload;
      expect(screen.classes.has('loading-screen--failed')).toBe(true);
      expect(screen.classes.has('loading-screen--ready')).toBe(false);
      expect(menu.classes.has('hidden')).toBe(true);
      expect(vi.getTimerCount()).toBe(0);
    } finally {
      vi.restoreAllMocks();
      vi.unstubAllGlobals();
      vi.useRealTimers();
    }
  });
});
