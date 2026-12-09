import { setFlagsFromString } from 'node:v8';
import { runInNewContext } from 'node:vm';
import { describe, expect, it, vi } from 'vitest';
import { markPoint } from '../../../../src/modules/render3d/travel/marks.js';
import THREE from '../../../../src/modules/render3d/three.js';

// A built place set as markPoint reads it: one layer, one box in it.
function placeSet() {
  const holder = new THREE.Group();
  const object = new THREE.Group();
  object.add(
    new THREE.Mesh(
      new THREE.BoxGeometry(100, 40, 60),
      new THREE.MeshBasicMaterial()
    )
  );
  holder.add(object);
  return { layers: [{ object, holder, anchor: [0, 0, 0], follow: 0 }] };
}

const SPEC = { layer: 0, share: [0.5, 1, 0.5] };
const mark = (set) =>
  markPoint(THREE, set, SPEC, 0, 0, new THREE.Matrix4(), new THREE.Vector3());

describe('journey marks', () => {
  it("finds a set's bounds once, however many journeys mark it", () => {
    const set = placeSet();
    const walk = vi.spyOn(set.layers[0].object, 'traverse');
    expect(mark(set).y).toBe(20);
    expect(mark(set).y).toBe(20);
    expect(walk).toHaveBeenCalledTimes(1);
  });

  it('keeps nothing of a place set once the game lets go of it', async () => {
    setFlagsFromString('--expose_gc');
    const gc = runInNewContext('gc');
    let set = placeSet();
    mark(set);
    const gone = new WeakRef(set);
    set = null;
    // a WeakRef holds its target to the end of the job that made it
    await new Promise((resolve) => setTimeout(resolve, 0));
    gc();
    expect(gone.deref()).toBeUndefined();
  });
});
