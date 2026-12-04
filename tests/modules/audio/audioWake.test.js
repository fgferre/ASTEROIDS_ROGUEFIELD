import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import AudioSystem from '../../../src/modules/AudioSystem.js';

// An initialized system whose context the browser put to sleep.
function setup(state) {
  const doc = new EventTarget();
  doc.visibilityState = 'visible';
  vi.stubGlobal('document', doc);
  const context = { state, resume: vi.fn(() => Promise.resolve()) };
  const audio = Object.create(AudioSystem.prototype);
  Object.assign(audio, {
    initialized: true,
    context,
    resumePromise: null,
    pendingSoundQueue: [],
  });
  audio._setupEarlyInit();
  return { doc, context, audio };
}

describe('the audio waking up after the browser put it to sleep', () => {
  beforeEach(() => vi.spyOn(console, 'warn').mockImplementation(() => {}));
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it.each(['suspended', 'interrupted'])(
    'resumes a %s context on the next touch',
    (state) => {
      const { doc, context } = setup(state);
      doc.dispatchEvent(new Event('touchend'));
      expect(context.resume).toHaveBeenCalledTimes(1);
    }
  );

  it('asks again inside the touch while an earlier resume is still pending', () => {
    const { doc, context, audio } = setup('interrupted');
    audio.resumePromise = new Promise(() => {});
    doc.dispatchEvent(new Event('touchend'));
    expect(context.resume).toHaveBeenCalledTimes(1);
  });

  it('leaves a running context alone', () => {
    const { doc, context } = setup('running');
    doc.dispatchEvent(new Event('pointerup'));
    doc.dispatchEvent(new Event('visibilitychange'));
    expect(context.resume).not.toHaveBeenCalled();
  });

  it('resumes a sleeping context when the page becomes visible', () => {
    const { doc, context } = setup('suspended');
    doc.dispatchEvent(new Event('visibilitychange'));
    expect(context.resume).toHaveBeenCalledTimes(1);
  });
});
