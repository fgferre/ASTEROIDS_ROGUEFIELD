import { describe, expect, it } from 'vitest';
import {
  SIGNAL,
  signalPulse,
  twinkle,
} from '../../../src/modules/render3d/story/storySignal.js';

describe('the story signal', () => {
  it('peaks on each whole period, when its sound plays', () => {
    for (const beat of [0, 1, 7]) {
      expect(signalPulse(beat * SIGNAL.period)).toBeCloseTo(1);
      expect(signalPulse((beat + 0.5) * SIGNAL.period)).toBeCloseTo(0);
    }
  });

  it('twinkles gently: near 1, no jump between frames', () => {
    let last = twinkle(0, 0.7);
    for (let time = 1 / 60; time < 20; time += 1 / 60) {
      const now = twinkle(time, 0.7);
      expect(now).toBeGreaterThan(0.84);
      expect(now).toBeLessThan(1.16);
      expect(Math.abs(now - last)).toBeLessThan(0.02);
      last = now;
    }
  });
});
