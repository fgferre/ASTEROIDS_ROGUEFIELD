import { afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { GamePools } from '../../src/core/GamePools.js';
import { lance, makeCombat, makeEnemy } from '../__helpers__/combatRig.js';
import { setupGlobalMocks, cleanupGlobalState } from '../__helpers__/setup.js';

// A Shade in phase (intangible) is not moved, slowed or spread from by the
// Field and Thermal cards; the card timers keep running down.

describe('Field and Thermal cards on a Shade in phase', () => {
  beforeAll(() => {
    if (!GamePools.initialized) GamePools.initialize();
  });
  beforeEach(() => setupGlobalMocks());
  afterEach(() => {
    GamePools.releaseAll();
    cleanupGlobalState();
  });

  it('Solar Flare: a burning Shade in phase spreads to nobody, a solid one still does', () => {
    const spreadFrom = (intangible) => {
      const target = makeEnemy('t', 0, 0, { intangible });
      const neighbour = makeEnemy('n', 50, 0);
      const { combat, eventBus } = makeCombat([target, neighbour]);
      eventBus.emit('apex-unlocked', { family: 'thermal' });
      combat.processBulletHit(lance(), target, combat.cachedEnemies);
      combat.updateWeaponEffects(0.4); // the target's first tick
      return combat.cards.burns.has(neighbour);
    };
    expect(spreadFrom(true)).toBe(false);
    expect(spreadFrom(false)).toBe(true);
  });

  it('Singularity Lance: a Shade in phase is not pulled while the pull runs down, and is once solid', () => {
    const run = (phasedFor) => {
      const target = makeEnemy('t', 0, 0);
      const shade = makeEnemy('n', 75, 0);
      const { combat, eventBus } = makeCombat([target, shade]);
      eventBus.emit('apex-unlocked', { family: 'field' });
      combat.processBulletHit(
        lance({ x: -10, vx: 0 }),
        target,
        combat.cachedEnemies
      );
      shade.intangible = true; // it slips into phase after the pull began
      for (let i = 0; i < 5; i += 1) {
        if (i === phasedFor) shade.intangible = false;
        combat.updateWeaponEffects(0.1);
      }
      return { x: shade.x, pulls: combat.cards.pulls.size };
    };
    expect(run(5)).toEqual({ x: 75, pulls: 0 }); // phased throughout: timer ran out
    expect(run(2).x).toBeCloseTo(75 - 0.3 * 160, 6); // solid for the last 0.3 s
  });

  it('Gravitic Lance: a Shade in phase is not slowed while the slow runs down, and is once solid', () => {
    const run = (phasedFor) => {
      const target = makeEnemy('t', 0, 0, { vx: 100 });
      const { combat, eventBus } = makeCombat([target]);
      eventBus.emit('synergy-unlocked', { family: 'field' });
      combat.processBulletHit(lance({ vx: 0 }), target, combat.cachedEnemies);
      target.intangible = true; // it slips into phase after the slow began
      for (let i = 0; i < 4; i += 1) {
        if (i === phasedFor) target.intangible = false;
        target.x += target.vx * 0.1;
        combat.updateWeaponEffects(0.1);
      }
      return target.x;
    };
    expect(run(4)).toBeCloseTo(40, 6); // phased throughout: full speed
    expect(run(2)).toBeCloseTo(0.2 * 100 + 0.2 * 60, 6); // slowed for the last 0.2 s
  });
});
