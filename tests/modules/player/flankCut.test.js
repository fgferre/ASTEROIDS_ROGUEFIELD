/**
 * TEST (15/12): the flank cut. With the Braking System, while the main engine
 * holds, the flank jets work off the slide across the nose and nothing else;
 * strength 0 is today's flight.
 */

import { describe, expect, it } from 'vitest';
import { PlayerFlight } from '../../../src/modules/player/flight.js';

const DT = 1 / 60;
const IDLE = { up: false, down: false, left: false, right: false };

// Nose along +x, sliding across it (+y) well under the top speed.
function makeFlight({ strength = 2, braking = 3, scheme = 'classic' } = {}) {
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
