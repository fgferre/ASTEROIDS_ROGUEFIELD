import { describe, expect, it } from 'vitest';
import {
  HEART_CAP,
  HeartTokens,
  ORB_CAP,
  OrbCrystals,
  crystalGeometry,
} from '../../../src/modules/render3d/fieldTokens.js';
import { fieldX } from '../../../src/modules/render3d/batches.js';
import THREE from '../../../src/modules/render3d/three.js';

const GOLD = [1, 0.68, 0];

describe('OrbCrystals', () => {
  it('draws every orb in one batch, a higher tier bigger and with its shards', () => {
    const crystals = new OrbCrystals(
      THREE,
      new THREE.Scene(),
      new THREE.Vector3(0, 1, 0)
    );
    crystals.begin();
    crystals.pushOrb({}, { x: 100, y: 100 }, 1, 8, 0, GOLD);
    crystals.pushOrb({}, { x: 200, y: 100 }, 6, 16, 0, GOLD);
    crystals.end();

    const { mesh } = crystals;
    expect(mesh.count).toBe(2);
    expect(mesh.visible).toBe(true);
    const scaleOf = (i) => {
      const matrix = new THREE.Matrix4();
      mesh.getMatrixAt(i, matrix);
      const scale = new THREE.Vector3();
      matrix.decompose(new THREE.Vector3(), new THREE.Quaternion(), scale);
      return scale.x;
    };
    expect(scaleOf(1)).toBeGreaterThan(scaleOf(0));
    const rich = mesh.geometry.attributes.aRich.array;
    expect(rich[0]).toBe(0);
    expect(rich[1]).toBe(1);

    crystals.begin();
    crystals.end();
    expect(mesh.visible).toBe(false);
  });

  // a horde's death: far past the starting size, each orb with its shards
  it('grows past its starting size and keeps every orb and its aRich', () => {
    const crystals = new OrbCrystals(
      THREE,
      new THREE.Scene(),
      new THREE.Vector3(0, 1, 0)
    );
    const pack = (orbs) => {
      crystals.begin();
      for (let i = 0; i < orbs; i += 1) {
        crystals.pushOrb({}, { x: i, y: 0 }, (i % 6) + 1, 8, 0, GOLD);
      }
      crystals.end();
    };
    const total = 2500;
    pack(total);

    const { mesh } = crystals;
    const rich = mesh.geometry.attributes.aRich;
    expect(total).toBeGreaterThan(ORB_CAP);
    expect(mesh.count).toBe(total);
    expect(rich.count).toBe(crystals.capacity);
    expect(mesh.instanceMatrix.count).toBe(crystals.capacity);
    const matrix = new THREE.Matrix4();
    [0, ORB_CAP - 1, ORB_CAP, total - 1].forEach((i) => {
      mesh.getMatrixAt(i, matrix);
      expect(fieldX(matrix.elements[12])).toBeCloseTo(i);
      expect(rich.getX(i)).toBeCloseTo([0, 0, 1 / 3, 2 / 3, 1, 1][i % 6]);
    });
    expect(rich.updateRanges).toEqual([{ start: 0, count: total }]);

    // a frame with fewer: no shrink, no new buffers
    const { instanceMatrix } = mesh;
    pack(5);
    expect(mesh.instanceMatrix).toBe(instanceMatrix);
    expect(mesh.geometry.attributes.aRich).toBe(rich);
    expect(mesh.count).toBe(5);
  });

  it('keeps the crystal to tens of triangles (there can be hundreds)', () => {
    const triangles = crystalGeometry(THREE).getAttribute('position').count / 3;
    expect(triangles).toBeLessThanOrEqual(48);
  });
});

describe('HeartTokens', () => {
  it('grows past its starting size and keeps every heart', () => {
    const hearts = new HeartTokens(
      THREE,
      new THREE.Scene(),
      new THREE.Vector3(0, 1, 0)
    );
    const total = 200;
    hearts.begin();
    for (let i = 0; i < total; i += 1) hearts.pushHeart(i, 0, 10, 0, GOLD);
    hearts.end();

    const { mesh } = hearts;
    expect(total).toBeGreaterThan(HEART_CAP);
    expect(mesh.count).toBe(total);
    const matrix = new THREE.Matrix4();
    mesh.getMatrixAt(total - 1, matrix);
    expect(fieldX(matrix.elements[12])).toBeCloseTo(total - 1);
    expect(mesh.instanceColor.getX(total - 1)).toBe(GOLD[0]);
  });
});
