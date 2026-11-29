// What a screen or overlay is, for the pad and for a screen change (its pad
// hints, what B and LB/RB do, how the session shows it, what a change closes),
// is said once, in its row of the one table (services/session/runHolds.js),
// item C9 of the tenth audit (28/11). The pad's navigation (ui/gamepadNav.js)
// and the screen switch (ui/screenSwitch.js) read that row: they must not
// name a screen by hand again, by its id, its `#<id>-screen` node or its
// module on the UISystem, outside the few lines below, each with its reason.

import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { SCREENS } from '../../src/services/session/runHolds.js';

const files = (dir) =>
  readdirSync(dir, { withFileTypes: true }).flatMap((entry) =>
    entry.isDirectory()
      ? files(join(dir, entry.name))
      : entry.name.endsWith('.js')
        ? [join(dir, entry.name)]
        : []
  );

// Every input layer's name in src/ (a screen or overlay, declared or not).
const layerNames = files('src/modules')
  .map((f) => readFileSync(f, 'utf8'))
  .filter((text) => text.includes('inputLayers.push('))
  .flatMap((text) => [...text.matchAll(/\bname: '([a-z-]+)'/g)])
  .map((match) => match[1]);
const ids = [...new Set([...Object.keys(SCREENS), ...layerNames, 'menu'])];

const READERS = [
  'src/modules/ui/gamepadNav.js',
  'src/modules/ui/screenSwitch.js',
];

// A screen's id in quotes, its node's id, or its module on the UISystem.
const quoted = new RegExp(
  `['"\`](?:${ids.join('|')})(?:-screen)?['"\`]|#(?:${ids.join('|')})-screen`
);
const module =
  /\bui\.(?!showScreen\b)(?:\w+Screens?|\w+Overlay|settingsPanel|mainMenu|campaignMap|chestCeremony|flightBriefing)\b/;

// Lines that name a screen on purpose, by the start of their text.
const KEPT = {
  'src/modules/ui/gamepadNav.js': [
    // A binding waiting for its key in Settings takes the pad on any screen.
    'if (ui.settingsPanel.capturing) {',
    "if (action === 'back' && ui.settingsPanel.captureDevice === 'keyboard') {",
    'ui.settingsPanel.cancelBindingCapture();',
  ],
  'src/modules/ui/screenSwitch.js': [
    // Settings is drawn over every screen: open, it stays over a change, and
    // one opened from the menu closes before another screen shows.
    'ui.settingsPanel.settingsState.isOpen && ui.domRefs.settings.overlay;',
    "if (ui.settingsPanel.isOpenFrom('menu') && screenName !== 'menu') {",
    'ui.settingsPanel.closeSettingsPanel();',
    // Back to play: the cards first, then a chest, then a flight briefing.
    'ui.levelUpScreen.resetLevelUpState();',
    "ui.showScreen('levelup', {",
    'if (ui.chestCeremony.queue?.length) {',
    'if (ui.chestCeremony.openNext()) return;',
    'if (ui.flightBriefing.openNext()) return;',
  ],
};

describe('one declaration per screen', () => {
  it('names no screen by hand in the pad navigation or the screen switch', () => {
    const offenders = READERS.flatMap((file) =>
      readFileSync(file, 'utf8')
        .split('\n')
        .flatMap((line, i) => {
          const text = line.trim();
          if (text.startsWith('//') || text.startsWith('*')) return [];
          if (!quoted.test(text) && !module.test(text)) return [];
          if (KEPT[file].some((kept) => text.startsWith(kept))) return [];
          return [`${file}:${i + 1}: ${text}`];
        })
    );
    expect(offenders).toEqual([]);
  });

  it('keeps no exception for a line that is gone', () => {
    const gone = Object.entries(KEPT).flatMap(([file, kept]) => {
      const lines = readFileSync(file, 'utf8')
        .split('\n')
        .map((line) => line.trim());
      return kept
        .filter((text) => !lines.some((line) => line.startsWith(text)))
        .map((text) => `${file}: ${text}`);
    });
    expect(gone).toEqual([]);
  });
});
