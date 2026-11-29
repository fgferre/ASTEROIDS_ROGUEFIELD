import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { GamePools } from '../../../src/core/GamePools.js';
import { createHeadlessGame, SEED } from '../../__helpers__/headlessGame.js';
import { installDomStubs } from '../../__helpers__/domStubs.js';
import { installFakeGamepad } from '../../__helpers__/fakeGamepad.js';
import {
  createInputFrame,
  createRecorder,
  deserialize,
  serialize,
} from '../../../src/core/replay.js';
import { isProgressHeld } from '../../../src/core/storage.js';
import { DEFAULT_HULL_ID } from '../../../src/data/shipModels.js';
import { RunEndScreens } from '../../../src/modules/ui/RunEndScreens.js';

// "This run is someone else's recording being watched" has one owner, the
// 'game-state' service's `watchingReplay`; the save's hold, the end screens
// and the pad's rumble follow it from the replay's start to the menu and
// into the viewer's own run.
describe('a watched replay, from its start to the viewer’s own run', () => {
  let restoreDom;
  let fake;
  beforeEach(() => {
    restoreDom = installDomStubs();
    fake = installFakeGamepad();
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    for (const level of ['log', 'info', 'warn', 'debug']) {
      vi.spyOn(console, level).mockImplementation(() => {});
    }
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
    GamePools.releaseAll();
    fake.restore();
    restoreDom();
  });

  it('one owner says so at each step, and the save, end screens and pad follow it', () => {
    // A recording three steps long: its frames run out early in the run.
    const recorder = createRecorder({
      seed: SEED,
      hull: DEFAULT_HULL_ID,
      difficulty: 'veteran',
      mode: 'normal',
    });
    for (let step = 0; step < 3; step += 1) {
      recorder.record(step, createInputFrame());
    }
    const game = createHeadlessGame();
    const { session, eventBus, controller, services } = game;
    const state = services['game-state'];
    // The 3-2-1's node (src/index.html has one).
    session.retry.retryCountdownElement = {
      textContent: '',
      isConnected: true,
      classList: { add() {}, remove() {} },
    };
    // The end screens as UISystem builds them: they ask the owner.
    const screens = new RunEndScreens({
      refs: { gameOver: {}, victory: {} },
      watchingReplay: () => state.watchingReplay,
    });
    const rumbles = () => {
      const before = fake.effects.length;
      eventBus.emit('player-dashed', {});
      return fake.effects.length > before;
    };
    const expectWatching = (watching) => {
      expect(state.watchingReplay).toBe(watching);
      expect(isProgressHeld()).toBe(watching);
      expect(screens.opensChoice('the-crucible')).toBe(!watching);
      expect(rumbles()).toBe(!watching);
    };
    game.step(); // the pad is polled
    expectWatching(false);

    // Armed is not yet watched.
    controller.arm(deserialize(serialize(recorder.toJSON())));
    expectWatching(false);

    // Run start.
    session.startNewRun({ source: 'start-game-btn' });
    expectWatching(true);
    expect(services.input.inputSource).not.toBe(null);

    // The recording's frames run out mid-run: the devices fly the ship, the
    // run is still the recording's.
    for (let step = 0; step < 5; step += 1) game.step();
    expect(services.input.inputSource).toBe(null);
    expectWatching(true);

    // The death's screen: no run of the viewer's starts from it.
    eventBus.emit('player-died', { wave: { current: 1 }, stats: {} });
    vi.advanceTimersByTime(10_000);
    expect(session.getScreen()).toBe('gameover');
    expectWatching(true);
    expect(session.startNewRun({ source: 'restart-game-btn' })).toBe(false);

    // A Retry as the replay controller presses a recorded one.
    expect(session.retry.requestRetry({ source: 'replay' })).toBe(true);
    vi.advanceTimersByTime(10_000);
    expect(session.getScreen()).toBe('playing');
    expectWatching(true);

    // Quit to the menu: the replay is over.
    session.exitToMenu({ source: 'gameover' });
    expect(session.getScreen()).toBe('menu');
    expectWatching(false);

    // The viewer's own run, a Boss Rush: it starts, records and keeps
    // progress, and its first Warden, up within the start, rumbles.
    const before = fake.effects.length;
    expect(
      session.startNewRun({ source: 'start-game-btn', bossRush: true })
    ).not.toBe(false);
    expect(fake.effects.length).toBe(before + 1);
    expectWatching(false);
    expect(session.replayRecorder).not.toBe(null);
  });
});
