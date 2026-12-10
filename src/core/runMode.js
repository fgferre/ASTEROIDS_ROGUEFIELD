// src/core/runMode.js
//
// The kind of run being played, settled once when the run starts
// (GameSessionService.startNewRun): the Descent, the Daily Field, the Boss
// Rush or a sector of the campaign. Whoever kept a copy of bossRush, sector
// or daily asks this object instead (item 8 of the audits, 26/11). Each
// answer is named after the question it settles; where the game answers two
// questions differently, they keep two names even where they agree.
//
// The Daily Field is the Descent with today's seed: it is built from the
// Descent's answers and changes only the ones listed where it is made.
//
// Not here: how a run was launched. The story only from the campaign map's
// launch button, the journey only from the map or the victory's Next
// Sector, New Mission keeping the last mode, an armed replay winning over
// the mode picked: those are rules of the launch (runCinematics.js,
// menuButtons.js, GameSessionService.startNewRun).

import { RUN_FINAL_LAYER } from '../data/constants/gameplay.js';
import { biomeForLayer } from '../data/biomes.js';
import { DAILY_DIFFICULTY } from '../data/difficulty.js';
import {
  BOSS_RUSH_LAYERS,
  bossRushDirectorFor,
  bossRushStage,
  directorFor,
  nextBossRushLayer,
} from '../data/layers.js';
import { localLayer, sectorById, sectorStage } from '../data/sectors.js';

const DESCENT = Object.freeze({
  kind: 'descent',
  /** The campaign sector played (src/data/sectors.js), or null. */
  sector: null,
  /** The run's first layer. */
  firstLayer: 1,
  /** Levels taken before the first layer (a late sector's head start). */
  headStart: 0,
  /** The layer whose Warden wins the run. */
  lastLayer: RUN_FINAL_LAYER,
  /** The layer that follows `layer` (0 before the first). */
  nextLayer: (layer) => Math.max(layer + 1, 1),
  /**
   * `layer`'s plan before the difficulty scales it: a sector's own stage, else
   * the table's (past it, endless modifiers rolled from `seed`).
   */
  layerPlan: (layer, seed) => directorFor(layer, seed),
  /** After `layer`, the Warden a breather leads to, or none. */
  breatherTo: () => null,
  /** `layer`'s Boss Rush stage (1 to 3), or 0. */
  rushStage: () => 0,
  /** `layer` is past the last Warden, in the Deep Field. */
  deepFieldAt: (layer) => layer > RUN_FINAL_LAYER,
  /** The layer number the HUD shows for `layer` (a sector counts its own). */
  shownLayer: (layer) => layer,
  /** The layer banner's title over every layer, or null for "LAYER n". */
  layerBannerTitle: null,
  /** The warning before a Warden shows the Boss Rush's banner. */
  warningShowsRushBanner: false,
  /** The voices are readied layer by layer, not all at the start. */
  voicesByLayer: true,
  /**
   * The layers whose lines a run readies from `layer`: a Descent's to the end
   * of its chapter and one layer on, a sector's or a Boss Rush's all of them.
   */
  voiceLayers: (layer) => {
    const last = Math.max(layer, biomeForLayer(layer).layers[1]) + 1;
    return Array.from({ length: last - layer + 1 }, (_, i) => layer + i);
  },
  /** A Warden before the last one gives a card pick. */
  wardensGivePicks: false,
  /** The run is scored by the Wardens it kills (record, Salvage). */
  scoredByWardens: false,
  /** Won, the run can go on past its last Warden (the Deep Field). */
  goesOnAfterVictory: true,
  /** Each layer start and the run's end write the deepest-layer record. */
  writesLayerRecord: true,
  /** Each layer start writes the Boss Rush stage, a clear its time. */
  writesRushRecord: false,
  /** A clear writes the sector won and its time. */
  writesSectorRecord: false,
  /** The run flies today's seed. */
  usesTodaysSeed: false,
  /** The preset every run of this kind flies, whatever was chosen, or null. */
  forcedDifficulty: null,
  /** Its layers count for the layer medals (First Light, Deep Field). */
  layersCountForMedals: true,
  /** A win counts as the First Victory (the medal opens the Pressure ladder). */
  winCountsAsFirstVictory: true,
  /** A win counts for the challenge medals (Null and Void, Cursed Run, Iron Escort). */
  winCountsForChallengeMedals: true,
  /** A won run counts on the Hangar's Pressure ladder. */
  winClimbsPressure: true,
  /** The run's end writes today's Daily Field record. */
  writesTodaysRecord: false,
  /**
   * The run's field (src/core/field.js: width, height, edges), or null for
   * today's 800×600 with wrap. Set at the start in GameSessionService.
   */
  field: null,
  /** The mode a recording of the run keeps (src/core/replay.js). */
  replayMode: 'normal',
  /** Where the remote link into the run says it goes. */
  linkPlace: 'THE DESCENT',
});

const DAILY = Object.freeze({
  ...DESCENT,
  kind: 'daily',
  usesTodaysSeed: true,
  forcedDifficulty: DAILY_DIFFICULTY,
  writesTodaysRecord: true,
  replayMode: 'daily',
  linkPlace: 'DAILY FIELD',
});

const BOSS_RUSH = Object.freeze({
  ...DESCENT,
  kind: 'bossRush',
  firstLayer: BOSS_RUSH_LAYERS[0],
  nextLayer: (layer) => nextBossRushLayer(layer),
  layerPlan: (layer) => bossRushDirectorFor(layer),
  breatherTo: (layer) => nextBossRushLayer(layer),
  rushStage: (layer) => bossRushStage(layer),
  layerBannerTitle: 'BOSS RUSH',
  warningShowsRushBanner: true,
  voicesByLayer: false,
  voiceLayers: () => BOSS_RUSH_LAYERS,
  wardensGivePicks: true,
  scoredByWardens: true,
  goesOnAfterVictory: false,
  writesLayerRecord: false,
  writesRushRecord: true,
  layersCountForMedals: false,
  winCountsAsFirstVictory: false,
  winClimbsPressure: false,
  replayMode: 'bossRush',
  linkPlace: 'BOSS RUSH',
});

function sectorMode(sector) {
  return Object.freeze({
    ...DESCENT,
    kind: 'sector',
    sector,
    firstLayer: sector.layers[0],
    headStart: sector.headStart ?? 0,
    lastLayer: sector.layers[1],
    nextLayer: (layer) => Math.max(layer + 1, sector.layers[0]),
    layerPlan: (layer, seed) =>
      sectorStage(sector, layer) ?? directorFor(layer, seed),
    deepFieldAt: () => false,
    shownLayer: (layer) => Math.max(1, localLayer(sector, layer)),
    voicesByLayer: false,
    voiceLayers: () => {
      const [first, last] = sector.layers;
      return Array.from({ length: last - first + 1 }, (_, i) => first + i);
    },
    goesOnAfterVictory: false,
    writesLayerRecord: false,
    writesSectorRecord: true,
    winCountsForChallengeMedals: false,
    linkPlace: sector.name ?? '',
  });
}

/**
 * The mode a run starts in. `sector` (an id) starts that sector, never daily
 * nor Boss Rush; `bossRush` and `daily` true pick those. Left undefined, each
 * keeps what `previous` had (New Mission), except that a sector is dropped
 * once `daily` or `bossRush` is given (a mode picked without a sector).
 * `field` is the run's own field, never kept from `previous`: only what
 * starts the run knows it (a recording's, the dev address's); none is
 * today's.
 */
export function runModeFor(
  { daily, bossRush, sector, field = null } = {},
  previous = DESCENT
) {
  const mode = kindFor({ daily, bossRush, sector }, previous);
  return field
    ? Object.freeze({ ...mode, field: Object.freeze({ ...field }) })
    : mode;
}

function kindFor({ daily, bossRush, sector }, previous) {
  const picked =
    sector !== undefined || daily !== undefined || bossRush !== undefined;
  const place = picked ? sectorById(sector ?? null) : previous.sector;
  if (place) return sectorMode(place);
  if (bossRush ?? previous.kind === 'bossRush') return BOSS_RUSH;
  if (daily ?? previous.kind === 'daily') return DAILY;
  return DESCENT;
}

/** The options that start the run a recording kept (its `replayMode`). */
export function replayModeOptions(replayMode) {
  return { daily: replayMode === 'daily', bossRush: replayMode === 'bossRush' };
}

/** The mode before any run is played. */
export const FIRST_RUN_MODE = DESCENT;
