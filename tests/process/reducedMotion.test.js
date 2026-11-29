import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

// Reduce Motion names every selector that sets an animation or transition
// (src/styles/reducedMotion.css), so a new one must join the list or it keeps
// moving under the setting; one that goes must leave it.
const SRC = new URL('../../src/', import.meta.url);
const LIST = 'styles/reducedMotion.css';
const PREFIX = ":is(html[data-motion='reduced'], body.motion-reduced) :where(";
// Custom properties the list sets to no time (a time whose element has no
// class to name, such as the ending's fade of the HUD layer's children).
const zeroedTokens = new Set(
  [
    ...readFileSync(new URL(LIST, SRC), 'utf8').matchAll(
      /(--[\w-]+):\s*0m?s;/g
    ),
  ].map(([, name]) => name)
);

const splitTop = (text) => {
  const out = [];
  let depth = 0;
  let current = '';
  for (const ch of text) {
    if (ch === '(' || ch === '[') depth += 1;
    if (ch === ')' || ch === ']') depth -= 1;
    if (ch === ',' && depth === 0) {
      out.push(current.trim());
      current = '';
    } else current += ch;
  }
  if (current.trim()) out.push(current.trim());
  return out;
};

// Every selector, in the CSS files and the JS style strings, whose rule sets
// an animation or transition; a key :is() list as one selector per member.
const motionSelectors = () => {
  const files = readdirSync(SRC, { recursive: true }).filter(
    (path) =>
      /\.(css|js)$/.test(path) &&
      path !== LIST &&
      !path.startsWith('exported-assets') &&
      !path.startsWith('public/libs')
  );
  const found = new Set();
  for (const path of files) {
    let text = readFileSync(new URL(path, SRC), 'utf8');
    if (path.endsWith('.js')) text = text.replace(/\$\{[^{}]*\}/g, '0');
    text = text.replace(/\/\*[\s\S]*?\*\//g, '');
    for (const [, prelude, body] of text.matchAll(/([^{};]*)\{([^{}]*)\}/g)) {
      if (!/(^|[;{\s])(animation|transition)(-[a-z-]+)?\s*:/.test(body)) {
        continue;
      }
      const selectors = prelude
        .split('`')
        .pop()
        .trim()
        .replace(/\s+/g, ' ')
        .replace(/\( /g, '(')
        .replace(/ \)/g, ')');
      if (/^(from|to|[\d.]+%)/.test(selectors)) continue;
      const onlyNone =
        /^\s*(animation|transition)\s*:\s*none(\s*!important)?\s*;?\s*$/.test(
          body
        );
      // Its times all come from a token the list zeroes: covered by the token.
      const motion = body.match(/(animation|transition)[\w-]*\s*:[^;]*/g);
      const untimed = motion
        .join(';')
        .replace(/var\((--[\w-]+)[^)]*\)/g, (whole, name) =>
          zeroedTokens.has(name) ? '' : whole
        );
      if (untimed !== motion.join(';') && !/\d(ms|s)\b|var\(/.test(untimed)) {
        continue;
      }
      for (const selector of splitTop(selectors)) {
        if (selector.endsWith('*') && onlyNone) continue;
        const list = selector.match(/^(.*\s):is\(([^()]*)\)$/);
        if (list) {
          for (const one of splitTop(list[2])) found.add(list[1] + one);
        } else found.add(selector);
      }
    }
  }
  return found;
};

const listed = () => {
  const out = new Set();
  for (const line of readFileSync(new URL(LIST, SRC), 'utf8').split('\n')) {
    if (!line.startsWith(PREFIX)) continue;
    const [, selector, pseudo = '', end] = line
      .slice(PREFIX.length)
      .match(/^(.*)\)(::before|::after)?(,| \{)$/);
    out.add(selector + pseudo);
    if (end === ' {') break; // the list's one rule ends here
  }
  return out;
};

describe('Reduce Motion', () => {
  it('names each selector that sets an animation or transition', () => {
    const needed = motionSelectors();
    const have = listed();
    expect(needed.size).toBeGreaterThan(100);
    expect([...needed].filter((s) => !have.has(s))).toEqual([]);
    expect([...have].filter((s) => !needed.has(s))).toEqual([]);
  });
});
