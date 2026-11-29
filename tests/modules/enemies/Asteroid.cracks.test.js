import { describe, expect, it } from 'vitest';

import RandomService from '../../../src/core/RandomService.js';
import { Asteroid } from '../../../src/modules/enemies/types/Asteroid.js';

describe('Asteroid cracks', () => {
  it('builds no crack geometry at spawn: only a seed and a stage', () => {
    const rock = new Asteroid();
    rock.initialize(null, {
      size: 'large',
      variant: 'crystal',
      x: 100,
      y: 100,
      random: new RandomService('cracks-at-spawn'),
    });

    expect(rock.crackStage).toBe(0);
    expect(Number.isInteger(rock.crackSeed)).toBe(true);
    ['vertices', 'polygonEdges', 'minSurfaceRadius', 'crackLayers'].forEach(
      (field) => expect(rock).not.toHaveProperty(field)
    );
  });
});
