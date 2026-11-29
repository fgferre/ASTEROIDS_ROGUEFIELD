import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { installDomStubs } from '../../__helpers__/domStubs.js';
import {
  GamepadMenuNav,
  pickFocusTarget,
} from '../../../src/modules/ui/gamepadNav.js';
import { inputLayers } from '../../../src/modules/input/inputLayers.js';
import { SCREENS } from '../../../src/services/session/runHolds.js';

const rect = (left, top, width = 100, height = 40) => ({
  left,
  top,
  width,
  height,
});

// A 2×2 menu grid with a wide button under it.
const GRID = [
  rect(0, 0),
  rect(120, 0),
  rect(0, 60),
  rect(120, 60),
  rect(0, 120, 220),
];

describe('gamepad focus navigation', () => {
  it('moves along the rows and columns of a grid with the d-pad', () => {
    expect(pickFocusTarget(GRID[0], GRID, 'right')).toBe(1);
    expect(pickFocusTarget(GRID[0], GRID, 'down')).toBe(2);
    expect(pickFocusTarget(GRID[3], GRID, 'up')).toBe(1);
    expect(pickFocusTarget(GRID[3], GRID, 'left')).toBe(2);
    expect(pickFocusTarget(GRID[3], GRID, 'down')).toBe(4);
  });

  it('stays put at an edge and starts on the first control without focus', () => {
    expect(pickFocusTarget(GRID[0], GRID, 'up')).toBe(-1);
    expect(pickFocusTarget(GRID[1], GRID, 'right')).toBe(-1);
    expect(pickFocusTarget(null, GRID, 'down')).toBe(0);
    expect(pickFocusTarget(null, [], 'down')).toBe(-1);
  });

  it('goes down from a small tab to the wide row under it, not a nearer-centred field', () => {
    const tab = rect(32, 100, 68, 36);
    const row = rect(32, 185, 824, 38);
    const field = rect(32, 391, 176, 40);
    expect(pickFocusTarget(tab, [field, row], 'down')).toBe(1);
  });
});

describe('GamepadMenuNav', () => {
  let restoreDom;
  beforeEach(() => {
    restoreDom = installDomStubs();
    inputLayers.install(null); // nothing open: the menu
  });
  afterEach(() => restoreDom());

  // The menu screen with the GRID buttons; focus() and click() are recorded.
  function menuWithButtons() {
    const clicks = [];
    const buttons = GRID.map((box, index) => ({
      index,
      getBoundingClientRect: () => box,
      getClientRects: () => [box],
      contains: () => false,
      focus() {
        document.activeElement = this;
      },
      click: () => clicks.push(index),
    }));
    const screen = {
      classList: { contains: () => false },
      contains: (element) => buttons.includes(element),
      querySelectorAll: () => buttons,
    };
    document.getElementById = (id) => (id === 'menu-screen' ? screen : null);
    const ui = new GamepadMenuNav({
      settingsPanel: { capturing: false },
      hudEditor: { isOpen: false },
      mainMenu: { step: 'home', shortWindow: () => false },
    });
    return { ui, clicks };
  }

  it('moves the focus with the d-pad and activates it with A', () => {
    const { ui, clicks } = menuWithButtons();
    ui.handle('down');
    expect(document.activeElement.index).toBe(0);
    ui.handle('right');
    ui.handle('down');
    expect(document.activeElement.index).toBe(3);
    ui.handle('confirm');
    expect(clicks).toEqual([3]);
  });

  // The screen on top of the input layer stack, `element` shown.
  const layer = (name) => ({
    name,
    passes: [],
    element: { classList: { contains: () => false } },
  });

  it('drives the screen on top of the stack, not one left under it', () => {
    inputLayers.push(layer('levelup'));
    inputLayers.push(layer('gameover'));
    const ui = new GamepadMenuNav({});
    expect(ui.screen().id).toBe('gameover');
  });

  it('closes Settings with pad back instead of operating a covered screen', () => {
    const closeSettingsPanel = vi.fn();
    inputLayers.push(layer('levelup'));
    inputLayers.push(layer('settings'));
    const ui = new GamepadMenuNav({
      settingsPanel: { capturing: false, closeSettingsPanel },
    });

    ui.handle('back');

    expect(closeSettingsPanel).toHaveBeenCalledOnce();
  });

  // The menu screen showing, with `active` focused in it.
  function menuNav(active, ui = {}) {
    const menu = {
      id: 'menu-screen',
      classList: { contains: () => false },
      contains: (element) => element === active,
      querySelectorAll: () => [],
    };
    document.getElementById = (id) => (id === 'menu-screen' ? menu : null);
    document.activeElement = active;
    return new GamepadMenuNav({
      settingsPanel: { capturing: false },
      hudEditor: { isOpen: false },
      mainMenu: { step: 'home', shortWindow: () => false },
      ...ui,
    });
  }

  it('changes a list only after A, and leaves it with B', () => {
    const changes = [];
    const classes = new Set();
    const select = {
      tagName: 'SELECT',
      isConnected: true,
      options: ['pilot', 'veteran', 'warden'],
      selectedIndex: 1,
      classList: {
        add: (c) => classes.add(c),
        remove: (c) => classes.delete(c),
      },
      dispatchEvent: (event) => changes.push(event.type),
      getBoundingClientRect: () => rect(0, 0),
    };
    const ui = menuNav(select);

    ui.handle('right');
    expect(select.selectedIndex).toBe(1);

    ui.handle('confirm');
    expect(classes.has('is-pad-editing')).toBe(true);
    ui.handle('right');
    expect(select.selectedIndex).toBe(2);
    expect(changes).toEqual(['change']);

    ui.handle('back');
    expect(classes.has('is-pad-editing')).toBe(false);
    expect(ui.editing).toBeNull();
  });

  it('takes the menu back to the title with B', () => {
    const emit = vi.fn();
    const ui = menuNav(null, { eventBus: { emit } });
    ui.handle('back');
    expect(emit).toHaveBeenCalledWith('gamepad-menu-back');
  });

  it("goes back one menu step with B from the menu's later steps", () => {
    const emit = vi.fn();
    for (const step of ['dest', 'deck', 'seal', 'school']) {
      const back = vi.fn();
      menuNav(null, {
        eventBus: { emit },
        mainMenu: { step, back, shortWindow: () => false },
      }).handle('back');
      expect(back).toHaveBeenCalledOnce();
    }
    expect(emit).not.toHaveBeenCalled();
  });

  it('leaves the menu alone while the remote link covers it', () => {
    const emit = vi.fn();
    const ui = menuNav(null, { eventBus: { emit } });
    document.getElementById('menu-screen').inert = true; // remoteLink.js
    ui.handle('back');
    expect(emit).not.toHaveBeenCalled();
  });

  it('gives up waiting for a key with B', () => {
    const cancelBindingCapture = vi.fn();
    const ui = menuNav(null, {
      settingsPanel: {
        capturing: true,
        captureDevice: 'keyboard',
        cancelBindingCapture,
      },
    });
    ui.handle('back');
    expect(cancelBindingCapture).toHaveBeenCalledOnce();
  });
});

describe('a screen with pages, from its row alone', () => {
  let restoreDom;
  beforeEach(() => {
    restoreDom = installDomStubs();
    inputLayers.install(null);
    // A three-page screen, as the menu could be declared (runHolds.js).
    SCREENS.pages = {
      step: (ui) => ui.page,
      steps: {
        modes: {
          back: ['Title', (ui) => ui.went.push('title')],
          tabs: ['Mode', (ui, step) => void ui.went.push(`mode ${step}`)],
        },
        loadout: { back: ['Modes', (ui) => (ui.page = 'modes')] },
        launch: {
          back: ['Loadout', (ui) => (ui.page = 'loadout')],
          press: 'Launch',
        },
      },
    };
  });
  afterEach(() => {
    delete SCREENS.pages;
    restoreDom();
  });

  it("names the page's buttons and goes back page by page", () => {
    const strip = { dataset: {}, hidden: false, innerHTML: '' };
    document.createElement = () => strip;
    document.body = { dataset: { inputDevice: 'gamepad' }, appendChild() {} };
    inputLayers.push({
      name: 'pages',
      passes: [],
      element: {
        classList: { contains: () => false },
        querySelectorAll: () => [],
      },
    });
    const ui = {
      page: 'launch',
      went: [],
      settingsPanel: { capturing: false },
    };
    const nav = new GamepadMenuNav(ui);
    const labels = () =>
      [...strip.innerHTML.matchAll(/<\/i>([^<]+)<\/span>/g)].map((m) => m[1]);

    nav.refreshHints();
    expect(labels()).toEqual(['Launch', 'Loadout', 'Point', 'Scroll']);
    nav.handle('back');
    expect(ui.page).toBe('loadout');
    expect(labels()).toEqual(['Select', 'Modes', 'Point', 'Scroll']);
    nav.handle('tabNext'); // no tabs on this page
    nav.handle('back');
    expect(labels()).toEqual(['Select', 'Title', 'Mode', 'Point', 'Scroll']);
    nav.handle('tabNext');
    nav.handle('back');
    expect(ui.went).toEqual(['mode 1', 'title']);
  });
});
