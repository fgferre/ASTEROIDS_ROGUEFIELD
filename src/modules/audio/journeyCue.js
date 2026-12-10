// The journey's score: a recording per destination chapter
// (JOURNEY_CUES, data/audio/sectorScores.js), or any recording given by its
// `url` (the story's, STORY_CUE), played on the music path so
// the music slider, Mute All and the voices' duck apply. Each file has its
// "jump hit" JOURNEY_CUE_HIT_SECONDS in; a journey with a leap starts the
// file so the hit lands on the leap (a leap later than the hit: the file
// waits for it), a hop's at the start. A file that runs out before its
// journey ends calls `onRunOut` (the sector's music comes in). `end` fades it
// over MUSIC_JOURNEY.fadeSeconds, or MUSIC_JOURNEY.skipFadeSeconds when the
// journey is cut short; a new run or the audio's teardown stop it too.
// Under Settings over its scene it holds with the picture (`pause`: stopped
// there, started again where it was on `resume`).
import { MUSIC_JOURNEY } from '../../data/audio/music.js';
import {
  JOURNEY_CUES,
  JOURNEY_CUE_HIT_SECONDS,
} from '../../data/audio/sectorScores.js';

async function fetchBytes(url) {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`${url}: ${response.status}`);
  return response.arrayBuffer();
}

// `bytes`: the file prefetched before there was a context (null if it
// failed: fetched again here).
async function fetchAndDecode(context, url, bytes) {
  return context.decodeAudioData((await bytes) ?? (await fetchBytes(url)));
}

/**
 * `getContext()`/`getDestination()` the live AudioContext and the music
 * bus's input (the duck stage).
 */
export function createJourneyCue({
  getContext,
  getDestination,
  load = fetchAndDecode,
  fetchBytes: fetchFile = fetchBytes,
}) {
  const buffers = new Map(); // url -> Promise<AudioBuffer | null>
  // url -> Promise<ArrayBuffer | null>: fetched before the audio woke.
  const prefetched = new Map();
  // { context, source, out, take (begin's), from, timer }
  let playing = null;
  let token = 0;
  let loading = null; // { startedAt } of a cue still loading
  let pausedAt = null; // the context's time when the scene paused
  // { decoded, at, endAt, onRunOut } the cue paused, `at` s in (negative:
  // still waiting for its start)
  let held = null;

  function buffer(url) {
    const context = getContext();
    if (!url || !context) return null;
    if (!buffers.has(url)) {
      const bytes = prefetched.get(url);
      prefetched.delete(url);
      buffers.set(
        url,
        load(context, url, bytes).catch((error) => {
          buffers.delete(url);
          console.warn('[journeyCue] could not load the cue:', error);
          return null;
        })
      );
    }
    return buffers.get(url);
  }

  /**
   * The destination's cue (or `url`) is fetched ahead, so play() need not
   * wait; before the audio wakes (no context) only its bytes, decoded later.
   * Resolves (never rejects) once the file is in.
   */
  function prefetch({ chapter, url = JOURNEY_CUES[chapter] } = {}) {
    if (getContext()) return buffer(url);
    if (!url) return null;
    if (!prefetched.has(url)) {
      prefetched.set(
        url,
        fetchFile(url).catch(() => null)
      );
    }
    return prefetched.get(url);
  }

  function release(cue) {
    clearTimeout(cue.timer);
    try {
      cue.source.stop(0);
    } catch {
      // Already stopped.
    }
    cue.source.disconnect();
    cue.out.disconnect();
    if (playing === cue) playing = null;
  }

  function fadeOut(cue, seconds) {
    const now = cue.context.currentTime;
    const gain = cue.out.gain;
    gain.cancelScheduledValues(now);
    gain.setValueAtTime(gain.value, now);
    gain.linearRampToValueAtTime(0, now + seconds);
    try {
      cue.source.stop(now + seconds);
    } catch {
      // Already stopped.
    }
    clearTimeout(cue.timer);
    cue.timer = setTimeout(() => release(cue), (seconds + 0.2) * 1000);
  }

  /**
   * Starts the recording of `chapter` (or `url`) for a journey whose `moments`
   * ([{ id, at }]) and end (`duration`) fall that many seconds from now.
   * `onRunOut()` when the file ends on its own, the journey still on.
   * False when nothing will play; true when it plays (once loaded).
   */
  function play({
    moments = [],
    duration,
    chapter,
    url = JOURNEY_CUES[chapter],
    onRunOut,
  } = {}) {
    stop();
    const context = getContext();
    if (!context || !getDestination() || context.state !== 'running') {
      return false;
    }
    if (!Number.isFinite(duration)) return false;
    const pending = buffer(url);
    if (!pending) return false;

    const mine = ++token;
    // Shifted on by a pause while it loads (resume).
    const job = { startedAt: context.currentTime };
    loading = job;
    const leap = moments.find((m) => m.id === 'leap')?.at;
    // Where the file stands as the journey starts: negative = it waits.
    const base = leap === undefined ? 0 : JOURNEY_CUE_HIT_SECONDS - leap;
    pending.then((decoded) => {
      if (mine !== token || !decoded) return;
      loading = null;
      const now = pausedAt ?? context.currentTime;
      // Late by the load, the file catches up.
      const position = base + (now - job.startedAt);
      begin(context, {
        decoded,
        at: position,
        endAt: job.startedAt + duration,
        onRunOut,
      });
    });
    return true;
  }

  // The file from `at` s in, now (negative: it starts that many s from now);
  // paused, it waits for resume().
  function begin(context, take) {
    if (pausedAt !== null) {
      held = take;
      return;
    }
    const { decoded, at, onRunOut } = take;
    const now = context.currentTime;
    const source = context.createBufferSource();
    source.buffer = decoded;
    const out = context.createGain();
    source.connect(out);
    out.connect(getDestination());
    const cue = { context, source, out, take, from: now - at };
    // pause, end and stop let it go first: only its own end runs out.
    source.onended = () => {
      const ranOut = playing === cue;
      release(cue);
      if (ranOut) onRunOut?.();
    };
    source.start(
      now + Math.max(0, -at),
      Math.min(Math.max(0, at), decoded.duration)
    );
    playing = cue;
  }

  /** A scene stops under Settings: the cue stops, kept where it was. */
  function pause() {
    const context = getContext();
    if (pausedAt !== null || !context) return;
    pausedAt = context.currentTime;
    const cue = playing;
    if (!cue) return;
    playing = null;
    held = { ...cue.take, at: pausedAt - cue.from };
    fadeOut(cue, MUSIC_JOURNEY.skipFadeSeconds);
  }

  /** The scene goes on: the cue plays on from where it was. */
  function resume() {
    if (pausedAt === null) return;
    const context = getContext();
    const away = context.currentTime - pausedAt;
    pausedAt = null;
    if (loading) loading.startedAt += away;
    const cue = held;
    held = null;
    if (cue) begin(context, { ...cue, endAt: cue.endAt + away });
  }

  /** The journey ended: a cut short (a skip) fades fast, else gently. */
  function end() {
    token++; // a cue still loading never starts
    held = null;
    const cue = playing;
    if (!cue) return;
    playing = null;
    const early =
      cue.context.currentTime < cue.take.endAt - MUSIC_JOURNEY.earlySeconds;
    fadeOut(
      cue,
      early ? MUSIC_JOURNEY.skipFadeSeconds : MUSIC_JOURNEY.fadeSeconds
    );
  }

  /** Whatever plays stops over MUSIC_JOURNEY.skipFadeSeconds; nothing starts after. */
  function stop() {
    token++;
    held = null;
    const cue = playing;
    if (!cue) return;
    playing = null;
    fadeOut(cue, MUSIC_JOURNEY.skipFadeSeconds);
  }

  return Object.freeze({ play, end, stop, prefetch, pause, resume });
}
