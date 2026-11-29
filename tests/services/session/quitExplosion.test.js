import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { GamePools } from '../../../src/core/GamePools.js';
import {
  QUIT_EXPLOSION_MS,
  QuitExplosion,
} from '../../../src/services/session/quitExplosion.js';
import { createHeadlessGame } from '../../__helpers__/headlessGame.js';
import { installDomStubs } from '../../__helpers__/domStubs.js';

// Quitting from the pause: the ship hides while it blows up, then the run
// leaves for the menu; one timer, owned here, that a new run cancels.
describe('the quit explosion', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('hides the ship, then shows it and calls the exit once it has played', () => {
    const player = {};
    const done = vi.fn();
    const quit = new QuitExplosion();
    quit.start(player, done);

    expect(player._quitExplosionHidden).toBe(true);
    expect(quit.active).toBe(true);
    vi.advanceTimersByTime(QUIT_EXPLOSION_MS - 1);
    expect(done).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(done).toHaveBeenCalledTimes(1);
    expect(player._quitExplosionHidden).toBe(false);
    expect(quit.active).toBe(false);
  });

  it('is cancelled by a new run: no exit to the menu comes after it', () => {
    const restoreDom = installDomStubs();
    for (const m of ['log', 'info', 'warn', 'error', 'debug']) {
      vi.spyOn(console, m).mockImplementation(() => {});
    }
    const game = createHeadlessGame();
    game.session.startNewRun({ source: 'test' });
    game.session.togglePause();
    game.session.exitToMenu({ source: 'pause-menu' });
    expect(game.services.player._quitExplosionHidden).toBe(true);

    game.session.startNewRun({ source: 'test' });
    vi.advanceTimersByTime(QUIT_EXPLOSION_MS * 2);

    expect(game.session.getScreen()).toBe('playing');
    expect(game.session.isRunning()).toBe(true);
    expect(game.services.player._quitExplosionHidden).toBe(false);
    GamePools.releaseAll();
    restoreDom();
  });
});
