// src/modules/effects/CrackEffects.js
//
// The asteroids' crack debris: the cracks, shards and sparks a rock shows
// when it changes stage. EnemyEffects owns it and EffectsSystem's
// crack-stage listener lands here through it.
//
// The cracks are drawn up at that instant from the rock's radius, stage and
// crackSeed, on a generator of their own: the same rock reaching the same
// stage throws the same debris, and nothing is built for a rock that never
// cracks. Counts per stage are its profile's (ASTEROID_CRACK_PROFILES).

import { PALETTE } from '../../data/constants/palette.js';
import {
  ASTEROID_CRACK_PROFILES,
  ASTEROID_VARIANTS,
} from '../../data/enemies/asteroid-configs.js';
import { FragmentationSystem } from '../enemies/systems/FragmentationSystem.js';

// A crack streak lives this long, plus up to 0.12 s for a long one.
const CRACK_LIFE = 0.28;

export class CrackEffects {
  /**
   * `particleEffects`: the effects' Particles; every particle lands in its list.
   * `createParticle(x, y, vx, vy, color, size, life, type)`: the effects' createParticle, not Particles' own, as in PlayerEffects.
   * `getScaledParticleCount(count, options)`: the effects' count of a burst: rounded, never below `minimum` (1) unless `allowZero`.
   * `motionReduced()`: the Reduced Motion setting, read live; on means no crack sparks.
   */
  constructor({
    particleEffects,
    createParticle,
    getScaledParticleCount,
    motionReduced,
  }) {
    this.particleEffects = particleEffects;
    this.createParticle = createParticle;
    this.getScaledParticleCount = getScaledParticleCount;
    this.motionReduced = motionReduced;
  }

  resolveAsteroidColors(variant) {
    const config = ASTEROID_VARIANTS?.[variant] || ASTEROID_VARIANTS?.common;
    const colors = config?.colors || {};
    const vein = colors.veins || colors.cracks || PALETTE.shot;

    return {
      cracks: vein,
      glow: vein,
      debris: colors.fill || PALETTE.rock,
    };
  }

  // The stage's cracks, in world space, longest first: stage + 2 trunks run
  // out from near the rock's middle, the other outward cracks branch off
  // them, and the profile's `ring` of them run around the middle.
  drawCracks({ cracks: [min, max], ring }, stage, center, radius, random) {
    const count = min + Math.floor(random() * (max - min + 1));
    const ringCount = Math.min(ring, count);
    const outward = count - ringCount;
    const trunkCount = Math.min(outward, stage + 2);
    const cracks = [];

    const push = (x, y, angle, length) => {
      cracks.push({
        start: { x, y },
        end: {
          x: x + Math.cos(angle) * length,
          y: y + Math.sin(angle) * length,
        },
        angle,
        length,
      });
    };

    const base = random() * Math.PI * 2;
    for (let i = 0; i < trunkCount; i += 1) {
      const at = base + (i / trunkCount) * Math.PI * 2 + (random() - 0.5) * 0.4;
      const from = radius * (0.18 + random() * 0.14);
      push(
        center.x + Math.cos(at) * from,
        center.y + Math.sin(at) * from,
        at + (random() - 0.5) * 0.3,
        radius * (0.45 + random() * 0.25)
      );
    }
    for (let i = trunkCount; i < outward; i += 1) {
      const trunk = cracks[i % trunkCount];
      const t = 0.35 + random() * 0.5;
      const side = random() < 0.5 ? -1 : 1;
      push(
        trunk.start.x + (trunk.end.x - trunk.start.x) * t,
        trunk.start.y + (trunk.end.y - trunk.start.y) * t,
        trunk.angle + side * (0.35 + random() * 0.4),
        radius * (0.15 + random() * 0.17)
      );
    }

    const ringRadius = radius * (0.45 + random() * 0.27);
    const ringBase = random() * Math.PI * 2;
    for (let i = 0; i < ringCount; i += 1) {
      const at = ringBase + (i / ringCount) * Math.PI * 2;
      const length = radius * (0.2 + random() * 0.2);
      const tangent = at + Math.PI / 2;
      push(
        center.x + Math.cos(at) * ringRadius - Math.cos(tangent) * length * 0.5,
        center.y + Math.sin(at) * ringRadius - Math.sin(tangent) * length * 0.5,
        tangent,
        length
      );
    }

    return cracks.sort((a, b) => b.length - a.length);
  }

  createCrackDebris(event = {}) {
    if (!event || !event.position) {
      return;
    }

    const stage = Math.round(event.stage ?? 0);
    const profile =
      ASTEROID_CRACK_PROFILES[event.profile] || ASTEROID_CRACK_PROFILES.default;
    const stageConfig = profile[stage - 1];
    if (!stageConfig) {
      return;
    }

    const radius = Number.isFinite(event.radius)
      ? Math.max(event.radius, 6)
      : 18;
    const colors = this.resolveAsteroidColors(event.variant || 'common');
    const burst = stageConfig.burst;
    const random = FragmentationSystem.createSeededRandom(
      ((event.crackSeed ?? 0) * 4 + stage) ^ 0x2c1b3c6d
    );

    const cracks = this.drawCracks(
      stageConfig,
      stage,
      event.position,
      radius,
      random
    );
    if (!cracks.length) {
      return;
    }

    const cracksToSpawn = Math.max(
      1,
      Math.min(
        cracks.length,
        this.getScaledParticleCount(Math.round(cracks.length * 1.1), {
          allowZero: false,
          minimum: 1,
        })
      )
    );
    const selected = cracks.slice(0, cracksToSpawn);

    const emit = (x, y, angle, speed, color, size, life, type) => {
      const particle = this.createParticle(
        x,
        y,
        Math.cos(angle) * speed,
        Math.sin(angle) * speed,
        color,
        size,
        life,
        type
      );
      particle.rotation = random() * Math.PI * 2;
      particle.rotationSpeed = (random() - 0.5) * 4;
      this.particleEffects.particles.push(particle);
      return particle;
    };
    const pointOn = (crack, t) => ({
      x: crack.start.x + (crack.end.x - crack.start.x) * t,
      y: crack.start.y + (crack.end.y - crack.start.y) * t,
    });

    selected.forEach((crack) => {
      const streak = emit(
        (crack.start.x + crack.end.x) * 0.5,
        (crack.start.y + crack.end.y) * 0.5,
        crack.angle,
        0,
        colors.cracks,
        Math.max(0.55, crack.length / 3.2),
        CRACK_LIFE + Math.min(0.12, crack.length / (radius * 6)),
        'crack'
      );
      streak.rotation = crack.angle;
      streak.rotationSpeed = 0;

      if (!this.motionReduced()) {
        emit(
          crack.end.x,
          crack.end.y,
          crack.angle,
          (22 + random() * 28) * 0.32,
          colors.glow,
          0.9 + random() * 0.7,
          0.22 + random() * 0.16,
          'spark'
        );
      }
    });

    const shardCount = this.getScaledParticleCount(burst.shards, {
      allowZero: true,
    });
    for (let i = 0; i < shardCount; i += 1) {
      const crack = selected[i % selected.length];
      const point = pointOn(crack, random());
      emit(
        point.x,
        point.y,
        crack.angle,
        22 + random() * 32,
        colors.debris,
        1.4 + random() * 1.6,
        0.38 + random() * 0.22,
        'debris'
      );
    }

    const sparkCount = this.getScaledParticleCount(
      burst.sparks + burst.cracks * 0.3,
      { allowZero: true }
    );
    for (let i = 0; i < sparkCount; i += 1) {
      const crack = selected[Math.floor(random() * selected.length)];
      const point = pointOn(crack, random());
      emit(
        point.x,
        point.y,
        crack.angle,
        35 + random() * 40,
        colors.glow,
        1.2 + random() * 0.8,
        0.24 + random() * 0.14,
        'spark'
      );
    }
  }
}
