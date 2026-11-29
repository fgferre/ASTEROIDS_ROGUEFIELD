import { describe, expect, it } from 'vitest';
import { EventBus } from '../../src/core/EventBus.js';
import { createReplayController } from '../../src/bootstrap/replaySession.js';
import { FIRST_RUN_MODE } from '../../src/core/runMode.js';

// The recording ends at the death; a Retry plays on past it, so the dev F9
// must not offer that recording as the run's (outside audit 8, verdict A6).
describe('the run recording and a Retry', () => {
  const setup = () => {
    const eventBus = new EventBus();
    const services = {
      difficulty: {
        getRunSeed: () => 7,
        getDifficulty: () => 'veteran',
        dateKey: null,
        useReplay() {},
      },
      player: { stickSensitivity: 'medium' },
      hangar: { getRunSetup: () => null, useReplaySetup() {} },
    };
    const session = {
      replayRecorder: null,
      mode: FIRST_RUN_MODE,
      services,
      getConfiguredHullId: () => 'interceptor',
    };
    const controller = createReplayController({
      eventBus,
      input: { setInputSource() {} },
      session,
      progression: { pendingUpgradeOptions: [] },
      ui: {},
      getStep: () => 0,
    });
    return { eventBus, session, controller };
  };

  it('keeps the recording to the death on the death screen', () => {
    const { eventBus, session } = setup();
    eventBus.emit('game-started', {});
    eventBus.emit('player-died', {});
    expect(session.replayRecorder).not.toBeNull();
  });

  it('drops it once a Retry starts', () => {
    const { eventBus, session } = setup();
    eventBus.emit('game-started', {});
    eventBus.emit('player-died', {});
    eventBus.emit('session-retry-countdown', { remaining: 3 });
    expect(session.replayRecorder).toBeNull();
  });

  // Nor a won run that went on into the Deep Field: the victory screen
  // opens on the clock, and a replay never presses Continue.
  it('drops it once a won run goes on', () => {
    const { eventBus, session } = setup();
    eventBus.emit('game-started', {});
    eventBus.emit('run-continued', { fromLayer: 10 });
    expect(session.replayRecorder).toBeNull();
  });

  // A replay watched after the viewer's own run: its end screen has nothing
  // of the viewer's to save.
  it('drops the run before when a replay starts', () => {
    const { eventBus, session, controller } = setup();
    eventBus.emit('game-started', {});
    eventBus.emit('player-died', {});
    controller.arm({ mode: 'normal', hull: null, hangar: null, stick: [] });
    eventBus.emit('game-started', {});
    expect(session.replayRecorder).toBeNull();
  });
});
