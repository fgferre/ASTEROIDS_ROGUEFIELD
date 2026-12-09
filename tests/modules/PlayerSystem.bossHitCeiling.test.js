import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import PlayerSystem, {
  BOSS_HIT_CEILING,
} from '../../src/modules/PlayerSystem.js';
import { createEventBusMock } from '../__helpers__/mocks.js';
import { cleanupGlobalState, setupGlobalMocks } from '../__helpers__/setup.js';
import { GamePools } from '../../src/core/GamePools.js';
import { createHeadlessGame } from '../__helpers__/headlessGame.js';
import { installDomStubs } from '../__helpers__/domStubs.js';

const makePlayer = (dependencies = {}) =>
  new PlayerSystem({
    eventBus: createEventBusMock(),
    input: { takeStepFrame: vi.fn(() => ({})) },
    ...dependencies,
  });

// What one hit of `amount` from `source` takes off a full hull.
const hullLost = (source, amount = 60, dependencies) => {
  const player = makePlayer(dependencies);
  player.takeDamage(amount, source);
  return player.maxHealth - player.health;
};

describe("one boss hit's ceiling on the hull", () => {
  beforeEach(() => setupGlobalMocks());
  afterEach(() => cleanupGlobalState());

  it('stops a hit from the boss, its shot or a hazard at the ceiling', () => {
    const ceiling = BOSS_HIT_CEILING * makePlayer().maxHealth;
    expect(hullLost({ type: 'boss', bossKind: 'interdictor' })).toBe(ceiling);
    // a shot's source is a copy: { id, type, wave }
    expect(hullLost({ id: 7, type: 'boss', wave: 9 })).toBe(ceiling);
    expect(hullLost({ type: 'boss' }, 10)).toBe(10);
  });

  it('stops a rock the Quarry Maw threw at the ceiling', () => {
    const ceiling = BOSS_HIT_CEILING * makePlayer().maxHealth;
    expect(hullLost({ type: 'asteroid', damageFactor: 1.2 })).toBe(ceiling);
  });

  it("leaves escorts', minions' and field rocks' hits whole", () => {
    expect(hullLost({ type: 'drone' })).toBe(60);
    expect(hullLost({ type: 'asteroid', damageFactor: null })).toBe(60);
    expect(hullLost(null)).toBe(60);
  });

  it('holds on a harder difficulty too', () => {
    const difficulty = { getModifiers: () => ({ enemyDamage: 1.5 }) };
    const ceiling = BOSS_HIT_CEILING * makePlayer().maxHealth;
    expect(hullLost({ type: 'boss' }, 60, { difficulty })).toBe(ceiling);
    expect(hullLost({ type: 'drone' }, 20, { difficulty })).toBe(30);
  });

  it("reports a capped hazard hit by what the hull lost, so the hit's flash matches it", () => {
    const restoreDom = installDomStubs();
    try {
      const game = createHeadlessGame();
      game.session.startNewRun({ source: 'test' });
      const { player, enemies } = game.services;
      player.setInvulnerableTimer(0);
      let payload = null;
      game.eventBus.on('player-took-damage', (p) => (payload = p));
      enemies.applyDirectDamageToPlayer(60, {
        cause: 'test',
        source: { type: 'boss', bossKind: 'interdictor' },
      });
      expect(payload.healthDamage).toBe(BOSS_HIT_CEILING * player.maxHealth);
    } finally {
      GamePools.releaseAll();
      restoreDom();
    }
  });
});
