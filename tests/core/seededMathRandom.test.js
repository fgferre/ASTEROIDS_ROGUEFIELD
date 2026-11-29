/* eslint-disable no-restricted-properties -- these tests read the swapped global Math.random */
import { describe, expect, it } from 'vitest';
import {
  createSeeded,
  createSeededStream,
  drain,
  runSlice,
} from '../../src/core/seededMathRandom.js';

// A counting generator: 0.1, 0.2, 0.3 …
function counter() {
  let n = 0;
  return () => (n += 1) / 10;
}

describe('createSeeded', () => {
  it('hands Math.random to the generator for the synchronous call only', () => {
    const original = Math.random;
    const seeded = createSeeded(counter());
    expect(seeded(() => [Math.random(), Math.random()])).toEqual([0.1, 0.2]);
    expect(Math.random).toBe(original);
  });

  it('puts Math.random back when the build throws', () => {
    const original = Math.random;
    const seeded = createSeeded(counter());
    expect(() =>
      seeded(() => {
        throw new Error('build');
      })
    ).toThrow('build');
    expect(Math.random).toBe(original);
  });

  it('refuses an async build in dev, Math.random already back', () => {
    const original = Math.random;
    const seeded = createSeeded(counter());
    expect(() => seeded(async () => {})).toThrow(/async/);
    expect(Math.random).toBe(original);
  });
});

describe('runSlice', () => {
  it('continues one stream slice after slice, as a build at once draws it', () => {
    function* build(out) {
      for (let i = 0; i < 4; i += 1) {
        out.push(Math.random());
        yield;
      }
      return out;
    }
    const whole = createSeeded(counter())(() => drain(build([])));
    const seeded = createSeeded(counter());
    const sliced = [];
    const iterator = build(sliced);
    const original = Math.random;
    let slices = 0;
    // budget 0: one step a slice; the page may draw between them
    while (!runSlice(seeded, iterator, 0)) {
      slices += 1;
      expect(Math.random).toBe(original);
    }
    expect(slices).toBe(4);
    expect(sliced).toEqual(whole);
  });
});

describe('createSeededStream', () => {
  it('gives its users one stream in turn: the menu feeds it, the renderer draws on', () => {
    const stream = createSeededStream();
    stream.use(counter());
    const menu = stream.seeded(() => Math.random());
    const renderer = stream.seeded(() => [Math.random(), Math.random()]);
    expect([menu, ...renderer]).toEqual([0.1, 0.2, 0.3]);
  });
});
