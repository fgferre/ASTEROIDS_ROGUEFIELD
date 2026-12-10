import { describe, expect, it } from 'vitest';
import { bakeStoneSteps } from '../../../src/modules/render3d/places/stoneSurface.js';
import {
  SURFACES,
  layOf,
  laySurface,
  surfaceMaps,
} from '../../../src/modules/render3d/places/surfaces.js';
import { createHash } from 'node:crypto';
import THREE from '../../../src/modules/render3d/three.js';

const toLinear = (c) =>
  c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;

function bake(seed, size = 128) {
  const steps = bakeStoneSteps(THREE, seed, size);
  let slices = 0;
  let step = steps.next();
  while (!step.done) {
    slices += 1;
    step = steps.next();
  }
  return { slices, ...step.value };
}

describe('the stone surface', () => {
  it('bakes in slices, the same maps for the same seed, other maps for another', () => {
    const a = bake(5);
    const b = bake(5);
    expect(a.slices).toBeGreaterThan(10);
    expect(a.map.image.data).toEqual(b.map.image.data);
    expect(a.normalMap.image.data).toEqual(b.normalMap.image.data);
    expect(bake(6).map.image.data).not.toEqual(a.map.image.data);
  });

  it('tiles 256² maps that join at their borders, its colour in sRGB and its relief linear', () => {
    const { map, normalMap } = bake(0x5703, 256);
    [map, normalMap].forEach((t) => {
      expect([t.image.width, t.image.height]).toEqual([256, 256]);
      expect(t.wrapS).toBe(THREE.RepeatWrapping);
      expect(t.wrapT).toBe(THREE.RepeatWrapping);
    });
    expect(map.colorSpace).toBe(THREE.SRGBColorSpace);
    expect(normalMap.colorSpace).not.toBe(THREE.SRGBColorSpace);
    // across its last row into its first, and its last column into its
    // first, it steps no more than between the most different neighbours
    // inside (a stratum's edge)
    const data = map.image.data;
    const at = (x, y, c) => data[(x + y * 256) * 4 + c];
    const step = (a, b) => {
      let sum = 0;
      for (let i = 0; i < 256; i += 1)
        for (let c = 0; c < 4; c += 1)
          sum += Math.abs(at(...a(i), c) - at(...b(i), c));
      return sum / 256;
    };
    let rows = 0;
    let columns = 0;
    for (let k = 0; k < 255; k += 1) {
      rows = Math.max(
        rows,
        step(
          (i) => [i, k],
          (i) => [i, k + 1]
        )
      );
      columns = Math.max(
        columns,
        step(
          (i) => [k, i],
          (i) => [k + 1, i]
        )
      );
    }
    expect(
      step(
        (i) => [i, 255],
        (i) => [i, 0]
      )
    ).toBeLessThanOrEqual(rows);
    expect(
      step(
        (i) => [255, i],
        (i) => [0, i]
      )
    ).toBeLessThanOrEqual(columns);
  });

  it('stays dark rock: on slate or darker a part keeps its plain mean, on lighter paint a little less, never more', () => {
    const data = bake(0x5703, 256).map.image.data;
    const n = data.length / 4;
    // the matte's own mix (kit.js MATTE_PAINT): paint × alpha + the map's
    // colour, dimmed on paint darker than slate (BARE_PAINT 0.018)
    const meanOn = (css) => {
      const paint = new THREE.Color(css).toArray();
      const lum = paint[0] * 0.2126 + paint[1] * 0.7152 + paint[2] * 0.0722;
      const bare = Math.min(1, lum / 0.018);
      return paint.map((p, c) => {
        let sum = 0;
        for (let i = 0; i < n; i += 1)
          sum +=
            p * (data[i * 4 + 3] / 255) +
            toLinear(data[i * 4 + c] / 255) * bare;
        return sum / n / p;
      });
    };
    meanOn('#1b2026').forEach((k) =>
      expect(Math.abs(k - 1)).toBeLessThan(0.05)
    );
    meanOn('#3d4044').forEach((k) => {
      expect(k).toBeLessThanOrEqual(1);
      expect(k).toBeGreaterThan(0.8);
    });
    let lowest = 255;
    let brightest = 0;
    for (let i = 0; i < n; i += 1) {
      lowest = Math.min(lowest, data[i * 4 + 3]);
      brightest = Math.max(
        brightest,
        data[i * 4],
        data[i * 4 + 1],
        data[i * 4 + 2]
      );
    }
    // a fracture keeps a tenth of the rock at least, never a black cut; a
    // vein is pale, not white
    expect(lowest).toBeGreaterThan(20);
    expect(brightest).toBeLessThan(150);
  });

  it('leans its relief only (no normal turned past flat)', () => {
    const data = bake(0x5703).normalMap.image.data;
    for (let i = 0; i < data.length; i += 4)
      expect(data[i + 2]).toBeGreaterThanOrEqual(128);
  });

  it('is a family the sets can wear, baked once and kept', () => {
    expect(SURFACES.stone.relief).toBeGreaterThan(0);
    expect(SURFACES.stone.calm).toBeGreaterThan(0);
    const run = () => {
      const steps = surfaceMaps(THREE, 'stone');
      let step = steps.next();
      while (!step.done) step = steps.next();
      return step.value;
    };
    const first = run();
    expect(first.on).toBe(1);
    expect(run()).toBe(first);
  });

  it('lays its strata as planes through a part: u runs on unbroken round every edge of a box and of a rock', () => {
    const matrix = new THREE.Matrix4().compose(
      new THREE.Vector3(120, -40, 75),
      new THREE.Quaternion().setFromEuler(new THREE.Euler(0.3, 1.1, -0.4)),
      new THREE.Vector3(40, 12, 25)
    );
    [
      new THREE.BoxGeometry(1, 1, 1),
      new THREE.IcosahedronGeometry(1, 0),
    ].forEach((shape) => {
      const geometry = (
        shape.index ? shape.toNonIndexed() : shape.clone()
      ).applyMatrix4(matrix);
      laySurface(geometry, matrix, layOf('stone', 50));
      const position = geometry.getAttribute('position');
      const surface = geometry.getAttribute('aSurface');
      const corners = new Map();
      for (let i = 0; i < position.count; i += 1) {
        const key = [0, 1, 2]
          .map((c) => position.getComponent(i, c).toFixed(3))
          .join();
        if (!corners.has(key)) corners.set(key, surface.getX(i));
        expect(surface.getX(i)).toBeCloseTo(corners.get(key), 5);
      }
      // corners shared between faces were met more than once
      expect(corners.size).toBeLessThan(position.count);
    });
  });

  it("leaves plating's surface coordinates exactly as they were", () => {
    const matrix = new THREE.Matrix4().compose(
      new THREE.Vector3(120, -40, 75),
      new THREE.Quaternion().setFromEuler(
        new THREE.Euler(0.3, 1.1, -0.4, 'YXZ')
      ),
      new THREE.Vector3(40, 12, 25)
    );
    expect(layOf('plating', 50)).toBe(50);
    // hashes of the laying before the grain existed (c95e9a01)
    [
      [
        new THREE.BoxGeometry(1, 1, 1).toNonIndexed(),
        '8dd6585fd288f78b9bd5b98b056806f107d48d951f691e4ebaf4b8e9960d683d',
      ],
      [
        new THREE.IcosahedronGeometry(1, 0),
        '1be2d4a87de17d6ab50772ce80f83703acf3e524e08bf557e69919b31ade4be6',
      ],
    ].forEach(([shape, hash]) => {
      const geometry = shape.applyMatrix4(matrix);
      laySurface(geometry, matrix, 50);
      const bytes = new Uint8Array(
        geometry.getAttribute('aSurface').array.buffer
      );
      expect(createHash('sha256').update(bytes).digest('hex')).toBe(hash);
    });
  });
});
