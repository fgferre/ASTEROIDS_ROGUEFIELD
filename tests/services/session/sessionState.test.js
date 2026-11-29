import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { EventBus } from '../../../src/core/EventBus.js';
import { sceneClock } from '../../../src/core/sceneClock.js';
import { SessionState } from '../../../src/services/session/sessionState.js';
import { runHolds } from '../../../src/services/session/runHolds.js';
import { inputLayers } from '../../../src/modules/input/inputLayers.js';

// What holds the run, in one map: each holder holds and lets go on its own,
// and the pause that shows (the pause screen, the muffled music) follows.
describe('the session state and what holds the run', () => {
  let bus;
  let state;
  let pauses;
  const layer = (name) => ({ name, passes: [], staysOnTop: true });

  beforeEach(() => {
    vi.stubGlobal('window', {
      addEventListener() {},
      removeEventListener() {},
    });
    bus = new EventBus();
    state = new SessionState({ eventBus: bus });
    inputLayers.install(bus);
    pauses = [];
    bus.on('pause-state-changed', ({ isPaused, source }) =>
      pauses.push(`${isPaused}:${source}`)
    );
    state.setScreen('playing');
    state.setSessionState('running');
  });
  afterEach(() => {
    runHolds.reset();
    vi.unstubAllGlobals();
  });

  it('two holders at once: closing one leaves the other holding', () => {
    const settings = layer('settings');
    const notice = layer('not-saved');
    inputLayers.push(settings);
    inputLayers.push(notice);
    expect(pauses).toEqual(['true:toggle-pause']);
    expect(state.getSessionState()).toBe('paused');

    inputLayers.remove(settings);
    expect(state.isPaused()).toBe(true);
    inputLayers.remove(notice);
    expect(state.isPaused()).toBe(false);
    expect(pauses).toEqual(['true:toggle-pause', 'false:toggle-pause']);
    expect(state.getSessionState()).toBe('running');
  });

  it('an opening holds the run quietly; Settings over it shows the pause only once it lets go', () => {
    runHolds.hold('opening');
    expect(state.isPaused()).toBe(true);
    inputLayers.push(layer('settings'));
    expect(pauses).toEqual([]);

    runHolds.release('opening');
    expect(pauses).toEqual(['true:toggle-pause']);
    expect(state.getSessionState()).toBe('paused');
  });

  it('the HUD editor over a paused run: Settings hands it over, Start keeps the pause, the player still has it after', () => {
    bus.emit('toggle-pause');
    const settings = layer('settings');
    const editor = { name: 'hud-editor', passes: ['pause'] };
    inputLayers.push(settings);
    // Edit HUD Layout: Settings closes leaving its hold, the editor opens.
    inputLayers.remove(settings, { keepHold: true });
    inputLayers.push(editor);
    bus.emit('toggle-pause');
    expect(state.isPaused()).toBe(true);
    // The editor closes, Settings comes back and closes.
    inputLayers.remove(editor);
    inputLayers.push(settings);
    inputLayers.remove(settings);

    expect(state.isPaused()).toBe(true);
    expect(pauses).toEqual(['true:toggle-pause']);
    bus.emit('toggle-pause');
    expect(pauses).toEqual(['true:toggle-pause', 'false:toggle-pause']);
  });

  it("another screen drops the player's pause; a holder's hold comes back with play", () => {
    bus.emit('toggle-pause');
    inputLayers.push(layer('settings'));
    state.setScreen('levelup');
    state.dropPause('screen-changed');
    expect(state.isPaused()).toBe(false);

    state.setScreen('playing');
    state.syncPause();
    expect(state.isPaused()).toBe(true);
    expect(runHolds.has('player-pause')).toBe(false);
    expect(pauses).toEqual([
      'true:toggle-pause',
      'false:screen-changed',
      'true:toggle-pause',
    ]);
  });

  it('the scene clock stops only while a scene is on under a holder of scenes', () => {
    const settings = layer('settings');
    inputLayers.push(settings);
    expect(sceneClock.paused).toBe(false);
    bus.emit('cinematic-started', { kind: 'epilogue' });
    expect(sceneClock.paused).toBe(true);
    inputLayers.remove(settings);
    expect(sceneClock.paused).toBe(false);
    bus.emit('cinematic-ended', { kind: 'epilogue' });
  });
});
