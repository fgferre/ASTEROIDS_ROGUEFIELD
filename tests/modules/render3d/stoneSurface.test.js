import { describe, expect, it } from 'vitest';
import { bakeStoneSteps } from '../../../src/modules/render3d/places/stoneSurface.js';
import {
  SURFACES,
  surfaceMaps,
} from '../../../src/modules/render3d/places/surfaces.js';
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

  it('tiles 256² maps, its colour in sRGB and its relief linear', () => {
    const { map, normalMap } = bake(0x5703, 256);
    [map, normalMap].forEach((t) => {
      expect([t.image.width, t.image.height]).toEqual([256, 256]);
      expect(t.wrapS).toBe(THREE.RepeatWrapping);
      expect(t.wrapT).toBe(THREE.RepeatWrapping);
    });
    expect(map.colorSpace).toBe(THREE.SRGBColorSpace);
    expect(normalMap.colorSpace).not.toBe(THREE.SRGBColorSpace);
  });

  it('stays dark rock: a part keeps the mean of its plain colour, nothing bright, no hole', () => {
    const data = bake(0x5703, 256).map.image.data;
    const n = data.length / 4;
    let keep = 0;
    let shown = 0;
    let lowest = 255;
    let brightest = 0;
    for (let i = 0; i < n; i += 1) {
      keep += data[i * 4 + 3] / 255;
      shown += toLinear(data[i * 4 + 1] / 255);
      lowest = Math.min(lowest, data[i * 4 + 3]);
      brightest = Math.max(
        brightest,
        data[i * 4],
        data[i * 4 + 1],
        data[i * 4 + 2]
      );
    }
    // on the sets' slate (linear 0.018): its own colour's mean, within 3%
    expect(Math.abs(keep / n + shown / n / 0.018 - 1)).toBeLessThan(0.03);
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
});
