// src/modules/enemies/boss/phases.js
//
// The Warden's phases: the health marks that end each one, the movement each
// phase uses (the components' movementPhases), and the step to the next phase
// (a short invulnerability, fresh attack timers, boss-phase-changed). Every
// function acts on the boss passed first. BossEnemy keeps methods of the same
// names: EnemySnapshots and the tests call them, and WardenChoir and WardenNull
// extend advancePhase, which evaluatePhaseTransition calls through the boss.

import { BOSS_KINDS } from '../../../data/enemies/boss.js';
import { bossRung } from '../../../data/sectors.js';
import { GameDebugLogger } from '../../../utils/dev/GameDebugLogger.js';
import { emitInvulnerabilityState } from './invulnerability.js';

// How a boss's stages press, one rule for every boss (Felipe, 8/12/2026, the
// bosses page: "Claramente mais forte, o dobro"): the last stage presses
// LAST_STAGE_PRESSURE times as hard as the first, the stages between in even
// steps. A boss's `cycle` table holds its first stage whole; each later
// entry lists only what that stage adds (another charge, another attack),
// never a timing field. Its `timing` names which first-stage fields are
// `pace` (rests and cooldowns: divided by the pressure) and which are `warn`
// (warnings: divided by its square root, never under WARNING_FLOOR s); the
// length of an attack or of an opening is neither and stays as written.
// Numbers: proposta 8/12 — the owner's play decides.
export const LAST_STAGE_PRESSURE = 2;
export const WARNING_FLOOR = 0.45;

// Where a boss aims, the same rule (Felipe, 8/12/2026: "Aprende no meio da
// luta"): its first stage aims at the ship where it is; from the next stage
// on it aims where the ship will be, LAST_STAGE_LEAD s ahead in its last
// stage and in even steps before it. Numbers: proposta 8/12.
export const LAST_STAGE_LEAD = 0.5;

export function stageLead(boss) {
  return (
    (LAST_STAGE_LEAD * (stagePressure(boss) - 1)) / (LAST_STAGE_PRESSURE - 1)
  );
}

export function stagePressure(boss) {
  const last = Math.max(1, (boss.phaseCount || 1) - 1);
  const stage = Math.min(Math.max(0, boss.currentPhase || 0), last);
  return 1 + ((LAST_STAGE_PRESSURE - 1) * stage) / last;
}

// The stage's cycle: the first stage, what the stages up to this one added,
// the timing scaled: pace by the stage's pressure times the boss's campaign
// step (src/data/sectors.js bossRung), warnings by the stage's pressure only.
// Kept on the boss until its stage or its kind changes.
export function stageCycle(boss, kind) {
  const stage = Math.min(
    Math.max(0, boss.currentPhase || 0),
    kind.cycle.length - 1
  );
  // (a Sentinel names its kind after BossEnemy's own setup has read a cycle)
  if (
    boss._stageCycle &&
    boss._stageCycleStage === stage &&
    boss._stageCycleKind === boss.bossKind
  ) {
    return boss._stageCycle;
  }
  const cycle = Object.assign({}, ...kind.cycle.slice(0, stage + 1));
  const pressure = stagePressure(boss);
  const pace = pressure * bossRung(boss.bossKind);
  for (const key of kind.timing.pace) cycle[key] /= pace;
  for (const key of kind.timing.warn) {
    const warn = cycle[key];
    cycle[key] = Math.min(
      warn,
      Math.max(WARNING_FLOOR, warn / Math.sqrt(pressure))
    );
  }
  boss._stageCycle = cycle;
  boss._stageCycleStage = stage;
  boss._stageCycleKind = boss.bossKind;
  return cycle;
}

// What a boss's hits weigh in its stage: its content's `damageFactor` times
// the stage's entry in its content's `stageDamage` (one number per stage, the
// first 1; none: 1 in every stage). Contact and shot damage come from the
// unrounded bases each time, never from the last stage's rounded values;
// `damageFactor` follows, so its body's touch and the rocks the Maw throws
// from now on weigh the same. Set as BossEnemy starts (stage 1: weight 1,
// whatever kind a Sentinel's setup still names) and at every stage change;
// a Retry brings the fields back as they were at the death.
export function applyStageDamage(boss) {
  const weights = BOSS_KINDS[boss.bossKind]?.stageDamage;
  const factor =
    boss.contentDamageFactor * (weights?.[boss.currentPhase || 0] ?? 1);
  boss.damageFactor = factor;
  boss.contactDamage = Math.round(boss.baseContactDamage * factor);
  boss.projectileDamage = Math.round(boss.baseProjectileDamage * factor);
}

export function syncPhaseThresholds(boss, force = false) {
  const maxHealth = Number.isFinite(boss.maxHealth) ? boss.maxHealth : null;
  if (!Number.isFinite(maxHealth)) {
    boss.phaseHealthThresholds = [];
    boss._phaseThresholdMaxHealth = null;
    return;
  }

  if (
    !force &&
    boss._phaseThresholdMaxHealth === maxHealth &&
    boss.phaseHealthThresholds.length
  ) {
    return;
  }

  const thresholds = Array.isArray(boss.phaseThresholds)
    ? boss.phaseThresholds
    : [];
  boss.phaseHealthThresholds = thresholds.map((ratio) => {
    const clamped = Math.min(Math.max(ratio, 0), 1);
    return maxHealth * clamped;
  });
  boss._phaseThresholdMaxHealth = maxHealth;
  boss.nextPhaseIndex = Math.min(
    Math.max(0, boss.currentPhase || 0),
    boss.phaseHealthThresholds.length
  );
}

export function applyPhaseMovement(boss, force = false) {
  if (!Array.isArray(boss.movementPhases) || !boss.movementPhases.length) {
    if (force) {
      boss._lastMovementPhase = null;
    }
    return;
  }

  const phaseIndex = Math.min(
    Math.max(0, boss.currentPhase || 0),
    boss.movementPhases.length - 1
  );

  if (!force && boss._lastMovementPhase === phaseIndex) {
    return;
  }

  const phaseConfig = boss.movementPhases[phaseIndex] || {};
  const { strategy, ...movementOverrides } = phaseConfig;

  if (strategy) {
    boss.movementStrategy = strategy;
  }

  boss.movementConfig = { ...movementOverrides };
  boss._lastMovementPhase = phaseIndex;
}

export function evaluatePhaseTransition(boss) {
  boss.syncPhaseThresholds();
  if (!boss.phaseHealthThresholds.length) {
    return;
  }

  while (
    boss.nextPhaseIndex < boss.phaseHealthThresholds.length &&
    boss.health <= boss.phaseHealthThresholds[boss.nextPhaseIndex]
  ) {
    boss.advancePhase();
  }
}

export function advancePhase(boss) {
  if (boss.currentPhase >= boss.phaseCount - 1) {
    boss.nextPhaseIndex = boss.phaseHealthThresholds.length;
    return;
  }

  const previousPhase = boss.currentPhase;
  boss.currentPhase = Math.min(boss.phaseCount - 1, boss.currentPhase + 1);
  boss.nextPhaseIndex += 1;
  boss.applyPhaseMovement(true);
  applyStageDamage(boss);

  boss.invulnerable = true;
  boss.invulnerabilityTimer = boss.invulnerabilityDuration || 0;

  emitInvulnerabilityState(boss, true, {
    reason: 'phase-transition',
    timer: boss.invulnerabilityTimer,
  });

  // A fan being wound up is dropped with its warning: the new stage may
  // have no fan, and its warning hung on screen through the whole stage.
  if (boss.spreadWindupTimer > 0) {
    boss.spreadWindupTimer = 0;
    if (boss.telegraph?.type === 'fan') boss.clearTelegraph();
  }
  boss.spreadTimer = boss.computeSpreadCooldown();
  boss.volleyTimer = boss.computeVolleyCooldown();
  boss.spawnTimer = boss.computeSpawnCooldown();
  boss.chargeTimer = boss.chargeCooldown;
  boss.chargeState = 'idle';
  boss.chargeStateTimer = 0;

  const eventBus = boss.getEventBus();
  if (eventBus?.emit) {
    eventBus.emit('boss-phase-changed', {
      enemy: boss,
      phase: boss.currentPhase,
      wave: boss.wave,
      health: boss.health,
      maxHealth: boss.maxHealth,
    });
  }

  const healthPercent =
    Number.isFinite(boss.maxHealth) && boss.maxHealth > 0
      ? Number(((boss.health / boss.maxHealth) * 100).toFixed(1))
      : null;

  GameDebugLogger.log('STATE', 'Boss phase transition', {
    id: boss.id,
    oldPhase: previousPhase,
    newPhase: boss.currentPhase,
    health: boss.health,
    maxHealth: boss.maxHealth,
    healthPercent,
    invulnerable: !!boss.invulnerable,
    invulnerabilityDuration: boss.invulnerabilityTimer,
  });
}
