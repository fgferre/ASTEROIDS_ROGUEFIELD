import RandomService from '../core/RandomService.js';
import { BaseSystem } from '../core/BaseSystem.js';
import { resolveService } from '../core/serviceUtils.js';
import { XP_ORB_BURST } from '../data/constants/gameplay.js';
import {
  ORB_CLASSES,
  ORB_CLASS_CONFIG,
  getOrbConfig,
} from './xp/orbClasses.js';
import { OrbTuning } from './xp/OrbTuning.js';
import { OrbField } from './xp/OrbField.js';
import { OrbFusion } from './xp/OrbFusion.js';
import { OrbSpacing } from './xp/OrbSpacing.js';
import { OrbMagnet } from './xp/OrbMagnet.js';
import { PICKUP_KINDS } from '../data/pickups.js';
import { routeCardEffects } from './cardEffectRoutes.js';

const SERVICE_CACHE_MAP = Object.freeze({
  cachedPlayer: 'player',
  cachedProgression: 'progression',
});

class XPOrbSystem extends BaseSystem {
  constructor({ eventBus, player, progression, random } = {}) {
    super(
      { eventBus, player, progression, random },
      {
        enableRandomManagement: true,
        systemName: 'XPOrbSystem',
        serviceName: 'xp-orbs',
        randomForkLabels: {
          base: 'xp-orbs.base',
          creation: 'xp-orbs.creation',
          clustering: 'xp-orbs.clustering',
          fusion: 'xp-orbs.fusion',
        },
      }
    );

    this._fallbackRandom = null;
    this._randomForkSource = null;
    this._randomForkSignature = null;

    this.globalPulls = [];
    this.drift = null;
    // Wide Net: { interval, timer }, or null without the card.
    this.towPulse = null;
    // Harmonic Salvage (beamForms.js): orbs flying to the ship.
    this.homing = new Set();

    this.tuning = new OrbTuning();
    this.field = new OrbField({ tuning: this.tuning });
    this.fusion = new OrbFusion({
      eventBus: this.eventBus,
      field: this.field,
      tuning: this.tuning,
      createOrb: (x, y, value, options) =>
        this.createXPOrb(x, y, value, options),
      newAnimationId: (className) => this.generateFusionAnimationId(className),
    });
    this.spacing = new OrbSpacing({ field: this.field, tuning: this.tuning });
    this.magnet = new OrbMagnet({
      field: this.field,
      tuning: this.tuning,
      getPlayer: () => this.resolvePlayer(),
      getPullScale: () => this.drift?.pullScale ?? 1,
      collectOrb: (orb) => this.collectOrb(orb),
    });

    this.cachedPlayer = this.dependencies.player || null;
    this.cachedProgression = this.dependencies.progression || null;

    this.ensureRandom({ force: true });

    this.missingDependencyWarnings = new Set();

    super.resolveCachedServices(SERVICE_CACHE_MAP, { force: true });
  }

  get xpOrbs() {
    return this.field.xpOrbs;
  }

  resolvePlayer() {
    if (
      !this.cachedPlayer ||
      typeof this.cachedPlayer.getPosition !== 'function'
    ) {
      super.resolveCachedServices(SERVICE_CACHE_MAP);
    }

    return this.cachedPlayer;
  }

  attachProgression(progressionSystem) {
    if (!progressionSystem) {
      this.logMissingDependency('progression');
      return;
    }

    this.dependencies.progression = progressionSystem;
    this.cachedProgression = progressionSystem;
    this.missingDependencyWarnings.delete('progression');
    super.resolveCachedServices(SERVICE_CACHE_MAP, { force: true });
  }

  logMissingDependency(name) {
    if (this.missingDependencyWarnings.has(name)) {
      return;
    }

    this.missingDependencyWarnings.add(name);
    console.warn(`[XPOrbSystem] Missing dependency: ${name}`);
  }

  ensureRandom({ force = false } = {}) {
    let candidate = this.dependencies.random || this.random;
    if (!candidate) {
      const resolvedRandom = resolveService('random', this.dependencies);
      if (resolvedRandom) {
        candidate = resolvedRandom;
        this.dependencies.random = resolvedRandom;
      }
    }

    if (!candidate || typeof candidate.fork !== 'function') {
      if (!this._fallbackRandom) {
        this._fallbackRandom = new RandomService();
      }
      candidate = this._fallbackRandom;
    }

    this.random = candidate;

    const signature = this.captureRandomSignature(candidate);
    const signatureChanged =
      signature !== undefined && signature !== this._randomForkSignature;

    if (force || this._randomForkSource !== candidate || signatureChanged) {
      this.randomForks = this.createRandomForks(
        candidate,
        this.randomForkLabels
      );
      this._randomForkSource = candidate;
      this._randomForkSignature = signature;
      this.captureRandomForkSeeds();
      this.fusion.fusionCheckTimer = this.generateInitialFusionTimer();
    }

    return this.random;
  }

  captureRandomSignature(random) {
    if (!random || typeof random !== 'object') {
      return undefined;
    }

    const seed =
      typeof random.seed === 'number' && Number.isFinite(random.seed)
        ? random.seed >>> 0
        : undefined;

    let resetCount;
    if (typeof random.getResetCount === 'function') {
      resetCount = random.getResetCount();
    } else if (random._stats && random._stats.calls) {
      resetCount = random._stats.calls.reset;
    }

    if (seed === undefined && resetCount === undefined) {
      return undefined;
    }

    const seedPart = seed === undefined ? 'unknown' : String(seed);
    const resetPart =
      typeof resetCount === 'number' && Number.isFinite(resetCount)
        ? String(resetCount >>> 0)
        : 'unknown';

    return `${seedPart}:${resetPart}`;
  }

  generateInitialFusionTimer() {
    if (
      !Number.isFinite(this.tuning.fusionCheckInterval) ||
      this.tuning.fusionCheckInterval <= 0
    ) {
      return 0;
    }

    const clusteringRandom = this.getRandomFork('clustering');
    if (clusteringRandom && typeof clusteringRandom.range === 'function') {
      return clusteringRandom.range(0, this.tuning.fusionCheckInterval);
    }

    if (this.random && typeof this.random.range === 'function') {
      return this.random.range(0, this.tuning.fusionCheckInterval);
    }

    if (!this._fallbackRandom) {
      this._fallbackRandom = new RandomService();
    }

    return this._fallbackRandom.range(0, this.tuning.fusionCheckInterval);
  }

  generateOrbId() {
    const creationRandom = this.getRandomFork('creation');
    if (creationRandom && typeof creationRandom.uuid === 'function') {
      return creationRandom.uuid('xp-orb');
    }

    const randomSource = this.ensureRandom();
    if (randomSource && typeof randomSource.uuid === 'function') {
      return randomSource.uuid('xp-orb');
    }

    if (!this._fallbackRandom) {
      this._fallbackRandom = new RandomService();
    }

    return this._fallbackRandom.uuid('xp-orb');
  }

  generateFusionAnimationId(className = 'unknown') {
    const scopeLabel = `fusion:${className}`;
    const fusionRandom = this.getRandomFork('fusion');
    if (fusionRandom && typeof fusionRandom.uuid === 'function') {
      return fusionRandom.uuid(scopeLabel);
    }

    const randomSource = this.ensureRandom();
    if (randomSource && typeof randomSource.uuid === 'function') {
      return randomSource.uuid(scopeLabel);
    }

    if (!this._fallbackRandom) {
      this._fallbackRandom = new RandomService();
    }

    const fallback = this._fallbackRandom;
    if (typeof fallback.uuid === 'function') {
      return fallback.uuid(scopeLabel);
    }

    const suffixSource =
      fusionRandom && typeof fusionRandom.range === 'function'
        ? fusionRandom
        : randomSource && typeof randomSource.range === 'function'
          ? randomSource
          : fallback;

    const suffix =
      suffixSource && typeof suffixSource.range === 'function'
        ? Math.floor(suffixSource.range(0, Number.MAX_SAFE_INTEGER)).toString(
            16
          )
        : `${Date.now()}`;

    return `${scopeLabel}:${suffix}`;
  }

  setupEventListeners() {
    // ARCHITECTURE NOTE:
    // XPOrbSystem is responsible for MANAGING orbs (pooling, fusion, magnetism, rendering)
    // RewardManager is responsible for DECIDING what to drop (XP orbs, health hearts, coins, etc.)
    // This separation keeps the architecture clean and extensible.
    //
    // The old 'enemy-destroyed' listener here was removed because:
    // - It caused duplicate orb creation (both systems creating orbs)
    // - Drop decisions should be centralized in RewardManager
    // - XPOrbSystem should only receive createXPOrb() calls, not decide when to drop
    //
    // RewardManager now calls xpOrbSystem.createXPOrb() for XP drops
    // HealthHeartSystem handles health hearts
    // Future systems (coins, etc.) will follow the same pattern

    this.registerEventListener('progression-reset', () => {
      super.resolveCachedServices(SERVICE_CACHE_MAP, { force: true });
      this.towPulse = null;
    });

    // The card effects routed to the orbs (src/modules/cardEffectRoutes.js).
    routeCardEffects(
      this,
      'xp-orbs',
      (event, fn) => this.registerEventListener(event, fn),
      {
        // A new rank keeps the time already counted toward the next haul.
        'upgrade-tow-pulse': ({ interval }) => {
          this.towPulse = { interval, timer: this.towPulse?.timer ?? 0 };
        },
      }
    );

    this.registerEventListener('player-reset', () => {
      super.resolveCachedServices(SERVICE_CACHE_MAP, { force: true });
    });
  }

  isOrbActive(orb) {
    return this.field.isOrbActive(orb);
  }

  isOrbEligibleForFusion(orb) {
    return this.field.isOrbEligibleForFusion(orb);
  }

  invalidateSpatialIndex() {
    this.field.invalidateSpatialIndex();
  }

  resolveOrbClass(value, options = {}) {
    if (options.className && ORB_CLASSES[options.className]) {
      return ORB_CLASSES[options.className];
    }

    if (typeof options.tier === 'number') {
      const configByTier = ORB_CLASS_CONFIG.find(
        (config) => config.tier === options.tier
      );
      if (configByTier) {
        return configByTier;
      }
    }

    const numericValue = Number.isFinite(value)
      ? value
      : this.tuning.baseOrbValue;
    let tier = 1;
    let threshold = this.tuning.baseOrbValue;

    for (let i = 1; i < ORB_CLASS_CONFIG.length; i += 1) {
      threshold *= this.tuning.clusterFusionCount;
      if (numericValue >= threshold) {
        tier = i + 1;
      } else {
        break;
      }
    }

    return (
      ORB_CLASS_CONFIG.find((config) => config.tier === tier) ||
      ORB_CLASSES.blue
    );
  }

  createXPOrb(x, y, value, options = {}) {
    const resolvedConfig = this.resolveOrbClass(value, options);
    const orb = this.field.acquireOrb();
    this.initializeOrbState(orb, x, y, value, resolvedConfig, options);

    this.field.addOrbToPools(orb);
    this.fusion.enforceClassLimit(orb.class);

    this.eventBus?.emit?.('xp-orb-created', {
      orb,
      position: { x, y },
      value,
      class: orb.class,
      tier: orb.tier,
      source: options.source || 'drop',
    });

    return orb;
  }

  initializeOrbState(orb, x, y, value, resolvedConfig, options = {}) {
    if (!orb) {
      return null;
    }

    orb.id = this.generateOrbId();
    orb.x = x;
    orb.y = y;
    // A burst's launch (RewardManager.createXPOrbs); it coasts to a stop.
    orb.vx = options.vx ?? 0;
    orb.vy = options.vy ?? 0;
    orb.steered = false;
    orb.home = null;
    orb.value = Number.isFinite(value) ? value : this.tuning.baseOrbValue;
    orb.class = resolvedConfig.name;
    orb.tier = resolvedConfig.tier;
    orb.collected = false;
    orb.age = options.age ?? 0;
    orb.isFusing = false;
    orb.fusionTimer = 0;
    orb.pulsePhase = orb.pulsePhase ?? 0;
    orb.clusterId = options.clusterId ?? null;
    orb.source = options.source || 'drop';
    orb.pendingRemoval = false;
    orb.active = true;

    return orb;
  }

  update(deltaTime) {
    if (this.towPulse) {
      this.updateTowPulse(deltaTime);
    }
    if (this.globalPulls.length) {
      this.updateGlobalPull(deltaTime);
    }

    if (
      !this.xpOrbs.length &&
      this.fusion.activeFusionAnimations.length === 0
    ) {
      return;
    }

    this.fusion.updateFusionAnimations(deltaTime);

    if (this.xpOrbs.length) {
      this.advanceOrbAges(deltaTime);
      if (this.drift) this.updateDrift(deltaTime);
      if (this.homing.size) this.updateHoming(deltaTime);
      this.magnet.updateShipMagnetism(deltaTime);
      this.updateFlight(deltaTime);
      this.spacing.updateOrbSoftBounds(deltaTime);
      this.spacing.updateOrbClustering(deltaTime);
      this.fusion.checkOrbFusion(deltaTime);
    }

    this.field.cleanupCollectedOrbs();
  }

  advanceOrbAges(deltaTime) {
    if (!Number.isFinite(deltaTime) || deltaTime <= 0) {
      return;
    }

    if (!this.xpOrbs.length) {
      return;
    }

    for (let i = 0; i < this.xpOrbs.length; i += 1) {
      const orb = this.xpOrbs[i];
      if (!orb || orb.collected) {
        continue;
      }

      const currentAge = Number.isFinite(orb.age) ? orb.age : 0;
      orb.age = currentAge + deltaTime;
    }
  }

  // An orb's own motion: a burst out of a kill (or what the magnet left it)
  // coasts, slowed by drag × its class weight, and stops below the settle
  // speed (XP_ORB_BURST). Orbs the magnet or a global pull moved this update
  // are theirs; the mark clears for the next.
  updateFlight(deltaTime) {
    const { drag, settleSpeed } = XP_ORB_BURST;
    let moved = false;
    for (const orb of this.xpOrbs) {
      if (orb.steered) {
        orb.steered = false;
        continue;
      }
      if ((!orb.vx && !orb.vy) || !this.isOrbActive(orb) || orb.isFusing) {
        continue;
      }
      const slow = Math.exp(-drag * getOrbConfig(orb.class).weight * deltaTime);
      orb.vx *= slow;
      orb.vy *= slow;
      if (Math.hypot(orb.vx, orb.vy) < settleSpeed) {
        orb.vx = 0;
        orb.vy = 0;
        continue;
      }
      orb.x += orb.vx * deltaTime;
      orb.y += orb.vy * deltaTime;
      moved = true;
    }
    if (moved) this.invalidateSpatialIndex();
  }

  // Harmonic Salvage: `orb` flies straight to the ship at `speed` px/s,
  // faster by `acceleration` px/s each second, till the ship collects it.
  sendHome(orb, speed, acceleration) {
    if (orb.collected || orb.home) return;
    orb.home = { speed, acceleration, age: 0 };
    this.homing.add(orb);
  }

  // The orbs sent home move as a pull moves them (steered, their velocity
  // for the streak); one collected or recycled leaves the set. A wrecked
  // ship draws none (as the magnet).
  updateHoming(deltaTime) {
    const player = this.resolvePlayer();
    if (player.isDead || player.isRetrying || player._quitExplosionHidden) {
      return;
    }
    const target = player.getPosition();
    if (!(deltaTime > 0) || !target) return;
    for (const orb of this.homing) {
      if (!orb.home || !this.isOrbActive(orb)) {
        this.homing.delete(orb);
        continue;
      }
      if (orb.isFusing) continue;
      const home = orb.home;
      home.age += deltaTime;
      const dx = target.x - orb.x;
      const dy = target.y - orb.y;
      const distance = Math.hypot(dx, dy);
      orb.steered = true;
      if (distance === 0) continue;
      const step = (home.speed + home.acceleration * home.age) * deltaTime;
      const move = Math.min(step, distance) / distance;
      orb.x += dx * move;
      orb.y += dy * move;
      orb.vx = (dx * move) / deltaTime;
      orb.vy = (dy * move) / deltaTime;
    }
    this.invalidateSpatialIndex();
  }

  // Magnet pickup: every orb flies to the ship, faster each second; the
  // ship magnetism below collects them on arrival. `direction` -1 inverts it
  // (Warden Null): every orb flies away from the ship. A `target` {x, y}
  // (Gravity Well) pulls toward that world point instead of the ship.
  // Pulls run side by side, each on its own clock (see updateGlobalPull).
  startGlobalPull(duration, speed, acceleration, direction = 1, target = null) {
    this.globalPulls.push({
      remaining: duration,
      elapsed: 0,
      speed,
      acceleration,
      direction,
      target,
    });
  }

  // Wide Net: every `interval` s a Magnet pickup's pull, once no pull as
  // strong (a Magnet, the spoils, Warden Null) is on; a Gravity Well's
  // weaker one does not hold it back.
  updateTowPulse(deltaTime) {
    const tow = this.towPulse;
    tow.timer += deltaTime;
    const { duration, pullSpeed, pullAcceleration } = PICKUP_KINDS.magnet;
    if (
      tow.timer < tow.interval - 1e-9 ||
      this.globalPulls.some((pull) => pull.speed >= pullSpeed)
    ) {
      return;
    }
    tow.timer = 0;
    this.startGlobalPull(duration, pullSpeed, pullAcceleration);
  }

  // Every running pull counts its own time down; one moves the orbs: the
  // fastest (`speed`), the one started last on a tie. A pull toward the ship
  // with no ship ends.
  updateGlobalPull(deltaTime) {
    if (!(deltaTime > 0)) return;
    const shipPosition = this.cachedPlayer?.getPosition();
    let pull = null;
    for (const running of this.globalPulls) {
      running.remaining -= deltaTime;
      running.elapsed += deltaTime;
    }
    this.globalPulls = this.globalPulls.filter(
      (running) => running.remaining > 0 && (running.target || shipPosition)
    );
    for (const running of this.globalPulls) {
      if (!pull || running.speed >= pull.speed) pull = running;
    }
    if (!pull) {
      // Towed orbs stop where the last pull lets go, not flung on.
      for (const orb of this.xpOrbs) {
        orb.vx = 0;
        orb.vy = 0;
      }
      return;
    }
    const target = pull.target || shipPosition;
    const step = (pull.speed + pull.acceleration * pull.elapsed) * deltaTime;
    for (const orb of this.xpOrbs) {
      if (!this.isOrbActive(orb) || orb.isFusing) continue;
      const dx = target.x - orb.x;
      const dy = target.y - orb.y;
      const distance = Math.hypot(dx, dy);
      orb.steered = true;
      if (distance === 0) {
        orb.vx = 0;
        orb.vy = 0;
        continue;
      }
      const move =
        pull.direction < 0
          ? -step / distance
          : Math.min(step, distance) / distance;
      orb.x += dx * move;
      orb.y += dy * move;
      // Its velocity, for the streak a pulled orb draws.
      orb.vx = (dx * move) / deltaTime;
      orb.vy = (dy * move) / deltaTime;
    }
    this.invalidateSpatialIndex();
  }

  // Magnetic Storm (layer modifier): `params` {driftSpeed, driftTurn,
  // pullScale} sets every orb drifting on a heading that turns at random
  // (`random`, seeded per layer) and weakens the ship's pull; null ends it.
  setDrift(params, random = null) {
    this.drift = params ? { ...params, random } : null;
  }

  updateDrift(deltaTime) {
    const { driftSpeed, driftTurn, random } = this.drift;
    const step = driftSpeed * deltaTime;
    for (const orb of this.xpOrbs) {
      if (!this.isOrbActive(orb) || orb.isFusing) continue;
      orb.driftHeading =
        (orb.driftHeading ?? random.range(0, Math.PI * 2)) +
        random.range(-driftTurn, driftTurn) * deltaTime;
      orb.x += Math.cos(orb.driftHeading) * step;
      orb.y += Math.sin(orb.driftHeading) * step;
    }
    this.invalidateSpatialIndex();
  }

  collectOrb(orb) {
    if (!orb || orb.collected) {
      return;
    }

    orb.collected = true;

    this.eventBus?.emit?.('xp-collected', {
      orb,
      position: { x: orb.x, y: orb.y },
      value: orb.value,
      class: orb.class,
      tier: orb.tier,
    });

    this.eventBus?.emit?.('xp-orb-collected', {
      value: orb.value,
      position: { x: orb.x, y: orb.y },
      class: orb.class,
      tier: orb.tier,
    });
  }

  getMagnetismRadius() {
    return this.tuning.orbMagnetismRadius;
  }

  getMagnetismForce() {
    return this.tuning.magnetismForce;
  }

  setMagnetismForce(force) {
    const next = Number(force);
    if (!Number.isFinite(next)) {
      return;
    }
    this.tuning.magnetismForce = Math.max(0, next);
  }

  resetMagnetism() {
    this.tuning.resetMagnetism();
  }

  getActiveOrbs() {
    return this.xpOrbs.filter((orb) => !orb.collected);
  }

  /** The nearest loose orb within `maxDistance` of (x, y), or null; orbs mid-fusion are spoken for. */
  nearestOrb(x, y, maxDistance) {
    let nearest = null;
    let nearestSq = maxDistance * maxDistance;
    for (let i = 0; i < this.xpOrbs.length; i += 1) {
      const orb = this.xpOrbs[i];
      if (!this.isOrbEligibleForFusion(orb)) continue;
      const distanceSq = (orb.x - x) ** 2 + (orb.y - y) ** 2;
      if (distanceSq <= nearestSq) {
        nearest = orb;
        nearestSq = distanceSq;
      }
    }
    return nearest;
  }

  /** Takes a loose orb off the field without granting its XP (a Leech ate it); returns its value. */
  consumeOrb(orb) {
    if (!this.isOrbEligibleForFusion(orb)) return 0;
    orb.collected = true;
    return orb.value;
  }

  // The orbs on the field as plain data (a fusion holds its orbs by index),
  // what moves them and the system's draws: the death snapshot
  // (session/deathSnapshot.js) puts them back on a retry.
  getSnapshotState() {
    const orbs = this.xpOrbs;
    return {
      orbs: orbs.map((orb) => ({ ...orb, home: orb.home && { ...orb.home } })),
      fusions: this.fusion.activeFusionAnimations.map((animation) => ({
        ...animation,
        center: { ...animation.center },
        orbs: animation.orbs.map((entry) => ({
          ...entry,
          orb: orbs.indexOf(entry.orb),
        })),
      })),
      fusionCheckTimer: this.fusion.fusionCheckTimer,
      globalPulls: this.globalPulls.map((pull) => ({ ...pull })),
      towPulse: this.towPulse && { ...this.towPulse },
      drift: this.drift && {
        ...this.drift,
        random: this.drift.random.serialize(),
      },
      random: Object.fromEntries(
        Object.entries(this.randomForks).map(([name, fork]) => [
          name,
          fork.serialize(),
        ])
      ),
    };
  }

  restoreSnapshotState(snapshot) {
    this.field.reset();
    const orbs = snapshot.orbs.map((data) => {
      const orb = Object.assign(this.field.acquireOrb(), data, {
        home: data.home && { ...data.home },
      });
      this.field.addOrbToPools(orb);
      return orb;
    });
    this.fusion.activeFusionAnimations = snapshot.fusions.map((animation) => ({
      ...animation,
      center: { ...animation.center },
      orbs: animation.orbs.map((entry) => ({ ...entry, orb: orbs[entry.orb] })),
    }));
    this.fusion.fusionCheckTimer = snapshot.fusionCheckTimer;
    this.homing = new Set(orbs.filter((orb) => orb.home));
    this.globalPulls = snapshot.globalPulls.map((pull) => ({ ...pull }));
    this.towPulse = snapshot.towPulse && { ...snapshot.towPulse };
    this.drift = null;
    if (snapshot.drift) {
      const random = new RandomService(snapshot.drift.random.seed);
      random.restore(snapshot.drift.random);
      this.drift = { ...snapshot.drift, random };
    }
    Object.entries(snapshot.random).forEach(([name, state]) =>
      this.randomForks[name].restore(state)
    );
    return true;
  }

  reset() {
    super.reset();
    this.field.reset();
    this.fusion.reset();
    this.globalPulls = [];
    this.drift = null;
    this.towPulse = null;
    this.homing.clear();

    this.tuning.reset();
    this.field.invalidateSpatialIndex();

    super.resolveCachedServices(SERVICE_CACHE_MAP, { force: true });
  }
}

export default XPOrbSystem;
