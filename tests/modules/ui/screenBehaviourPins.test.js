// What every screen and overlay does with the pad and on a screen change,
// pinned (item C9 of the tenth audit, 28/11): the hints strip, B, LB/RB, the
// session's screen changes and what a screen change closes. The expected
// values were written from the code before the screens' declaration
// (services/session/runHolds.js) replaced its hand-kept lists, and must not
// change with it. The screens are the input layers' names in src/ and the
// menu under none; nothing here is read from the declaration. The menu has
// three steps since Felipe's pick C (28/11): 'menu' here is its Destination,
// the step with the mode tabs; its first step's B is pinned on its own.

import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { installDomStubs } from '../../__helpers__/domStubs.js';
import { GamepadMenuNav } from '../../../src/modules/ui/gamepadNav.js';
import {
  handleScreenChanged,
  showScreen,
} from '../../../src/modules/ui/screenSwitch.js';
import { inputLayers } from '../../../src/modules/input/inputLayers.js';

const LAYERS = [
  'hangar',
  'codex',
  'settings',
  'credits',
  'changelog',
  'pause',
  'end-credits',
  'levelup',
  'chest',
  'flight',
  'gameover',
  'victory',
  'ending',
  'not-saved',
  'hud-editor',
  'skip-hold',
  'loading',
  'morph',
  'opening',
  'gate',
  'pilots',
];
const SCREENS = ['menu', ...LAYERS];

// Calls on `path` and below, written to `log` as "path(args)"; a call
// returns another recorder, so a returned element's focus() is logged too.
function recorder(log, path) {
  return new Proxy(function () {}, {
    get: (_, prop) =>
      typeof prop === 'symbol' || prop === 'then'
        ? undefined
        : recorder(log, `${path}.${prop}`),
    apply: (_, __, args) => {
      log.push(`${path}(${args.map((a) => JSON.stringify(a)).join(', ')})`);
      return recorder(log, `${path}()`);
    },
  });
}

const node = (log, id) => ({
  id,
  inert: false,
  classList: {
    add: (c) => log.push(`#${id}+${c}`),
    remove: (c) => log.push(`#${id}-${c}`),
    toggle: (c, on) => log.push(`#${id}~${c}=${on}`),
    contains: () => false,
  },
  setAttribute: (k, v) => log.push(`#${id}[${k}=${v}]`),
  contains: () => false,
  querySelectorAll: () => [],
});

// The pad's hints, `[glyphs, label]`, as the strip writes them.
const markup = (items) =>
  items
    .map(
      ([glyphs, label]) =>
        `<span class="pad-hints__item">${glyphs
          .split(' ')
          .map(
            (key) =>
              `<i class="pad-hints__glyph${key.length > 1 ? ' pad-hints__glyph--wide' : ''}">${key}</i>`
          )
          .join('')}${label}</span>`
    )
    .join('');

const STICKS = [
  ['L-Stick', 'Point'],
  ['R-Stick', 'Scroll'],
];
// Each screen's own rows between A and the sticks (before the change).
const OWN = {
  menu: [
    ['B', 'Back'],
    ['LB RB', 'Mode'],
  ],
  hangar: [
    ['B', 'Back'],
    ['LB RB', 'Tab'],
  ],
  codex: [
    ['B', 'Back'],
    ['LB RB', 'Tab'],
  ],
  settings: [
    ['B', 'Back'],
    ['LB RB', 'Section'],
  ],
  credits: [['B', 'Back']],
  changelog: [['B', 'Back']],
  pause: [['B', 'Resume']],
  'end-credits': [['B', 'Continue']],
};
const plainHints = (id) =>
  id === 'end-credits'
    ? [['A', 'Continue'], ...OWN[id]]
    : [['A', 'Select'], ...(OWN[id] ?? []), ...STICKS];

// What B and LB / RB do on each screen (before the change).
const BACK = {
  menu: ['ui.mainMenu.back()'],
  hangar: ['ui.hangarScreen.closeHangar()'],
  codex: ['ui.codexScreen.closeCodex()'],
  settings: ['ui.settingsPanel.closeSettingsPanel()'],
  credits: ['ui.creditsOverlay.closeCreditsOverlay({"restoreFocus":true})'],
  changelog: ['ui.changelogOverlay.closeCreditsOverlay({"restoreFocus":true})'],
  pause: ['ui.eventBus.emit("toggle-pause")'],
  'end-credits': ['ui.runEndScreens.endCredits.finish()'],
};
const TABS = {
  menu: (s) => [
    `ui.mainMenu.cyclePrepTab(${s})`,
    'ui.mainMenu.cyclePrepTab().focus()',
  ],
  hangar: (s) => [`ui.hangarScreen.cycleTab(${s})`],
  codex: (s) => [`ui.codexScreen.cycleTab(${s})`],
  settings: (s) => [`ui.settingsPanel.cycleCategory(${s})`],
};

describe('every screen keeps its pad hints, B and LB/RB', () => {
  let restoreDom;
  let log;
  let strip;
  let ui;

  beforeEach(() => {
    restoreDom = installDomStubs();
    inputLayers.install(null);
    log = [];
    strip = { dataset: {}, hidden: false, innerHTML: '' };
    document.createElement = () => strip;
    document.body = { dataset: { inputDevice: 'gamepad' }, appendChild() {} };
    const menu = node([], 'menu-screen');
    document.getElementById = (id) => (id === 'menu-screen' ? menu : null);
    ui = recorder(log, 'ui');
  });
  afterEach(() => restoreDom());

  // The pad's nav on `id` (a layer pushed, or the menu under none, on its
  // step `menuStep`).
  function navOn(
    id,
    settingsPanel = { capturing: false },
    menuStep = 'dest',
    short = false
  ) {
    if (id !== 'menu') {
      inputLayers.push({ name: id, passes: [], element: node([], id) });
    }
    const nav = new GamepadMenuNav(
      new Proxy(ui, {
        get: (target, prop) =>
          prop === 'settingsPanel'
            ? new Proxy(settingsPanel, {
                get: (t, p) => (p in t ? t[p] : target.settingsPanel[p]),
              })
            : prop === 'mainMenu'
              ? new Proxy(target.mainMenu, {
                  get: (t, p) =>
                    p === 'step'
                      ? menuStep
                      : p === 'shortWindow'
                        ? () => short
                        : t[p],
                })
              : target[prop],
      })
    );
    return nav;
  }

  it("menu's first step: B goes to the title, no LB / RB", () => {
    const nav = navOn('menu', { capturing: false }, 'home');
    nav.refreshHints();
    expect(strip.innerHTML).toBe(
      markup([['A', 'Select'], ['B', 'Title'], ...STICKS])
    );
    nav.handle('back');
    nav.handle('tabNext');
    expect(log).toEqual(['ui.eventBus.emit("gamepad-menu-back")']);
  });

  // A window under 501 px tall has no band for it: the menu's controls
  // carry their own pad glyphs (MainMenu.shortWindow).
  it('menu on a short window: no strip', () => {
    navOn('menu', { capturing: false }, 'dest', true).refreshHints();
    expect(strip.hidden).toBe(true);
  });

  it.each(SCREENS)('%s: the strip with nothing focused', (id) => {
    navOn(id).refreshHints();
    if (id === 'levelup') {
      expect(strip.hidden).toBe(true);
      return;
    }
    expect(strip.hidden).toBe(false);
    expect(strip.dataset.screen).toBe(id);
    expect(strip.innerHTML).toBe(markup(plainHints(id)));
  });

  it.each(SCREENS)('%s: a list or a slider focused', (id) => {
    const nav = navOn(id);
    document.activeElement = { tagName: 'SELECT' };
    nav.refreshHints();
    const own = OWN[id] ?? [];
    const sticks = id === 'end-credits' ? [] : STICKS;
    if (id !== 'levelup') {
      expect(strip.innerHTML).toBe(
        markup([['A', 'Change'], ...own, ...sticks])
      );
    }
    document.activeElement = { tagName: 'INPUT', type: 'range' };
    nav.refreshHints();
    if (id !== 'levelup') {
      expect(strip.innerHTML).toBe(
        markup([['◀ ▶', 'Adjust'], ...plainHints(id)])
      );
    }
  });

  it.each(SCREENS)('%s: editing a list, waiting for a key', (id) => {
    const nav = navOn(id);
    nav.editing = { isConnected: true };
    nav.refreshHints();
    if (id !== 'levelup') {
      expect(strip.innerHTML).toBe(
        markup([
          ['◀ ▶', 'Change'],
          ['A', 'Done'],
        ])
      );
    }
    nav.editing = null;
    const keyboard = navOn(id, {
      capturing: true,
      captureDevice: 'keyboard',
    });
    keyboard.refreshHints();
    if (id !== 'levelup') {
      expect(strip.innerHTML).toBe(markup([['B', 'Cancel']]));
    }
    navOn(id, { capturing: true, captureDevice: 'gamepad' }).refreshHints();
    if (id !== 'levelup') expect(strip.innerHTML).toBe('');
  });

  it.each(SCREENS)('%s: no strip on the keyboard or by touch', (id) => {
    for (const device of ['keyboard', 'touch', undefined]) {
      document.body.dataset.inputDevice = device;
      navOn(id).refreshHints();
      expect(strip.hidden).toBe(true);
    }
  });

  it.each(SCREENS)('%s: B and LB / RB', (id) => {
    const nav = navOn(id);
    nav.handle('back');
    expect(log).toEqual(BACK[id] ?? []);
    log.length = 0;
    nav.handle('tabPrev');
    nav.handle('tabNext');
    expect(log).toEqual(TABS[id] ? [...TABS[id](-1), ...TABS[id](1)] : []);
  });
});

describe('every screen change does what it did', () => {
  let restoreDom;
  let log;
  let ui;

  const PAGE = ['menu', 'settings', 'pause', 'credits', 'changelog', 'codex'];

  beforeEach(() => {
    restoreDom = installDomStubs();
    inputLayers.install(null);
    log = [];
    const nodes = new Map();
    const byId = (id) => {
      if (!nodes.has(id)) nodes.set(id, node(log, id));
      return nodes.get(id);
    };
    document.getElementById = byId;
    document.querySelectorAll = () => PAGE.map((id) => byId(`${id}-screen`));
    document.body = node(log, 'body');
    ui = recorder(log, 'ui');
  });
  afterEach(() => restoreDom());

  // A UISystem whose Settings is closed, or open from `source`.
  function uiWith(source) {
    return new Proxy(ui, {
      get: (target, prop) => {
        if (prop === 'hudEditorIntent') return true;
        if (prop === 'domRefs') {
          return {
            settings: { overlay: document.getElementById('settings-screen') },
          };
        }
        if (prop === 'dependencies') {
          return { 'game-state': target['game-state'] };
        }
        if (prop === 'settingsPanel') {
          return {
            settingsState: { isOpen: Boolean(source) },
            isOpenFrom: (from) => source === from,
            closeSettingsPanel: () => log.push('settings closed'),
          };
        }
        return target[prop];
      },
    });
  }

  const CLOSES = [
    '#pause-screen+hidden',
    '#credits-screen+hidden',
    '#credits-screen[aria-hidden=true]',
    '#body-is-credits-open',
    '#changelog-screen+hidden',
    '#changelog-screen[aria-hidden=true]',
    '#body-is-changelog-open',
    'ui.creditsOverlay.markClosed()',
    'ui.changelogOverlay.markClosed()',
    'ui.codexScreen.closeCodex()',
    'ui.hangarScreen.closeHangar()',
    'ui.runEndScreens.markClosed()',
  ];
  const MENU_SHOWN = ['ui.mainMenu.menuShown()', 'ui.refreshMenuTips()'];
  const hideAll = (keep) =>
    PAGE.filter((id) => `${id}-screen` !== keep).map(
      (id) => `#${id}-screen+hidden`
    );

  it.each([null, 'menu', 'pause'])(
    'a full screen change, Settings open from %s',
    (source) => {
      const keep = source ? 'settings-screen' : null;
      const closeSettings = source === 'menu' ? ['settings closed'] : [];
      const expected = {
        menu: [
          ...hideAll(keep),
          '#game-ui+hidden',
          '#menu-screen-hidden',
          ...CLOSES,
          ...MENU_SHOWN,
          'ui.eventBus.emit("screen-changed", {"screen":"menu"})',
        ],
        playing: [
          ...hideAll(keep),
          '#game-ui+hidden',
          ...closeSettings,
          '#game-ui-hidden',
          ...CLOSES,
          'ui.eventBus.emit("screen-changed", {"screen":"playing"})',
          'ui.game-state.syncPause()',
        ],
        game: [
          ...hideAll(keep),
          '#game-ui+hidden',
          ...closeSettings,
          '#game-ui-hidden',
          ...CLOSES,
          'ui.eventBus.emit("screen-changed", {"screen":"game"})',
        ],
        codex: [
          ...hideAll(keep),
          '#game-ui+hidden',
          ...closeSettings,
          '#codex-screen-hidden',
          ...CLOSES,
          'ui.eventBus.emit("screen-changed", {"screen":"codex"})',
        ],
      };
      for (const [target, calls] of Object.entries(expected)) {
        log.length = 0;
        showScreen(uiWith(source), target);
        expect(log, target).toEqual(calls);
      }
      log.length = 0;
      showScreen(uiWith(source), 'menu', { emitEvent: false });
      expect(log.at(-1)).toBe('ui.refreshMenuTips()');
    }
  );

  // An overlay shown and hidden, emitting or not.
  const OVER_HUD = [
    'pause',
    'levelup',
    'chest',
    'flight',
    'gameover',
    'victory',
  ];
  const CARDS = ['levelup', 'chest', 'flight'];

  it.each(SCREENS)('%s as an overlay', (id) => {
    for (const show of [true, false]) {
      for (const emitEvent of [true, false]) {
        log.length = 0;
        showScreen(uiWith(null), id, { overlay: true, show, emitEvent });
        const expected = [`#${id}-screen~hidden=${!show}`];
        if (show && OVER_HUD.includes(id)) expected.push('#game-ui-hidden');
        if (show && emitEvent && CARDS.includes(id)) {
          expected.push(
            `ui.eventBus.emit("screen-changed", {"screen":"${id}"})`
          );
        }
        expect(log, `${show} ${emitEvent}`).toEqual(expected);
      }
    }
  });

  it.each([...SCREENS, 'playing'])('the session shows %s', (id) => {
    const deferred = new Proxy(ui, {
      get: (target, prop) =>
        prop === 'cinematics'
          ? { deferUntilEpilogueEnds: () => false }
          : target[prop],
    });
    handleScreenChanged(deferred, { screen: id, extra: 1 });
    const overlay = `ui.showScreen("${id}", {"overlay":true,"show":true,"emitEvent":false})`;
    const expected = {
      pause: [overlay],
      levelup: [overlay],
      chest: [overlay],
      flight: [overlay],
      gameover: [
        `ui.runEndScreens.showGameOverScreen({"screen":"gameover","extra":1})`,
      ],
      victory: [
        `ui.runEndScreens.showVictoryScreen({"screen":"victory","extra":1})`,
      ],
    };
    expect(log).toEqual(
      expected[id] ?? [`ui.showScreen("${id}", {"emitEvent":false})`]
    );
  });
});
