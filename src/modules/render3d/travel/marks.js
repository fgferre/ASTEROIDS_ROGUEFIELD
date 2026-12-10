// The marks a place gives a journey to fly past and to frame (travelScene.js,
// shots.js, motion.js), declared with its set (places/index.js `marks`):
// found when a journey starts, in the scene, as its set stands for the
// journey (placeSets.js setFlight).

// Each layer's bounds in its holder's frame, by set: found once, and gone
// with the set (a place given up keeps nothing alive here).
const BOUNDS = new WeakMap();

function layerBounds(THREE, set) {
  if (BOUNDS.has(set)) return BOUNDS.get(set);
  const m = new THREE.Matrix4();
  const bounds = set.layers.map((layer) => {
    const box = new THREE.Box3();
    layer.object.traverse((o) => {
      if (!o.geometry) return;
      if (!o.geometry.boundingBox) o.geometry.computeBoundingBox();
      m.identity();
      for (let q = o; q && q !== layer.holder; q = q.parent) {
        q.updateMatrix();
        m.premultiply(q.matrix);
      }
      box.union(o.geometry.boundingBox.clone().applyMatrix4(m));
    });
    return box;
  });
  BOUNDS.set(set, bounds);
  return bounds;
}

/**
 * Mark `spec` of `set` (placeSets.js built set) into `out`, in the scene:
 * its layers laid out for a camera aiming at field point (x, z), the set
 * posed by `pose` (Matrix4).
 */
export function markPoint(THREE, set, spec, x, z, pose, out) {
  const layer = set.layers[spec.layer];
  if (spec.at) out.fromArray(spec.at);
  else {
    const box = layerBounds(THREE, set)[spec.layer];
    const [a, b, c] = spec.share;
    out.set(
      box.min.x + (box.max.x - box.min.x) * a,
      box.min.y + (box.max.y - box.min.y) * b,
      box.min.z + (box.max.z - box.min.z) * c
    );
  }
  out.x += layer.anchor[0] + x * layer.follow;
  out.y += layer.anchor[1];
  out.z += layer.anchor[2] + z * layer.follow;
  return out.applyMatrix4(pose);
}
