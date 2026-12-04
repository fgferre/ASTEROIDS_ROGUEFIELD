import { afterEach, describe, expect, it } from 'vitest';
import { createCamera } from '../../../src/core/camera.js';
import { setField } from '../../../src/core/field.js';
import { applyCanvasResolution } from '../../../src/core/viewport.js';
import { CameraRig } from '../../../src/modules/render3d/cameraRig.js';
import {
  onScreen,
  setDrawnView,
  shadowReach,
} from '../../../src/modules/render3d/drawnView.js';
import { Blasts } from '../../../src/modules/render3d/blasts.js';
import { EnemyMirror } from '../../../src/modules/render3d/enemyMirror.js';
import { PickupMirror } from '../../../src/modules/render3d/pickupMirror.js';
import { keyDirection } from '../../../src/modules/render3d/renderSetup.js';
import { FOV } from '../../../src/modules/render3d/sceneSetup.js';
import THREE from '../../../src/modules/render3d/three.js';

const KEY = keyDirection(THREE);

// The game's shot with the ship at (x, y): the camera rig poses a real
// perspective camera (the director's, or the classic follow), and the frame's
// view is taken from it as Renderer3D does.
function shoot(x, y, { aspect = 16 / 9, mode = 'dynamic', width = 1600 } = {}) {
  applyCanvasResolution({}, width, width / aspect, 1);
  const logical = createCamera();
  logical.setMode(mode);
  const rig = new CameraRig(logical);
  const camera = new THREE.PerspectiveCamera(FOV, aspect, 10, 6000);
  const t = { camera, backdrop: { setWake() {} }, key: { castShadow: false } };
  const player = { position: { x, y }, velocity: { vx: 0, vy: 0 }, angle: 0 };
  // a second of frames: the director's springs settle on the shot
  for (let i = 0; i < 120; i += 1) {
    rig.updateCamera(t, player, [], null, null, null, 1 / 60, i === 0, false);
  }
  setDrawnView(camera, KEY);
  return logical.getView();
}

// The share of the field's area the frame skips, on a 10-unit grid.
function skipped(width, height) {
  let out = 0;
  let all = 0;
  for (let x = 5; x < width; x += 10) {
    for (let y = 5; y < height; y += 10) {
      all += 1;
      if (!onScreen(x, y)) out += 1;
    }
  }
  return out / all;
}

afterEach(() => {
  setDrawnView(null);
  setField();
  applyCanvasResolution({}, 800, 600, 1);
});

describe('drawnView', () => {
  it('draws everything until a frame sets its view', () => {
    setDrawnView(null);
    expect(onScreen(-1e6, 1e6)).toBe(true);
  });

  it('keeps all the camera sees of the default field, the ship anywhere', () => {
    for (const mode of ['dynamic', 'classic']) {
      for (const [x, y] of [
        [400, 300],
        [20, 20],
        [780, 580],
      ]) {
        const view = shoot(x, y, { mode });
        const at = `${mode} at ${x},${y}`;
        expect(onScreen(view.x + 1, view.y + 1), at).toBe(true);
        expect(onScreen(view.x + view.width - 1, view.y + 1), at).toBe(true);
        expect(onScreen(view.x + 1, view.y + view.height - 1), at).toBe(true);
        expect(onScreen(x, y), at).toBe(true);
      }
    }
  });

  it('skips nothing of the default field with the ship in the middle', () => {
    shoot(400, 300);
    expect(skipped(800, 600)).toBe(0);
  });

  it('on a 1600×1200 field keeps the ship’s corner and skips the far one', () => {
    setField({ width: 1600, height: 1200, edges: 'walls' });
    shoot(60, 60);
    expect(onScreen(60, 60)).toBe(true);
    expect(onScreen(0, 0)).toBe(true);
    expect(onScreen(1540, 1140)).toBe(false);
    expect(onScreen(800, 600)).toBe(false);
    expect(skipped(1600, 1200)).toBeGreaterThan(0.6);
  });

  it('on a 1600×1200 field with the ship in the middle skips every edge', () => {
    setField({ width: 1600, height: 1200, edges: 'walls' });
    const view = shoot(800, 600);
    expect(onScreen(800, 600)).toBe(true);
    expect(onScreen(view.x, view.y)).toBe(true);
    for (const [x, y] of [
      [40, 600],
      [1560, 600],
      [800, 40],
      [800, 1160],
    ]) {
      expect(onScreen(x, y), `${x},${y}`).toBe(false);
    }
  });

  it('keeps what is off screen by its size, height or shadow', () => {
    setField({ width: 1600, height: 1200, edges: 'walls' });
    const view = shoot(800, 600);
    // a point a little past the bloom margin, left of the view
    let x = view.x;
    while (onScreen(x, 600)) x -= 1;
    x -= 5;
    expect(onScreen(x, 600)).toBe(false);
    expect(onScreen(x, 600, 10)).toBe(true);
    expect(onScreen(x, 600, 0, 40)).toBe(true);
    expect(onScreen(x, 600, shadowReach(30))).toBe(true);
  });
});

describe('mirrors skip what is off screen', () => {
  // The ship in the middle of a 1600×1200 field; `near` is just past the
  // view's left edge, inside the margin; `far` the field's far corner.
  function bigField() {
    setField({ width: 1600, height: 1200, edges: 'walls' });
    const view = shoot(800, 600);
    return { near: view.x - 10, far: 1580 };
  }

  it('draws the blasts in view and in the margin, not one far off', () => {
    const { near, far } = bigField();
    const blasts = new Blasts(THREE, new THREE.Scene());
    blasts.emit(far, 1180, 20);
    blasts.emit(800, 600, 20);
    blasts.emit(near, 600, 20);
    expect(blasts.update(0.01, new THREE.PerspectiveCamera())).toBe(2);
    // the one off screen still ages: back in view, it is drawn
    setDrawnView(null);
    expect(blasts.update(0.01, new THREE.PerspectiveCamera())).toBe(3);
  });

  it('gives the pickup pool to tokens in view, not to one far off', () => {
    const { near, far } = bigField();
    const mirror = new PickupMirror(THREE, new THREE.Scene());
    const token = (x, y) => ({
      kind: 'pulse',
      x,
      y,
      radius: 12,
      age: 1,
      lifetime: 18,
      color: '#44ccff',
    });
    mirror.update([token(far, 40), token(800, 600), token(near, 600)]);
    expect(mirror.kinds.pulse.body.mesh.count).toBe(2);
  });

  // The enemy mirror and the instanced mesh drawing a mite's body.
  function enemies() {
    const scene = new THREE.Scene();
    const mirror = new EnemyMirror(THREE, scene, (fn) => fn(), {
      spawn: () => {},
    });
    const bodyOf = (view) => {
      let out = null;
      scene.traverse((o) => {
        if (o.isInstancedMesh && !o.castShadow) {
          if (o.geometry === view.instanceMeshes[0].geometry) out = o;
        }
      });
      return out;
    };
    return { scene, mirror, bodyOf };
  }
  const enemy = (id, type, x, y, extra = {}) => ({
    id,
    type,
    x,
    y,
    vx: 10,
    vy: 0,
    rotation: 0,
    radius: 9,
    getHitFlash: () => 0,
    ...extra,
  });

  it('packs the machines in view and in the margin, not one far off', () => {
    const { near, far } = bigField();
    const { mirror, bodyOf } = enemies();
    const mites = [
      enemy('in', 'mite', 800, 600),
      enemy('near', 'mite', near, 600),
      enemy('far', 'mite', far, 1180),
    ];
    mirror.update(mites, 0);
    const body = bodyOf(mirror.views.get('in'));
    expect(body.count).toBe(2);
    expect(mirror.views.get('far').culled).toBe(true);
    expect(mirror.views.get('near').culled).toBe(false);
    // its outlines and eyes are not batched either
    const rims = mirror.rimBatch.count;
    const glows = mirror.glows.count;
    expect(glows).toBeGreaterThan(0);
    mirror.update(mites.slice(0, 2), 0);
    expect(mirror.rimBatch.count).toBe(rims);
    expect(mirror.glows.count).toBe(glows);
    // flown into view it is drawn that frame, where it is
    mites[2].x = 820;
    mites[2].y = 610;
    mirror.update(mites, 0);
    expect(body.count).toBe(3);
    const drawn = new THREE.Vector3().setFromMatrixPosition(
      new THREE.Matrix4().fromArray(body.instanceMatrix.array, 2 * 16)
    );
    const view = mirror.views.get('far').object.position;
    expect(drawn.x).toBeCloseTo(view.x, 4);
    expect(drawn.z).toBeCloseTo(view.z, 4);
  });

  it('hides a classic machine far off, never a boss', () => {
    const { far } = bigField();
    const { mirror } = enemies();
    mirror.update(
      [
        enemy('leech', 'leech', far, 1180, { fullness: 0.5, full: false }),
        enemy('choir', 'boss', far, 40, {
          bossKind: 'choir',
          radius: 118,
          singingIndex: 0,
          cores: [{ alive: true, x: far, y: 40 }],
        }),
      ],
      0
    );
    expect(mirror.views.get('leech').object.visible).toBe(false);
    expect(mirror.views.get('choir').object.visible).toBe(true);
    expect(mirror.views.get('choir').culled).toBeFalsy();
  });

  it('a machine off screen whose shadow may fall into view can still cast', () => {
    const { far } = bigField();
    // past the view and its bloom margin by its build, inside by its shadow
    const r = 9 * 2;
    let x = 800;
    while (onScreen(x, 600, r, r)) x -= 1;
    expect(onScreen(x, 600, r + shadowReach(r), r)).toBe(true);
    const { mirror, scene } = enemies();
    mirror.update(
      [enemy('edge', 'mite', x, 600), enemy('far', 'mite', far, 600)],
      0
    );
    // the light's target between it and the ship, as near as the view's
    mirror.budgetShadows(-200, 0);
    const casters = [];
    scene.traverse((o) => {
      if (o.isInstancedMesh && o.castShadow) casters.push(o);
    });
    expect(casters.some((o) => o.count === 1)).toBe(true);
    expect(casters.every((o) => o.count <= 1)).toBe(true);
    expect(mirror.shadowNear).toEqual([mirror.views.get('edge')]);
  });
});
