import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import PlayerSystem from '../../../src/modules/PlayerSystem.js';
import PhysicsSystem from '../../../src/modules/PhysicsSystem.js';
import { createEventBusMock } from '../../__helpers__/mocks.js';
import {
  cleanupGlobalState,
  setupGlobalMocks,
} from '../../__helpers__/setup.js';

describe('PlayerContact damage factor', () => {
  beforeEach(() => setupGlobalMocks());
  afterEach(() => cleanupGlobalState());

  // The hull a touch of this body costs the ship.
  const touchCost = (body) => {
    const player = new PlayerSystem({
      eventBus: createEventBusMock(),
      input: { takeStepFrame: vi.fn(() => ({})) },
    });
    player.position = { x: 400, y: 300 };
    player.velocity = { vx: 0, vy: 0 };
    const before = player.health;
    const physics = new PhysicsSystem({ eventBus: createEventBusMock() });
    const enemies = { applyDamage: vi.fn(() => ({ killed: false })) };
    physics.handlePlayerAsteroidCollision(
      player,
      {
        id: 'b',
        x: 410,
        y: 300,
        vx: -100,
        vy: 0,
        radius: 20,
        mass: 12,
        ...body,
      },
      enemies
    );
    return before - player.health;
  };

  it('a thrown rock hits with its thrower’s factor', () => {
    const plain = touchCost({});
    expect(touchCost({ damageFactor: 0.5 })).toBe(Math.round(plain * 0.5));
  });

  it('a boss body is softened by its factor, never hardened', () => {
    // At rest, so its plain touch stays under the boss hit's ceiling.
    const boss = { type: 'boss', isBoss: true, vx: 0 };
    const plain = touchCost(boss);
    expect(plain).toBeGreaterThan(0);
    expect(touchCost({ ...boss, damageFactor: 0.5 })).toBe(
      Math.round(plain * 0.5)
    );
    expect(touchCost({ ...boss, damageFactor: 3 })).toBe(plain);
  });

  it("hands the hull the body's centre as the point the hit came from", () => {
    const player = new PlayerSystem({
      eventBus: createEventBusMock(),
      input: { takeStepFrame: vi.fn(() => ({})) },
    });
    player.position = { x: 400, y: 300 };
    player.velocity = { vx: 0, vy: 0 };
    vi.spyOn(player, 'takeDamage');
    const body = { id: 'b', x: 410, y: 300, vx: 0, vy: 0, radius: 20 };
    new PhysicsSystem({
      eventBus: createEventBusMock(),
    }).handlePlayerAsteroidCollision(player, body, { applyDamage: vi.fn() });
    expect(player.takeDamage).toHaveBeenCalledWith(expect.any(Number), body, {
      x: body.x,
      y: body.y,
    });
  });
});
