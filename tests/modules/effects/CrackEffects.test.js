import { describe, expect, it } from 'vitest';

import RandomService from '../../../src/core/RandomService.js';
import { CrackEffects } from '../../../src/modules/effects/CrackEffects.js';
import { Asteroid } from '../../../src/modules/enemies/types/Asteroid.js';

// A large rock hit past its first crack threshold; returns the event it sends.
const crackEvent = (seedName) => {
  const rock = new Asteroid();
  rock.initialize(null, {
    size: 'large',
    variant: 'common',
    x: 300,
    y: 200,
    random: new RandomService(seedName),
  });
  const events = [];
  rock.getEventBus = () => ({ emit: (name, data) => events.push(data) });
  rock.health = rock.maxHealth * 0.6;
  rock.updateCrackStage();
  return events[0];
};

const debrisOf = (event) => {
  const particles = [];
  new CrackEffects({
    particleEffects: { particles },
    createParticle: (x, y, vx, vy, color, size, life, type) => ({
      x,
      y,
      vx,
      vy,
      color,
      size,
      life,
      type,
    }),
    getScaledParticleCount: (count) => Math.round(count),
    motionReduced: () => false,
  }).createCrackDebris(event);
  return particles;
};

describe('CrackEffects', () => {
  it('throws crack debris around the rock when it reaches a stage, the same for the same seed', () => {
    const event = crackEvent('crack-debris');
    expect(event.stage).toBe(1);

    const debris = debrisOf(event);
    expect(debris.filter((p) => p.type === 'crack')).toHaveLength(4);
    expect(debris.length).toBeGreaterThan(4);
    debris.forEach((p) =>
      expect(Math.hypot(p.x - 300, p.y - 200)).toBeLessThan(event.radius * 1.2)
    );

    expect(debrisOf(crackEvent('crack-debris'))).toEqual(debris);
    expect(debrisOf(crackEvent('another-rock'))).not.toEqual(debris);
  });
});
