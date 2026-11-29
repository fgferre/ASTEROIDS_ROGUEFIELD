import { describe, expect, it } from 'vitest';
import {
  codexCountText,
  modeRecordItems,
} from '../../../src/modules/ui/menuStatus.js';

// The menu's numbers, each in its place (Felipe's pick C, 28/11): a mode's
// own record on its Destination panel, the counts on Codex & Log.
describe('Menu numbers', () => {
  const records = {
    bestLayer: 14,
    bestTime: 1490,
    bossRushStage: 2,
    bossRushTime: 0,
  };
  const daily = { bestLayer: 0, bestTime: 0 };

  it("gives each mode only its own record, '—' for what was never done", () => {
    expect(modeRecordItems('descent', { records, daily })).toEqual([
      ['Best layer', '14'],
      ['Longest run', '24:50'],
    ]);
    expect(modeRecordItems('daily', { records, daily })).toEqual([
      ["Today's best", '—'],
      ['Time', '—'],
    ]);
    expect(modeRecordItems('bossrush', { records, daily })).toEqual([
      ['Furthest', 'Warden 2/3'],
      ['Fastest clear', '—'],
    ]);
    expect(
      modeRecordItems('bossrush', {
        records: { ...records, bossRushStage: 3, bossRushTime: 452 },
        daily,
      })
    ).toEqual([
      ['Furthest', 'Warden 3/3'],
      ['Fastest clear', '7:32'],
    ]);
  });

  it('counts the enemies logged and the achievements on Codex & Log', () => {
    expect(
      codexCountText(
        [{ seen: { firstLayer: 1 } }, { seen: null }],
        [{ unlockedAt: '2026-11-20' }, { unlockedAt: null }, {}]
      )
    ).toBe('1/2 · 1/3 · Log');
  });
});
