// The arena's size and its kind of edge are data (src/core/field.js): a stage
// may declare any field, so no code may assume 800×600 or wrapping (Felipe,
// 30/11: "funcionar independetemente do mapa"). The two fixed constants
// survive only for the 3D renderer, which still reads them until its turn
// (PLAN.md, front 4); everything else asks the field, the camera's view or the
// HUD's screen size by their own names. This fails on any other file that
// reads the constants again.

import { describe, expect, it } from 'vitest';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const DEFINED_IN = 'src/core/GameConstants.js';
const STILL_READS = 'src/modules/render3d/';
const SKIPPED = 'src/exported-assets/';

function sources(dir) {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return sources(path);
    return path.endsWith('.js') ? [relative(ROOT, path)] : [];
  });
}

describe('the field as data', () => {
  it('nothing outside the 3D renderer reads the fixed arena constants', () => {
    const readers = sources(join(ROOT, 'src')).filter(
      (file) =>
        file !== DEFINED_IN &&
        !file.startsWith(STILL_READS) &&
        !file.startsWith(SKIPPED) &&
        /\bGAME_(WIDTH|HEIGHT)\b/.test(readFileSync(join(ROOT, file), 'utf8'))
    );
    expect(readers).toEqual([]);
  });
});
