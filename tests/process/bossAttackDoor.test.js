// A boss's or a Herald's attacks and warnings go out through one door,
// src/modules/enemies/boss/attackCue.js, which checks each move has a sound
// or a reasoned silence in its content file (src/content/bosses `cues`): an
// emit by hand in a boss's code would ship a move nobody checked. Ordinary
// enemies (behaviors/, components/) emit theirs themselves.

import { describe, expect, it } from 'vitest';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const DOOR = 'src/modules/enemies/boss/attackCue.js';
const BOSS_CODE = [
  'src/modules/enemies/types/BossEnemy.js',
  'src/modules/enemies/types/Herald.js',
  ...['src/modules/enemies/types/bosses', 'src/modules/enemies/boss'].flatMap(
    (dir) => readdirSync(dir).map((name) => join(dir, name))
  ),
].filter((file) => file !== DOOR);
const HAND_EMIT =
  /\bemit(?:\?\.)?\(\s*['"`](boss-attack-started|boss-telegraph|enemy-fired)['"`]/g;

describe('the boss attack door', () => {
  it('no boss code emits an attack or a warning by hand', () => {
    const byHand = BOSS_CODE.flatMap((file) =>
      [...readFileSync(file, 'utf8').matchAll(HAND_EMIT)].map(
        ([, event]) =>
          `${file}: '${event}' (use announceAttack, setTelegraph, emitBossProjectile or emitAttack)`
      )
    );
    expect(byHand).toEqual([]);
  });
});
