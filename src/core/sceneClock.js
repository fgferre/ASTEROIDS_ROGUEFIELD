// src/core/sceneClock.js
//
// The story scenes' clock (the owner asked for Settings over everything): the
// cinematics' timers, their pictures and camera moves, the lines on air and
// their voices, the end credits' roll. It runs with the page's clock and
// stops only while Settings (or another holder of scenes) covers a scene
// (services/session/runHolds.js decides);
// stopped, its time does not advance and its timers keep what was left of
// their wait. Never paused, it is the page's clock exactly: `now()` is
// performance.now() and each timer is one setTimeout of the same wait.

let pausedAt = null;
// The time spent paused, all pauses together.
let lost = 0;
const timers = new Set();
const listeners = new Set();

function now() {
  return (pausedAt ?? performance.now()) - lost;
}

function arm(timer, ms) {
  timer.id = setTimeout(() => {
    timers.delete(timer);
    timer.fn();
  }, ms);
}

export const sceneClock = {
  /** Its time in ms: the page's, less every pause. */
  now,

  get paused() {
    return pausedAt !== null;
  },

  /** `fn` after `ms` of the scene's time; the handle clearTimeout takes. */
  setTimeout(fn, ms) {
    const timer = { fn, due: now() + ms, id: null };
    timers.add(timer);
    if (pausedAt === null) arm(timer, ms);
    return timer;
  },

  clearTimeout(timer) {
    if (!timer) return;
    clearTimeout(timer.id);
    timers.delete(timer);
  },

  pause() {
    if (pausedAt !== null) return;
    pausedAt = performance.now();
    timers.forEach((timer) => clearTimeout(timer.id));
    listeners.forEach((listener) => listener(true));
  },

  resume() {
    if (pausedAt === null) return;
    lost += performance.now() - pausedAt;
    pausedAt = null;
    timers.forEach((timer) => arm(timer, Math.max(0, timer.due - now())));
    listeners.forEach((listener) => listener(false));
  },

  /** `listener(paused)` on each pause and resume; returns the unsubscribe. */
  onChange(listener) {
    listeners.add(listener);
    return () => listeners.delete(listener);
  },
};
