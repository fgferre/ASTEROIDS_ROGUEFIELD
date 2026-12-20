import { GamePools } from './core/GamePools.js';
import {
  debugLog,
  resolveDebugPreference,
  applyDebugPreference,
} from './core/debugLogging.js';
import {
  PerformanceMonitor,
  statsRequestedByUrl,
} from './utils/PerformanceMonitor.js';
import { createFixedStepper } from './core/fixedStep.js';
import { IS_DEV } from './core/env.js';
import { bootstrapServices } from './bootstrap/bootstrapServices.js';
import { mobileGuard } from './bootstrap/mobileGuard.js';
import { watchGameBox } from './core/viewport.js';
import { TouchControls } from './modules/input/touchControls.js';
import { followBindingHints } from './modules/ui/bindingHints.js';
import { playRemoteLink, remoteLinkLines } from './modules/ui/remoteLink.js';
import { runModeFor } from './core/runMode.js';
import {
  holdLoadingForWarmUp,
  showStartFailure,
} from './modules/menu/loadingScreen.js';
import {
  createReplayController,
  fetchRecording,
  getReplayUrl,
  saveRunReplay,
  showReplayNotice,
  startRun,
} from './bootstrap/replaySession.js';
import { DEFAULT_POOL_CONFIG } from './bootstrap/serviceManifest.js';
import { resolveService } from './core/serviceUtils.js';
import { installMathRandomGuard } from './utils/dev/mathRandomGuard.js';
import GameSessionService from './services/GameSessionService.js';
import { GameDebugLogger } from './utils/dev/GameDebugLogger.js';

// Dependency Injection System (Phase 2.1)
import { DIContainer } from './core/DIContainer.js';
import { ServiceRegistry } from './core/ServiceRegistry.js';

// The boot's seed, before init(): a harness (?profile=, ?content=) sets it.
// The run's session state lives in the 'game-state' service
// (services/session/sessionState.js).
const bootSeed = { randomSeed: null, randomSeedSource: 'unknown' };
let gameCanvas = null;
let gameUI = null;
// The layer the one canvas sits in, under the menu's HTML and the game's UI.
let sceneLayer = null;
let initialized = false;
// The 'game-state' service: the loop's last frame time is there, as a run's
// start resets it.
let sessionState = null;

// Performance monitoring (Week 1: Balance & Feel)
const performanceMonitor = new PerformanceMonitor();

// Simulation runs in fixed 1/60 s steps; render once per animation frame.
const fixedStepper = createFixedStepper();
// Fixed steps simulated since boot; recordings index input by it.
let simulationStep = 0;
let replayController = null;

// Initialize DI Container (Phase 2.1)
let diContainer = null;
let mathRandomGuard = null;
let gameSessionService = null;
let gameSystemServices = null; // Services from bootstrapServices()

// Performance and state cache (OPTIMIZATION)
let metricsCache = null;
let metricsCacheFrameCount = 0;
let servicesCache = {
  input: null,
  player: null,
  enemies: null,
  physics: null,
  combat: null,
  'xp-orbs': null,
  healthHearts: null,
  pickups: null,
  progression: null,
  world: null,
  ui: null,
};
let servicesCacheInitialized = false;

const DEV_MODE = IS_DEV;

function initializeDependencyInjection(manifestContext) {
  debugLog('[App] Initializing Dependency Injection system...');

  try {
    // Create DI container
    diContainer = new DIContainer();
    diContainer.verbose = false; // Keep it quiet in production

    // Register all services
    ServiceRegistry.setupServices(diContainer, manifestContext);

    // DIContainer now handles factory-based DI registrations.

    // Development diagnostics
    if (typeof window !== 'undefined' && DEV_MODE) {
      // Enable auto-logging every 10 seconds
      performanceMonitor.enableAutoLog(10000);

      // Expose performanceMonitor for console access
      window.performanceMonitor = performanceMonitor;

      // Enable on-screen performance overlay (F3 to toggle)
      performanceMonitor.showOverlay();

      debugLog('[App] ℹ Auto-logging enabled (logs saved to localStorage)');
      debugLog('[App] ℹ Performance overlay enabled (F3 to toggle)');
    }

    debugLog('[App] ✓ DI system initialized successfully');
    debugLog(
      `[App] ✓ ${diContainer.getServiceNames().length} services registered`
    );
    debugLog('[App] ℹ DIContainer serves as unified service registry');

    return true;
  } catch (error) {
    console.error('[App] ✗ Failed to initialize DI system:', error);
    console.warn('[App] DI initialization failed; cannot continue.');
    return false;
  }
}

function bootstrapDebugLogging() {
  const preference = resolveDebugPreference();
  applyDebugPreference(preference);
}

function installStatsShortcut() {
  if (statsRequestedByUrl(window.location.search)) {
    performanceMonitor.showOverlay();
  }
  window.addEventListener('keydown', (event) => {
    if (event.key === 'F8') {
      event.preventDefault();
      performanceMonitor.toggleOverlay();
    }
  });
}

// F9 (dev): the run's recording as a file, from any screen.
function installReplayDownloadShortcut() {
  window.addEventListener('keydown', (event) => {
    if (event.key !== 'F9' || !gameSessionService?.replayRecorder) {
      return;
    }
    event.preventDefault();
    saveRunReplay(gameSessionService);
  });
}

function init(recording = null, touch = false) {
  if (DEV_MODE) {
    GameDebugLogger.init();
    GameDebugLogger.log('INIT', 'Game starting', {
      timestamp: new Date().toISOString(),
      userAgent: navigator.userAgent,
      viewport: `${window.innerWidth}x${window.innerHeight}`,
    });
  }

  try {
    if (DEV_MODE && !mathRandomGuard) {
      mathRandomGuard = installMathRandomGuard({ logger: console });
    }

    gameCanvas = document.getElementById('game-canvas');
    if (!gameCanvas) {
      throw new Error('Canvas not found');
    }

    gameUI = document.getElementById('game-ui');
    sceneLayer = document.getElementById('scene-layer');

    const { seed: initialSeed, source: seedSource } = recording
      ? { seed: recording.seed, source: 'replay' }
      : bootSeed.randomSeedSource === 'profile-harness'
        ? { seed: bootSeed.randomSeed, source: bootSeed.randomSeedSource }
        : GameSessionService.deriveInitialSeed();
    const seedInfo = { seed: initialSeed, source: seedSource };
    if (DEV_MODE) {
      console.info(`[Seed] using ${initialSeed} (${seedSource})`);
    }

    const manifestContext = {
      poolConfig: Object.fromEntries(
        Object.entries(DEFAULT_POOL_CONFIG).map(([key, value]) => [
          key,
          { ...value },
        ])
      ),
      seed: initialSeed,
      randomSeed: initialSeed,
      randomSeedSource: seedSource,
      // The way into a run from the menu, on screen (the session stays free
      // of presentation code).
      playLink: ({ options, hullName, ...link }) =>
        playRemoteLink({
          lines: remoteLinkLines(runModeFor(options), hullName),
          ...link,
        }),
    };

    // Initialize DI system first (Phase 2.1)
    const diInitialized = initializeDependencyInjection(manifestContext);

    // Early exit if DI bootstrap failed
    if (!diInitialized) {
      if (DEV_MODE) {
        GameDebugLogger.log('ERROR', 'DI bootstrap failed; aborting init');
      }
      showStartFailure();

      return;
    }

    const { services } = bootstrapServices({
      container: diContainer,
    });

    // Store services for use in game loop
    gameSystemServices = services;
    sessionState = resolveService('game-state', services);

    // Touch play: on a touch device for good, elsewhere once a finger
    // touches; the HUD takes the touch layout while it is on.
    services.input.touch = new TouchControls({
      input: services.input,
      player: services.player,
      eventBus: services['event-bus'],
      settings: services.settings,
      declared: touch,
      onShow: () =>
        services.ui.followHudLayout(
          services.settings.getCategoryValues('video')
        ),
    });
    services.input.touch.start();

    // The key hints in the menu, briefing and pause name the bound keys.
    followBindingHints(services['event-bus'], services.settings);

    // The place Quick Launch flies to is built under the loading cover, what
    // its first sector shows first in the warm-up's queue; the others as the
    // menu offers them (Renderer3D.offerSector).
    const quick = services.ui.mainMenu.resolveQuick();
    services.renderer.offerSector(quick.sector, quick.mode);
    holdLoadingForWarmUp(services['menu-background'], services.renderer);

    // Validate that all required services exist (DEV_MODE only)
    if (DEV_MODE) {
      const requiredServices = [
        'input',
        'player',
        'enemies',
        'physics',
        'combat',
        'xp-orbs',
        'healthHearts',
        'pickups',
        'progression',
        'world',
        'ui',
        'effects',
        'renderer',
      ];
      const missingServices = requiredServices.filter(
        (name) => !gameSystemServices[name]
      );
      if (missingServices.length > 0) {
        console.warn('[App] ⚠️ Missing required services:', missingServices);
      }
    }

    let resolvedGameSession = null;
    if (diContainer && typeof diContainer.resolve === 'function') {
      try {
        resolvedGameSession = diContainer.resolve('game-session');
      } catch (error) {
        console.warn(
          '[App] Failed to resolve GameSessionService from DI:',
          error
        );
      }
    }

    gameSessionService =
      resolvedGameSession || services['game-session'] || null;

    if (
      gameSessionService &&
      typeof gameSessionService.initialize === 'function'
    ) {
      gameSessionService.initialize({
        canvas: gameCanvas,
        seedInfo,
      });
    }

    const bootRandom =
      gameSessionService?.prepareRandomForScope?.('bootstrap', {
        mode: 'reset',
      }) || null;

    if (!bootRandom) {
      console.warn(
        '[Random] GameSessionService could not prepare bootstrap scope deterministically.'
      );
      if (!gameSessionService) {
        GameSessionService.persistLastSeed(seedInfo.seed, seedInfo.source);
      }
    } else if (gameSessionService) {
      const snapshot = gameSessionService.getRandomSnapshot();
      const seedInfo = gameSessionService.getSeedInfo();
      GameSessionService.persistLastSeed(
        snapshot?.seed ?? seedInfo.seed,
        seedInfo.source
      );
    }

    const ui = services['ui'];
    if (ui) ui.showScreen('menu');

    replayController = createReplayController({
      eventBus: diContainer.resolve('event-bus'),
      input: services['input'],
      session: gameSessionService,
      progression: services['progression'],
      ui,
      getStep: () => simulationStep,
    });
    if (recording) {
      replayController.arm(recording);
      ui.onboardingDisabled = true;
      void startRun(services['enemies']);
    }
    if (DEV_MODE) {
      installReplayDownloadShortcut();
      installStatsShortcut();
    }

    if (DEV_MODE) {
      const playerSystem = services['player'];
      const enemySystem = services['enemies'];
      const physicsSystem = services['physics'];
      const combatSystem = services['combat'];
      const uiSystem = services['ui'];
      const effectsSystem = services['effects'];
      const audioSystem = services['audio'];

      GameDebugLogger.log('INIT', 'Systems initialized', {
        player: !!playerSystem,
        enemies: !!enemySystem,
        physics: !!physicsSystem,
        combat: !!combatSystem,
        ui: !!uiSystem,
        effects: !!effectsSystem,
        audio: !!audioSystem,
        waveManager: !!enemySystem?.waveManager,
        factory: !!enemySystem?.factory,
        pools: !!GamePools,
      });
    }

    initialized = true;

    if (DEV_MODE) {
      mathRandomGuard?.activate?.({ reason: 'bootstrap-complete' });
    }

    // Log DI statistics in development
    if (DEV_MODE && diInitialized) {
      console.group('📊 DI System Status');
      console.log('Container:', diContainer.getStats());
      console.log('Validation:', diContainer.validate());
      console.groupEnd();
    }

    if (DEV_MODE) {
      window.addEventListener('beforeunload', () => {
        const enemySystem = gameSystemServices?.['enemies'];
        GameDebugLogger.log('STATE', 'Game closing', {
          totalWaves: enemySystem?.waveState?.current || 0,
          sessionDuration: (Date.now() - GameDebugLogger.sessionStart) / 1000,
        });
      });
    }

    // Register cache invalidation listeners (OPTIMIZATION #3)
    if (diContainer) {
      try {
        const gameEvents = diContainer.resolve('event-bus');
        if (gameEvents && typeof gameEvents.on === 'function') {
          gameEvents.on('screen-changed', () => {
            servicesCacheInitialized = false;
          });
        }
      } catch (error) {
        console.warn(
          '[App] Failed to register cache invalidation listeners:',
          error
        );
      }
    }

    requestAnimationFrame(gameLoop);
  } catch (error) {
    console.error('Erro na inicialização:', error);
    showStartFailure();
  }
}

function gameLoop(currentTime) {
  if (!initialized) return;

  // Start performance monitoring
  performanceMonitor.startFrame();

  const frameSeconds =
    sessionState.lastTime > 0
      ? (currentTime - sessionState.lastTime) / 1000
      : 0;
  sessionState.lastTime = currentTime;

  try {
    replayController.tick();

    const currentScreen = gameSessionService.getScreen();
    const shouldUpdateGame = gameSessionService.isRunning();

    const shouldRenderGame = gameUI
      ? !gameUI.classList.contains('hidden')
      : currentScreen === 'playing' || currentScreen === 'gameover';

    const effects = gameSystemServices?.['effects'];
    const stepSeconds = fixedStepper.step;

    if (shouldUpdateGame) {
      const steps = fixedStepper.advance(frameSeconds);
      // The frame's simulation, apart from its draw ('render').
      performanceMonitor.startMeasure('simulation');
      // Stop mid-frame when a step pauses the run (level-up, pause): the
      // remaining steps must not depend on how frames were batched.
      for (let i = 0; i < steps && gameSessionService.isRunning(); i += 1) {
        // Effects own freeze frames and time dilation: they return the
        // simulation delta the game systems should actually advance by.
        const adjustedDelta = effects.update(stepSeconds);
        updateGame(adjustedDelta);
        simulationStep += 1;
        // Renderer3D keeps each step's poses to interpolate between them.
        gameSystemServices.renderer.snapshot?.();
      }
      performanceMonitor.endMeasure('simulation');
    } else {
      fixedStepper.reset();
      // A quit explosion keeps animating after gameplay has stopped.
      effects.update(
        gameSessionService.getSessionState() === 'quitting'
          ? Math.min(frameSeconds, 0.1)
          : 0
      );
    }

    // OPTIMIZATION #1: PerformanceMonitor Cache - recalculate only every 5 frames
    if (shouldUpdateGame) {
      if (metricsCacheFrameCount % 5 === 0 || metricsCache === null) {
        const enemies = gameSystemServices?.['enemies'];
        const combat = gameSystemServices?.['combat'];
        const xpOrbs = gameSystemServices?.['xp-orbs'];
        const effects = gameSystemServices?.['effects'];
        const projectilePerf = combat.getProjectilePerfSnapshot();

        metricsCache = {
          enemies: enemies?.getActiveEnemyCount() || 0,
          bullets: combat?.projectiles.bullets?.length || 0,
          orbs: xpOrbs?.getActiveOrbs().length || 0,
          particles: effects?.particles?.length || 0,
          wave: enemies?.waveManager?.currentWave || 0,
          projectileUpdateMs: projectilePerf?.projectileUpdateMs || 0,
          projectilePlayerCount: projectilePerf?.projectilePlayerCount || 0,
          projectileEnemyCount: projectilePerf?.projectileEnemyCount || 0,
          projectilePlayerTrailPoints:
            projectilePerf?.projectilePlayerTrailPoints || 0,
          projectileEnemyTrailPoints:
            projectilePerf?.projectileEnemyTrailPoints || 0,
        };
      }

      metricsCacheFrameCount++;
    }

    // One canvas, one frame owner: the stage on screen is the game's while
    // its UI shows, else the menu's opening (MenuBackgroundSystem.stage),
    // both drawn by the renderer through its one post chain. With neither
    // (the loading cover, a screen of its own) nothing is drawn and the
    // layer hides, so no frame of a stage left behind stays.
    const menu = gameSystemServices['menu-background'];
    if (shouldRenderGame) {
      // Paused, the last step is what stays on screen.
      renderGame(shouldUpdateGame ? fixedStepper.alpha : 1);
    } else if (menu.drawing) {
      performanceMonitor.startMeasure('render');
      menu.renderFrame(frameSeconds);
      performanceMonitor.endMeasure('render');
    }
    sceneLayer?.classList.toggle(
      'scene-layer--idle',
      !shouldRenderGame && !menu.drawing
    );
    // The one automatic quality preset follows the frame rate wherever a 3D
    // picture is being drawn: a run, and the menu, which reads the same
    // preset (MenuBackgroundSystem), so what the menu finds carries into play.
    // Not under the loading cover: the warm-up's long frames are not the
    // machine's pace.
    if (shouldUpdateGame || menu.drawing) {
      gameSystemServices.renderer.quality?.update(
        frameSeconds,
        performanceMonitor.getAverageFrameInterval()
      );
    }

    // Capture render timing AFTER render completes
    if (shouldUpdateGame && metricsCacheFrameCount % 5 === 1) {
      const combat = gameSystemServices?.['combat'];
      const projectilePerf = combat.getProjectilePerfSnapshot();
      if (projectilePerf && metricsCache) {
        metricsCache.projectilePlayerTrailPoints =
          projectilePerf.projectilePlayerTrailPoints || 0;
        metricsCache.projectileEnemyTrailPoints =
          projectilePerf.projectileEnemyTrailPoints || 0;
        performanceMonitor.updateMetrics(metricsCache);
      }
    }
  } catch (error) {
    console.error('Erro no game loop:', error);
  }

  // End performance monitoring
  performanceMonitor.endFrame();

  requestAnimationFrame(gameLoop);
}

function updateGame(deltaTime) {
  // OPTIMIZATION #2: Services Lookup Cache - initialize cache on first run or after invalidation
  if (!servicesCacheInitialized) {
    servicesCache.input = gameSystemServices?.['input'];
    servicesCache.player = gameSystemServices?.['player'];
    servicesCache.enemies = gameSystemServices?.['enemies'];
    servicesCache.physics = gameSystemServices?.['physics'];
    servicesCache.combat = gameSystemServices?.['combat'];
    servicesCache['xp-orbs'] = gameSystemServices?.['xp-orbs'];
    servicesCache.healthHearts = gameSystemServices?.['healthHearts'];
    servicesCache.pickups = gameSystemServices?.['pickups'];
    servicesCache.progression = gameSystemServices?.['progression'];
    servicesCache.world = gameSystemServices?.['world'];
    servicesCache.ui = gameSystemServices?.['ui'];
    servicesCacheInitialized = true;
  }

  // Use cached service references directly (10 direct lookups instead of forEach).
  // The manifest guarantees every one of these services and its update().
  servicesCache.input.update(deltaTime);
  servicesCache.player.update(deltaTime);
  servicesCache.enemies.update(deltaTime);
  servicesCache.physics.update(deltaTime);
  servicesCache.combat.update(deltaTime);
  servicesCache['xp-orbs'].update(deltaTime);
  servicesCache.healthHearts.update(deltaTime);
  servicesCache.pickups.update(deltaTime);
  servicesCache.progression.update(deltaTime);
  servicesCache.world.update(deltaTime);
  servicesCache.ui.update(deltaTime);
}

function renderGame(alpha) {
  performanceMonitor.startMeasure('render');
  gameSystemServices.renderer.render(alpha);
  performanceMonitor.endMeasure('render');
  // The HUD on field points goes where this frame drew them, paused too.
  gameSystemServices.ui.placeOnField();
}

document.addEventListener('DOMContentLoaded', () => {
  void (async () => {
    bootstrapDebugLogging();
    watchGameBox(document.getElementById('game-container'));

    // A touch device plays by touch, held sideways (waits while in portrait).
    const { touch } = await mobileGuard();

    // ?scene=ring (dev): the broken Ring alone, orbited; no game runs.
    if (
      IS_DEV &&
      new URLSearchParams(window.location.search).get('scene') === 'ring'
    ) {
      (await import('./bootstrap/ringScene.js')).startRingScene();
      return;
    }

    // ?content=<id>: an item of the content registry in front of the ship, on
    // the published site too; its file comes only with such an address.
    const contentOpened =
      new URLSearchParams(window.location.search).has('content') &&
      (await import('./bootstrap/contentScene.js')).openContentScene({
        gameState: bootSeed,
        getServices: () => gameSystemServices,
      });

    // INFRA-01 (dev): ?profile=<scenario> and ?scene=hero start the in-browser
    // harness; it sets the boot seed before init(). The published build
    // carries none of it, nor the test helper it loads.
    if (IS_DEV && !contentOpened) {
      const { activateProfileHarness } = await import(
        './bootstrap/profileHarness.js'
      );
      activateProfileHarness({
        gameState: bootSeed,
        performanceMonitor,
        getServices: () => gameSystemServices,
      });
    }

    // ?final=1 (dev): the last sector started at its boss, one hit from down.
    if (IS_DEV && new URLSearchParams(window.location.search).has('final')) {
      const { openFinalDoor } = await import('./bootstrap/finalDoor.js');
      void openFinalDoor({ getServices: () => gameSystemServices });
    }

    // ?freio=0..3 (dev, TEST 15/12): the flank cut's strength, keys 7 8 9 0,
    // (&giro=0..2, 17/12) the brake under a turn alone, keys 4 5 6, and
    // (&rcs=0..2, 19/12) the RCS System and the cut following it, keys 1 2 3.
    if (IS_DEV && new URLSearchParams(window.location.search).has('freio')) {
      const { startCurveBrakeSwitch } = await import(
        './bootstrap/curveBrakeSwitch.js'
      );
      startCurveBrakeSwitch({ getServices: () => gameSystemServices });
    }

    // ?replay=<url>: the recording's seed must be known before init().
    const replayUrl = getReplayUrl();
    let recording = null;
    if (replayUrl) {
      try {
        recording = await fetchRecording(replayUrl);
      } catch (error) {
        console.error('[replay] Could not load recording:', error);
        showReplayNotice(error);
      }
    }

    init(recording, touch);
  })();
});
