import { describe, expect, it } from 'vitest';
import {
  FIELD_ROCKS,
  buildFieldRocks,
} from '../../../src/modules/render3d/story/storyRocks.js';
import THREE from '../../../src/modules/render3d/three.js';

describe('the story rocks', () => {
  it('lays the field and the near ones over its stones on one material', () => {
    const rocks = buildFieldRocks(THREE);
    const meshes = [];
    rocks.traverse((o) => o.isInstancedMesh && meshes.push(o));
    expect(meshes).toHaveLength(FIELD_ROCKS.stones.length);
    expect(new Set(meshes.map((m) => m.material)).size).toBe(1);
    const laid = meshes.reduce((sum, m) => sum + m.count, 0);
    expect(laid).toBe(FIELD_ROCKS.count + FIELD_ROCKS.near.length);
  });
});
