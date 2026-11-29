import { describe, expect, it } from 'vitest';
import { EventBus } from '../../src/core/EventBus.js';
import { createReplayController } from '../../src/bootstrap/replaySession.js';
import { FIRST_RUN_MODE } from '../../src/core/runMode.js';

// The recording stops at the death and goes on from the death's step after
// a Retry, the Retry in it (audit 10: a whole recording for every run).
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
    let step = 0;
    // The per-step seam (InputSystem): the recorder's while a run records.
    let source = null;
    const session = {
      replayRecorder: null,
      getSessionState: () => 'running',
      mode: FIRST_RUN_MODE,
      services,
      getConfiguredHullId: () => 'interceptor',
    };
    const controller = createReplayController({
      eventBus,
      input: {
        setInputSource(next) {
          source = next;
        },
      },
      session,
      progression: { pendingUpgradeOptions: [] },
      ui: {},
      getStep: () => step,
    });
    const advance = (steps) => {
      for (let i = 0; i < steps; i += 1) {
        source?.({ up: true });
        step += 1;
      }
    };
    return { eventBus, session, controller, advance, skip: (n) => (step += n) };
  };

  it('keeps the recording to the death on the death screen', () => {
    const { eventBus, session } = setup();
    eventBus.emit('game-started', {});
    eventBus.emit('player-died', {});
    expect(session.replayRecorder).not.toBeNull();
  });

  it('keeps it through a Retry, the steps under the end screen left out', () => {
    const { eventBus, session, advance, skip } = setup();
    eventBus.emit('game-started', {});
    advance(10);
    eventBus.emit('player-died', {});
    const recorder = session.replayRecorder;
    skip(180); // the field plays on under the end screen
    eventBus.emit('session-retry-countdown', { phase: 'start' });
    eventBus.emit('screen-changed', {
      screen: 'playing',
      source: 'retry-complete',
    });
    advance(5);
    expect(session.replayRecorder).toBe(recorder);
    expect(recorder.toJSON()).toMatchObject({
      steps: 15,
      events: [[10, 'retry']],
    });
  });

  it('keeps it once a won run goes on, the Continue at its step', () => {
    const { eventBus, session, advance } = setup();
    eventBus.emit('game-started', {});
    advance(7);
    eventBus.emit('run-continued', { fromLayer: 10 });
    expect(session.replayRecorder.toJSON().events).toEqual([[7, 'continue']]);
  });

  // Won by shots still flying under the death's screen, then continued: the
  // steps after the death were never the recording's.
  it('drops it once a run won under its death screen goes on', () => {
    const { eventBus, session, advance } = setup();
    eventBus.emit('game-started', {});
    advance(7);
    eventBus.emit('player-died', {});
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
