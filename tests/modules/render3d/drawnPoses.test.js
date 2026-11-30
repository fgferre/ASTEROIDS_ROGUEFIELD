import { describe, expect, it } from 'vitest';
import { HALF_H, HALF_W } from '../../../src/modules/render3d/batches.js';
import { EnemyMirror } from '../../../src/modules/render3d/enemyMirror.js';
import Renderer3D from '../../../src/modules/render3d/Renderer3D.js';
import THREE from '../../../src/modules/render3d/three.js';

// PLAN.md section 2: the renderer reads the simulation and never writes into
// it, not even for the length of a draw.

// Stands in for any part of the scene the test does not look at: every
// property, call and number on it is itself (0 as a number).
function inert() {
  const proxy = new Proxy(function () {}, {
    get: (target, key) => {
      if (key === Symbol.toPrimitive) return () => 0;
      if (key === Symbol.iterator) return [][Symbol.iterator];
      if (key === 'then') return undefined;
      return proxy;
    },
    apply: () => proxy,
    construct: () => proxy,
  });
  return proxy;
}

// A body whose every write throws.
function sealed(body, name) {
  return new Proxy(body, {
    set(target, key) {
      throw new Error(`the draw wrote ${String(key)} into ${name}`);
    },
  });
}

// A renderer whose scene is a real enemy mirror and inert everything else.
function mirrorRenderer(enemies) {
  const renderer = new Renderer3D();
  const scene = new THREE.Scene();
  const parts = {
    THREE,
    scene,
    camera: new THREE.PerspectiveCamera(20, 4 / 3, 10, 5000),
    enemies: new EnemyMirror(THREE, scene, (fn) => fn()),
  };
  const rest = inert();
  renderer.three = new Proxy(parts, {
    get: (target, key) => (key in target ? target[key] : rest),
  });
  renderer.cachedEnemies = { getActiveEnemies: () => enemies };
  return renderer;
}

describe('Renderer3D draws without writing into the simulation', () => {
  it('draws enemies between the last two steps, writing nothing into them', () => {
    const live = [
      { id: 'a', type: 'drone', x: 100, y: 200, rotation: 0, radius: 12 },
      { id: 'b', type: 'hunter', x: 300, y: 300, rotation: 1, radius: 12 },
    ];
    live.forEach((e) => (e.getHitFlash = () => 0));
    // the simulation moves the bodies; the renderer only sees them sealed
    const renderer = mirrorRenderer(live.map((e) => sealed(e, e.id)));
    renderer.snapshot();
    Object.assign(live[0], { x: 140, y: 160, rotation: 0.8 });
    live[1].x = 320;
    renderer.snapshot();

    expect(() => renderer.render(0.5)).not.toThrow();
    // drawn halfway, not at the live place
    const { views } = renderer.three.enemies;
    const a = views.get('a').object;
    expect(a.position.x).toBeCloseTo(120 - HALF_W, 9);
    expect(a.position.z).toBeCloseTo(180 - HALF_H, 9);
    expect(a.rotation.y).toBeCloseTo(-0.4, 9);
    expect(views.get('b').object.position.x).toBeCloseTo(310 - HALF_W, 9);
    expect(live[0]).toMatchObject({ x: 140, y: 160, rotation: 0.8 });
  });

  it.todo('draws player bullets without writing into them');
  it.todo('draws enemy bullets without writing into them');
  it.todo('draws pickups without writing into them');
  it.todo('draws XP orbs without writing into them');
  it.todo('draws hearts without writing into them');
  it.todo('draws the player ship without writing into it');
});
