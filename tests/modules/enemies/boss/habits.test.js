import { describe, expect, it } from 'vitest';

import {
  FAR_DISTANCE,
  FAR_HABIT,
  forgetHabits,
  watchHabits,
} from '../../../../src/modules/enemies/boss/habits.js';

const STEP = 1 / 60;
const boss = () => ({ x: 400, y: 300 });

const watch = (b, seconds, at) => {
  let habits;
  for (let f = 0; f < Math.round(seconds / STEP); f += 1) {
    habits = watchHabits(b, at, STEP);
  }
  return habits;
};

describe('the habits watcher', () => {
  it('counts the seconds the ship keeps far, and forgets them when it comes in', () => {
    const b = boss();
    const far = { x: 400 + FAR_DISTANCE + 10, y: 300 };
    expect(watch(b, FAR_HABIT - 0.5, far).far).toBe(false);
    const habits = watch(b, 0.5 + STEP, far);
    expect(habits.farFor).toBeCloseTo(FAR_HABIT + STEP, 5);
    expect(habits.far).toBe(true);
    const near = watch(b, STEP, { x: 400 + FAR_DISTANCE - 10, y: 300 });
    expect(near.farFor).toBe(0);
    expect(near.far).toBe(false);
  });

  it('learns nothing without a ship and forgets everything back in the pool', () => {
    const b = boss();
    watch(b, FAR_HABIT + 1, { x: 0, y: 0 });
    expect(watch(b, 1, null)).toMatchObject({ far: true });
    forgetHabits(b);
    expect(b.habits).toEqual({ farFor: 0, far: false });
  });
});
