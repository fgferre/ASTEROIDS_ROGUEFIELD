// src/data/enemies/asteroid-configs.js

import { deepFreeze } from '../../utils/deepFreeze.js';
import { PALETTE, withAlpha } from '../constants/palette.js';

/**
 * Asteroid configurations use a variant-based system rather than the
 * component-based system used by other enemies (drone, hunter, mine, boss).
 *
 * However, field naming follows the same conventions as the enemy configs:
 * - Movement: Use `maxSpeed` (not `speed`)
 * - Weapon/Behavior: Use `cooldown` (not `interval` or `fireRate`)
 *
 */

// === CRACK PROFILES ===
// The debris a rock throws when it reaches a crack stage (CrackEffects), one
// entry per stage. `cracks`: how many glowing crack streaks, [min, max];
// `ring` of them run around the rock instead of out from its middle;
// `burst`: `shards` debris chips, and `sparks + cracks * 0.3` loose sparks.
// The numbers are the counts the old 2D crack drawings gave (28/11/2026).
export const ASTEROID_CRACK_PROFILES = deepFreeze({
  default: [
    { cracks: [4, 4], ring: 0, burst: { cracks: 4, sparks: 2, shards: 0 } },
    { cracks: [11, 13], ring: 5, burst: { cracks: 6, sparks: 4, shards: 1 } },
    { cracks: [17, 19], ring: 7, burst: { cracks: 8, sparks: 6, shards: 3 } },
  ],
  denseCore: [
    { cracks: [10, 10], ring: 4, burst: { cracks: 5, sparks: 1, shards: 1 } },
    { cracks: [13, 15], ring: 6, burst: { cracks: 7, sparks: 2, shards: 2 } },
    { cracks: [18, 20], ring: 8, burst: { cracks: 9, sparks: 3, shards: 3 } },
  ],
  volatile: [
    { cracks: [6, 6], ring: 0, burst: { cracks: 5, sparks: 2, shards: 1 } },
    { cracks: [14, 15], ring: 6, burst: { cracks: 8, sparks: 3, shards: 2 } },
    { cracks: [17, 19], ring: 7, burst: { cracks: 10, sparks: 4, shards: 3 } },
  ],
  parasite: [
    { cracks: [6, 6], ring: 0, burst: { cracks: 5, sparks: 1, shards: 1 } },
    { cracks: [12, 14], ring: 5, burst: { cracks: 7, sparks: 2, shards: 2 } },
    { cracks: [17, 19], ring: 7, burst: { cracks: 9, sparks: 3, shards: 3 } },
  ],
  crystal: [
    { cracks: [13, 13], ring: 6, burst: { cracks: 6, sparks: 2, shards: 1 } },
    { cracks: [17, 19], ring: 8, burst: { cracks: 8, sparks: 3, shards: 2 } },
    { cracks: [22, 25], ring: 10, burst: { cracks: 10, sparks: 4, shards: 3 } },
  ],
});

// === FRAGMENT RULES ===
// Used by FragmentationSystem to generate fragments when enemies are destroyed.
// Each variant defines fragmentation behavior (count, velocity, spread, etc.).
/**
 * Fragment generation rules for asteroid destruction.
 *
 * Used by FragmentationSystem.generateFragments(entity, rules)
 *
 * @property {string} key - Unique identifier for the rule set
 * @property {number} inheritVelocity - Fraction of parent velocity inherited (0-1)
 * @property {number} angleJitter - Angular spread of fragments in radians
 * @property {[number, number]} radialDistanceRange - Spawn distance from parent [min, max] as fraction of radius
 * @property {number} radialOffsetJitter - Random offset in spawn angle
 * @property {Object} speedMultiplierBySize - Speed multiplier ranges per size
 * @property {Object} countBySize - Fragment count ranges per size
 * @property {number} maxGeneration - Maximum fragmentation depth
 *
 * @example
 * const fragments = FragmentationSystem.generateFragments(
 *   asteroid,
 *   ASTEROID_FRAGMENT_RULES.volatile,
 * );
 */
export const ASTEROID_FRAGMENT_RULES = deepFreeze({
  default: {
    key: 'default',
    inheritVelocity: 0.42,
    angleJitter: 0.45,
    radialDistanceRange: [0.48, 0.92],
    radialOffsetJitter: 0.18,
    speedMultiplierBySize: {
      large: [0.82, 1.12],
      medium: [0.92, 1.22],
      small: [1, 1],
    },
    countBySize: {
      large: [3, 4],
      medium: [2, 3],
      small: [0, 0],
    },
    maxGeneration: 3,
  },
  denseCore: {
    key: 'denseCore',
    inheritVelocity: 0.34,
    angleJitter: 0.32,
    radialDistanceRange: [0.42, 0.78],
    radialOffsetJitter: 0.12,
    speedMultiplierBySize: {
      large: [0.7, 0.95],
      medium: [0.82, 1.08],
      small: [1, 1],
    },
    countBySize: {
      large: [2, 3],
      medium: [2, 2],
      small: [0, 0],
    },
    maxGeneration: 3,
  },
  volatile: {
    key: 'volatile',
    inheritVelocity: 0.55,
    angleJitter: 0.6,
    radialDistanceRange: [0.55, 1.05],
    radialOffsetJitter: 0.24,
    speedMultiplierBySize: {
      large: [0.95, 1.35],
      medium: [1, 1.35],
      small: [1, 1],
    },
    countBySize: {
      large: [3, 4],
      medium: [3, 4],
      small: [0, 0],
    },
    maxGeneration: 3,
  },
  parasite: {
    key: 'parasite',
    inheritVelocity: 0.5,
    angleJitter: 0.5,
    radialDistanceRange: [0.5, 0.9],
    radialOffsetJitter: 0.2,
    speedMultiplierBySize: {
      large: [0.9, 1.25],
      medium: [0.95, 1.25],
      small: [1, 1],
    },
    countBySize: {
      large: [3, 4],
      medium: [3, 3],
      small: [0, 0],
    },
    maxGeneration: 3,
  },
  crystal: {
    key: 'crystal',
    inheritVelocity: 0.4,
    angleJitter: 0.28,
    radialDistanceRange: [0.48, 0.86],
    radialOffsetJitter: 0.16,
    speedMultiplierBySize: {
      large: [0.82, 1.08],
      medium: [0.88, 1.12],
      small: [1, 1],
    },
    countBySize: {
      large: [4, 4],
      medium: [3, 4],
      small: [0, 0],
    },
    maxGeneration: 3,
  },
});

// === ORB VALUE SYSTEM ===
// Each orb has FIXED value of 5 XP (tier 1 blue orb)
// Reward is calculated by NUMBER OF ORBS, not XP directly

export const ORB_VALUE = 5;

// Base orbs = 1 for all sizes (size multiplier defines actual count)
export const ASTEROID_BASE_ORBS = Object.freeze({
  large: 1,
  medium: 1,
  small: 1,
});

// Size factor: how many orbs each size drops (multiplicative)
export const ASTEROID_SIZE_ORB_FACTOR = Object.freeze({
  large: 3.0, // 3x orbs
  medium: 2.0, // 2x orbs (baseline)
  small: 1.0, // 1x orbs
});

export const ASTEROID_ORB_DROP_MULTIPLIER = Object.freeze({
  large: 2.0,
  medium: 1.0,
  small: 0.6,
});

// === ASTEROID VARIANTS ===
export const ASTEROID_VARIANTS = deepFreeze({
  common: {
    key: 'common',
    displayName: 'Standard',
    allowedSizes: ['large', 'medium', 'small'],
    hpMultiplier: 1.0,
    speedMultiplier: 1.0,
    massMultiplier: 1.0,
    movementStrategy: 'linear',

    // NEW ORB SYSTEM:
    orbMultiplier: 1.0, // Base multiplier (size × stats × rarity)
    statsFactor: 1.0, // HP × speed × danger = 1.0 × 1.0 × 1.0
    rarityBonus: 1.0, // Common = baseline (70% spawn)

    crackProfile: 'default',
    fragmentProfile: 'default',
    colors: {
      fill: PALETTE.rock,
      stroke: PALETTE.rockShadow,
      cracks: PALETTE.shot,
      glow: withAlpha(PALETTE.shot, 0.6),
    },
    drops: {
      baseSplit: 1,
      extraOrbs: [],
    },
  },
  iron: {
    key: 'iron',
    displayName: 'Armored',
    allowedSizes: ['large', 'medium', 'small'],
    hpMultiplier: 1.3,
    speedMultiplier: 0.85,
    massMultiplier: 1.2,
    movementStrategy: 'linear',

    // NEW ORB SYSTEM:
    orbMultiplier: 2.53, // stats × rarity = 1.1 × 2.3
    statsFactor: 1.1, // HP × speed × danger = 1.3 × 0.85 × 1.0
    rarityBonus: 2.3, // 8% spawn rate

    crackProfile: 'default',
    fragmentProfile: 'default',
    colors: {
      fill: PALETTE.hullLit,
      stroke: PALETTE.rockShadow,
      cracks: PALETTE.shot,
      innerGlow: withAlpha(PALETTE.shot, 0.3),
    },
    drops: {
      baseSplit: 1,
      extraOrbs: [],
    },
  },
  denseCore: {
    key: 'denseCore',
    displayName: 'Dense Core',
    allowedSizes: ['large', 'medium'],
    hpMultiplier: 1.8,
    speedMultiplier: 0.65,
    massMultiplier: 1.4,
    movementStrategy: 'linear',

    // NEW ORB SYSTEM:
    orbMultiplier: 2.93, // stats × rarity = 1.17 × 2.5
    statsFactor: 1.17, // HP × speed × danger = 1.8 × 0.65 × 1.0
    rarityBonus: 2.5, // 7% spawn rate

    crackProfile: 'denseCore',
    fragmentProfile: 'denseCore',
    colors: {
      fill: PALETTE.hull, // cooler and darker than plain rock
      tint: PALETTE.neutral,
      stroke: PALETTE.rockShadow,
      cracks: PALETTE.shot,
      innerGlow: withAlpha(PALETTE.shot, 0.4),
    },
    drops: {
      baseSplit: 2,
      extraOrbs: [],
    },
  },
  gold: {
    key: 'gold',
    displayName: 'Golden',
    allowedSizes: ['medium', 'small'],
    hpMultiplier: 0.4, // ULTRA FRÁGIL (vidro!)
    speedMultiplier: 1.8, // ULTRA RÁPIDO (foge!)
    massMultiplier: 0.6,
    movementStrategy: 'linear',

    // NEW ORB SYSTEM:
    orbMultiplier: 4.9, // stats × rarity = 0.72 × 6.8
    statsFactor: 0.72, // HP × speed × danger = 0.4 × 1.8 × 1.0
    rarityBonus: 6.8, // 0.4% spawn rate (ULTRA RARO!)

    crackProfile: 'crystal',
    fragmentProfile: 'crystal',
    colors: {
      fill: PALETTE.rock,
      stroke: PALETTE.rockShadow,
      cracks: PALETTE.xp,
      veins: PALETTE.xp,
      glow: withAlpha(PALETTE.xp, 0.9),
    },
    visual: {
      pulse: {
        speed: 4.0, // Faster pulse
        amount: 0.8,
      },
      glow: {
        baseBlur: 25,
        pulseBlur: 20,
        baseAlpha: 0.7,
        pulseAlpha: 0.5,
      },
    },
    drops: {
      baseSplit: 1,
      extraOrbs: [],
      dropPattern: 'explosion',
    },
  },
  volatile: {
    key: 'volatile',
    displayName: 'Volatile',
    allowedSizes: ['large', 'medium', 'small'],
    hpMultiplier: 0.6,
    speedMultiplier: 1.4,
    massMultiplier: 0.7,
    movementStrategy: 'volatile',

    // NEW ORB SYSTEM:
    orbMultiplier: 5.46, // stats × rarity = 2.1 × 2.6
    statsFactor: 2.1, // HP × speed × danger = 0.6 × 1.4 × 2.5 (explosion!)
    rarityBonus: 2.6, // 6.5% spawn rate

    crackProfile: 'volatile',
    fragmentProfile: 'volatile',
    colors: {
      fill: PALETTE.rock,
      stroke: PALETTE.rockShadow,
      cracks: PALETTE.shot,
      veins: PALETTE.shot,
      pulse: withAlpha(PALETTE.shot, 0.45),
      glow: withAlpha(PALETTE.shot, 0.6),
      innerGlow: withAlpha(PALETTE.shot, 0.5),
    },
    behavior: {
      type: 'volatile',
      fuseTime: 6,
      armTime: 1.6,
      explosion: {
        radius: 85,
        damage: 35,
      },
    },
    visual: {
      pulse: {
        speed: 2.4,
        amount: 0.75,
        fuseBoost: 0.6,
        armedBoost: 0.25,
      },
      glow: {
        baseBlur: 18,
        pulseBlur: 12,
        armedBlur: 10,
        fuseBlur: 8,
        baseAlpha: 0.5,
        pulseAlpha: 0.28,
        armedAlpha: 0.3,
        fuseAlpha: 0.32,
      },
      trail: {
        interval: 0.055,
        minimumInterval: 0.025,
        accelerationFactor: 0.65,
        countRange: [2, 4],
        speedRange: [32, 96],
        sizeRange: [2.2, 3.8],
        lifeRange: [0.26, 0.48],
        spread: Math.PI / 3,
        emberJitter: 6,
        colors: {
          core: 'rgba(255, 200, 130, 0.9)',
          ember: 'rgba(255, 100, 40, 0.85)',
          smoke: 'rgba(60, 24, 10, 0.35)',
        },
      },
    },
    drops: {
      baseSplit: 3, // 3 blue orbs - DANGER = REWARD (26 XP at wave 1)
      extraOrbs: [],
    },
  },
  parasite: {
    key: 'parasite',
    displayName: 'Parasite',
    allowedSizes: ['large', 'medium', 'small'],
    hpMultiplier: 0.8,
    speedMultiplier: 1.2,
    massMultiplier: 0.9,
    movementStrategy: 'parasite',
    movementConfig: {
      acceleration: 180,
      maxSpeed: 160,
      minDistance: 60, // Repulsion distance (behavior.minDistance: 25 is attack range)
    },

    // NEW ORB SYSTEM:
    orbMultiplier: 8.1, // stats × rarity = 2.7 × 3.0
    statsFactor: 2.7, // HP × speed × danger = 0.8 × 1.2 × 2.8 (persegue + contato!)
    rarityBonus: 3.0, // 4.5% spawn rate

    crackProfile: 'parasite',
    fragmentProfile: 'parasite',
    colors: {
      fill: PALETTE.rock,
      stroke: PALETTE.rockShadow,
      cracks: PALETTE.threat,
      veins: PALETTE.threat,
      glow: withAlpha(PALETTE.threat, 0.35),
    },
    behavior: {
      type: 'parasite',
      acceleration: 180,
      maxSpeed: 160,
      minDistance: 25,
      contactDamage: 20,
      cooldown: 1.2,
    },
    visual: {
      pulse: {
        speed: 1.7,
        amount: 0.38,
      },
      colors: {
        fill: 'rgba(120, 120, 130, 0.12)', // [NEO-ARCADE] Darker Hologram
        stroke: 'rgba(180, 180, 190, 0.8)', // Bright Edge
        cracks: 'rgba(255, 255, 255, 0.7)',
      },
      glow: {
        baseBlur: 15,
        pulseBlur: 8,
        baseAlpha: 0.15,
        pulseAlpha: 0.1,
      },
    },
    availability: {
      minWave: 4,
    },
    drops: {
      baseSplit: 4, // 4 blue orbs - hardest enemy = biggest reward (28 XP at wave 1)
      extraOrbs: [],
    },
  },
  crystal: {
    key: 'crystal',
    displayName: 'Crystal',
    allowedSizes: ['large', 'medium', 'small'],
    hpMultiplier: 0.7,
    speedMultiplier: 1.3, // AUMENTADO de 0.8 para 1.3 (ágil!)
    massMultiplier: 0.95,
    movementStrategy: 'linear',

    // NEW ORB SYSTEM:
    orbMultiplier: 4.73, // stats × rarity = 0.91 × 5.2
    statsFactor: 0.91, // HP × speed × danger = 0.7 × 1.3 × 1.0
    rarityBonus: 5.2, // 1.5% spawn rate (raro!)

    crackProfile: 'crystal',
    fragmentProfile: 'crystal',
    colors: {
      fill: PALETTE.neutral, // translucent cold facets
      stroke: PALETTE.rockShadow,
      cracks: PALETTE.text,
      rim: PALETTE.text,
      glow: withAlpha(PALETTE.text, 0.55),
    },
    visual: {
      pulse: {
        speed: 1.9,
        amount: 0.35,
      },
      glow: {
        baseBlur: 12,
        pulseBlur: 9,
        baseAlpha: 0.4,
        pulseAlpha: 0.26,
      },
    },
    drops: {
      baseSplit: 3, // 3 blue orbs base (24 XP at wave 1)
      extraOrbs: [
        {
          count: 1, // +1 orb per 3 waves (wave scaling)
          valueMultiplier: 1.0,
          tier: 1, // Always blue tier for clustering
          waveScaling: true, // Flag for XPOrbSystem to handle
        },
      ],
    },
  },
});

// === VARIANT SPAWN CHANCES ===
export const ASTEROID_VARIANT_CHANCES = deepFreeze({
  large: {
    baseChance: 0.35,
    distribution: {
      iron: 0.27, // 9.45% total
      denseCore: 0.3, // 10.5% total
      volatile: 0.22, // 7.7% total
      parasite: 0.16, // 5.6% total
      gold: 0.0, // Gold não spawna em large
      crystal: 0.05, // 1.75% total (raro!)
    },
  },
  medium: {
    baseChance: 0.25,
    distribution: {
      iron: 0.3, // 7.5% total
      denseCore: 0.2, // 5% total
      volatile: 0.25, // 6.25% total
      parasite: 0.15, // 3.75% total
      gold: 0.02, // 0.5% total (ULTRA RARO! 💰)
      crystal: 0.08, // 2% total (raro)
    },
  },
  small: {
    baseChance: 0.15,
    distribution: {
      iron: 0.35, // 5.25% total
      volatile: 0.3, // 4.5% total
      parasite: 0.2, // 3% total
      gold: 0.02, // 0.3% total (ULTRA RARO! 💰)
      crystal: 0.13, // 1.95% total (raro)
    },
  },
  waveBonus: {
    startWave: 4,
    increment: 0.025,
    maxBonus: 0.15,
  },
});
