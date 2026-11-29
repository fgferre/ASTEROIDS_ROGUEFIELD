import { afterEach, describe, expect, it, vi } from 'vitest';
import { EventBus } from '../../src/core/EventBus.js';
import {
  createReplayController,
  withoutReplay,
} from '../../src/bootstrap/replaySession.js';
import { FIRST_RUN_MODE } from '../../src/core/runMode.js';

const PAGE = '/ASTEROIDS_ROGUEFIELD/';

// Leaving a replay, by any way out, the address drops it (audit 10): a
// reload after it opens the game, not the replay again.
describe('the replay in the address', () => {
  afterEach(() => vi.unstubAllGlobals());

  // The page at `search`; `address()` is its path and search now.
  const setup = (search) => {
    const location = { pathname: PAGE, search, hash: '' };
    const replaceState = vi.fn((state, title, next) => {
      location.search = next.slice(PAGE.length);
    });
    vi.stubGlobal('window', {
      location,
      history: { state: null, replaceState },
    });
    const eventBus = new EventBus();
    const services = {
      difficulty: { getRunSeed: () => 7, useReplay() {} },
      player: { stickSensitivity: 'medium' },
      hangar: { getRunSetup: () => null, useReplaySetup() {} },
    };
    const controller = createReplayController({
      eventBus,
      input: { setInputSource() {} },
      session: {
        getSessionState: () => 'running',
        mode: FIRST_RUN_MODE,
        services,
        getConfiguredHullId: () => 'interceptor',
      },
      progression: { pendingUpgradeOptions: [] },
      ui: {},
      getStep: () => 0,
    });
    const watch = () => {
      controller.arm({ mode: 'normal', hull: null, hangar: null, stick: [] });
      eventBus.emit('game-started', {});
    };
    const menu = () => eventBus.emit('screen-changed', { screen: 'menu' });
    const ownRun = () => eventBus.emit('game-started', {});
    const address = () => `${location.pathname}${location.search}`;
    return { watch, menu, ownRun, address, replaceState };
  };

  it('keeps every other parameter', () => {
    expect(withoutReplay('?desktop=force&replay=run.json&debugLogging=0')).toBe(
      '?desktop=force&debugLogging=0'
    );
    expect(withoutReplay('?replay=run.json')).toBe('');
    // A file the menu opened: its `?replay=` with no link goes too.
    expect(withoutReplay('?replay=&desktop=force')).toBe('?desktop=force');
    expect(withoutReplay('?desktop=force')).toBe(null);
  });

  it('drops the link once the menu follows the replay, not before', () => {
    const { watch, menu, address, replaceState } = setup(
      '?desktop=force&replay=run.json'
    );
    // The boot's menu, before the replay starts: the link stays.
    menu();
    watch();
    expect(address()).toBe(`${PAGE}?desktop=force&replay=run.json`);
    menu();
    expect(address()).toBe(`${PAGE}?desktop=force`);
    expect(replaceState).toHaveBeenCalledTimes(1);
  });

  it("drops a file's replay the same way", () => {
    const { watch, menu, address } = setup('?replay=&desktop=force');
    watch();
    menu();
    expect(address()).toBe(`${PAGE}?desktop=force`);
  });

  it("drops it when the viewer's own run follows the replay (New mission)", () => {
    const { watch, ownRun, menu, address, replaceState } =
      setup('?replay=run.json');
    watch();
    ownRun();
    expect(address()).toBe(PAGE);
    // Left once: the menu after the viewer's run touches nothing.
    menu();
    expect(replaceState).toHaveBeenCalledTimes(1);
  });
});
