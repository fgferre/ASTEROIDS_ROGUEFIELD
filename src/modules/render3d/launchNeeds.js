// What a sector of a run can show, as enemy view kinds (enemyMirror.js
// VIEW_KINDS): the warm-up queue (warmUp.js) makes a launch's first ready
// first and finishes it under the launch's transition, and a later one as
// its first layer starts, so a fight shows nothing that is not ready. Read from the same data the run plays: the
// mode's first layers (core/runMode.js), each layer's plan and the roles it
// casts (data/layers.js enemiesFor), its Warden, Sentinel or Herald, and
// whatever those bring with them (a boss's minions, a Sower's mines, a
// Husk's drones: any enemy id named in their content files).

import { listContent, getContent } from '../../content/registry.js';
import { REPLAY_MODES } from '../../core/replay.js';
import { replayModeOptions, runModeFor } from '../../core/runMode.js';
import { biomeForLayer } from '../../data/biomes.js';
import { BOSS_CONFIG } from '../../data/constants/visual.js';
import { bossKindForLayer } from '../../data/enemies/boss.js';
import {
  LAYER_MODIFIERS,
  MODIFIER_FROM,
  enemiesFor,
} from '../../data/layers.js';
import { menuModeOfRun } from '../ui/quickLaunch.js';
import { VIEW_KINDS } from './enemyMirror.js';

const ENEMY_IDS = new Set(listContent('enemies').map(({ id }) => id));

/**
 * The run mode a menu launch flies: `menuMode` 'campaign' (with `sector`),
 * else the run kind the menu names so (ui/quickLaunch.js menuModeOfRun).
 */
export function launchMode(menuMode, sector = null) {
  if (menuMode === 'campaign') return runModeFor({ sector });
  const modes = REPLAY_MODES.map((kind) => runModeFor(replayModeOptions(kind)));
  return modes.find((mode) => menuModeOfRun(mode) === menuMode) ?? modes[0];
}

// The layers of a run's sector from layer `first` on: to the end of a
// campaign sector's range, one Warden of Boss Rush, to the end of a
// Descent's (or a Daily Field's) chapter.
function sectorLayers(mode, first) {
  let last = first;
  if (mode.sector) last = mode.sector.layers[1];
  else if (!mode.rushStage(first)) last = biomeForLayer(first).layers[1];
  return Array.from({ length: last - first + 1 }, (_, i) => first + i);
}

// Every enemy id named anywhere in `value` (a content file).
function namedIds(value, found) {
  if (typeof value === 'string') {
    if (ENEMY_IDS.has(value)) found.add(value);
  } else if (Array.isArray(value)) {
    value.forEach((item) => namedIds(item, found));
  } else if (value && typeof value === 'object') {
    Object.values(value).forEach((item) => namedIds(item, found));
  }
}

/**
 * What run mode `mode`'s sector can show from layer `from` on (its first
 * sector by default): { common, bosses }, view kinds; `common` the rocks
 * and the enemies (most likely first), `bosses` its Wardens, Sentinels and
 * Heralds.
 */
export function sectorKinds(mode, from = mode.firstLayer) {
  const common = new Set(['asteroid']);
  const bosses = new Set();
  const named = new Set();
  sectorLayers(mode, from).forEach((layer) => {
    const plan = mode.layerPlan(layer, 0);
    const castAt = plan.castLayer ?? layer;
    const roles = [
      ...plan.roster.map(({ role }) => role),
      ...plan.surges.flatMap(({ roles: r }) => r),
      ...plan.formations.map(({ role }) => role),
    ];
    // a modifier's own roster (Hunters' Moon), rolled from the run's seed
    if (layer >= MODIFIER_FROM) {
      Object.values(LAYER_MODIFIERS).forEach((m) =>
        roles.push(...(m.roles ?? []))
      );
    }
    roles.forEach((role) => {
      if (role === 'asteroid') return;
      enemiesFor(role, castAt).forEach(({ id }) => common.add(id));
    });
    if (plan.warden) {
      const boss = plan.bossKind ?? bossKindForLayer(layer);
      const view = `boss-${boss}`;
      bosses.add(VIEW_KINDS.includes(view) ? view : 'boss');
      namedIds(getContent('bosses', boss), named);
      // the minions every Warden falls back on (enemies/waves/BossWave.js)
      namedIds(BOSS_CONFIG, named);
    }
    if (plan.herald) {
      bosses.add(`herald-${plan.herald}`);
      namedIds(getContent('bosses', plan.herald), named);
    }
  });
  // what the enemies bring in turn (a Sower's mines), to the end
  common.forEach((id) => namedIds(getContent('enemies', id), named));
  for (let size = -1; size !== named.size; ) {
    size = named.size;
    [...named].forEach((id) => namedIds(getContent('enemies', id), named));
  }
  named.forEach((id) => common.add(id));
  return { common: [...common], bosses: [...bosses] };
}
