/**
 * The Interceptor's trait: its combo window is the cards' plus its sheet's
 * `trait.comboWindow`, read from the hull the ship flies, so a new run, a
 * Retry, the next sector or another hull never adds it twice nor loses it.
 */

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { GamePools } from '../../src/core/GamePools.js';
import { PROGRESSION_COMBO_TIMEOUT } from '../../src/core/GameConstants.js';
import { defaultHull } from '../../src/data/shipModels.js';
import { resolveService } from '../../src/core/serviceUtils.js';
import { createHeadlessGame } from '../__helpers__/headlessGame.js';
import { installDomStubs } from '../__helpers__/domStubs.js';

const BONUS = defaultHull.trait.comboWindow;

// A game whose next run flies `hull` (bought in the Hangar).
function fly(game, hull) {
  resolveService('hangar', game.session.services).owned[`${hull}-hull`] = true;
  game.services.settings.setSetting('gameplay', 'selectedHull', hull);
}

// The combo timer right after a kill.
function afterKill(game) {
  game.eventBus.emit('enemy-destroyed', { cause: 'damage' });
  return game.services.progression.comboTimer;
}

function retry(game) {
  game.services.world.handlePlayerDeath();
  for (let step = 0; step < 3 * 60; step += 1) game.step();
  vi.advanceTimersByTime(3000);
  game.session.retry.retryCountdownElement = {
    textContent: '',
    isConnected: true,
    classList: { add() {}, remove() {} },
  };
  expect(game.session.retry.requestRetry({ source: 'test' })).toBe(true);
  vi.advanceTimersByTime(3000);
}

describe("the Interceptor's combo window", () => {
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

  it('is the base window plus the bonus on the Interceptor, the base on the others', () => {
    const game = createHeadlessGame();
    game.session.startNewRun({ source: 'test' });
    expect(afterKill(game)).toBeCloseTo(PROGRESSION_COMBO_TIMEOUT + BONUS, 6);
    expect(game.services.progression.getComboState().timeout).toBeCloseTo(
      PROGRESSION_COMBO_TIMEOUT + BONUS,
      6
    );

    for (const hull of ['bastion', 'solar-slicer']) {
      fly(game, hull);
      game.session.startNewRun({ source: 'test' });
      expect(afterKill(game)).toBe(PROGRESSION_COMBO_TIMEOUT);
    }
    fly(game, 'default-hull');
    game.session.startNewRun({ source: 'test' });
    expect(afterKill(game)).toBeCloseTo(PROGRESSION_COMBO_TIMEOUT + BONUS, 6);
  });

  it('holds after a Retry and into the next sector', () => {
    const game = createHeadlessGame();
    game.session.startNewRun({ source: 'test', sector: 'debris-wake' });
    afterKill(game);
    retry(game);
    expect(game.session.getScreen()).toBe('playing');
    expect(afterKill(game)).toBeCloseTo(PROGRESSION_COMBO_TIMEOUT + BONUS, 6);

    game.session.startNewRun({
      source: 'test',
      sector: 'salvage-lanes',
      carry: true,
    });
    expect(afterKill(game)).toBeCloseTo(PROGRESSION_COMBO_TIMEOUT + BONUS, 6);
  });

  it("adds to the Arc Synergy's second", () => {
    const game = createHeadlessGame();
    game.session.startNewRun({ source: 'test' });
    const { progression } = game.services;
    progression.level = 5; // the three cards' unlock levels
    ['overcharge_coil', 'arc_lattice', 'capacitor_bank'].forEach((id) =>
      expect(progression.applyUpgrade(id)).toBeTruthy()
    );
    expect(progression.activeSynergies.has('arc')).toBe(true);
    expect(afterKill(game)).toBeCloseTo(
      PROGRESSION_COMBO_TIMEOUT + BONUS + 1,
      6
    );
    retry(game);
    expect(afterKill(game)).toBeCloseTo(
      PROGRESSION_COMBO_TIMEOUT + BONUS + 1,
      6
    );
  });
});
