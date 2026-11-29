import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const SRC = new URL('../../src/', import.meta.url);
const read = (path) => readFileSync(new URL(path, SRC), 'utf8');
const html = read('index.html');

// A stylesheet from another host blocked the page until it arrived: a slow or
// stalled font service held the game at "Initializing... 0%" (outside audit,
// 19/11). The fonts now ship with the game (src/fonts/), and the published
// page's policy (vite.config.js) refuses fonts from anywhere else.
describe('index.html and the game CSS', () => {
  it("ask Google's font servers for nothing", () => {
    const css = readdirSync(SRC, { recursive: true }).filter(
      (path) => path.endsWith('.css') && !path.startsWith('exported-assets')
    );
    expect(css.length).toBeGreaterThan(0);
    for (const [name, text] of [
      ['index.html', html],
      ...css.map((path) => [path, read(path)]),
    ]) {
      expect(text, name).not.toMatch(/fonts\.(googleapis|gstatic)\.com/);
    }
  });

  // The published page allows no inline script; the dev server has no policy,
  // so an inline one would only break on the site.
  it('carries no inline script or inline event handler', () => {
    const scripts = html.match(/<script\b[^>]*>/g) ?? [];
    for (const tag of scripts) expect(tag).toMatch(/\bsrc="/);
    const tags = html.replace(/<!--[\s\S]*?-->/g, '').match(/<[a-z][^>]*>/gi);
    for (const tag of tags) expect(tag).not.toMatch(/\son[a-z]+\s*=/i);
  });
});
