import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { isPilotStale } from '../../../src/core/storage.js';
import { inputLayers } from '../../../src/modules/input/inputLayers.js';
import { runHolds } from '../../../src/services/session/runHolds.js';
import { sceneClock } from '../../../src/core/sceneClock.js';
import { layOut, mountScreens } from '../../__helpers__/screenRig.js';

// The moment another tab changes the pilot (core/storage.js tells it once).
let stale = null;
vi.mock('../../../src/core/storage.js', async (importOriginal) => ({
  ...(await importOriginal()),
  isPilotStale: vi.fn(() => false),
  onPilotStale: (listener) => (stale = listener),
}));

// Another tab writes the pilot this tab plays.
const otherTabWrites = () => {
  isPilotStale.mockReturnValue(true);
  stale();
};

const sceneStopped = () => sceneClock.paused;

describe('Not saved notice over a run', () => {
  let rig;
  const notice = () => rig.dom.document.querySelector('.not-saved-notice');
  const button = (name) =>
    rig.dom.document.querySelector(`[data-not-saved="${name}"]`);
  const pauseLineShown = () =>
    !rig.dom.document
      .getElementById('pause-not-saved')
      .classList.contains('hidden');

  beforeEach(() => {
    isPilotStale.mockReturnValue(false);
    rig = mountScreens();
  });
  afterEach(() => {
    expect(rig.errors()).toEqual([]);
    rig.destroy();
  });

  it('in flight: the run pauses and one notice shows over it, once a run', () => {
    rig.fly();
    const sent = rig.record();
    otherTabWrites();

    expect(notice()).not.toBeNull();
    // It holds the run: paused the player's way, no pause key asked.
    expect(sent('toggle-pause')).toBe(0);
    expect(sent('pause-state-changed')).toBe(1);
    expect(rig.state.sessionState).toBe('paused');
    expect(rig.state.paused).toBe(true);
    expect(inputLayers.top().name).toBe('not-saved');
    expect(notice().textContent).toContain(
      'This pilot was changed in another tab. This run will not be saved here.'
    );
    expect(pauseLineShown()).toBe(true);

    // Its buttons wake after the lockout; a second write tells nothing new.
    button('keep').click();
    expect(notice()).not.toBeNull();
    rig.wait();
    button('keep').click();
    rig.ui.notSavedNotice.check();
    expect(rig.dom.document.querySelectorAll('.not-saved-notice')).toHaveLength(
      0
    );
  });

  it('"Keep playing, unsaved" closes it and the flight resumes', () => {
    rig.fly();
    otherTabWrites();
    rig.wait();
    const sent = rig.record();
    button('keep').click();

    expect(notice()).toBeNull();
    expect(sent('pause-state-changed')).toBe(1);
    expect(rig.state.paused).toBe(false);
    expect(inputLayers.top()).toBeNull();
  });

  it('"Back to start" leaves the run, with nothing left over the menu', () => {
    rig.fly();
    otherTabWrites();
    rig.wait();
    const sent = rig.record();
    button('back').click();

    expect(notice()).toBeNull();
    expect(sent('exit-to-menu-requested')).toBe(1);
    expect(rig.sent.at(-1)).toEqual({
      name: 'exit-to-menu-requested',
      payload: { source: 'not-saved' },
    });
    expect(rig.ui.cinematics.stop).toHaveBeenCalled();
    // The session's exit hides the pause (here by hand): no layer is left.
    rig.bus.emit('screen-changed', { screen: 'menu' });
    expect(inputLayers.top()).toBeNull();
  });

  it('works by keys and pad: the arrows move, Enter presses, the cards under it hear nothing', async () => {
    rig.open.levelUp();
    otherTabWrites();
    // A card screen holds the run already: no pause shown.
    expect(rig.count('pause-state-changed')).toBe(0);
    rig.wait();

    expect(await rig.effects(() => rig.send('Digit1'))).toEqual({
      sent: {},
      prevented: false,
    });
    expect(rig.dom.document.activeElement).toBe(button('keep'));
    rig.send('ArrowRight');
    expect(rig.dom.document.activeElement).toBe(button('back'));
    rig.send('ArrowLeft');
    rig.send('Enter+click');

    // Kept playing: the cards are back, untouched.
    expect(notice()).toBeNull();
    expect(rig.ui.levelUpScreen.levelUpState.isVisible).toBe(true);
    expect(rig.progression.applyUpgrade).not.toHaveBeenCalled();
    expect(inputLayers.top().name).toBe('levelup');
  });

  it('by pad: B and Start choose nothing, the d-pad moves, A presses', async () => {
    rig.fly();
    otherTabWrites();
    rig.wait();
    layOut([button('keep'), button('back')], { across: true });

    // B goes to the notice, which has no way back.
    expect(await rig.effects(() => rig.send('pad:B'))).toEqual({
      pad: 'back:not-saved',
      sent: {},
    });
    expect(await rig.effects(() => rig.send('pad:START'))).toEqual({
      sent: {},
    });
    rig.send('pad:RIGHT');
    expect(rig.dom.document.activeElement).toBe(button('back'));
    rig.send('pad:LEFT');
    rig.send('pad:A');
    expect(notice()).toBeNull();
    expect(rig.state.paused).toBe(false);
  });

  it('Tab stays on its two buttons, never out to the pause screen under it', () => {
    rig.fly();
    otherTabWrites();
    rig.wait();
    const tab = (init) =>
      rig.dom.keyDown('Tab', init).defaultPrevented &&
      rig.dom.document.activeElement;

    expect(tab()).toBe(button('back'));
    expect(tab()).toBe(button('back'));
    expect(tab({ shiftKey: true })).toBe(button('keep'));
  });

  it.each([
    ['flight', () => rig.fly()],
    ['an open chest', () => rig.open.chest()],
  ])('"Back to start" from %s reaches the start gate', (_, open) => {
    rig.open.gate();
    // The session's exit, as GameSessionService.performExitToMenu does it.
    rig.bus.on('exit-to-menu-requested', () => {
      rig.state.sessionState = 'menu';
      rig.ui.resetLevelUpState();
      rig.ui.showScreen('menu');
    });
    open();
    expect(rig.snapshot().gate).toBe(false);
    otherTabWrites();
    rig.wait();
    button('back').click();
    rig.wait(300);

    expect(inputLayers.top()?.name).toBe('gate');
    expect(rig.snapshot().gate).toBe(true);
    expect(rig.ui.chestCeremony.isVisible).toBe(false);
  });

  it('a flip with the HUD editor open waits for the run to resume; the pause line shows at once', async () => {
    rig.open.pause();
    rig.ui.hudEditor.state = {}; // open
    otherTabWrites();
    expect(notice()).toBeNull();
    expect(pauseLineShown()).toBe(true);

    rig.ui.hudEditor.state = null; // closed
    rig.bus.emit('toggle-pause');
    await Promise.resolve();
    expect(notice()).not.toBeNull();
    expect(rig.state.paused).toBe(true);
  });

  it('over the pause screen: keeping on leaves the pause up, with its line', () => {
    rig.open.pause();
    expect(pauseLineShown()).toBe(false);
    otherTabWrites();
    rig.wait();
    button('keep').click();

    expect(rig.state.paused).toBe(true);
    expect(rig.ui.pauseScreen.currentPauseState).toBe(true);
    expect(pauseLineShown()).toBe(true);
  });

  it('closes Settings opened in flight, and keeping on resumes the run', () => {
    rig.fly();
    rig.open.settings();
    expect(rig.state.paused).toBe(true);
    otherTabWrites();

    expect(rig.ui.settingsPanel.settingsState.isOpen).toBe(false);
    expect(inputLayers.top().name).toBe('not-saved');
    rig.wait();
    button('keep').click();
    expect(rig.state.paused).toBe(false);
  });

  it('over a story scene: the scene stops under it; the run, let go by the scene, stays paused', () => {
    rig.fly();
    runHolds.hold('opening'); // the story holds the run
    rig.bus.emit('cinematic-started', { kind: 'story', holdsRun: true });
    otherTabWrites();
    expect(rig.count('pause-state-changed')).toBe(0);
    expect(sceneStopped()).toBe(true);

    rig.bus.emit('cinematic-ended', { kind: 'story' });
    runHolds.release('opening');
    expect(rig.state.paused).toBe(true);
    expect(rig.ui.pauseScreen.currentPauseState).toBe(true);
    rig.wait();
    button('keep').click();
    expect(rig.state.paused).toBe(false);
  });

  it('"Back to start" from flight keeps the run paused until the menu takes it', () => {
    rig.fly();
    otherTabWrites();
    rig.wait();
    const sent = rig.record();
    button('back').click();
    expect(rig.state.paused).toBe(true);
    expect(sent('pause-state-changed')).toBe(0);
    // The session's exit (performExitToMenu) shows the menu.
    rig.bus.emit('screen-changed', { screen: 'menu' });
    expect(rig.state.paused).toBe(false);
    expect(
      rig.sent.filter((e) => e.name === 'pause-state-changed').at(-1)
    ).toEqual({
      name: 'pause-state-changed',
      payload: { isPaused: false, source: 'screen-changed' },
    });
  });

  it("waits through a Retry's countdown and shows when the run is back", async () => {
    rig.fly();
    rig.state.screen = 'gameover';
    rig.state.sessionState = 'retrying';
    otherTabWrites();
    expect(notice()).toBeNull();

    rig.state.sessionState = 'running';
    rig.ui.showScreen('playing');
    await Promise.resolve();
    expect(notice()).not.toBeNull();
    expect(rig.state.paused).toBe(true);
  });

  it('a tab whose pilot nobody else changed sees none of it', () => {
    rig.fly();
    rig.ui.notSavedNotice.check();
    rig.open.pause();

    expect(notice()).toBeNull();
    expect(pauseLineShown()).toBe(false);
  });
});
