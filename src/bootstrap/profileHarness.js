/**
 * INFRA-01 — In-Browser Performance Profile Harness (Phase 1, Plan 01.02).
 *
 * Activates on the `?profile=<scenario>` URL flag and captures real
 * requestAnimationFrame frame budgets through the existing PerformanceMonitor
 * singleton. Four scenarios are accepted (CONTEXT D-10):
 *
 *   - cold-open   — Wave 1, 0 upgrades, 30s
 *   - mid-game    — Wave 5, 7 upgrades, 60s
 *   - boss-arena  — boss wave, 7 upgrades, up to 90s (or bossKilled exit)
 *   - late-stress — Wave 10, 15 upgrades, 60s
 *
 * On activation the harness mutates `gameState.randomSeed = 0xB45E` and
 * `gameState.randomSeedSource = 'profile-harness'` BEFORE init() runs so
 * the scripted scenario is reproducible (CONTEXT D-09). It then defers a
 * driver via setTimeout so the synchronous DOMContentLoaded chain (mobile
 * guard → devStatsPanel → harness → init) can complete and bootstrap can
 * populate live services first. The deferred driver:
 *
 *   1. enables PerformanceMonitor auto-logging at 1000ms cadence (real-frame
 *      capture per D-09 step 4),
 *   2. dynamically imports the test-only scriptedPlayer helper via
 *      `await import('../../tests/__helpers__/scriptedPlayer.js')`. This whole
 *      file loads only in dev (src/app.js imports it behind IS_DEV), so the
 *      published build carries neither it nor the test helper,
 *   3. polls briefly for live game services (window-exposed in DEV_MODE; in
 *      release-style boots the harness gracefully captures real frames driven
 *      by the developer manually — the auto-log still records the truth),
 *   4. runs the scripted driver for the scenario duration (or boss-killed
 *      exit on boss-arena),
 *   5. calls `performanceMonitor.downloadLogs(\`profile-<scenario>-<ISO>.json\`)`
 *      and paints a one-line on-canvas overlay so the developer knows the
 *      capture is on disk.
 *
 * Scenario-only aids (never gameplay changes): live enemies are cleared before
 * the forced wave start, the player gets a 45s invulnerability window at
 * scenario start so boss telegraphs can be photographed, and the driver
 * steers the ship in a slow circle so the camera and telegraphs get exercised.
 *
 * `?content=<id>` (contentScene.js) is the same run with any item of the content
 * registry in front of the ship instead of the fixed hero picture; app.js opens
 * it without this file (it works on the published site too). An unknown id
 * lands here as the hero scene.
 *
 * Per CONTEXT D-08 the existing `scripts/benchmarks/performance-baseline.js`
 * Node bench is NOT replaced — it's a synthetic micro-bench. INFRA-01's
 * baseline IS this in-browser harness output.
 *
 * Per CONTEXT D-46 / D-47: no new npm dependencies; no console.log in
 * production paths (debugLog only, gated to dev).
 *
 * The harness is autonomous-mode-safe (CLAUDE.md "calibration plans need
 * human-in-the-loop" rule does NOT apply): it MEASURES, it does not
 * CALIBRATE. The synthesized doc's PASS/FLAG/FAIL bands are ADVISORY
 * baselines per CONTEXT D-11 — Phase 6b promotes them into gate values.
 */

import { debugLog } from '../core/debugLogging.js';
import { GAME_WIDTH } from '../core/GameConstants.js';
import { applyBaseTransform } from '../core/viewport.js';
import {
  freezeSpawner,
  jumpToLayer,
  NO_LEVEL_UP_XP,
  SCENE_SEED,
  spawnViaFactory,
  undoWhenRunEnds,
  useSceneSeed,
  waitForServices,
} from './contentScene.js';
import { startRun } from './replaySession.js';

// CONTEXT D-10: scenario inventory. `wave: 'boss'` is the sentinel that
// triggers boss-wave force-advance; numeric values name an explicit wave.
const SCENARIOS = Object.freeze({
  'cold-open': { wave: 1, upgrades: 0, durationSec: 30 },
  'mid-game': { wave: 5, upgrades: 7, durationSec: 60 },
  'boss-arena': { wave: 'boss', upgrades: 7, durationSec: 90 },
  'late-stress': { wave: 10, upgrades: 15, durationSec: 60 },
  // `?scene=hero` — fixed art-review picture on real entities (no capture).
  hero: { wave: 1, upgrades: 0, durationSec: 60, hero: true },
});

const SCENARIO_NAMES = Object.keys(SCENARIOS);

// Driver tick cadence. 60Hz aligns with the existing scriptedPlayer helper
// (its FIRE_INTERVAL_TICKS is denominated in 60fps ticks per Phase 0
// FIX-04 calibration in tests/__helpers__/scriptedPlayer.js).
const DRIVER_TICK_DT = 1 / 60;
const DRIVER_TICK_MS = (1000 / 60).toFixed(2); // ~16.67ms

// Reasonable upgrade IDs the harness rotates through when forcing
// progression state. Read from src/data/upgrades/*.js — these are guaranteed
// real IDs at this commit. The Discretion-clause choice (Task 1 step 6):
// fill the appliedUpgrades Map directly rather than introduce a new prod-path
// API on ProgressionSystem per CONTEXT D-49.
const HARNESS_UPGRADE_IDS = Object.freeze([
  'plasma',
  'multishot',
  'targeting_suite',
  'shield',
  'deflector_shield',
  'propulsors',
  'rcs_system',
  'braking_system',
  'magfield',
]);

/**
 * Parses the `?profile=<scenario>` URL flag. Returns the scenario name when
 * it matches the whitelist, null otherwise. Mirrors the URL-flag detection
 * shape in `src/core/debugLogging.js` (CONTEXT pattern).
 */
function getScenarioFromURL() {
  if (typeof window === 'undefined' || !window.location) {
    return null;
  }

  try {
    const params = new URLSearchParams(window.location.search);
    // A ?content= id app.js could not open (unknown, warned once): the
    // plain hero scene instead.
    if (params.has('content') || params.get('scene') === 'hero') {
      return 'hero';
    }
    if (!params.has('profile')) {
      return null;
    }

    const value = params.get('profile');
    if (SCENARIO_NAMES.includes(value)) {
      return value;
    }

    debugLog(
      `[profileHarness] Unknown scenario "${value}"; ignoring (valid: ${SCENARIO_NAMES.join(', ')})`
    );
    return null;
  } catch (error) {
    console.warn('[profileHarness] Failed to parse ?profile flag:', error);
    return null;
  }
}

/**
 * Returns the YYYY-MM-DD slice of today's ISO timestamp.
 */
function isoDate() {
  return new Date().toISOString().slice(0, 10);
}

/**
 * Force-injects `targetCount` upgrade entries into a live ProgressionSystem.
 * Stacks ranks on the first IDs when targetCount exceeds the helper pool.
 * Per CONTEXT D-49 this mutates `progressionService.appliedUpgrades` (a Map)
 * directly rather than adding a new prod-path helper.
 */
function forceProgressionUpgrades(progressionService, targetCount) {
  if (!progressionService || targetCount <= 0) return;
  const applied =
    progressionService.appliedUpgrades instanceof Map
      ? progressionService.appliedUpgrades
      : null;
  if (!applied) {
    debugLog(
      '[profileHarness] progression.appliedUpgrades is not a Map — skipping upgrade force'
    );
    return;
  }
  for (let i = 0; i < targetCount; i++) {
    const id = HARNESS_UPGRADE_IDS[i % HARNESS_UPGRADE_IDS.length];
    const currentRank = applied.get(id) || 0;
    applied.set(id, currentRank + 1);
  }
  debugLog(
    `[profileHarness] Forced ${targetCount} upgrade entries on progression (${applied.size} unique IDs)`
  );
}

/**
 * Force-advances the wave counter on a WaveManager-shaped service. The exact
 * field is `currentWave`; `wave: 'boss'` jumps to layer 5, the first Warden
 * layer in `src/data/layers.js`. Failures
 * are debug-logged, not thrown — the harness still measures real frames.
 */
function forceWaveNumber(enemiesService, requestedWave) {
  if (!enemiesService) return;
  const waveManager = enemiesService.waveManager;
  if (!waveManager) {
    debugLog(
      '[profileHarness] enemies.waveManager unavailable — skipping wave force'
    );
    return;
  }
  const numericWave =
    requestedWave === 'boss'
      ? 5
      : Number.isFinite(requestedWave)
        ? requestedWave
        : 1;
  try {
    // Mutate the field directly. If a future refactor adds a setter, the
    // field assignment still works because Object property writes call the
    // setter transparently.
    waveManager.currentWave = numericWave;
    if (numericWave > 1) {
      // The run already started wave 1: restart as the requested wave, on a
      // clear arena.
      jumpToLayer(enemiesService, numericWave);
    }
    debugLog(`[profileHarness] Forced wave currentWave=${numericWave}`);
  } catch (error) {
    debugLog('[profileHarness] Failed to force wave number:', error);
  }
}

// `?scene=hero` layout, logical 800x600 field.
const HERO_ASTEROIDS = Object.freeze([
  { size: 'large', variant: 'common', x: 330, y: 170, vx: 5, vy: 3 },
  { size: 'medium', variant: 'volatile', x: 560, y: 420, vx: -4, vy: -3 },
  { size: 'small', variant: 'common', x: 680, y: 130, vx: -3, vy: 4 },
]);
const HERO_ORBS = Object.freeze([
  [640, 380],
  [700, 400],
  [720, 440],
  [660, 450],
  [690, 470],
  [640, 420],
]);
const HERO_PLAYER = Object.freeze({ x: 300, y: 300, driftSpeed: 14 });

/**
 * Composes the hero scene through the public spawn paths: factory-backed
 * enemies, createXPOrb, a frozen wave manager and an unreachable level-up.
 * Returns the call that unfreezes the wave manager.
 */
export function composeHeroScene({ player, enemies, progression, xpOrbs }) {
  enemies.releaseAllAsteroidsToPool();
  const unfreezeSpawner = freezeSpawner(enemies.waveManager);
  progression.experienceToNext = NO_LEVEL_UP_XP;

  const spawn = (type, config) => spawnViaFactory(enemies, type, config);
  HERO_ASTEROIDS.forEach((config) => spawn('asteroid', config));
  spawn('drone', { x: 690, y: 100 });
  spawn('hunter', { x: 520, y: 250 });
  HERO_ORBS.forEach(([x, y]) => xpOrbs.createXPOrb(x, y, 5));

  player.position.x = HERO_PLAYER.x;
  player.position.y = HERO_PLAYER.y;
  player.angle = 0;
  player.setInvulnerableTimer(60);
  return unfreezeSpawner;
}

/**
 * Paints a single-line completion overlay on the game canvas. Best-effort —
 * silently no-ops if Canvas2D is unavailable.
 */
function paintCompletionOverlay(scenario, filename) {
  if (typeof document === 'undefined') return;
  try {
    const canvas = document.getElementById('game-canvas');
    if (!canvas || typeof canvas.getContext !== 'function') return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const text = `scenario complete — ${filename}`;
    applyBaseTransform(ctx);
    ctx.fillStyle = 'rgba(0, 0, 0, 0.7)';
    ctx.fillRect(0, 0, GAME_WIDTH, 28);
    ctx.fillStyle = '#0f0';
    ctx.font = '14px monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, GAME_WIDTH / 2, 14);
  } catch (error) {
    debugLog('[profileHarness] Could not paint completion overlay:', error);
  }
}

/**
 * Runs the scripted-player driver for `durationSec` simulated seconds, or
 * until `driver.bossKilled === true` for boss-arena, or until the run ends
 * (menu, death, victory). Uses setInterval at 60Hz cadence.
 */
export function runScenarioDriver(
  driver,
  scenario,
  durationSec,
  player,
  eventBus
) {
  return new Promise((resolve) => {
    let simulatedSeconds = 0;
    const stop = () => {
      clearInterval(intervalId);
      resolve();
    };
    undoWhenRunEnds(eventBus, stop);
    const intervalId = setInterval(() => {
      try {
        if (scenario === 'hero' && player?.velocity) {
          // Gentle rightward drift with the main thruster lit.
          player.angle = 0;
          player.velocity.vx = HERO_PLAYER.driftSpeed;
          player.velocity.vy = 0;
          // Modern controls move on screen axes: `right` keeps the hull on its
          // rightward drift; `up` would turn it to face the top of the screen.
          if (player.movementInput.cachedMovementInput)
            player.movementInput.cachedMovementInput.right = true;
        } else if (player?.velocity) {
          // Slow circular drift (scenario-only) to exercise camera/telegraphs.
          const heading = simulatedSeconds * 0.6;
          player.velocity.vx = Math.cos(heading) * 40;
          player.velocity.vy = Math.sin(heading) * 40;
          player.angle = heading;
        }
        driver.update(DRIVER_TICK_DT);
      } catch (error) {
        debugLog('[profileHarness] driver.update threw:', error);
      }
      simulatedSeconds += DRIVER_TICK_DT;
      const bossExit = scenario === 'boss-arena' && driver.bossKilled;
      if (simulatedSeconds >= durationSec || bossExit) {
        stop();
      }
    }, Number(DRIVER_TICK_MS));
  });
}

/**
 * Public entry point. Called from src/app.js after initializeDevStatsPanel()
 * and BEFORE init(). Mutates `gameState.randomSeed` synchronously when
 * activated so the downstream GameSessionService.deriveInitialSeed() picks
 * up the harness seed (CONTEXT D-09 integration point).
 *
 * @param {{ gameState: object, performanceMonitor: object }} deps
 * @returns {{ active: boolean, scenario?: string }}
 */
export function activateProfileHarness({
  gameState,
  performanceMonitor,
  getServices,
} = {}) {
  const scenario = getScenarioFromURL();
  if (!scenario) {
    return { active: false };
  }
  if (!gameState || !performanceMonitor) {
    debugLog(
      '[profileHarness] Missing gameState or performanceMonitor — refusing to activate'
    );
    return { active: false };
  }

  useSceneSeed(gameState);
  debugLog(
    `[profileHarness] Activating scenario "${scenario}"; seed=0x${SCENE_SEED.toString(16).toUpperCase()}`
  );

  const config = SCENARIOS[scenario] ?? {};

  // Defer the scenario driver past the synchronous return so init() can
  // run first and populate bootstrapped services. setTimeout(..., 0) yields
  // the current macrotask before scheduling the deferred work.
  setTimeout(() => {
    void runDeferredScenario({
      scenario,
      config,
      performanceMonitor,
      getServices,
    });
  }, 0);

  return { active: true, scenario };
}

/**
 * Deferred scenario orchestration. Separated from `activateProfileHarness`
 * so its async path doesn't affect the synchronous return shape (which
 * src/app.js wiring depends on).
 */
async function runDeferredScenario({
  scenario,
  config,
  performanceMonitor,
  getServices,
}) {
  try {
    performanceMonitor.enableAutoLog(1000);
    debugLog(
      `[profileHarness] Auto-log enabled at 1000ms cadence; awaiting scenario "${scenario}"`
    );

    const services = await waitForServices(getServices);
    let driver = null;

    if (services) {
      try {
        // A test helper: dev only, like this file.
        const { createScriptedPlayer } = await import(
          '../../tests/__helpers__/scriptedPlayer.js'
        );

        const player = services['player'] || services.player || null;
        const combat = services['combat'] || services.combat || null;
        const enemies = services['enemies'] || services.enemies || null;
        const progression =
          services['progression'] || services.progression || null;

        await startRun(enemies);
        if (config.hero) {
          const unfreezeSpawner = composeHeroScene({
            player,
            enemies,
            progression,
            xpOrbs: services['xp-orbs'],
          });
          undoWhenRunEnds(services['event-bus'], unfreezeSpawner);
        } else {
          forceProgressionUpgrades(progression, config.upgrades);
          forceWaveNumber(enemies, config.wave);
          player?.setInvulnerableTimer?.(45);
        }

        if (player && combat) {
          driver = createScriptedPlayer({ player, combat, enemies });
          debugLog(
            `[profileHarness] Scripted driver constructed for "${scenario}"`
          );
        } else {
          debugLog(
            '[profileHarness] player/combat unavailable — auto-log will capture developer-driven frames only'
          );
        }
      } catch (error) {
        debugLog(
          '[profileHarness] scriptedPlayer dynamic import / driver construction failed:',
          error
        );
      }
    } else {
      debugLog(
        '[profileHarness] No services exposed on window — auto-log will capture developer-driven frames only'
      );
    }

    if (driver) {
      await runScenarioDriver(
        driver,
        scenario,
        config.durationSec,
        services.player,
        services['event-bus']
      );
    } else {
      // No driver: still hold for the scenario duration so the auto-log
      // captures the full target window. The developer can play manually
      // during this period; the PerformanceMonitor records real frames.
      await new Promise((resolve) =>
        setTimeout(resolve, config.durationSec * 1000)
      );
    }

    // The hero scene is an art-review picture: nothing to save to disk.
    if (config.hero) return;

    const filename = `profile-${scenario}-${isoDate()}.json`;
    try {
      performanceMonitor.downloadLogs(filename);
      debugLog(`[profileHarness] Downloaded ${filename}`);
    } catch (error) {
      debugLog('[profileHarness] downloadLogs failed:', error);
    }
    paintCompletionOverlay(scenario, filename);
  } catch (error) {
    console.warn('[profileHarness] Deferred scenario failed:', error);
  }
}
