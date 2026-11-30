import { describe, expect, it } from 'vitest';
import {
  RIM_SEGMENT_CAP,
  RimBatch,
  rimLoop,
} from '../../../src/modules/render3d/rimBatch.js';
import THREE from '../../../src/modules/render3d/three.js';

describe('RimBatch', () => {
  const triangle = rimLoop([
    new THREE.Vector3(1, 0, 0),
    new THREE.Vector3(0, 0, 1),
    new THREE.Vector3(-1, 0, 0),
  ]);

  it('closes each loop into world-space segments', () => {
    const batch = new RimBatch(THREE, new THREE.Scene(), 4);
    const pose = new THREE.Matrix4().makeTranslation(10, 0, 0);
    batch.begin();
    batch.push(triangle, pose, new THREE.Color(1, 0, 0));
    batch.end();

    const p = batch.positions;
    expect(batch.count).toBe(3);
    expect([p.getX(0), p.getZ(1)]).toEqual([11, 1]); // segment 0: 0 → 1
    expect([p.getX(5), p.getZ(5)]).toEqual([11, 0]); // segment 2 ends at 0
    expect(batch.object.geometry.drawRange.count).toBe(6);
    expect(batch.object.visible).toBe(true);

    batch.clear();
    expect(batch.object.visible).toBe(false);
  });

  // 1,000 machines × 8 loops of 8 points: far past the starting size
  it('grows past its starting size and keeps every segment', () => {
    const scene = new THREE.Scene();
    const batch = new RimBatch(THREE, scene);
    const disposed = [];
    batch.object.geometry.addEventListener('dispose', () =>
      disposed.push('geometry')
    );
    const octagon = rimLoop(
      Array.from(
        { length: 8 },
        (_, i) => new THREE.Vector3(Math.cos(i), 0, Math.sin(i))
      )
    );
    const pose = new THREE.Matrix4();
    const pack = (loops) => {
      batch.begin();
      for (let i = 0; i < loops; i += 1) {
        pose.makeTranslation(i, 0, 0);
        batch.push(octagon, pose, new THREE.Color(i / loops, 0, 0));
      }
      batch.end();
    };
    const total = 8000;
    pack(total);

    expect(batch.count).toBe(total * 8);
    expect(batch.count).toBeGreaterThan(RIM_SEGMENT_CAP);
    expect(disposed.length).toBeGreaterThan(0);
    const { geometry } = batch.object;
    expect(geometry.attributes.position).toBe(batch.positions);
    expect(geometry.attributes.color).toBe(batch.colors);
    expect(batch.positions.count).toBe(batch.capacity * 2);
    expect(geometry.drawRange.count).toBe(total * 16);
    // the last loop is where it was put, in its own colour
    const last = (total - 1) * 16;
    expect(batch.positions.getX(last)).toBeCloseTo(total - 1 + Math.cos(0));
    expect(batch.colors.getX(last)).toBeCloseTo((total - 1) / total);
    expect(batch.positions.updateRanges).toEqual([
      { start: 0, count: total * 48 },
    ]);

    // a frame with fewer: no shrink, no new buffers
    const { positions, colors, capacity } = batch;
    disposed.length = 0;
    pack(10);
    expect(batch.positions).toBe(positions);
    expect(batch.colors).toBe(colors);
    expect(batch.capacity).toBe(capacity);
    expect(disposed).toEqual([]);
    expect(geometry.drawRange.count).toBe(160);
    expect(scene.children).toEqual([batch.object]);
  });
});
