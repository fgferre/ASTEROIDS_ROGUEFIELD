// src/services/session/sessionState.js
//
// The run's session state, in one place: the 'game-state' service, built
// before the systems that read it (the input) and handed to the session,
// which drives it. The screen, the session's state, what holds the run
// (runHolds.js) and the pause that shows, the seed and the random scope, the
// death snapshot, the loop's last frame time (a run's start resets it), and
// whether the run is a watched replay.
//
// The pause that shows (`paused`: the pause screen, the music muffled,
// 'pause-state-changed') is on while the screen is 'playing' and a holder
// of the run that shows it holds; a quiet hold (a cinematic's opening)
// holds the run without it, and the pause does not come on under one.

import { runHolds } from './runHolds.js';

// Session states in which the pause does not come on.
const NO_PAUSE = ['victory', 'quitting'];

export class SessionState {
  /** `randomSeed`/`randomSeedSource`: the boot's seed. */
  constructor({ eventBus, randomSeed = null, randomSeedSource = 'unknown' }) {
    this.eventBus = eventBus;
    this.screen = 'menu';
    this.sessionState = 'menu';
    this.paused = false;
    this.randomSeed = randomSeed;
    this.randomSeedSource = randomSeedSource;
    this.randomSnapshot = null;
    this.randomScope = 'uninitialized';
    this.deathSnapshot = null;
    this.lastTime = 0;
    // A watched replay's run, from its start until the menu: someone else's
    // run. The session sets it as the run comes up and clears it at the
    // menu; its end screens, the pad's rumble and the session's gates ask it
    // here.
    this.watchingReplay = false;
    this.holds = runHolds;
    runHolds.reset(() => this.syncPause());
    // Heard before the screens hear it (built first): a screen that acts on
    // the pause key (the HUD editor's close) acts on the pause it left.
    eventBus.on('toggle-pause', (payload) =>
      this.togglePause(payload?.source || 'toggle-pause')
    );
  }

  getScreen() {
    return this.screen;
  }

  setScreen(screen) {
    this.screen = screen;
    return screen;
  }

  getSessionState() {
    return this.sessionState;
  }

  setSessionState(state, meta = {}) {
    const nextState = state || 'unknown';
    const previous = this.sessionState;
    this.sessionState = nextState;
    if (previous === nextState && !meta.forceEmit) {
      return nextState;
    }
    this.eventBus.emit('session-state-changed', {
      state: nextState,
      previousState: previous,
      ...meta,
    });
    return nextState;
  }

  /** The run is held: the pause that shows, or a quiet hold in play. */
  isPaused() {
    return this.paused || (this.holds.quiet && this.screen === 'playing');
  }

  /**
   * The pause that shows follows the holds and the screen: on, it says so
   * ('pause-state-changed' with `source`) and, with `session`, the session's
   * state becomes 'paused' ('running' when it goes off).
   */
  syncPause(source = 'toggle-pause', { session = true } = {}) {
    const next =
      this.screen === 'playing' &&
      this.holds.announced &&
      (this.paused ||
        (!this.holds.quiet && !NO_PAUSE.includes(this.sessionState)));
    if (next === this.paused) return;
    this.paused = next;
    this.eventBus.emit('pause-state-changed', { isPaused: next, source });
    if (session) {
      this.setSessionState(next ? 'paused' : 'running', { reason: source });
    }
  }

  /** The pause key: the player's pause comes or goes. The HUD editor keeps
   * the run paused (it asks before it closes: UISystem). */
  togglePause(source = 'toggle-pause') {
    if (NO_PAUSE.includes(this.sessionState)) return false;
    if (this.screen !== 'playing' || this.holds.keepsPause) {
      return this.isPaused();
    }
    const { holds } = this;
    holds.set('player-pause', !holds.has('player-pause'), false);
    this.syncPause(source);
    return this.isPaused();
  }

  /** The run leaves play (another screen, a death, a new run, the menu):
   * the player's pause goes, and the pause that shows with it. */
  dropPause(source) {
    this.holds.set('player-pause', false, false);
    this.syncPause(source, { session: false });
  }

  /** A holder leaves the run paused the player's way, if it shows paused
   * (the not-saved notice's way back to the start). */
  handPauseOver() {
    if (this.paused) this.holds.set('player-pause', true, false);
  }
}
