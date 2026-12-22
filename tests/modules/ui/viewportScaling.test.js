import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  ViewportScaling,
  menuScale,
} from '../../../src/modules/ui/viewportScaling.js';

describe('ViewportScaling', () => {
  afterEach(() => vi.unstubAllGlobals());

  // The game canvas after a resize to innerWidth × innerHeight.
  const fit = (innerWidth, innerHeight, devicePixelRatio) => {
    vi.stubGlobal('window', {
      innerWidth,
      innerHeight,
      devicePixelRatio,
      location: { search: '' },
    });
    vi.stubGlobal('document', {
      documentElement: { style: { setProperty: () => {} } },
    });
    const canvas = { width: 800, height: 600, style: {} };
    const viewport = new ViewportScaling({ refs: { canvas }, hud: () => null });
    viewport.updateViewportScaling({ force: true });
    return canvas;
  };

  it('sizes the canvas to the whole window, at any aspect', () => {
    for (const [width, height] of [
      [1024, 768],
      [1920, 1080],
      [2560, 1080],
      [900, 900],
    ]) {
      const canvas = fit(width, height, 1);
      expect(canvas.style).toEqual({
        width: `${width}px`,
        height: `${height}px`,
      });
      expect([canvas.width, canvas.height]).toEqual([width, height]);
    }
  });

  it('backs it at the device pixel ratio, capped at 2', () => {
    const retina = fit(1440, 900, 2);
    expect([retina.width, retina.height]).toEqual([2880, 1800]);
    const dense = fit(1280, 720, 3);
    expect([dense.width, dense.height]).toEqual([2560, 1440]);
    expect(dense.style.width).toBe('1280px');
  });

  it('HUD Scale really scales the HUD at any window, 130 % included', () => {
    const scaleAt = (hudScale, innerWidth = 1920, innerHeight = 1080) => {
      const set = {};
      vi.stubGlobal('window', {
        innerWidth,
        innerHeight,
        devicePixelRatio: 1,
        location: { search: '' },
        requestAnimationFrame: () => 1,
      });
      vi.stubGlobal('document', {
        documentElement: {
          style: { setProperty: (name, value) => (set[name] = value) },
        },
      });
      const viewport = new ViewportScaling({
        refs: { canvas: { width: 800, height: 600, style: {} } },
        hud: () => null,
      });
      viewport.updateViewportScaling({ force: true });
      viewport.setHudBaseScale(hudScale);
      return set['--hud-scale-effective'];
    };
    // 1.2 is the size the instruments are drawn at (--hud-u = 1), at 1440×900.
    expect([0.8, 1, 1.3].map((s) => scaleAt(s, 1440, 900))).toEqual([
      '0.960',
      '1.200',
      '1.560',
    ]);
    // Above it the HUD grows with the menu (1.2 at 1080p, 2.4 at 4K).
    expect([0.8, 1, 1.3].map((s) => scaleAt(s))).toEqual([
      '1.152',
      '1.440',
      '1.872',
    ]);
    expect([0.8, 1, 1.3].map((s) => scaleAt(s, 3840, 2160))).toEqual([
      '2.304',
      '2.880',
      '3.744',
    ]);
  });

  it('keeps the HUD of a phone held sideways at its floor', () => {
    const set = {};
    vi.stubGlobal('window', {
      innerWidth: 844,
      innerHeight: 390,
      devicePixelRatio: 1,
      location: { search: '' },
    });
    vi.stubGlobal('document', {
      documentElement: {
        style: { setProperty: (name, value) => (set[name] = value) },
      },
    });
    new ViewportScaling({
      refs: { canvas: { width: 800, height: 600, style: {} } },
      hud: () => null,
    }).updateViewportScaling({ force: true });
    expect(set['--hud-scale-effective']).toBe('0.820');
  });

  it('scales the menu whole above the 1440×900 it was approved in, never below', () => {
    const set = {};
    vi.stubGlobal('window', {
      innerWidth: 3840,
      innerHeight: 2160,
      devicePixelRatio: 1,
      location: { search: '' },
    });
    vi.stubGlobal('document', {
      documentElement: {
        style: { setProperty: (name, value) => (set[name] = value) },
      },
    });
    new ViewportScaling({
      refs: { canvas: { width: 800, height: 600, style: {} } },
      hud: () => null,
    }).updateViewportScaling({ force: true });
    expect(set['--menu-scale']).toBe('2.400');

    expect(
      [
        [1440, 900],
        [1920, 1080],
        [2560, 1080],
        [1366, 768],
        [844, 390],
      ].map(([w, h]) => menuScale(w, h))
    ).toEqual([1, 1.2, 1.2, 1, 1]);
    // Scaled, the box the menu lays out in is never under 1440×900, so no
    // small-window rule (menuTouch.css and the like) applies to it.
    for (const [w, h] of [
      [1920, 970],
      [2560, 1440],
      [3440, 1440],
      [3840, 2160],
      [1600, 2400],
      [5120, 1000],
    ]) {
      const scale = menuScale(w, h);
      expect(scale).toBeGreaterThan(1);
      expect(w / scale).toBeGreaterThanOrEqual(1440 - 1e-9);
      expect(h / scale).toBeGreaterThanOrEqual(900 - 1e-9);
    }
  });
});
