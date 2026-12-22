import { describe, expect, it } from 'vitest';
import { mirrorAfterburn } from '../../../src/modules/render3d/afterburnMirror.js';
import THREE from '../../../src/modules/render3d/three.js';

const REACH = 26;

// A dash's strip as CardEffects lays it: a point every 8 px, joined.
function strip(life, maxLife = 0.6) {
  return Array.from({ length: 6 }, (_, i) => ({
    x: 200 + i * 8,
    y: 300,
    life,
    maxLife,
    joined: i > 0,
  }));
}

// Records what the strip draws.
function draw(trail) {
  const glows = [];
  const quads = [];
  const streaks = [];
  mirrorAfterburn(THREE, trail, REACH, {
    glow: {
      push: (x, h, y, rgb, size, alpha) =>
        glows.push({ x, h, y, rgb: [...rgb], size, alpha }),
    },
    ribbons: {
      tubeQuad: (...args) => quads.push({ w0: args[4], g0: args[5] }),
      streak: () => streaks.push(1),
    },
  });
  // the floor glow is the one wider than the line's reach
  const floor = glows.filter((g) => g.size >= REACH * 2);
  const embers = glows.filter((g) => g.size < REACH * 2);
  return { floor, embers, quads, streaks };
}

const mean = (list, pick) =>
  list.reduce((sum, item) => sum + pick(item), 0) / list.length;

describe('afterburn mirror', () => {
  it('lights the floor over the whole reach it burns and throws embers', () => {
    const { floor, embers, quads } = draw(strip(0.6));
    expect(floor).toHaveLength(6); // one soft light per point
    floor.forEach((g) => expect(g.h).toBeLessThan(1)); // on the floor
    expect(quads.length).toBeGreaterThan(0); // the hot band along the line
    expect(embers.length).toBeGreaterThan(0);
    expect(embers.some((g) => g.h > floor[0].h + 1)).toBe(true); // popping up
  });

  it('cools with its life: dimmer and redder, the band thinner', () => {
    const hot = draw(strip(0.55));
    const cold = draw(strip(0.15));
    const green = (g) => g.rgb[1] / g.rgb[0];
    expect(mean(cold.floor, (g) => g.alpha)).toBeLessThan(
      mean(hot.floor, (g) => g.alpha)
    );
    expect(mean(cold.floor, green)).toBeLessThan(mean(hot.floor, green));
    expect(mean(cold.quads, (q) => q.w0 * q.g0)).toBeLessThan(
      mean(hot.quads, (q) => q.w0 * q.g0)
    );
  });

  it('fades to nothing as its damage ends, and draws nothing after', () => {
    const last = draw(strip(0.0002));
    [...last.floor, ...last.embers].forEach((g) =>
      expect(g.alpha).toBeLessThan(0.002)
    );
    last.quads.forEach((q) => expect(q.g0).toBeLessThan(0.01));

    const { floor, embers, quads, streaks } = draw([]);
    expect(floor.length + embers.length + quads.length).toBe(0);
    expect(streaks).toHaveLength(0);
  });
});
