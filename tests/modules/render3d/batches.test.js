import { afterEach, describe, expect, it } from 'vitest';
import { setField } from '../../../src/core/field.js';
import {
  CapsuleBatch,
  PointBatch,
  RibbonBatch,
  SHOT_SHAPES,
  fieldX,
  fieldY,
  rgbOf,
  sceneX,
  sceneZ,
} from '../../../src/modules/render3d/batches.js';
import THREE from '../../../src/modules/render3d/three.js';

const WHITE = [1, 1, 1];

describe('field to scene', () => {
  afterEach(() => setField());

  it('puts the scene’s origin on the live field’s centre, and back', () => {
    expect([sceneX(0), sceneZ(0), sceneX(800), sceneZ(600)]).toEqual([
      -400, -300, 400, 300,
    ]);
    setField({ width: 1600, height: 1200 });
    expect([sceneX(0), sceneZ(0), sceneX(1600), sceneZ(1200)]).toEqual([
      -800, -600, 800, 600,
    ]);
    expect([fieldX(sceneX(1234)), fieldY(sceneZ(987))]).toEqual([1234, 987]);
  });
});

describe('rgbOf', () => {
  it('returns the same shared colour for a repeated string, alpha dropped', () => {
    const a = rgbOf(THREE, 'rgba(255, 0, 0, 0.5)');
    expect(rgbOf(THREE, 'rgba(255, 0, 0, 0.5)')).toBe(a);
    expect(rgbOf(THREE, 'rgb(255, 0, 0)')).toBe(a);
    expect(a[0]).toBeCloseTo(1);
    expect(a[1]).toBe(0);
    expect(rgbOf(THREE, undefined)).toEqual([1, 1, 1]);
  });

  it('keeps the shared colour through a flood of one-off alpha strings', () => {
    const a = rgbOf(THREE, 'rgb(0, 255, 0)');
    for (let i = 0; i < 10000; i++) {
      expect(rgbOf(THREE, `rgba(0, 255, 0, ${i / 10000})`)).toBe(a);
    }
    expect(rgbOf(THREE, 'rgb(0, 255, 0)')).toBe(a);
  });
});

describe('PointBatch', () => {
  // a horde's sparks: far past the starting size, then a smaller frame
  it('grows past its starting size and keeps every point', () => {
    const points = new PointBatch(THREE, 900, { attenuate: false });
    const pack = (n) => {
      points.begin();
      for (let i = 0; i < n; i += 1) points.push(i, 2, 0, WHITE, 3, 1);
      points.end(1);
    };
    const total = 10000;
    pack(total);

    const { geometry } = points;
    const position = geometry.attributes.position;
    expect(geometry.drawRange.count).toBe(total);
    expect(position.count).toBe(points.capacity);
    expect(points.positions).toBe(position.array);
    [0, 899, 900, total - 1].forEach((i) => {
      expect(fieldX(position.getX(i))).toBeCloseTo(i);
      expect(geometry.attributes.aSize.getX(i)).toBe(3);
    });
    expect(geometry.attributes.aAlpha.updateRanges).toEqual([
      { start: 0, count: total },
    ]);

    pack(5);
    expect(geometry.attributes.position).toBe(position);
    expect(geometry.drawRange.count).toBe(5);
  });
});

describe('RibbonBatch', () => {
  it('turns light about its own line and keeps floor marks flat', () => {
    const ribbons = new RibbonBatch(THREE, 8);
    ribbons.begin();
    ribbons.tube(0, 0, 10, 0, 3, WHITE, 2, 1);
    ribbons.segment(0, 0, 10, 0, 3, WHITE, 2, 1);
    ribbons.end();

    // the tube: half widths for the shader, along its tangent (+x)
    expect([...ribbons.sides.slice(0, 4)]).toEqual([1, -1, 1, -1]);
    expect([...ribbons.axes.slice(0, 2)]).toEqual([1, 0]);
    // the floor mark: already spread on the field plane, no half width
    expect([...ribbons.sides.slice(4, 8)]).toEqual([0, 0, 0, 0]);
    expect(ribbons.geometry.drawRange.count).toBe(12);
  });

  it('shares each corner tangent between the two segments of a trail', () => {
    const ribbons = new RibbonBatch(THREE, 8);
    ribbons.begin();
    ribbons.px.set([0, 10, 10]);
    ribbons.py.set([0, 0, 10]);
    ribbons.polyline(3, 2, WHITE, 4, 1);
    ribbons.end();

    const { axes, sides } = ribbons;
    // segment 0 ends and segment 1 starts on the same tangent: no seam
    expect([axes[4], axes[5]]).toEqual([axes[8], axes[9]]);
    expect(Math.hypot(axes[4], axes[5])).toBeCloseTo(1);
    // the tail is a point, the head full width
    expect(sides[0]).toBe(0);
    expect(sides[6]).toBe(2);
  });
});

describe('RibbonBatch growth', () => {
  const pack = (ribbons, n) => {
    ribbons.begin();
    for (let i = 0; i < n; i += 1) ribbons.segment(i, 0, i, 10, 1, WHITE, 2, 1);
    ribbons.end();
  };

  // a horde's trails: several times the starting size, then a smaller frame
  it('grows past its starting size and keeps every quad', () => {
    const ribbons = new RibbonBatch(THREE, 100);
    const total = 700;
    pack(ribbons, total);

    const { geometry } = ribbons;
    const position = geometry.attributes.position;
    const { index } = geometry;
    expect(geometry.drawRange.count).toBe(total * 6);
    expect(index.count).toBe((ribbons.maxVerts / 4) * 6);
    expect(ribbons.positions).toBe(position.array);
    // the last quad: its four vertices on its own segment, wound as the first
    const q = total - 1;
    const middle = (position.getX(q * 4) + position.getX(q * 4 + 1)) / 2;
    expect(fieldX(middle)).toBeCloseTo(q);
    expect([...index.array.slice(q * 6, q * 6 + 6)]).toEqual(
      [0, 1, 2, 2, 1, 3].map((k) => q * 4 + k)
    );

    pack(ribbons, 5);
    expect(geometry.attributes.position).toBe(position);
    expect(geometry.index).toBe(index);
    expect(geometry.drawRange.count).toBe(30);
  });

  // a 16-bit index cannot name a vertex past 65,534
  it('switches to a 32-bit index past the 16-bit limit', () => {
    const ribbons = new RibbonBatch(THREE, 4000);
    expect(ribbons.geometry.index.array).toBeInstanceOf(Uint16Array);
    const total = 20000;
    pack(ribbons, total);

    const { index } = ribbons.geometry;
    expect(index.array).toBeInstanceOf(Uint32Array);
    expect(ribbons.geometry.drawRange.count).toBe(total * 6);
    expect(index.array[(total - 1) * 6 + 5]).toBe(total * 4 - 1);
  });
});

describe('CapsuleBatch', () => {
  // a horde's shots: several times the starting size, then a smaller frame
  it('grows past its starting size and keeps every shot', () => {
    const shots = new CapsuleBatch(THREE, 240);
    const pack = (n) => {
      shots.begin();
      for (let i = 0; i < n; i += 1) {
        shots.push(i, 0, 3, 0, 4, 2, [i, 0, 0], 1, SHOT_SHAPES.flak);
      }
      shots.end();
    };
    const total = 1500;
    pack(total);

    const { mesh } = shots;
    const tint = mesh.geometry.attributes.aTint;
    expect(mesh.count).toBe(total);
    expect(tint).toBe(shots.tint);
    expect(tint.count).toBe(shots.capacity);
    expect(mesh.instanceMatrix.count).toBe(shots.capacity);
    const matrix = new THREE.Matrix4();
    [0, 239, 240, total - 1].forEach((i) => {
      mesh.getMatrixAt(i, matrix);
      expect(fieldX(matrix.elements[12])).toBeCloseTo(i);
      expect(tint.getX(i)).toBe(i);
      expect(tint.getW(i)).toBe(SHOT_SHAPES.flak);
    });

    const { instanceMatrix } = mesh;
    pack(5);
    expect(mesh.instanceMatrix).toBe(instanceMatrix);
    expect(mesh.geometry.attributes.aTint).toBe(tint);
    expect(mesh.count).toBe(5);
  });

  it('gives every shot kind its own shape of tens of triangles', () => {
    const shots = new CapsuleBatch(THREE, 4);
    const parts = shots.mesh.geometry.attributes.aPart.array;
    Object.values(SHOT_SHAPES).forEach((kind) => {
      const triangles = parts.filter((part) => part === kind).length / 3;
      expect(triangles, String(kind)).toBeGreaterThanOrEqual(8);
      expect(triangles, String(kind)).toBeLessThanOrEqual(40);
    });

    shots.begin();
    shots.push(400, 300, 3, 0, 4, 2, [1, 0.5, 0], 2, SHOT_SHAPES.dart);
    shots.end();
    expect([...shots.tints.slice(0, 4)]).toEqual([2, 1, 0, SHOT_SHAPES.dart]);
    expect(shots.mesh.count).toBe(1);
  });
});
