import { describe, expect, it } from 'vitest';
import {
  blocked,
  occluderOf,
} from '../../../src/modules/render3d/places/lighting.js';
import { createPlaceKit } from '../../../src/modules/render3d/places/kit.js';
import { keyDirection } from '../../../src/modules/render3d/renderSetup.js';
import THREE from '../../../src/modules/render3d/three.js';

const grey = new THREE.Color(0.5, 0.5, 0.5);

// A deck with a tower on it and a lamp beside the tower, settled as a set's
// layer is: the deck's top corners nearest each spot, as baked.
function deckWithTower() {
  const kit = createPlaceKit(THREE, new THREE.Color(), {});
  kit.defer();
  const hull = kit.parts();
  const lights = kit.parts();
  kit.box(hull, grey, [0, -1, 0], [400, 2, 400]);
  kit.box(hull, grey, [0, 30, 0], [20, 60, 20]);
  kit.light(kit.box(lights, grey, [60, 5, 0], 2), { reach: 150, lift: 5 });
  const layer = new THREE.Group();
  layer.add(kit.mesh(hull), kit.mesh(lights, 'glow', 'lamps'));
  for (const step of kit.settle()) void step;
  const geometry = layer.children[0].geometry;
  const position = geometry.getAttribute('position');
  const normal = geometry.getAttribute('normal');
  const shade = geometry.getAttribute('aShade');
  const light = geometry.getAttribute('aLightIndex');
  return (x, z) => {
    let best = null;
    let distance = Infinity;
    for (let i = 0; i < position.count; i += 1) {
      if (normal.getY(i) < 0.9 || Math.abs(position.getY(i)) > 0.01) continue;
      const d = Math.hypot(position.getX(i) - x, position.getZ(i) - z);
      if (d < distance) {
        distance = d;
        best = i;
      }
    }
    return {
      key: shade.getX(best),
      lamp: light.getX(best) > 0 ? shade.getZ(best) : null,
    };
  };
}

describe('how a place set takes light (places/kit.js recipe)', () => {
  it('blocks a segment that crosses a part, not one leaving from inside it', () => {
    const kit = createPlaceKit(THREE, new THREE.Color(), {});
    const box = occluderOf(
      THREE,
      kit.box([], grey, [0, 0, 0], [10, 10, 10]),
      null
    );
    expect(blocked([box], [-20, 0, 0], [20, 0, 0])).toBe(true);
    expect(blocked([box], [-20, 20, 0], [20, 20, 0])).toBe(false);
    expect(blocked([box], [0, 0, 0], [20, 0, 0])).toBe(false);
  });

  it("lays a lamp's light on the deck around it, shadowed behind the tower, and the star's shadow away from the star", () => {
    const at = deckWithTower();
    expect(at(70, 20).lamp).toBeGreaterThan(0.75);
    expect(at(-40, 0).lamp).toBeLessThan(0.25);
    const key = keyDirection(THREE);
    const away = new THREE.Vector2(-key.x, -key.z).normalize();
    expect(at(away.x * 30, away.y * 30).key).toBeLessThan(0.25);
    expect(at(-away.x * 60, -away.y * 60).key).toBeGreaterThan(0.75);
  });
});
