// src/modules/combat/Projectiles.js
//
// The shots in flight: the ship's weapon's projectiles, and every enemy
// projectile. Takes them from the pool, moves them, trims their trails, lets
// enemy shots hit the player, and returns spent ones to the pool. CombatSystem
// owns it, ticks it after shooting, then resolves the player shots' hits.

import { BULLET_SIZE } from '../../core/GameConstants.js';
import { field } from '../../core/field.js';
import { GamePools } from '../../core/GamePools.js';
import { GameDebugLogger } from '../../utils/dev/GameDebugLogger.js';
import {
  BULLET_SPEED,
  PLAYER_BULLET_OFFSCREEN_MARGIN,
  PLAYER_BULLET_OFFSCREEN_GRACE,
} from '../../data/constants/gameplay.js';
import { BOSS_CONFIG } from '../../data/constants/visual.js';
import { getContent } from '../../content/registry.js';
import { firePattern } from '../../data/weapons.js';
import { coilShare } from './firePatterns.js';

export class Projectiles {
  /**
   * `physics()`: the physics service (buildPlayerCollisionContext, checkCircleCollision).
   * `emit(name, payload)`: sends bullet-created and player-hit-by-projectile.
   * `weapon()`: the ship's shot right now, a fresh plain object: { form (the weapon in its current form), bulletSpeed, bulletLifetime, trailLength, thermalLens, lanceApexDamage, lancePierce, pierceBonus }.
   * `burstFlak(bolt)`: bursts a projectile with a `burst` at the end of its range (the weapon's hit path).
   * `steer(missile, dt)`: turns a `seeker` missile onto its target (firePatterns.js).
   */
  constructor({ physics, emit, weapon, burstFlak, steer }) {
    this.physics = physics;
    this.emit = emit;
    this.weapon = weapon;
    this.burstFlak = burstFlak;
    this.steer = steer;

    this.bullets = [];
    this.enemyBullets = [];
    this.enemyProjectileTrailLength = 10;
    this.bossProjectileTrailLength = 18;
    this.projectilePerf = {
      projectileUpdateMs: 0,
      projectilePlayerCount: 0,
      projectileEnemyCount: 0,
      projectilePlayerTrailPoints: 0,
      projectileEnemyTrailPoints: 0,
    };
  }

  // The weapon's projectile (its content file, in the weapon's current form).
  // `volley`: the fan's volley it belongs to; a projectile with a `burst`
  // fired alone is a volley of one. `entry`: the fire entry that launched
  // it, whose `coil*` and `lens*` numbers it takes. Returns the shot (a
  // seeker steers it).
  createBullet(fromPos, toPos, damage, volley = null, entry = null) {
    const dx = toPos.x - fromPos.x;
    const dy = toPos.y - fromPos.y;
    const distance = Math.sqrt(dx * dx + dy * dy);

    if (distance === 0) return;

    const weapon = this.weapon();
    const definition = weapon.form;
    const { projectile } = definition;

    // Use object pool instead of creating new object
    const bullet = GamePools.bullets.acquire();

    // Configure bullet properties
    bullet.x = fromPos.x;
    bullet.y = fromPos.y;
    // Where it left the muzzle: Afterburn Lance counts the flight.
    bullet.originX = fromPos.x;
    bullet.originY = fromPos.y;
    // The Overcharge Coil speeds it up, or as the entry's `coilSpeed` and
    // `coilRange` say.
    const { coilSpeed, coilRange = 0, lensHit, lensBurst } = entry ?? {};
    const coil = coilShare(weapon.bulletSpeed);
    const speed =
      (coilSpeed === undefined
        ? weapon.bulletSpeed
        : BULLET_SPEED * (1 + coilSpeed * coil)) * projectile.speedMultiplier;
    bullet.vx = (dx / distance) * speed;
    bullet.vy = (dy / distance) * speed;
    // Thermal Lens boosts the shot only while no beam is there to take it,
    // its hit and burst as the entry's `lensHit` and `lensBurst` say.
    const lensOn = weapon.thermalLens && !firePattern(definition, 'beam');
    const lens = (own) =>
      lensOn ? own ?? weapon.thermalLens.lanceDamageMultiplier : 1;
    const shotDamage = damage * weapon.lanceApexDamage;
    // A projectile with a range lives until the end of it.
    const life = projectile.range
      ? (projectile.range + coilRange * coil) / speed
      : weapon.bulletLifetime;
    const { burst } = projectile;
    bullet.damage = shotDamage * lens(lensHit) * projectile.damageMultiplier;
    bullet.shrapnel = burst
      ? shotDamage * lens(lensBurst) * burst.damageMultiplier
      : 0;
    bullet.volley = volley ?? (burst ? { struck: [], bursts: 0 } : null);
    bullet.projectile = projectile;
    bullet.colors = definition.colors;
    bullet.life = life;
    bullet.maxLife = life;
    bullet.hit = false;
    bullet.active = true;
    bullet.type = 'player';
    bullet.kind = projectile.look;
    bullet.offscreenTimer = 0;
    bullet.seeker = null;
    // Grapeshot: the entry's `ricochet`, how many times it still glances
    // off, and its line (fanForms.js)
    bullet.ricochet = entry?.ricochet ?? null;
    bullet.ricochets = bullet.ricochet?.times ?? 0;
    bullet.glance = null;
    bullet.scrapAge = 0; // a Scrap Rounds shard's tumble before it fired
    bullet.pierceLeft = projectile.pierce
      ? weapon.lancePierce + weapon.pierceBonus
      : 0;

    // Initialize trail array
    if (!bullet.trail) {
      bullet.trail = [];
    } else {
      bullet.trail.length = 0; // Clear existing trail
    }

    this.bullets.push(bullet);

    // Emitir evento para efeitos
    this.emit('bullet-created', {
      bullet,
      from: fromPos,
      to: toPos,
    });
    return bullet;
  }

  createEnemyBullet(data = {}) {
    if (!data) {
      return null;
    }

    const position =
      data.position ||
      (data.enemy && {
        x: data.enemy.x,
        y: data.enemy.y,
      });

    const posX = Number.isFinite(position?.x) ? position.x : null;
    const posY = Number.isFinite(position?.y) ? position.y : null;

    if (posX === null || posY === null) {
      return null;
    }

    const isBossProjectile = this.isBossProjectileSource(data);

    const velocity = data.velocity || data.projectile?.velocity || {};
    const vx = Number.isFinite(velocity?.x) ? velocity.x : 0;
    const vy = Number.isFinite(velocity?.y) ? velocity.y : 0;

    const projectile = data.projectile || {};
    const declaredSpeed = Number.isFinite(projectile.speed)
      ? Math.max(0, projectile.speed)
      : null;
    const computedSpeed = Math.sqrt(vx * vx + vy * vy);
    const bulletSpeed = declaredSpeed ?? computedSpeed;

    const bullet = GamePools.bullets.acquire();
    bullet.x = posX;
    bullet.y = posY;
    bullet.vx = vx;
    bullet.vy = vy;
    bullet.speed = bulletSpeed;
    const damage = this.resolveEnemyProjectileDamage(
      { ...data, isBossProjectile },
      projectile
    );
    bullet.damage = damage;

    const lifetime = Number.isFinite(projectile.lifetime)
      ? Math.max(0.05, projectile.lifetime)
      : this.resolveEnemyProjectileLifetime(bulletSpeed);

    bullet.life = lifetime;
    bullet.maxLife = lifetime;
    bullet.hit = false;
    bullet.active = true;
    bullet.type = 'enemy';
    bullet.offscreenTimer = 0;
    bullet.isBossProjectile = isBossProjectile;
    bullet.color = this.resolveEnemyProjectileColor(
      { ...data, isBossProjectile },
      projectile
    );
    bullet.destroyed = false;
    bullet.destroyReason = null;
    bullet.destroyLogEmitted = false;
    bullet.createdAt = Date.now();
    bullet.stasisTimer = 0;

    if (Number.isFinite(projectile.radius)) {
      bullet.radius = Math.max(0, projectile.radius);
    } else if (isBossProjectile) {
      bullet.radius = 6;
    } else if (!Number.isFinite(bullet.radius)) {
      bullet.radius = BULLET_SIZE || 0;
    }

    if (Array.isArray(bullet.trail)) {
      bullet.trail.length = 0;
    } else {
      bullet.trail = [];
    }

    bullet.trailMax = this.resolveEnemyProjectileTrailLength(
      data,
      projectile,
      bullet
    );

    bullet.enemyId = data.enemyId ?? data.source?.id ?? data.enemy?.id ?? null;
    bullet.enemyType =
      data.enemyType ?? data.source?.type ?? data.enemy?.type ?? null;
    // Its kind of shot ('herald-shard'...): a Herald finds its shards by it.
    bullet.pattern = projectile.pattern ?? null;
    bullet.source = data.source
      ? { ...data.source }
      : bullet.enemyId || bullet.enemyType
        ? {
            id: bullet.enemyId,
            type: bullet.enemyType,
            wave: data.wave ?? data.enemy?.wave ?? null,
            displayName: data.enemy?.displayName ?? null,
            elite: Boolean(data.enemy?.elite),
            bossKind: data.enemy?.bossKind ?? null,
          }
        : null;

    if (isBossProjectile) {
      GameDebugLogger.log('EVENT', 'Boss projectile created', {
        pattern: projectile.pattern || null,
        phase: projectile.phase ?? data.enemy?.currentPhase ?? null,
        damage: damage,
        position: { x: posX, y: posY },
        velocity: { x: Number(vx.toFixed(2)), y: Number(vy.toFixed(2)) },
      });
    }

    this.enemyBullets.push(bullet);

    return bullet;
  }

  isBossProjectileSource(data = {}) {
    const enemyType = data.enemyType ?? data.source?.type ?? data.enemy?.type;
    if (enemyType === 'boss') {
      return true;
    }

    const source = data.enemy ?? data.source ?? null;
    if (!source) {
      return false;
    }

    if (typeof source.hasTag === 'function' && source.hasTag('boss')) {
      return true;
    }

    const tags = source.tags;
    if (tags) {
      if (typeof tags.has === 'function' && tags.has('boss')) {
        return true;
      }

      if (Array.isArray(tags) && tags.includes('boss')) {
        return true;
      }
    }

    if (source.type === 'boss' || source.isBoss === true) {
      return true;
    }

    if (source.bossId != null) {
      return true;
    }

    return false;
  }

  resolveEnemyProjectileTrailLength(data = {}, projectile = {}, bullet = null) {
    if (Number.isFinite(projectile?.trailLength)) {
      return Math.max(2, projectile.trailLength);
    }

    if (Number.isFinite(data?.trailLength)) {
      return Math.max(2, data.trailLength);
    }

    if (bullet && Number.isFinite(bullet.trailMax) && bullet.trailMax > 0) {
      return Math.max(2, bullet.trailMax);
    }

    const isBoss =
      bullet?.isBossProjectile ?? this.isBossProjectileSource(data);
    return isBoss
      ? Math.max(2, this.bossProjectileTrailLength)
      : Math.max(2, this.enemyProjectileTrailLength);
  }

  getEnemyBulletTrailLimit(bullet) {
    if (!bullet) {
      return 0;
    }

    if (Number.isFinite(bullet.trailMax) && bullet.trailMax > 0) {
      return Math.max(2, bullet.trailMax);
    }

    return bullet.isBossProjectile
      ? Math.max(2, this.bossProjectileTrailLength)
      : Math.max(2, this.enemyProjectileTrailLength);
  }

  resolveEnemyProjectileColor(data = {}, projectile = {}) {
    if (typeof projectile?.color === 'string') {
      return projectile.color;
    }

    if (data.isBossProjectile) {
      return '#ff6b6b';
    }

    const enemyType =
      data.enemyType ?? data.source?.type ?? data.enemy?.type ?? null;

    return (
      getContent('enemies', enemyType)?.projectileColor ??
      'rgba(255, 120, 80, 0.9)'
    );
  }

  resolveEnemyProjectileDamage(data = {}, projectile = {}) {
    if (Number.isFinite(data?.damage)) {
      return data.damage;
    }

    if (Number.isFinite(projectile?.damage)) {
      return projectile.damage;
    }

    if (Number.isFinite(data.enemy?.projectileDamage)) {
      return data.enemy.projectileDamage;
    }

    const enemyType = data.enemyType ?? data.source?.type ?? data.enemy?.type;
    const bossProjectileDamage = Number.isFinite(BOSS_CONFIG?.projectileDamage)
      ? BOSS_CONFIG.projectileDamage
      : 35;

    if (enemyType === 'boss') {
      return bossProjectileDamage;
    }

    const enemyConfig = enemyType
      ? getContent('enemies', enemyType)?.config
      : null;
    if (enemyConfig && Number.isFinite(enemyConfig.projectileDamage)) {
      return enemyConfig.projectileDamage;
    }

    if (data.isBossProjectile || data.source?.type === 'boss') {
      return bossProjectileDamage;
    }

    return 10;
  }

  resolveEnemyProjectileLifetime(speed) {
    if (Number.isFinite(speed) && speed > 0) {
      const width = field.width;
      const height = field.height;
      const diagonal = Math.sqrt(width * width + height * height);

      if (diagonal > 0) {
        return Math.max(0.15, diagonal / speed);
      }
    }

    return 2.5;
  }

  updateEnemyBullets(deltaTime, player = null) {
    if (!Array.isArray(this.enemyBullets) || !this.enemyBullets.length) {
      return;
    }

    const physics = this.physics();
    const gameWidth = field.width;
    const gameHeight = field.height;
    const defaultBulletRadius = Number.isFinite(BULLET_SIZE) ? BULLET_SIZE : 0;

    const playerAlive =
      player &&
      !player.isDead &&
      !player.isRetrying &&
      !player._quitExplosionHidden;

    let playerPosition = null;
    let collisionContext = null;
    const hitsToEmit = [];

    let activeCount = 0;

    let trailPoints = 0;
    for (let i = 0; i < this.enemyBullets.length; i += 1) {
      const bullet = this.enemyBullets[i];
      if (!bullet) {
        continue;
      }

      // Held by a Stasis (freezeEnemyBullets): still where it stopped, its
      // trail and its life too; it still hurts.
      if (bullet.stasisTimer > 0) {
        bullet.stasisTimer -= deltaTime;
        trailPoints += bullet.trail?.length ?? 0;
      } else {
        if (Array.isArray(bullet.trail)) {
          bullet.trail.push({ x: bullet.x, y: bullet.y });
          const trailLimit = this.getEnemyBulletTrailLimit(bullet);
          if (trailLimit > 0 && bullet.trail.length > trailLimit) {
            bullet.trail.splice(0, bullet.trail.length - trailLimit);
          }
          trailPoints += bullet.trail.length;
        }

        bullet.x += bullet.vx * deltaTime;
        bullet.y += bullet.vy * deltaTime;
        bullet.life -= deltaTime;
      }

      const outOfBounds =
        bullet.x < 0 ||
        bullet.x > gameWidth ||
        bullet.y < 0 ||
        bullet.y > gameHeight;

      if (outOfBounds) {
        bullet.life = 0;
        if (!bullet.destroyReason) {
          bullet.destroyReason = 'out-of-bounds';
        }
        bullet.destroyed = true;
      }

      let collided = false;

      if (playerAlive && bullet.life > 0 && !bullet.hit) {
        if (!playerPosition) {
          const candidatePosition = player.getPosition();

          if (
            candidatePosition &&
            Number.isFinite(candidatePosition.x) &&
            Number.isFinite(candidatePosition.y)
          ) {
            playerPosition = candidatePosition;
          }
        }

        if (playerPosition) {
          if (!collisionContext) {
            collisionContext = physics.buildPlayerCollisionContext(player);
          }

          const collisionRadius = collisionContext.collisionRadius;

          const bulletRadius = Number.isFinite(bullet.radius)
            ? bullet.radius
            : defaultBulletRadius;

          if (collisionRadius > 0) {
            collided = physics.checkCircleCollision(
              bullet.x,
              bullet.y,
              bulletRadius,
              playerPosition.x,
              playerPosition.y,
              collisionRadius
            );
          }
        }
      }

      if (collided) {
        bullet.hit = true;
        bullet.life = 0;
        bullet.destroyed = true;
        bullet.destroyReason = 'hit-player';

        if (bullet.isBossProjectile) {
          GameDebugLogger.log('COLLISION', 'Boss projectile hit player', {
            projectilePosition: {
              x: Math.round(bullet.x ?? 0),
              y: Math.round(bullet.y ?? 0),
            },
            playerPosition: {
              x: Math.round(playerPosition?.x ?? 0),
              y: Math.round(playerPosition?.y ?? 0),
            },
            damage: Number.isFinite(bullet.damage) ? bullet.damage : 0,
            enemyId: bullet.enemyId ?? null,
            enemyType: bullet.enemyType ?? null,
          });
        }

        hitsToEmit.push({
          damage: Number.isFinite(bullet.damage) ? bullet.damage : 0,
          position: { x: bullet.x, y: bullet.y },
          velocity: { x: bullet.vx, y: bullet.vy },
          projectile: {
            type: bullet.type || 'enemy',
            color: bullet.color,
            radius: Number.isFinite(bullet.radius)
              ? bullet.radius
              : defaultBulletRadius,
          },
          source: bullet.source
            ? { ...bullet.source }
            : {
                enemyId: bullet.enemyId ?? null,
                enemyType: bullet.enemyType ?? null,
                wave: null,
              },
        });
      }

      if (bullet.life > 0 && !bullet.hit) {
        this.enemyBullets[activeCount] = bullet;
        activeCount += 1;
      } else {
        if (!bullet.destroyReason) {
          bullet.destroyReason = bullet.hit ? 'hit-player' : 'expired';
        }
        // burned out in the air (the renderer frays it into wisps)
        if (bullet.destroyReason === 'expired') {
          this.emit('enemy-bullet-expired', {
            position: { x: bullet.x, y: bullet.y },
            velocity: { x: bullet.vx, y: bullet.vy },
            color: bullet.color,
            radius: bullet.radius,
          });
        }
        if (!bullet.destroyed) {
          bullet.destroyed = true;
        }
        if (bullet.isBossProjectile && !bullet.destroyLogEmitted) {
          const lifetime =
            typeof bullet.createdAt === 'number'
              ? Math.max(0, Date.now() - bullet.createdAt)
              : null;
          GameDebugLogger.log('STATE', 'Boss projectile destroyed', {
            reason: bullet.destroyReason,
            position: {
              x: Math.round(bullet.x ?? 0),
              y: Math.round(bullet.y ?? 0),
            },
            lifetime,
          });
          bullet.destroyLogEmitted = true;
        }
        if (Array.isArray(bullet.trail)) {
          bullet.trail.length = 0;
        }
        GamePools.bullets.release(bullet);
      }
    }

    this.enemyBullets.length = activeCount;
    this.projectilePerf.projectileEnemyTrailPoints = trailPoints;

    for (let i = 0; i < hitsToEmit.length; i += 1) {
      this.emit('player-hit-by-projectile', hitsToEmit[i]);
    }
  }

  /** A Stasis: every shot in flight but a Warden's stands still for `duration` s. */
  freezeEnemyBullets(duration) {
    for (const bullet of this.enemyBullets) {
      if (bullet && !bullet.isBossProjectile) bullet.stasisTimer = duration;
    }
  }

  /** The enemy shots in flight, copied at the death for a Retry. */
  getSnapshotState() {
    return this.enemyBullets.map((bullet) => structuredClone(bullet));
  }

  /** The enemy shots in flight back as they were at the death. */
  restoreSnapshotState(bullets) {
    this.clearEnemyBullets();
    for (const saved of bullets) {
      const bullet = GamePools.bullets.acquire();
      Object.assign(bullet, structuredClone(saved));
      this.enemyBullets.push(bullet);
    }
  }

  clearEnemyBullets() {
    if (!Array.isArray(this.enemyBullets) || !this.enemyBullets.length) {
      this.enemyBullets = [];
      return;
    }

    for (let i = 0; i < this.enemyBullets.length; i += 1) {
      const bullet = this.enemyBullets[i];
      if (!bullet) {
        continue;
      }
      if (Array.isArray(bullet.trail)) {
        bullet.trail.length = 0;
      }
      GamePools.bullets.release(bullet);
    }

    this.enemyBullets.length = 0;
  }

  updateBullets(deltaTime) {
    const { trailLength } = this.weapon();
    let trailPoints = 0;
    this.bullets.forEach((bullet) => {
      if (bullet.hit) return;

      // Atualizar trail
      bullet.trail.push({ x: bullet.x, y: bullet.y });
      const trailLimit = bullet.projectile.trailPoints ?? trailLength;
      if (bullet.trail.length > trailLimit) {
        bullet.trail.shift();
      }
      trailPoints += bullet.trail.length;

      if (bullet.seeker) this.steer(bullet, deltaTime);
      // Atualizar posição
      bullet.x += bullet.vx * deltaTime;
      bullet.y += bullet.vy * deltaTime;
      bullet.life -= deltaTime;

      // A bursting projectile that reached the end of its range bursts there
      // (backed up by the overshoot, so the range does not depend on the frame).
      if (bullet.projectile.burst && bullet.life <= 0) {
        bullet.x += bullet.vx * bullet.life;
        bullet.y += bullet.vy * bullet.life;
        bullet.hit = true;
        this.burstFlak(bullet);
        return;
      }

      const offscreenGrace = Number.isFinite(PLAYER_BULLET_OFFSCREEN_GRACE)
        ? Math.max(0, PLAYER_BULLET_OFFSCREEN_GRACE)
        : 0;
      const offscreenMargin = Number.isFinite(PLAYER_BULLET_OFFSCREEN_MARGIN)
        ? Math.max(0, PLAYER_BULLET_OFFSCREEN_MARGIN)
        : 0;
      const isOffscreen =
        bullet.x < 0 ||
        bullet.x > field.width ||
        bullet.y < 0 ||
        bullet.y > field.height;

      // Walls rule for the ship's shots: a wall ends one at once, as the
      // field's edge does once the grace runs out (no grace: past a wall
      // there is nothing to hit). Enemy shots already end at the edge.
      if (isOffscreen && field.edges === 'walls') {
        bullet.life = 0;
        return;
      }

      if (isOffscreen) {
        bullet.offscreenTimer =
          (Number(bullet.offscreenTimer) || 0) + deltaTime;
        if (bullet.offscreenTimer >= offscreenGrace) {
          bullet.life = 0;
          return;
        }
      } else {
        bullet.offscreenTimer = 0;
      }

      const outOfBounds =
        bullet.x < -offscreenMargin ||
        bullet.x > field.width + offscreenMargin ||
        bullet.y < -offscreenMargin ||
        bullet.y > field.height + offscreenMargin;

      if (outOfBounds) {
        bullet.life = 0;
        bullet.offscreenTimer = 0;
        return;
      }
    });

    // Return expired bullets to pool and remove from active list
    const bullets = this.bullets;
    let activeCount = 0;
    for (let i = 0; i < bullets.length; i += 1) {
      const bullet = bullets[i];
      if (bullet.life > 0 && !bullet.hit) {
        bullets[activeCount] = bullet;
        activeCount += 1;
      } else {
        // Return to pool
        GamePools.bullets.release(bullet);
      }
    }
    bullets.length = activeCount;
    this.projectilePerf.projectilePlayerTrailPoints = trailPoints;
  }

  getProjectilePerfSnapshot() {
    return { ...this.projectilePerf };
  }

  // Zeroes the counters and returns every shot in flight to the pool.
  reset() {
    this.projectilePerf.projectileUpdateMs = 0;
    this.projectilePerf.projectilePlayerCount = 0;
    this.projectilePerf.projectileEnemyCount = 0;
    this.projectilePerf.projectilePlayerTrailPoints = 0;
    this.projectilePerf.projectileEnemyTrailPoints = 0;

    for (const bullet of this.bullets) {
      GamePools.bullets.release(bullet);
    }
    this.bullets = [];
    this.clearEnemyBullets();
  }
}
