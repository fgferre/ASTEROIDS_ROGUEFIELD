/**
 * The Braking System in a curve. While the main engine holds, the flank jets
 * work off the slide across the nose and nothing else, by the card's level
 * (its `flankCut`) and the RCS System's agility; under a turn alone, the
 * auto-brake works at TURN_BRAKE_SHARE of the whole brake.
 */

import { describe, expect, it } from 'vitest';
import brakingSystem from '../../../src/content/cards/braking_system.js';
import {
  BRAKE_WAIT_S,
  PlayerFlight,
  TURN_BRAKE_SHARE,
} from '../../../src/modules/player/flight.js';

const DT = 1 / 60;
const IDLE = { up: false, down: false, left: false, right: false };
// What each level of the card lands (its first effect's payload).
const LEVELS = brakingSystem.levels.map((level) => level.effects[0].payload);

// Nose along +x, sliding across it (+y) well under the top speed.
function makeFlight({ braking = 3, scheme = 'classic' } = {}) {
  const ship = {
    velocity: { vx: 20, vy: 40 },
    angle: 0,
    angularVelocity: 0,
    controlScheme: scheme,
  };
  const maneuvers = { dashTimer: 0, dashDecayTimer: 0 };
  const flight = new PlayerFlight({ ship, maneuvers, glide: true });
  // Braking System 3 lands a total × 2.0, level 1 × 1.3.
  flight.brakingDamping =
    flight.baseLinearDamping * ([0, 0.3, 0.6, 1][braking] ?? 0);
  flight.flankCut = LEVELS[braking - 1]?.flankCut ?? 0;
  const step = (input) => {
    const jets = flight.updateMovement(DT, { ...IDLE, ...input }).jets;
    return { ...ship.velocity, jets };
  };
  return { ship, flight, step };
}

describe('the flank cut', () => {
  it('with W held, works off the slide across the nose, the travel along it whole', () => {
    const cut = makeFlight();
    const bare = makeFlight({ braking: 0 });
    let slide = cut.ship.velocity.vy;
    for (let i = 0; i < 5; i += 1) {
      const a = cut.step({ up: true });
      const b = bare.step({ up: true });
      expect(Math.abs(a.vy)).toBeLessThan(Math.abs(slide));
      expect(a.vx).toBe(b.vx);
      expect(Math.hypot(b.vx, b.vy)).toBeLessThan(bare.flight.topSpeed);
      expect(a.jets.toPort).toBeGreaterThan(0);
      expect(a.jets.sideAuto).toBe(true);
      slide = a.vy;
    }
  });

  it('works off more at each level of the card, by its flankCut', () => {
    const worked = (braking) => {
      const { ship, step } = makeFlight({ braking });
      return ship.velocity.vy - step({ up: true }).vy;
    };
    const [one, two, three] = [1, 2, 3].map(worked);
    expect(one).toBeGreaterThan(0);
    expect(two).toBeGreaterThan(one);
    expect(three).toBeGreaterThan(two);
    expect(two / three).toBeCloseTo(LEVELS[1].flankCut / LEVELS[2].flankCut, 6);
    expect(one / three).toBeCloseTo(LEVELS[0].flankCut / LEVELS[2].flankCut, 6);
  });

  it('does nothing on a turn alone, no key, the strafe, the modern flight or without the card', () => {
    const cases = [
      [{}, { right: true }],
      [{}, {}],
      [{}, { up: true, strafeRight: true }],
      [{ scheme: 'modern' }, { up: true }],
      [{ braking: 0 }, { up: true }],
    ];
    cases.forEach(([setup, input]) => {
      const a = makeFlight(setup);
      const b = makeFlight({ ...setup, braking: 0 });
      for (let i = 0; i < 5; i += 1) {
        const { vx, vy } = a.step(input);
        const { vx: bx, vy: by } = b.step(input);
        expect([vx, vy]).toEqual([bx, by]);
      }
    });
  });

  it('keeps working BRAKE_WAIT_S after the engine lets go, then stops; never after a strafe', () => {
    // a push along the slide's own direction is the auto-brake; the cut is not
    const offCourse = (before, after) =>
      Math.abs(
        (after.vx - before.vx) * before.vy - (after.vy - before.vy) * before.vx
      );
    const wait = Math.round(BRAKE_WAIT_S / DT);
    const { ship, step } = makeFlight();
    step({ up: true });
    for (let i = 0; i < wait; i += 1) {
      const before = { ...ship.velocity };
      const after = step({ left: true });
      expect(offCourse(before, after)).toBeGreaterThan(1e-3);
    }
    for (let i = 0; i < 5; i += 1) {
      const before = { ...ship.velocity };
      const after = step({ left: true });
      expect(offCourse(before, after)).toBeLessThan(1e-9);
    }

    const strafed = makeFlight();
    const bare = makeFlight({ braking: 0 });
    [{ strafeRight: true }, { left: true }, { left: true }].forEach((input) => {
      expect(strafed.step(input)).toEqual(bare.step(input));
    });
  });

  it('is whole at half stick', () => {
    const cutOf = (input) => {
      const { ship, step } = makeFlight();
      return ship.velocity.vy - step(input).vy;
    };
    const keys = cutOf({ up: true });
    expect(keys).toBeGreaterThan(0);
    expect(cutOf({ pad: true, moveY: -0.63 })).toBeCloseTo(keys, 9);
  });

  it('follows the RCS System, never past what the flank jets give', () => {
    // the slide one step of W works off, at the RCS System's agility
    const worked = (agility) => {
      const { flight, step } = makeFlight();
      flight.agility = agility;
      return 40 - step({ up: true }).vy;
    };
    expect(worked(1.9)).toBeCloseTo(worked(1) * 1.9, 6);
    // the card's level 3 asks the flank jets' whole push, no more
    const { flight, step } = makeFlight();
    flight.agility = 1.9;
    expect(step({ up: true }).jets.toPort).toBeCloseTo(LEVELS[2].flankCut, 9);
  });

  it('never works together with the auto-brake', () => {
    const { ship, flight, step } = makeFlight();
    let peak = 0;
    [
      [{ up: true }, 20],
      [{}, 40],
    ].forEach(([input, steps]) => {
      for (let i = 0; i < steps; i += 1) {
        const before = ship.velocity.vx;
        const { vx } = step(input);
        const cutting = flight.engineOff < BRAKE_WAIT_S;
        // the cut works across the nose only: along it, nothing but the pilot
        if (cutting && !input.up) expect(vx).toBe(before);
        // the auto-brake waits for the cut to end
        if (flight.coast >= BRAKE_WAIT_S) expect(cutting).toBe(false);
        peak = Math.max(peak, vx);
      }
    });
    expect(ship.velocity.vx).toBeLessThan(peak);
  });
});

describe('the brake under a turn alone', () => {
  const speedAfter = (setup, input, steps) => {
    const { step } = makeFlight(setup);
    let last;
    for (let i = 0; i < steps; i += 1) last = step(input);
    return { speed: Math.hypot(last.vx, last.vy), jets: last.jets };
  };
  const WAIT = Math.ceil(BRAKE_WAIT_S / DT) + 1;
  const start = Math.hypot(20, 40);

  it('waits BRAKE_WAIT_S after the engine, then brakes at TURN_BRAKE_SHARE of the whole brake', () => {
    expect(speedAfter({}, { left: true }, WAIT - 2).speed).toBe(start);
    const weak = speedAfter({}, { left: true }, WAIT + 6);
    expect(weak.speed).toBeLessThan(start);
    expect(
      weak.jets.main + weak.jets.aux + weak.jets.toPort + weak.jets.toStarboard
    ).toBeGreaterThan(0);
    // hands off, the whole brake: the same steps shed more than the weak one
    const whole = speedAfter({}, {}, WAIT + 6);
    expect(whole.speed).toBeLessThan(weak.speed);
    expect(TURN_BRAKE_SHARE).toBe(0.3);
  });

  it('never brakes with the engine, the retro or the strafe held, or without the card', () => {
    [
      [{}, { up: true, left: true }],
      [{}, { down: true, left: true }],
      [{}, { left: true, strafeRight: true }],
      [{ braking: 0 }, { left: true }],
    ].forEach(([setup, input]) => {
      const { speed } = speedAfter(setup, input, 60);
      expect(speed).toBeGreaterThanOrEqual(start - 1e-9);
    });
  });
});
