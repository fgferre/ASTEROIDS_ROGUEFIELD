import { describe, expect, it } from 'vitest';
import { BurnMarks } from '../../../src/modules/render3d/burnMarks.js';
import { DECAL_KIND } from '../../../src/modules/render3d/scorchDecals.js';

describe('BurnMarks', () => {
  it('bites a burning hull once per tick, on the side facing the ship', () => {
    const marks = [];
    const sparks = [];
    const three = {
      smoke: { push() {} },
      decals: { hit: (view, nx, ny, kind) => marks.push({ nx, kind }) },
      enemies: { views: new Map([['hunter-1', { kind: 'hunter' }]]) },
    };
    const hitSparks = { emit: (...args) => sparks.push(args) };
    const enemy = {
      id: 'hunter-1',
      type: 'hunter',
      x: 300,
      y: 300,
      radius: 16,
    };
    const entry = { ticksLeft: 3 };
    const combat = {
      cards: { burns: new Map([[enemy, entry]]) },
      weapons: { hasApex: () => false },
    };
    const player = { position: { x: 100, y: 300 } };
    const burns = new BurnMarks();

    burns.update(1 / 60, combat, player, three, hitSparks);
    burns.update(1 / 60, combat, player, three, hitSparks);
    expect(marks).toHaveLength(1);
    expect(marks[0].kind).toBe(DECAL_KIND.burn);
    expect(marks[0].nx).toBeLessThan(0); // the ship is to its left
    expect(sparks).toHaveLength(1);

    entry.ticksLeft = 2;
    burns.update(1 / 60, combat, player, three, hitSparks);
    expect(marks).toHaveLength(2);
  });

  it('aims a Herald’s bite at where it burns, its own hull too big for one from above', () => {
    const marks = [];
    const three = {
      smoke: { push() {} },
      decals: {
        hit: (view, nx, ny, kind, at) => marks.push({ kind, at }),
      },
      enemies: { views: new Map([['h', { kind: 'herald-silence' }]]) },
    };
    const herald = { id: 'h', type: 'herald', x: 300, y: 300, radius: 32 };
    const combat = {
      cards: { burns: new Map([[herald, { ticksLeft: 3 }]]) },
      weapons: { hasApex: () => false },
    };
    const player = { position: { x: 100, y: 300 } };
    new BurnMarks().update(1 / 60, combat, player, three, { emit() {} });
    expect(marks).toHaveLength(1);
    expect(marks[0].kind).toBe(DECAL_KIND.burn);
    // on its side facing the ship, inside its circle
    expect(marks[0].at.x).toBeLessThan(300);
    expect(Math.hypot(marks[0].at.x - 300, marks[0].at.y - 300)).toBeLessThan(
      32
    );
  });
});
