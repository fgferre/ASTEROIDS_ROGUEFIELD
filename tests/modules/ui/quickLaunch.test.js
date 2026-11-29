import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { installDomStubs } from '../../__helpers__/domStubs.js';
import { EventBus } from '../../../src/core/EventBus.js';
import {
  chooseSlot,
  resolveActiveSlot,
  slotStorageKey,
} from '../../../src/core/storage.js';
import { runModeFor } from '../../../src/core/runMode.js';
import HangarService, {
  HANGAR_STORAGE_KEY,
} from '../../../src/services/HangarService.js';
import DifficultyService from '../../../src/services/DifficultyService.js';
import { FlightDeck } from '../../../src/modules/ui/flightDeck.js';
import { RECORDS_STORAGE_KEY } from '../../../src/services/runRecords.js';
import { loadRecords } from '../../../src/services/runRecords.js';
import { SECTORS } from '../../../src/data/sectors.js';
import {
  LAUNCH_STORAGE_KEY,
  destinationText,
  difficultyChoices,
  loadLastLaunch,
  loadoutText,
  menuModeOfRun,
  resolveQuickLaunch,
  saveLastLaunch,
} from '../../../src/modules/ui/quickLaunch.js';

// The menu's Quick Launch (Felipe's pick C, 28/11): the pilot's last launch,
// kept with the pilot; what it flies now, falling back to the nearest valid
// choice, and saying so.

const hangarWith = (save = {}) => {
  localStorage.setItem(HANGAR_STORAGE_KEY, JSON.stringify(save));
  return new HangarService({
    eventBus: new EventBus(),
    difficulty: { setPressure() {} },
    achievements: { getEntries: () => [] },
  });
};
const recordsWith = (stored = {}) => {
  localStorage.setItem(RECORDS_STORAGE_KEY, JSON.stringify(stored));
  return loadRecords();
};
const TODAY = '2026-11-28';
const now = (hangar, records) => ({
  records,
  hangar,
  hull: 'default-hull',
  preset: 'veteran',
  today: TODAY,
});

describe('Quick Launch', () => {
  let restoreDom;
  beforeEach(() => {
    restoreDom = installDomStubs();
    resolveActiveSlot();
  });
  afterEach(() => restoreDom());

  it('an old save, with no launch kept, flies what Launch started first: the next sector, as chosen in Settings', () => {
    const records = recordsWith({ sectorsWon: ['debris-wake'], bestLayer: 4 });
    expect(loadLastLaunch()).toBeNull();
    const quick = resolveQuickLaunch(null, now(hangarWith(), records));
    expect(quick).toEqual({
      mode: 'campaign',
      sector: 'salvage-lanes',
      hull: 'default-hull',
      difficulty: 'veteran',
      date: null,
      notes: [],
    });
    expect(destinationText(quick, records)).toBe(
      'Campaign · I-B Salvage Lanes'
    );
  });

  it('keeps only the mode and the sector with the pilot: each pilot its own', () => {
    saveLastLaunch({ mode: 'descent', sector: null });
    expect(JSON.parse(localStorage.getItem(LAUNCH_STORAGE_KEY))).toEqual({
      mode: 'descent',
      sector: null,
      won: false,
    });
    expect(loadLastLaunch()).toEqual({
      mode: 'descent',
      sector: null,
      won: false,
    });
    expect(localStorage.getItem(slotStorageKey(LAUNCH_STORAGE_KEY, 2))).toBe(
      null
    );
    chooseSlot(2);
    resolveActiveSlot();
    expect(loadLastLaunch()).toBeNull();
    chooseSlot(1);
    resolveActiveSlot();
    expect(loadLastLaunch().mode).toBe('descent');
  });

  it("flies the remembered sector at the Settings hull and the Hangar's rung", () => {
    const records = recordsWith({
      sectorsWon: ['debris-wake', 'salvage-lanes', 'prime-gate'],
      bestLayer: 16,
    });
    const hangar = hangarWith({
      owned: { 'solar-slicer-hull': true },
      pressure: { open: 2, selected: 2, best: 1 },
    });
    const quick = resolveQuickLaunch(
      { mode: 'campaign', sector: 'prime-gate', won: false },
      { ...now(hangar, records), hull: 'solar-slicer', preset: 'warden' }
    );
    expect(quick).toEqual({
      mode: 'campaign',
      sector: 'prime-gate',
      hull: 'solar-slicer',
      difficulty: 'pressure-2',
      date: null,
      notes: [],
    });
  });

  it('after a sector won offers the next one open; a sector lost or quit, the same; all won, the last flown', () => {
    const records = recordsWith({
      sectorsWon: ['debris-wake', 'salvage-lanes'],
      bestLayer: 4,
    });
    const hangar = hangarWith();
    const sector = (saved) =>
      resolveQuickLaunch(saved, now(hangar, records)).sector;
    expect(
      sector({ mode: 'campaign', sector: 'salvage-lanes', won: true })
    ).toBe('prime-gate');
    expect(
      sector({ mode: 'campaign', sector: 'salvage-lanes', won: false })
    ).toBe('salvage-lanes');
    const all = recordsWith({
      sectorsWon: SECTORS.map(({ id }) => id),
      bestLayer: 40,
    });
    expect(
      resolveQuickLaunch(
        { mode: 'campaign', sector: 'dense-core', won: true },
        now(hangar, all)
      ).sector
    ).toBe('dense-core');
  });

  it('falls back to the nearest valid choice and says so: a locked sector, a hull this pilot does not own, Boss Rush locked', () => {
    const records = recordsWith({ sectorsWon: ['debris-wake'], bestLayer: 2 });
    const quick = resolveQuickLaunch(
      { mode: 'campaign', sector: 'dense-core' },
      { ...now(hangarWith(), records), hull: 'bastion' }
    );
    expect(quick.sector).toBe('salvage-lanes');
    expect(quick.hull).toBe('default-hull');
    expect(quick.notes).toEqual([
      'II-C Resonance Chamber is locked: I-B Salvage Lanes',
      'Bastion is locked: Interceptor',
    ]);

    const rush = resolveQuickLaunch(
      { mode: 'bossrush' },
      { ...now(hangarWith(), records), preset: 'pilot' }
    );
    expect(rush.mode).toBe('descent');
    expect(rush.difficulty).toBe('pilot');
    expect(rush.notes).toEqual(['Boss Rush is locked: Descent instead']);
  });

  it("flies today's Daily Field at its own preset, and reads a hand-edited save as nothing", () => {
    const records = recordsWith();
    const hangar = hangarWith();
    const quick = resolveQuickLaunch(
      { mode: 'daily' },
      { ...now(hangar, records), preset: 'warden' }
    );
    expect(quick.date).toBe(TODAY);
    expect(destinationText(quick, records)).toBe('Daily Field · 28 Nov');
    const { forcedDifficulty } = runModeFor({ daily: true });
    expect(loadoutText(quick, hangar, forcedDifficulty)).toBe(
      'Interceptor · Veteran'
    );
    localStorage.setItem(
      LAUNCH_STORAGE_KEY,
      JSON.stringify({ mode: 'constructor', sector: 7, won: 'yes' })
    );
    expect(loadLastLaunch()).toEqual({ mode: null, sector: null, won: false });
  });

  it('offers exactly the presets and the open rungs', () => {
    expect(difficultyChoices(0)).toEqual(['pilot', 'veteran', 'warden']);
    expect(difficultyChoices(2)).toEqual([
      'pilot',
      'veteran',
      'warden',
      'pressure-1',
      'pressure-2',
    ]);
  });

  it('the difficulty the menu shows is the one the run flies, whatever was picked', () => {
    const stored = {};
    const settings = {
      getSetting: (category, key) => stored[key],
      setSetting: (category, key, value) => (stored[key] = value),
    };
    const difficulty = new DifficultyService({
      settings,
      bootSeed: 1,
      bootSeedSource: 'crypto',
    });
    localStorage.setItem(
      HANGAR_STORAGE_KEY,
      JSON.stringify({ pressure: { open: 2, selected: 0, best: 1 } })
    );
    const hangar = new HangarService({
      eventBus: new EventBus(),
      difficulty,
      achievements: { getEntries: () => [] },
    });
    const deck = new FlightDeck({
      refs: {},
      settings,
      hangar: () => hangar,
      emit() {},
      mode: () => 'campaign',
    });
    const records = recordsWith();
    const picks = difficultyChoices(2);
    // Every pick after every other, a rung after a preset and back.
    for (const pick of [...picks, ...[...picks].reverse(), 'veteran']) {
      deck.chooseDifficulty(pick);
      const quick = resolveQuickLaunch(null, {
        ...now(hangar, records),
        preset: deck.preset(),
      });
      difficulty.beginRun();
      expect(difficulty.getDifficulty()).toBe(pick);
      expect(deck.chosen()).toBe(pick);
      expect(quick.difficulty).toBe(pick);
    }
  });

  it("names the Seal and the Flight School card from the pilot's Hangar, once owned", () => {
    const hangar = hangarWith({
      owned: { 'seal-1': true, 'flight-school': true },
      sealed: ['multishot'],
      startingCard: null,
    });
    const quick = { hull: 'default-hull', difficulty: 'pilot' };
    expect(loadoutText(quick, hangar)).toBe(
      'Interceptor · Pilot · Seal Multishot · Flight School none'
    );
    expect(loadoutText(quick, hangarWith())).toBe('Interceptor · Pilot');
  });

  it("reads a run's mode as the menu's: a sector, today's field, the Wardens, else the Descent", () => {
    const modes = [
      runModeFor({ sector: 'dense-core' }),
      runModeFor({ daily: true }),
      runModeFor({ bossRush: true }),
      runModeFor({}),
    ];
    expect(modes.map(menuModeOfRun)).toEqual([
      'campaign',
      'daily',
      'bossrush',
      'descent',
    ]);
  });
});
