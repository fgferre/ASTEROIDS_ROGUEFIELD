import { describe, expect, it } from 'vitest';

import {
  BOSS_CONFIG,
  BOSS_KINDS,
  bossKindForLayer,
} from '../../../../src/data/enemies/boss.js';
import { SECTORS, bossRung } from '../../../../src/data/sectors.js';
import {
  LAST_STAGE_PRESSURE,
  WARNING_FLOOR,
  stageCycle,
  stagePressure,
} from '../../../../src/modules/enemies/boss/phases.js';

const KIND = {
  cycle: [
    { rest: 4, warn: 1.2, short: 0.4, burn: 2, charges: 1 },
    {},
    { charges: 2 },
  ],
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

  it("multiplies the boss's campaign step into the pressure", () => {
    const kind = 'null';
    const first = stageCycle(
      { currentPhase: 0, phaseCount: 3, bossKind: kind },
      KIND
    );
    expect(first.rest).toBeCloseTo(4 / bossRung(kind));
    expect(first.burn).toBe(2);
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

  it("weighs a boss's stages from 1, one weight per stage, within 0.5-2", () => {
    for (const [id, kind] of Object.entries(BOSS_KINDS)) {
      if (!kind.stageDamage) continue;
      // As BossEnemy reads it: its own count, else Prime's.
      const stages = kind.phaseCount ?? BOSS_CONFIG.phaseCount;
      expect(kind.stageDamage, id).toHaveLength(stages);
      expect(kind.stageDamage[0], id).toBe(1);
      for (const weight of kind.stageDamage) {
        expect(weight, id).toBeGreaterThanOrEqual(0.5);
        expect(weight, id).toBeLessThanOrEqual(2);
      }
    }
  });
});

describe('the campaign step', () => {
  // The boss that ends each sector, in campaign order, with its chapter.
  const ends = SECTORS.map((sector, i) => ({
    chapter: sector.chapter,
    rung: bossRung(sector.boss ?? bossKindForLayer(sector.layers[1])),
    i,
  }));

  it('rises inside a chapter and starts each chapter with a breath', () => {
    for (const [a, b] of ends.slice(1).map((end, i) => [ends[i], end])) {
      if (a.chapter === b.chapter) expect(b.rung).toBeGreaterThan(a.rung);
      else expect(b.rung).toBeLessThan(a.rung);
    }
  });

  it('starts every chapter above the start of the one before', () => {
    const starts = ends.filter(
      (end, i) => i === 0 || ends[i - 1].chapter !== end.chapter
    );
    starts
      .slice(1)
      .forEach((s, i) => expect(s.rung).toBeGreaterThan(starts[i].rung));
    expect(starts[0].rung).toBe(1);
  });

  it('gives every boss kind a step', () => {
    for (const kind of Object.keys(BOSS_KINDS))
      expect(bossRung(kind)).toBeGreaterThanOrEqual(1);
    expect(new Set(ends.map((end) => end.rung)).size).toBe(ends.length);
  });
});
