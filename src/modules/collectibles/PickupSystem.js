/**
 * Pickup System
 *
 * Field pickups (Magnet, Pulse, Overcharge, Repair, Stasis, Salvage Cache)
 * dropped by Elites, Heralds and Wardens. They drift, blink before expiring
 * and apply their effect on contact. It also keeps the field's chests
 * (chests.js): every Warden drops one, an Elite sometimes.
 * Catalogue and drop rules: src/data/pickups.js.
 */

import { BaseSystem } from '../../core/BaseSystem.js';
import { requireService, resolveService } from '../../core/serviceUtils.js';
import { field } from '../../core/field.js';
import { withAlpha } from '../../data/constants/palette.js';
import {
  CHEST,
  PICKUP_KINDS,
  PICKUP_TOKEN,
  PICKUP_DROPS,
  eliteDropChance,
} from '../../data/pickups.js';
import { WEAPON_APEX } from '../../data/weapons.js';
import { ORB_VALUE } from '../../data/enemies/asteroid-configs.js';
import { Chests } from './chests.js';
import { routeCardEffects } from '../cardEffectRoutes.js';
import { FIRST_RUN_MODE } from '../../core/runMode.js';

const TWO_PI = Math.PI * 2;
// Salts for the pickup and chest streams: a numeric fork leaves the root
// sequence intact.
const RANDOM_SALT = 0x9e3779b9;
const CHEST_SALT = 0x85ebca6b;
const KIND_WEIGHTS = Object.values(PICKUP_KINDS).map((kind) => ({
  value: kind.id,
  weight: kind.weight,
}));
// Tuning key CombatSystem stores the Overcharge multiplier under.
const OVERCHARGE_TUNING = { upgradeId: 'pickup-overcharge', level: 1 };
// The win's spoils (gatherSpoils): a chest flies at this share of the
// Magnet's pace, heavier than the tokens and hearts, and lands last.
const SPOILS_CHEST_PACE = 0.6; // proposta 8/12

export class PickupSystem extends BaseSystem {
  constructor(dependencies = {}) {
    super(dependencies, { systemName: 'PickupSystem', serviceName: 'pickups' });
    this.player = requireService('player', this.dependencies, 'PickupSystem');
    this.xpOrbs = requireService('xp-orbs', this.dependencies, 'PickupSystem');
    this.enemies = requireService('enemies', this.dependencies, 'PickupSystem');
    this.effects = requireService('effects', this.dependencies, 'PickupSystem');
    this.progression = requireService(
      'progression',
      this.dependencies,
      'PickupSystem'
    );
    this.rootRandom = requireService(
      'random',
      this.dependencies,
      'PickupSystem'
    );
    this.pickups = [];
    // The list update() fills with the survivors, swapped with `pickups`
    // after each step; and the reused views getActivePickups() hands out.
    this.nextPickups = [];
    this.pickupViews = [];
    this.activeView = [];
    this.overchargeRemaining = 0;
    this.rockDropChance = 0;
    this.layer = 1;
    // The win's spoils on their way to the ship (gatherSpoils), or null.
    this.spoils = null;
    this.chests = new Chests({
      player: this.player,
      progression: this.progression,
      effects: this.effects,
      emit: (name, payload) => this.eventBus.emit(name, payload),
      random: () => this.chestRandom,
    });
    this.reseedRandom();
  }

  setupEventListeners() {
    // Elites drop at their chance, which rises with the layer (always with
    // Motherlode), and sometimes a chest; plain rocks only with Lucky
    // Fragment.
    this.registerEventListener('enemy-destroyed', (payload = {}) => {
      const enemy = payload.enemy;
      if (!enemy || enemy.type === 'boss') return;
      const { x, y } = payload.position || enemy;
      if (enemy.elite && this.chestRandom.chance(CHEST.eliteChance)) {
        this.chests.spawn('elite', x, y);
      }
      const chance = enemy.elite
        ? this.elitesAlwaysDrop()
          ? 1
          : eliteDropChance(this.layer)
        : enemy.type === 'asteroid'
          ? this.rockDropChance
          : 0;
      if (chance <= 0 || !this.random.chance(chance)) return;
      this.spawnPickup(this.rollKind(), x, y);
    });

    // A Warden drops its chest where it dies, a pickup on either side.
    this.registerEventListener('boss-defeated', (payload = {}) => {
      const { x, y } = payload.position || payload.enemy || {};
      if (!Number.isFinite(x) || !Number.isFinite(y)) return;
      this.chests.spawn('warden', x, y);
      const half = PICKUP_TOKEN.wardenSpread / 2;
      this.spawnPickup(PICKUP_DROPS.wardenGuaranteed, x - half, y);
      this.spawnPickup(this.rollKind(), x + half, y);
    });

    this.registerEventListener('wave-started', ({ wave } = {}) => {
      if (Number.isFinite(wave)) this.layer = wave;
    });

    // A Herald always drops one.
    this.registerEventListener('herald-defeated', ({ x, y } = {}) => {
      if (!Number.isFinite(x) || !Number.isFinite(y)) return;
      this.spawnPickup(this.rollKind(), x, y);
    });

    // The card effects routed to the pickups (src/modules/cardEffectRoutes.js).
    routeCardEffects(this, 'pickups', (event, fn) =>
      this.registerEventListener(event, fn)
    );
    this.registerEventListener('progression-reset', () => {
      this.rockDropChance = 0;
    });

    // A run's first layer until its first 'wave-started', which a head
    // start's picks hold back: the Boss Rush's first Warden, a sector's first
    // layer, else 1 (outside audit 8, verdict A5: a plain 1 was wrong in the
    // Boss Rush).
    this.registerEventListener(
      'game-started',
      ({ mode = FIRST_RUN_MODE } = {}) => {
        this.reset();
        this.layer = mode.firstLayer;
      }
    );
  }

  // Motherlode (an Apex whose `eliteAlwaysDrops` is set) while the lance
  // carries it: not while the held weapon evolves on that family itself (the
  // Seeker Swarm's own Apex), as for the orbs it adds (HitResolution).
  elitesAlwaysDrop() {
    const { weapons } = resolveService('combat', this.dependencies);
    return Object.values(WEAPON_APEX).some(
      (apex) => apex.eliteAlwaysDrops && weapons.hasApex(apex.family)
    );
  }

  reseedRandom() {
    const seed = this.rootRandom.seed ?? 0;
    this.random = this.rootRandom.fork((seed ^ RANDOM_SALT) >>> 0);
    this.chestRandom = this.rootRandom.fork((seed ^ CHEST_SALT) >>> 0);
  }

  rollKind() {
    return this.random.weightedPick(KIND_WEIGHTS);
  }

  spawnPickup(kind, x, y) {
    const definition = PICKUP_KINDS[kind];
    const angle = this.random.range(0, TWO_PI);
    const pickup = {
      kind,
      x,
      y,
      vx: Math.cos(angle) * PICKUP_TOKEN.driftSpeed,
      vy: Math.sin(angle) * PICKUP_TOKEN.driftSpeed,
      radius: PICKUP_TOKEN.radius,
      age: 0,
      lifetime: PICKUP_TOKEN.lifetime,
      color: definition.color,
      phase: this.random.range(0, TWO_PI),
    };
    this.pickups.push(pickup);
    this.eventBus.emit('pickup-spawned', { kind, x, y });
    return pickup;
  }

  update(deltaTime) {
    if (this.overchargeRemaining > 0) {
      this.overchargeRemaining -= deltaTime;
      if (this.overchargeRemaining <= 0) {
        this.setOvercharge(1);
      }
    }

    const player = this.player;
    const canCollect =
      !player.isDead && !player.isRetrying && !player._quitExplosionHidden;
    const position = player.getPosition();
    if (this.spoils) {
      this.spoils.elapsed += deltaTime;
      if (canCollect) this.pullSpoils(deltaTime, position);
    }
    this.chests.update(deltaTime, canCollect ? position : null);
    if (this.spoils && this.spoils.elapsed >= this.spoils.seconds) {
      this.settleSpoils();
    }
    if (!this.pickups.length) return;

    const reachSq = PICKUP_TOKEN.pickupRadius * PICKUP_TOKEN.pickupRadius;
    const damping = Math.max(0, 1 - PICKUP_TOKEN.driftDamping * deltaTime);
    const margin = PICKUP_TOKEN.fieldMargin;

    // The survivors go to the spare list while `pickups` stays as it was
    // until the step ends. A pickup spawned by a collect in this loop (a
    // Pulse kills an Elite) lands past `count`: it joins the field after the
    // survivors and first moves, ages or is taken next step.
    const list = this.pickups;
    const kept = this.nextPickups;
    const count = list.length;
    let keptCount = 0;
    for (let i = 0; i < count; i += 1) {
      const pickup = list[i];
      pickup.age += deltaTime;
      if (pickup.age >= pickup.lifetime) continue;

      pickup.vx *= damping;
      pickup.vy *= damping;
      pickup.x += pickup.vx * deltaTime;
      pickup.y += pickup.vy * deltaTime;
      if (pickup.x < margin || pickup.x > field.width - margin) {
        pickup.vx = -pickup.vx;
        pickup.x = Math.min(field.width - margin, Math.max(margin, pickup.x));
      }
      if (pickup.y < margin || pickup.y > field.height - margin) {
        pickup.vy = -pickup.vy;
        pickup.y = Math.min(field.height - margin, Math.max(margin, pickup.y));
      }

      const dx = pickup.x - position.x;
      const dy = pickup.y - position.y;
      if (canCollect && dx * dx + dy * dy <= reachSq) {
        this.collect(pickup);
        continue;
      }
      kept[keptCount++] = pickup;
    }
    for (let i = count; i < list.length; i += 1) kept[keptCount++] = list[i];
    // Shortened, not emptied: its slots stay allocated for the next step.
    kept.length = keptCount;
    this.nextPickups = list;
    this.pickups = kept;
  }

  /**
   * The win's spoils (session/runEnd.js): for `seconds` of play every orb
   * flies to the ship (a Magnet's pull) and so do the tokens, the hearts and
   * the chests, a chest at SPOILS_CHEST_PACE of that pace. A chest that
   * reaches the ship opens and grants its cards as a touched one does. When
   * the seconds are spent, whatever is still out is taken at once and every
   * chest gives all its cards (settleSpoils): nothing is lost.
   */
  gatherSpoils(seconds) {
    const { pullSpeed, pullAcceleration } = PICKUP_KINDS.magnet;
    this.xpOrbs.startGlobalPull(seconds, pullSpeed, pullAcceleration);
    this.spoils = { seconds, elapsed: 0, pullSpeed, pullAcceleration };
  }

  /** True until the win's spoils are all with the ship (gatherSpoils). */
  spoilsPending() {
    return this.spoils !== null;
  }

  // One step of the spoils' flight, the Magnet's pull's: faster each second.
  pullSpoils(deltaTime, ship) {
    const { pullSpeed, pullAcceleration, elapsed } = this.spoils;
    const step = (pullSpeed + pullAcceleration * elapsed) * deltaTime;
    const toShip = (item, reach) => {
      const dx = ship.x - item.x;
      const dy = ship.y - item.y;
      const distance = Math.hypot(dx, dy);
      if (distance === 0) return;
      const move = Math.min(reach, distance) / distance;
      item.x += dx * move;
      item.y += dy * move;
    };
    for (const pickup of this.pickups) {
      pickup.vx = 0;
      pickup.vy = 0;
      toShip(pickup, step);
    }
    for (const chest of this.chests.list) {
      if (chest.state === 'closed') toShip(chest, step * SPOILS_CHEST_PACE);
    }
    for (const heart of this.hearts().hearts) toShip(heart, step);
  }

  // The spoils' time is up: the tokens and hearts still out are taken, every
  // chest grants the cards it has left at once, and the field is clear.
  settleSpoils() {
    this.spoils = null;
    // A Pulse taken here can drop more (an Elite it kills): taken too.
    while (this.pickups.length) {
      for (const pickup of this.pickups.splice(0)) this.collect(pickup);
    }
    const hearts = this.hearts();
    for (const heart of hearts.hearts) {
      if (!heart.isCollected()) hearts.collectHeart(heart);
    }
    hearts.hearts = [];
    this.chests.settle();
  }

  // The field's hearts (HealthHeartSystem), which the spoils carry too.
  hearts() {
    return resolveService('healthHearts', this.dependencies);
  }

  collect(pickup) {
    const { kind, x, y } = pickup;
    if (kind === 'magnet') {
      const { duration, pullSpeed, pullAcceleration } = PICKUP_KINDS.magnet;
      // The spoils' pull already draws every orb, for longer.
      if (!this.spoils) {
        this.xpOrbs.startGlobalPull(duration, pullSpeed, pullAcceleration);
      }
    } else if (kind === 'pulse') {
      this.firePulse();
    } else if (kind === 'overcharge') {
      this.overchargeRemaining = PICKUP_KINDS.overcharge.duration;
      this.setOvercharge(PICKUP_KINDS.overcharge.cooldownMultiplier);
    } else if (kind === 'repair') {
      this.player.heal(PICKUP_KINDS.repair.hull);
    } else if (kind === 'stasis') {
      this.fireStasis();
    } else if (kind === 'salvage') {
      this.burstSalvage(x, y);
    }
    // The Salvage Cache's Salvage is paid at the run's end (HangarService).
    this.eventBus.emit('pickup-collected', { kind, x, y });
  }

  firePulse() {
    const { damage, bossDamageScale, shockwaveRadius, color } =
      PICKUP_KINDS.pulse;
    // Copy: kills during the loop rebuild the enemy cache.
    const targets = [...this.enemies.getActiveEnemies()];
    for (const enemy of targets) {
      const amount = enemy.type === 'boss' ? damage * bossDamageScale : damage;
      this.enemies.applyDamage(enemy, amount, { cause: 'pickup-pulse' });
    }
    const position = this.player.getPosition();
    this.effects.createShockwaveEffect({
      position: { x: position.x, y: position.y },
      radius: shockwaveRadius,
      duration: 0.6,
      baseWidth: 14,
      color: withAlpha(color, 0.7),
    });
    this.effects.addScreenFlash(withAlpha(color, 0.35), 0.25, 0.22);
  }

  // Every machine but a Warden (and a phased one, out of reach) stands still
  // (the Solar Flare's stun; rocks drift on); CombatSystem freezes the shots
  // in flight.
  fireStasis() {
    const { duration } = PICKUP_KINDS.stasis;
    this.enemies.forEachActiveEnemy((enemy) => {
      if (['asteroid', 'boss'].includes(enemy.type) || enemy.intangible) return;
      enemy.stunTimer = Math.max(enemy.stunTimer || 0, duration);
    });
    this.eventBus.emit('stasis-started', { duration });
  }

  // A ring of XP orbs round the cache, in reach of the ship that took it.
  burstSalvage(x, y) {
    const { orbs, burstRadius } = PICKUP_KINDS.salvage;
    for (let i = 0; i < orbs; i += 1) {
      const angle = (i / orbs) * TWO_PI;
      this.xpOrbs.createXPOrb(
        x + Math.cos(angle) * burstRadius,
        y + Math.sin(angle) * burstRadius,
        ORB_VALUE,
        { source: 'salvage-cache' }
      );
    }
  }

  // Fire-rate multiplier through CombatSystem's weapon-tuning channel; the
  // same key set back to 1 ends the boost.
  setOvercharge(cooldownMultiplier) {
    if (cooldownMultiplier === 1) this.overchargeRemaining = 0;
    this.eventBus.emit('upgrade-weapon-tuning', {
      ...OVERCHARGE_TUNING,
      cooldownMultiplier,
    });
  }

  /** The nearest pickup within `maxDistance` of (x, y), or null. */
  nearestPickup(x, y, maxDistance) {
    let nearest = null;
    let nearestSq = maxDistance * maxDistance;
    for (const pickup of this.pickups) {
      const distanceSq = (pickup.x - x) ** 2 + (pickup.y - y) ** 2;
      if (distanceSq <= nearestSq) {
        nearest = pickup;
        nearestSq = distanceSq;
      }
    }
    return nearest;
  }

  /** Takes a pickup off the field without its effect (a Leech ate it); returns its kind, or null. */
  takePickup(pickup) {
    const index = this.pickups.indexOf(pickup);
    if (index < 0) return null;
    this.pickups.splice(index, 1);
    return pickup.kind;
  }

  /**
   * Plain snapshot for other renderers (3D mirrors, radar, edge arrows): the
   * tokens, then the chests (kind 'chest', chests.js), which no Leech eats.
   * The list and the token views are reused: the next call rewrites them, so
   * read them at once and keep none.
   */
  getActivePickups() {
    const view = this.activeView;
    const views = this.pickupViews;
    const count = this.pickups.length;
    for (let i = 0; i < count; i += 1) {
      const pickup = this.pickups[i];
      const token = (views[i] ??= {});
      token.kind = pickup.kind;
      token.x = pickup.x;
      token.y = pickup.y;
      token.radius = pickup.radius;
      token.age = pickup.age;
      token.lifetime = pickup.lifetime;
      token.color = pickup.color;
      view[i] = token;
    }
    view.length = count;
    if (this.chests.list.length) view.push(...this.chests.snapshots());
    return view;
  }

  // The pickups and chests on the field as plain data (the chest opening by
  // index), the Overcharge left and the two streams: the death snapshot
  // (session/deathSnapshot.js) puts them back on a retry.
  getSnapshotState() {
    const { list, opening } = this.chests;
    return {
      pickups: this.pickups.map((pickup) => ({ ...pickup })),
      chests: list.map((chest) => ({ ...chest })),
      opening: list.indexOf(opening),
      overchargeRemaining: this.overchargeRemaining,
      rockDropChance: this.rockDropChance,
      layer: this.layer,
      random: this.random.serialize(),
      chestRandom: this.chestRandom.serialize(),
    };
  }

  restoreSnapshotState(snapshot) {
    this.pickups = snapshot.pickups.map((pickup) => ({ ...pickup }));
    this.chests.list = snapshot.chests.map((chest) => ({ ...chest }));
    this.chests.opening = this.chests.list[snapshot.opening] ?? null;
    this.rockDropChance = snapshot.rockDropChance;
    this.layer = snapshot.layer;
    this.random.restore(snapshot.random);
    this.chestRandom.restore(snapshot.chestRandom);
    // The boost may have run out while the ship lay wrecked.
    this.overchargeRemaining = snapshot.overchargeRemaining;
    this.setOvercharge(
      this.overchargeRemaining > 0
        ? PICKUP_KINDS.overcharge.cooldownMultiplier
        : 1
    );
    return true;
  }

  onReset() {
    this.spoils = null;
    this.pickups = [];
    this.chests.reset();
    this.overchargeRemaining = 0;
    this.reseedRandom();
  }
}

export default PickupSystem;
