// An option of the Settings is its schema field (src/data/settingsSchema.js):
// its grey rule (`inactive`), its preview line (`preview`) and its derived
// preference (`derive`) live there, item of the tenth audit (28/11). The
// settings code around it used to name keys by hand, in a switch of grey
// rules, a chain of preview ifs and two copies of the derived preferences,
// and a new option forgot one of them. This fails, naming the key, when that
// code names a setting key again: a stored value read as `graphics.bloom`, a
// ('graphics', 'bloom') pair, or a `case`/`key ===` on a key; and the files
// that look up previews and grey rules name no key at all. The section
// table's 'category.key' lines are the layout and stay.

import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import SETTINGS_SCHEMA from '../../src/data/settingsSchema.js';

const FILES = [
  'src/modules/SettingsSystem.js',
  'src/modules/ui/SettingsPanel.js',
  'src/modules/ui/settingsPreview.js',
  ...readdirSync('src/modules/ui/settings')
    .filter((name) => name.endsWith('.js'))
    .map((name) => `src/modules/ui/settings/${name}`),
];

// file → key → why that code names it on purpose.
const KEPT = {
  'src/modules/SettingsSystem.js': {
    activateShield:
      'the save migrations move old shield bindings: the stored shape',
  },
  'src/modules/ui/settings/fieldRenderers.js': {
    hudLayout: 'a field type named after its one field (switch on type)',
    hudPresets: 'a field type named after its one field (switch on type)',
  },
  'src/modules/ui/SettingsPanel.js': {
    fullscreen: 'asks the browser for fullscreen: the code that uses it',
  },
};

const CATEGORIES = SETTINGS_SCHEMA.map((category) => category.id).join('|');
const KEYS = SETTINGS_SCHEMA.flatMap((category) =>
  category.fields.map((field) => field.key)
).join('|');

const PER_KEY = [
  // A stored value read by hand: graphics.bloom, gameplay?.hitMarkers.
  new RegExp(String.raw`(?<!['"\w])(?:${CATEGORIES})\??\.(${KEYS})\b`),
  // A (category, key) pair: state.value('graphics', 'bloom').
  new RegExp(String.raw`['"](?:${CATEGORIES})['"]\s*,\s*['"](${KEYS})['"]`),
  // A rule picked by key: case 'graphics.bloom', key === 'bloom'.
  new RegExp(
    String.raw`(?:\bcase\s+|\b(?:key|ref)\s*[!=]==\s*)['"](?:(?:${CATEGORIES})\.)?(${KEYS})['"]`
  ),
];

/** Every key named by hand, as "file: key (line n)". */
function namedKeys() {
  return FILES.flatMap((file) =>
    readFileSync(file, 'utf8')
      .split('\n')
      .flatMap((text, i) => {
        const line = text.trim();
        if (line.startsWith('//') || line.startsWith('*')) return [];
        return PER_KEY.flatMap((pattern) => {
          const key = line.match(pattern)?.[1];
          return key
            ? [{ file, key, at: `${file}: ${key} (line ${i + 1})` }]
            : [];
        });
      })
  );
}

describe('a Settings option is its schema descriptor', () => {
  it('names no setting key by hand in the settings code', () => {
    const offenders = namedKeys()
      .filter(({ file, key }) => !KEPT[file]?.[key])
      .map(({ at }) => at);
    expect(offenders).toEqual([]);
  });

  it('names no key at all where the previews and grey rules are looked up', () => {
    // A key as a quoted name or a property: 'bloom', { bloom: ... }.
    const word = new RegExp(
      String.raw`['"\`](${KEYS})['"\`]|(?<![\w.])(${KEYS})\s*:`
    );
    const offenders = [
      'src/modules/ui/settingsPreview.js',
      'src/modules/ui/settings/settingsGroups.js',
    ].flatMap((file) => {
      const text = readFileSync(file, 'utf8');
      // settingsGroups.js: the section table above is the layout.
      const table = text.indexOf('export function sectionFieldRefs');
      const code = table < 0 ? text : text.slice(table);
      return code
        .split('\n')
        .filter((line) => !/^\s*(\/\/|\*)/.test(line))
        .flatMap((line) => {
          const found = line.match(word);
          return found ? [`${file}: ${found[1] ?? found[2]}`] : [];
        });
    });
    expect(offenders).toEqual([]);
  });

  it('keeps no exception that no longer names its key', () => {
    const named = new Set(namedKeys().map(({ file, key }) => `${file}:${key}`));
    const stale = Object.entries(KEPT).flatMap(([file, keys]) =>
      Object.keys(keys).filter((key) => !named.has(`${file}:${key}`))
    );
    expect(stale).toEqual([]);
  });
});
