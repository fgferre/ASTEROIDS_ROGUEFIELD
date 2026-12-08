import { describe, expect, it } from 'vitest';

import { BOSS_KINDS } from '../../../../src/data/enemies/boss.js';
import {
  LAST_STAGE_PRESSURE,
  WARNING_FLOOR,
  stageCycle,
  stagePressure,
} from '../../../../src/modules/enemies/boss/phases.js';

const KIND = {
  cycle: [{ rest: 4, warn: 1.2, short: 0.4, burn: 2, charges: 1 }, {}, { charges: 2 }],
  timing: { pace: ['rest'], warn: ['warn', 'short'] },
};
const boss = (currentPhase, phaseCount = 3) => ({ currentPhase, phaseCount });

describe('the stage rule', () => {
  it('presses the last stage twice as hard as the first, in even steps', () => {
    expect([0, 1, 2].map((s) => stagePressure(boss(s)))).toEqual([1, 1.5, 2]);
    expect([0, 1].map((s) => stagePressure(boss(s, 2)))).toEqual([1, 2]);
    expect(LAST_STAGE_PRESSURE).toBe(2);
  });

  it('divides pace by the pressure and warnings by its root, keeps lengths', () => {
    const last = stageCycle(boss(2), KIND);
    expect(last.rest).toBe(2);
    expect(last.warn).toBeCloseTo(1.2 / Math.SQRT2);
    expect(last.burn).toBe(2);
  });

  it('never shortens a warning under the floor, nor lengthens a short one', () => {
    expect(stageCycle(boss(2), KIND).short).toBe(0.4);
    const kind = { ...KIND, cycle: [{ ...KIND.cycle[0], warn: 0.5 }] };
    expect(stageCycle(boss(2), kind).warn).toBe(WARNING_FLOOR);
  });

  it('keeps what every earlier stage added', () => {
    expect(stageCycle(boss(1), KIND).charges).toBe(1);
    expect(stageCycle(boss(2), KIND).charges).toBe(2);
  });

  it('is followed by every boss table: timing only in the first stage', () => {
    const tables = Object.entries(BOSS_KINDS).filter(([, k]) => k.cycle);
    expect(tables.map(([id]) => id).sort()).toEqual(
      Object.keys(BOSS_KINDS).sort()
    );
    for (const [id, { cycle, timing }] of tables) {
      const timed = [...timing.pace, ...timing.warn];
      for (const key of timed) {
        expect(cycle[0][key], `${id}.${key}`).toBeGreaterThan(0);
      }
      for (const later of cycle.slice(1)) {
        for (const key of timed) expect(later, `${id}`).not.toHaveProperty(key);
      }
    }
  });
});
