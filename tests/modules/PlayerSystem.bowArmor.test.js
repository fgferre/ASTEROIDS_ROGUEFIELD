import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import PlayerSystem, {
  BOSS_HIT_CEILING,
} from '../../src/modules/PlayerSystem.js';
import { bastion, defaultHull } from '../../src/data/shipModels.js';
import { createEventBusMock } from '../__helpers__/mocks.js';
import { cleanupGlobalState, setupGlobalMocks } from '../__helpers__/setup.js';

const { arc, reduction } = bastion.trait.bowArmor;

// A ship at (400, 300) nose to the right, on `hull`.
const makeShip = (hull = bastion) => {
  const player = new PlayerSystem({
    eventBus: createEventBusMock(),
    input: { takeStepFrame: vi.fn(() => ({})) },
  });
  player.setHull(hull);
  player.position = { x: 400, y: 300 };
  player.angle = 0;
  return player;
};

// The point 50 px from the ship at `degrees` off its nose.
const at = (degrees) => ({
  x: 400 + 50 * Math.cos((degrees * Math.PI) / 180),
  y: 300 + 50 * Math.sin((degrees * Math.PI) / 180),
});

const hullLost = (player, amount, source, from) => {
  const before = player.health;
  player.takeDamage(amount, source, from);
  return before - player.health;
};

describe("the Bastion's bow armour", () => {
  beforeEach(() => setupGlobalMocks());
  afterEach(() => cleanupGlobalState());

  it('softens a hit inside the bow arc, either side, and not outside it', () => {
    const soft = 60 * (1 - reduction);
    expect(hullLost(makeShip(), 60, null, at(0))).toBeCloseTo(soft, 6);
    expect(hullLost(makeShip(), 60, null, at(arc / 2 - 1))).toBeCloseTo(
      soft,
      6
    );
    expect(hullLost(makeShip(), 60, null, at(-(arc / 2 - 1)))).toBeCloseTo(
      soft,
      6
    );
    expect(hullLost(makeShip(), 60, null, at(arc / 2 + 1))).toBe(60);
    expect(hullLost(makeShip(), 60, null, at(180))).toBe(60);
    // The nose turned away: the same point is now off the bow.
    const turned = makeShip();
    turned.angle = Math.PI;
    expect(hullLost(turned, 60, null, at(0))).toBe(60);
  });

  it('softens nothing without a point, and no other hull has it', () => {
    expect(hullLost(makeShip(), 60, null, null)).toBe(60);
    expect(hullLost(makeShip(), 60, null, { x: 400, y: 300 })).toBe(60);
    expect(hullLost(makeShip(defaultHull), 60, null, at(0))).toBe(60);
  });

  it('with the shield up, softens only what passes the shield', () => {
    const player = makeShip();
    player.shield.isShieldActive = true;
    player.shield.shieldMaxHP = 50;
    player.shield.shieldHP = 20;
    expect(hullLost(player, 60, null, at(0))).toBeCloseTo(
      40 * (1 - reduction),
      6
    );
  });

  it("softens a boss's hit before its ceiling", () => {
    const boss = { type: 'boss' };
    const ceiling = BOSS_HIT_CEILING * makeShip().maxHealth;
    expect(hullLost(makeShip(), 200, boss, at(0))).toBe(ceiling);
    expect(hullLost(makeShip(), 30, boss, at(0))).toBeCloseTo(
      30 * (1 - reduction),
      6
    );
    expect(hullLost(makeShip(), 30, boss, at(180))).toBe(ceiling);
  });
});
