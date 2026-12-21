import { describe, expect, it, vi } from 'vitest';

import { getContent } from '../../../src/content/registry.js';
import { CASTER_SHELL_RADIUS } from '../../../src/content/enemies/caster.js';
import RandomService from '../../../src/core/RandomService.js';
import { recipeEnemyClass } from '../../../src/modules/enemies/types/RecipeEnemy.js';
import { EnemyDamageSystem } from '../../../src/modules/enemies/systems/EnemyDamageSystem.js';

const Caster = recipeEnemyClass(getContent('enemies', 'caster'));
const {
  interval: CASTER_FIRE_INTERVAL,
  lead: CASTER_LEAD_SECONDS,
  damage: CASTER_SHELL_DAMAGE,
  flight: CASTER_SHELL_FLIGHT,
  telegraph: CASTER_TELEGRAPH_SECONDS,
} = getContent('enemies', 'caster').behaviors['lob-shell'];

const setup = (playerAt) => {
  const player = {
    position: { ...playerAt },
    velocity: { vx: 0, vy: 0 },
    getVelocity: () => player.velocity,
    takeDamage: vi.fn(() => 80),
    shield: {},
  };
  const eventBus = { emit: vi.fn() };
  const damage = new EnemyDamageSystem({
    facade: {
      eventBus,
      getCachedPlayer: () => player,
      getPlayerPositionSnapshot: (p) => p.position,
    },
  });
  const caster = new Caster(
    {
      eventBus,
      getCachedPlayer: () => player,
      applyDirectDamageToPlayer: (amount, context) =>
        damage.applyDirectDamageToPlayer(amount, context),
    },
    { id: 'caster-1', x: 100, y: 300 }
  );
  caster.fireTimer = CASTER_FIRE_INTERVAL; // the first shot is spread; pin it
  return { player, eventBus, caster };
};

describe('Caster', () => {
  it('holds its range: closes in from afar, backs off when crowded', () => {
    const { player, caster } = setup({ x: 700, y: 300 });
    caster.onUpdate(1 / 60);
    expect(caster.vx).toBeGreaterThan(0);
    player.position.x = 250;
    caster.onUpdate(1 / 60);
    expect(caster.vx).toBeLessThan(0);
    player.position.x = 430;
    caster.onUpdate(1 / 60);
    expect(caster.vx).toBe(0);
  });

  it('lobs a shell ahead of the ship that lands after its flight and hurts the ship inside the blast only', () => {
    const lob = (landingOffset) => {
      const { player, eventBus, caster } = setup({ x: 430, y: 300 });
      player.velocity = { vx: 100, vy: 0 };
      caster.onUpdate(CASTER_FIRE_INTERVAL - 0.01);
      expect(caster.telegraphRatio).toBeGreaterThan(0.9);
      caster.onUpdate(0.02);
      const landing = 430 + 100 * CASTER_LEAD_SECONDS;
      expect(caster.shell).toMatchObject({ x: landing, y: 300 });

      player.velocity = { vx: 0, vy: 0 };
      player.position.x = landing + landingOffset;
      caster.onUpdate(CASTER_SHELL_FLIGHT - 0.05);
      expect(player.takeDamage).not.toHaveBeenCalled();
      caster.onUpdate(0.1);
      expect(caster.shell).toBeNull();
      expect(caster.scorch).toBeUndefined(); // nothing left on the field
      expect(eventBus.emit).toHaveBeenCalledWith(
        'caster-shell-landed',
        expect.objectContaining({
          enemyId: 'caster-1',
          position: { x: landing, y: 300 },
          radius: CASTER_SHELL_RADIUS,
          damage: CASTER_SHELL_DAMAGE,
        })
      );
      expect(eventBus.emit).not.toHaveBeenCalledWith(
        'asteroid-volatile-exploded',
        expect.anything()
      );
      return player.takeDamage;
    };

    expect(lob(CASTER_SHELL_RADIUS - 20)).toHaveBeenCalledWith(
      CASTER_SHELL_DAMAGE,
      expect.any(Caster),
      { x: 430 + 100 * CASTER_LEAD_SECONDS, y: 300 }
    );
    expect(lob(CASTER_SHELL_RADIUS + 20)).not.toHaveBeenCalled();
  });

  it('announces its telegraph once as it starts, then the shell it fires at the aim', () => {
    const { eventBus, caster } = setup({ x: 430, y: 300 });
    const sent = (name) =>
      eventBus.emit.mock.calls.filter(([event]) => event === name);

    caster.onUpdate(CASTER_FIRE_INTERVAL - CASTER_TELEGRAPH_SECONDS - 0.01);
    expect(sent('caster-telegraphed')).toHaveLength(0);
    caster.onUpdate(0.02);
    caster.onUpdate(0.2);
    expect(sent('caster-telegraphed')).toHaveLength(1);
    expect(sent('caster-telegraphed')[0][1]).toMatchObject({
      enemyId: 'caster-1',
      position: { x: 100, y: 300 },
      target: { x: 430, y: 300 },
    });
    expect(sent('caster-shell-fired')).toHaveLength(0);

    caster.onUpdate(CASTER_TELEGRAPH_SECONDS);
    expect(sent('caster-shell-fired')).toHaveLength(1);
    expect(sent('caster-shell-fired')[0][1]).toMatchObject({
      position: { x: 100, y: 300 },
      target: { x: 430, y: 300 },
    });
  });

  it('fixes its aim as the ring appears: a ship that moves on is not followed', () => {
    const { player, eventBus, caster } = setup({ x: 430, y: 300 });
    caster.onUpdate(CASTER_FIRE_INTERVAL - CASTER_TELEGRAPH_SECONDS + 0.01);
    player.position.x = 600;
    player.position.y = 120;
    caster.onUpdate(CASTER_TELEGRAPH_SECONDS);

    const fired = eventBus.emit.mock.calls.find(
      ([event]) => event === 'caster-shell-fired'
    );
    expect(fired[1].target).toEqual({ x: 430, y: 300 });
    // The warning plus the flight outlast a plain flight out of the blast.
    const SHIP_THRUST_SPEED = 90; // px/s measured by the test pilot
    expect(
      (CASTER_TELEGRAPH_SECONDS + CASTER_SHELL_FLIGHT) * SHIP_THRUST_SPEED
    ).toBeGreaterThan(CASTER_SHELL_RADIUS);
  });

  it('spreads only its first shot: Casters born together do not share a fire timer', () => {
    const firstTimers = (seed) =>
      ['a', 'b', 'c', 'd'].map((id) => {
        const system = {
          eventBus: { emit: vi.fn() },
          getRandomScope: (scope, { label }) =>
            new RandomService(`${seed}:${label}`),
        };
        return new Caster(system, { id, x: 100, y: 300 }).fireTimer;
      });
    const timers = firstTimers(7);
    expect(new Set(timers).size).toBe(timers.length);
    timers.forEach((timer) => {
      expect(timer).toBeGreaterThanOrEqual(CASTER_FIRE_INTERVAL * 0.75);
      expect(timer).toBeLessThanOrEqual(CASTER_FIRE_INTERVAL * 1.25);
    });
    expect(firstTimers(7)).toEqual(timers);
  });

  it('fires its second shot exactly one interval after its first', () => {
    const { eventBus, caster } = setup({ x: 430, y: 300 });
    const fired = () =>
      eventBus.emit.mock.calls.filter(([e]) => e === 'caster-shell-fired');
    caster.fireTimer = 3.3; // a spread first timer
    caster.onUpdate(3.3 + 0.001);
    expect(fired()).toHaveLength(1);
    expect(caster.fireTimer).toBeCloseTo(CASTER_FIRE_INTERVAL - 0.001, 6);
  });
});
