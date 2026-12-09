import { describe, expect, it, vi } from 'vitest';

import { WARDEN_KINDS } from '../../../../../src/data/enemies/boss.js';
import { FAR_HABIT } from '../../../../../src/modules/enemies/boss/habits.js';
import WardenNull from '../../../../../src/modules/enemies/types/bosses/null.js';

const NULL = WARDEN_KINDS.null;
const STEP = 1 / 60;

const createNull = () => {
  const eventBus = { on: vi.fn(), off: vi.fn(), emit: vi.fn() };
  const xpOrbs = { startGlobalPull: vi.fn() };
  const boss = new WardenNull({
    dependencies: { eventBus },
    getCachedXPOrbs: () => xpOrbs,
    applyDirectDamageToPlayer: vi.fn(),
  });
  boss.initialize({ id: 'null-test', x: 400, y: 300, wave: 15 });
  return { boss, eventBus, xpOrbs };
};

describe('Warden Null', () => {
  it('is a boss whose closed shell hugs the core', () => {
    const { boss } = createNull();

    expect(boss.type).toBe('boss');
    expect(boss.bossKind).toBe('null');
    expect(boss.displayName).toBe('Warden Null');
    expect(boss.plates).toHaveLength(NULL.plateCount);
    const plate = boss.plates[0];
    expect(Math.hypot(plate.x - boss.x, plate.y - boss.y)).toBeCloseTo(
      boss.radius,
      5
    );
  });

  it('phase 2 opens the shell and inverts the XP pull after a ring', () => {
    const { boss, eventBus, xpOrbs } = createNull();
    boss.takeDamage(boss.maxHealth * (1.05 - boss.phaseThresholds[0]));
    expect(boss.currentPhase).toBe(1);

    for (let t = 0; t < NULL.openDuration + 0.05; t += STEP) {
      boss.handlePhaseAssault(STEP, null);
    }
    expect(boss.shellOpen).toBe(1);
    const plate = boss.plates[0];
    expect(Math.hypot(plate.x - boss.x, plate.y - boss.y)).toBeCloseTo(
      NULL.openOrbitRadius,
      5
    );

    // The inversion announces its attack once, as it goes live.
    const attacks = () =>
      eventBus.emit.mock.calls.filter(
        ([name]) => name === 'boss-attack-started'
      );
    let sawWindup = false;
    const windup = boss.cycle().pullWindup;
    for (let t = 0; t < NULL.firstPullDelay + windup; t += STEP) {
      boss.handlePhaseAssault(STEP, null);
      if (boss.pullState === 'windup') {
        sawWindup = true;
        expect(attacks()).toHaveLength(0);
      }
    }
    expect(sawWindup).toBe(true);
    expect(boss.pullState).toBe('inverting');
    expect(attacks()).toHaveLength(1);
    expect(attacks()[0][1].enemy).toBe(boss);
    expect(attacks()[0][1].position).toEqual({ x: boss.x, y: boss.y });
    expect(xpOrbs.startGlobalPull).toHaveBeenCalledTimes(1);
    expect(xpOrbs.startGlobalPull).toHaveBeenCalledWith(
      NULL.pullDuration,
      NULL.pullSpeed,
      NULL.pullAcceleration,
      -1
    );
  });

  it('folds the open shell in while a charge winds up and dashes, then spreads it again', () => {
    const { boss } = createNull();
    boss.takeDamage(boss.maxHealth * (1.05 - boss.phaseThresholds[0]));
    const aim = { position: { x: 700, y: 300 }, aim: { x: 700, y: 300 } };
    const ring = () =>
      Math.hypot(boss.plates[0].x - boss.x, boss.plates[0].y - boss.y);
    for (let t = 0; t < NULL.openDuration + 0.05; t += STEP) {
      boss.handlePhaseAssault(STEP, aim);
    }
    expect(ring()).toBeCloseTo(NULL.openOrbitRadius, 5);

    boss.beginCharge(aim);
    expect(boss.gathering()).toBe(true);
    for (let t = 0; t < NULL.gatherDuration + 0.05; t += STEP) {
      boss.handlePhaseAssault(STEP, aim);
    }
    expect(boss.gathering()).toBe(true);
    expect(ring()).toBeCloseTo(boss.radius, 5);

    for (let i = 0; i < 60 * 10 && boss.chargeState !== 'recover'; i++) {
      boss.handlePhaseAssault(STEP, aim);
    }
    expect(boss.gathering()).toBe(false);
    for (let t = 0; t < NULL.openDuration + 0.05; t += STEP) {
      boss.handlePhaseAssault(STEP, aim);
    }
    expect(ring()).toBeCloseTo(NULL.openOrbitRadius, 5);
  });

  it('phase 1 charges behind a dark lane', () => {
    const { boss } = createNull();
    boss.chargeTimer = 0;

    boss.handlePhaseIntro(STEP, {
      position: { x: 700, y: 300 },
      aim: { x: 700, y: 300 },
    });

    expect(boss.chargeState).toBe('windup');
    expect(boss.telegraph).toMatchObject({ type: 'charge', tone: 'dark' });
  });

  it('aims a shot of each ring at a ship that has kept far, not before', () => {
    // the field's farthest point from a Null at mid-field; its rings'
    // shots fall 45° apart, so before the habit none flies at the ship
    const ship = { x: 0, y: 0 };
    const ringsAt = (habit) => {
      const { boss, eventBus } = createNull();
      boss.system.getCachedPlayer = () => ({
        position: { ...ship },
        velocity: { vx: 0, vy: 0 },
      });
      boss.chargeTimer = FAR_HABIT + 1;
      const misses = [];
      for (let t = 0; t < FAR_HABIT + 4; t += STEP) {
        eventBus.emit.mockClear();
        if (habit) boss.onUpdate(STEP);
        else boss.handlePhaseIntro(STEP, { position: ship, aim: ship });
        const ring = eventBus.emit.mock.calls.filter(
          ([name, p]) =>
            name === 'enemy-fired' && p.meta.pattern === 'charge-burst'
        );
        if (!ring.length) continue;
        const { x, y } = ring[0][1].position;
        const bearing = Math.atan2(ship.y - y, ship.x - x);
        const off = (angle) =>
          Math.abs(
            Math.atan2(Math.sin(angle - bearing), Math.cos(angle - bearing))
          );
        misses.push(Math.min(...ring.map(([, p]) => off(p.projectile.angle))));
      }
      return misses;
    };

    const learned = ringsAt(true);
    expect(learned.length).toBe(2); // as the dash starts and as it ends
    for (const miss of learned) expect(miss).toBeLessThan(1e-9);
    for (const miss of ringsAt(false)) expect(miss).toBeGreaterThan(0.05);
  });

  it('phase 3 sheds the plates, keeps pulling and charges behind a bigger ring', () => {
    const { boss, eventBus, xpOrbs } = createNull();
    boss.takeDamage(boss.maxHealth * 0.7);
    expect(boss.currentPhase).toBe(2);
    expect(boss.shellShed).toBe(true);

    const target = { position: { x: 700, y: 300 }, aim: { x: 700, y: 300 } };
    const starts = [];
    const rings = [];
    let time = 0;
    for (let i = 0; i < 15 * 60; i += 1) {
      eventBus.emit.mockClear();
      boss.handlePhaseFinale(STEP, target);
      time += STEP;
      const calls = eventBus.emit.mock.calls;
      if (
        calls.some(
          ([name, p]) =>
            name === 'boss-telegraph' && p.telegraph.type === 'charge'
        )
      ) {
        starts.push(time);
      }
      const ring = calls.filter(
        ([name, p]) =>
          name === 'enemy-fired' && p.projectile.pattern === 'charge-burst'
      ).length;
      if (ring) rings.push(ring);
    }

    const { chargeCooldown, chargeWindup } = boss.cycle();
    const loop =
      chargeCooldown + chargeWindup + boss.chargeDuration + boss.chargeRecovery;
    expect(starts.length).toBeGreaterThanOrEqual(2);
    for (let i = 1; i < starts.length; i += 1) {
      expect(starts[i] - starts[i - 1]).toBeCloseTo(loop, 1);
    }
    expect(rings.length).toBeGreaterThanOrEqual(2);
    for (const ring of rings) {
      expect(ring).toBe(NULL.cycle[2].chargeProjectileCount);
      expect(ring).toBeGreaterThan(NULL.cycle[0].chargeProjectileCount);
    }
    expect(xpOrbs.startGlobalPull.mock.calls.length).toBeGreaterThanOrEqual(2);
  });
});
