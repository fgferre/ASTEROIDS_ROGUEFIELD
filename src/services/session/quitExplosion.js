// src/services/session/quitExplosion.js
//
// Quitting from the pause: the ship blows up where it is, hidden, and the
// run leaves for the menu once the explosion has played. This owns the one
// timer and the ship's hiding while it runs; a new run cancels both.
// The hiding is the player's `_quitExplosionHidden`, the flag the blink also
// raises (player/maneuvers.js) and the systems and views read.

export const QUIT_EXPLOSION_MS = 3500;

export class QuitExplosion {
  constructor() {
    this.timer = null;
    this.player = null;
  }

  /** The explosion plays: no second quit until it ends. */
  get active() {
    return this.timer !== null;
  }

  /** Hides `player` and calls `onDone` once the explosion has played. */
  start(player, onDone) {
    if (player) {
      player._quitExplosionHidden = true;
      this.player = player;
    }
    this.timer = setTimeout(() => {
      this.cancel();
      onDone();
    }, QUIT_EXPLOSION_MS);
  }

  /** Drops the timer; the ship shows again unless `restorePlayer` is false
   * (the exit to the menu leaves it to the next run's reset). */
  cancel({ restorePlayer = true } = {}) {
    if (!this.active) return;
    clearTimeout(this.timer);
    this.timer = null;
    if (restorePlayer && this.player) {
      this.player._quitExplosionHidden = false;
    }
    this.player = null;
  }
}
