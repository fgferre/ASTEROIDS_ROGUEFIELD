import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { hasIcon, iconMarkup } from '../../../src/modules/ui/icons.js';
import reference from '../../fixtures/lucide-icon-markup.json';

// The fixture holds what the whole Lucide library (v0.562.0) wrote for each
// icon the game uses, with the attributes each call site gives its <i>.
describe('icons', () => {
  it('writes, for every icon the game uses, the same <svg> as the library', () => {
    const different = reference.filter(
      ({ attrs, svg }) =>
        iconMarkup(attrs.find(([key]) => key === 'data-lucide')[1], attrs) !==
        svg
    );
    expect(reference.length).toBeGreaterThanOrEqual(26);
    expect(different).toEqual([]);
  });

  it('has every icon name written in src/', () => {
    const files = [];
    const walk = (dir) => {
      for (const entry of readdirSync(dir)) {
        const path = join(dir, entry);
        if (entry === 'exported-assets') continue;
        if (statSync(path).isDirectory()) walk(path);
        else if (path.endsWith('.js') || path.endsWith('.html'))
          files.push(path);
      }
    };
    walk('src');
    const names = new Set([
      'arrow-left',
      'arrow-up',
      'arrow-down',
      'arrow-right',
    ]);
    for (const file of files) {
      const text = readFileSync(file, 'utf8');
      for (const m of text.matchAll(/data-lucide="([\w-]+)"/g)) names.add(m[1]);
      for (const m of text.matchAll(/\bicon\('([\w-]+)'\)/g)) names.add(m[1]);
    }
    expect([...names].filter((name) => !hasIcon(name))).toEqual([]);
    expect(names.size).toBeGreaterThanOrEqual(26);
  });
});
