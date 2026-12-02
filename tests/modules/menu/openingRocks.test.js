import { describe, expect, it, vi } from 'vitest';
import {
  createOpeningRocks,
  farRockPlaces,
} from '../../../src/modules/menu/openingRocks.js';
import { createSeededRandom } from '../../../src/modules/render3d/asteroidMesh.js';
import THREE from '../../../src/modules/render3d/three.js';

// The world's rock views, reduced to what the menu's rocks use; `frame`
// holds the views drawn since the last begin(), `bound` the bodies bound.
function rockViews() {
  const frame = [];
  const bound = [];
  const views = {
    frame,
    bound,
    createRock: () => ({
      object: new THREE.Object3D(),
      rock: { vein: new THREE.Color(), glow: [0, 0, 0, 0] },
    }),
    bindRock: (view, body) => {
      view.body = body;
      bound.push(body);
    },
    drawRock: (view) => {
      view.object.updateMatrixWorld();
      frame.push(view);
    },
    struck: vi.fn(),
    split: vi.fn(),
    crumble: vi.fn(),
    updateBreaks: vi.fn(),
    rocks: {
      begin: () => (frame.length = 0),
      push: (view) => frame.push(view),
      end: () => {},
    },
  };
  return views;
}

const opening = (views, field, farShare = 0) =>
  createOpeningRocks({
    THREE,
    scene: new THREE.Scene(),
    frame: new THREE.Matrix4(),
    fov: 40,
    aspect: 16 / 9,
    field,
    rockViews: views,
    flashes: { lightAt: vi.fn(), update: vi.fn() },
    random: createSeededRandom(5),
    seeded: (fn) => fn(),
    farShare,
  });

describe('opening rocks', () => {
  it("draws the game's rocks, small and still, at the look's share of the far places", () => {
    const views = rockViews();
    const rocks = opening(views, { near: 180, far: 700, count: 0 }, 0.35);

    // 0.35 of 48: 16 whole, the 17th at four fifths of its size
    const places = farRockPlaces(THREE);
    const poses = () => views.frame.map((v) => v.object.matrixWorld.clone());
    rocks.update(1 / 60, 0, false, 500);
    const first = poses();
    expect(first).toHaveLength(17);
    first.forEach((pose, k) => {
      const at = new THREE.Vector3().setFromMatrixPosition(pose);
      expect(at).toEqual(places[k].position);
      const size = new THREE.Vector3().setFromMatrixScale(pose);
      const part = k < 16 ? 1 : 0.8;
      expect(size.x).toBeCloseTo(places[k].scale.x * 0.35 * part);
    });

    for (let n = 0; n < 120; n += 1) rocks.update(1 / 60, n / 60, false, 500);
    expect(poses()).toEqual(first);
  });

  it('keeps the far rocks where the owner approved them, whatever the field lays', () => {
    // poses taken from the backdrop's fragments at 91759022 (share 1)
    const pose = ({ position, rotation, scale }) =>
      new THREE.Matrix4().compose(position, rotation, scale).elements;
    const places = farRockPlaces(THREE);
    const was = {
      0: [-3.475333, 2.640017, 5.51338, -954.365784, -625.753235, 135.001129],
      47: [
        12.186944, 16.439011, -0.443624, -1038.127075, -599.670044, 306.992554,
      ],
    };
    Object.entries(was).forEach(([i, [a, b, c, x, y, z]]) => {
      const e = pose(places[i]);
      [e[0], e[1], e[2], e[12], e[13], e[14]].forEach((got, k) =>
        expect(got).toBeCloseTo([a, b, c, x, y, z][k], 3)
      );
    });
  });

  it("breaks a rock hit hard by the game's break: its pieces are the cut's", () => {
    const views = rockViews();
    const rocks = opening(views, { near: 180, far: 700, count: 8 });
    rocks.update(1 / 60, 0, false, 500);
    // each rock a body of its own
    const ids = views.bound.map((body) => body.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (let n = 0; n < 600; n += 1) {
      if (views.split.mock.calls.length) break;
      if (n % 60 === 0) rocks.hurl(5, 26, [0.8, 0]);
      rocks.update(1 / 60, n / 60, false, 500);
    }
    expect(views.split).toHaveBeenCalled();
    const [, whole, pieces] = views.split.mock.calls[0];
    expect(whole.variant).toBe('common');
    expect(pieces.length).toBeGreaterThan(0);
    // the pieces bind under the ids their cut was made for, then are drawn
    rocks.update(1 / 60, 10, false, 500);
    const later = views.bound.map((body) => body.id);
    pieces.forEach(({ id }) => expect(later).toContain(id));
  });
});
