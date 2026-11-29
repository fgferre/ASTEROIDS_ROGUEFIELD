import { describe, expect, it, vi } from 'vitest';
import { MenuButtons } from '../../../src/services/session/menuButtons.js';
import { isPilotStale } from '../../../src/core/storage.js';

vi.mock('../../../src/core/storage.js', async (importOriginal) => ({
  ...(await importOriginal()),
  isPilotStale: vi.fn(() => false),
}));

const click = (buttons, id, dataset = {}) =>
  buttons.handleDocumentClick({
    target: { closest: () => ({ id, dataset }) },
    preventDefault() {},
  });

describe('menu buttons', () => {
  it('the campaign Launch and Next Chapter start the sector they carry', () => {
    const startNewRun = vi.fn();
    const buttons = new MenuButtons({ eventBus: null, startNewRun });

    click(buttons, 'campaign-launch-btn', { sector: 'dense-core' });
    click(buttons, 'victory-next-btn', { sector: 'wardens-reach' });

    expect(startNewRun.mock.calls).toEqual([
      [{ source: 'campaign-launch-btn', sector: 'dense-core', carry: false }],
      [{ source: 'victory-next-btn', sector: 'wardens-reach', carry: true }],
    ]);
  });

  it('Descent picks a mode, which clears the sector; New Mission keeps it', () => {
    const startNewRun = vi.fn();
    const buttons = new MenuButtons({ eventBus: null, startNewRun });

    click(buttons, 'start-game-btn');
    click(buttons, 'victory-restart-btn');

    expect(startNewRun.mock.calls).toEqual([
      [{ source: 'start-game-btn', daily: false, bossRush: false }],
      [
        {
          source: 'victory-restart-btn',
          daily: undefined,
          bossRush: undefined,
        },
      ],
    ]);
  });

  it('a run from the menu starts under the remote link; a run from a run does not', () => {
    const startNewRun = vi.fn();
    const linked = [];
    const linkIn = (options, start) => linked.push([options.source, start]);
    const buttons = new MenuButtons({ eventBus: null, startNewRun, linkIn });

    click(buttons, 'campaign-launch-btn', { sector: 'debris-wake' });
    click(buttons, 'boss-rush-btn');
    click(buttons, 'victory-next-btn', { sector: 'salvage-lanes' });
    click(buttons, 'restart-game-btn');

    expect(linked.map(([source]) => source)).toEqual([
      'campaign-launch-btn',
      'boss-rush-btn',
    ]);
    expect(startNewRun.mock.calls.map(([o]) => o.source)).toEqual([
      'victory-next-btn',
      'restart-game-btn',
    ]);
    linked[0][1]();
    expect(startNewRun).toHaveBeenLastCalledWith({
      source: 'campaign-launch-btn',
      sector: 'debris-wake',
      carry: false,
    });
  });

  it('Quick Launch starts as the Launch it repeats, under the remote link from its own button', () => {
    const startNewRun = vi.fn();
    const linked = [];
    const linkIn = (options, start, button) =>
      linked.push([options, button.id, start]);
    const buttons = new MenuButtons({ eventBus: null, startNewRun, linkIn });

    click(buttons, 'menu-quick-launch-btn', {
      source: 'campaign-launch-btn',
      sector: 'dense-core',
    });
    click(buttons, 'menu-quick-launch-btn', { source: 'daily-field-btn' });

    expect(linked.map(([options, id]) => [options, id])).toEqual([
      [
        { source: 'campaign-launch-btn', sector: 'dense-core', carry: false },
        'menu-quick-launch-btn',
      ],
      [
        { source: 'daily-field-btn', daily: true, bossRush: false },
        'menu-quick-launch-btn',
      ],
    ]);
    linked[1][2]();
    expect(startNewRun).toHaveBeenCalledWith({
      source: 'daily-field-btn',
      daily: true,
      bossRush: false,
    });
  });

  it('a tab whose pilot another tab changed starts no run: the end screens go back to start', () => {
    const startNewRun = vi.fn();
    const requestRetry = vi.fn();
    const exitToMenu = vi.fn();
    const linked = [];
    const linkIn = (options, start) => linked.push(start);
    const buttons = new MenuButtons({
      eventBus: null,
      startNewRun,
      requestRetry,
      exitToMenu,
      continueBeyondVictory: vi.fn(),
      linkIn,
    });
    // Its way in started before the other tab wrote.
    click(buttons, 'campaign-launch-btn', { sector: 'debris-wake' });
    isPilotStale.mockReturnValue(true);
    try {
      linked[0]();
      ['retry-game-btn', 'restart-game-btn', 'victory-restart-btn'].forEach(
        (id) => click(buttons, id)
      );
      click(buttons, 'victory-next-btn', { sector: 'salvage-lanes' });
      // The menu's own: its gate check takes the tab back (loadingScreen.js).
      click(buttons, 'start-game-btn');
      click(buttons, 'campaign-launch-btn', { sector: 'debris-wake' });
      click(buttons, 'menu-quick-launch-btn', {
        source: 'campaign-launch-btn',
        sector: 'debris-wake',
      });

      expect(startNewRun).not.toHaveBeenCalled();
      expect(requestRetry).not.toHaveBeenCalled();
      expect(linked).toHaveLength(1);
      expect(exitToMenu.mock.calls).toEqual(
        Array(4).fill([{ source: 'not-saved' }])
      );
    } finally {
      isPilotStale.mockReturnValue(false);
    }
  });
});
