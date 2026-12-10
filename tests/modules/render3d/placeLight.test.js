import { ShaderLib } from 'three';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  blocked,
  lightTable,
  occluderOf,
} from '../../../src/modules/render3d/places/lighting.js';
import { createPlaceKit } from '../../../src/modules/render3d/places/kit.js';
import { keyDirection } from '../../../src/modules/render3d/renderSetup.js';
import THREE from '../../../src/modules/render3d/three.js';

const grey = new THREE.Color(0.5, 0.5, 0.5);

// A deck with a tower on it and a lamp beside the tower, settled as a set's
// layer is (its layer turned `turn` radians about y, its parts `pre`
// radians before): the deck's top corner nearest each world spot, as baked.
function deckWithTower({ turn = 0, pre = 0 } = {}) {
  const kit = createPlaceKit(THREE, new THREE.Color(), {});
  kit.defer();
  const hull = kit.parts();
  const lights = kit.parts();
  kit.box(hull, grey, [0, -1, 0], [400, 2, 400]);
  kit.box(hull, grey, [0, 30, 0], [20, 60, 20]);
  kit.light(kit.box(lights, grey, [60, 5, 0], 2), { reach: 150, lift: 5 });
  kit.moved(hull, [0, 0, 0], [0, pre, 0]);
  kit.moved(lights, [0, 0, 0], [0, pre, 0]);
  const layer = new THREE.Group();
  layer.rotation.y = turn;
  layer.add(kit.mesh(hull), kit.mesh(lights, 'glow', 'lamps'));
  for (const step of kit.settle()) void step;
  const geometry = layer.children[0].geometry;
  const position = geometry.getAttribute('position');
  const normal = geometry.getAttribute('normal');
  const shade = geometry.getAttribute('aShade');
  const light = geometry.getAttribute('aLightIndex');
  const spot = new THREE.Vector3();
  return (x, z) => {
    spot.set(x, 0, z).applyAxisAngle(new THREE.Vector3(0, 1, 0), -turn);
    let best = null;
    let distance = Infinity;
    for (let i = 0; i < position.count; i += 1) {
      if (normal.getY(i) < 0.9 || Math.abs(position.getY(i)) > 0.01) continue;
      const d = Math.hypot(
        position.getX(i) - spot.x,
        position.getZ(i) - spot.z
      );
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

// The matte program of a fresh kit's `kind` material, patched from three's
// own chunks (ShaderLib `lib`), and its uniforms.
function patched(kit, kind, lib) {
  const material = kit.mesh([], kind, `${kind}-probe`).material;
  const shader = {
    uniforms: {},
    vertexShader: ShaderLib[lib].vertexShader,
    fragmentShader: ShaderLib[lib].fragmentShader,
  };
  material.onBeforeCompile(shader);
  return shader;
}

describe('how a place set takes light (places/kit.js recipe)', () => {
  it('keeps a far lamp where the bake put it (a float table, not half floats)', () => {
    const lamp = {
      at: [3001.3, -42.7, -2999.9],
      reach: 140,
      aim: [0, -1, 0],
      cone: -0.35,
      half: null,
      tint: [1, 0.5, 0.2],
      channel: 2,
      lift: 35,
      standoff: Infinity,
    };
    const { data } = lightTable(THREE, [lamp]).image;
    lamp.at.forEach((c, k) => expect(data[k]).toBeCloseTo(c, 3));
    expect(Math.floor(data[11])).toBe(2);
  });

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

  it('bakes a layer turned at rest for the star as it stands, as if its parts were turned instead', () => {
    const turned = deckWithTower({ turn: 0.8 });
    const pre = deckWithTower({ pre: 0.8 });
    const key = keyDirection(THREE);
    const away = new THREE.Vector2(-key.x, -key.z).normalize();
    expect(turned(away.x * 30, away.y * 30).key).toBeLessThan(0.25);
    expect(turned(-away.x * 60, -away.y * 60).key).toBeGreaterThan(0.75);
    for (let a = 0; a < Math.PI * 2; a += Math.PI / 8) {
      [25, 60, 150].forEach((r) => {
        const x = Math.cos(a) * r;
        const z = Math.sin(a) * r;
        expect(Math.abs(turned(x, z).key - pre(x, z).key)).toBeLessThan(0.3);
      });
    }
  });

  describe('a frame off its rest', () => {
    afterEach(() => vi.restoreAllMocks());

    // The light table's turn for the one frame of a layer (lighting.js
    // turnFrames), as the matte reads it, at `ms`.
    const turnAt = (uniforms, ms) => {
      vi.spyOn(performance, 'now').mockReturnValue(ms);
      const table = uniforms.uLights.value;
      return table.image.data[3 * 4];
    };

    function settled() {
      const kit = createPlaceKit(THREE, new THREE.Color(), {});
      kit.defer();
      const hull = kit.parts();
      kit.box(hull, grey, [0, 0, 0], [100, 2, 100]);
      const arm = new THREE.Group();
      arm.add(kit.mesh(hull));
      const layer = new THREE.Group();
      layer.rotation.y = 0.4;
      layer.add(arm);
      const set = new THREE.Group();
      set.add(layer);
      for (const step of kit.settle()) void step;
      const { uniforms } = patched(kit, 'matte', 'standard');
      return { set, arm, uniforms };
    }

    it('keeps the baked star at rest, drops it as a journey turns the set', () => {
      const { set, uniforms } = settled();
      set.updateMatrixWorld(true);
      expect(turnAt(uniforms, 0)).toBe(0);
      set.rotation.y = 0.6;
      set.updateMatrixWorld(true);
      expect(turnAt(uniforms, 10)).toBe(1);
      set.rotation.y = 0;
      set.updateMatrixWorld(true);
      expect(turnAt(uniforms, 20)).toBe(0);
    });

    it('takes the star live for good once its set spins it, eased in', () => {
      const { set, arm, uniforms } = settled();
      arm.rotation.y = 0.001;
      set.updateMatrixWorld(true);
      expect(turnAt(uniforms, 1000)).toBeLessThan(0.05);
      expect(turnAt(uniforms, 1500)).toBeCloseTo(0.5, 2);
      arm.rotation.y = Math.PI * 2;
      set.updateMatrixWorld(true);
      expect(turnAt(uniforms, 9000)).toBe(1);
    });
  });

  it("lays a set's surface on each face in the part's own axes, through the bake's cuts, and leaves a set without one as it was", () => {
    const bake = (surface) => {
      const kit = createPlaceKit(THREE, new THREE.Color(), {});
      kit.defer();
      const hull = kit.parts();
      // put before the set chose its surface: it keeps its plain paint
      kit.box(hull, grey, [150, 3, 150], [10, 6, 10]);
      if (surface) kit.surface('plating', { tile: 50 });
      kit.box(hull, grey, [0, -1, 0], [400, 2, 400], [0, 0.5, 0]);
      kit.box(hull, grey, [0, 30, 0], [20, 60, 20]);
      const layer = new THREE.Group();
      layer.add(kit.mesh(hull));
      for (const step of kit.settle()) void step;
      return { kit, geometry: layer.children[0].geometry };
    };
    const { kit, geometry } = bake(true);
    const position = geometry.getAttribute('position');
    const normal = geometry.getAttribute('normal');
    const surface = geometry.getAttribute('aSurface');
    // the deck's top, cut finer round the tower's shadow: across it its
    // surface runs along the deck's own turned axes, a tile every 50 units
    const along = new THREE.Vector3(1, 0, 0).applyAxisAngle(
      new THREE.Vector3(0, 1, 0),
      0.5
    );
    const across = new THREE.Vector3(0, 0, 1).applyAxisAngle(
      new THREE.Vector3(0, 1, 0),
      0.5
    );
    const offsets = [];
    const p = new THREE.Vector3();
    for (let i = 0; i < position.count; i += 1) {
      if (normal.getY(i) < 0.9 || Math.abs(position.getY(i)) > 0.01) continue;
      p.fromBufferAttribute(position, i);
      offsets.push([
        surface.getX(i) - p.dot(across) / 50,
        surface.getY(i) - p.dot(along) / 50,
      ]);
    }
    expect(offsets.length).toBeGreaterThan(12);
    let early = 0;
    for (let i = 0; i < position.count; i += 1) {
      if (position.getY(i) > 5.9 && Math.abs(position.getX(i) - 150) < 6) {
        expect(surface.getX(i)).toBe(-1e4);
        early += 1;
      }
    }
    expect(early).toBeGreaterThan(0);
    offsets.forEach(([u, v]) => {
      expect(u).toBeCloseTo(offsets[0][0], 4);
      expect(v).toBeCloseTo(offsets[0][1], 4);
    });
    const { uniforms } = patched(kit, 'matte', 'standard');
    expect(uniforms.uSurface.value.x).toBe(1);
    expect(uniforms.uSurfaceMap.value.image.width).toBe(256);
    const plain = bake(false);
    const shader = patched(plain.kit, 'matte', 'standard');
    expect(shader.uniforms.uSurface.value.toArray()).toEqual([0, 0, 0]);
    expect(shader.fragmentShader).toContain(
      'if (uSurface.x > 0.5 && vSurface.x > -1e3)'
    );
    expect(shader.fragmentShader).toContain(
      'if (uSurface.y > 0.0 && vSurface.x > -1e3)'
    );
    // and a lamp's pool capped on what it was capped on before surfaces:
    // the paint, which is three's material.diffuseColor (no metalness in it)
    const cap = shader.fragmentShader.match(/vec3 placeCap = ([^;]*);/)[1];
    const peak = shader.fragmentShader.match(/vec3 placePeak = ([^;]*);/)[1];
    expect(cap).toBe(peak.replace('material.diffuseColor', 'placePaint'));
    expect(shader.fragmentShader).toContain(
      'vec3 placePaint = diffuseColor.rgb;'
    );
  });

  it("patches every place program from three's own chunks, and fails loudly where one is missing", () => {
    const kit = createPlaceKit(THREE, new THREE.Color(), {});
    const matte = patched(kit, 'matte', 'standard');
    expect(matte.vertexShader).toContain('flat varying vec4 vLightTint');
    expect(matte.vertexShader).toContain('texelFetch(uLights, ivec2(3,');
    expect(matte.fragmentShader).toContain('vShade.x * 1.5000');
    expect(matte.fragmentShader).toContain('placeLamp');
    expect(matte.fragmentShader).toContain('placeHue * ');
    expect(patched(kit, 'gem', 'standard').fragmentShader).toContain(
      'gemFacing'
    );
    ['lamp', 'glow'].forEach((kind) =>
      expect(patched(kit, kind, 'basic').fragmentShader).toContain(
        'vPlaceUnder'
      )
    );
    const material = kit.mesh([], 'matte', 'broken').material;
    expect(() =>
      material.onBeforeCompile({
        uniforms: {},
        vertexShader: ShaderLib.standard.vertexShader,
        fragmentShader: ShaderLib.standard.fragmentShader.replace(
          '#include <lights_fragment_end>',
          ''
        ),
      })
    ).toThrow(/lights_fragment_end/);
  });
});
