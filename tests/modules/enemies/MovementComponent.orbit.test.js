import { describe, expect, it } from 'vitest';
import { MovementComponent } from '../../../src/modules/enemies/components/MovementComponent.js';
import { HUNTER_COMPONENTS } from '../../../src/content/enemies/hunter.js';
import weaver from '../../../src/content/enemies/weaver.js';
import nullBoss from '../../../src/content/bosses/null.js';

// The orbit's radial pull: a centripetal term bends the path onto a circle of
// the preferred distance, and a spring pulls an enemy that is too far in and
// pushes one that is too close out.
const DT = 1 / 60;
const SHIP = { x: 400, y: 300 };
const PREFERRED = HUNTER_COMPONENTS.movement.preferredDistance;

const distanceAfter = (config, startDistance, seconds) => {
  const movement = new MovementComponent(config);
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

describe('orbit radial pull', () => {
  it('an enemy that starts too far ends closer to the preferred distance', () => {
    const start = 400;
    expect(
      Math.abs(distanceAfter(HUNTER_COMPONENTS.movement, start, 10) - PREFERRED)
    ).toBeLessThan(Math.abs(start - PREFERRED));
  });

  it('an enemy that starts too close ends farther from the ship', () => {
    const start = 80;
    expect(distanceAfter(HUNTER_COMPONENTS.movement, start, 5)).toBeGreaterThan(
      start
    );
  });

  it.each([
    ['Hunter', HUNTER_COMPONENTS.movement],
    ['Weaver', weaver.components.movement],
    ["Warden Null's second stage", nullBoss.movementPhases[1]],
  ])('%s circles at its preferred distance', (_, config) => {
    const { preferredDistance } = config;
    expect(
      Math.abs(distanceAfter(config, 400, 15) - preferredDistance)
    ).toBeLessThan(preferredDistance * 0.05);
  });
});
