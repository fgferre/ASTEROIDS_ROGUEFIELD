import { afterEach, describe, expect, it } from 'vitest';
import { setField } from '../../../src/core/field.js';
import { createFieldVeil } from '../../../src/modules/render3d/fieldVeil.js';
import THREE from '../../../src/modules/render3d/three.js';

// The four curtain walls (one unit long, stretched): world x/z of each
// one's middle and its length.
function walls(veil) {
  return veil.group.children
    .filter((mesh) => mesh.geometry.parameters.width === 1)
    .map((mesh) => [mesh.position.x, mesh.position.z, mesh.scale.x]);
}

describe('fieldVeil', () => {
  afterEach(() => setField());

  it('draws the border and its walls on the field, and follows a new field without a rebuild', () => {
    const veil = createFieldVeil(THREE, new THREE.Scene());
    expect(veil.half.toArray()).toEqual([400, 300]);
    expect(walls(veil)).toEqual([
      [0, -300, 800],
      [0, 300, 800],
      [-400, 0, 600],
      [400, 0, 600],
    ]);
    setField({ width: 1600, height: 1200 });
    veil.update(1 / 60);
    expect(veil.half.toArray()).toEqual([800, 600]);
    expect(walls(veil)).toEqual([
      [0, -600, 1600],
      [0, 600, 1600],
      [-800, 0, 1200],
      [800, 0, 1200],
    ]);
  });
});
