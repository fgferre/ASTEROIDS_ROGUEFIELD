import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { EventBus } from '../../src/core/EventBus.js';
import InputSystem from '../../src/modules/InputSystem.js';
import { pollGamepad } from '../../src/modules/input/gamepadReading.js';
import { PAD_BUTTON } from '../../src/data/constants/gamepad.js';
import { installDomStubs, keyEvent } from '../__helpers__/domStubs.js';
import { installFakeGamepad } from '../__helpers__/fakeGamepad.js';

describe('InputSystem gamepad', () => {
  let restoreDom;
  let fake;
  let eventBus;
  let gameState;
  let settingValues;
  let input;

  beforeEach(() => {
    restoreDom = installDomStubs();
    fake = installFakeGamepad();
    eventBus = new EventBus();
    gameState = { screen: 'playing', paused: false, watchingReplay: false };
    settingValues = { controls: {}, accessibility: {} };
    input = new InputSystem({
      eventBus,
      'game-state': {
        getScreen: () => gameState.screen,
        isPaused: () => gameState.paused,
        get watchingReplay() {
          return gameState.watchingReplay;
        },
      },
      settings: {
        getCategoryValues: () => null,
        getSetting: (category, key) => settingValues[category][key],
      },
    });
  });

  afterEach(() => {
    fake.restore();
    restoreDom();
  });

  // One fixed step; returns the frame the simulation consumed.
  const step = (state) => {
    if (state) fake.set(state);
    let frame = null;
    input.setInputSource((live) => {
      frame = live;
    });
    input.update(1 / 60);
    return frame;
  };

  it('drops stick values inside the radial deadzone', () => {
    const frame = step({ axes: [0.12, -0.12, 0.1, 0.15] });
    expect([frame.moveX, frame.moveY, frame.aimX, frame.aimY]).toEqual([
      0, 0, 0, 0,
    ]);
    expect(frame.right || frame.up).toBe(false);
  });

  it('rescales and quantizes the sticks past the deadzone', () => {
    // (0.41 - 0.2) / 0.8 = 0.2625, quantized to 1/100.
    let frame = step({ axes: [0.41, 0, 0, 0] });
    expect(frame.moveX).toBe(0.26);
    expect(frame.pad).toBe(true);

    // The sticks fly by their tilt, not through the move bindings.
    frame = step({ axes: [1, 0, 0, -1] });
    expect(frame.moveX).toBe(1);
    expect(frame.right).toBe(false);
    expect([frame.aimX, frame.aimY]).toEqual([0, -1]);

    // The ship takes the step's frame with the stick in it.
    expect(input.takeStepFrame()).toMatchObject({
      moveX: 1,
      moveY: 0,
      aimX: 0,
      aimY: -1,
      pad: true,
    });
  });

  it('maps RT to dash, LT to shield and X/Y to the toggles, once per press', () => {
    let frame = step({ pressed: [PAD_BUTTON.RT, PAD_BUTTON.LT] });
    expect(frame.dash && frame.shield).toBe(true);
    frame = step({ pressed: [PAD_BUTTON.RT, PAD_BUTTON.LT] });
    expect(frame.dash || frame.shield).toBe(false);

    frame = step({ pressed: [PAD_BUTTON.X, PAD_BUTTON.Y] });
    expect(frame.spread && frame.aim).toBe(true);
  });

  it('strafes left while LB is down and right while RB is, every step, with no hold and no dash', () => {
    expect(step({ pressed: [PAD_BUTTON.LB] })).toMatchObject({
      strafeLeft: true,
      strafeRight: false,
      strafeHold: false,
      shield: false,
    });
    expect(step({ pressed: [PAD_BUTTON.LB] }).strafeLeft).toBe(true);
    expect(input.takeStepFrame().strafeLeft).toBe(true);
    expect(step({ pressed: [PAD_BUTTON.RB] })).toMatchObject({
      strafeLeft: false,
      strafeRight: true,
      strafeHold: false,
      dash: false,
    });
    expect(step({ pressed: [] }).strafeRight).toBe(false);
  });

  it('leaves Start to the skip while a cinematic holds the run, and pauses again after', () => {
    const pauses = [];
    eventBus.on('toggle-pause', () => pauses.push(gameState.paused));
    const tapStart = () => {
      fake.set({ pressed: [PAD_BUTTON.START] });
      pollGamepad(input);
      fake.set();
      pollGamepad(input);
    };
    gameState.paused = true;
    eventBus.emit('cinematic-started', { kind: 'story' });
    tapStart();
    expect(pauses).toEqual([]);
    eventBus.emit('cinematic-ended', { kind: 'story' });
    tapStart();
    expect(pauses).toEqual([true]);
  });

  it("opens Settings over the ending's acts as over the other cinematics", () => {
    const opened = [];
    eventBus.on('settings-menu-requested', () => opened.push(true));
    const tapView = () => {
      fake.set({ pressed: [PAD_BUTTON.VIEW] });
      pollGamepad(input);
      fake.set();
      pollGamepad(input);
    };
    ['revelation', 'ending'].forEach((kind) => {
      eventBus.emit('cinematic-started', { kind });
      tapView();
      eventBus.emit('cinematic-ended', { kind });
    });
    expect(opened).toEqual([true, true]);
    eventBus.emit('cinematic-started', { kind: 'story' });
    tapView();
    eventBus.emit('cinematic-ended', { kind: 'story' });
    tapView();
    expect(opened).toEqual([true, true, true, true]);
  });

  it('ignores pad presses on the pause screen', () => {
    gameState.paused = true;
    pollGamepad(input);
    fake.set({ pressed: [PAD_BUTTON.RB] });
    pollGamepad(input);
    gameState.paused = false;
    expect(step({ pressed: [PAD_BUTTON.RB] }).dash).toBe(false);
  });

  it('follows the last device used and says so on change', () => {
    const devices = [];
    eventBus.on('input-device-changed', ({ device }) => devices.push(device));
    expect(input.getActiveDevice()).toBe('keyboard');

    step({ pressed: [PAD_BUTTON.A] });
    expect(input.getActiveDevice()).toBe('gamepad');
    input.onKeyDown(keyEvent('KeyW'));
    expect(input.getActiveDevice()).toBe('keyboard');
    step({ axes: [0, 0.9, 0, 0] });
    expect(devices).toEqual(['gamepad', 'keyboard', 'gamepad']);
  });

  it('navigates menus with the d-pad and face buttons, not during play; the left stick steps nothing', () => {
    const nav = [];
    eventBus.on('gamepad-ui-nav', ({ action }) => nav.push(action));

    pollGamepad(input);
    fake.set({ pressed: [PAD_BUTTON.DOWN] });
    pollGamepad(input);
    expect(nav).toEqual([]);

    gameState.screen = 'menu';
    fake.set();
    pollGamepad(input);
    fake.set({ pressed: [PAD_BUTTON.DOWN] });
    pollGamepad(input);
    pollGamepad(input);
    fake.set({ pressed: [PAD_BUTTON.B, PAD_BUTTON.RB] });
    pollGamepad(input);
    // The left stick moves the pad's pointer (ui/padPointer.js).
    fake.set({ axes: [0, -0.9, 0, 0] });
    pollGamepad(input);
    expect(nav).toEqual(['down', 'back', 'tabNext']);
  });

  it('rumbles on hull damage, Warden arrival and dash, unless turned off', () => {
    step();
    eventBus.emit('player-took-damage', { damage: 0 });
    eventBus.emit('player-took-damage', { damage: 10 });
    eventBus.emit('boss-spawned', {});
    eventBus.emit('player-dashed', {});
    expect(fake.effects).toEqual([
      {
        type: 'dual-rumble',
        startDelay: 0,
        duration: 120,
        weakMagnitude: 0.6,
        strongMagnitude: 0,
      },
      {
        type: 'dual-rumble',
        startDelay: 0,
        duration: 400,
        weakMagnitude: 0,
        strongMagnitude: 0.8,
      },
      {
        type: 'dual-rumble',
        startDelay: 0,
        duration: 60,
        weakMagnitude: 0.3,
        strongMagnitude: 0,
      },
    ]);

    fake.effects.length = 0;
    settingValues.accessibility.reducedMotion = true;
    eventBus.emit('player-dashed', {});
    settingValues.accessibility.reducedMotion = false;
    settingValues.controls.vibration = false;
    eventBus.emit('player-dashed', {});
    expect(fake.effects).toEqual([]);
  });

  it("keeps the pad quiet through a replayed run, not the viewer's own", () => {
    step();
    // The session says the run is a watched replay ('game-state').
    gameState.watchingReplay = true;
    eventBus.emit('player-took-damage', { damage: 10 });
    eventBus.emit('boss-spawned', {});
    eventBus.emit('player-dashed', {});
    expect(fake.effects).toEqual([]);

    gameState.watchingReplay = false;
    eventBus.emit('player-dashed', {});
    expect(fake.effects).toHaveLength(1);
  });
});
