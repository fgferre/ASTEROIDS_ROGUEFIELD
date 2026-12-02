import { describe, expect, it } from 'vitest';
import { FieldBackdrop } from '../../../src/modules/render3d/fieldBackdrop.js';
import THREE from '../../../src/modules/render3d/three.js';

const look = (overrides = {}) => ({
  structures: 0,
  debris: 0.5,
  sky0: new THREE.Color(0.01, 0.01, 0.02),
  hazeColor: new THREE.Color(0.2, 0.3, 0.9),
  hazeDensity: 1,
  ...overrides,
});

// World positions of the broken Ring's vertices, as placed in the scene.
function ringVertices(backdrop) {
  const { object } = backdrop.ring;
  object.updateMatrixWorld(true);
  const v = new THREE.Vector3();
  return object.children.flatMap((mesh) => {
    const position = mesh.geometry.getAttribute('position');
    return Array.from({ length: position.count }, (_, i) =>
      v.fromBufferAttribute(position, i).applyMatrix4(mesh.matrixWorld).clone()
    );
  });
}

describe('FieldBackdrop', () => {
  it('puts the broken Ring far below the field, its break in view', () => {
    const scene = new THREE.Scene();
    const backdrop = new FieldBackdrop(THREE, scene);
    expect(scene.children).toContain(backdrop.ring.object);
    const points = ringVertices(backdrop);
    expect(Math.max(...points.map((p) => p.y))).toBeLessThan(-600);
    // The torn end sits under the 800×600 field (world x ±400, z ±300).
    expect(points.some((p) => Math.abs(p.x) < 400 && Math.abs(p.z) < 300)).toBe(
      true
    );
  });

  it('wakes the broken Ring in the epilogue, never forces the intact one in, and goes dark again on reset', () => {
    const backdrop = new FieldBackdrop(THREE, new THREE.Scene());
    backdrop.setLook(look({ structures: 0 }));
    expect(backdrop.structures.group.visible).toBe(false);

    backdrop.setWake(1.25);
    expect(backdrop.ring.uniforms.uWake.value).toBe(1.25);
    expect(backdrop.structures.group.visible).toBe(false);
    // where it shows, a wake past full leaves it at its own share
    backdrop.setLook(look({ structures: 0.6 }));
    expect(backdrop.structures.dark.opacity).toBeCloseTo(0.6);

    backdrop.setWake(0);
    expect(backdrop.ring.uniforms.uWake.value).toBe(0);
    expect(backdrop.structures.dark.opacity).toBeCloseTo(0.6);
  });

  it('leaves the Ring asleep at a win in a place where it does not wake', () => {
    const backdrop = new FieldBackdrop(THREE, new THREE.Scene());
    backdrop.places.need('salvage-lanes');
    backdrop.places.need('wardens-reach');
    backdrop.setLook(look({ to: { backdrop: 'salvage-lanes' } }));
    backdrop.setArrival(1);
    backdrop.setWake(1);
    expect(backdrop.places.wake).toBe(1);
    expect(backdrop.ring.uniforms.uWake.value).toBe(0);
    expect(backdrop.ring.object.visible).toBe(false);
    expect(backdrop.structures.group.visible).toBe(false);

    backdrop.setLook(look({ to: { backdrop: 'wardens-reach' } }));
    backdrop.setArrival(1);
    expect(backdrop.ring.uniforms.uWake.value).toBe(1);
    expect(backdrop.ring.object.visible).toBe(true);
  });

  it('builds no place sets when asked, and keeps the Ring and its wake', () => {
    const backdrop = new FieldBackdrop(THREE, new THREE.Scene(), {
      places: false,
    });
    expect(backdrop.places).toBe(null);
    backdrop.setLook(look({ structures: 0.4 }));
    backdrop.setArrival(1);
    expect(backdrop.ring.object.visible).toBe(true);
    expect(backdrop.structures.dark.opacity).toBeCloseTo(0.4);
    backdrop.setWake(1);
    expect(backdrop.ring.uniforms.uWake.value).toBe(1);
  });

  it('takes its place sets later, and the next look shows the one it names', () => {
    const scene = new THREE.Scene();
    const backdrop = new FieldBackdrop(THREE, scene, { places: false });
    backdrop.setLook(look({ to: { backdrop: 'salvage-lanes' } }));
    expect(backdrop.ring.object.visible).toBe(true);
    backdrop.addPlaces(scene);
    expect(scene.children).toContain(backdrop.places.object);
    backdrop.places.need('salvage-lanes');
    backdrop.setLook(look({ to: { backdrop: 'salvage-lanes' } }));
    expect(backdrop.ring.object.visible).toBe(false);
  });

  it("sinks its far fragments in the Ring's haze, the colour each look sets", () => {
    const backdrop = new FieldBackdrop(THREE, new THREE.Scene());
    const shader = {
      uniforms: {},
      vertexShader: '#include <common>\n#include <fog_vertex>',
      fragmentShader: '#include <common>\n#include <fog_fragment>',
    };
    backdrop.debris.material.onBeforeCompile(shader);
    expect(shader.vertexShader).toContain('vDebrisHaze =');
    expect(shader.fragmentShader).toContain('mix(gl_FragColor.rgb, uHaze');
    backdrop.setLook(look());
    expect(shader.uniforms.uHaze.value).toBe(
      backdrop.ring.uniforms.uHaze.value
    );
    expect(shader.uniforms.uHaze.value.b).toBeGreaterThan(0.02);
  });

  it("sits in the biome's haze and shows its share of fragments and the intact Ring", () => {
    const backdrop = new FieldBackdrop(THREE, new THREE.Scene());
    backdrop.setLook(look({ structures: 0.4, debris: 0.25 }));
    const haze = backdrop.ring.uniforms.uHaze.value;
    expect(haze.b).toBeGreaterThan(0.02);
    expect(haze.b).toBeGreaterThan(haze.r);
    backdrop.setLook(look({ hazeDensity: 0 }));
    expect(haze.b).toBeCloseTo(0.02);

    backdrop.setLook(look({ structures: 0.4, debris: 0.25 }));
    expect(backdrop.structures.dark.opacity).toBeCloseTo(0.4);
    const matrix = new THREE.Matrix4();
    const column = new THREE.Vector3();
    // read off the matrix: decompose() calls a zero scale 1 since r187
    const scaleOf = (i) => {
      backdrop.debris.getMatrixAt(i, matrix);
      return column.setFromMatrixColumn(matrix, 0).length();
    };
    expect(scaleOf(0)).toBeGreaterThan(0);
    expect(scaleOf(47)).toBe(0);
  });
});
