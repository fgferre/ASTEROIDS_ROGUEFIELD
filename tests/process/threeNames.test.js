// The game's three.js object is built from named imports (src/modules/render3d/
// three.js), so the build keeps only what the game uses. A name the game reads
// but the list lacks would be undefined until a rare scene runs, so this scan
// finds every place code reads the library object and checks the names both
// ways: none used is missing, none listed is unused.
//
// How the object reaches code, all found by reading src/ (audit 10): the
// parameter `THREE` (also `this.THREE`, `t.THREE`, `kit.THREE`,
// `r.three.THREE`, and `const { THREE } = x`, all ending in `THREE.Name`), and
// threeUuid.js, which takes it as a parameter called `three`. There is no
// destructuring of its names, no computed access `THREE[x]` and no spreading:
// a new one fails the scan below instead of slipping through. Receivers other
// than those two that read a name the library exports fail too (an alias).

import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import * as core from 'three';
import { describe, expect, it } from 'vitest';
import THREE from '../../src/modules/render3d/three.js';

const files = (dir) =>
  readdirSync(dir, { withFileTypes: true }).flatMap((entry) =>
    entry.isDirectory()
      ? entry.name === 'exported-assets'
        ? []
        : files(join(dir, entry.name))
      : entry.name.endsWith('.js')
        ? [join(dir, entry.name).replaceAll('\\', '/')]
        : []
  );

const DOOR = 'src/modules/render3d/three.js';
const THREE_UUID = 'src/modules/menu/threeUuid.js';
// Read on purpose although the library lacks it: threeUuid.js probes the old
// `THREE.Math` alias.
const PROBED_ABSENT = new Set(['Math']);
// Not the library: the browser's own class that shares a name with one of its.
const NOT_THREE = new Set(['window.AudioContext']);

const code = (text) =>
  text
    .replace(/\/\*[\s\S]*?\*\//g, (m) => m.replace(/[^\n]/g, ' '))
    .split('\n')
    .map((line) => line.replace(/(^|\s)\/\/.*$/, '$1'));

const uses = []; // { at: 'file:line', name }
const oddities = []; // patterns the scan cannot follow
const aliases = []; // another receiver reading a library name
for (const file of files('src').filter((f) => f !== DOOR)) {
  code(readFileSync(file, 'utf8')).forEach((line, i) => {
    const at = `${file}:${i + 1}`;
    // `three` is the library only in threeUuid.js (elsewhere `r.three` is the
    // renderer's own scene holder); names are PascalCase or CONSTANT_CASE.
    const receivers = file === THREE_UUID ? /\b(THREE|three)\./ : /\bTHREE\./;
    for (const m of line.matchAll(
      new RegExp(`${receivers.source}([A-Z][\\w$]*)`, 'g')
    )) {
      uses.push({ at, name: m[m.length - 1] });
    }
    if (/\bTHREE\s*\??\.?\[/.test(line)) oddities.push(`${at}: THREE[...]`);
    if (/\.\.\.\s*THREE\b/.test(line)) oddities.push(`${at}: ...THREE`);
    if (/\}\s*=\s*(?:[\w$.]*\.)?THREE\b/.test(line)) {
      const names = line.match(/\{([^}]*)\}\s*=\s*(?:[\w$.]*\.)?THREE\b/)?.[1];
      if (names !== undefined && !/^\s*$/.test(names)) {
        oddities.push(`${at}: destructures names from THREE`);
      }
    }
    for (const m of line.matchAll(/([\w$]+)\.([A-Z][\w$]*)/g)) {
      const [, receiver, name] = m;
      if (receiver === 'THREE') continue;
      if (receiver === 'three' && file === THREE_UUID) continue;
      if (name in core && !NOT_THREE.has(`${receiver}.${name}`)) {
        aliases.push(`${at}: ${receiver}.${name}`);
      }
    }
  });
}

const provided = Object.keys(THREE);
const used = new Set(uses.map((u) => u.name));

describe("the game's three.js object lists exactly the names the game uses", () => {
  it('finds uses of the library object', () => {
    expect(uses.length).toBeGreaterThan(500);
  });

  it('is read in no way the scan cannot follow', () => {
    expect(oddities).toEqual([]);
    expect(aliases).toEqual([]);
  });

  it('provides every name the game reads', () => {
    const missing = uses
      .filter((u) => !PROBED_ABSENT.has(u.name) && !provided.includes(u.name))
      .map((u) => `${u.at}: THREE.${u.name}`);
    expect(missing).toEqual([]);
  });

  it('provides no name that nothing reads', () => {
    expect(provided.filter((name) => !used.has(name))).toEqual([]);
  });

  it('gives each name a value, from the library or the passes', () => {
    expect(provided.filter((name) => THREE[name] === undefined)).toEqual([]);
    expect(
      provided.filter((name) => !(name in core) && !/Pass|Composer/.test(name))
    ).toEqual([]);
  });

  it('throws in dev on a name it lacks, and answers the probed ones', () => {
    expect(() => THREE.NotAThreeName).toThrow(/THREE\.NotAThreeName/);
    expect(THREE.Math).toBeUndefined();
    expect(new THREE.Mesh() instanceof THREE.Object3D).toBe(true);
    expect(Object.keys({ ...THREE })).toEqual(provided);
  });
});
