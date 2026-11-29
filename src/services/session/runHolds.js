// src/services/session/runHolds.js
//
// What holds the game, in one table: each holder below says what it holds.
// `sim`: the run waits, paused the player's way (the pause screen under it,
// the music muffled: SessionState.syncPause); `quiet` with it: held without
// any of that (a cinematic's opening); `scene`: the story scenes' clock
// (core/sceneClock.js) stops under it while a scene is on, an `isScene`
// holder; `keepsPause`: the pause key does not resume the run under it;
// `overlay`: a card screen over the run's HUD, which holds the run by being
// its screen (GameSessionService.isRunning wants 'playing'), not by a hold.
//
// To add a screen or overlay that holds the game:
// 1. Its input layer has a `name` (its screen's id) and is pushed when it
//    opens and removed when it closes, as every screen's is
//    (input/inputLayers.js): the stack holds and releases it here.
// 2. Add its name to HOLDERS with what it holds. Nothing else: no pause to
//    toggle, nothing to undo when it closes, no other screen to tell. Two
//    holders at once each hold on their own; the run goes on when the last
//    one lets go. A screen that opens in another's place pushes its layer
//    before the other closes (NotSavedNotice.open), or the other closes
//    keeping its hold (`inputLayers.remove(layer, { keepHold: true })`, as
//    Settings does for the HUD editor), so the run does not resume between.
// 3. A holder that is not a screen (the pause key, the cinematics) calls
//    runHolds.hold(name) and runHolds.release(name) with its name from here.

import { sceneClock } from '../../core/sceneClock.js';

export const HOLDERS = {
  // The pause key, the pause screen's Resume, a lost focus
  // (GameSessionService.togglePause).
  'player-pause': { sim: true },
  // The run's opening (intro, journey, story: ui/runCinematics.js).
  opening: { sim: true, quiet: true },
  settings: { sim: true, scene: true },
  'not-saved': { sim: true, scene: true },
  // The HUD editor keeps the run paused and asks before it closes.
  'hud-editor': { sim: true, scene: true, keepsPause: true },
  // The scenes on: any cinematic, the end credits rolling.
  cinematic: { isScene: true },
  'end-credits': { isScene: true },
  levelup: { overlay: true },
  chest: { overlay: true },
  flight: { overlay: true },
};

/** The names in HOLDERS with `flag` set. */
export const holdersWith = (flag) =>
  Object.keys(HOLDERS).filter((name) => HOLDERS[name][flag]);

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

  /** `name` holds (a name in HOLDERS; any other holds nothing). */
  hold(name) {
    this.set(name, true);
  }

  release(name) {
    this.set(name, false);
  }

  /** `notify` false: the caller settles the pause itself (SessionState). */
  set(name, on, notify = true) {
    const declared = HOLDERS[name];
    if (!declared || on === this.active.has(name)) return;
    if (on) this.active.add(name);
    else this.active.delete(name);
    this.syncScene();
    if (declared.sim && notify) this.onSimChange();
  }

  any(flag) {
    return [...this.active].some((name) => HOLDERS[name][flag]);
  }

  /** A holder of the run that shows the pause. */
  get announced() {
    return [...this.active].some(
      (name) => HOLDERS[name].sim && !HOLDERS[name].quiet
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
