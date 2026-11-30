// The one way a batch grows past its starting size (rockInstances.js,
// glowBatch.js, rimBatch.js): a full buffer is doubled, keeping what this
// frame already packed. Always a new attribute object, since the renderer
// cannot resize a GL buffer in place: it uploads the new one whole at its
// size on the next draw. The caller frees the old GL buffers first (mesh or
// geometry dispose). Rare by design: a frame that fits allocates nothing.

import { debugLog } from '../../core/debugLogging.js';
import { IS_DEV } from '../../core/env.js';

/** `attribute` at twice its length, same kind, item size and usage. */
export function doubled(attribute) {
  const array = new attribute.array.constructor(attribute.array.length * 2);
  array.set(attribute.array);
  const bigger = new attribute.constructor(
    array,
    attribute.itemSize,
    attribute.normalized
  );
  bigger.setUsage(attribute.usage);
  return bigger;
}

const told = new WeakSet();

/**
 * Dev builds only: one line the first time `batch` outgrows its starting
 * size, so a starting size that is too small shows up while playing.
 */
export function tellGrowth(batch, capacity) {
  if (!IS_DEV || told.has(batch)) return;
  told.add(batch);
  debugLog(
    `[render3d] ${batch.constructor.name} grew past its starting size: ${capacity}`
  );
}
