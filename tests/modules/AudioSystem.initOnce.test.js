import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import AudioSystem from '../../src/modules/AudioSystem.js';
import RandomService from '../../src/core/RandomService.js';
import { setupGlobalMocks, cleanupGlobalState } from '../__helpers__/setup.js';
import {
  createAudioContextStub,
  createSettingsStub,
} from '../__helpers__/stubs.js';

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
