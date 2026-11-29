// What holds the game is said in one table (services/session/runHolds.js)
// and the pause that shows follows it in one place, the session state
// (services/session/sessionState.js), item C8 of the tenth audit (28/11).
// The ways it replaced must not come back: a pause flag set by hand
// (setPaused, `.paused =`), a screen pausing or resuming the run for another
// (holdRun) or holding the player's pause itself, and the session wired to
// a game-state facade after the fact (__attachSessionService, getRawState).

import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const files = (dir) =>
  readdirSync(dir, { withFileTypes: true }).flatMap((entry) =>
    entry.isDirectory()
      ? files(join(dir, entry.name))
      : entry.name.endsWith('.js')
        ? [join(dir, entry.name)]
        : []
  );

const HOLD_MECHANISM = [
  'src/services/session/runHolds.js',
  'src/services/session/sessionState.js',
];

const sources = files('src')
  .map((f) => f.replaceAll('\\', '/'))
  .filter((f) => !HOLD_MECHANISM.includes(f))
  .filter((f) => !f.startsWith('src/exported-assets/'))
  .filter((f) => !f.startsWith('src/public/libs/'));

// Every line that matches, as "file:line: text".
const offenders = (pattern) =>
  sources.flatMap((f) =>
    readFileSync(f, 'utf8')
      .split('\n')
      .flatMap((text, i) =>
        pattern.test(text) ? [`${f}:${i + 1}: ${text.trim()}`] : []
      )
  );

describe('one map of what holds the game', () => {
  it('sets no pause flag outside the session state', () => {
    expect(offenders(/\bsetPaused\s*\(|\.(?:is)?[pP]aused\s*=[^=]/)).toEqual(
      []
    );
  });

  it("holds the player's pause only through the session state", () => {
    expect(offenders(/['"`]player-pause['"`]/)).toEqual([]);
  });

  it('has no hold helper a screen calls for another', () => {
    expect(offenders(/\bholdRun\s*\(|\bpauseFlight\s*\(/)).toEqual([]);
  });

  it('has no game-state facade wired to the session after the fact', () => {
    expect(offenders(/__attachSessionService|\bgetRawState\b/)).toEqual([]);
  });
});
