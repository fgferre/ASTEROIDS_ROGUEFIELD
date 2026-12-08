// src/services/session/runEnd.js
//
// How a run ends: the final Warden's death wins it (a Boss Rush after its
// three Wardens, a sector run at its own Warden), the victory screen's "continue" makes it endless, the layer
// and time reached go into the records, and the end screens open once the
// last transmission ends.

import { RUN_FINAL_LAYER } from '../../data/constants/gameplay.js';
import { BOSS_RUSH_LAYERS } from '../../data/layers.js';
import { nextSector } from '../../data/sectors.js';
import { loadRecords, updateRecords } from '../runRecords.js';
import { resolveService } from '../../core/serviceUtils.js';
import { FIRST_RUN_MODE } from '../../core/runMode.js';

// The end screens wait for the transmission on air (the last words) to end,
// up to the cap.
const GAME_OVER_SCREEN_DELAY_MS = 3000;
const GAME_OVER_SCREEN_MAX_DELAY_MS = 6500; // proposta 18/10
// The win leaves time to gather the spoils: every orb, token, heart and chest
// flies to the ship (PickupSystem.gatherSpoils) and the break timer counts
// the seconds down to the screen, which never opens before they are all in.
// Nothing hurts the ship meanwhile (its hull goes on to the next sector): it
// is invulnerable for the spoils and the whole cap after them, more than the
// screen can take, since the play never runs faster than the wall clock.
const VICTORY_SPOILS_SECONDS = 6; // proposta 12/11 (2.5 s: the owner could not gather anything)
const VICTORY_SCREEN_MAX_DELAY_MS = 9000; // proposta 12/11
const VICTORY_GUARD_SECONDS =
  VICTORY_SPOILS_SECONDS + VICTORY_SCREEN_MAX_DELAY_MS / 1000;
// The spoils' seconds run on the simulation's clock, the one the pull moves
// on: a tab that stops drawing holds the screen back with them. This is how
// often it is looked at.
const SPOILS_CHECK_MS = 100;

export class RunEnd {
  /**
   * `eventBus`: emits 'run-won' and 'run-continued'.
   * `services`: the session's services, found with resolveService.
   * `getSessionState()` / `setSessionState(state, meta)`: the session state.
   * `setScreen(screen)` / `emitScreenChanged(screen, meta)`: the screen.
   * `getConfiguredHullId()`: the hull the player flies.
   * `findSafeSpawnPoint()`: where the ship can come back.
   */
  constructor({
    eventBus,
    services,
    getSessionState,
    setSessionState,
    setScreen,
    emitScreenChanged,
    getConfiguredHullId,
    findSafeSpawnPoint,
  }) {
    this.eventBus = eventBus;
    this.services = services;
    this.getSessionState = getSessionState;
    this.setSessionState = setSessionState;
    this.setScreen = setScreen;
    this.emitScreenChanged = emitScreenChanged;
    this.getConfiguredHullId = getConfiguredHullId;
    this.findSafeSpawnPoint = findSafeSpawnPoint;
    this.gameOverScreenTimeoutId = null;
    // Set while the end screen waits for the transmission on air to end.
    this.openRunEndScreen = null;
    this.transmissionOnAir = false;
    // True once the player continues past the final Warden (endless run).
    this.endless = false;
    // The kind of run (src/core/runMode.js), set by startNewRun; the
    // Wardens a run scored by Wardens (the Boss Rush) has killed so far.
    this.mode = FIRST_RUN_MODE;
    this.bossRushWardens = 0;
  }

  handleBossDefeatedEvent(payload = {}) {
    if (this.mode.wardensGivePicks && payload?.wave !== this.mode.lastLayer) {
      // Boss Rush: a card pick for each Warden before the last (not over
      // the death screen).
      this.bossRushWardens += 1;
      if (this.getSessionState() === 'running') {
        const progression = resolveService('progression', this.services);
        progression.emitLevelUp(progression.applyLevelUp());
        progression.emitExperienceChanged();
      }
      return;
    }
    if (
      payload?.wave !== this.mode.lastLayer ||
      this.endless ||
      this.getSessionState() === 'victory'
    ) {
      return;
    }

    if (this.mode.scoredByWardens) {
      this.bossRushWardens += 1;
    }
    resolveService('enemies', this.services)?.waveManager?.holdWaves(
      VICTORY_SPOILS_SECONDS
    );
    const pickups = resolveService('pickups', this.services);
    pickups.gatherSpoils(VICTORY_SPOILS_SECONDS);
    this.setSessionState('victory', { reason: 'final-boss-defeated' });
    resolveService('player', this.services).guardSteadily(
      VICTORY_GUARD_SECONDS
    );
    this.eventBus.emit('run-won', {
      wave: payload.wave,
      hullId: this.getConfiguredHullId(),
      ...(this.mode.sector && { sector: this.mode.sector.id }),
    });

    // The clear time is the Warden's death, not the screen's opening: the
    // spoils and the last line that come between are no part of the record.
    const world = resolveService('world', this.services);
    const clearTime = world?.runClock();
    const open = () => {
      const summary = world?.buildRunSummary() ?? {};
      const data = {
        ...summary,
        ...this.recordRunReached(summary, { won: true, clearTime }),
        // The end screens ask the run's kind (src/core/runMode.js).
        mode: this.mode,
      };
      this.setScreen('victory');
      this.emitScreenChanged('victory', { source: 'run-won', data });
    };
    // Then a line on air may hold it, up to the cap's remainder.
    const spent = () =>
      world.runClock() - clearTime >= VICTORY_SPOILS_SECONDS &&
      !pickups.spoilsPending();
    const wait = () => {
      if (!spent()) {
        this.gameOverScreenTimeoutId = setTimeout(wait, SPOILS_CHECK_MS);
        return;
      }
      this.scheduleRunEndScreen(
        open,
        0,
        VICTORY_SCREEN_MAX_DELAY_MS - VICTORY_SPOILS_SECONDS * 1000
      );
    };
    this.clearPendingGameOverTransition();
    wait();
  }

  /**
   * Victory screen's "continue": the run goes endless. Layers resume from the
   * one after the final Warden; later Wardens only drop their rewards. Not
   * after a Boss Rush or a sector run.
   */
  continueBeyondVictory() {
    if (this.getSessionState() !== 'victory' || !this.mode.goesOnAfterVictory) {
      return false;
    }

    this.clearPendingGameOverTransition();
    this.endless = true;
    // Lost between the final Warden's death and this screen: the run is won,
    // so the ship comes back the way a Retry brings it (full hull, a safe
    // spot, a moment of invulnerability).
    const player = resolveService('player', this.services);
    player.endSteadyGuard();
    if (player.isDead) {
      player.health = player.maxHealth;
      player.respawn(this.findSafeSpawnPoint(), 3);
      resolveService('world', this.services).reset();
    }
    resolveService('enemies', this.services)?.waveManager?.resumeWaves();
    this.setScreen('playing');
    this.emitScreenChanged('playing', { source: 'run-continued' });
    this.setSessionState('running', { reason: 'run-continued' });
    this.eventBus.emit('run-continued', { fromLayer: RUN_FINAL_LAYER });
    return true;
  }

  /**
   * Records the layer and time in a run summary (and in today's Daily Field
   * record on a Daily Field run); returns `{ bestLayer }` for the end screen.
   * A Boss Rush records only its clear time (on a win) and returns
   * `{ rush: { stage, bestStage, bestTime } }`, `stage` the Warden it
   * reached. A sector run records only its clear (`won`) and returns
   * `{ sector: { id, time, bestTime, firstClear, next } }`, `next` the next
   * sector's id on a win, else null. `clearTime` (a win): the run's time when
   * its last Warden fell, the one a clear records.
   */
  recordRunReached(summary = {}, { won = false, clearTime } = {}) {
    const runTime = clearTime ?? summary.stats?.timeElapsed;
    if (this.mode.writesSectorRecord) {
      const { sector } = this.mode;
      const { id } = sector;
      const time = Math.floor(runTime ?? 0);
      const before = loadRecords();
      const firstClear = won && !before.sectorsWon.includes(id);
      const beforeTime = Number(before.sectorTimes[id]) || 0;
      const records = updateRecords(
        won ? { sectorWon: id, sectorTime: time } : {}
      );
      return {
        sector: {
          id,
          time,
          bestTime: records.sectorTimes[id] ?? 0,
          firstClear,
          // The Boss Rush's rule: faster than the record before; a tie is not.
          newBest: won && time > 0 && (beforeTime === 0 || time < beforeTime),
          next: won ? nextSector(sector)?.id ?? null : null,
        },
      };
    }
    if (this.mode.writesRushRecord) {
      const cleared = this.bossRushWardens === BOSS_RUSH_LAYERS.length;
      const time = cleared ? Math.floor(runTime ?? 0) : 0;
      const before = loadRecords().bossRushTime;
      const records = updateRecords({ bossRushTime: time });
      return {
        rush: {
          stage: Math.min(this.bossRushWardens + 1, BOSS_RUSH_LAYERS.length),
          bestStage: records.bossRushStage,
          bestTime: records.bossRushTime,
          // Settled here, on the clear time: the screen opens seconds later.
          // Faster than the record before it; a tie is not a new best.
          newBest: time > 0 && (before === 0 || time < before),
        },
      };
    }
    const wave = summary.wave;
    const reached = {
      layer: typeof wave === 'number' ? wave : wave?.current,
      time: summary.stats?.timeElapsed,
    };
    resolveService('difficulty', this.services).recordRun(reached);
    return { bestLayer: updateRecords(reached).bestLayer };
  }

  clearPendingGameOverTransition() {
    if (this.gameOverScreenTimeoutId) {
      clearTimeout(this.gameOverScreenTimeoutId);
      this.gameOverScreenTimeoutId = null;
    }
    this.openRunEndScreen = null;
  }

  /**
   * `open()` runs after `delayMs`; if a transmission is on air then, it runs
   * when the line ends, and by `maxDelayMs` at the latest.
   */
  scheduleRunEndScreen(open, delayMs, maxDelayMs) {
    this.clearPendingGameOverTransition();
    const fire = () => {
      this.clearPendingGameOverTransition();
      open();
    };
    this.gameOverScreenTimeoutId = setTimeout(() => {
      if (!this.transmissionOnAir) {
        fire();
        return;
      }
      this.openRunEndScreen = fire;
      this.gameOverScreenTimeoutId = setTimeout(fire, maxDelayMs - delayMs);
    }, delayMs);
  }

  scheduleGameOverScreenTransition(data = {}) {
    if (typeof setTimeout !== 'function') {
      this.setScreen('gameover');
      this.emitScreenChanged('gameover', {
        source: 'player-died',
        data,
        immediate: true,
      });
      return;
    }

    this.scheduleRunEndScreen(
      () => {
        this.setScreen('gameover');
        this.emitScreenChanged('gameover', { source: 'player-died', data });
      },
      GAME_OVER_SCREEN_DELAY_MS,
      GAME_OVER_SCREEN_MAX_DELAY_MS
    );
  }
}
