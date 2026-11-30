import { describe, expect, it, vi } from 'vitest';
import {
  GLOW_CAP,
  GlowBatch,
} from '../../../src/modules/render3d/glowBatch.js';
import THREE from '../../../src/modules/render3d/three.js';

describe('GlowBatch', () => {
  it('instances each glow with its colour and scale, hidden when empty', () => {
    const batch = new GlowBatch(THREE, new THREE.Scene(), 2);
    const pose = new THREE.Matrix4().compose(
      new THREE.Vector3(5, 0, 0),
      new THREE.Quaternion(),
      new THREE.Vector3(2, 2, 2)
    );
    batch.begin();
    batch.push(pose, new THREE.Color(2, 0.5, 0));
    batch.push(pose, new THREE.Color(0, 0, 1), 0.5);
    batch.end();

    const { mesh } = batch;
    expect(mesh.count).toBe(2);
    expect(mesh.visible).toBe(true);
    expect(Array.from(mesh.instanceColor.array.slice(0, 3))).toEqual([
      2, 0.5, 0,
    ]);
    const matrix = new THREE.Matrix4();
    mesh.getMatrixAt(1, matrix);
    const position = new THREE.Vector3();
    const scale = new THREE.Vector3();
    matrix.decompose(position, new THREE.Quaternion(), scale);
    expect(position.x).toBe(5);
    expect(scale.x).toBeCloseTo(1);

    batch.clear();
    expect(mesh.count).toBe(0);
    expect(mesh.visible).toBe(false);
  });

  // 1,000 machines × 3 glows: far past the starting size
  it('grows past its starting size and keeps every glow', () => {
    const scene = new THREE.Scene();
    const batch = new GlowBatch(THREE, scene);
    const { mesh } = batch;
    const disposed = [];
    mesh.addEventListener('dispose', () => disposed.push('mesh'));
    const pose = new THREE.Matrix4();
    const color = new THREE.Color();
    const pack = (glows) => {
      batch.begin();
      for (let i = 0; i < glows; i += 1) {
        pose.makeTranslation(i, 0, 0);
        batch.push(pose, color.setRGB(i, 0, 0));
      }
      batch.end();
    };
    const total = 3000;
    pack(total);

    expect(total).toBeGreaterThan(GLOW_CAP);
    expect(batch.mesh).toBe(mesh);
    expect(scene.children).toEqual([mesh]);
    expect(disposed.length).toBeGreaterThan(0);
    expect(mesh.count).toBe(total);
    expect(mesh.instanceMatrix.count).toBe(batch.capacity);
    expect(mesh.instanceColor.count).toBe(batch.capacity);
    const matrix = new THREE.Matrix4();
    [0, GLOW_CAP - 1, GLOW_CAP, total - 1].forEach((i) => {
      mesh.getMatrixAt(i, matrix);
      expect(matrix.elements[12]).toBe(i);
      expect(mesh.instanceColor.getX(i)).toBe(i);
    });
    expect(mesh.instanceMatrix.updateRanges).toEqual([
      { start: 0, count: total * 16 },
    ]);

    // a frame with fewer: no shrink, no new buffers
    const { instanceMatrix, instanceColor } = mesh;
    const { capacity } = batch;
    disposed.length = 0;
    pack(5);
    expect(mesh.instanceMatrix).toBe(instanceMatrix);
    expect(mesh.instanceColor).toBe(instanceColor);
    expect(batch.capacity).toBe(capacity);
    expect(disposed).toEqual([]);
    expect(mesh.count).toBe(5);
  });

  // a developer sees a starting size that was too small, once per batch
  it('says so once, in dev, the first time it grows', () => {
    const log = vi.spyOn(console, 'log').mockImplementation(() => {});
    const batch = new GlowBatch(THREE, new THREE.Scene(), 2);
    const pose = new THREE.Matrix4();
    const color = new THREE.Color();
    batch.begin();
    for (let i = 0; i < 9; i += 1) batch.push(pose, color);
    batch.end();
    const lines = log.mock.calls.filter(([line]) =>
      String(line).includes('GlowBatch grew')
    );
    log.mockRestore();
    expect(batch.capacity).toBe(16);
    expect(lines).toEqual([
      ['[render3d] GlowBatch grew past its starting size: 4'],
    ]);
  });
});
