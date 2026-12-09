import { describe, expect, it, vi } from 'vitest';

import { WARDEN_KINDS } from '../../../../../src/data/enemies/boss.js';
import { bossRung } from '../../../../../src/data/sectors.js';
import { MovementComponent } from '../../../../../src/modules/enemies/components/MovementComponent.js';
import WardenPrime from '../../../../../src/modules/enemies/types/bosses/prime.js';

const PRIME = WARDEN_KINDS.prime;
const STEP = 1 / 60;
const target = { position: { x: 700, y: 300 }, aim: { x: 700, y: 300 } };

const createPrime = () => {
  const eventBus = { on: vi.fn(), off: vi.fn(), emit: vi.fn() };
  const boss = new WardenPrime({ dependencies: { eventBus }, time: 0 });
  boss.initialize({ id: 'prime-test', x: 400, y: 300, wave: 5 });
  const spawnMinion = vi
    .spyOn(boss, 'spawnMinion')
    .mockImplementation(() => {});
  return { boss, eventBus, spawnMinion };
};

const nextStage = (boss, share) => {
  boss.invulnerable = false;
  boss.takeDamage(boss.maxHealth * share);
};

const patterns = (eventBus) =>
  new Set(
    eventBus.emit.mock.calls
      .filter(([name]) => name === 'enemy-fired')
      .map(([, p]) => p.projectile.pattern)
  );

describe('Warden Prime', () => {
  it('scales its contact and its shots by its damage factor', () => {
    const boss = new WardenPrime({ dependencies: { eventBus: { emit() {} } } });
    boss.initialize({ x: 400, y: 300, wave: 5, damageFactor: 0.5 });
    expect(boss.contactDamage).toBe(Math.round(45 * 0.5));
    expect(boss.projectileDamage).toBe(Math.round(35 * 0.5));
  });

  it('at its second stage the volley takes the fan’s place and the minions join; at its third the fan comes back and the charge takes the volley’s place', () => {
    const { boss, eventBus, spawnMinion } = createPrime();
    const play = () => {
      eventBus.emit.mockClear();
      spawnMinion.mockClear();
      for (let t = 0; t < 14; t += STEP) boss.updateAttacks(STEP, target);
      return [
        [...patterns(eventBus)].sort(),
        spawnMinion.mock.calls.length > 0,
      ];
    };

    const stages = [play()];
    const [first, second] = boss.phaseThresholds;
    nextStage(boss, 1.05 - first); // just past its first mark
    stages.push(play());
    nextStage(boss, first - second);
    stages.push(play());

    expect(boss.currentPhase).toBe(2);
    expect(stages).toEqual([
      [['spread'], false],
      [['volley'], true],
      [['charge-burst', 'spread'], true],
    ]);
  });

  it('closes on a distant ship in its second stage', () => {
    const { boss } = createPrime();
    nextStage(boss, 1.05 - boss.phaseThresholds[0]);
    expect(boss.currentPhase).toBe(1);
    boss.x = 150;
    boss.y = 300;
    const ship = { x: 650, y: 300 };
    const movement = new MovementComponent();
    for (let t = 0; t < 3; t += STEP) {
      movement.update({
        enemy: boss,
        deltaTime: STEP,
        playerPosition: ship,
        random: { float: () => 0.5 },
      });
    }
    expect(Math.hypot(ship.x - boss.x, ship.y - boss.y)).toBeLessThan(450);
  });

  it('charges in its third stage even when it got there mid-volley', () => {
    const { boss } = createPrime();
    const [first, second] = boss.phaseThresholds;
    nextStage(boss, 1.05 - first);
    boss.volleyTimer = 0;
    boss.updateAttacks(STEP, target);
    expect(boss.volleyShotsRemaining).toBeGreaterThan(0);
    nextStage(boss, first - second);
    expect(boss.currentPhase).toBe(2);
    let charged = false;
    for (let t = 0; t < 15 && !charged; t += STEP) {
      boss.updateAttacks(STEP, target);
      charged = boss.chargeState !== 'idle';
    }
    expect(charged).toBe(true);
  });

  it("starts a stage at that stage's pace", () => {
    const { boss } = createPrime();
    nextStage(boss, 0.7);

    const first = PRIME.cycle[0];
    const pace = 2 * bossRung('prime'); // the last stage, its campaign step
    expect(boss.chargeCooldown).toBeCloseTo(first.chargeCooldown / pace);
    expect(boss.chargeTimer).toBeCloseTo(first.chargeCooldown / pace);
    expect(boss.spreadCooldown).toBeCloseTo(first.spreadCooldown / pace);
    expect(boss.chargeWindup).toBe(boss.cycle().chargeWindup);
    expect(boss.chargeWindup).toBeLessThan(first.chargeWindup);
  });

  it('one telegraph at a time: a charge waits for the fan, the fan for the charge', () => {
    const { boss, eventBus } = createPrime();
    nextStage(boss, 0.7);
    boss.volleyTimer = 1e9;

    // The fan is being announced: the charge due now waits for it.
    boss.spreadTimer = 0;
    boss.updateAttacks(STEP, target);
    expect(boss.telegraph).toMatchObject({ type: 'fan' });
    boss.chargeTimer = 0;
    boss.updateAttacks(STEP, target);
    expect(boss.chargeState).toBe('idle');
    for (let t = 0; t < boss.spreadWindup + 2 * STEP; t += STEP) {
      boss.updateAttacks(STEP, target);
    }
    expect(boss.chargeState).toBe('windup');
    expect(boss.telegraph).toMatchObject({ type: 'charge' });

    // The charge is under way: the fan and the volley due now wait for it.
    boss.spreadTimer = 0;
    boss.volleyTimer = 0;
    const during = new Set();
    while (boss.chargeState !== 'idle') {
      eventBus.emit.mockClear();
      boss.updateAttacks(STEP, target);
      if (boss.chargeState !== 'idle') {
        for (const pattern of patterns(eventBus)) during.add(pattern);
      }
    }
    expect(during).toEqual(new Set(['charge-burst']));
    expect(boss.telegraph).toMatchObject({ type: 'fan' });
  });

  it('drops a fan it was winding up when its stage changes, so the warning never hangs', () => {
    const { boss } = createPrime();
    boss.spreadTimer = 0;
    boss.updateAttacks(STEP, target);
    expect(boss.telegraph?.type).toBe('fan');
    nextStage(boss, 1.05 - boss.phaseThresholds[0]);
    expect(boss.spreadWindupTimer).toBe(0);
    expect(boss.telegraph?.type).not.toBe('fan');
  });
});
