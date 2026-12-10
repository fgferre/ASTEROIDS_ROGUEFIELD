import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { setField } from '../../src/core/field.js';
import PlayerSystem from '../../src/modules/PlayerSystem.js';
import { createEventBusMock } from '../__helpers__/mocks.js';
import { cleanupGlobalState, setupGlobalMocks } from '../__helpers__/setup.js';

// The ship's edge: a walled field holds it at the wall, sliding; today's
// field wraps it to the other side.
const DT = 1 / 60;

function makePlayer(position, velocity) {
  const player = new PlayerSystem({
    eventBus: createEventBusMock(),
    input: { takeStepFrame: () => ({}) },
  });
  player.position = { ...position };
  player.velocity = { ...velocity };
  return player;
}

describe('PlayerSystem at the field edge', () => {
  beforeEach(() => setupGlobalMocks());
  afterEach(() => {
    setField();
    cleanupGlobalState();
  });

  it('a wall stops the ship at its hull and lets it slide along', () => {
    setField({ width: 1600, height: 1200, edges: 'walls' });
    const player = makePlayer({ x: 1590, y: 600 }, { vx: 300, vy: -120 });
    const radius = player.getHullBoundingRadius();

    for (let i = 0; i < 30; i += 1) player.updatePosition(DT);

    expect(player.position.x).toBe(1600 - radius);
    expect(player.velocity.vx).toBe(0);
    expect(player.velocity.vy).toBe(-120);
    expect(player.position.y).toBeCloseTo(600 - 120 * 30 * DT, 6);
  });

  it('a corner stops it on both axes; heading away it leaves the wall', () => {
    setField({ width: 1600, height: 1200, edges: 'walls' });
    const player = makePlayer({ x: 2, y: 3 }, { vx: -50, vy: -50 });
    const radius = player.getHullBoundingRadius();

    player.updatePosition(DT);
    expect(player.position).toEqual({ x: radius, y: radius });
    expect(player.velocity).toEqual({ vx: 0, vy: 0 });

    player.velocity = { vx: 60, vy: 0 };
    player.updatePosition(DT);
    expect(player.position.x).toBeCloseTo(radius + 1, 6);
    expect(player.velocity.vx).toBe(60);
  });

  it("today's field still wraps the ship to the other side", () => {
    const player = makePlayer({ x: 799, y: 300 }, { vx: 120, vy: 0 });

    player.updatePosition(DT);

    expect(player.position.x).toBe(0);
    expect(player.velocity.vx).toBe(120);
  });
});
