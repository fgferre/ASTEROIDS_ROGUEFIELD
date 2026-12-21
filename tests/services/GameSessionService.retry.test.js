/**
 * Retry rewinds the run to the moment of death: the layer picks up with the
 * field and counts it had then (and still completes once that field is
 * cleared), and the build is the one the ship died with, however many times
 * it retries.
 */

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { GamePools } from '../../src/core/GamePools.js';
import {
  freezeSpawner,
  jumpToLayer,
} from '../../src/bootstrap/contentScene.js';
import { createHeadlessGame } from '../__helpers__/headlessGame.js';
import { installDomStubs } from '../__helpers__/domStubs.js';

const LAYER_STEPS = 90 * 60;
const DEATH_STEPS = 3 * 60;

function clearField(enemies) {
  enemies.getActiveEnemies().forEach((enemy) => {
    if (enemy.type === 'asteroid') {
      enemies.destroyAsteroid(enemy, { createFragments: false });
    } else {
      enemy.takeDamage(1e9);
    }
  });
}

// Dies, plays out the death until the game over screen, then retries. The
// retry count and countdown live in the DOM, absent here.
function dieAndRetry(game) {
  game.services.world.handlePlayerDeath();
  retryDeadShip(game);
}

function retryDeadShip(game) {
  for (let step = 0; step < DEATH_STEPS; step += 1) game.step();
  vi.advanceTimersByTime(3000);
  expect(game.session.getScreen()).toBe('gameover');

  // A run has one Retry; this test grants each of its two.
  game.session.retry.setRetryCount(1);
  game.session.retry.retryCountdownElement = {
    textContent: '',
    isConnected: true,
    classList: { add() {}, remove() {} },
  };
  expect(game.session.retry.requestRetry({ source: 'test' })).toBe(true);
  vi.advanceTimersByTime(3000);
  expect(game.session.getScreen()).toBe('playing');
}

function readBuild({ player, combat, 'xp-orbs': xpOrbs }) {
  return {
    maxHealth: player.maxHealth,
    damage: player.damage,
    maxSpeed: player.flight.maxSpeed,
    magnetismRadius: player.magnetismRadius,
    orbPull: xpOrbs.getMagnetismForce(),
    orbReach: xpOrbs.getMagnetismRadius(),
    shootCooldown: combat.weapons.shootCooldown,
  };
}

describe('retry after death', () => {
  let restoreDom;
  beforeEach(() => {
    restoreDom = installDomStubs();
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    vi.spyOn(console, 'log').mockImplementation(() => {});
  });
  afterEach(() => {
    vi.useRealTimers();
    GamePools.releaseAll();
    restoreDom();
    vi.restoreAllMocks();
  });

  it('completes the layer once the field held at death is cleared', () => {
    const game = createHeadlessGame();
    game.session.startNewRun({ source: 'test' });
    const { player, enemies } = game.services;
    const waveManager = enemies.waveManager;
    player.setInvulnerableTimer(1e9);
    const completed = [];
    game.eventBus.on('wave-complete', (payload) => completed.push(payload));
    const warn = vi.spyOn(console, 'warn');

    // Clear layer 1 until it has nothing left to spawn (its rocks, the
    // Rockfall): the ship then dies with the last spawns on the field.
    for (
      let step = 0;
      step < LAYER_STEPS &&
      (waveManager.rocksPending() || waveManager.layerSchedule.length > 0);
      step += 1
    ) {
      clearField(enemies);
      game.step();
    }
    expect(waveManager.layerSchedule).toHaveLength(0);
    expect(enemies.getActiveEnemyCount()).toBeGreaterThan(0);

    dieAndRetry(game);
    player.setInvulnerableTimer(1e9);
    expect(enemies.getActiveEnemyCount()).toBeGreaterThan(0);
    for (
      let step = 0;
      step < LAYER_STEPS && completed.length === 0;
      step += 1
    ) {
      clearField(enemies);
      game.step();
    }

    expect(completed.map(({ wave }) => wave)).toEqual([1]);
    expect(warn).not.toHaveBeenCalledWith(
      expect.stringContaining('Accounting discrepancy')
    );
  });

  // The blast goes off between the enemy's death and its kill being counted:
  // the death snapshot must count that kill, or the layer stays one short.
  it.each([
    [
      'a Volatile rock',
      ({ enemies }, at) => {
        const rock = enemies.acquireAsteroid({
          size: 'small',
          variant: 'volatile',
          wave: 1,
          vx: 0,
          vy: 0,
          ...at,
        });
        enemies.registerActiveEnemy(rock);
        return rock;
      },
    ],
    [
      'a Tether',
      ({ enemies }, at) => {
        const mine = enemies.acquireEnemyViaFactory('mine', { wave: 1, ...at });
        enemies.waveManager.registerDynamicMinion(mine);
        return mine;
      },
    ],
  ])('completes the layer after %s blew up the ship', (_, place) => {
    const game = createHeadlessGame();
    game.session.startNewRun({ source: 'test' });
    const { player, enemies } = game.services;
    const waveManager = enemies.waveManager;
    player.setInvulnerableTimer(1e9);
    const completed = [];
    game.eventBus.on('wave-complete', (payload) => completed.push(payload));

    for (
      let step = 0;
      step < LAYER_STEPS &&
      (waveManager.rocksPending() || waveManager.layerSchedule.length > 0);
      step += 1
    ) {
      clearField(enemies);
      game.step();
    }

    const enemy = place(game.services, {
      x: player.position.x + 10,
      y: player.position.y,
    });
    player.setInvulnerableTimer(0);
    player.health = 1;
    enemies.applyDamage(enemy, 1e6);
    expect(player.isDead).toBe(true);

    retryDeadShip(game);
    player.setInvulnerableTimer(1e9);
    for (
      let step = 0;
      step < LAYER_STEPS && completed.length === 0;
      step += 1
    ) {
      clearField(enemies);
      game.step();
    }

    expect(completed.map(({ wave }) => wave)).toEqual([1]);
  });

  it('keeps the build the ship died with across two retries, at full hull', () => {
    const game = createHeadlessGame();
    game.session.startNewRun({ source: 'test' });
    const { progression, player } = game.services;
    progression.level = 5;
    for (const id of [
      'shield',
      'magfield',
      'shield',
      'plasma',
      'magfield',
      'propulsors',
      'heat_sink',
    ]) {
      expect(progression.applyUpgrade(id)).toBe(true);
    }
    const build = readBuild(game.services);

    dieAndRetry(game);
    expect(readBuild(game.services)).toEqual(build);
    expect(player.health).toBe(build.maxHealth);

    dieAndRetry(game);
    expect(readBuild(game.services)).toEqual(build);
    expect(player.health).toBe(build.maxHealth);
  });

  // The layer clock and a marked enemy's health: what a Retry puts back.
  const moment = ({ enemies }) => {
    const enemy = enemies.asteroids.find((e) => e && !e.destroyed);
    return {
      clock: enemies.waveManager.layerElapsed,
      [enemy.id]: enemy.health,
    };
  };
  const markAnEnemy = ({ enemies }, health) => {
    enemies.asteroids.find((e) => e && !e.destroyed).health = health;
  };
  const playOn = (game, steps) => {
    game.services.player.setInvulnerableTimer(1e9);
    for (let i = 0; i < steps; i += 1) game.step();
    game.services.player.setInvulnerableTimer(0);
  };

  it('puts a second Retry back at the second death, not the first', () => {
    const game = createHeadlessGame();
    game.session.startNewRun({ source: 'test' });
    playOn(game, 600);
    markAnEnemy(game.services, 7);
    const first = moment(game.services);
    dieAndRetry(game);
    expect(moment(game.services)).toEqual(first);

    playOn(game, 900);
    markAnEnemy(game.services, 5);
    const second = moment(game.services);
    expect(second.clock).toBeGreaterThan(first.clock);
    const { position } = game.services.player;
    const shipAtSecond = { x: position.x, y: position.y };
    game.services.world.handlePlayerDeath();
    expect(game.session.snapshots.getDeathSnapshot().player.position).toEqual(
      shipAtSecond
    );
    retryDeadShip(game);
    expect(moment(game.services)).toEqual(second);
  });

  it('keeps the death snapshot through a second death event and the countdown', () => {
    const game = createHeadlessGame();
    game.session.startNewRun({ source: 'test' });
    playOn(game, 600);
    markAnEnemy(game.services, 7);
    const atDeath = moment(game.services);
    game.services.world.handlePlayerDeath();
    markAnEnemy(game.services, 3);
    game.eventBus.emit('player-died', {}); // the same death heard twice
    game.services.world.handlePlayerDeath(); // the wreck hit again
    retryDeadShip(game);
    expect(moment(game.services)).toEqual(atDeath);
  });
});

// A level gained just before the death owes its card choice (the card opens
// a moment after the level-up): the death holds it, no card under the end
// screen, and the Retry deals it once play resumes (audit 9).
describe('the card choices owed at the death', () => {
  let restoreDom;
  beforeEach(() => {
    restoreDom = installDomStubs();
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    vi.spyOn(console, 'log').mockImplementation(() => {});
  });
  afterEach(() => {
    vi.useRealTimers();
    GamePools.releaseAll();
    restoreDom();
    vi.restoreAllMocks();
  });

  // A run with an empty, frozen field; the level of each card screen dealt.
  function quietRun(options = {}) {
    const game = createHeadlessGame();
    game.session.startNewRun({ source: 'test', ...options });
    game.services.player.setInvulnerableTimer(1e9);
    game.services.enemies.releaseAllAsteroidsToPool();
    freezeSpawner(game.services.enemies.waveManager);
    const dealt = [];
    game.eventBus.on('upgrade-options-ready', ({ level }) => dealt.push(level));
    return { game, dealt };
  }

  // The XP for `levels` level-ups at once, then one step: the cards are
  // still to come.
  function gainLevels(game, levels) {
    const { progression } = game.services;
    let xp = progression.experienceToNext - progression.experience;
    for (let i = 1; i < levels; i += 1) {
      xp += progression.levelCost(progression.level + i);
    }
    progression.collectXP(xp);
    game.step();
  }

  // Takes each card dealt over 10 s (the headless game does not stop for the
  // card screen); how many were taken.
  function pickAll(game) {
    let picks = 0;
    for (let step = 0; step < 600; step += 1) {
      game.step();
      const id = game.takeOfferedUpgrade();
      if (!id) continue;
      game.services.progression.applyUpgrade(id);
      picks += 1;
    }
    return picks;
  }

  it('deals the card of a level gained just before the death once, after the Retry', () => {
    const { game, dealt } = quietRun();
    const { progression } = game.services;
    gainLevels(game, 1);
    const experience = progression.getExperience();

    dieAndRetry(game);
    expect(dealt).toEqual([]);
    expect(progression.getLevel()).toBe(2);
    expect(progression.getExperience()).toEqual(experience);
    expect(pickAll(game)).toBe(1);
    expect(dealt).toEqual([2]);

    // The next level-up deals its own card as usual.
    gainLevels(game, 1);
    expect(pickAll(game)).toBe(1);
    expect(dealt).toEqual([2, 3]);
  });

  it('deals both cards of two levels gained at once just before the death', () => {
    const { game, dealt } = quietRun();
    gainLevels(game, 2);

    dieAndRetry(game);
    expect(dealt).toEqual([]);
    expect(game.services.progression.getLevel()).toBe(3);
    expect(pickAll(game)).toBe(2);
    expect(dealt).toEqual([2, 3]);
  });

  // The first card is on screen, unpicked, with the second level already
  // gained: the screen's level is owed, not the pilot's (it would deal level
  // 3 twice and never level 2, the level that guarantees a weapon card).
  it('owes the level of the card on screen, not the level reached since', () => {
    const { game, dealt } = quietRun();
    const { progression } = game.services;
    gainLevels(game, 2);
    for (let step = 0; step < 600 && dealt.length === 0; step += 1) game.step();
    expect(dealt).toEqual([2]);
    expect(progression.getLevel()).toBe(3);
    expect(progression.owedLevelUpOffers()).toEqual([2, 3]);

    // The death closes that screen; its cards are dealt again after the Retry.
    game.takeOfferedUpgrade();
    dieAndRetry(game);
    expect(pickAll(game)).toBe(2);
    expect(dealt).toEqual([2, 2, 3]);
  });

  it('carries a card owed since the death into the next sector once', () => {
    const { game, dealt } = quietRun({ sector: 'debris-wake' });
    const { enemies } = game.services;
    gainLevels(game, 1);
    dieAndRetry(game);

    game.session.startNewRun({
      source: 'test',
      sector: 'salvage-lanes',
      carry: true,
    });
    // The owed card, then the one head start pick the level 2 ship is short
    // of (the sector's head start is 2).
    expect(enemies.waveManager.currentWave).toBe(0);
    expect(pickAll(game)).toBe(2);
    expect(dealt).toEqual([2, 3]);
    expect(game.services.progression.getLevel()).toBe(3);
    expect(enemies.waveManager.currentWave).toBe(1);
  });

  it('brings no Retry back in the next sector once it is spent; a new launch has one', () => {
    const { game } = quietRun({ sector: 'debris-wake' });
    const { retry } = game.session;
    dieAndRetry(game);
    expect(retry.getRetryCount()).toBe(0);

    game.session.startNewRun({
      source: 'test',
      sector: 'salvage-lanes',
      carry: true,
    });
    expect(retry.getRetryCount()).toBe(0);

    game.session.startNewRun({ source: 'test', sector: 'salvage-lanes' });
    expect(retry.getRetryCount()).toBe(1);
  });

  it('owes nothing more after the card is taken and the ship dies again', () => {
    const { game, dealt } = quietRun();
    const { progression } = game.services;
    const ranks = () =>
      progression
        .serialize()
        .appliedUpgrades.reduce((sum, [, rank]) => sum + rank, 0);
    const startRanks = ranks();
    gainLevels(game, 1);
    dieAndRetry(game);
    expect(pickAll(game)).toBe(1);

    // The run's one Retry is spent; under the end screen no card is dealt.
    game.services.world.handlePlayerDeath();
    for (let step = 0; step < DEATH_STEPS; step += 1) game.step();
    vi.advanceTimersByTime(3000);
    expect(game.session.retry.requestRetry({ source: 'test' })).toBe(false);
    expect(dealt).toEqual([2]);

    // A second Retry granted anyway puts the ship back at this second death:
    // the card taken since stays, nothing is dealt again. One level, one
    // card in the build.
    retryDeadShip(game);
    expect(pickAll(game)).toBe(0);
    expect(dealt).toEqual([2]);
    expect(progression.getLevel()).toBe(2);
    expect(ranks()).toBe(startRanks + 1);
    expect(progression.owedLevelUpOffers()).toEqual([]);
  });

  it('deals the owed card after a Retry in the middle of a boss fight', () => {
    const { game, dealt } = quietRun();
    const { enemies } = game.services;
    jumpToLayer(enemies, 5);
    enemies.releaseAllAsteroidsToPool();
    const { bossWave } = enemies.waveManager;
    const boss = bossWave.spawnBossEnemy(
      {
        ...bossWave.generateBossWave().boss,
        spawnPosition: { x: 420, y: 260 },
      },
      { enemies: [] }
    );
    for (let step = 0; step < 120; step += 1) game.step();
    gainLevels(game, 1);

    dieAndRetry(game);
    expect(dealt).toEqual([]);
    expect(
      enemies.getActiveEnemies().some((e) => e.id === boss.id && !e.destroyed)
    ).toBe(true);
    expect(pickAll(game)).toBe(1);
    expect(dealt).toEqual([2]);
  });
});

// The Retries left were read back from the game over screen's text, so a run
// without that screen (or with its text rewritten) had none, or more
// (outside audit 8, verdict A7): the session keeps the number.
describe('the Retries left', () => {
  beforeEach(() => {
    const restoreDom = installDomStubs();
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    return restoreDom;
  });
  afterEach(() => {
    vi.useRealTimers();
    GamePools.releaseAll();
    vi.restoreAllMocks();
  });

  it('are the session number, whatever the screen shows', () => {
    const game = createHeadlessGame();
    game.session.startNewRun({ source: 'test' });
    expect(game.session.retry.getRetryCount()).toBe(1);
    game.session.retry.retryCountElement = {
      textContent: '7',
      isConnected: true,
    };
    expect(game.session.retry.getRetryCount()).toBe(1);
  });
});
