import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { sceneClock } from '../../src/core/sceneClock.js';

// The story scenes' clock: the page's own until a pause, which stops its
// time and its timers; a resume goes on from the same point.
describe('sceneClock', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'performance'] });
  });
  afterEach(() => {
    sceneClock.resume();
    vi.useRealTimers();
  });

  // First in the file: no pause has happened yet.
  it('never paused, it is the page clock and its timers fire on their exact wait', () => {
    const fired = vi.fn();
    sceneClock.setTimeout(fired, 1000);
    vi.advanceTimersByTime(999);
    expect(fired).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(fired).toHaveBeenCalledTimes(1);
    expect(sceneClock.now()).toBe(performance.now());
  });

  it('paused, its time stands still and a timer waits; resumed, the timer fires after what was left', () => {
    const fired = vi.fn();
    const heard = [];
    const unhear = sceneClock.onChange((paused) => heard.push(paused));
    sceneClock.setTimeout(fired, 1000);
    vi.advanceTimersByTime(400);
    sceneClock.pause();
    const at = sceneClock.now();
    vi.advanceTimersByTime(5000);
    expect(sceneClock.now()).toBe(at);
    expect(fired).not.toHaveBeenCalled();
    sceneClock.resume();
    vi.advanceTimersByTime(599);
    expect(fired).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(fired).toHaveBeenCalledTimes(1);
    expect(sceneClock.now() - at).toBe(600);
    expect(heard).toEqual([true, false]);
    unhear();
  });

  it('a timer cleared while paused never fires', () => {
    const fired = vi.fn();
    const timer = sceneClock.setTimeout(fired, 100);
    sceneClock.pause();
    sceneClock.clearTimeout(timer);
    sceneClock.resume();
    vi.advanceTimersByTime(1000);
    expect(fired).not.toHaveBeenCalled();
  });
});
