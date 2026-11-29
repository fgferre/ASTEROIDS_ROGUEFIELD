// src/modules/ui/quickLaunch.js
//
// The main menu's Quick Launch (Felipe's pick C, 28/11: "Ok aprovado sua
// recomendação"): the pilot's last choice, flown again in one press. Kept
// here, with the pilot, is only what nothing else holds: the mode and the
// sector of the last run that kept progress, written as it starts, and
// whether that sector was then won. The hull and the difficulty preset are
// read live from Settings and the Pressure rung, the Seal and the Flight
// School card from the pilot's Hangar: one source each. Resolved against
// what the pilot may fly now: a choice no longer valid (a locked sector, a
// hull this pilot does not own, Boss Rush locked) falls back to the nearest
// valid one and says so; a sector won goes on to the next one open; the
// Daily Field is today's, at its own preset. The card shows the resolved
// launch, and the launch flies exactly that.

import { loadJSON, saveProgress } from '../../core/storage.js';
import {
  DEFAULT_DIFFICULTY,
  DIFFICULTY_LABELS,
  DIFFICULTY_PRESETS,
  pressureId,
  difficultyId,
} from '../../data/difficulty.js';
import { DEFAULT_HULL_ID, getAllShipModels } from '../../data/shipModels.js';
import { isBossRushUnlocked } from '../../services/runRecords.js';
import { defaultSectorRow, sectorPlace, sectorRows } from './CampaignMap.js';
import { cardName } from './hangar.js';

export const LAUNCH_STORAGE_KEY = 'roguefield:launch:v1';

/** The menu's four modes, in tab order; `button`: the deck's Launch for it
 * (its id is the run's source: the story, the journey and the replays read
 * it, services/session/menuButtons.js). */
export const MENU_MODES = Object.freeze([
  { id: 'campaign', name: 'Campaign', button: 'campaign-launch-btn' },
  { id: 'descent', name: 'Descent', button: 'start-game-btn' },
  { id: 'daily', name: 'Daily Field', button: 'daily-field-btn' },
  { id: 'bossrush', name: 'Boss Rush', button: 'boss-rush-btn' },
]);

export const menuMode = (id) =>
  MENU_MODES.find((mode) => mode.id === id) ?? MENU_MODES[0];

/** The menu mode of a run's mode (core/runMode.js). */
export function menuModeOfRun(mode) {
  if (mode.sector) return 'campaign';
  if (mode.usesTodaysSeed) return 'daily';
  if (mode.scoredByWardens) return 'bossrush';
  return 'descent';
}

/** The difficulty the next run flies as the pilot chose it: the Hangar's
 * Pressure rung, else the Settings preset. */
export function chosenDifficulty(preset, pressure) {
  return pressure.selected > 0
    ? pressureId(pressure.selected)
    : difficultyId(preset) ?? DEFAULT_DIFFICULTY;
}

/** The pilot's last launch as saved ({ mode, sector, won }), or null. */
export function loadLastLaunch() {
  const stored = loadJSON(LAUNCH_STORAGE_KEY);
  if (!stored || typeof stored !== 'object') return null;
  return {
    mode: MENU_MODES.some((mode) => mode.id === stored.mode)
      ? stored.mode
      : null,
    sector: typeof stored.sector === 'string' ? stored.sector : null,
    won: stored.won === true,
  };
}

/** Keeps the launch ({ mode, sector, won }) with the pilot; a replay or a
 * demo keeps nothing (core/storage.js). */
export function saveLastLaunch({ mode, sector, won = false }) {
  saveProgress(LAUNCH_STORAGE_KEY, {
    mode,
    sector: sector ?? null,
    won,
  });
}

const hullName = (id) =>
  getAllShipModels().find((hull) => hull.id === id)?.name ?? id;

/** 'Daily Field · 28 Nov' for '2026-11-28'. */
export function dailyName(dateKey) {
  const [year, month, day] = dateKey.split('-').map(Number);
  const name = new Date(Date.UTC(year, month - 1, day)).toLocaleString('en', {
    month: 'short',
    timeZone: 'UTC',
  });
  return `Daily Field · ${day} ${name}`;
}

/**
 * What Quick Launch flies now: `saved` (loadLastLaunch, or null: the menu's
 * first choices, what Launch started before a launch was kept) against
 * `records`, `hangar`, the `hull` and the `preset` chosen in Settings and
 * `today` (the Daily Field's UTC day). Returns { mode, sector, hull,
 * difficulty (the rung, else the preset), date, notes }: `notes`, a line per
 * choice that fell back.
 */
export function resolveQuickLaunch(
  saved,
  { records, hangar, hull, preset, today }
) {
  const notes = [];
  let mode = saved?.mode ?? 'campaign';
  if (mode === 'bossrush' && !isBossRushUnlocked(records)) {
    notes.push('Boss Rush is locked: Descent instead');
    mode = 'descent';
  }
  let sector = null;
  if (mode === 'campaign') {
    const rows = sectorRows(records);
    const wanted = rows.find((row) => row.id === saved?.sector);
    let row = wanted;
    if (!wanted) row = defaultSectorRow(rows);
    else if (wanted.state === 'locked') {
      row = defaultSectorRow(rows);
      notes.push(`${sectorPlace(wanted)} is locked: ${sectorPlace(row)}`);
    } else if (saved.won) {
      // Won: the next sector open and not won yet, else that one again.
      row = rows.find((entry) => entry.state === 'open') ?? wanted;
    }
    sector = row.id;
  }
  let hullId = hull;
  if (!hangar.isHullUnlocked(hullId)) {
    notes.push(`${hullName(hullId)} is locked: ${hullName(DEFAULT_HULL_ID)}`);
    hullId = DEFAULT_HULL_ID;
  }
  return {
    mode,
    sector,
    hull: hullId,
    difficulty: chosenDifficulty(preset, hangar.pressure),
    date: mode === 'daily' ? today : null,
    notes,
  };
}

/** The destination line: 'Campaign · II-A Furnace Drift', 'Daily Field ·
 * 28 Nov', 'Descent'. */
export function destinationText({ mode, sector, date }, records) {
  if (mode === 'campaign') {
    const row = sectorRows(records).find((entry) => entry.id === sector);
    return `Campaign · ${sectorPlace(row)}`;
  }
  if (mode === 'daily') return dailyName(date);
  return menuMode(mode).name;
}

/** The card the Flight School launches with, or null (HangarService.getModifiers). */
export const schoolCard = (hangar) =>
  hangar.getFlightSchoolCards().includes(hangar.startingCard)
    ? hangar.startingCard
    : null;

/** The loadout line:'Interceptor · Veteran · Seal Multishot · Flight
 * School Main Thrusters'; the Seal and the Flight School once owned. The
 * Daily Field flies `forced` (its preset) whatever was chosen. */
export function loadoutText({ hull, difficulty }, hangar, forced = null) {
  const parts = [hullName(hull), DIFFICULTY_LABELS[forced ?? difficulty]];
  if (hangar.contractTotal('seals') > 0) {
    const sealed = hangar.getSealed().map(cardName);
    parts.push(`Seal ${sealed.length ? sealed.join(', ') : 'none'}`);
  }
  if (hangar.owned['flight-school']) {
    const card = schoolCard(hangar);
    parts.push(`Flight School ${card ? cardName(card) : 'none'}`);
  }
  return parts.join(' · ');
}

/** The difficulty ids the deck offers: the presets, then the open rungs. */
export function difficultyChoices(open) {
  return [
    ...Object.keys(DIFFICULTY_PRESETS),
    ...Array.from({ length: open }, (_, index) => pressureId(index + 1)),
  ];
}
