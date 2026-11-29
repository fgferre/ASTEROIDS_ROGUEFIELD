// src/modules/ui/menuStatus.js

// The menu's numbers, each in its place (Felipe's pick C, 28/11: the old
// strip of nine is gone): a mode's own record on its Destination panel, the
// Salvage on the Hangar's button, the Codex and achievement counts on Codex &
// Log's. MainMenu redraws them whenever the menu shows or one of them changes.

import { BOSS_RUSH_LAYERS } from '../../data/layers.js';
import { formatRunTime } from './runRecap.js';

const time = (seconds) => (seconds > 0 ? formatRunTime(seconds) : '—');

/**
 * [label, value] pairs of `mode`'s record ('descent', 'daily', 'bossrush';
 * the campaign's are on its sector rows): `records` (runRecords.js),
 * `daily` today's Daily Field record.
 */
export function modeRecordItems(mode, { records, daily }) {
  if (mode === 'daily') {
    return [
      ["Today's best", daily.bestLayer > 0 ? `Layer ${daily.bestLayer}` : '—'],
      ['Time', time(daily.bestTime)],
    ];
  }
  if (mode === 'bossrush') {
    const stage = records.bossRushStage;
    return [
      [
        'Furthest',
        stage > 0 ? `Warden ${stage}/${BOSS_RUSH_LAYERS.length}` : '—',
      ],
      ['Fastest clear', time(records.bossRushTime)],
    ];
  }
  return [
    ['Best layer', records.bestLayer > 0 ? String(records.bestLayer) : '—'],
    ['Longest run', time(records.bestTime)],
  ];
}

export function modeRecordMarkup(items) {
  return items
    .map(
      ([label, value]) =>
        `<span class="menu-record__item"><span class="menu-record__label">${label}</span><span class="menu-record__value">${value}</span></span>`
    )
    .join('');
}

/** Codex & Log's line: '0/30 · 1/19 · Log' (enemies logged, achievements). */
export function codexCountText(enemies, achievements) {
  const seen = enemies.filter((entry) => entry.seen).length;
  const unlocked = achievements.filter((entry) => entry.unlockedAt).length;
  return `${seen}/${enemies.length} · ${unlocked}/${achievements.length} · Log`;
}
