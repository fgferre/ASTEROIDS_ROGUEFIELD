/* eslint-disable no-restricted-properties -- Three.js reads the global Math.random (its UUIDs, its rand* helpers); this is the one place that swaps it */
// Reproducible builds under a library that reads Math.random. `seeded(fn)`
// hands Math.random to the owner's generator for exactly one synchronous
// call and puts back what was there (the dev guard) in a finally, so nothing
// else on the page reads the owner's values while it waits: an async `fn`
// is refused (in dev it throws; its first part already ran seeded). The
// generator keeps its state between calls, so a build cut into slices
// (runSlice) continues one stream slice after slice.

import { IS_DEV } from './env.js';

/** `next`: the owner's persistent () => [0, 1). */
export function createSeeded(next) {
  return function seeded(fn) {
    const previous = Math.random;
    Math.random = next;
    let result;
    try {
      result = fn();
    } finally {
      Math.random = previous;
    }
    if (IS_DEV && typeof result?.then === 'function') {
      throw new Error(
        '[seeded] An async build would leave its values to whatever runs while it waits: seed each synchronous part.'
      );
    }
    return result;
  };
}

/**
 * Steps `iterator` (a build written as a generator, one `yield` where it may
 * pause) inside `seeded`, at least once, until it ends or `budgetMs` has
 * passed. True once it has ended. The caller yields to the page between slices.
 */
export function runSlice(seeded, iterator, budgetMs) {
  const until = performance.now() + budgetMs;
  let done;
  do {
    done = seeded(() => iterator.next().done);
  } while (!done && performance.now() < until);
  return done;
}

/** Runs a generator build to its end at once (the synchronous path). */
export function drain(iterator) {
  let step = iterator.next();
  while (!step.done) step = iterator.next();
  return step.value;
}

/**
 * One stream two owners draw from in turn (the `three-stream` service, made
 * before either): the menu hands it the generator of the fork it makes with
 * its others (`menu.three-uuid`, at the moment it always has), the renderer
 * borrows `seeded`; both draw the same values in the same order as when the
 * renderer borrowed the menu's own wrapper.
 */
export function createSeededStream() {
  let next = null;
  return {
    use(generator) {
      next = generator;
    },
    seeded: createSeeded(() => next()),
  };
}
