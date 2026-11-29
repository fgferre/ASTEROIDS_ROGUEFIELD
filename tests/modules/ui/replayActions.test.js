import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { layOut, mountScreens } from '../../__helpers__/screenRig.js';
import { FakeEvent } from '../../__helpers__/domEvents.js';
import { downloadJSON } from '../../../src/utils/PerformanceMonitor.js';
import {
  SAVED_LABEL,
  SAVED_LABEL_MS,
  SAVE_LABEL,
  bindReplayActions,
  replayFileName,
} from '../../../src/modules/ui/replayActions.js';

vi.mock('../../../src/utils/PerformanceMonitor.js', async (importOriginal) => ({
  ...(await importOriginal()),
  downloadJSON: vi.fn(),
}));

// The run's recording as the session holds it (bootstrap/replaySession.js).
const recorder = (steps = 600) => ({
  steps,
  toJSON: () => ({ version: 13, mode: 'daily', steps }),
});

describe('Save replay and Open replay', () => {
  let rig;
  let session;
  let difficulty;
  const byId = (id) => rig.dom.document.getElementById(id);
  const shown = (id) => !byId(id).classList.contains('hidden');
  const focus = () => rig.dom.document.activeElement?.id;

  beforeEach(() => {
    downloadJSON.mockClear();
    rig = mountScreens();
    // The page's buttons (src/index.html), each on its screen.
    const { el } = rig.dom;
    // The victory screen's in a row of its own, which goes with it.
    const victoryRow = el(
      'p',
      { id: 'victory-replay-row', attrs: { 'data-replay-row': '' } },
      byId('victory-screen')
    );
    [
      ['gameover-save-replay-btn', byId('gameover-screen')],
      ['victory-save-replay-btn', victoryRow],
      ['pause-save-replay-btn', byId('pause-screen')],
      ['menu-open-replay-btn', byId('menu-screen')],
    ].forEach(([id, parent]) =>
      el('button', { id, type: 'button', className: 'end-copy' }, parent)
    );
    session = {
      replayRecorder: recorder(),
      state: { watchingReplay: false },
    };
    difficulty = {};
    bindReplayActions({ eventBus: rig.bus, session, difficulty });
  });

  afterEach(() => {
    expect(rig.errors()).toEqual([]);
    rig.destroy();
  });

  // The death screen past its lockout: the run buttons in a row, Save
  // replay under them.
  const gameOver = () => {
    rig.fly();
    rig.bus.emit('screen-changed', { screen: 'gameover', data: {} });
    rig.wait();
    layOut(['retry-game-btn', 'restart-game-btn', 'quit-game-btn'].map(byId), {
      across: true,
    });
    layOut([byId('gameover-save-replay-btn')], { at: 100 });
  };

  it('names the file by mode, day and time', () => {
    const at = new Date(2026, 10, 28, 9, 5);
    expect(replayFileName({ mode: 'bossRush' }, at)).toBe(
      'asteroid-roguefield-boss-rush-2026-11-28-0905.json'
    );
  });

  it('is on the death, victory and pause screens of a recorded run', () => {
    gameOver();
    expect(shown('gameover-save-replay-btn')).toBe(true);
    rig.bus.emit('screen-changed', { screen: 'victory', data: {} });
    expect(shown('victory-replay-row')).toBe(true);
    rig.open.pause();
    expect(shown('pause-save-replay-btn')).toBe(true);
  });

  it('is hidden with no recording, no step in it yet, on a replay or a demo', () => {
    session.replayRecorder = null;
    gameOver();
    expect(shown('gameover-save-replay-btn')).toBe(false);
    session.replayRecorder = recorder(0);
    rig.open.pause();
    expect(shown('pause-save-replay-btn')).toBe(false);
    session.replayRecorder = recorder();
    session.state.watchingReplay = true;
    rig.bus.emit('screen-changed', { screen: 'victory', data: {} });
    expect(shown('victory-replay-row')).toBe(false);
    // A `?content=` scene's run (a demo): a file of it would not play the scene.
    session.state.watchingReplay = false;
    difficulty.demo = true;
    rig.bus.emit('screen-changed', { screen: 'gameover', data: {} });
    expect(shown('gameover-save-replay-btn')).toBe(false);
  });

  it('by pad: down from the run buttons, A saves, Saved for a moment, the screen as it was', () => {
    gameOver();
    expect(focus()).toBe('retry-game-btn');
    rig.send('pad:DOWN');
    expect(focus()).toBe('gameover-save-replay-btn');
    // Everything but the pad's own log of the press.
    const screens = () => ({ ...rig.snapshot(), pad: null });
    const before = screens();
    rig.send('pad:A');
    expect(downloadJSON).toHaveBeenCalledTimes(1);
    const [[name, json]] = downloadJSON.mock.calls;
    expect(name).toMatch(/^asteroid-roguefield-daily-/);
    expect(JSON.parse(json)).toEqual(session.replayRecorder.toJSON());
    expect(byId('gameover-save-replay-btn').textContent).toBe(SAVED_LABEL);
    expect(screens()).toEqual(before);
    rig.wait(SAVED_LABEL_MS);
    expect(byId('gameover-save-replay-btn').textContent).toBe(SAVE_LABEL);
  });

  it('by keyboard on the pause screen: saves the run so far and leaves it paused', () => {
    const pause = rig.open.pause();
    byId('pause-save-replay-btn').focus();
    rig.send('Enter+click');
    expect(downloadJSON).toHaveBeenCalledTimes(1);
    expect(pause.currentPauseState).toBe(true);
    expect(rig.state.paused).toBe(true);
  });

  it('stays on a not-saved end screen, under its Back to start', () => {
    rig.ui.runEndScreens.hangar = () => ({ lastAward: { lost: true } });
    gameOver();
    expect(focus()).toBe('quit-game-btn');
    expect(shown('gameover-save-replay-btn')).toBe(true);
    rig.send('pad:DOWN');
    expect(focus()).toBe('gameover-save-replay-btn');
  });

  it("Open replay: the pad reaches it on the menu, A opens the browser's picker", () => {
    const create = vi.spyOn(rig.dom.document, 'createElement');
    layOut([byId('campaign-launch-btn')]);
    layOut([byId('menu-open-replay-btn')], { at: 100 });
    byId('campaign-launch-btn').focus();
    rig.send('pad:DOWN');
    expect(focus()).toBe('menu-open-replay-btn');
    rig.send('pad:A');
    const picker = create.mock.results
      .map(({ value }) => value)
      .find((el) => el.type === 'file');
    expect(picker.accept).toContain('.json');
    // Hidden, outside every screen: the pad's focus never lands on it.
    expect(picker.hidden).toBe(true);
    expect(picker.parentElement === rig.dom.document.body).toBe(true);
    // Again: the same input, opened anew.
    const again = vi.spyOn(picker, 'click');
    rig.send('pad:A');
    expect(again).toHaveBeenCalledTimes(1);
    expect(
      create.mock.results.filter(({ value }) => value.type === 'file')
    ).toHaveLength(1);
  });

  const drop = (file) => {
    const event = new FakeEvent('drop', {
      bubbles: true,
      dataTransfer: { types: ['Files'], files: [file] },
    });
    byId('menu-screen').dispatchEvent(event);
    return event;
  };
  const notices = () =>
    rig.dom.document.body.children
      .filter((el) => el.tagName === 'DIV' && !el.id)
      .map((el) => el.textContent);

  it('a bad file dropped on the menu: the message, and the menu goes on', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    const event = drop(new File(['{"not":"a replay"}'], 'x.json'));
    expect(event.defaultPrevented).toBe(true);
    await vi.waitFor(() =>
      expect(notices()).toEqual(["This replay couldn't be loaded."])
    );
    layOut([byId('campaign-launch-btn')]);
    layOut([byId('menu-open-replay-btn')], { at: 100 });
    byId('campaign-launch-btn').focus();
    rig.send('pad:DOWN');
    expect(focus()).toBe('menu-open-replay-btn');
  });

  it('a file dropped on the PRESS START gate opens nothing', async () => {
    byId('menu-screen').classList.add('menu-screen--gated');
    drop(new File(['{}'], 'x.json'));
    await Promise.resolve();
    await Promise.resolve();
    expect(notices()).toEqual([]);
  });
});
