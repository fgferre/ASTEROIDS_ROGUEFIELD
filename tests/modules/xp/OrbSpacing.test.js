import { afterEach, describe, expect, it } from 'vitest';
import { setField } from '../../../src/core/field.js';
import { getOrbConfig } from '../../../src/modules/xp/orbClasses.js';
import { OrbSpacing } from '../../../src/modules/xp/OrbSpacing.js';

// Orbs are kept on the field whatever its size or edge: one past a wall of a
// large walled field eases back in and loses its outward motion.
describe('OrbSpacing at the field edge', () => {
  afterEach(() => setField());

  it('an orb past a wall of a large walled field comes back inside it', () => {
    setField({ width: 1600, height: 1200, edges: 'walls' });
    const orb = { class: 'blue', x: 1700, y: 1100, vx: 80, vy: 10 };
    const spacing = new OrbSpacing({
      field: {
        xpOrbs: [orb],
        isOrbActive: () => true,
        invalidateSpatialIndex: () => {},
      },
      tuning: { orbOffscreenMargin: 0, orbOffscreenReturnDuration: 0.1 },
    });

    for (let i = 0; i < 120; i += 1) spacing.updateOrbSoftBounds(1 / 60);

    const inside = 1600 - getOrbConfig('blue').radius;
    expect(orb.x).toBeCloseTo(inside, 3);
    expect(orb.x).toBeGreaterThan(800);
    expect(orb.y).toBe(1100);
    expect(orb.vx).toBe(0);
  });
});
