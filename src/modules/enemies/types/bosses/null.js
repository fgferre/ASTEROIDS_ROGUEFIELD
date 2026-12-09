import {
  WARDEN_KINDS,
  wardenComponents,
} from '../../../../data/enemies/boss.js';
import { stageCycle } from '../../boss/phases.js';
import { BossEnemy } from '../BossEnemy.js';

const NULL = WARDEN_KINDS.null;
const TAU = Math.PI * 2;

// Warden Null (layer 15): a dark core inside a shell of plates. Its stage
// table (`cycle`) says what each phase adds:
//   phase 1 — the shell turns; Prime's charge, announced by a dark lane.
//   phase 2 — the shell opens: plates orbit wide and hurt on contact (they
//             gather in while it winds up and dashes a charge); every
//             `pullInterval` s a ring announces, then the XP pull inverts
//             for `pullDuration` s (sparks fly away from the ship).
//   phase 3 — the plates are shed, the core is exposed; the pull goes on and
//             the charge's ring of shots grows.
// At every phase, a ship that has kept far (boss/habits.js) gets one shot of
// each ring aimed at it: its rings no longer fall between.
export class WardenNull extends BossEnemy {
  initialize(config = {}) {
    super.initialize({
      ...config,
      bossKind: 'null',
      displayName: NULL.displayName,
      healthFactor: NULL.healthFactor,
      damageFactor: NULL.damageFactor,
      phaseThresholds: NULL.phaseThresholds,
      radius: NULL.radius,
      components: config.components ?? wardenComponents('null'),
    });
    this.subtitle = NULL.subtitle;
    this.plates = [];
    for (let i = 0; i < NULL.plateCount; i += 1) {
      this.plates.push({ offset: (i * TAU) / NULL.plateCount, x: 0, y: 0 });
    }
    this.updatePlates(0);
    return this;
  }

  cycle() {
    return stageCycle(this, NULL);
  }

  resetForPool() {
    super.resetForPool();
    this.plates = [];
    this.shellAngle = 0;
    this.shellOpen = 0;
    this.shellShed = false;
    this.pullState = 'idle';
    this.pullStateTimer = 0;
    this.pullTimer = 0;
    this.chargeRingAt = null;
  }

  enterPhase() {
    if (this.currentPhase === 1) this.pullTimer = NULL.firstPullDelay;
    this.shellShed = Boolean(this.cycle().shed);
  }

  // The charge lane is dark: the Null announces with absence, not light.
  beginCharge(target) {
    super.beginCharge(target);
    if (this.telegraph?.type === 'charge') this.telegraph.tone = 'dark';
  }

  handlePhaseIntro(deltaTime, target) {
    this.updateNull(deltaTime, target);
  }

  handlePhaseAssault(deltaTime, target) {
    this.updateNull(deltaTime, target);
  }

  handlePhaseFinale(deltaTime, target) {
    this.updateNull(deltaTime, target);
  }

  updateNull(deltaTime, target) {
    const { open, pull, shed } = this.cycle();
    if (!shed) {
      if (open) {
        // proposta 8/12: the shell gathers in to charge (its lane's windup
        // and the dash) and spreads again as the dash ends, so the open
        // plates no longer ride the dash through the ship
        this.shellOpen = this.gathering()
          ? Math.max(0, this.shellOpen - deltaTime / NULL.gatherDuration)
          : Math.min(1, this.shellOpen + deltaTime / NULL.openDuration);
      }
      this.updatePlates(deltaTime);
      if (open) this.updatePlateHazards(target);
    }
    if (pull) this.updatePull(deltaTime);
    this.chargeRingAt =
      target?.habits?.far && target.aim ? this.angleTo(target.aim) : null;
    this.updateChargeState(deltaTime, target);
  }

  /** True while it winds up or dashes a charge: the open shell gathers in. */
  gathering() {
    return this.chargeState === 'windup' || this.chargeState === 'charging';
  }

  // On the entrance the plates come spread wide, spinning, and shut at once
  // when it stops.
  poseArrival(open, spin, deltaTime) {
    this.shellOpen = open;
    this.shellAngle = (this.shellAngle + spin * deltaTime) % TAU;
    this.updatePlates(deltaTime);
  }

  updatePlates(deltaTime) {
    const spin =
      NULL.shellSpin + (NULL.openSpin - NULL.shellSpin) * this.shellOpen;
    this.shellAngle = (this.shellAngle + spin * deltaTime) % TAU;
    const eased = this.shellOpen * this.shellOpen * (3 - 2 * this.shellOpen);
    const distance = this.radius + (NULL.openOrbitRadius - this.radius) * eased;
    for (const plate of this.plates) {
      const angle = this.shellAngle + plate.offset;
      plate.x = this.x + Math.cos(angle) * distance;
      plate.y = this.y + Math.sin(angle) * distance;
    }
  }

  // Open plates are hazards; the damage system checks the hull overlap and
  // the pilot's hit invulnerability.
  updatePlateHazards(target) {
    if (this.shellOpen < 0.5 || !target?.position) return;
    const reach = NULL.plateRadius + 40;
    for (const plate of this.plates) {
      const d = Math.hypot(
        target.position.x - plate.x,
        target.position.y - plate.y
      );
      if (d > reach) continue;
      this.system?.applyDirectDamageToPlayer?.(
        Math.round(this.contactDamage * NULL.plateDamageFactor),
        {
          cause: 'boss-plate',
          position: { x: plate.x, y: plate.y },
          radius: NULL.plateRadius,
          source: this,
        }
      );
      return;
    }
  }

  // idle → windup (ring) → inverting (XP pull pushes away) → idle.
  updatePull(deltaTime) {
    if (this.pullState === 'windup') {
      this.pullStateTimer -= deltaTime;
      if (this.pullStateTimer <= 0) {
        this.pullState = 'inverting';
        this.pullStateTimer = NULL.pullDuration;
        this.system
          ?.getCachedXPOrbs?.()
          ?.startGlobalPull(
            NULL.pullDuration,
            NULL.pullSpeed,
            NULL.pullAcceleration,
            -1
          );
        // The pull inverts: its sound (eventCues `boss-attack-started`).
        this.getEventBus()?.emit?.('boss-attack-started', {
          enemy: this,
          enemyId: this.id,
          position: { x: this.x, y: this.y },
        });
      }
      return;
    }
    if (this.pullState === 'inverting') {
      this.pullStateTimer -= deltaTime;
      if (this.pullStateTimer <= 0) {
        this.pullState = 'idle';
        this.pullStateTimer = 0;
        const { pullInterval, pullWindup } = this.cycle();
        this.pullTimer = pullInterval - NULL.pullDuration - pullWindup;
      }
      return;
    }
    this.pullTimer -= deltaTime;
    if (this.pullTimer <= 0) {
      this.pullState = 'windup';
      this.pullStateTimer = this.cycle().pullWindup;
    }
  }
}

export default WardenNull;
