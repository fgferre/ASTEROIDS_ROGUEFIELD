import { describe, expect, it, vi } from 'vitest';

import { BOSS_KINDS } from '../../../../../src/data/enemies/boss.js';
import {
  LAST_STAGE_LEAD,
  stageLead,
} from '../../../../../src/modules/enemies/boss/phases.js';
import { aimAhead } from '../../../../../src/modules/enemies/boss/playerTarget.js';
import SentinelQuarryMaw from '../../../../../src/modules/enemies/types/bosses/quarry-maw.js';
import { ASTEROID_SIZES } from '../../../../../src/core/GameConstants.js';

const MAW = BOSS_KINDS['quarry-maw'];
const STEP = 1 / 60;
const SHIP = { x: 700, y: 300 };

const rock = (x, y) => ({ type: 'asteroid', x, y, vx: 0, vy: 0, radius: 12 });

// A Maw at (400, 300) facing the ship at (700, 300), over a field of `rocks`.
const createMaw = (rocks = []) => {
  const eventBus = { on: vi.fn(), off: vi.fn(), emit: vi.fn() };
  const system = {
    dependencies: { eventBus },
    forEachActiveEnemy: (fn) => rocks.forEach(fn),
    invalidateActiveEnemyCache: vi.fn(),
    acquireEnemyViaFactory: vi.fn((type, config) => ({ type, ...config })),
    waveManager: { onEnemyDestroyed: vi.fn(), registerDynamicMinion: vi.fn() },
    applyDirectDamageToPlayer: vi.fn(),
  };
  const boss = new SentinelQuarryMaw(system);
  boss.initialize({ id: 'maw-test', x: 400, y: 300, wave: MAW.layer });
  boss.facing = 0;
  // the rocks drift as the field moves them
  const step = (aim) => {
    boss.handlePhaseIntro(STEP, aim);
    for (const r of rocks) {
      r.x += r.vx * STEP;
      r.y += r.vy * STEP;
    }
  };
  return { boss, system, eventBus, step };
};

const target = (velocity = { vx: 0, vy: 0 }) => ({
  position: { ...SHIP },
  aim: { ...SHIP },
  player: { velocity },
});

// What the boss is handed in play (boss/playerTarget.js): its aim leads the
// ship by its stage's lead.
const leadTarget = (boss, velocity) => ({
  position: { ...SHIP },
  aim: aimAhead(SHIP, velocity, stageLead(boss)),
  player: { velocity },
});

// Runs the loop until it reaches `state` (or `seconds` pass).
const runUntil = ({ boss, step }, state, aim = target()) => {
  for (let t = 0; t < 20 && boss.mawState !== state; t += STEP) step(aim);
};

describe('Sentinel Quarry Maw', () => {
  it('is a Sentinel boss with its own health on its layer', () => {
    const { boss } = createMaw();
    const base = 1500 * 1.2 ** (MAW.layer - 1);

    expect(boss.type).toBe('boss');
    expect(boss.bossKind).toBe('quarry-maw');
    expect(boss.tier).toBe('sentinel');
    expect(boss.displayName).toBe('Quarry Maw');
    expect(boss.maxHealth).toBe(Math.ceil(base * MAW.healthFactor));
  });

  it('swallows the rocks its intake pulls in, paying nothing', () => {
    const inCone = rock(560, 300);
    const behind = rock(250, 300);
    const maw = createMaw([inCone, behind]);
    const { boss, system, eventBus } = maw;

    runUntil(maw, 'intake');
    expect(boss.telegraph).toMatchObject({ type: 'intake' });
    runUntil(maw, 'eject-windup');

    expect(inCone.destroyed).toBe(true);
    expect(behind.destroyed).toBeUndefined();
    expect(boss.swallowedTotal).toBe(1);
    expect(system.waveManager.onEnemyDestroyed).toHaveBeenCalledTimes(1);
    const sent = eventBus.emit.mock.calls.map(([name]) => name);
    expect(sent).not.toContain('enemy-destroyed');
  });

  it('pulls the ship toward the open mouth while it is in the cone', () => {
    const maw = createMaw();
    const { boss } = maw;
    const velocity = { vx: 0, vy: 0 };

    runUntil(maw, 'intake', target(velocity));
    for (let t = 0; t < 1; t += STEP) maw.step(target(velocity));

    expect(boss.jawsOpen).toBe(true);
    expect(velocity.vx).toBeLessThan(0);
    expect(velocity.vx).toBeGreaterThan(-MAW.cycle[0].shipPull * 1.1);
  });

  it('takes a fraction of the damage shut and all of it open', () => {
    const { boss } = createMaw();
    const full = boss.health;

    boss.takeDamage(100);
    expect(full - boss.health).toBeCloseTo(100 * MAW.closedDamageFactor);

    boss.jawOpen = 1;
    const before = boss.health;
    boss.takeDamage(100);
    expect(before - boss.health).toBeCloseTo(100);
  });

  it('spits as many rocks as it swallowed, within min and max', () => {
    const { boss, system } = createMaw();
    const spat = (swallowed) => {
      system.acquireEnemyViaFactory.mockClear();
      boss.swallowed = swallowed;
      boss.eject(boss.cycle());
      return system.acquireEnemyViaFactory.mock.calls.filter(
        ([type, config]) => type === 'asteroid' && config.size === 'small'
      ).length;
    };

    expect(spat(0)).toBe(MAW.cycle[0].ejectMin);
    expect(spat(5)).toBe(5);
    expect(spat(20)).toBe(MAW.eject.max);
  });

  it('changes phase once at its mark: a faster cycle, a wider fan', () => {
    const { boss } = createMaw();
    boss.jawOpen = 1;

    boss.takeDamage(boss.maxHealth * (0.95 - boss.phaseThresholds[0]));
    expect(boss.currentPhase).toBe(0);
    boss.takeDamage(boss.maxHealth * 0.1);

    expect(boss.currentPhase).toBe(1);
    expect(boss.cycle().drift).toBeLessThan(MAW.cycle[0].drift);
    expect(boss.cycle().intake).toBe(MAW.cycle[0].intake);
    expect(boss.cycle().fanArc).toBeGreaterThan(MAW.cycle[0].fanArc);
    boss.invulnerable = false;
    boss.takeDamage(boss.maxHealth * 0.3);
    expect(boss.currentPhase).toBe(1);
  });

  it('throws rocks that hit with its damage factor', () => {
    const { boss, system } = createMaw();
    system.acquireEnemyViaFactory.mockClear();
    boss.eject(boss.cycle());
    const rocks = system.acquireEnemyViaFactory.mock.results.map(
      (r) => r.value
    );
    expect(rocks.length).toBeGreaterThan(0);
    for (const rock of rocks) expect(rock.damageFactor).toBe(MAW.damageFactor);
  });

  it('spits twice in its second phase: more rocks, faster, a heavy one, the second fan through the gaps', () => {
    const { boss, system } = createMaw();
    boss.currentPhase = 1;
    const second = boss.cycle();
    boss.beginEject(second);
    system.acquireEnemyViaFactory.mockClear();
    const rocks = () =>
      system.acquireEnemyViaFactory.mock.calls
        .filter(([type]) => type === 'asteroid')
        .map(([, config]) => config);

    for (let t = 0; t < second.ejectWindup + 0.05; t += 1 / 60) {
      boss.updateMaw(1 / 60, null);
    }
    const first = rocks();
    expect(first).toHaveLength(second.ejectMin);
    expect(first.filter((rock) => rock.size === 'medium')).toHaveLength(1);
    expect(Math.hypot(first[0].vx, first[0].vy)).toBeCloseTo(second.ejectSpeed);
    expect(second.ejectSpeed).toBeGreaterThan(MAW.cycle[0].ejectSpeed);
    expect(boss.mawState).toBe('eject-windup');

    for (let t = 0; t < second.salvoGap + 0.05; t += 1 / 60) {
      boss.updateMaw(1 / 60, null);
    }
    expect(rocks()).toHaveLength(second.ejectMin * 2 - 1);
    expect(boss.mawState).toBe('drift');
  });

  it('spits a full fan at the ship in its first stage, more and faster in its second', () => {
    // a 3-rock fan at 170 px/s never reached a ship that stepped aside
    const spit = (stage) => {
      const { boss, system } = createMaw();
      boss.currentPhase = stage;
      boss.beginEject(boss.cycle());
      for (let t = 0; t < 3 && boss.mawState !== 'drift'; t += STEP) {
        boss.updateMaw(STEP, target());
      }
      return system.acquireEnemyViaFactory.mock.calls
        .filter(([type]) => type === 'asteroid')
        .map(([, rock]) => rock);
    };

    const { ejectMin, ejectSpeed } = MAW.cycle[0];
    expect(ejectMin).toBeGreaterThanOrEqual(5);
    expect(ejectMin % 2).toBe(1);
    expect(ejectSpeed).toBeGreaterThanOrEqual(200);
    const first = spit(0);
    expect(first).toHaveLength(ejectMin);
    const centre = first[(ejectMin - 1) / 2];
    expect(Math.atan2(centre.vy, centre.vx)).toBeCloseTo(0, 2);
    expect(Math.hypot(centre.vx, centre.vy)).toBeCloseTo(ejectSpeed);
    const second = spit(1);
    expect(second.length).toBeGreaterThan(first.length);
    expect(Math.hypot(second[0].vx, second[0].vy)).toBeGreaterThan(ejectSpeed);
  });

  it('bears every salvo’s rocks apart, the centre one at the mouth, each warned from where it is born', () => {
    // born on one point, they knocked each other off their lines
    for (const stage of [0, 1]) {
      for (let swallowed = 0; swallowed <= MAW.eject.max; swallowed += 1) {
        for (const salvo of [0, 1]) {
          const { boss, system } = createMaw();
          boss.currentPhase = stage;
          boss.swallowed = swallowed;
          boss.beginEject(boss.cycle());
          boss.salvo = salvo;
          boss.aimFan(boss.cycle());
          system.acquireEnemyViaFactory.mockClear();
          boss.eject(boss.cycle());
          const rocks = system.acquireEnemyViaFactory.mock.calls.map(
            ([, rock]) => rock
          );
          rocks.forEach((a, i) => {
            const line = boss.telegraph.lines[i];
            expect([line.x, line.y]).toEqual([a.x, a.y]);
            expect(line.angle).toBeCloseTo(Math.atan2(a.vy, a.vx));
            for (const b of rocks.slice(i + 1)) {
              expect(Math.hypot(a.x - b.x, a.y - b.y)).toBeGreaterThanOrEqual(
                ASTEROID_SIZES[a.size] + ASTEROID_SIZES[b.size]
              );
            }
          });
          if (rocks.length % 2) {
            const centre = rocks[(rocks.length - 1) / 2];
            expect(centre.x).toBeCloseTo(boss.mouthPoint().x);
            expect(centre.y).toBeCloseTo(boss.mouthPoint().y);
            expect(Math.atan2(centre.vy, centre.vx)).toBeCloseTo(boss.facing);
          }
        }
      }
    }
  });

  it('spits its fan at the ship in its first stage, ahead of it in its last', () => {
    const fanAngle = (stage) => {
      const { boss, system } = createMaw();
      boss.currentPhase = stage;
      boss.beginEject(boss.cycle());
      const aim = leadTarget(boss, { vx: 0, vy: 300 });
      for (let t = 0; t < boss.cycle().ejectWindup + 0.05; t += STEP) {
        boss.updateMaw(STEP, aim);
      }
      const angles = system.acquireEnemyViaFactory.mock.calls
        .filter(([type]) => type === 'asteroid')
        .map(([, rock]) => Math.atan2(rock.vy, rock.vx));
      return angles.reduce((sum, a) => sum + a, 0) / angles.length;
    };

    expect(fanAngle(0)).toBeCloseTo(0, 2);
    // the ship at (700, 300), the Maw at (400, 300)
    expect(fanAngle(MAW.phaseCount - 1)).toBeCloseTo(
      Math.atan2(300 * LAST_STAGE_LEAD, 300),
      2
    );
  });
  it('announces its attack once, as the jaws open on the intake', () => {
    const maw = createMaw();
    const attacks = () =>
      maw.eventBus.emit.mock.calls.filter(
        ([name]) => name === 'boss-attack-started'
      );
    runUntil(maw, 'intake-windup');
    expect(attacks()).toHaveLength(0);
    runUntil(maw, 'intake');
    expect(attacks()).toHaveLength(1);
    expect(attacks()[0][1].enemy).toBe(maw.boss);
    expect(attacks()[0][1].position).toEqual({ x: maw.boss.x, y: maw.boss.y });
  });
});
