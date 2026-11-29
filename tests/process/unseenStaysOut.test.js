// The `unseen` sentences (what changed that no player notices, kept for
// Felipe) never ship to players. The published ones live in
// src/data/changelogUnseen.js, NEXT's in NEXT (src/data/changelog.js): this
// walks every file the page loads, from its module scripts, lazy imports
// included, and fails if one reaches the sentences' file or imports NEXT.

import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { dirname, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildGraph, walk } from '../../scripts/tocados.mjs';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const UNSEEN = 'src/data/changelogUnseen.js';
const CHANGELOG = 'src/data/changelog.js';

const sources = {};
for (const file of walk(resolve(ROOT, 'src'))) {
  if (!file.endsWith('.js')) continue;
  sources[relative(ROOT, file).replace(/\\/g, '/')] = readFileSync(
    file,
    'utf8'
  );
}

// buildGraph gives each file's importers; turned round: each file's imports.
const imports = new Map(Object.keys(sources).map((file) => [file, []]));
for (const [target, importers] of buildGraph(sources)) {
  for (const importer of importers) imports.get(importer).push(target);
}

// The page's module scripts (src/index.html), where the game starts.
const html = readFileSync(resolve(ROOT, 'src/index.html'), 'utf8');
const ENTRIES = [
  ...html.matchAll(/<script type="module" src="(?:\.\/)?([^"]+)"/g),
].map((m) => `src/${m[1]}`);

// Every file the page can load, mapped to the file that first imported it.
function reached() {
  const via = new Map(ENTRIES.map((entry) => [entry, null]));
  const queue = [...ENTRIES];
  while (queue.length) {
    const file = queue.shift();
    for (const target of imports.get(file)) {
      if (via.has(target)) continue;
      via.set(target, file);
      queue.push(target);
    }
  }
  return via;
}

function chain(via, file) {
  const path = [];
  for (let at = file; at; at = via.get(at)) path.unshift(at);
  return path.join(' → ');
}

describe('the unseen sentences stay out of the game', () => {
  it('starts from the page and reaches the changelog players read', () => {
    expect(ENTRIES).toContain('src/app.js');
    expect(reached().has(CHANGELOG)).toBe(true);
  });

  it('never reaches the file of the published ones', () => {
    const via = reached();
    expect(
      via.has(UNSEEN),
      via.has(UNSEEN) &&
        `The game now loads ${UNSEEN}: ${chain(via, UNSEEN)}. Only tools and tests may import it.`
    ).toBe(false);
  });

  it("never imports NEXT, the coming version's list with its unseen ones", () => {
    const via = reached();
    const importsNext = [...via.keys()].filter((file) =>
      [
        ...sources[file].matchAll(
          /import\s*\{([^}]*)\}\s*from\s*['"][^'"]*data\/changelog\.js['"]/g
        ),
      ].some((m) => /\bNEXT\b/.test(m[1]))
    );
    expect(importsNext).toEqual([]);
  });
});
