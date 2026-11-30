import { describe, expect, it } from 'vitest';
import {
  EnemyMirror,
  SHADOW_CASTERS,
  SHADOW_RADIUS,
} from '../../../src/modules/render3d/enemyMirror.js';
import { shown } from '../../../src/modules/render3d/fracture.js';
import { GLOW_CAP } from '../../../src/modules/render3d/glowBatch.js';
import { RIM_SEGMENT_CAP } from '../../../src/modules/render3d/rimBatch.js';
import THREE from '../../../src/modules/render3d/three.js';

// The enemy mirror at horde size (PLAN.md section 3): nothing dropped past
// the batches' starting sizes, and the shadow budget unchanged.
describe('EnemyMirror with a horde', () => {
  it('picks the nearest casters that fit the budget, ties in arrival order', () => {
    const mirror = new EnemyMirror(THREE, new THREE.Scene(), (fn) => fn(), {
      spawn: () => {},
    });
    const kinds = ['drone', 'hunter', 'mine', 'ram'];
    const enemies = [];
    const axis = [
      [100, 0],
      [-100, 0],
      [0, 100],
      [0, -100],
    ];
    for (let i = 0; i < 120; i += 1) {
      // the first 40 all at one distance, more than the budget holds; the
      // rest in pairs mirrored about the target
      const dx = i < 40 ? axis[i % 4][0] : ((i >> 1) * 37) % 600;
      const dy = i < 40 ? axis[i % 4][1] : ((i >> 1) * 53) % 400;
      enemies.push({
        id: `e${i}`,
        type: kinds[i % kinds.length],
        x: 400 + (i % 2 || i < 40 ? dx : -dx),
        y: 300 + (i % 2 || i < 40 ? dy : -dy),
        radius: 12,
        getHitFlash: () => 0,
      });
    }
    mirror.update(enemies, 0);
    // a few burning, so the dissolve slots take part
    enemies.slice(0, 6).forEach((enemy) => mirror.markDead(enemy));
    mirror.update(enemies.slice(6), 0, 0);

    // the budget as it was written before: every view, then a stable sort
    const expected = new Set();
    const near = [];
    const all = [...mirror.views.values()];
    mirror.dissolve.slots.forEach((slot) => all.push(slot.view));
    all.forEach((view) => {
      if (!view?.casters?.length) return;
      const d = Math.hypot(view.object.position.x, view.object.position.z);
      if (d <= SHADOW_RADIUS && !view.phased && !view.dissolve?.broken) {
        near.push([view, d]);
      }
    });
    near.sort((a, b) => a[1] - b[1]);
    let left = SHADOW_CASTERS;
    near.forEach(([view]) => {
      if (left <= 0 || view.casters.length > left) return;
      view.casters.forEach((mesh) => expected.add(mesh));
      left -= view.casters.length;
    });

    for (let frame = 0; frame < 2; frame += 1) {
      mirror.budgetShadows(0, 0);
      all.forEach((view) =>
        view?.casters?.forEach((mesh) =>
          expect(mesh.castShadow).toBe(expected.has(mesh))
        )
      );
    }
    expect(expected.size).toBeGreaterThan(0);
  });

  it('batches the outlines and glows of 1,000 machines, none dropped', () => {
    const mirror = new EnemyMirror(THREE, new THREE.Scene(), (fn) => fn());
    const kinds = ['drone', 'hunter', 'mine', 'ram'];
    const horde = (n) =>
      Array.from({ length: n }, (_, i) => ({
        id: `h${i}`,
        type: kinds[i % kinds.length],
        x: (i * 7) % 800,
        y: (i * 13) % 600,
        radius: 12,
        armed: false,
        telegraphRatio: 0,
        getHitFlash: () => 0,
      }));
    mirror.update(horde(1000), 0);
    // every shown outline and glow of every view, as packBatches takes them
    let segments = 0;
    let glows = 0;
    mirror.views.forEach((view) => {
      view.rims.forEach((rim) => {
        if (shown(rim.anchor)) segments += rim.points.length / 3;
      });
      view.glows?.forEach((glow) => (glows += shown(glow.anchor) ? 1 : 0));
    });
    expect(mirror.rimBatch.count).toBe(segments);
    expect(segments).toBeGreaterThan(RIM_SEGMENT_CAP);
    expect(mirror.glows.mesh.count).toBe(glows);
    expect(glows).toBeGreaterThan(GLOW_CAP);
    expect(mirror.rimBatch.object.geometry.drawRange.count).toBe(segments * 2);

    const { positions } = mirror.rimBatch;
    const { instanceMatrix } = mirror.glows.mesh;
    mirror.update(horde(10), 0);
    expect(mirror.rimBatch.positions).toBe(positions);
    expect(mirror.glows.mesh.instanceMatrix).toBe(instanceMatrix);
  });
});
