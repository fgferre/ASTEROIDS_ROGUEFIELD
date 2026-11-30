// The one way a batch grows past its starting size (rockInstances.js,
// glowBatch.js, rimBatch.js): a full buffer is doubled, keeping what this
// frame already packed. Always a new attribute object, since the renderer
// cannot resize a GL buffer in place: it uploads the new one whole at its
// size on the next draw. The caller frees the old GL buffers first (mesh or
// geometry dispose). Rare by design: a frame that fits allocates nothing.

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
