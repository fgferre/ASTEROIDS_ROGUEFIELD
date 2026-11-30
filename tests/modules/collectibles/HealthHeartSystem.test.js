import { describe, expect, it } from 'vitest';
import { field } from '../../../src/core/field.js';
import { HealthHeartSystem } from '../../../src/modules/collectibles/HealthHeartSystem.js';

describe('HealthHeartSystem', () => {
  it('keeps a heart dropped past the edge on the field, within reach', () => {
    const hearts = new HealthHeartSystem({ eventBus: null, player: null });
    const reach = hearts.collectionRadius;
    const past = hearts.spawnHeart(field.width + 17, field.height + 59);
    expect(past.x).toBe(field.width - reach);
    expect(past.y).toBe(field.height - reach);
    const before = hearts.spawnHeart(-40, -3);
    expect([before.x, before.y]).toEqual([reach, reach]);
    const inside = hearts.spawnHeart(300, 200);
    expect([inside.x, inside.y]).toEqual([300, 200]);
  });
});
