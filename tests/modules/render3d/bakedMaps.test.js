import { describe, expect, it, vi } from 'vitest';
import THREE from '../../../src/modules/render3d/three.js';

const MAPS = ['normalMap', 'aoMap'];
const sample = (maps) =>
  MAPS.map((name) => Array.from(maps[name].image.data.slice(4000, 4400)));
// A fresh module each time, so a bake is not served from the cache.
const freshBake = async (kind, seed) => {
  vi.resetModules();
  const module = await import('../../../src/modules/render3d/bakedMaps.js');
  return module[`bake${kind}Maps`](THREE, seed, 64);
};

describe('bakedMaps', () => {
  it.each(['Rock', 'Hull', 'Plate'])(
    'bakes %s maps of the requested size, the same for a seed',
    async (kind) => {
      const maps = await freshBake(kind, 1.5);
      for (const name of MAPS) {
        expect(maps[name].image.width, name).toBe(64);
        expect(maps[name].image.height, name).toBe(64);
      }
      expect(sample(await freshBake(kind, 1.5))).toEqual(sample(maps));
      expect(sample(await freshBake(kind, 2.5))).not.toEqual(sample(maps));
    }
  );

  it.each(['Rock', 'Hull', 'Plate'])(
    'packs %s AO and roughness in one texture (R = AO, G = roughness)',
    async (kind) => {
      const maps = await freshBake(kind, 1.5);
      expect(maps.roughnessMap).toBe(maps.aoMap);
      const { data } = maps.aoMap.image;
      let differ = false;
      for (let p = 0; p < data.length; p += 4) {
        if (data[p] !== data[p + 1]) differ = true;
      }
      // the two channels hold two different fields, not one grey
      expect(differ).toBe(true);
    }
  );
});
