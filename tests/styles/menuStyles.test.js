import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

// The menu screens' stylesheets: the main menu's three steps, its sector map,
// the phone layout, and the screens the menu opens (Hangar, Codex & Log,
// Settings, the pilots).
const SHEETS = [
  'menu',
  'menuMission',
  'menuCampaign',
  'menuTouch',
  'hangar',
  'codex',
  'settings',
  'pilotScreen',
];
const read = (sheet) =>
  readFileSync(
    new URL(`../../src/styles/${sheet}.css`, import.meta.url),
    'utf8'
  );

describe('menu stylesheets', () => {
  it('size by their screen, never by the window', () => {
    // These screens are scaled whole (--menu-scale, menu.css), and the zoom
    // multiplies vw and vh: 50vw is 120 % of a 2.4× window. A length that
    // follows the window is a share of the screen, cqw or cqh.
    for (const sheet of SHEETS) {
      expect(read(sheet), sheet).not.toMatch(
        /\d(vw|vh|vmin|vmax|dvh|svh|lvh)\b/
      );
    }
  });

  it('draw no text under 11 px, a phone held sideways included', () => {
    for (const sheet of SHEETS) {
      const sizes = [
        ...read(sheet).matchAll(
          /font-size:\s*(\d+(?:\.\d+)?)px|font:[^;]*?\s(\d+(?:\.\d+)?)px/g
        ),
      ].map((match) => Number(match[1] ?? match[2]));
      expect(
        sizes.filter((px) => px < 11),
        sheet
      ).toEqual([]);
    }
  });
});
