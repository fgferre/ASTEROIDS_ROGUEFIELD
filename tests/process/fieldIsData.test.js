// The arena's size and its kind of edge are data (src/core/field.js): a stage
// may declare any field, so no code may assume 800×600 or wrapping (Felipe,
// 30/11: "funcionar independetemente do mapa"). The two fixed constants are
// gone: everything asks the field, the camera's view (core/cameraShot.js
// CAMERA_VIEW) or the HUD's screen size by their own names. This fails on any
// file that brings them back.

import { describe, expect, it } from 'vitest';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const SKIPPED = 'src/exported-assets/';

function sources(dir) {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return sources(path);
    return path.endsWith('.js') ? [relative(ROOT, path)] : [];
  });
}

describe('the field as data', () => {
  it('nothing reads fixed arena constants', () => {
    const readers = sources(join(ROOT, 'src')).filter(
      (file) =>
        !file.startsWith(SKIPPED) &&
        /\bGAME_(WIDTH|HEIGHT)\b/.test(readFileSync(join(ROOT, file), 'utf8'))
    );
    expect(readers).toEqual([]);
  });
});
