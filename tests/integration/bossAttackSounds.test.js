/**
 * Every boss and Herald (src/content/bosses, from the registry) fought
 * headless through each of its stages: each attack and warning it announces
 * names a move its content file declares under `cues` (a sound or a reasoned
 * silence: tests/content/bosses.test.js), and it declares no move it never
 * announces. An attack added without its sound fails here.
 */

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { GamePools } from '../../src/core/GamePools.js';
import { listContent } from '../../src/content/registry.js';
import { BOSS_BY_LAYER } from '../../src/data/enemies/boss.js';
import { createHeadlessGame } from '../__helpers__/headlessGame.js';
import { installDomStubs } from '../__helpers__/domStubs.js';

const EVENTS = ['boss-telegraph', 'boss-attack-started', 'enemy-fired'];
const ARRIVAL_STEPS = 120 * 60;
const STAGE_STEPS = 50 * 60;

// Where it fights: a Herald on the layer of the sector stage that brings
// it, a Sentinel at the end of its sector, a Warden on its layer.
function placeOf({ id, tier }) {
  const sectors = listContent('sectors');
  if (tier === 'herald') {
    const sector = sectors.find(({ stages }) =>
      stages.some(({ herald }) => herald === id)
    );
    const at = sector.stages.findIndex(({ herald }) => herald === id);
    // The plain run brings it on the same layer.
    return { layer: sector.layers[0] + at };
  }
  const sector = sectors.find(({ boss }) => boss === id);
  if (sector) return { sector: sector.id, layer: sector.layers[1] };
  const layer = Object.keys(BOSS_BY_LAYER).find((n) => BOSS_BY_LAYER[n] === id);
  return { layer: Number(layer) };
}

const isIt = ({ id, tier }, enemy) =>
  tier === 'herald' ? enemy?.heraldKind === id : enemy?.bossKind === id;

// The moves it announces, fighting it through every stage.
function announcedMoves(item) {
  const { sector, layer } = placeOf(item);
  const game = createHeadlessGame();
  game.session.startNewRun({ source: 'test', ...(sector && { sector }) });
  const { player, enemies } = game.services;
  player.setInvulnerableTimer(1e9);
  enemies.releaseAllAsteroidsToPool();
  enemies.waveManager.currentWave = layer - 1;
  enemies.waveManager.waveInProgress = false;
  enemies.startNextWave();

  const moves = new Set();
  for (const name of EVENTS) {
    game.eventBus.on(name, ({ enemy, cue }) => {
      if (isIt(item, enemy)) moves.add(`${cue}`);
    });
  }
  let boss = null;
  for (let i = 0; i < ARRIVAL_STEPS && !boss; i += 1) {
    game.step();
    boss = enemies.getActiveEnemies().find((enemy) => isIt(item, enemy));
  }
  expect(boss, `${item.id} never came`).toBeTruthy();
  const thresholds = item.tier === 'herald' ? [] : boss.phaseThresholds;
  for (let stage = 0; stage <= thresholds.length; stage += 1) {
    for (let i = 0; i < STAGE_STEPS && !boss.destroyed; i += 1) game.step();
    const next = thresholds[stage];
    for (
      let i = 0;
      next && i < ARRIVAL_STEPS && boss.health > (next - 0.02) * boss.maxHealth;
      i += 1
    ) {
      boss.takeDamage(boss.maxHealth * 0.01, null);
      game.step();
    }
  }
  return [...moves].sort();
}

describe('boss attack sounds', () => {
  let restoreDom;
  beforeEach(() => {
    restoreDom = installDomStubs();
    vi.spyOn(console, 'log').mockImplementation(() => {});
    vi.spyOn(console, 'warn').mockImplementation(() => {});
  });
  afterEach(() => {
    GamePools.releaseAll();
    restoreDom();
    vi.restoreAllMocks();
  });

  it.each(listContent('bosses'))(
    '$id announces exactly the moves its content file declares a sound for',
    (item) => {
      expect(announcedMoves(item)).toEqual(Object.keys(item.cues ?? {}).sort());
    }
  );
});
