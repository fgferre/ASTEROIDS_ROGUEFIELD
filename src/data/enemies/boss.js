// src/data/enemies/boss.js

import { deepFreeze } from '../../utils/deepFreeze.js';
import { getContent, listContent } from '../../content/registry.js';

/**
 * The files in src/content/bosses/ of the given tiers, by `order`: each file
 * names its list with `tier` ('warden', 'sentinel', 'sovereign', 'herald').
 */
export const bossFilesOf = (...tiers) =>
  listContent('bosses').filter(({ tier }) => tiers.includes(tier));

const prime = getContent('bosses', 'prime');

/**
 * Boss enemy configuration following canonical schema.
 *
 */

// === BOSS CONFIGURATION ===

/**
 * Immutable configuration describing the boss enemy's combat phases,
 * behaviors, and scaling parameters.
 *
 * @deprecated Use BOSS_COMPONENTS for component-based configs
 *
 * @typedef {object} BossConfig
 * @property {string} key
 * @property {string} displayName
 * @property {number} radius
 * @property {number} safeDistance
 * @property {number} entryPadding
 * @property {number} entryDriftSpeed
 * @property {number} health
 * @property {number} healthScaling
 * @property {number} acceleration
 * @property {number} contactDamage
 * @property {number} projectileDamage
 * @property {number} spreadProjectileCount
 * @property {number} spreadProjectileSpeed
 * @property {number} spreadCooldown - Spread pattern cooldown (replaces spreadInterval)
 * @property {number} spreadVariance
 * @property {number} spreadArc
 * @property {number} spreadAngleVariance
 * @property {number} volleyBurstSize
 * @property {number} volleyShotDelay
 * @property {number} volleyCooldown - Volley pattern cooldown (replaces volleyInterval)
 * @property {number} volleyVariance
 * @property {number} volleyProjectileSpeed
 * @property {number} volleySpread
 * @property {string[]} minionTypes
 * @property {number} spawnCooldown - Minion spawn cooldown (replaces spawnInterval)
 * @property {number} spawnVariance
 * @property {number} chargeCooldown
 * @property {number} chargeDuration
 * @property {number} chargeRecovery
 * @property {number} chargeSpeedMultiplier
 * @property {number} chargeProjectileCount
 * @property {number} chargeProjectileSpeed
 * @property {number} chargeProjectileVariance
 * @property {number} chargeAimVariance
 * @property {number[]} phaseThresholds
 * @property {number} phaseCount
 * @property {number} invulnerabilityDuration
 * @property {number} [spreadInterval] - @deprecated Use spreadCooldown instead
 * @property {number} [volleyInterval] - @deprecated Use volleyCooldown instead
 * @property {number} [spawnInterval] - @deprecated Use spawnCooldown instead
 */
export const BOSS_CONFIG = deepFreeze(prime.config);

/**
 * Component configuration that assembles the boss enemy from modular behaviors.
 * Movement, collision and health management are delegated to
 * reusable components defined here; the boss class owns its attacks (fan,
 * volley, charge with telegraphs) and minion control per phase.
 *
 * @typedef {object} BossComponents
 * @property {object} movement - Seeking movement strategy configuration
 * @property {object} collision - Collision radius/response parameters
 * @property {object} health - Health/armor/phase configuration
 */
export const BOSS_COMPONENTS = deepFreeze(prime.components);

// === WARDENS ===

// Three Wardens, one per biome (docs/NORTE.md §7 pillar 2). All keep
// `type: 'boss'` (HUD, audio, rewards, victory); `bossKind` picks the class
// (src/modules/enemies/types/wardens.js) and the 3D look. Numbers: proposta
// 18/10 — the owner's play decides.
export const BOSS_BY_LAYER = deepFreeze({
  5: 'prime',
  10: 'choir',
  15: 'null',
});
const WARDEN_CYCLE = ['prime', 'choir', 'null'];

/** Warden kind for a layer: the table, then prime/choir/null every 5 layers. */
export function bossKindForLayer(layer) {
  const kind = BOSS_BY_LAYER[layer];
  if (kind) return kind;
  const slot = Math.max(1, Math.floor(layer / 5)) - 1;
  return WARDEN_CYCLE[slot % WARDEN_CYCLE.length];
}

// A boss kind's entry: its content file without the registry's `order`, the
// Codex's `codex` (src/data/codex.js) and Prime's shared `config` and
// `components`.
const kindsOf = (files) =>
  Object.fromEntries(
    files.map(
      ({
        id,
        order: _order,
        codex: _codex,
        config: _config,
        components: _components,
        ...kind
      }) => [id, kind]
    )
  );

// The three kinds, `tier: 'warden'` in their files, by `order`. A Warden's
// entry has no `tier` (bossTier reads none as 'warden'). Prime also carries
// the shared `config` and `components` (BOSS_CONFIG and BOSS_COMPONENTS
// above), which are not part of a kind's entry.
export const WARDEN_KINDS = deepFreeze(
  kindsOf(bossFilesOf('warden').map(({ tier: _tier, ...warden }) => warden))
);

// Sentinels: the boss that ends a sector (CONTENT.md "Boss"). Same `type:
// 'boss'` as a Warden, `tier: 'sentinel'` in its file; never in BOSS_BY_LAYER,
// the cycle, Boss Rush or the Warden achievements: a sector asks for one by
// kind (`bossKind`). Sovereign, the campaign's last boss, is asked for the
// same way and ranks above the Wardens (`tier: 'sovereign'`). By `order`.
export const SENTINEL_KINDS = deepFreeze(
  kindsOf(bossFilesOf('sentinel', 'sovereign'))
);

/** Every boss kind, Wardens and Sentinels: what a `bossKind` can name. */
export const BOSS_KINDS = deepFreeze({ ...WARDEN_KINDS, ...SENTINEL_KINDS });

/** 'warden', 'sentinel' or 'sovereign': the word the HUD and the lines use. */
export function bossTier(kind) {
  return BOSS_KINDS[kind]?.tier ?? 'warden';
}

/** The enemy type a boss kind is built as: Prime is 'boss', any other 'boss-<kind>'. */
export function bossFactoryKey(kind) {
  return kind === 'prime' ? 'boss' : `boss-${kind}`;
}

/** Components for a boss kind: the shared set with its own movement. */
export function wardenComponents(kind) {
  const warden = BOSS_KINDS[kind];
  if (!warden?.movementPhases) return BOSS_COMPONENTS;
  return {
    ...BOSS_COMPONENTS,
    movement: { ...BOSS_COMPONENTS.movement, ...warden.movementPhases[0] },
    movementPhases: warden.movementPhases,
    collision: { ...BOSS_COMPONENTS.collision, radius: warden.radius },
  };
}

// === BOSS PHYSICS ===

/**
 * Physics tuning and damage values for boss interactions.
 * @typedef {object} BossPhysicsConfig
 * @property {number} spatialPadding
 * @property {number} collisionPadding
 * @property {number} contactKnockback
 * @property {number} contactCooldownMs
 * @property {number} chargeKnockback
 * @property {number} chargeBossSlow
 * @property {number} chargeDamageBonus
 * @property {number} chargeCooldownMs
 * @property {number} areaDamage
 * @property {number} areaForce
 * @property {number} areaRadiusMultiplier
 */
export const BOSS_PHYSICS_CONFIG = deepFreeze({
  spatialPadding: 24,
  collisionPadding: 18,
  contactKnockback: 140,
  contactCooldownMs: 140,
  chargeKnockback: 520,
  chargeBossSlow: 320,
  chargeDamageBonus: 18,
  chargeCooldownMs: 260,
  areaDamage: 48,
  areaForce: 360,
  areaRadiusMultiplier: 2.35,
  contactShake: Object.freeze({ intensity: 10, duration: 0.35 }),
  chargeShake: Object.freeze({ intensity: 16, duration: 0.6 }),
  areaShake: Object.freeze({ intensity: 12, duration: 0.45 }),
});

// === BOSS EFFECTS PRESETS ===
// NOTE: These presets are purely visual and remain colocated with the boss data for
// easier balancing. visual.js re-exports them to preserve existing visual imports.

/**
 * Visual effect presets applied during key boss events (entrance, phase
 * transitions, defeat sequences).
 */
export const BOSS_EFFECTS_PRESETS = deepFreeze({
  entrance: Object.freeze({
    swirl: Object.freeze({
      count: 48,
      innerRadius: 42,
      outerRadius: 120,
      speed: Object.freeze({ min: 80, max: 150 }),
      size: Object.freeze({ min: 2.2, max: 3.4 }),
      life: Object.freeze({ min: 0.5, max: 0.8 }),
    }),
    burst: Object.freeze({
      rings: 2,
      particlesPerRing: 22,
      radiusStep: 44,
      speed: Object.freeze({ min: 140, max: 220 }),
      size: Object.freeze({ min: 2.8, max: 4.2 }),
      life: Object.freeze({ min: 0.45, max: 0.75 }),
    }),
    dust: Object.freeze({
      count: 28,
      speed: Object.freeze({ min: 40, max: 90 }),
      size: Object.freeze({ min: 3.2, max: 5.2 }),
      life: Object.freeze({ min: 0.8, max: 1.4 }),
    }),
    colors: Object.freeze({
      core: '#ff6b9c',
      accent: '#ffe066',
      trail: '#ff9f1c',
      smoke: 'rgba(255, 255, 255, 0.24)',
      flash: 'rgba(255, 160, 220, 0.45)',
    }),
    shockwave: Object.freeze({
      radius: 420,
      duration: 0.75,
      baseWidth: 34,
      maxAlpha: 0.7,
      shadowColor: 'rgba(255, 120, 200, 0.45)',
      shadowBlur: 45,
      fillColor: 'rgba(255, 120, 200, 0.12)',
      widthFade: 0.7,
      easingPower: 1.3,
    }),
    screenFlash: Object.freeze({
      color: 'rgba(255, 140, 220, 0.4)',
      duration: 0.45,
      intensity: 0.32,
    }),
    freezeFrame: Object.freeze({ duration: 0.18, fade: 0.2 }),
  }),
  // Where a Warden crosses the edge on its entrance, in its recipe's colour:
  // sparks run along the edge both ways and a small ring. World units and
  // seconds: the world is slowed then (its recipe's `world`). Proposta 19/10.
  arrivalFlare: Object.freeze({
    sparks: 28,
    speed: Object.freeze({ min: 420, max: 900 }),
    spread: 60,
    size: Object.freeze({ min: 2.4, max: 4 }),
    life: Object.freeze({ min: 0.25, max: 0.45 }),
    ring: Object.freeze({ radius: 160, duration: 0.4, baseWidth: 16 }),
  }),
  phaseTransition: Object.freeze({
    burst: Object.freeze({
      count: 48,
      speed: Object.freeze({ min: 160, max: 280 }),
      size: Object.freeze({ min: 2.2, max: 3.4 }),
      life: Object.freeze({ min: 0.35, max: 0.65 }),
    }),
    petals: Object.freeze({
      count: 16,
      radius: 110,
      angularJitter: 0.3,
      speed: Object.freeze({ min: 60, max: 120 }),
      size: Object.freeze({ min: 2.6, max: 3.6 }),
      life: Object.freeze({ min: 0.4, max: 0.75 }),
    }),
    embers: Object.freeze({
      count: 24,
      speed: Object.freeze({ min: 35, max: 70 }),
      size: Object.freeze({ min: 2.4, max: 3.4 }),
      life: Object.freeze({ min: 1.1, max: 1.6 }),
    }),
    colors: Object.freeze({
      core: '#ffd166',
      accent: '#5cc8ff',
      smoke: 'rgba(255, 255, 255, 0.28)',
      flash: 'rgba(255, 255, 255, 0.6)',
    }),
    shockwave: Object.freeze({
      radius: 360,
      duration: 0.6,
      baseWidth: 26,
      maxAlpha: 0.65,
      shadowColor: 'rgba(255, 255, 255, 0.45)',
      shadowBlur: 35,
      fillColor: 'rgba(255, 255, 255, 0.12)',
      widthFade: 0.65,
      easingPower: 1.4,
    }),
    screenFlash: Object.freeze({
      color: 'rgba(255, 255, 255, 0.55)',
      duration: 0.36,
      intensity: 0.28,
    }),
    freezeFrame: Object.freeze({ duration: 0.3, fade: 0.25 }),
    slowMotion: Object.freeze({ scale: 0.6, hold: 0.16, duration: 0.6 }),
  }),
  defeated: Object.freeze({
    debris: Object.freeze({
      count: 60,
      speed: Object.freeze({ min: 180, max: 320 }),
      size: Object.freeze({ min: 2.8, max: 4.6 }),
      life: Object.freeze({ min: 0.9, max: 1.4 }),
    }),
    sparks: Object.freeze({
      count: 90,
      speed: Object.freeze({ min: 260, max: 400 }),
      size: Object.freeze({ min: 2.4, max: 3.8 }),
      life: Object.freeze({ min: 0.5, max: 0.85 }),
    }),
    embers: Object.freeze({
      count: 32,
      speed: Object.freeze({ min: 30, max: 60 }),
      size: Object.freeze({ min: 3.2, max: 4.4 }),
      life: Object.freeze({ min: 1.5, max: 2.2 }),
    }),
    smoke: Object.freeze({
      count: 26,
      speed: Object.freeze({ min: 20, max: 55 }),
      size: Object.freeze({ min: 18, max: 26 }),
      life: Object.freeze({ min: 1.6, max: 2.8 }),
    }),
    colors: Object.freeze({
      core: '#ff6b9c',
      accent: '#ffe066',
      flash: '#ffffff',
      smoke: 'rgba(240, 240, 255, 0.25)',
    }),
    shockwave: Object.freeze({
      radius: 520,
      duration: 0.95,
      baseWidth: 42,
      maxAlpha: 0.8,
      shadowColor: 'rgba(255, 255, 255, 0.5)',
      shadowBlur: 50,
      fillColor: 'rgba(255, 255, 255, 0.18)',
      widthFade: 0.7,
      easingPower: 1.2,
    }),
    secondaryShockwave: Object.freeze({
      radius: 360,
      duration: 0.7,
      baseWidth: 22,
      maxAlpha: 0.55,
      fillColor: 'rgba(255, 170, 220, 0.18)',
      widthFade: 0.6,
      easingPower: 1.6,
    }),
    screenFlash: Object.freeze({
      color: 'rgba(255, 255, 255, 0.7)',
      duration: 0.6,
      intensity: 0.5,
    }),
    // fade 0.3: the speed the fall ran at when a second, hard-coded stop
    // (0.5 s from 30 %) landed with this one (21/11); the game time is unchanged
    freezeFrame: Object.freeze({ duration: 0.5, fade: 0.3 }),
    slowMotion: Object.freeze({ scale: 0.38, hold: 0.32, duration: 1.1 }),
  }),
});

// === BOSS SCREEN SHAKES ===
// NOTE: Screen shake presets stay alongside the boss configuration while being
// re-exported by visual.js for backwards compatibility with rendering systems.

/**
 * Screen shake presets triggered by boss events.
 */
export const BOSS_SCREEN_SHAKES = deepFreeze({
  spawn: Object.freeze({ intensity: 18, duration: 0.65, preset: 'bossSpawn' }),
  phaseChange: Object.freeze({
    intensity: 14,
    duration: 0.5,
    preset: 'bossPhaseChange',
  }),
  defeated: Object.freeze({
    intensity: 24,
    duration: 0.85,
    preset: 'bossDefeated',
  }),
});

// === BOSS REWARDS ===

/**
 * Reward distribution granted when the boss is defeated.
 * @typedef {object} BossRewards
 * @property {number} baseOrbs
 * @property {number} totalXP
 * @property {number} healthHeartChance
 */
export const BOSS_REWARDS = deepFreeze({
  baseOrbs: 10,
  totalXP: 500,
  healthHeartChance: 0.25,
});
