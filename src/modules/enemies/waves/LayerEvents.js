/**
 * Layer events
 *
 * A layer's field events (Sensor Jam, Gravity Well, Solar Flare) and its
 * modifier (Hunters' Moon, Glass Field, Magnetic Storm): each starts, plays
 * and ends, announced on the event bus.
 */

import { field } from '../../../core/field.js';
import RandomService from '../../../core/RandomService.js';
import { resolveService } from '../../../core/serviceUtils.js';
import { clamp } from '../../../utils/mathHelpers.js';
import { FIELD_EVENTS, LAYER_MODIFIERS } from '../../../data/layers.js';
import { PALETTE, withAlpha } from '../../../data/constants/palette.js';
import { isBossEnemy } from '../../physics/bossTuning.js';

// Field events: a Gravity Well point stays this far inside the field; the
// Solar Flare screen flash (color alpha, seconds, intensity). Proposta 18/10.
const GRAVITY_WELL_INSET = 40;
const SOLAR_FLARE_FLASH = { alpha: 0.5, duration: 0.6, intensity: 0.45 };

/**
 * How far into its life a Gravity Well is, 0..1: rising over its `open`
 * seconds, whole, falling over its last `close` (its pull and its drawing).
 */
export function gravityWellPower({ duration, remaining }) {
  const { open, close } = FIELD_EVENTS['gravity-well'];
  return Math.max(
    0,
    Math.min(1, (duration - remaining) / open, remaining / close)
  );
}

/**
 * A Gravity Well's pull `distance` px from its point, px/s at full power:
 * nothing at its rim, the most at its core's edge, falling to nothing at the
 * point (nothing is flung through it).
 */
export function wellPull(distance) {
  const { radius, drift, core } = FIELD_EVENTS['gravity-well'];
  if (distance >= radius) return 0;
  if (distance <= core) return (drift * distance) / core;
  const s = (radius - distance) / (radius - core);
  return drift * s * s * (3 - 2 * s);
}

export class LayerEvents {
  /**
   * @param {Object} kit
   * @param {Object} kit.eventBus - Announces each start and end
   * @param {Object} kit.enemySystem - The ship, the enemies, XP sparks, effects
   * @param {Object} kit.waveRandom - The wave's random scopes (WaveRandom)
   * @param {Function} kit.getLayer - The layer in progress (currentWave)
   */
  constructor({ eventBus, enemySystem, waveRandom, getLayer }) {
    this.eventBus = eventBus;
    this.enemySystem = enemySystem;
    this.waveRandom = waveRandom;
    this.getLayer = getLayer;
    this.activeFieldEvents = [];
    // The layer's modifier id (LAYER_MODIFIERS) while it plays, else null.
    this.layerModifier = null;
  }

  /**
   * Starts a field event: applies its gameplay effect and emits
   * 'field-event-started' {layer, kind, label, duration, x, y}; (x, y) is the
   * Gravity Well point, else the ship. 'field-event-ended' {kind} follows
   * `duration` seconds later (or when the layer ends).
   */
  startFieldEvent({ kind, label }) {
    const { duration } = FIELD_EVENTS[kind];
    const player = this.enemySystem.getPlayerPositionSnapshot(
      this.enemySystem.getCachedPlayer()
    );
    let point = player ? { x: player.x, y: player.y } : { x: 0, y: 0 };

    if (kind === 'gravity-well') {
      point = this.pickGravityWellPoint(point);
      const { pullSpeed, pullAcceleration } = FIELD_EVENTS[kind];
      // A stronger pull on meanwhile (a Magnet) moves the orbs first.
      this.enemySystem
        .getCachedXPOrbs?.()
        ?.startGlobalPull(duration, pullSpeed, pullAcceleration, 1, point);
    } else if (kind === 'solar-flare') {
      // A phased Shade (`intangible`) is out of reach of the flare; rocks
      // drift on (EnemyUpdateSystem stuns machines only).
      this.enemySystem.forEachActiveEnemy?.((enemy) => {
        if (!enemy.intangible && enemy.type !== 'asteroid') {
          enemy.stunTimer = duration;
        }
      });
      this.enemySystem
        .getCachedEffects?.()
        ?.addScreenFlash(
          withAlpha(PALETTE.xp, SOLAR_FLARE_FLASH.alpha),
          SOLAR_FLARE_FLASH.duration,
          SOLAR_FLARE_FLASH.intensity
        );
    }

    // A Gravity Well keeps its point and length: its pull, its drawing and
    // a Retry read them here.
    this.activeFieldEvents.push(
      kind === 'gravity-well'
        ? { kind, remaining: duration, duration, x: point.x, y: point.y }
        : { kind, remaining: duration }
    );
    this.eventBus.emit('field-event-started', {
      layer: this.getLayer(),
      kind,
      label,
      duration,
      x: point.x,
      y: point.y,
    });
  }

  /**
   * Hunters' Moon: the roster keeps only its roles, each count scaled;
   * surges keep their size, spawning only those roles; only formations of
   * those roles come.
   */
  applyHuntersMoon(director) {
    if (director.modifier !== 'hunters-moon') return director;
    const { roles, countScale } = LAYER_MODIFIERS['hunters-moon'];
    return {
      ...director,
      roster: director.roster
        .filter((entry) => roles.includes(entry.role))
        .map((entry) => ({
          ...entry,
          count: Math.round(entry.count * countScale),
        })),
      surges: director.surges
        .map((surge) => ({
          ...surge,
          roles: surge.roles.filter((role) => roles.includes(role)),
        }))
        .filter((surge) => surge.roles.length > 0),
      formations: director.formations.filter(({ role }) =>
        roles.includes(role)
      ),
    };
  }

  /**
   * Starts the layer's modifier and emits 'layer-modifier-started'
   * {layer, id, label, color}; 'layer-modifier-ended' {id} follows when the
   * layer ends. Glass Field is read on rock spawn (layerModifier); Magnetic
   * Storm sets the XP sparks drifting, seeded by run and layer.
   */
  startLayerModifier(id) {
    const { label, color } = LAYER_MODIFIERS[id];
    this.layerModifier = id;
    if (id === 'magnetic-storm') {
      const runSeed =
        resolveService(
          'difficulty',
          this.enemySystem.dependencies
        )?.getRunSeed() ?? 0;
      this.enemySystem
        .getCachedXPOrbs?.()
        ?.setDrift(
          LAYER_MODIFIERS[id],
          new RandomService(`magnetic-storm:${runSeed}:${this.getLayer()}`)
        );
    }
    this.eventBus.emit('layer-modifier-started', {
      layer: this.getLayer(),
      id,
      label,
      color,
    });
  }

  /** Ends the layer's modifier, if any (layer over, run reset). */
  endLayerModifier() {
    const id = this.layerModifier;
    if (!id) return;
    this.layerModifier = null;
    if (id === 'magnetic-storm') {
      this.enemySystem.getCachedXPOrbs?.()?.setDrift(null);
    }
    this.eventBus.emit('layer-modifier-ended', { id });
  }

  /** A point at a seeded angle and distance from the ship, inside the field. */
  pickGravityWellPoint(origin) {
    const { minDistance, maxDistance } = FIELD_EVENTS['gravity-well'];
    const { random } = this.waveRandom.createScopedRandom(
      'spawn',
      'gravity-well'
    );
    const angle = random.range(0, Math.PI * 2);
    const distance = random.range(minDistance, maxDistance);
    const bounds = this.enemySystem.getCachedWorld?.()?.getBounds?.() || {
      width: field.width,
      height: field.height,
    };
    return {
      x: clamp(
        origin.x + Math.cos(angle) * distance,
        GRAVITY_WELL_INSET,
        bounds.width - GRAVITY_WELL_INSET
      ),
      y: clamp(
        origin.y + Math.sin(angle) * distance,
        GRAVITY_WELL_INSET,
        bounds.height - GRAVITY_WELL_INSET
      ),
    };
  }

  /**
   * Counts active field events down on the layer's own time; a Gravity Well
   * still on pulls.
   */
  updateFieldEvents(deltaTime) {
    for (const event of this.activeFieldEvents) {
      event.remaining -= deltaTime;
    }
    const ended = this.activeFieldEvents.filter((e) => e.remaining <= 0);
    if (ended.length > 0) {
      this.activeFieldEvents = this.activeFieldEvents.filter(
        (e) => e.remaining > 0
      );
      for (const { kind } of ended) {
        this.eventBus.emit('field-event-ended', { kind });
      }
    }
    for (const event of this.activeFieldEvents) {
      if (event.kind === 'gravity-well') this.pullToWell(event, deltaTime);
    }
  }

  /**
   * A Gravity Well draws the ship, the rocks and the machines in its reach
   * toward its point (wellPull), every one alike; not a boss, a Herald, nor
   * a phased Shade (`intangible`). It moves them, it does not speed them:
   * the machines steer anew each frame and the ship's own flight works off
   * any drift, so a velocity would be lost; and nothing keeps a speed out.
   */
  pullToWell(well, deltaTime) {
    const power = gravityWellPower(well);
    if (!(power > 0)) return;
    const move = (body) => {
      const dx = well.x - body.x;
      const dy = well.y - body.y;
      const distance = Math.hypot(dx, dy);
      if (!(distance > 0)) return;
      const step = Math.min(distance, wellPull(distance) * power * deltaTime);
      body.x += (dx / distance) * step;
      body.y += (dy / distance) * step;
    };
    const ship = this.enemySystem.getCachedPlayer();
    if (ship?.position && !ship.isDead) move(ship.position);
    this.enemySystem.forEachActiveEnemy((enemy) => {
      if (enemy.intangible || enemy.type === 'herald' || isBossEnemy(enemy)) {
        return;
      }
      move(enemy);
    });
  }

  /**
   * The modifier and the running field events, copied (a snapshot): each
   * entry counts down in place, so the snapshot holds its own.
   */
  captureState() {
    return {
      modifier: this.layerModifier,
      fieldEvents: this.activeFieldEvents.map((event) => ({ ...event })),
    };
  }

  /**
   * Puts captureState's copy back (a Retry): the field plays on after the
   * death, so an event may have ended since. Their effects come back with
   * their own holders (the orbs' pull and drift, an enemy's stun), so
   * nothing is started again; only what changed is announced, marked
   * `restored` so the HUD sets its radar and fog without a banner.
   */
  restoreState({ modifier, fieldEvents }) {
    const layer = this.getLayer();
    const liveKinds = this.activeFieldEvents.map(({ kind }) => kind);
    const kinds = fieldEvents.map(({ kind }) => kind);
    this.activeFieldEvents = fieldEvents.map((event) => ({ ...event }));
    for (const kind of liveKinds) {
      if (!kinds.includes(kind)) {
        this.eventBus.emit('field-event-ended', { kind });
      }
    }
    for (const kind of kinds) {
      if (!liveKinds.includes(kind)) {
        this.eventBus.emit('field-event-started', {
          layer,
          kind,
          restored: true,
        });
      }
    }

    const live = this.layerModifier;
    if (live === modifier) return;
    this.layerModifier = modifier;
    if (live) this.eventBus.emit('layer-modifier-ended', { id: live });
    if (modifier) {
      const { label, color } = LAYER_MODIFIERS[modifier];
      this.eventBus.emit('layer-modifier-started', {
        layer,
        id: modifier,
        label,
        color,
        restored: true,
      });
    }
  }

  /** Ends every active field event at once (layer over, run reset). */
  endFieldEvents() {
    const ended = this.activeFieldEvents;
    this.activeFieldEvents = [];
    for (const { kind } of ended) {
      this.eventBus.emit('field-event-ended', { kind });
    }
  }
}
