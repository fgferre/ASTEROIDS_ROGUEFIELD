import { readFileSync } from 'node:fs';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import AudioSystem from '../../src/modules/AudioSystem.js';
import { createEngineModel } from '../../src/modules/audio/engineModel.js';
import RandomService from '../../src/core/RandomService.js';
import { setupGlobalMocks, cleanupGlobalState } from '../__helpers__/setup.js';
import {
  createAudioContextStub,
  createSettingsStub,
} from '../__helpers__/stubs.js';

// The engine's model, on whichever context it is given.
vi.mock('../../src/modules/audio/engineModel.js', () => ({
  createEngineModel: vi.fn(({ context }) => ({
    context,
    setVolume() {},
    stop() {},
    dispose() {},
  })),
}));

// A context whose resume() waits until the test lets it go, like a phone where
// the first tap's pointerdown and touchstart both arrive before it settles.
function stubAudioContexts() {
  const made = [];
  const resumes = [];
  function FakeAudioContext() {
    const context = createAudioContextStub({ state: 'suspended' });
    context.resume = vi.fn(
      () =>
        new Promise((resolve, reject) => {
          resumes.push({
            resolve: () => {
              context.state = 'running';
              resolve();
            },
            reject,
          });
        })
    );
    context.close = vi.fn(async () => {
      context.state = 'closed';
    });
    made.push(context);
    return context;
  }
  vi.stubGlobal('window', { AudioContext: FakeAudioContext });
  return { made, resumes };
}

const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

const ENGINE_MANIFEST = JSON.parse(
  readFileSync(
    new URL('../../src/public/audio/engine/manifest.json', import.meta.url)
  )
);

describe('AudioSystem builds itself once', () => {
  let audio;
  let contexts;

  beforeEach(() => {
    setupGlobalMocks();
    contexts = stubAudioContexts();
    audio = new AudioSystem({
      random: new RandomService('audio-system:init-once'),
      settings: createSettingsStub(),
    });
    vi.spyOn(console, 'warn').mockImplementation(() => {});
  });

  afterEach(() => {
    clearInterval(audio.performanceStatsInterval);
    clearInterval(audio.thrusterInactivityCheckInterval);
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    cleanupGlobalState();
  });

  const expectOneWiredGraph = () => {
    expect(contexts.made).toHaveLength(1);
    expect(audio.initialized).toBe(true);
    expect(audio.context).toBe(contexts.made[0]);
    const ducking = audio.duckingController;
    expect(ducking.context).toBe(audio.context);
    expect(ducking._musicSpliceTo).toBe(audio.musicGain);
    expect(ducking._effectsSpliceTo).toBe(audio.effectsGain);
    expect(audio.fileTrackManager.context).toBe(audio.context);
    expect(audio.fileTrackManager.targetNode).toBe(ducking.musicDuckGain);
  };

  it('two calls before resume() settles make one context, and the stages feed the facade gains', async () => {
    const first = audio.init();
    const second = audio.init();
    await settle();
    expect(contexts.made).toHaveLength(1);
    contexts.resumes[0].resolve();
    await Promise.all([first, second]);
    expectOneWiredGraph();
  });

  it('two gesture listeners and the session service all resolve on the same build', async () => {
    const callers = [audio.init(), audio.init(), audio.init()];
    await settle();
    contexts.resumes[0].resolve();
    await expect(Promise.all(callers)).resolves.toHaveLength(3);
    expectOneWiredGraph();
  });

  it('a failed resume leaves nothing half-built and a later call retries cleanly', async () => {
    const failing = audio.init();
    const alongside = audio.init();
    await settle();
    contexts.resumes[0].reject(new Error('not allowed'));
    await expect(failing).resolves.toBeUndefined();
    await expect(alongside).resolves.toBeUndefined();
    expect(audio.initialized).toBe(false);
    expect(audio.context).toBeNull();
    expect(audio.masterGain).toBeNull();
    expect(audio.musicGain).toBeNull();
    expect(contexts.made[0].close).toHaveBeenCalledTimes(1);
    expect(audio.duckingController.initialized).toBeFalsy();
    expect(audio.fileTrackManager.initialized).toBeFalsy();

    const retry = audio.init();
    await settle();
    expect(contexts.made).toHaveLength(2);
    contexts.resumes[1].resolve();
    await retry;
    expect(audio.context).toBe(contexts.made[1]);
    expect(audio.duckingController._musicSpliceTo).toBe(audio.musicGain);
    expect(audio.fileTrackManager.context).toBe(contexts.made[1]);
  });

  // The duck stages exist from the effects bus on; the effects bus and the
  // file tracks too by the recorded score's turn, and the score by the menu
  // music's.
  it.each([
    ['the effects bus', (audio) => [audio.sfxBus, 'init']],
    ['the recorded score', (audio) => [audio.sectorScore, 'init']],
    ['the menu music', (audio) => [audio, '_syncMenuTrackForCurrentScreen']],
  ])(
    'a build that fails at %s, past the duck stages, leaves none of its parts on the closed context',
    async (_, failingStep) => {
      // The retry's nodes remember the context that made them.
      const tag = (context) =>
        ['createGain', 'createBiquadFilter'].forEach((name) => {
          const make = context[name];
          context[name] = vi.fn((...args) =>
            Object.assign(make(...args), { context })
          );
        });
      const made = (context) =>
        ['createGain', 'createBiquadFilter', 'createBufferSource'].map(
          (name) => context[name].mock.calls.length
        );
      // The engine's files are in (the boot); the menu shows.
      await audio.sfxBus.engine.load(async (path) =>
        path === 'manifest.json'
          ? { json: async () => ENGINE_MANIFEST }
          : { arrayBuffer: async () => new ArrayBuffer(8) }
      );
      createEngineModel.mockClear();
      audio.fileTrackManager.currentScreen = 'menu';
      const menuMusic = vi.spyOn(audio, 'playFileTrack');
      let madeOnClosed;
      vi.spyOn(...failingStep(audio)).mockImplementationOnce(() => {
        madeOnClosed = made(contexts.made[0]);
        throw new Error('a node the device refused');
      });
      const failing = audio.init();
      await settle();
      contexts.resumes[0].resolve();
      await failing;
      expect(audio.initialized).toBe(false);
      expect(contexts.made[0].state).toBe('closed');
      // Until the retry, no part holds the closed context.
      [
        audio.duckingController,
        audio.fileTrackManager,
        audio.sectorScore,
      ].forEach((part) => expect(part.context).toBeNull());
      expect(audio.sfxBus.ambientBus).toBeNull();

      const retry = audio.init();
      await settle();
      tag(contexts.made[1]);
      contexts.resumes[1].resolve();
      await retry;
      await settle();
      expect(audio.initialized).toBe(true);
      const live = contexts.made[1];
      expect(audio.context).toBe(live);
      const ducking = audio.duckingController;
      expect(ducking.context).toBe(live);
      expect(ducking._musicSpliceTo).toBe(audio.musicGain);
      [
        ducking.musicDuckGain,
        ducking.musicVoiceDuckGain,
        ducking.effectsDuckGain,
        audio.sfxBus.ambientBus,
        audio.sfxBus.protectedBus,
        audio.fileTrackManager._muffle.gain,
      ].forEach((node) => expect(node.context).toBe(live));
      expect(audio.fileTrackManager.context).toBe(live);
      expect(audio.fileTrackManager.targetNode).toBe(ducking.musicDuckGain);
      // Nothing more was built on the closed context; the engine plays.
      expect(made(contexts.made[0])).toEqual(madeOnClosed);
      expect(
        createEngineModel.mock.calls.map(([{ context }]) => context)
      ).toEqual([live]);
      expect(menuMusic).toHaveBeenCalledWith('menu-opening');
    }
  );

  it('a call after a successful build does nothing', async () => {
    const first = audio.init();
    await settle();
    contexts.resumes[0].resolve();
    await first;
    const masterGain = audio.masterGain;
    await audio.init();
    expect(contexts.made).toHaveLength(1);
    expect(audio.masterGain).toBe(masterGain);
  });
});
