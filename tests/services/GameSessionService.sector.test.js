/**
 * Sector runs: one chapter on its own, from its first layer, after its head
 * start's card picks; won at its Warden with its own records, no endless
 * continue; any other start clears the sector.
 */

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { GamePools } from '../../src/core/GamePools.js';
import { directorFor } from '../../src/data/layers.js';
import { loadRecords } from '../../src/services/runRecords.js';
import { createHeadlessGame } from '../__helpers__/headlessGame.js';
import { installDomStubs } from '../__helpers__/domStubs.js';
import { sectorById } from '../../src/data/sectors.js';
import { resolveService } from '../../src/core/serviceUtils.js';

const SPAWN_STEPS = 20 * 60;
const KILL_STEPS = 10 * 60;
const AFTER_STEPS = 3 * 60;
// The spoils are 6 s of the run clock, which the Warden's freeze slows.
const SPOILS_STEPS = 9 * 60;
const PICK_STEPS = 60;

function startOnLayer(game, layer) {
  const { enemies } = game.services;
  enemies.releaseAllAsteroidsToPool();
  enemies.waveManager.currentWave = layer - 1;
  enemies.waveManager.waveInProgress = false;
  enemies.startNextWave();
}

// `wait` false: back at the Warden's death, the spoils still to run.
function killBoss(game, { wait = true } = {}) {
  const { enemies } = game.services;
  let boss = null;
  for (let step = 0; step < SPAWN_STEPS && !boss; step += 1) {
    game.step();
    boss = enemies.getActiveEnemies().find((e) => e.type === 'boss');
  }
  for (let step = 0; step < KILL_STEPS && !boss.destroyed; step += 1) {
    boss.takeDamage(1e9);
    game.step();
  }
  if (!wait) return boss;
  // The spoils run on the simulation's clock: steps, with the time passing.
  for (let step = 0; step < SPOILS_STEPS; step += 1) {
    game.step();
    vi.advanceTimersByTime(1000 / 60);
  }
  return boss;
}

// Takes each card offered; stepping opens the next (the headless game does
// not stop for the card screen).
function makePicks(game) {
  const { progression } = game.services;
  let picks = 0;
  for (let step = 0; step < PICK_STEPS; step += 1) {
    game.step();
    const id = game.takeOfferedUpgrade();
    if (!id) continue;
    progression.applyUpgrade(id);
    picks += 1;
  }
  return picks;
}

// Steps until the head start's first cards are dealt; their ids.
function firstOffer(game) {
  for (let step = 0; step < PICK_STEPS; step += 1) {
    game.step();
    if (game.takeOfferedUpgrade()) break;
  }
  return game.services.progression.pendingUpgradeOptions.map(({ id }) => id);
}

const ranksHeld = (progression) =>
  progression
    .serialize()
    .appliedUpgrades.reduce((sum, [, rank]) => sum + rank, 0);

describe('sector runs', () => {
  let restoreDom;
  beforeEach(() => {
    restoreDom = installDomStubs();
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    vi.spyOn(console, 'log').mockImplementation(() => {});
    vi.spyOn(console, 'error').mockImplementation(() => {});
  });
  afterEach(() => {
    vi.useRealTimers();
    GamePools.releaseAll();
    restoreDom();
    vi.restoreAllMocks();
  });

  it('opens on the first sector at layer 1 with no head start', () => {
    const game = createHeadlessGame();
    game.session.startNewRun({ source: 'test', sector: 'debris-wake' });
    expect(game.session.mode.sector.id).toBe('debris-wake');
    expect(game.services.enemies.waveManager.currentWave).toBe(1);
    expect(game.services.progression.getLevel()).toBe(1);
  });

  it('holds a later sector until its head start is picked, then opens on its first layer', () => {
    const game = createHeadlessGame();
    game.session.startNewRun({ source: 'test', sector: 'dense-core' });
    const { enemies, progression } = game.services;
    for (let step = 0; step < 5; step += 1) game.step();
    expect(enemies.waveManager.currentWave).toBe(0);

    expect(makePicks(game)).toBe(sectorById('dense-core').headStart);
    for (let step = 0; step < 5; step += 1) game.step();
    expect(progression.getLevel()).toBe(sectorById('dense-core').headStart + 1);
    expect(enemies.waveManager.currentWave).toBe(6);
  });

  it('plays one level-up package for a head start: every level but the last is quiet', () => {
    const game = createHeadlessGame();
    const leveled = [];
    game.eventBus.on('player-leveled-up', (data) => leveled.push(data));
    game.session.startNewRun({ source: 'test', sector: 'dense-core' });

    const total = sectorById('dense-core').headStart;
    expect(leveled).toHaveLength(total);
    expect(leveled.filter((data) => data.quiet)).toHaveLength(total - 1);
    expect(leveled.at(-1).quiet).toBeUndefined();
  });

  it('equips the head start picks left at once and opens the first layer', () => {
    const game = createHeadlessGame();
    game.session.startNewRun({ source: 'test', sector: 'dense-core' });
    const { enemies, progression } = game.services;
    const { headStart } = game.session;
    const total = sectorById('dense-core').headStart;
    const offered = [];
    game.eventBus.on('upgrade-options-ready', () => offered.push(1));

    progression.applyUpgrade(firstOffer(game)[0]);
    firstOffer(game);
    expect(headStart.progress()).toEqual({ pick: 2, total });
    offered.length = 0;

    const families = headStart.equipRest();
    expect(ranksHeld(progression)).toBe(total);
    expect(offered).toEqual([]); // no card screen opened on the way
    expect(headStart.progress()).toBeNull();
    expect(families.reduce((sum, f) => sum + f.cards, 0)).toBeGreaterThan(0);
    for (let step = 0; step < 5; step += 1) game.step();
    expect(enemies.waveManager.currentWave).toBe(6);
  });

  it('equips the same build for the same seed', () => {
    const build = () => {
      const game = createHeadlessGame();
      game.session.startNewRun({ source: 'test', sector: 'dense-core' });
      firstOffer(game);
      game.session.headStart.equipRest();
      return game.services.progression.serialize().appliedUpgrades;
    };
    expect(build()).toEqual(build());
  });

  it('offers no equipping outside a head start', () => {
    const game = createHeadlessGame();
    game.session.startNewRun({ source: 'test', sector: 'debris-wake' });
    const { progression } = game.services;
    const { headStart } = game.session;
    expect(headStart.progress()).toBeNull();
    progression.emitLevelUp(progression.applyLevelUp());
    firstOffer(game);
    expect(headStart.progress()).toBeNull();
    expect(headStart.equipRest()).toEqual([]);
    expect(ranksHeld(progression)).toBe(0);
  });

  it('carries the build into the next sector and takes only the head start it is short of', () => {
    const game = createHeadlessGame();
    const { enemies, progression, player } = game.services;
    game.session.startNewRun({ source: 'test', sector: 'debris-wake' });
    const picks = Array.from({ length: 3 }, () => progression.applyLevelUp());
    picks.forEach((level) => progression.emitLevelUp(level));
    expect(makePicks(game)).toBe(3);
    const cards = progression.serialize().appliedUpgrades;
    const hull = player.maxHealth;

    game.session.startNewRun({
      source: 'test',
      sector: 'salvage-lanes',
      carry: true,
    });
    for (let step = 0; step < 5; step += 1) game.step();
    expect(progression.getLevel()).toBe(4);
    expect(progression.serialize().appliedUpgrades).toEqual(cards);
    expect(player.maxHealth).toBe(hull);
    expect(player.health).toBe(hull);
    expect(enemies.waveManager.currentWave).toBe(1);

    game.session.startNewRun({
      source: 'test',
      sector: 'dense-core',
      carry: true,
    });
    expect(makePicks(game)).toBe(sectorById('dense-core').headStart - 3);
  });

  it('carries the rerolls, banishes and banished cards left into the next sector only', () => {
    const game = createHeadlessGame();
    const { progression } = game.services;
    game.session.startNewRun({ source: 'test', sector: 'debris-wake' });
    const full = [progression.rerollsLeft, progression.banishesLeft];
    progression.emitLevelUp(progression.applyLevelUp());
    firstOffer(game);
    progression.rerollUpgradeOptions();
    const banished = progression.pendingUpgradeOptions[0].id;
    progression.banishUpgrade(banished);
    const left = [progression.rerollsLeft, progression.banishesLeft];
    expect(left).toEqual([full[0] - 1, full[1] - 1]);

    game.session.startNewRun({
      source: 'test',
      sector: 'salvage-lanes',
      carry: true,
    });
    expect([progression.rerollsLeft, progression.banishesLeft]).toEqual(left);
    expect([...progression.banishedUpgrades]).toEqual([banished]);

    game.session.startNewRun({ source: 'test', sector: 'salvage-lanes' });
    expect([progression.rerollsLeft, progression.banishesLeft]).toEqual(full);
    expect(progression.banishedUpgrades.size).toBe(0);
  });

  it('carries the hull the win left, hearts the spoils brought in, and the Retry into the next sector only', () => {
    const game = createHeadlessGame();
    const { player } = game.services;
    game.session.startNewRun({ source: 'test', sector: 'prime-gate' });
    player.setInvulnerableTimer(1e9);
    let hearts = 0;
    game.eventBus.on('health-heart-collected', () => (hearts += 1));
    let atScreen = null;
    game.eventBus.on('screen-changed', ({ screen }) => {
      if (screen === 'victory') atScreen = player.health;
    });
    startOnLayer(game, 5);
    killBoss(game, { wait: false });
    // Hurt at the Warden's death; the hearts it drops fly in.
    player.health = Math.round(player.maxHealth * 0.1);
    for (let step = 0; step < SPOILS_STEPS && atScreen === null; step += 1) {
      game.step();
      vi.advanceTimersByTime(1000 / 60);
    }
    expect(hearts).toBeGreaterThan(0);
    expect(game.services.healthHearts.hearts).toEqual([]);
    expect(atScreen).toBeLessThan(player.maxHealth);
    expect(game.session.retry.getRetryCount()).toBe(1);

    game.session.startNewRun({
      source: 'test',
      sector: 'salvage-lanes',
      carry: true,
    });
    expect(player.health).toBe(atScreen);
    expect(game.session.retry.getRetryCount()).toBe(1);
    // Nothing on the way in mends it (a hull card picked then adds its own).
    for (let step = 0; step < 5; step += 1) game.step();
    expect(player.health).toBe(atScreen);

    game.session.startNewRun({ source: 'test', sector: 'salvage-lanes' });
    expect(player.health).toBe(player.maxHealth);
    expect(game.session.retry.getRetryCount()).toBe(1);
  });

  it('gives a fresh run one more Retry with the Emergency Reserve, and a carried start keeps its own', () => {
    const game = createHeadlessGame();
    const { retry } = game.session;
    game.session.startNewRun({ source: 'test', sector: 'salvage-lanes' });
    expect(retry.getRetryCount()).toBe(1);

    resolveService('hangar', game.session.services).owned['emergency-reserve'] =
      true;
    game.session.startNewRun({ source: 'test', sector: 'salvage-lanes' });
    expect(retry.getRetryCount()).toBe(2);

    retry.setRetryCount(0);
    game.session.startNewRun({
      source: 'test',
      sector: 'salvage-lanes',
      carry: true,
    });
    expect(retry.getRetryCount()).toBe(0);
  });

  it('carries the card choices a win left unmade and holds the first layer for them', () => {
    const game = createHeadlessGame();
    const { enemies, progression } = game.services;
    game.session.startNewRun({ source: 'test', sector: 'debris-wake' });
    const gained = [progression.applyLevelUp(), progression.applyLevelUp()];
    gained.forEach((level) => progression.emitLevelUp(level));

    game.session.startNewRun({
      source: 'test',
      sector: 'salvage-lanes',
      carry: true,
    });
    expect(enemies.waveManager.currentWave).toBe(0);
    expect(makePicks(game)).toBe(2);
    for (let step = 0; step < 5; step += 1) game.step();
    expect(progression.getLevel()).toBe(3);
    expect(enemies.waveManager.currentWave).toBe(1);
  });

  it('deals no cards during the win and carries every level gained then', () => {
    const game = createHeadlessGame();
    const { progression } = game.services;
    game.session.startNewRun({ source: 'test', sector: 'prime-gate' });
    game.services.player.setInvulnerableTimer(1e9);
    let atWin = null;
    const offers = [];
    game.eventBus.on('run-won', () => {
      atWin = progression.owedLevelUpOffers().length - progression.level;
    });
    game.eventBus.on('upgrade-options-ready', (payload) => {
      if (atWin !== null) offers.push(payload);
    });
    startOnLayer(game, 5);
    killBoss(game);
    const gained = [progression.applyLevelUp(), progression.applyLevelUp()];
    gained.forEach((level) => progression.emitLevelUp(level));
    for (let step = 0; step < AFTER_STEPS; step += 1) game.step();
    expect(offers).toEqual([]);
    const owed = atWin + progression.level;
    expect(progression.owedLevelUpOffers()).toHaveLength(owed);

    game.session.startNewRun({
      source: 'test',
      sector: 'salvage-lanes',
      carry: true,
    });
    expect(makePicks(game)).toBe(owed);
  });

  // The win's guard can end a few steps before the victory screen opens (a
  // line on air holds it to its cap): a death there keeps the card choices
  // the win holds for the next sector (audit 9).
  it('carries the card choices held by the win through a death before its screen', () => {
    const game = createHeadlessGame();
    const { progression } = game.services;
    game.session.startNewRun({ source: 'test', sector: 'prime-gate' });
    game.services.player.setInvulnerableTimer(1e9);
    let victory = false;
    game.eventBus.on('screen-changed', (payload) => {
      if (payload.screen === 'victory') victory = true;
    });
    startOnLayer(game, 5);
    killBoss(game, { wait: false });
    const gained = [progression.applyLevelUp(), progression.applyLevelUp()];
    gained.forEach((level) => progression.emitLevelUp(level));
    game.step();
    const owed = progression.owedLevelUpOffers();

    game.services.world.handlePlayerDeath();
    for (let step = 0; step < SPOILS_STEPS && !victory; step += 1) {
      game.step();
      vi.advanceTimersByTime(1000 / 60);
    }
    expect(victory).toBe(true);
    expect(progression.owedLevelUpOffers()).toEqual(owed);

    game.session.startNewRun({
      source: 'test',
      sector: 'salvage-lanes',
      carry: true,
    });
    expect(makePicks(game)).toBe(owed.length);
  });

  it('is won at its Warden, with its own records and no endless continue', () => {
    const game = createHeadlessGame();
    game.session.startNewRun({ source: 'test', sector: 'prime-gate' });
    game.services.player.setInvulnerableTimer(1e9);
    const won = [];
    const victories = [];
    game.eventBus.on('run-won', (payload) => won.push(payload));
    game.eventBus.on('screen-changed', (payload) => {
      if (payload.screen === 'victory') victories.push(payload);
    });

    startOnLayer(game, 5);
    killBoss(game, { wait: false });
    for (let step = 0; step < AFTER_STEPS; step += 1) game.step();

    expect(game.session.getSessionState()).toBe('victory');
    // The break timer counts the spoils time down; the orbs fly to the ship.
    const { breakTimer, isActive } = game.services.enemies.waveState;
    expect(isActive).toBe(false);
    expect(breakTimer).toBeGreaterThan(0);
    expect(breakTimer).toBeLessThan(6);
    for (let step = 0; step < SPOILS_STEPS; step += 1) {
      game.step();
      vi.advanceTimersByTime(1000 / 60);
    }
    expect(won).toEqual([expect.objectContaining({ sector: 'prime-gate' })]);
    expect(victories).toHaveLength(1);
    const { sector } = victories[0].data;
    expect(sector).toMatchObject({
      id: 'prime-gate',
      firstClear: true,
      next: 'furnace-drift',
    });
    expect(sector.bestTime).toBe(sector.time);
    expect(game.session.runEnd.continueBeyondVictory()).toBe(false);
    expect(loadRecords()).toMatchObject({
      bestLayer: 0,
      bestTime: 0,
      sectorsWon: ['prime-gate'],
    });
  });

  it('gives the spoils their seconds of play, not of the wall clock', () => {
    const game = createHeadlessGame();
    game.session.startNewRun({ source: 'test', sector: 'prime-gate' });
    game.services.player.setInvulnerableTimer(1e9);
    let victory = null;
    game.eventBus.on('screen-changed', (payload) => {
      if (payload.screen === 'victory') victory = payload.data;
    });
    startOnLayer(game, 5);
    killBoss(game, { wait: false });

    // A tab that stops drawing: time passes, no step runs, nothing is
    // gathered, and the screen waits.
    vi.advanceTimersByTime(10000);
    expect(victory).toBeNull();
    for (let step = 0; step < SPOILS_STEPS; step += 1) {
      game.step();
      vi.advanceTimersByTime(1000 / 60);
    }
    expect(victory).not.toBeNull();
  });

  it("records the clear at the Warden's death, not after the spoils", () => {
    const game = createHeadlessGame();
    game.session.startNewRun({ source: 'test', sector: 'prime-gate' });
    game.services.player.setInvulnerableTimer(1e9);
    const clock = () => game.services.enemies.getSessionStats().timeElapsed;
    let wonAt = null;
    let victory = null;
    game.eventBus.on('run-won', () => {
      wonAt = clock();
    });
    game.eventBus.on('screen-changed', (payload) => {
      if (payload.screen === 'victory') victory = payload.data;
    });

    startOnLayer(game, 5);
    // Seconds of play, then the Warden dies.
    for (let step = 0; step < 180; step += 1) game.step();
    killBoss(game, { wait: false });
    // The spoils' seconds run in play before the screen opens.
    for (let step = 0; step < 600 && !victory; step += 1) {
      game.step();
      vi.advanceTimersByTime(1000 / 60);
    }

    expect(clock() - wonAt).toBeGreaterThan(1);
    expect(victory.sector.time).toBe(Math.floor(wonAt));
    expect(loadRecords().sectorTimes['prime-gate']).toBe(Math.floor(wonAt));
  });

  it('plays its own stages, cast from its last layer, and only in its run', () => {
    const game = createHeadlessGame();
    const { waveManager } = game.services.enemies;
    game.session.startNewRun({ source: 'test', sector: 'salvage-lanes' });
    startOnLayer(game, 2);
    const kinds = waveManager.layerSchedule.flatMap(({ groups }) =>
      groups.map(({ kind }) => kind)
    );
    // Sowers come from layer 4 on the global table; the sector casts from 5.
    expect(kinds).toContain('sower');
    expect(kinds).toContain('ram');
    expect(waveManager.layerDirector(2).formations[0].role).toBe('minelayer');

    game.session.startNewRun({ source: 'test', daily: false, bossRush: false });
    expect(waveManager.layerDirector(2)).toEqual(directorFor(2));
  });

  it('sends its own boss kind to the spawn on its last layer, the Warden otherwise', () => {
    const game = createHeadlessGame();
    const { waveManager } = game.services.enemies;
    const generate = vi.spyOn(waveManager.bossWave, 'generateBossWave');
    // Only the request is checked: the boss is not spawned here.
    generate.mockReturnValue({ isBossWave: false, enemies: [] });
    game.session.startNewRun({ source: 'test', sector: 'debris-wake' });
    startOnLayer(game, 5);
    expect(generate).toHaveBeenLastCalledWith('quarry-maw');

    game.session.startNewRun({ source: 'test', sector: 'salvage-lanes' });
    startOnLayer(game, 5);
    expect(generate).toHaveBeenLastCalledWith('gatekeeper');

    game.session.startNewRun({ source: 'test', sector: 'prime-gate' });
    startOnLayer(game, 5);
    expect(generate).toHaveBeenLastCalledWith(undefined);
  });

  it('keeps the sector on New Mission and a replay; a mode picked without one clears it', () => {
    const game = createHeadlessGame();
    game.session.startNewRun({ source: 'test', sector: 'debris-wake' });
    game.session.startNewRun({ source: 'test' });
    expect(game.session.mode.sector.id).toBe('debris-wake');

    game.session.startNewRun({ source: 'test', daily: false, bossRush: false });
    expect(game.session.mode.sector).toBeNull();
    expect(game.services.enemies.waveManager.currentWave).toBe(1);

    game.session.replayStart = {
      daily: false,
      bossRush: false,
      sector: 'debris-wake',
    };
    game.session.startNewRun({ source: 'test', bossRush: true });
    expect(game.session.mode.sector.id).toBe('debris-wake');
    expect(game.session.mode.kind).toBe('sector');
  });
});
