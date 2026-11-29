// src/modules/ui/NotSavedNotice.js
//
// The run's notice that another tab changed its pilot (core/storage.js,
// `onPilotStale`): from that moment nothing this tab does is saved, so the
// player is told at once, not at the run's end. The run pauses (the pause
// screen's own way, only if it was flying) and one box over every screen
// offers the rest of the run unsaved, or the way back to the start gate,
// where Continue loads the pilot as it now is (loadingScreen.js). Once a
// run. A flip while no run is in play (a death, a Retry's countdown, the
// HUD editor open) waits for the run to be back in play; an end screen
// says it itself (RunEndScreens.notSaved).

import {
  isPilotStale,
  isProgressHeld,
  onPilotStale,
} from '../../core/storage.js';
import { resolveService } from '../../core/serviceUtils.js';
import { inputLayers } from '../input/inputLayers.js';
import { SCREEN_INPUT_LOCKOUT_MS } from './LevelUpScreen.js';

// The session states of a run in play (GameSessionService): flight, a card
// screen or a scene ('running'), the pause screen ('paused').
const IN_RUN = ['running', 'paused'];

export const NOT_SAVED_TITLE = 'Not saved';
export const NOT_SAVED_TEXT =
  'This pilot was changed in another tab. This run will not be saved here.';

export class NotSavedNotice {
  /** `ui`: the UISystem (its bus, Settings, the HUD editor, the scenes,
   * the chest, the briefing and the pause screen). */
  constructor(ui) {
    this.ui = ui;
    this.shown = false;
    this.pending = false;
    // The notice paused a flying run: "Keep playing" resumes it.
    this.pausedHere = false;
    this.root = null;
    this.lockoutTimer = null;
    // Up, on top of the input layer stack and staying there (a scene's skip
    // or the cards a scene deals go under it): none of the game's actions
    // pass, Settings does not open over it.
    this.inputLayer = {
      name: 'not-saved',
      element: null,
      passes: [],
      staysOnTop: true,
      noSettings: true,
      onKey: (event) => this.handleKey(event),
    };
    onPilotStale(() => this.check());
    ui.registerEventListener('game-started', () => {
      this.shown = false;
      this.pending = false;
    });
    ui.registerEventListener('screen-changed', ({ screen } = {}) => {
      // An end screen says "Not saved" itself; the menu leaves the run.
      if (['gameover', 'victory', 'menu'].includes(screen)) {
        this.pending = false;
      } else if (screen === 'playing' && this.pending) {
        queueMicrotask(() => this.check());
      }
    });
    // The HUD editor closed and the run resumed.
    ui.registerEventListener('pause-state-changed', () => {
      if (this.pending) queueMicrotask(() => this.check());
    });
  }

  get isOpen() {
    return this.root !== null;
  }

  state() {
    return resolveService('game-state', this.ui.dependencies);
  }

  /** Opens the notice if the pilot is stale and a run is in play (once a
   * run); a run not in play keeps it for later. */
  check() {
    if (this.shown || !isPilotStale() || isProgressHeld()) return;
    this.ui.pauseScreen.showNotSaved();
    const session = this.state().getRawState().sessionState;
    if (!IN_RUN.includes(session) || this.ui.hudEditor?.isOpen) {
      this.pending = true;
      return;
    }
    this.open();
  }

  open() {
    this.shown = true;
    this.pending = false;
    // Settings goes (its changes are already kept): the notice is on top.
    const settings = this.ui.settingsPanel;
    this.pausedHere = settings.isOpenFrom('playing');
    settings.closeSettingsPanel({ resumeRun: false });
    this.pauseFlight();

    const root = document.createElement('div');
    root.className = 'pilot-screen not-saved-notice';
    root.innerHTML = `<div class="pilot-confirm" role="alertdialog" aria-modal="true" aria-labelledby="not-saved-title" tabindex="-1">
        <h3 id="not-saved-title">${NOT_SAVED_TITLE}</h3>
        <p>${NOT_SAVED_TEXT}</p>
        <div class="pilot-confirm__row">
          <button type="button" class="pilot-confirm__delete" data-not-saved="keep" disabled>Keep playing, unsaved</button>
          <button type="button" class="pilot-confirm__cancel" data-not-saved="back" disabled>Back to start</button>
        </div>
      </div>`;
    root.addEventListener('click', (event) => {
      const button = event.target.closest?.('[data-not-saved]');
      if (!button || button.disabled) return;
      if (button.dataset.notSaved === 'keep') this.keepPlaying();
      else this.backToStart();
    });
    document.body.appendChild(root);
    this.root = root;
    this.inputLayer.element = root;
    inputLayers.push(this.inputLayer);
    // The focus leaves the screen under it (a key held in the fight would
    // press its button); the buttons wake after the screens' lockout.
    root.querySelector('[role="alertdialog"]').focus({ preventScroll: true });
    this.lockoutTimer = setTimeout(() => {
      const buttons = this.buttons();
      buttons.forEach((button) => {
        button.disabled = false;
      });
      buttons[0]?.focus({ preventScroll: true });
    }, SCREEN_INPUT_LOCKOUT_MS);
  }

  buttons() {
    return this.root ? [...this.root.querySelectorAll('[data-not-saved]')] : [];
  }

  /** The run back in play under the notice (a scene over, the cards
   * closed): it waits paused, as under Settings. */
  holdRun() {
    if (this.isOpen) this.pauseFlight();
  }

  // A run flying pauses through the pause key's own way (the pause screen
  // under the notice); one already held (paused, a scene) is left as it is.
  pauseFlight() {
    const state = this.state();
    if (state.getScreen() !== 'playing' || state.isPaused()) return;
    this.ui.eventBus.emit('toggle-pause');
    this.pausedHere = true;
  }

  close() {
    clearTimeout(this.lockoutTimer);
    inputLayers.remove(this.inputLayer);
    this.root?.remove();
    this.root = null;
    this.inputLayer.element = null;
  }

  /** The rest of the run, unsaved: what was under the notice goes on. */
  keepPlaying() {
    this.close();
    const state = this.state();
    if (this.pausedHere && state.getScreen() === 'playing' && state.isPaused())
      this.ui.eventBus.emit('toggle-pause');
    this.pausedHere = false;
  }

  /** Leaves the run for the start gate: what plays over it goes first, so
   * nothing is left on the menu (the gate waits for an empty one). */
  backToStart() {
    this.close();
    this.pausedHere = false;
    this.ui.cinematics.stop();
    this.ui.chestCeremony.clear();
    this.ui.flightBriefing.clear();
    this.ui.eventBus.emit('exit-to-menu-requested', { source: 'not-saved' });
  }

  // A key on the notice: the arrows and Tab move between its two buttons,
  // Tab never out to the pause screen under it (Enter and Space press the
  // focused one, the browser's); Escape does nothing, so the pause key held
  // does not choose for the player.
  handleKey(event) {
    const step =
      event.key === 'Tab'
        ? event.shiftKey
          ? -1
          : 1
        : { ArrowLeft: -1, ArrowUp: -1, ArrowRight: 1, ArrowDown: 1 }[
            event.key
          ];
    if (!step) return event.key === 'Escape';
    event.preventDefault();
    const buttons = this.buttons();
    const at = Math.max(0, buttons.indexOf(document.activeElement));
    const to = Math.min(buttons.length - 1, Math.max(0, at + step));
    buttons[to]?.focus({ preventScroll: true });
    return true;
  }
}
