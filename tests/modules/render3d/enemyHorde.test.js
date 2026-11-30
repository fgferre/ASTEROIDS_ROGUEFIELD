import { afterEach, describe, expect, it, vi } from 'vitest';
import { drawPoses, poseOf } from '../../../src/core/interpolation.js';
import { PALETTE } from '../../../src/data/constants/palette.js';
import {
  HALF_H,
  HALF_W,
  colorOf,
} from '../../../src/modules/render3d/batches.js';
import {
  EnemyMirror,
  SHADOW_CASTERS,
  SHADOW_RADIUS,
} from '../../../src/modules/render3d/enemyMirror.js';
import { shown } from '../../../src/modules/render3d/fracture.js';
import { GLOW_CAP } from '../../../src/modules/render3d/glowBatch.js';
import {
  SHADOW_ONLY_LAYER,
  buildSceneLights,
} from '../../../src/modules/render3d/renderSetup.js';
import { RIM_SEGMENT_CAP } from '../../../src/modules/render3d/rimBatch.js';
import THREE from '../../../src/modules/render3d/three.js';
import { createCanvasDocumentStub } from '../../__helpers__/stubs.js';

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

// The mites drawn instanced (instancedMachines.js): a mite's view is an
// undrawn proxy, its body one instance of a mesh per kind.
describe('EnemyMirror draws the mites instanced', () => {
  afterEach(() => {
    drawPoses(null);
    vi.unstubAllGlobals();
  });

  const mirrorOf = () => {
    const scene = new THREE.Scene();
    const mirror = new EnemyMirror(THREE, scene, (fn) => fn(), {
      spawn: () => {},
    });
    return { scene, mirror };
  };
  const mite = (i, extra = {}) => ({
    id: `m${i}`,
    type: 'mite',
    x: (i * 7) % 800,
    y: (i * 13) % 600,
    vx: 10,
    vy: 0,
    rotation: 0,
    radius: 9,
    getHitFlash: () => 0,
    ...extra,
  });
  const swarm = (n) => Array.from({ length: n }, (_, i) => mite(i));
  // the body mesh a mite's view draws, and the instanced meshes drawing it
  const bodyOf = (view) => view.instanceMeshes[0];
  const instancedOf = (scene, geometry) => {
    const meshes = [];
    scene.traverse((o) => {
      if (o.isInstancedMesh && o.geometry === geometry) meshes.push(o);
    });
    return {
      body: meshes.find((o) => !o.castShadow),
      caster: meshes.find((o) => o.castShadow),
    };
  };
  const at = (mesh, i) =>
    new THREE.Vector3().setFromMatrixPosition(
      new THREE.Matrix4().fromArray(mesh.instanceMatrix.array, i * 16)
    );

  it('300 mites are one visible body mesh of 300 instances, no mesh each', () => {
    const { scene, mirror } = mirrorOf();
    mirror.update(swarm(300), 0);
    const geometry = bodyOf(mirror.views.get('m0')).geometry;
    const { body, caster } = instancedOf(scene, geometry);
    expect(body.visible).toBe(true);
    expect(body.count).toBe(300);
    expect(body.frustumCulled).toBe(false);
    let each = 0;
    scene.traverse((o) => {
      if (o.isMesh && !o.isInstancedMesh && o.geometry === geometry) each += 1;
    });
    expect(each).toBe(0);
    mirror.views.forEach((view) => expect(view.object.parent).toBe(null));
    // the shadow twin is out of the game camera's sight, in the key's
    expect(caster.layers.test(new THREE.PerspectiveCamera().layers)).toBe(
      false
    );
    const { key } = buildSceneLights(THREE, new THREE.Scene());
    expect(key.shadow.camera.layers.isEnabled(SHADOW_ONLY_LAYER)).toBe(true);
    expect(key.shadow.camera.layers.isEnabled(0)).toBe(true);
  });

  it("places a mite's instance at its drawn pose, jolt and bob included", () => {
    const { scene, mirror } = mirrorOf();
    const mites = swarm(3);
    // drawn 12 px left and 5 down of where the simulation has them
    drawPoses(
      {
        sample: (body, x, y, angle, alpha, out) =>
          Object.assign(out, { x: x - 12, y: y + 5, angle }),
      },
      0.5
    );
    mirror.update(mites, 1);
    const hit = mirror.views.get('m1');
    mirror.jolt(hit, 1, 0, 20);
    mirror.update(mites, hit.joltAt + 0.01);
    const { body } = instancedOf(scene, bodyOf(hit).geometry);
    const pose = poseOf(mites[1]);
    const drawn = at(body, 1);
    expect(drawn.x).toBeGreaterThan(pose.x - HALF_W);
    expect(drawn.x).toBeLessThan(pose.x - HALF_W + 2.2);
    expect(drawn.z).toBeCloseTo(pose.y - HALF_H, 6);
    expect(pose.x).toBe(mites[1].x - 12);
    const instance = body.instanceMatrix.array.slice(16, 32);
    bodyOf(hit).matrixWorld.elements.forEach((e, i) =>
      expect(instance[i]).toBeCloseTo(e, 4)
    );
    // the bob lifts the body off the field plane
    expect(drawn.y).not.toBe(0);
  });

  it('casts through the shadow mesh only the mites the old budget picked', () => {
    const { scene, mirror } = mirrorOf();
    const enemies = [];
    for (let i = 0; i < 90; i += 1) {
      const type = i % 3 ? 'mite' : 'drone';
      enemies.push({
        ...mite(i),
        type,
        x: 400 + ((i * 37) % 700) - 350,
        y: 300 + ((i * 53) % 500) - 250,
        radius: type === 'mite' ? 9 : 12,
      });
    }
    mirror.update(enemies, 0);
    mirror.budgetShadows(0, 0);
    // the budget as written before instancing: nearest first, all of a
    // view's casters or none
    const near = [...mirror.views.values()]
      .filter((view) => view.casters?.length)
      .map((view) => [
        view,
        Math.hypot(view.object.position.x, view.object.position.z),
      ])
      .filter(([, d]) => d <= SHADOW_RADIUS)
      .sort((a, b) => a[1] - b[1]);
    let left = SHADOW_CASTERS;
    const chosen = [];
    near.forEach(([view]) => {
      if (left <= 0 || view.casters.length > left) return;
      chosen.push(view);
      left -= view.casters.length;
    });
    const mites = chosen.filter((view) => view.kind === 'mite');
    const { body, caster } = instancedOf(
      scene,
      bodyOf(mirror.views.get('m1')).geometry
    );
    expect(mites.length).toBeGreaterThan(0);
    expect(chosen.length).toBeLessThan(mirror.views.size);
    expect(caster.count).toBe(mites.length);
    expect(caster.visible).toBe(true);
    expect(body.castShadow).toBe(false);
    const cast = Array.from({ length: caster.count }, (_, i) => at(caster, i));
    mites.forEach((view) => {
      const p = new THREE.Vector3().setFromMatrixPosition(
        bodyOf(view).matrixWorld
      );
      expect(cast.some((q) => q.distanceTo(p) < 1e-4)).toBe(true);
    });
    // the classic drones cast by the same choice
    mirror.views.forEach((view) => {
      if (view.kind === 'drone') {
        view.casters.forEach((mesh) =>
          expect(mesh.castShadow).toBe(chosen.includes(view))
        );
      }
    });
  });

  it('a dying mite leaves the instances and burns as a classic view in place', () => {
    const { scene, mirror } = mirrorOf();
    const mites = swarm(3);
    mirror.update(mites, 0);
    const view = mirror.views.get('m1');
    const place = view.object.position.clone();
    const { body } = instancedOf(scene, bodyOf(view).geometry);
    mirror.markDead(mites[1]);
    mirror.update([mites[0], mites[2]], 0.05, 0.016);
    expect(body.count).toBe(2);
    expect(view.object.parent).toBe(scene);
    expect(view.object.visible).toBe(true);
    expect(view.object.position.equals(place)).toBe(true);
    expect(mirror.dissolve.slots.some((slot) => slot.view === view)).toBe(true);
    expect(view.dissolve.twins.has(bodyOf(view).material)).toBe(false);
    expect([...view.dissolve.twins.values()]).toContain(bodyOf(view).material);
  });

  it('a plain Elite mite is instanced, one with affixes stays classic', () => {
    vi.stubGlobal('document', createCanvasDocumentStub());
    const { scene, mirror } = mirrorOf();
    const mites = [
      mite(0),
      mite(1, { elite: true, affixes: [] }),
      mite(2, {
        elite: true,
        affixes: ['swift'],
        hasAffix: (id) => id === 'swift',
        age: 0,
        wardedUntil: 0,
        volatileFuse: null,
      }),
    ];
    mirror.update(mites, 0);
    const { body } = instancedOf(
      scene,
      bodyOf(mirror.views.get('m0')).geometry
    );
    expect(body.count).toBe(2);
    expect(mirror.views.get('m0').object.parent).toBe(null);
    expect(mirror.views.get('m1').object.parent).toBe(null);
    expect(mirror.views.get('m2').object.parent).toBe(scene);
  });

  it('still batches the outlines and eyes of instanced mites', () => {
    const { mirror } = mirrorOf();
    mirror.update(swarm(300), 0);
    let segments = 0;
    mirror.views.forEach((view) =>
      view.rims.forEach((rim) => (segments += rim.points.length / 3))
    );
    expect(segments).toBeGreaterThan(0);
    expect(mirror.rimBatch.count).toBe(segments);
    expect(mirror.glows.mesh.count).toBe(300);
  });
});

// Every rigid machine drawn instanced (instancedMachines.js INSTANCED_KINDS):
// glows through instance colours, a plain Elite's gold and ring too.
describe('EnemyMirror draws the rigid machines instanced', () => {
  afterEach(() => vi.unstubAllGlobals());

  const mirrorOf = () => {
    const scene = new THREE.Scene();
    const mirror = new EnemyMirror(THREE, scene, (fn) => fn(), {
      spawn: () => {},
      flash: () => {},
    });
    return { scene, mirror };
  };
  const machine = (type, i, extra = {}) => ({
    id: `${type}${i}`,
    type,
    x: (i * 7) % 800,
    y: (i * 13) % 600,
    vx: 10,
    vy: 0,
    rotation: 0,
    radius: 14,
    armed: i % 2 === 0,
    telegraphRatio: 0,
    damageRatio: 0.5,
    layGlow: 0,
    getHitFlash: () => 0,
    ...extra,
  });
  const many = (type, n) =>
    Array.from({ length: n }, (_, i) => machine(type, i));
  // the instanced meshes drawing `mesh` (its geometry, as the instances draw
  // it), and the plain meshes in the scene with its geometry
  const instancedOf = (scene, mirror, mesh) => {
    const material = mirror.instances.drawnOf(mesh);
    let body = null;
    let each = 0;
    scene.traverse((o) => {
      if (o.geometry !== mesh.geometry) return;
      if (!o.isInstancedMesh) each += o.isMesh ? 1 : 0;
      else if (!o.castShadow && o.material === material) body = o;
    });
    return { body, each };
  };
  // instance `i`'s colour is `color` (stored in 32 bits)
  const coloured = (mesh, i, color) =>
    [color.r, color.g, color.b].every(
      (c, k) => Math.abs(mesh.instanceColor.array[i * 3 + k] - c) < 1e-5
    );
  const glowOf = (view) =>
    view.instanceMeshes.find((mesh) => mesh.material.userData.glow);

  it.each(['drone', 'mine', 'twain'])(
    'N %s views are one body mesh per shared part with N instances, no mesh each',
    (type) => {
      const { scene, mirror } = mirrorOf();
      mirror.update(many(type, 40), 0.3);
      mirror.views.forEach((view) => expect(view.object.parent).toBe(null));
      const meshes = mirror.views.get(`${type}0`).instanceMeshes;
      expect(meshes.length).toBeGreaterThan(0);
      meshes.filter(shown).forEach((mesh) => {
        const { body, each } = instancedOf(scene, mirror, mesh);
        expect(body.visible).toBe(true);
        expect(body.count).toBe(40);
        expect(each).toBe(0);
      });
    }
  );

  it("carries each view's glow gain as its instance colour", () => {
    const { scene, mirror } = mirrorOf();
    mirror.update(
      [
        machine('weaver', 0, { layGlow: 0 }),
        machine('weaver', 1, { layGlow: 1 }),
      ],
      0
    );
    const [a, b] = [...mirror.views.values()].map(glowOf);
    const { body } = instancedOf(scene, mirror, a);
    expect(body.material).toBe(mirror.instances.glowMaterial);
    expect(a.material).not.toBe(b.material);
    expect(coloured(body, 0, a.material.color)).toBe(true);
    expect(coloured(body, 1, b.material.color)).toBe(true);
    expect(a.material.color.equals(b.material.color)).toBe(false);
  });

  it('a plain Elite is instanced with gold glows and one ring instance', () => {
    const { scene, mirror } = mirrorOf();
    mirror.update(
      [
        machine('twain', 0, { elite: true, affixes: [] }),
        machine('drone', 1, { elite: true, affixes: [] }),
        machine('twain', 2),
      ],
      0
    );
    const elite = mirror.views.get('twain0');
    expect(elite.object.parent).toBe(null);
    const glow = glowOf(elite);
    expect(glow.material.userData.base.equals(colorOf(THREE, PALETTE.xp))).toBe(
      true
    );
    const { body } = instancedOf(scene, mirror, glow);
    expect(coloured(body, 0, glow.material.color)).toBe(true);
    // the plain Twain's glow, red
    expect(coloured(body, 1, glow.material.color)).toBe(false);
    // one ring mesh for both kinds' Elites
    const ring = instancedOf(scene, mirror, elite.eliteRing);
    expect(ring.body.count).toBe(2);
    expect(ring.each).toBe(0);
  });

  it('an Elite with affixes, a Leech, a Shade and a Warden stay classic', () => {
    vi.stubGlobal('document', createCanvasDocumentStub());
    const { scene, mirror } = mirrorOf();
    mirror.update(
      [
        machine('twain', 0, {
          elite: true,
          affixes: ['swift'],
          hasAffix: (id) => id === 'swift',
          age: 0,
          wardedUntil: 0,
          volatileFuse: null,
        }),
        machine('leech', 1, { fullness: 0.5, full: false }),
        machine('shade', 2, { visibility: 1 }),
        {
          id: 'choir',
          type: 'boss',
          bossKind: 'choir',
          x: 400,
          y: 300,
          radius: 118,
          singingIndex: 0,
          cores: [{ alive: true, x: 400, y: 300 }],
          getHitFlash: () => 0,
        },
      ],
      0
    );
    mirror.views.forEach((view) => {
      expect(view.instance).toBeFalsy();
      expect(view.object.parent).toBe(scene);
    });
    expect(mirror.views.size).toBe(4);
  });

  it('a dying glow machine leaves the instances and burns classic, its own glow twinned', () => {
    const { scene, mirror } = mirrorOf();
    const twains = many('twain', 3);
    mirror.update(twains, 0);
    const view = mirror.views.get('twain1');
    const glow = glowOf(view);
    const own = glow.material;
    const { body } = instancedOf(scene, mirror, glow);
    mirror.markDead(twains[1]);
    mirror.update([twains[0], twains[2]], 0.05, 0.016);
    expect(body.count).toBe(2);
    expect(view.object.parent).toBe(scene);
    expect(mirror.dissolve.slots.some((slot) => slot.view === view)).toBe(true);
    expect(view.dissolve.twins.get(own)).toBe(glow.material);
  });

  it('the sharing check fails on a view that draws with a material of its own', () => {
    const { mirror } = mirrorOf();
    const views = [mirror.acquire('drone'), mirror.acquire('drone')];
    expect(() => mirror.instances.assertShared(views)).not.toThrow();
    const hull = views[1].object.getObjectByProperty('isMesh', true);
    hull.material = hull.material.clone();
    expect(() => mirror.instances.assertShared(views)).toThrow(/do not share/);
  });
});
