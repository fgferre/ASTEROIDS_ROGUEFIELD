/**
 * TEST (15/12): the flank cut. With the Braking System, while the main engine
 * holds, the flank jets work off the slide across the nose and nothing else;
 * strength 0 is today's flight.
 */

import { describe, expect, it } from 'vitest';
import {
  BRAKE_WAIT_S,
  PlayerFlight,
} from '../../../src/modules/player/flight.js';

const DT = 1 / 60;
const IDLE = { up: false, down: false, left: false, right: false };

// Nose along +x, sliding across it (+y) well under the top speed.
function makeFlight({
  strength = 2,
  braking = 3,
  scheme = 'classic',
  turn = 0,
} = {}) {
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
  flight.curveBrake = strength;
  flight.turnBrake = turn;
  const step = (input) => {
    const jets = flight.updateMovement(DT, { ...IDLE, ...input }).jets;
    return { ...ship.velocity, jets };
  };
  return { ship, flight, step };
}

describe('the flank cut', () => {
  it('with W held, works off the slide across the nose, the travel along it whole', () => {
    const cut = makeFlight();
    const today = makeFlight({ strength: 0 });
    let slide = cut.ship.velocity.vy;
    for (let i = 0; i < 5; i += 1) {
      const a = cut.step({ up: true });
      const b = today.step({ up: true });
      expect(Math.abs(a.vy)).toBeLessThan(Math.abs(slide));
      expect(a.vx).toBe(b.vx);
      expect(Math.hypot(b.vx, b.vy)).toBeLessThan(today.flight.topSpeed);
      expect(a.jets.toPort).toBeGreaterThan(0);
      expect(a.jets.sideAuto).toBe(true);
      slide = a.vy;
    }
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
      const b = makeFlight({ ...setup, strength: 0 });
      for (let i = 0; i < 5; i += 1) {
        expect(a.step(input)).toEqual(b.step(input));
      }
    });
  });

  it('keeps working BRAKE_WAIT_S after the engine lets go, then stops; never after a strafe', () => {
    const wait = Math.round(BRAKE_WAIT_S / DT);
    const { step } = makeFlight();
    step({ up: true });
    let slide = step({ left: true }).vy;
    for (let i = 1; i < wait; i += 1) {
      const { vy } = step({ left: true });
      expect(vy).toBeLessThan(slide);
      slide = vy;
    }
    expect(step({ left: true }).vy).toBe(slide);

    const strafed = makeFlight();
    const today = makeFlight({ strength: 0 });
    [{ strafeRight: true }, { left: true }, { left: true }].forEach((input) => {
      expect(strafed.step(input)).toEqual(today.step(input));
    });
  });

  it('is whole at half stick', () => {
    const cutOf = (setup, input) => {
      const { ship, step } = makeFlight(setup);
      return ship.velocity.vy - step(input).vy;
    };
    const keys = cutOf({}, { up: true });
    expect(keys).toBeGreaterThan(0);
    expect(cutOf({}, { pad: true, moveY: -0.63 })).toBeCloseTo(keys, 9);
  });

  it('follows the RCS System when told, never past what the flank jets give', () => {
    // the slide one step of W works off, RCS System 3 (agility 1.9)
    const worked = (strength, follows) => {
      const { flight, step } = makeFlight({ strength });
      flight.agility = 1.9;
      flight.cutFollowsRcs = follows;
      return 40 - step({ up: true }).vy;
    };
    expect(worked(2, true)).toBeCloseTo(worked(2, false) * 1.9, 6);
    // strength 3 at Braking System 3 asks 1.4 × the flank jets: held to them
    expect(worked(3, true)).toBeCloseTo(worked(2, true), 6);
    expect(worked(3, false)).toBeCloseTo(worked(2, false) * 1.4, 6);
  });

  it('at strength 0 flies as today: the engine held, the slide across the nose stays', () => {
    const { step } = makeFlight({ strength: 0 });
    [{ up: true }, { down: true }, { up: true, left: true }].forEach(
      (input) => {
        const { vy, jets } = step(input);
        expect(vy).toBe(40);
        expect(jets.toPort + jets.toStarboard).toBe(0);
      }
    );
  });
});

// TEST (17/12): the brake under a turn alone, by way 0 (today), 1 and 2.
describe('the brake under a turn alone', () => {
  const speedAfter = (setup, inputs) => {
    const { step } = makeFlight({ strength: 0, ...setup });
    let last;
    inputs.forEach(([input, steps]) => {
      for (let i = 0; i < steps; i += 1) last = step(input);
    });
    return { speed: Math.hypot(last.vx, last.vy), jets: last.jets };
  };
  const WAIT = Math.ceil(BRAKE_WAIT_S / DT) + 1;
  const start = Math.hypot(20, 40);

  it('way 0 keeps the speed for as long as the turn holds', () => {
    expect(speedAfter({ turn: 0 }, [[{ left: true }, 120]]).speed).toBe(start);
  });

  it('waits BRAKE_WAIT_S after the engine, then brakes: weakly at 1, whole at 2', () => {
    [1, 2].forEach((turn) => {
      const waiting = speedAfter({ turn }, [[{ left: true }, WAIT - 2]]);
      expect(waiting.speed).toBe(start);
    });
    const weak = speedAfter({ turn: 1 }, [[{ left: true }, WAIT + 6]]);
    const whole = speedAfter({ turn: 2 }, [[{ left: true }, WAIT + 6]]);
    expect(weak.speed).toBeLessThan(start);
    expect(whole.speed).toBeLessThan(weak.speed);
    expect(
      whole.jets.main +
        whole.jets.aux +
        whole.jets.toPort +
        whole.jets.toStarboard
    ).toBeGreaterThan(0);
  });

  it('never brakes with the engine, the retro or the strafe held, or without the card', () => {
    [
      [{ turn: 2 }, { up: true, left: true }],
      [{ turn: 2 }, { down: true, left: true }],
      [{ turn: 2 }, { left: true, strafeRight: true }],
      [{ turn: 2, braking: 0 }, { left: true }],
    ].forEach(([setup, input]) => {
      const a = speedAfter(setup, [[input, 60]]);
      const b = speedAfter({ ...setup, turn: 0 }, [[input, 60]]);
      expect(a.speed).toBe(b.speed);
    });
  });
});
