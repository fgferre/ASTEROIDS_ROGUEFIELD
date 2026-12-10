import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

// The pause keyboard hints in index.html (the menu's left with the flight
// keys' manual, Felipe's pick C, 28/11); styles/pause.css shows the
// data-scheme='classic' items only on Classic hull control.
const html = readFileSync(
  new URL('../../../src/index.html', import.meta.url),
  'utf8'
);
const keyboardLists = [
  ...html.matchAll(
    /<ul\s+class="controls-hints"\s+data-device="keyboard"[\s\S]*?<\/ul>/g
  ),
].map(([list]) => list);
const items = (list, scheme) =>
  [...list.matchAll(/<li([^>]*)>([\s\S]*?)<\/li>/g)]
    .filter(([, attrs]) =>
      scheme === 'modern'
        ? !attrs.includes('data-scheme="classic"')
        : !attrs.includes('data-scheme="modern"')
    )
    .map(([, , body]) =>
      body
        .replace(/<[^>]+>/g, ' ')
        .replace(/\s+/g, ' ')
        .trim()
    );

describe('Keyboard controls hints', () => {
  it('describe the modern scheme, the classic one only behind its flag', () => {
    expect(keyboardLists).toHaveLength(1);
    keyboardLists.forEach((list) => {
      const modern = items(list, 'modern');
      expect(modern).toEqual(
        expect.arrayContaining([
          'WASD move',
          'Shift dash',
          'E shield',
          'Z C strafe',
          'Space + A D strafe',
          'R reroll',
          'B banish',
          'Shooting is automatic',
        ])
      );
      expect(modern.join(' ')).not.toMatch(/turn|thrust/);
      expect(items(list, 'classic')).toEqual(
        expect.arrayContaining([
          'W ↑ thrust',
          'S ↓ brake',
          'A D turn',
          'Space + A D strafe',
        ])
      );
    });
  });
});

describe('Gamepad controls hints', () => {
  it('name the stick scheme per flight mode, LB/RB for the strafe, and RT/LT for dash and shield', () => {
    const lists = [
      ...html.matchAll(
        /<ul\s+class="controls-hints"\s+data-device="gamepad"[\s\S]*?<\/ul>/g
      ),
    ].map(([list]) => list);
    expect(lists).toHaveLength(1);
    lists.forEach((list) => {
      expect(items(list, 'classic')).toEqual(
        expect.arrayContaining([
          'L-Stick ↑ thrust ↓ brake',
          'R-Stick ← → turn',
          'LB ← RB → strafe',
          'RT dash',
          'LT shield',
        ])
      );
      expect(items(list, 'modern')).toEqual(
        expect.arrayContaining([
          'L-Stick move',
          'R-Stick aim',
          'LB ← RB → strafe',
          'RT dash',
          'LT shield',
        ])
      );
      // The hold's line shows only for a pad kept on it (bindingHints.js).
      const shown = list.replace(
        /<li data-pad-strafe="hold" hidden>[\s\S]*?<\/li>/,
        ''
      );
      expect(shown).not.toMatch(/L-Stick<\/kbd> ← → strafe|strafeHold/);
    });
  });
});
