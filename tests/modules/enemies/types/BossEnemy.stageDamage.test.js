import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { GamePools } from '../../../../src/core/GamePools.js';
import BossEnemy from '../../../../src/modules/enemies/types/BossEnemy.js';
import { WARDEN_KINDS } from '../../../../src/data/enemies/boss.js';
import { createHeadlessGame } from '../../../__helpers__/headlessGame.js';
import { installDomStubs } from '../../../__helpers__/domStubs.js';

// No boss's content has stage weights yet: Prime gets some here.
const WEIGHTS = [1, 2, 0.5];
vi.mock('../../../../src/data/enemies/boss.js', async (importOriginal) => {
  const original = await importOriginal();
  return {
    ...original,
    BOSS_KINDS: {
      ...original.BOSS_KINDS,
      prime: { ...original.BOSS_KINDS.prime, stageDamage: [1, 2, 0.5] },
    },
  };
});

// Contact and shots from the unrounded bases (45 and 35) times the factor.
const weighed = (factor) => [Math.round(45 * factor), Math.round(35 * factor)];
const damage = (boss) => [boss.contactDamage, boss.projectileDamage];

describe("a boss's damage weight per stage", () => {
  let restoreDom;
  beforeEach(() => {
    restoreDom = installDomStubs();
  });
  afterEach(() => {
    GamePools.releaseAll();
    restoreDom();
  });

  it('weighs contact, shots and its factor by the stage, from the unrounded bases', () => {
    const boss = new BossEnemy({ dependencies: { eventBus: { emit() {} } } });
    boss.initialize({ x: 400, y: 300, wave: 5, damageFactor: 0.25 });
    expect(damage(boss)).toEqual(weighed(0.25));

    boss.advancePhase();
    expect(damage(boss)).toEqual(weighed(0.25 * WEIGHTS[1]));
    // 23, not twice stage 1's rounded 11
    expect(boss.contactDamage).toBe(23);
    expect(boss.damageFactor).toBe(0.25 * WEIGHTS[1]);

    boss.advancePhase();
    expect(damage(boss)).toEqual(weighed(0.25 * WEIGHTS[2]));

    boss.resetForPool();
    boss.initialize({ x: 400, y: 300, wave: 5, damageFactor: 0.25 });
    expect(damage(boss)).toEqual(weighed(0.25));
  });

  it('comes back from a Retry with its stage weight, and the next stage still weighs right', () => {
    const game = createHeadlessGame();
    game.session.startNewRun({ source: 'test' });
    game.services.player.setInvulnerableTimer(1e9);
    const { enemies } = game.services;
    const bosses = () =>
      enemies.asteroids.filter((e) => e && !e.destroyed && e.type === 'boss');

    enemies.spawnBoss({ bossKind: 'prime', wave: 5, x: 400, y: 300 });
    bosses()[0].advancePhase();
    const factor = WARDEN_KINDS.prime.damageFactor;
    const before = [...damage(bosses()[0]), bosses()[0].damageFactor];
    expect(before).toEqual([
      ...weighed(factor * WEIGHTS[1]),
      factor * WEIGHTS[1],
    ]);

    const snapshot = game.session.snapshots.createDeathSnapshot();
    expect(game.session.snapshots.restoreFromSnapshot({ snapshot })).toBe(true);
    const restored = bosses()[0];
    expect(restored.currentPhase).toBe(1);
    expect([...damage(restored), restored.damageFactor]).toEqual(before);

    restored.advancePhase();
    expect(damage(restored)).toEqual(weighed(factor * WEIGHTS[2]));
  });
});
