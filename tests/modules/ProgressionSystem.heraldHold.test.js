/**
 * A level-up right after a Herald's defeat waits for its 3D death: no pick
 * screen opens until LEVEL_UP_HOLD_AFTER_HERALD_SECONDS have run since the
 * kill. The hold is a floor under the usual delay, not added to it.
 */

import { describe, expect, it } from 'vitest';
import {
  LEVEL_UP_HOLD_AFTER_HERALD_SECONDS as HOLD,
  LEVEL_UP_SCREEN_DELAY_SECONDS as DELAY,
} from '../../src/core/GameConstants.js';
import RandomService from '../../src/core/RandomService.js';
import ProgressionSystem from '../../src/modules/ProgressionSystem.js';
import { BREAK_SECONDS } from '../../src/modules/render3d/dissolve.js';
import { createEventBusMock } from '../__helpers__/mocks.js';

const STEP = 1 / 60;

function table() {
  const eventBus = createEventBusMock({ withSpies: false });
  const progression = new ProgressionSystem({
    random: new RandomService(7),
    eventBus,
    player: {},
    ui: {},
    effects: {},
    'xp-orbs': { attachProgression: () => {} },
  });
  const opened = [];
  eventBus.on('upgrade-options-ready', ({ level }) => opened.push(level));
  let clock = 0;
  const run = (seconds) => {
    for (let t = 0; t < seconds - 1e-9; t += STEP) {
      progression.update(STEP);
      clock += STEP;
    }
  };
  // Seconds of simulation until the next screen opens (or `max`).
  const untilOpen = (max = 5) => {
    const start = clock;
    const before = opened.length;
    while (opened.length === before && clock - start < max) run(STEP);
    return clock - start;
  };
  const levelUp = () =>
    progression.collectXP(
      progression.experienceToNext - progression.experience
    );
  const heraldDies = () => eventBus.emit('herald-defeated', { kind: 'dust' });
  return { progression, opened, run, untilOpen, levelUp, heraldDies };
}

describe('the level-up screen after a Herald', () => {
  // The death runs on real time and the hold on the simulation's, which the
  // kill's hit-stop and the level-up slow motion stretch: a little under the
  // death's length covers it. A longer death must bring this number along.
  it("stays tied to the length of the Herald's drawn death", () => {
    expect(HOLD).toBeGreaterThan(BREAK_SECONDS * 0.75);
    expect(HOLD).toBeLessThanOrEqual(BREAK_SECONDS);
  });

  it('opens after the usual delay with no Herald death near', () => {
    const t = table();
    t.levelUp();
    expect(t.untilOpen()).toBeCloseTo(DELAY, 1);
  });

  it('waits for the death when the level comes with the kill, or was already waiting', () => {
    const t = table();
    t.heraldDies();
    t.levelUp();
    expect(t.untilOpen()).toBeCloseTo(HOLD, 1);

    const u = table();
    u.levelUp();
    u.run(DELAY / 2);
    u.heraldDies();
    expect(u.untilOpen()).toBeCloseTo(HOLD, 1);
  });

  it('is a floor, not added: a late level waits only for what is left', () => {
    const t = table();
    t.heraldDies();
    t.run(HOLD - 0.2);
    t.levelUp();
    expect(t.untilOpen()).toBeCloseTo(0.2, 1);

    // Past the death, a level opens after the usual delay.
    const u = table();
    u.heraldDies();
    u.run(HOLD + 0.5);
    u.levelUp();
    expect(u.untilOpen()).toBeCloseTo(DELAY, 1);
  });

  it('takes the later of two Herald deaths, not their sum', () => {
    const t = table();
    t.heraldDies();
    t.run(0.5);
    t.heraldDies();
    t.levelUp();
    expect(t.untilOpen()).toBeCloseTo(HOLD, 1);
  });

  it('is cleared by a new run and by a Retry', () => {
    const t = table();
    t.heraldDies();
    t.progression.reset();
    t.levelUp();
    expect(t.untilOpen()).toBeCloseTo(DELAY, 1);

    const u = table();
    u.levelUp();
    const snapshot = u.progression.serialize();
    u.heraldDies();
    u.progression.deserialize(snapshot);
    expect(u.untilOpen()).toBeCloseTo(DELAY, 1);
  });
});
