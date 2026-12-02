import { describe, expect, it } from 'vitest';
import {
  FIELD_ROCKS,
  buildFieldRocks,
} from '../../../src/modules/render3d/story/storyRocks.js';
import { createRockViews } from '../../../src/modules/render3d/enemies/rocks.js';
import THREE from '../../../src/modules/render3d/three.js';

const rockViews = () =>
  createRockViews({
    THREE,
    scene: new THREE.Scene(),
    seeded: (work) => work(),
    mapSeed: 1,
  });

describe('the story rocks', () => {
  it("lays the game's own rocks, on its stone shader, in every plane", () => {
    const views = rockViews();
    const { group } = buildFieldRocks(THREE, views);
    const meshes = group.children.filter((o) => o.isInstancedMesh);
    const { stone } = views.rockFamilies;
    expect(new Set(meshes.map((m) => m.material)).size).toBe(1);
    const own = meshes[0].material;
    expect(own.onBeforeCompile).toBe(stone.onBeforeCompile);
    expect(own.userData).toBe(stone.userData);
    expect(own.defines).toEqual(stone.defines);
    const laid = meshes.reduce((sum, m) => sum + m.count, 0);
    const far = FIELD_ROCKS.far.groups.reduce((sum, g) => sum + g.count, 0);
    expect(laid).toBe(FIELD_ROCKS.near.length + far);
    expect(views.rocks.meshes.stone.every((m) => m.count === 0)).toBe(true);
  });

  it('keeps their surface maps when the preset turns them off', () => {
    const views = rockViews();
    views.setSurfaceMaps(false);
    const { group } = buildFieldRocks(THREE, views);
    const { defines } = group.children[0].material;
    expect('ROCK_NORMAL' in defines && 'ROCK_SURFACE' in defines).toBe(true);
    expect('ROCK_NORMAL' in views.rockFamilies.stone.defines).toBe(false);
  });

  it('leaves out of the ending the rocks it names, tumbles the rest, and lays them all again', () => {
    const { group, turn } = buildFieldRocks(THREE, rockViews());
    const meshes = group.children.filter((o) => o.isInstancedMesh);
    const laid = () => meshes.reduce((sum, m) => sum + m.count, 0);
    const all = laid();
    turn(0, true);
    expect(laid()).toBe(all - FIELD_ROCKS.notInEnding.length);
    const mesh = meshes.find((m) => m.count > 0);
    const before = new THREE.Matrix4();
    const after = new THREE.Matrix4();
    mesh.getMatrixAt(0, before);
    turn(10, true);
    mesh.getMatrixAt(0, after);
    expect(after.equals(before)).toBe(false);
    turn(0);
    expect(laid()).toBe(all);
  });

  it('tumbles slowly with the story clock', () => {
    const { group, turn } = buildFieldRocks(THREE, rockViews());
    const mesh = group.children.find((m) => m.count > 0);
    const before = new THREE.Matrix4();
    const after = new THREE.Matrix4();
    mesh.getMatrixAt(0, before);
    turn(10);
    mesh.getMatrixAt(0, after);
    expect(after.equals(before)).toBe(false);
    const p = new THREE.Vector3().setFromMatrixPosition(before);
    expect(
      new THREE.Vector3().setFromMatrixPosition(after).distanceTo(p)
    ).toBeLessThan(1e-6);
  });
});
