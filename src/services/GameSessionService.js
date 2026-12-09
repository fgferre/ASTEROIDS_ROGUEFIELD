import { devFieldFromUrl, field, setField } from '../core/field.js';
import { debugLog } from '../core/debugLogging.js';
import { DEFAULT_HULL_ID, getShipModelById } from '../data/shipModels.js';
import { bossRushStage } from '../data/layers.js';
import { runModeFor } from '../core/runMode.js';
import { updateRecords } from './runRecords.js';
import {
  RandomScopes,
  deriveInitialSeed,
  logRandomSnapshot,
  persistLastSeed,
} from './session/randomScopes.js';
import { DeathSnapshot } from './session/deathSnapshot.js';
import { RunEnd } from './session/runEnd.js';
import { HeadStart } from './session/headStart.js';
import { RetryCountdown } from './session/retryCountdown.js';
import { MenuButtons } from './session/menuButtons.js';
import { QuitExplosion } from './session/quitExplosion.js';
import { resolveService } from '../core/serviceUtils.js';

// The systems a reset clears, in this order (the recorded runs see it).
const RESET_SYSTEMS = [
  'player',
  'combat',
  'enemies',
  'physics',
  'progression',
  'xp-orbs',
  'healthHearts',
  'effects',
  'renderer',
  'world',
  'audio',
];
const RESET_LEAVING_RUN = [...RESET_SYSTEMS, 'pickups'];

/**
 * GameSessionService orchestrates lifecycle state for a single game run.
 *
 * It drives the run's session state, which lives in one place, the
 * 'game-state' service (session/sessionState.js), and centralizes
 * deterministic RNG management, seed persistence and integration with
 * auxiliary systems (audio, UI, etc.).
 */
export default class GameSessionService {
  /**
   * @param {Object} options
   * @param {Object} options.eventBus - Global event bus instance
   * @param {Object} options.random - Seeded random service
   * @param {Object} options.state - The 'game-state' service (SessionState)
   * @param {Object} options.services - Systems coordinated by the session
   */
  /**
   * `playLink({ options, hullName, button, onConnect, eventBus })`: plays the
   * way into a run started from the menu (app.js gives ui/remoteLink.js);
   * without it, as headless, the run starts at once.
   */
  constructor({ eventBus, random, state, services = {}, playLink }) {
    if (!eventBus) {
      throw new Error('[GameSessionService] Missing event bus instance');
    }

    if (!random) {
      throw new Error('[GameSessionService] Missing random service');
    }

    this.eventBus = eventBus;
    this.random = random;
    this.services = services;
    this.state = state;

    this.audioService = services?.audio || null;
    this.canvas = null;
    // Recording of the current/last run (src/core/replay.js); set by the
    // replay controller, read by the F9 download.
    this.replayRecorder = null;
    // `{ daily, bossRush, sector }` of the replay armed for the next run; set by the
    // replay controller, it wins over the mode the run is started with.
    this.replayStart = null;
    this.quitExplosion = new QuitExplosion();

    this.globalEventUnsubscribes = [];
    this.globalEventHandlers = {
      screenChanged: (data) => this.handleScreenChangedEvent(data),
      playerDied: (data) => this.handlePlayerDiedEvent(data),
      // The window lost focus mid-run (InputSystem released the keys): pause.
      inputFocusLost: () => {
        if (this.isRunning() && !this.retry.isRetryCountdownActive) {
          this.togglePause({ source: 'focus-lost' });
        }
      },
      exitToMenuRequested: (payload) => this.exitToMenu(payload || {}),
      activateShieldPressed: () => this.handleActivateShieldPressedEvent(),
      bossDefeated: (payload) => this.runEnd.handleBossDefeatedEvent(payload),
      // A sector run is not a deep run: it raises no layer record.
      waveStarted: (payload) => {
        if (this.mode.writesRushRecord) {
          updateRecords({ bossRushStage: bossRushStage(payload?.wave) });
        } else if (this.mode.writesLayerRecord) {
          updateRecords({ layer: payload?.wave });
        }
      },
      transmissionShown: () => {
        this.runEnd.transmissionOnAir = true;
      },
      transmissionFinished: () => {
        this.runEnd.transmissionOnAir = false;
        this.runEnd.openRunEndScreen?.();
      },
    };

    // The session's subjects (src/services/session/), each handed what it
    // needs by name.
    this.randomScopes = new RandomScopes({
      random: this.random,
      state: this.state,
      audio: () => this.audioService,
    });
    this.snapshots = new DeathSnapshot({
      random: this.random,
      state: this.state,
      seedInfo: this.randomScopes.seedInfo,
      currentRandomSnapshot: () => this.randomScopes.currentRandomSnapshot,
      prepareRandomForScope: (scope, options) =>
        this.prepareRandomForScope(scope, options),
      services: this.services,
      getConfiguredHullId: () => this.getConfiguredHullId(),
      applyConfiguredPlayerHull: (options) =>
        this.applyConfiguredPlayerHull(options),
    });
    this.runEnd = new RunEnd({
      eventBus: this.eventBus,
      services: this.services,
      getSessionState: () => this.getSessionState(),
      setSessionState: (state, meta) => this.setSessionState(state, meta),
      setScreen: (screen) => this.setScreen(screen),
      emitScreenChanged: (screen, meta) => this.emitScreenChanged(screen, meta),
      getConfiguredHullId: () => this.getConfiguredHullId(),
      findSafeSpawnPoint: () => this.retry.findSafeSpawnPoint(),
    });
    this.headStart = new HeadStart({
      eventBus: this.eventBus,
      services: this.services,
    });
    this.retry = new RetryCountdown({
      eventBus: this.eventBus,
      canvas: () => this.canvas,
      services: this.services,
      hasDeathSnapshot: () => this.snapshots.hasDeathSnapshot(),
      getDeathSnapshot: () => this.snapshots.getDeathSnapshot(),
      clearDeathSnapshot: () => this.snapshots.clearDeathSnapshot(),
      restoreFromSnapshot: (options) =>
        this.snapshots.restoreFromSnapshot(options),
      prepareRandomForScope: (scope, options) =>
        this.prepareRandomForScope(scope, options),
      clearPendingGameOverTransition: () =>
        this.runEnd.clearPendingGameOverTransition(),
      setScreen: (screen) => this.setScreen(screen),
      emitScreenChanged: (screen, meta) => this.emitScreenChanged(screen, meta),
      setSessionState: (state, meta) => this.setSessionState(state, meta),
    });
    this.menuButtons = new MenuButtons({
      eventBus: this.eventBus,
      startNewRun: (options) => this.startNewRun(options),
      // A watched replay is someone else's run: nothing the viewer presses
      // on it (a new run, a Retry, the Deep Field's Continue) carries it on;
      // its only way on is the menu. What the recording itself does (its
      // Retry, its Continue) goes on as recorded.
      requestRetry: (options) =>
        !this.state.watchingReplay && this.retry.requestRetry(options),
      exitToMenu: (payload) => this.exitToMenu(payload),
      continueBeyondVictory: () =>
        !this.state.watchingReplay && this.runEnd.continueBeyondVictory(),
      linkIn:
        playLink &&
        ((options, start, button) =>
          playLink({
            options,
            hullName: this.resolveHullDefinition()?.name,
            button,
            onConnect: start,
            eventBus: this.eventBus,
          })),
    });
  }

  /**
   * Bootstraps session metadata including seed provenance and the canvas.
   * @param {Object} [options]
   * @param {*} [options.seed]
   * @param {string} [options.source]
   * @param {{ seed: *, source?: string }} [options.seedInfo]
   * @param {HTMLCanvasElement} [options.canvas]
   */
  initialize({ seed, source, seedInfo, canvas } = {}) {
    const normalizedSeedInfo =
      typeof seedInfo === 'object' && seedInfo !== null ? { ...seedInfo } : {};

    if (
      typeof normalizedSeedInfo.seed === 'undefined' &&
      typeof seed !== 'undefined'
    ) {
      normalizedSeedInfo.seed = seed;
    }

    if (
      typeof normalizedSeedInfo.source === 'undefined' &&
      typeof source === 'string'
    ) {
      normalizedSeedInfo.source = source;
    }

    const bootSeed = this.randomScopes.seedInfo;
    if (Object.prototype.hasOwnProperty.call(normalizedSeedInfo, 'seed')) {
      bootSeed.seed = normalizedSeedInfo.seed;
      this.state.randomSeed = normalizedSeedInfo.seed;
    }

    if (typeof normalizedSeedInfo.source === 'string') {
      bootSeed.source = normalizedSeedInfo.source;
    }

    this.state.randomSeedSource = bootSeed.source;

    if (canvas) {
      this.canvas = canvas;
    }

    if (typeof bootSeed.seed !== 'undefined' && bootSeed.seed !== null) {
      persistLastSeed(bootSeed.seed, bootSeed.source);
      debugLog(
        `[Random] Boot seed (${bootSeed.source}): ${String(bootSeed.seed)}`
      );
    }

    this.menuButtons.setupDomEventListeners();
    this.setupGlobalEventListeners();
  }

  // The session's state lives in SessionState (this.state); these read and
  // set it for the session's own flows and its subjects.

  /** The run is held (session/sessionState.js). */
  isPaused() {
    return this.state.isPaused();
  }

  /**
   * Indicates whether gameplay should be processed during the current frame.
   * @returns {boolean}
   */
  isRunning() {
    return (
      this.getScreen() === 'playing' &&
      !this.isPaused() &&
      this.getSessionState() !== 'quitting'
    );
  }

  getScreen() {
    return this.state.getScreen();
  }

  setScreen(screen) {
    return this.state.setScreen(screen);
  }

  emitScreenChanged(screen, meta = {}) {
    if (!this.eventBus || typeof this.eventBus.emit !== 'function') {
      return;
    }

    this.eventBus.emit('screen-changed', { screen, ...meta });
  }

  emitGameStarted(meta = {}) {
    if (!this.eventBus || typeof this.eventBus.emit !== 'function') {
      return;
    }

    this.eventBus.emit('game-started', { ...meta });
  }

  setSessionState(state, meta = {}) {
    return this.state.setSessionState(state, meta);
  }

  getSessionState() {
    return this.state.getSessionState();
  }

  setupGlobalEventListeners() {
    if (!this.eventBus || typeof this.eventBus.on !== 'function') {
      return;
    }

    this.teardownGlobalEventListeners();

    const register = (eventName, handler) => {
      if (typeof handler !== 'function') {
        return;
      }

      this.eventBus.on(eventName, handler);
      this.globalEventUnsubscribes.push(() => {
        if (this.eventBus && typeof this.eventBus.off === 'function') {
          this.eventBus.off(eventName, handler);
        }
      });
    };

    register('screen-changed', this.globalEventHandlers.screenChanged);
    register('player-died', this.globalEventHandlers.playerDied);
    register('input-focus-lost', this.globalEventHandlers.inputFocusLost);
    register(
      'exit-to-menu-requested',
      this.globalEventHandlers.exitToMenuRequested
    );
    register(
      'activate-shield-pressed',
      this.globalEventHandlers.activateShieldPressed
    );
    register('boss-defeated', this.globalEventHandlers.bossDefeated);
    register('wave-started', this.globalEventHandlers.waveStarted);
    register('transmission-shown', this.globalEventHandlers.transmissionShown);
    register(
      'transmission-finished',
      this.globalEventHandlers.transmissionFinished
    );
  }

  teardownGlobalEventListeners() {
    if (!Array.isArray(this.globalEventUnsubscribes)) {
      this.globalEventUnsubscribes = [];
      return;
    }

    this.globalEventUnsubscribes.forEach((unsubscribe) => {
      try {
        if (typeof unsubscribe === 'function') {
          unsubscribe();
        }
      } catch (error) {
        console.warn(
          '[GameSessionService] Failed to remove event listener:',
          error
        );
      }
    });

    this.globalEventUnsubscribes = [];
  }

  handleScreenChangedEvent(data) {
    if (!data || typeof data.screen !== 'string') {
      return;
    }

    const nextScreen = data.screen;
    const previousScreen = this.getScreen();
    if (nextScreen && previousScreen !== nextScreen) {
      this.setScreen(nextScreen);
    }

    if (nextScreen !== 'playing') {
      this.state.dropPause('screen-changed');

      if (nextScreen === 'menu') {
        this.state.watchingReplay = false;
        this.setSessionState('menu', { reason: 'screen-changed' });
      }
      return;
    }

    this.setSessionState('running', { reason: 'screen-changed' });
  }

  handlePlayerDiedEvent(data) {
    this.handlePlayerDeath(data);
  }

  handleActivateShieldPressedEvent() {
    if (this.getScreen() !== 'playing') {
      return;
    }

    const player = resolveService('player', this.services);
    if (player && typeof player.activateShield === 'function') {
      try {
        player.activateShield();
      } catch (error) {
        console.warn('[GameSessionService] Failed to activate shield:', error);
      }
    }
  }

  /** The run's first layer starts, unless one is already under way. A reset
   * never starts one: only the run's start (or its head start's last pick). */
  startFirstWave() {
    const enemies = resolveService('enemies', this.services);
    if (!enemies || typeof enemies.startNextWave !== 'function') {
      return false;
    }

    if (enemies.waveManager?.waveInProgress) {
      return false;
    }

    try {
      enemies.startNextWave();
    } catch (error) {
      console.error(
        '[GameSessionService] Failed to start wave via WaveManager:',
        error
      );
      return false;
    }

    return true;
  }

  /**
   * `daily`: see DifficultyService.beginRun. `bossRush` true starts a Boss
   * Rush, false any other run; undefined keeps the last mode. `sector` (a
   * sector id) starts a sector run, never daily nor Boss Rush; null any other
   * run; undefined keeps the last one, unless `daily` or `bossRush` is given
   * (a mode picked without a sector). An armed replay (`replayStart`) starts
   * in its recorded mode and hull, on its Hangar setup (kept through a Retry;
   * any other run drops it) and with the build it carried in, if any,
   * whatever started the run, and announces itself
   * with `replay: true` on 'game-started' (the Salvage and the last launch
   * read it): a replayed run has no side effects on the viewer's save or pad
   * (`state.watchingReplay`, set as the run comes up and cleared at the
   * menu). After a watched replay no run starts until the menu: false then.
   */
  startNewRun({ source = 'unknown', carry, ...picked } = {}) {
    const replay = Boolean(this.replayStart);
    if (this.state.watchingReplay && !replay) return false;
    let hullId;
    // The build a replayed sector run was carried in with (its recording's).
    let replayBuild = null;
    if (replay) {
      ({
        hull: hullId,
        build: replayBuild = null,
        ...picked
      } = this.replayStart);
      this.replayStart = null;
    } else {
      resolveService('hangar', this.services).useReplaySetup(null);
      // Unless the start names one, a dev build flies the field the address
      // asks for (`?arena=`, `?edges=`); a replay flies its recording's.
      picked.field ??= devFieldFromUrl();
    }
    // The run's kind is settled here, once (src/core/runMode.js). How it was
    // launched stays out of it: the story only from the map's launch button
    // and the journey only from the map or Next Sector (runCinematics.js),
    // New Mission keeping the last mode (the undefined options, read against
    // the last mode), an armed replay winning over the mode picked (above).
    this.runEnd.mode = runModeFor(picked, this.mode);
    // The arena (core/field.js) is set here, before anything reads it: the
    // run's mode carries it (null: today's), until a stage declares its own.
    setField(this.mode.field ?? undefined);
    const difficulty = resolveService('difficulty', this.services);
    const seed = difficulty.beginRun({ mode: this.mode });
    this.state.randomSeed = seed;

    try {
      this.prepareRandomForScope('run.start', { mode: 'reset' });
    } catch (error) {
      console.warn(
        '[GameSessionService] Failed to prepare RNG for run start:',
        error
      );
    }

    // `carry` (the victory screen's next sector): the ship keeps its build,
    // its hull and the retries it has left, as they stood when the screen
    // opened (the play stops there: what the spoils' hearts mended counts);
    // a replay of such a run starts from the build it recorded.
    const build = replay
      ? replayBuild
      : carry
        ? {
            ...this.snapshots.captureBuild(),
            retries: this.retry.getRetryCount(),
          }
        : null;
    this.quitExplosion.cancel();
    this.retry.clearRetryCountdownTimers();
    this.runEnd.clearPendingGameOverTransition();
    this.runEnd.transmissionOnAir = false;
    this.retry.isRetryCountdownActive = false;
    this.snapshots.clearDeathSnapshot();
    this.retry.hideRetryCountdown();
    this.retry.setRetryCount(
      build?.retries ??
        1 + resolveService('hangar', this.services).getModifiers().extraRetries
    );
    this.retry.setRetryButtonEnabled(true);

    this.runEnd.endless = false;
    this.runEnd.bossRushWardens = 0;
    updateRecords({ newRun: true });
    // Before the reset: the first layer's rock count already follows it.
    const waveManager = resolveService('enemies', this.services)?.waveManager;
    if (waveManager) {
      waveManager.mode = this.mode;
    }

    try {
      this.resetSystems({ manageRandom: false });
    } catch (error) {
      console.error(
        '[GameSessionService] Failed to reset systems during start:',
        error
      );
    }

    this.applyConfiguredPlayerHull({ hullId });
    // A carried build already holds its starting card.
    if (build) this.snapshots.restoreBuild(build);
    else resolveService('progression', this.services).applyStartingCard();

    // A head start holds the first layer until its picks are made; a carried
    // build only takes the picks it is short of.
    const levelsCarried = build
      ? resolveService('progression', this.services).level - 1
      : 0;
    const headStart = Math.max(0, this.mode.headStart - levelsCarried);
    // The card choices the win left unmade, back in line with the build.
    const owed = build?.progression.owed.length ?? 0;
    if (!headStart && owed === 0) {
      this.startFirstWave();
    }

    const ui = resolveService('ui', this.services);
    if (ui && typeof ui.showGameUI === 'function') {
      try {
        ui.showGameUI({ emitEvent: false });
      } catch (error) {
        console.error('[GameSessionService] Failed to show game UI:', error);
      }
    }

    const audio = this.audioService || resolveService('audio', this.services);
    if (!this.audioService && audio) {
      this.audioService = audio;
    }

    if (audio && typeof audio.init === 'function') {
      try {
        audio.init();
      } catch (error) {
        console.error(
          '[GameSessionService] Failed to initialize audio:',
          error
        );
      }
    }

    // Set only once the run is up: a start that threw on the way here must
    // not leave the page refusing every run until a reload.
    this.state.watchingReplay = replay;
    this.setScreen('playing');
    this.emitScreenChanged('playing', { source: 'session.start' });

    // Emit game-started event for audio feedback
    this.emitGameStarted({
      source,
      timestamp: Date.now(),
      // The music starts the sector's score from its id.
      sector: this.mode.sector?.id ?? null,
      mode: this.mode,
      replay,
      carried: Boolean(build),
      // What the run's recording keeps of it (bootstrap/replaySession.js).
      build,
    });
    if (this.mode.usesTodaysSeed) {
      this.eventBus.emit('daily-started', { seed });
    }

    this.state.dropPause('session.start');

    this.setSessionState('running', { reason: 'start-new-run' });
    this.headStart.begin(headStart, owed);

    this.state.lastTime =
      typeof performance !== 'undefined' ? performance.now() : Date.now();

    debugLog('[GameSessionService] Run started successfully!', { source });
    // Last: the opening holds the first step over the run as it now stands
    // (a head start's cards already dealt).
    if (ui && typeof ui.playRunOpening === 'function') {
      ui.playRunOpening();
    }
  }

  handlePlayerDeath(data = {}) {
    if (['victory', 'quitting'].includes(this.getSessionState())) {
      return;
    }

    this.state.dropPause('player-died');

    if (!this.snapshots.hasDeathSnapshot()) {
      this.snapshots.createDeathSnapshot();
    }

    this.runEnd.scheduleGameOverScreenTransition({
      ...data,
      ...this.runEnd.recordRunReached(data),
      // The end screens ask the run's kind (src/core/runMode.js).
      mode: this.mode,
    });

    const retriesRemaining = this.retry.getRetryCount();
    if (retriesRemaining <= 0) {
      if (retriesRemaining < 0) {
        this.retry.setRetryCount(0);
      }
      this.retry.setRetryButtonEnabled(false);
    } else {
      this.retry.setRetryButtonEnabled(true);
    }

    this.setSessionState('player-died', {
      reason: 'player-died',
      data,
    });
  }

  /** The pause key's way (session/sessionState.js). */
  togglePause({ source = 'toggle-pause' } = {}) {
    return this.state.togglePause(source);
  }

  exitToMenu(payload = {}) {
    const { source } = payload || {};

    try {
      if (source === 'pause-menu' && this.getScreen() === 'playing') {
        if (this.quitExplosion.active) {
          return;
        }

        debugLog(
          '[GameSessionService] Quit from pause - triggering epic explosion...'
        );

        const player = resolveService('player', this.services);
        const effects = resolveService('effects', this.services);
        const ui = resolveService('ui', this.services);

        this.setSessionState('quitting', { reason: 'exit-to-menu' });
        // Quitting pays the Salvage the run earned (HangarService).
        this.eventBus.emit(
          'run-abandoned',
          resolveService('world', this.services)?.buildRunSummary() ?? {}
        );
        this.runEnd.clearPendingGameOverTransition();
        this.state.dropPause('exit-to-menu');

        if (ui && typeof ui.showScreen === 'function') {
          try {
            ui.showScreen('playing', { emitEvent: false });
          } catch (error) {
            console.warn(
              '[GameSessionService] Failed to show playing screen before quit:',
              error
            );
          }
        }

        const playerPosition =
          player && typeof player.getPosition === 'function'
            ? player.getPosition()
            : player && player.position
              ? { ...player.position }
              : {
                  x: field.halfWidth,
                  y: field.halfHeight,
                };

        if (effects && typeof effects.createEpicShipExplosion === 'function') {
          try {
            effects.createEpicShipExplosion(playerPosition);
          } catch (error) {
            console.warn(
              '[GameSessionService] Failed to create quit explosion:',
              error
            );
          }
        }

        this.quitExplosion.start(player, () => this.performExitToMenu(payload));

        return;
      }

      this.performExitToMenu(payload);
    } catch (error) {
      console.error('[GameSessionService] Failed to exit to menu:', error);
      this.performExitToMenu(payload);
    }
  }

  performExitToMenu(payload = {}) {
    this.quitExplosion.cancel({ restorePlayer: false });

    try {
      this.prepareRandomForScope('menu.exit', { mode: 'reset' });
    } catch (error) {
      console.warn(
        '[GameSessionService] Failed to prepare RNG for menu exit:',
        error
      );
    }

    try {
      this.resetSystems({ manageRandom: false, leavingRun: true });
    } catch (error) {
      console.error(
        '[GameSessionService] Failed to reset systems during exit:',
        error
      );
    }

    this.resetForMenu();

    const ui = resolveService('ui', this.services);
    if (ui) {
      if (typeof ui.resetLevelUpState === 'function') {
        try {
          ui.resetLevelUpState();
        } catch (error) {
          console.warn(
            '[GameSessionService] Failed to reset UI level-up state:',
            error
          );
        }
      }

      if (typeof ui.showScreen === 'function') {
        try {
          ui.showScreen('menu', { emitEvent: false });
        } catch (error) {
          console.error(
            '[GameSessionService] Failed to show menu screen:',
            error
          );
        }
      }
    }

    this.runEnd.clearPendingGameOverTransition();
    this.setScreen('menu');
    this.emitScreenChanged('menu', { source: payload?.source || 'unknown' });

    this.state.dropPause('exit-to-menu');

    resolveService('difficulty', this.services).endRun();
    debugLog(`Retornando ao menu (origem: ${payload?.source ?? 'unknown'}).`);

    this.setSessionState('menu', {
      reason: 'exit-to-menu',
      source: payload?.source,
    });
  }

  getConfiguredHullId() {
    const settings = resolveService('settings', this.services);
    const gameplaySettings =
      settings && typeof settings.getCategoryValues === 'function'
        ? settings.getCategoryValues('gameplay') || null
        : null;

    const selected =
      typeof gameplaySettings?.selectedHull === 'string'
        ? gameplaySettings.selectedHull
        : DEFAULT_HULL_ID;
    // A hull locked in the Hangar flies as the default one.
    return (
      resolveService('hangar', this.services)?.hullFor(selected) ?? selected
    );
  }

  resolveHullDefinition(hullId) {
    return getShipModelById(
      typeof hullId === 'string' && hullId.trim().length > 0
        ? hullId
        : this.getConfiguredHullId()
    );
  }

  applyConfiguredPlayerHull({ hullId } = {}) {
    const player = resolveService('player', this.services);
    if (!player || typeof player.setHull !== 'function') {
      return null;
    }

    const hullDefinition = this.resolveHullDefinition(hullId);

    try {
      player.setHull(hullDefinition);
      return hullDefinition;
    } catch (error) {
      console.warn(
        '[GameSessionService] Failed to apply configured hull:',
        error
      );
      return null;
    }
  }

  /**
   * Clears every system's run state, silently as to the run: it starts no
   * layer (startFirstWave does). `leavingRun`: the field's pickups, chests
   * and Overcharge go too (outside audit 8, verdict A5); at a run's start
   * 'game-started' resets them, and a reset here would add an event the
   * recorded runs do not have.
   */
  resetSystems({ manageRandom = true, leavingRun = false } = {}) {
    if (manageRandom) {
      this.prepareRandomForScope('systems.reset', { mode: 'reset' });
    } else {
      const snapshot =
        this.randomScopes.currentRandomSnapshot ||
        this.snapshots.randomSnapshot ||
        this.state.randomSnapshot ||
        null;

      if (snapshot) {
        logRandomSnapshot('systems.reset (pre-managed)', snapshot, {
          mode: 'snapshot',
        });
      }
    }

    const servicesToReset = leavingRun ? RESET_LEAVING_RUN : RESET_SYSTEMS;

    servicesToReset.forEach((serviceName) => {
      const instance = resolveService(serviceName, this.services);
      if (!instance || typeof instance.reset !== 'function') {
        return;
      }

      try {
        instance.reset();
      } catch (error) {
        console.warn(
          `Não foi possível resetar o serviço "${serviceName}":`,
          error
        );
      }
    });
  }

  resetForMenu() {
    this.retry.clearRetryCountdownTimers();
    this.runEnd.clearPendingGameOverTransition();
    this.runEnd.transmissionOnAir = false;
    this.retry.isRetryCountdownActive = false;
    this.retry.hideRetryCountdown();
    this.retry.setRetryCount(0);
    this.retry.setRetryButtonEnabled(false);
    this.snapshots.clearDeathSnapshot();

    this.state.randomScope = 'menu';
  }

  // What moved to src/services/session/ and is still called from outside the
  // session (app, replay glue, the UI) keeps its name here; the rest is
  // reached through its part (this.retry, this.snapshots, this.runEnd).

  getSeedInfo() {
    return this.randomScopes.getSeedInfo();
  }

  getRandomSnapshot() {
    return this.randomScopes.getRandomSnapshot();
  }

  prepareRandomForScope(scope, options) {
    return this.randomScopes.prepareRandomForScope(scope, options);
  }

  /** The kind of run being played (src/core/runMode.js). */
  get mode() {
    return this.runEnd.mode;
  }

  static deriveInitialSeed() {
    return deriveInitialSeed();
  }

  static persistLastSeed(seed, source) {
    return persistLastSeed(seed, source);
  }
}
