// A boss is one key (audit 10, 28/11): its id is the name of its content file
// (src/content/bosses/<id>.js), of its behaviour class
// (src/modules/enemies/types/bosses/<id>.js) and of its 3D view
// (src/modules/render3d/enemies/sentinels/<id>.js); the game finds the three
// by that name, so adding a boss touches no list. Outside those three files,
// a boss id may be written by hand only in the places listed below: other
// content that names a boss (a sector, a stage, the story's lines, the sounds
// keyed by boss), the shared files of the three Wardens and the Heralds, and
// spellings that are not a boss at all. Read: the id in quotes (also as
// 'boss-<id>' or 'herald-<id>'), as an unquoted key starting a line, in an
// import path ending in /<id>.js, and the speaker's name in capitals
// ('KILN ENGINE'). Comment lines are not read.

import { readdirSync, readFileSync } from 'node:fs';
import { basename, join } from 'node:path';
import { describe, expect, it } from 'vitest';

const files = (dir) =>
  readdirSync(dir, { withFileTypes: true }).flatMap((entry) =>
    entry.isDirectory()
      ? files(join(dir, entry.name))
      : entry.name.endsWith('.js')
        ? [join(dir, entry.name)]
        : []
  );

const ANY = '*';
// Where a boss id may be written outside its own files: a file or a folder
// (ending in /), the ids (ANY: every boss, for content keyed by boss), why.
const ALLOWED = [
  ['src/content/sectors/', ANY, 'a sector names its end boss and its Herald'],
  ['src/content/stages/', ANY, 'a stage names the Herald it brings'],
  ['src/data/story.js', ANY, "the story's speakers, one-liners and lines"],
  ['src/data/audio/samples.js', ANY, "a boss's signature sound"],
  ['src/data/audio/stingers.js', ANY, "a speaker's voice, by speaker name"],
  [
    'src/data/enemies/boss.js',
    ['prime', 'choir', 'null'],
    "which Warden ends which layer, Prime's shared config and factory key",
  ],
  [
    'src/services/AchievementService.js',
    ['prime', 'choir', 'null'],
    'the achievement for each Warden',
  ],
  [
    'src/data/audio/eventCues.js',
    ['prime', 'null', 'sovereign'],
    "Prime's charge, the Null's ring opening with it, the Sovereign's cone (the Quarry Maw shares its telegraph): their sound cues",
  ],
  [
    'src/modules/enemies/types/BossEnemy.js',
    ['prime'],
    "Prime's class is the base every boss extends",
  ],
  [
    'src/modules/enemies/systems/EnemySnapshots.js',
    ['prime'],
    'a snapshot without a kind is Prime',
  ],
  [
    'src/data/codex.js',
    ['prime', 'dust'],
    'a boss or Herald without a kind is Prime or Dust',
  ],
  [
    'src/modules/render3d/enemies/wardens.js',
    ['choir', 'null'],
    "the three Wardens' views share one file",
  ],
  [
    'src/modules/enemies/types/Herald.js',
    ['dust', 'heat', 'silence'],
    'the Heralds share one class, branched by kind',
  ],
  [
    'src/modules/render3d/enemies/heralds.js',
    ['dust', 'heat', 'silence'],
    "the Heralds' views share one file",
  ],
  [
    'src/modules/render3d/enemies/heraldDust.js',
    ['dust'],
    "the Herald of Dust's view",
  ],
  [
    'src/modules/audio/sfx/machines.js',
    ['dust', 'heat', 'silence'],
    "the Heralds' sounds, by kind",
  ],
  [
    'src/modules/render3d/enemyMirror.js',
    ['dust', 'heat', 'silence', 'sovereign'],
    "the Heralds' views by kind; Sovereign's view is kept whole for the ending",
  ],
  [
    'src/modules/render3d/endingScene.js',
    ['sovereign'],
    "the ending begins with Sovereign's fall",
  ],
  [
    'src/modules/ui/transmissions.js',
    ['sovereign'],
    "the ending plays Sovereign's last transmission",
  ],
  [
    'src/bootstrap/botPilot.js',
    ['interdictor'],
    "the playtest pilot reads the Interdictor's cage",
  ],
  [
    'src/modules/enemies/types/bosses/interdictor.js',
    ['prism-crown'],
    "the Interdictor's fences reuse the Prism Crown's segment distance",
  ],
  [
    'src/modules/combat/beamForms.js',
    ['prism-crown'],
    "a beam reuses the Prism Crown's segment distance",
  ],
  // Not a boss: the same spelling for something else.
  [
    'src/modules/combat/firePatterns.js',
    ['heat'],
    "a weapon's heat, not the Herald",
  ],
  [
    'src/modules/menu/openingRocks.js',
    ['heat'],
    "a rock's glow, not the Herald",
  ],
  [
    'src/modules/render3d/enemies/rockBreak.js',
    ['heat'],
    "a rock's glow, not the Herald",
  ],
  [
    'src/modules/render3d/enemies/rocks.js',
    ['heat'],
    "a rock's glow, not the Herald",
  ],
  [
    'src/modules/render3d/weaponMirror.js',
    ['heat'],
    "a weapon's heat colour, not the Herald",
  ],
  [
    'src/modules/combat/HitResolution.js',
    ['heat'],
    "a weapon's heat shot, not the Herald",
  ],
  [
    'src/modules/enemies/types/bosses/kiln-engine.js',
    ['heat'],
    "the Kiln's 'boss-heat' damage cause, not the Herald",
  ],
  [
    'src/data/enemies/boss.js',
    ['dust'],
    "the boss's dust effect, not the Herald",
  ],
  [
    'src/data/enemies/boss.js',
    ['sovereign'],
    "the tier 'sovereign', not the boss",
  ],
  ['src/data/codex.js', ['sovereign'], "the tier 'sovereign', not the boss"],
  [
    'src/data/audio/bossCues.js',
    ['choir'],
    "the defeat fanfare's choir voice, not the Warden",
  ],
  [
    'src/modules/render3d/places/wardensReach.js',
    ['dust'],
    "the place's dust material, not the Herald",
  ],
];

const ids = readdirSync('src/content/bosses').map((f) => basename(f, '.js'));
// The folders where a file named <id>.js is that boss's own.
const OWN_FOLDERS = [
  'src/content/bosses/',
  'src/modules/enemies/types/bosses/',
  'src/modules/render3d/enemies/sentinels/',
];
const ownFile = (f, id) =>
  OWN_FOLDERS.some((folder) => f === `${folder}${id}.js`);

const sources = files('src')
  .map((f) => f.replaceAll('\\', '/'))
  .filter((f) => !f.startsWith('src/exported-assets/'))
  .map((f) => ({ f, lines: readFileSync(f, 'utf8').split('\n') }));

const escape = (text) => text.replace(/[-]/g, '\\-');
const spellings = (id) => [
  new RegExp(`['"\`](?:boss-|herald-)?${escape(id)}['"\`]`),
  new RegExp(`^\\s*${escape(id)}\\s*:`),
  new RegExp(`/${escape(id)}\\.js['"]`),
  new RegExp(`['"\`]${id.toUpperCase().replace('-', ' ')}['"\`]`),
];

// Every boss id written outside its own files, as { f, line, id, text }.
const found = sources.flatMap(({ f, lines }) =>
  lines.flatMap((text, i) => {
    if (/^\s*(\/\/|\/\*|\*)/.test(text)) return [];
    const code = text.replace(/\/\/.*$/, '');
    return ids
      .filter((id) => !ownFile(f, id))
      .filter((id) => spellings(id).some((re) => re.test(code)))
      .map((id) => ({ f, line: i + 1, id, text: text.trim() }));
  })
);

const covers = ([place, allowed], { f, id }) =>
  (place.endsWith('/') ? f.startsWith(place) : f === place) &&
  (allowed === ANY || allowed.includes(id));

describe('a boss is named by hand only in its own files', () => {
  it('writes no boss id outside its files and the listed places', () => {
    const offenders = found
      .filter((hit) => !ALLOWED.some((entry) => covers(entry, hit)))
      .map(({ f, line, id, text }) => `${f}:${line}: '${id}': ${text}`);
    expect(
      offenders,
      `A boss id written by hand outside the boss's own files:\n` +
        offenders.map((o) => `  ${o}`).join('\n') +
        `\nRead it from the boss's content file (src/content/bosses/<id>.js, ` +
        `through BOSS_KINDS or the registry), or put the code in a file named ` +
        `<id>.js in the boss's folders; a genuinely other place goes in ALLOWED ` +
        `in this test with its reason.`
    ).toEqual([]);
  });

  it('lists no place that no longer names a boss', () => {
    const stale = ALLOWED.filter(
      (entry) => !found.some((hit) => covers(entry, hit))
    ).map(([place, allowed]) => `${place} ${[allowed].flat().join(', ')}`);
    expect(stale, 'ALLOWED entries that match nothing now').toEqual([]);
  });
});
