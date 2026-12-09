// src/modules/enemies/boss/attackCue.js
//
// The one door a boss or a Herald (src/content/bosses) announces an attack or
// a warning through: 'boss-telegraph', 'boss-attack-started' and its shots'
// 'enemy-fired'. `cue` names the move; its content file says what it sounds
// like under `cues` (a sample, an SFXBus cue, or a silence with its reason),
// and the audio reads it there (src/data/audio/eventCues.js `cueOf`). A move
// its file does not declare throws in dev and tests, so none ships mute
// unnoticed (tests/process/bossAttackDoor.test.js keeps every emit here).

import { IS_DEV } from '../../../core/env.js';
import { getContent } from '../../../content/registry.js';

export function emitAttack(enemy, eventName, cue, fields) {
  const bus = enemy.getEventBus();
  if (!bus?.emit) return;
  if (IS_DEV) {
    const id = enemy.bossKind ?? enemy.heraldKind;
    if (!getContent('bosses', id)?.cues?.[cue]) {
      throw new Error(
        `[boss] '${id}' announces '${cue}' (${eventName}) but src/content/bosses/${id}.js declares no cues['${cue}']: name its sample, or { silent: 'why' }`
      );
    }
  }
  bus.emit(eventName, { enemy, enemyId: enemy.id, ...fields, cue });
}
