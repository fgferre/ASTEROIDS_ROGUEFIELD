import { describe, expect, it } from 'vitest';
import { MovementComponent } from '../../../src/modules/enemies/components/MovementComponent.js';
import { HUNTER_COMPONENTS } from '../../../src/content/enemies/hunter.js';

// The orbit's radial spring pulls an enemy that is too far in and pushes
// one that is too close out, toward the preferred distance.
const DT = 1 / 60;
const SHIP = { x: 400, y: 300 };
const PREFERRED = HUNTER_COMPONENTS.movement.preferredDistance;

const distanceAfter = (startDistance, seconds) => {
  const movement = new MovementComponent(HUNTER_COMPONENTS.movement);
  const enemy = {
    type: 'drone',
    radius: 12,
    x: SHIP.x - startDistance,
    y: SHIP.y,
    vx: 0,
    vy: 0,
    rotation: 0,
    orbitDirection: 1,
  };
  for (let i = 0; i < seconds * 60; i += 1) {
    movement.update({ enemy, deltaTime: DT, playerPosition: SHIP });
  }
  return Math.hypot(enemy.x - SHIP.x, enemy.y - SHIP.y);
};

describe('orbit radial spring', () => {
  it('an enemy that starts too far ends closer to the preferred distance', () => {
    const start = 400;
    expect(Math.abs(distanceAfter(start, 10) - PREFERRED)).toBeLessThan(
      Math.abs(start - PREFERRED)
    );
  });

  it('an enemy that starts too close ends farther from the ship', () => {
    const start = 80;
    expect(distanceAfter(start, 5)).toBeGreaterThan(start);
  });
});
