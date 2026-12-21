import { describe, expect, it, vi } from 'vitest';

import { BOSS_KINDS } from '../../../../../src/data/enemies/boss.js';
import { wardenTransmission } from '../../../../../src/modules/ui/transmissions.js';
import {
  LAST_STAGE_LEAD,
  stageLead,
} from '../../../../../src/modules/enemies/boss/phases.js';
import { aimAhead } from '../../../../../src/modules/enemies/boss/playerTarget.js';
import { bossRung } from '../../../../../src/data/sectors.js';
import SentinelFoundryMother from '../../../../../src/modules/enemies/types/bosses/foundry-mother.js';
import { BOSS_HIT_CEILING } from '../../../../../src/modules/PlayerSystem.js';

const MOTHER = BOSS_KINDS['foundry-mother'];
const STEP = 1 / 60;
const SHIP = { x: 650, y: 420 };
const DEG = Math.PI / 180;

const createMother = (x = 400, y = 300) => {
  const eventBus = { on: vi.fn(), off: vi.fn(), emit: vi.fn() };
  const escorts = [];
  const system = {
    dependencies: { eventBus },
    applyDirectDamageToPlayer: vi.fn(),
    acquireEnemyViaFactory: vi.fn((type, config) => {
      const escort = {
        id: `escort-${escorts.length}`,
        type,
        alive: true,
        x: config.x,
        y: config.y,
        addTag: vi.fn(),
      };
      escorts.push(escort);
      return escort;
    }),
  };
  const boss = new SentinelFoundryMother(system);
  boss.initialize({ id: 'mother-test', x, y, wave: MOTHER.layer });
  return { boss, system, eventBus, escorts };
};

const target = (position = SHIP) => ({
  position: { ...position },
  aim: { ...position },
  player: { velocity: { vx: 0, vy: 0 } },
});

// What the boss is handed in play (boss/playerTarget.js): its aim leads the
// ship by its stage's lead.
const leadTarget = (boss, position, velocity) => ({
  position: { ...position },
  aim: aimAhead(position, velocity, stageLead(boss)),
  player: { velocity },
});

const run = (boss, seconds, aim = target()) => {
  for (let t = 0; t < seconds; t += STEP) boss.handlePhaseIntro(STEP, aim);
};

const runUntil = (boss, test, aim = target(), limit = 30) => {
  for (let t = 0; t < limit && !test(); t += STEP) {
    boss.handlePhaseIntro(STEP, aim);
  }
};

// Seconds until `test` holds.
const timeUntil = (boss, test, aim = target()) => {
  let t = 0;
  for (; t < 30 && !test(); t += STEP) boss.handlePhaseIntro(STEP, aim);
  return t;
};

// The point `distance` px out along arm 0's centre.
const onArm = (boss, distance = 150) => {
  const { angle } = boss.arms.segments[0];
  return target({
    x: boss.x + Math.cos(angle) * distance,
    y: boss.y + Math.sin(angle) * distance,
  });
};

describe('Sentinel Foundry Mother', () => {
  it('is a Sentinel boss with its own health on its layer', () => {
    const { boss } = createMother();
    const base = 1500 * 1.2 ** (MOTHER.layer - 1);

    expect(boss.type).toBe('boss');
    expect(boss.bossKind).toBe('foundry-mother');
    expect(boss.tier).toBe('sentinel');
    expect(boss.displayName).toBe('Foundry Mother');
    expect(boss.maxHealth).toBe(Math.ceil(base * MOTHER.healthFactor));
    expect(boss.minionTypes).toEqual(['drone']);
  });

  it('shoved off mid-field, crawls back while it stands', () => {
    // (the movement step moves it by its velocity: here only its steering)
    const { boss } = createMother(150, 300);
    runUntil(boss, () => boss.foundryState === 'assemble');
    run(boss, 1);
    expect(boss.foundryState).toBe('assemble');
    expect(boss.vx).toBeCloseTo(MOTHER.drift.maxSpeed, 0);

    const centred = createMother().boss;
    centred.vx = 40;
    runUntil(centred, () => centred.foundryState === 'assemble');
    run(centred, 1);
    expect(Math.abs(centred.vx)).toBeLessThan(1);
  });

  it('opens its bays, builds, and spawns one escort Drone per bay through the minion path', () => {
    const { boss, system, escorts } = createMother();
    runUntil(boss, () => boss.foundryState === 'assemble');
    expect(boss.bays.map((bay) => bay.progress)).toEqual([0, 0]);
    run(boss, MOTHER.bays.warn + STEP);
    expect(boss.bays.every((bay) => bay.open === 1)).toBe(true);
    run(boss, MOTHER.cycle[0].build / 2);
    expect(boss.bays[0].progress).toBeCloseTo(0.5, 1);
    expect(system.acquireEnemyViaFactory).not.toHaveBeenCalled();

    runUntil(boss, () => boss.foundryState !== 'assemble');
    expect(boss.foundryState).toBe('sweep');
    expect(system.acquireEnemyViaFactory).toHaveBeenCalledTimes(2);
    expect(system.acquireEnemyViaFactory.mock.calls[0][0]).toBe('drone');
    escorts.forEach((escort) => {
      expect(escort.addTag).toHaveBeenCalledWith('minion');
      expect(escort).toMatchObject({
        isBossMinion: true,
        spawnedByBossId: boss.id,
      });
    });
    expect(boss.escortsAlive()).toBe(2);
  });

  it('never keeps more than its cap of escorts alive; a bay over it stays shut', () => {
    const { boss, system, escorts } = createMother();
    const cap = MOTHER.cycle[0].escortCap;
    for (let cycle = 0; cycle < 3; cycle += 1) {
      runUntil(boss, () => boss.foundryState === 'vent');
      runUntil(boss, () => boss.foundryState === 'drift');
    }
    expect(system.acquireEnemyViaFactory).toHaveBeenCalledTimes(cap);
    expect(boss.escortsAlive()).toBe(cap);

    // one lost: only one bay opens next time
    escorts[0].alive = false;
    runUntil(boss, () => boss.foundryState === 'assemble');
    expect(boss.bayCount).toBe(1);
    runUntil(boss, () => boss.foundryState === 'sweep');
    expect(system.acquireEnemyViaFactory).toHaveBeenCalledTimes(cap + 1);
    expect(boss.bays[1].open).toBe(0);
    expect(boss.escortsAlive()).toBe(cap);
  });

  it('scraps the units and vents longer when hit for its scrap share of health while building', () => {
    const { boss, system } = createMother();
    const cycle = MOTHER.cycle[0];
    runUntil(boss, () => boss.foundryState === 'assemble');
    run(boss, MOTHER.bays.warn + 1);
    boss.takeDamage(boss.maxHealth * (MOTHER.scrapShare - 0.02));
    expect(boss.foundryState).toBe('assemble');
    boss.takeDamage(boss.maxHealth * 0.021);
    expect(boss.foundryState).toBe('stagger');
    expect(boss.bays.every((bay) => bay.progress === 0)).toBe(true);

    runUntil(boss, () => boss.foundryState === 'vent');
    expect(system.acquireEnemyViaFactory).not.toHaveBeenCalled();
    const long = timeUntil(boss, () => boss.foundryState === 'drift');
    expect(long).toBeCloseTo(cycle.vent + MOTHER.scrapVent, 1);

    // less than that: the escorts come and the next vent is the usual one
    runUntil(boss, () => boss.foundryState === 'assemble');
    run(boss, MOTHER.bays.warn + 1);
    boss.takeDamage(boss.maxHealth * 0.04);
    runUntil(boss, () => boss.foundryState === 'vent');
    expect(system.acquireEnemyViaFactory).toHaveBeenCalledTimes(2);
    const usual = timeUntil(boss, () => boss.foundryState === 'drift');
    expect(usual).toBeCloseTo(cycle.vent, 1);
  });

  it('takes full damage while its bays are open or it vents, 30 % with a clang otherwise', () => {
    const { boss, eventBus } = createMother();
    const hit = () => {
      const before = boss.health;
      boss.takeDamage(100, { hitPosition: { x: 450, y: 300 } });
      return before - boss.health;
    };

    expect(hit()).toBeCloseTo(100 * MOTHER.shellDamageFactor);
    const sent = eventBus.emit.mock.calls.map(([name]) => name);
    expect(sent).toContain('bulwark-plate-hit');

    runUntil(boss, () => boss.foundryState === 'assemble');
    expect(hit()).toBeCloseTo(100);
    runUntil(boss, () => boss.foundryState === 'sweep');
    expect(hit()).toBeCloseTo(100 * MOTHER.shellDamageFactor);
    runUntil(boss, () => boss.foundryState === 'vent');
    expect(hit()).toBeCloseTo(100);
    run(boss, 0.5);
    expect(boss.ventOpen).toBeGreaterThan(0.9);
    expect(boss.armReach).toBe(1);
    runUntil(boss, () => boss.foundryState === 'drift');
    expect(hit()).toBeCloseTo(100 * MOTHER.shellDamageFactor);
  });

  it('reaches past the ship’s distance at the warning, within its least and most reach', () => {
    const { lead, outer, maxReach } = MOTHER.arms;
    const reachFor = (distance) => {
      const { boss } = createMother();
      const aim = target({ x: 400 + distance, y: 300 });
      runUntil(boss, () => boss.arms, aim);
      const reach = boss.arms.segments[0].outer;
      run(
        boss,
        MOTHER.cycle[0].armWarn + 0.3,
        target({ x: 400, y: 300 + distance })
      );
      expect(boss.arms.segments[1].outer).toBe(reach);
      return reach;
    };

    expect(reachFor(100)).toBe(outer);
    expect(reachFor(280)).toBeCloseTo(280 + lead, 0);
    expect(reachFor(380)).toBe(maxReach);
  });

  it('reaches a ship that has kept far past its most reach, and burns it', () => {
    const { boss, system } = createMother();
    // the farthest point of the field from a Mother at mid-field
    const corner = { ...target({ x: 0, y: 0 }), habits: { far: true } };
    runUntil(boss, () => boss.arms, corner);
    expect(boss.arms.segments[0].outer).toBeCloseTo(500 + MOTHER.arms.lead, 0);
    runUntil(boss, () => boss.foundryState === 'vent', corner);
    expect(system.applyDirectDamageToPlayer).toHaveBeenCalledWith(
      expect.any(Number),
      expect.objectContaining({ cause: 'boss-arm' })
    );
  });

  it('centres its swing on the ship in its first stage, ahead of it in its last', () => {
    const swingMiddle = (stage) => {
      const { boss } = createMother();
      boss.currentPhase = stage;
      const flying = leadTarget(boss, SHIP, { vx: 0, vy: -300 });
      runUntil(boss, () => boss.arms, flying);
      return boss.sweepFrom + boss.sweepArc / 2;
    };
    // the Mother at (400, 300), the ship at (650, 420)
    const bearing = (y) => Math.atan2(y - 300, SHIP.x - 400);

    expect(swingMiddle(0)).toBeCloseTo(bearing(SHIP.y));
    expect(swingMiddle(MOTHER.phaseCount - 1)).toBeCloseTo(
      bearing(SHIP.y - 300 * LAST_STAGE_LEAD)
    );
  });

  it('hurts a ship inside a swinging arm, not one outside or during the warning', () => {
    const { boss, system } = createMother();
    runUntil(boss, () => boss.arms);
    expect(boss.arms).toMatchObject({ type: 'arms', phase: 'warn', solid: 0 });
    expect(boss.arms.segments).toHaveLength(2);
    expect(boss.arms.segments[0]).toMatchObject({
      inner: MOTHER.arms.inner,
      outer: boss.armOuter,
    });
    for (let t = 0; t < MOTHER.cycle[0].armWarn - 0.05; t += STEP) {
      boss.handlePhaseIntro(STEP, onArm(boss));
    }
    expect(boss.arms.phase).toBe('warn');
    expect(system.applyDirectDamageToPlayer).not.toHaveBeenCalled();

    const past = boss.armOuter + 30;
    runUntil(boss, () => boss.arms.phase === 'sweep', onArm(boss, past));
    run(boss, 0.5, onArm(boss, past));
    expect(system.applyDirectDamageToPlayer).not.toHaveBeenCalled();

    boss.handlePhaseIntro(STEP, onArm(boss));
    expect(system.applyDirectDamageToPlayer).toHaveBeenCalledTimes(1);
    const [amount, hit] = system.applyDirectDamageToPlayer.mock.calls[0];
    expect(amount).toBe(
      Math.round(boss.contactDamage * MOTHER.arms.damageFactor)
    );
    expect(hit.cause).toBe('boss-arm');
    for (let t = 0; t < 0.8; t += STEP)
      boss.handlePhaseIntro(STEP, onArm(boss));
    expect(system.applyDirectDamageToPlayer).toHaveBeenCalledTimes(
      1 + Math.floor(0.8 / MOTHER.burnTick)
    );
  });

  it("names the arm's spine at the ship's distance as the point it hits from", () => {
    const { boss, system } = createMother();
    runUntil(boss, () => boss.arms?.phase === 'sweep');
    system.applyDirectDamageToPlayer.mockClear();
    boss.burnTimer = 0;
    // inside the arm, a little off its spine
    const { angle } = boss.arms.segments[0];
    const off = angle + 0.1;
    const ship = {
      x: boss.arms.x + Math.cos(off) * 150,
      y: boss.arms.y + Math.sin(off) * 150,
    };
    boss.handlePhaseIntro(STEP, target(ship));
    const [, hit] = system.applyDirectDamageToPlayer.mock.calls[0];
    const { angle: now } = boss.arms.segments.find(
      (s) =>
        Math.abs(Math.atan2(Math.sin(off - s.angle), Math.cos(off - s.angle))) <
        1
    );
    expect(hit.from.x).toBeCloseTo(boss.arms.x + Math.cos(now) * 150, 6);
    expect(hit.from.y).toBeCloseTo(boss.arms.y + Math.sin(now) * 150, 6);
    expect(
      Math.hypot(hit.from.x - ship.x, hit.from.y - ship.y)
    ).toBeGreaterThan(1);
  });

  it('an arm passing over a still ship lands two small hits, past the hull’s 0.5 s protection', () => {
    for (let stage = 0; stage < MOTHER.phaseCount; stage += 1) {
      const { boss, system } = createMother();
      boss.currentPhase = stage;
      const times = [];
      let t = 0;
      system.applyDirectDamageToPlayer.mockImplementation(() => times.push(t));
      runUntil(boss, () => boss.arms?.phase === 'sweep');
      for (; t < 30 && boss.arms?.phase === 'sweep'; t += STEP) {
        boss.handlePhaseIntro(STEP, target());
      }

      expect(times).toHaveLength(2);
      expect(times[1] - times[0]).toBeGreaterThan(0.5);
      for (const [amount] of system.applyDirectDamageToPlayer.mock.calls) {
        // under one boss hit's ceiling on a 100 hull: small next to the
        // single hit of up to 40 it replaced
        expect(amount).toBeLessThan(BOSS_HIT_CEILING * 100);
      }
    }
  });

  it('swings its arms through the arc, the other way next cycle', () => {
    const { boss } = createMother();
    const arc = MOTHER.cycle[0].sweepArc * DEG;
    runUntil(boss, () => boss.arms?.phase === 'sweep');
    const first = boss.armAngle;
    runUntil(boss, () => boss.foundryState === 'vent');
    const swept = boss.armAngle - first;
    expect(swept).toBeCloseTo(arc, 1);

    runUntil(boss, () => boss.foundryState === 'drift');
    runUntil(boss, () => boss.arms?.phase === 'sweep');
    const second = boss.armAngle;
    runUntil(boss, () => boss.foundryState === 'vent');
    expect(boss.armAngle - second).toBeCloseTo(-swept, 1);
  });

  it('past its stage mark sweeps wider and back again, keeps one more escort, and the stage rule presses its timing', () => {
    const { boss } = createMother();
    boss.health = boss.maxHealth * 0.45;
    boss.evaluatePhaseTransition();
    expect(boss.currentPhase).toBe(1);
    // pace: the stage's pressure (2) times its campaign step
    expect(boss.cycle().drift).toBeCloseTo(
      MOTHER.cycle[0].drift / (2 * bossRung('foundry-mother'))
    );
    expect(boss.cycle()).toMatchObject({
      build: 3,
      escortCap: 5,
      sweepArc: 180,
      sweepTime: 1.6,
      vent: 2.5,
    });
    expect(boss.cycle().armWarn).toBeCloseTo(0.7 / Math.SQRT2);

    const step = () => boss.handlePhaseAssault(STEP, target());
    for (let t = 0; t < 20 && boss.foundryState !== 'assemble'; t += STEP) {
      step();
    }
    let building = 0;
    for (; boss.foundryState === 'assemble'; building += STEP) step();
    expect(building).toBeCloseTo(MOTHER.bays.warn + 3, 1);
    const pass = () => {
      for (let t = 0; t < 5 && boss.arms?.phase !== 'sweep'; t += STEP) step();
      const from = boss.armAngle;
      let to = from;
      while (boss.arms?.phase === 'sweep') {
        to = boss.armAngle;
        step();
      }
      return to - from;
    };
    const first = pass();
    expect(Math.abs(first)).toBeCloseTo(Math.PI, 1);
    // the second pass: its own warning, then back the other way
    expect(boss.arms).toMatchObject({ phase: 'warn' });
    expect(pass()).toBeCloseTo(-first, 1);
    expect(boss.foundryState).toBe('vent');
  });

  it('speaks its own lines by kind', () => {
    expect(wardenTransmission(15, 'warning', 'foundry-mother')).toEqual({
      key: 'boss:foundry-mother:warning',
      speaker: 'FOUNDRY MOTHER',
      text: 'Assembly line active. Chassis count: unfinished. Intruder count: one.',
    });
    expect(wardenTransmission(15, 'defeated', 'foundry-mother').text).toBe(
      'Foundry Mother stopped. The line is still. The count is wrong and will stay wrong.'
    );
  });
  it('announces its attack once, as the arms start to swing', () => {
    const { boss, eventBus } = createMother();
    const attacks = () =>
      eventBus.emit.mock.calls.filter(
        ([name]) => name === 'boss-attack-started'
      );
    runUntil(boss, () => boss.arms?.phase === 'warn');
    expect(attacks()).toHaveLength(0);
    runUntil(boss, () => boss.arms?.phase === 'sweep');
    expect(attacks()).toHaveLength(1);
    expect(attacks()[0][1].enemy).toBe(boss);
  });
});
