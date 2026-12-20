import { describe, expect, it, vi } from 'vitest';
import { EventBus } from '../../src/core/EventBus.js';
import RandomService from '../../src/core/RandomService.js';
import EffectsSystem from '../../src/modules/EffectsSystem.js';

describe('EffectsSystem emergency brake', () => {
  it('draws no ring for the brake: its blast is the ship mirror’s', () => {
    const eventBus = new EventBus();
    const effects = new EffectsSystem({
      eventBus,
      random: new RandomService('brake-test'),
      audio: {},
      settings: { getCategoryValues: vi.fn(() => null) },
    });
    const rings = vi.spyOn(effects.particleEffects, 'createShockwaveEffect');
    eventBus.emit('player-braked', {
      position: { x: 400, y: 300 },
      radius: 110,
      knockback: 200,
    });
    expect(rings).not.toHaveBeenCalled();
  });
});
