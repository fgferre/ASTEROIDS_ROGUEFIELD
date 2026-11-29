// src/services/session/runHolds.js
//
// What holds the game and what each screen is, in one table (SCREENS): a row
// per screen or overlay, by its input layer's name (the menu, under none,
// too), and per holder that is not a screen (the pause key, the opening, the
// cinematics). A row says what it holds and, for a screen, what the pad and
// a screen change do with it (ui/gamepadNav.js, ui/screenSwitch.js read it;
// the closures below get the UISystem, `ui`, and import nothing: this file
// loads in the headless game).
//
// What it holds:
// `sim`: the run waits, paused the player's way (the pause screen under it,
// the music muffled: SessionState.syncPause); `quiet` with it: held without
// any of that (a cinematic's opening); `scene`: the story scenes' clock
// (core/sceneClock.js) stops under it while a scene is on, an `isScene`
// holder; `keepsPause`: the pause key does not resume the run under it;
// `overlay`: a card screen over the run's HUD, which holds the run by being
// its screen (GameSessionService.isRunning wants 'playing'), not by a hold.
//
// What it is, for the pad (the hints strip names A, then B, then LB/RB, then
// the sticks; a screen without a row has A and the sticks, and B and LB/RB
// do nothing):
// `back: [label, (ui) => ...]`: B (the pad's back) and its hint;
// `tabs: [label, (ui, step) => ...]`: LB/RB (`step` -1 or 1) and their hint;
// it may return the control to focus (the menu's mode tab), unless a Launch
// is shown in the screen, which takes the focus;
// `press`: A's hint when not 'Select'; `sticks: false`: no stick hints;
// `hints: false`: no strip at all (the cards name their own buttons), or
// `hints(ui)`: whether the strip shows now;
// `base`: the screen under no layer (the menu);
// `steps` and `step(ui)`: a screen with pages (forward / back); `step(ui)`
// names the page shown and `steps[page]` overrides the fields above for it,
// e.g. a three-page menu: `{ base: true, step: (ui) => ui.mainMenu.page,
// steps: { modes: { back: ['Title', ...], tabs: ['Mode', ...] },
// loadout: { back: ['Modes', (ui) => ui.mainMenu.goTo('modes')] },
// launch: { back: ['Loadout', ...], press: 'Launch' } } }`.
// And for a screen change (ui/screenSwitch.js):
// `overHud`: shown as an overlay, the run's HUD stays under it, and the
// session's screen of that name shows it so (`fromSession(ui, payload)`:
// the session's screen shows another way); `hide: 'node'`: a full screen
// change hides its node, `'overlay'` also its aria-hidden and the page's
// `is-<name>-open`; `close(ui)`: a full screen change closes it (one call
// per function, in the table's order); `shown(ui)`: it was shown.
//
// To add a screen or overlay: its markup (`#<name>-screen`) in index.html,
// its node in ui/domRefs.js, its module (wired in UISystem), and its row here:
// 1. Its input layer has a `name` (its row's name) and is pushed when it
//    opens and removed when it closes, as every screen's is
//    (input/inputLayers.js): the stack holds and releases what its row says.
// 2. Its row says what it holds and what it is, as above. Nothing else: no
//    pause to toggle, nothing to undo when it closes, no other screen to
//    tell, no list in the pad's navigation or the screen switch. Two
//    holders at once each hold on their own; the run goes on when the last
//    one lets go. A screen that opens in another's place pushes its layer
//    before the other closes (NotSavedNotice.open), or the other closes
//    keeping its hold (`inputLayers.remove(layer, { keepHold: true })`, as
//    Settings does for the HUD editor), so the run does not resume between.
// 3. A holder that is not a screen (the pause key, the cinematics) calls
//    runHolds.hold(name) and runHolds.release(name) with its name from here.

import { sceneClock } from '../../core/sceneClock.js';

// The run's end screens close together.
const closeRunEnd = (ui) => ui.runEndScreens.markClosed();

export const SCREENS = {
  // The pause key, the pause screen's Resume, a lost focus
  // (GameSessionService.togglePause).
  'player-pause': { sim: true },
  // The run's opening (intro, journey, story: ui/runCinematics.js).
  opening: { sim: true, quiet: true },
  settings: {
    sim: true,
    scene: true,
    back: ['Back', (ui) => ui.settingsPanel.closeSettingsPanel()],
    tabs: ['Section', (ui, step) => void ui.settingsPanel.cycleCategory(step)],
  },
  'not-saved': { sim: true, scene: true },
  // The HUD editor keeps the run paused and asks before it closes.
  'hud-editor': { sim: true, scene: true, keepsPause: true },
  // The scenes on: any cinematic, the end credits rolling.
  cinematic: { isScene: true },
  'end-credits': {
    isScene: true,
    back: ['Continue', (ui) => ui.runEndScreens.endCredits.finish()],
    press: 'Continue',
    sticks: false,
  },
  levelup: { overlay: true, overHud: true, hints: false },
  chest: { overlay: true, overHud: true },
  flight: { overlay: true, overHud: true },
  // Three steps (ui/MainMenu.js); B from the first goes to the title. The
  // strip sits at the foot of the screen, as on every screen (the approved
  // mock-up); a window too short to spare that band shows none: each step's
  // controls carry their own pad glyphs (A, B, LB and RB).
  menu: {
    base: true,
    hints: (ui) => !ui.mainMenu.shortWindow(),
    step: (ui) => ui.mainMenu.step,
    steps: {
      home: {
        back: ['Title', (ui) => ui.eventBus?.emit?.('gamepad-menu-back')],
      },
      dest: {
        back: ['Back', (ui) => ui.mainMenu.back()],
        tabs: ['Mode', (ui, step) => ui.mainMenu.cyclePrepTab(step)],
      },
      deck: { back: ['Back', (ui) => ui.mainMenu.back()] },
      seal: { back: ['Back', (ui) => ui.mainMenu.back()] },
      school: { back: ['Back', (ui) => ui.mainMenu.back()] },
    },
    shown: (ui) => {
      ui.mainMenu.menuShown();
      ui.refreshMenuTips();
    },
  },
  pause: {
    back: ['Resume', (ui) => ui.eventBus?.emit?.('toggle-pause')],
    overHud: true,
    hide: 'node',
  },
  credits: {
    back: [
      'Back',
      (ui) => ui.creditsOverlay.closeCreditsOverlay({ restoreFocus: true }),
    ],
    hide: 'overlay',
    close: (ui) => ui.creditsOverlay.markClosed(),
  },
  changelog: {
    back: [
      'Back',
      (ui) => ui.changelogOverlay.closeCreditsOverlay({ restoreFocus: true }),
    ],
    hide: 'overlay',
    close: (ui) => ui.changelogOverlay.markClosed(),
  },
  codex: {
    back: ['Back', (ui) => ui.codexScreen.closeCodex()],
    tabs: ['Tab', (ui, step) => void ui.codexScreen.cycleTab(step)],
    close: (ui) => ui.codexScreen.closeCodex(),
  },
  hangar: {
    back: ['Back', (ui) => ui.hangarScreen.closeHangar()],
    tabs: ['Tab', (ui, step) => void ui.hangarScreen.cycleTab(step)],
    close: (ui) => ui.hangarScreen.closeHangar(),
  },
  gameover: {
    overHud: true,
    fromSession: (ui, payload) => ui.runEndScreens.showGameOverScreen(payload),
    close: closeRunEnd,
  },
  victory: {
    overHud: true,
    // After the epilogue, when one plays.
    fromSession: (ui, payload) => {
      const show = () => ui.runEndScreens.showVictoryScreen(payload);
      if (!ui.cinematics.deferUntilEpilogueEnds(show)) show();
    },
    close: closeRunEnd,
  },
  ending: { close: closeRunEnd },
};

/** The row of `name` as shown now: a screen with pages (`steps`), the
 * page's fields over its own. */
export function screenRow(name, ui) {
  const row = SCREENS[name];
  return row?.steps ? { ...row, ...row.steps[row.step(ui)] } : row;
}

/** The names in SCREENS with `flag` set. */
export const holdersWith = (flag) =>
  Object.keys(SCREENS).filter((name) => SCREENS[name][flag]);

class RunHolds {
  constructor() {
    this.active = new Set();
    this.onSimChange = () => {};
  }

  /** Nothing holds (a new session state, the input stack's install);
   * `onSimChange()` hears each holder of `sim` that comes or goes. */
  reset(onSimChange = this.onSimChange) {
    this.active.clear();
    this.onSimChange = onSimChange;
    this.syncScene();
  }

  has(name) {
    return this.active.has(name);
  }

  /** `name` holds what its row in SCREENS says (any other: nothing). */
  hold(name) {
    this.set(name, true);
  }

  release(name) {
    this.set(name, false);
  }

  /** `notify` false: the caller settles the pause itself (SessionState). */
  set(name, on, notify = true) {
    const declared = SCREENS[name];
    if (!declared || on === this.active.has(name)) return;
    if (on) this.active.add(name);
    else this.active.delete(name);
    this.syncScene();
    if (declared.sim && notify) this.onSimChange();
  }

  any(flag) {
    return [...this.active].some((name) => SCREENS[name][flag]);
  }

  /** A holder of the run that shows the pause. */
  get announced() {
    return [...this.active].some(
      (name) => SCREENS[name].sim && !SCREENS[name].quiet
    );
  }

  get quiet() {
    return this.any('quiet');
  }

  get keepsPause() {
    return this.any('keepsPause');
  }

  // The scene clock stops while a scene is on under a holder of scenes.
  syncScene() {
    if (this.any('isScene') && this.any('scene')) sceneClock.pause();
    else sceneClock.resume();
  }
}

/** The one map of holds (the game has one run at a time). */
export const runHolds = new RunHolds();
