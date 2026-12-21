import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import PlayerSystem from '../../src/modules/PlayerSystem.js';
import PhysicsSystem from '../../src/modules/PhysicsSystem.js';
import UPGRADE_LIBRARY from '../../src/data/upgrades/index.js';
import { UPGRADE_FAMILIES } from '../../src/data/upgrades/families.js';
import { createEventBusMock } from '../__helpers__/mocks.js';
import { cleanupGlobalState, setupGlobalMocks } from '../__helpers__/setup.js';
import {
  DASH_COOLDOWN,
  DASH_DECAY_SECONDS,
  DASH_DURATION,
  DASH_GHOST_COUNT,
  DASH_GHOST_LIFE,
  DASH_IMPULSE,
  DASH_INVULNERABILITY,
} from '../../src/data/constants/gameplay.js';
import { SHIP_MAX_SPEED } from '../../src/data/constants/physics.js';
import shipModels from '../../src/data/shipModels.js';

const DELTA_TIME = 1 / 60;

describe('PlayerSystem dash', () => {
  beforeEach(() => {
    setupGlobalMocks();
  });

  afterEach(() => {
    cleanupGlobalState();
  });

  function makePlayer(held = {}) {
    const eventBus = createEventBusMock();
    const movement = { up: false, down: false, left: false, right: false };
    Object.assign(movement, held);
    const input = { takeStepFrame: vi.fn(() => ({ ...movement })) };
    const player = new PlayerSystem({
      eventBus,
      input,
    });
    player.setFlightScheme('modern', false); // the Flight Computer's flight
    player.position = { x: 400, y: 300 };
    player.velocity = { vx: 0, vy: 0 };
    player.angle = 0;
    return { player, eventBus };
  }

  const steps = (player, count) => {
    for (let i = 0; i < count; i += 1) player.update(DELTA_TIME);
  };

  it('bursts along the nose with brief invulnerability, then settles under max speed', () => {
    const { player, eventBus } = makePlayer();
    eventBus.emit('dash-pressed');
    player.update(DELTA_TIME);

    expect(player.velocity.vx).toBeGreaterThan(SHIP_MAX_SPEED);
    expect(player.velocity.vx).toBeLessThanOrEqual(DASH_IMPULSE);
    expect(Math.abs(player.velocity.vy)).toBeLessThan(1e-6);
    expect(player.invulnerableTimer).toBeGreaterThan(
      DASH_INVULNERABILITY - 2 * DELTA_TIME
    );
    expect(eventBus.emit).toHaveBeenCalledWith(
      'player-dashed',
      expect.objectContaining({ direction: { x: 1, y: 0 } })
    );

    steps(player, 15);
    expect(player.maneuvers.dashGhosts.length).toBeGreaterThan(0);
    steps(player, 10); // past the dash and its decay
    expect(player.maneuvers.dashGhostsDropped).toBe(DASH_GHOST_COUNT);
    expect(
      Math.hypot(player.velocity.vx, player.velocity.vy)
    ).toBeLessThanOrEqual(SHIP_MAX_SPEED);
    expect(player.invulnerableTimer).toBe(0);
  });

  it('eases from dash speed back to max speed over the decay, not in one frame', () => {
    const { player, eventBus } = makePlayer();
    eventBus.emit('dash-pressed');
    player.update(DELTA_TIME);
    while (player.maneuvers.dashTimer > 0) player.update(DELTA_TIME);
    const speed = () => Math.hypot(player.velocity.vx, player.velocity.vy);
    let previous = speed();
    expect(previous).toBeGreaterThan(1.5 * SHIP_MAX_SPEED);
    const decaySteps = Math.round(DASH_DECAY_SECONDS / DELTA_TIME);
    const drops = [];
    for (let i = 0; i < decaySteps; i += 1) {
      player.update(DELTA_TIME);
      const now = speed();
      // The first step still holds the dash's cap (its decay starts full).
      if (i === 0) expect(now).toBeLessThanOrEqual(previous);
      else expect(now).toBeLessThan(previous);
      drops.push(previous - now);
      previous = now;
    }
    // No frame takes a cliff: each loses well under the old 418 → 220 drop.
    expect(Math.max(...drops)).toBeLessThan(0.25 * SHIP_MAX_SPEED);
    expect(previous).toBeLessThanOrEqual(SHIP_MAX_SPEED);
  });

  it('dashes down the screen while only S is held, whatever the heading', () => {
    const { player, eventBus } = makePlayer({ down: true });
    eventBus.emit('dash-pressed');
    player.update(DELTA_TIME);
    expect(player.velocity.vy).toBeGreaterThan(SHIP_MAX_SPEED);
    expect(Math.abs(player.velocity.vx)).toBeLessThan(1e-6);
  });

  it('Classic on a pad: the left stick held back dashes backward, like S', () => {
    const { player } = makePlayer();
    player.controlScheme = 'classic';
    player.maneuvers.startDash({
      up: false,
      down: false,
      left: false,
      right: false,
      pad: true,
      moveX: 0,
      moveY: 0.6,
      aimX: 0,
      aimY: 0,
    });
    expect(player.velocity.vx).toBeLessThan(-SHIP_MAX_SPEED);
  });

  it('dashes left on the screen while only A is held', () => {
    const { player, eventBus } = makePlayer({ left: true });
    eventBus.emit('dash-pressed');
    player.update(DELTA_TIME);
    expect(player.velocity.vx).toBeLessThan(-SHIP_MAX_SPEED);
    expect(Math.abs(player.velocity.vy)).toBeLessThan(1e-6);
  });

  it('ignores presses during the cooldown and while dead', () => {
    const { player, eventBus } = makePlayer();
    eventBus.emit('dash-pressed');
    player.update(DELTA_TIME);
    expect(player.getDashCooldownFraction()).toBeGreaterThan(0.95);

    steps(player, 30);
    player.velocity = { vx: 0, vy: 0 };
    eventBus.emit('dash-pressed');
    player.update(DELTA_TIME);
    expect(player.velocity.vx).toBe(0);

    steps(player, Math.ceil(DASH_COOLDOWN / DELTA_TIME));
    expect(player.getDashCooldownFraction()).toBe(0);
    player.markDead();
    eventBus.emit('dash-pressed');
    player.update(DELTA_TIME);
    expect(player.getDashCooldownFraction()).toBe(0);
  });
});

describe('Maneuver cards on the dash', () => {
  beforeEach(() => setupGlobalMocks());
  afterEach(() => cleanupGlobalState());

  function makePlayer() {
    const eventBus = createEventBusMock();
    const movement = { up: false, down: false, left: false, right: false };
    const input = { takeStepFrame: vi.fn(() => ({ ...movement })) };
    const player = new PlayerSystem({
      eventBus,
      input,
    });
    player.setFlightScheme('modern', false); // the Flight Computer's flight
    player.position = { x: 400, y: 300 };
    player.velocity = { vx: 0, vy: 0 };
    player.angle = 0;
    return { player, eventBus };
  }

  // Emits a card's event effects rank by rank, the way UpgradeSystem does.
  function takeCard(eventBus, id) {
    UPGRADE_LIBRARY.find((card) => card.id === id).levels.forEach((level) =>
      level.effects.forEach((effect) =>
        eventBus.emit(effect.event, { ...effect.payload })
      )
    );
  }

  const steps = (player, count) => {
    for (let i = 0; i < count; i += 1) player.update(DELTA_TIME);
  };

  function dash(player, eventBus) {
    player.maneuvers.dashCooldownTimer = 0;
    eventBus.emit('dash-pressed');
    player.update(DELTA_TIME);
  }

  it('Afterburner: dash cooldown -30% on top of the hull and Hangar', () => {
    const { player, eventBus } = makePlayer();
    const base = player.maneuvers.dashCooldown;
    takeCard(eventBus, 'afterburner');
    expect(player.maneuvers.dashCooldown).toBeCloseTo(base * 0.7, 2);
  });

  it('Inertial Dampers: the dash covers 50% more ground', () => {
    const dashDistance = (card) => {
      const { player, eventBus } = makePlayer();
      if (card) takeCard(eventBus, card);
      dash(player, eventBus);
      while (player.maneuvers.dashTimer > 0) player.update(DELTA_TIME);
      return player.position.x - 400;
    };
    // A shade over 50%: the auto-brake takes the same off both.
    const ratio = dashDistance('inertial_dampers') / dashDistance();
    expect(ratio).toBeGreaterThan(1.49);
    expect(ratio).toBeLessThan(1.55);
  });

  it('Ghost Drive: two dashes back to back; the spare refills one cooldown after the first', () => {
    const { player, eventBus } = makePlayer();
    const press = () => {
      const before = player.maneuvers.dashTimer;
      eventBus.emit('dash-pressed');
      player.update(DELTA_TIME);
      return player.maneuvers.dashTimer > before;
    };
    takeCard(eventBus, 'phase_dash');
    expect(press()).toBe(true);
    expect(player.getDashCooldownFraction()).toBe(0);
    steps(player, 20); // past the dash
    expect(press()).toBe(true);
    steps(player, 20);
    expect(press()).toBe(false);

    // The main charge is back after its cooldown, the spare one more later.
    const cooldownSteps = Math.ceil(DASH_COOLDOWN / DELTA_TIME);
    steps(player, cooldownSteps - 40);
    expect(press()).toBe(true);
    steps(player, 20);
    expect(press()).toBe(false);
    steps(player, 2 * cooldownSteps);
    expect(press()).toBe(true);
    steps(player, 20);
    expect(press()).toBe(true);
  });

  it('Ghost Drive: afterimages last twice as long', () => {
    // Past the last afterimage's plain life, inside twice that.
    const ghostsLeft = (card) => {
      const { player, eventBus } = makePlayer();
      if (card) takeCard(eventBus, card);
      dash(player, eventBus);
      steps(
        player,
        Math.round((DASH_DURATION + DASH_GHOST_LIFE * 1.2) / DELTA_TIME)
      );
      return player.maneuvers.dashGhosts.length;
    };
    expect(ghostsLeft()).toBe(0);
    expect(ghostsLeft('phase_dash')).toBeGreaterThan(0);
  });

  it('Ram Plating: a dash hits each enemy it touches once, and only with the card', () => {
    const { player, eventBus } = makePlayer();
    const physics = new PhysicsSystem({ eventBus: createEventBusMock() });
    const enemies = { applyDamage: vi.fn(() => ({ killed: false })) };
    const drone = { id: 'd', x: 405, y: 300, vx: 0, vy: 0, radius: 10 };
    const touch = () => {
      drone.x = player.position.x + 5;
      drone.y = player.position.y;
      physics.handlePlayerAsteroidCollision(player, drone, enemies);
    };

    dash(player, eventBus);
    touch();
    expect(enemies.applyDamage).not.toHaveBeenCalled();

    takeCard(eventBus, 'ram_plating');
    dash(player, eventBus);
    touch();
    touch();
    expect(enemies.applyDamage).toHaveBeenCalledTimes(1);
    expect(enemies.applyDamage).toHaveBeenCalledWith(drone, 50, {
      source: { hitPosition: expect.any(Object) },
    });

    dash(player, eventBus);
    touch();
    expect(enemies.applyDamage).toHaveBeenCalledTimes(2);
  });

  it('Blink (Maneuver Apex): the ship is gone for 0.12 s, then lands with a shockwave', () => {
    const { player, eventBus } = makePlayer();
    const { apex } = UPGRADE_FAMILIES.maneuver;
    const landed = () =>
      eventBus.emit.mock.calls.filter(([name]) => name === 'player-braked');
    eventBus.emit('apex-unlocked', { family: 'thermal' });
    dash(player, eventBus);
    expect(player._quitExplosionHidden).toBeFalsy();

    eventBus.emit('apex-unlocked', { family: 'maneuver' });
    dash(player, eventBus);
    expect(player._quitExplosionHidden).toBe(true);
    steps(player, Math.floor(apex.hide / DELTA_TIME) - 1);
    expect(player._quitExplosionHidden).toBe(true);
    expect(landed()).toHaveLength(0);
    player.update(DELTA_TIME);
    expect(player._quitExplosionHidden).toBe(false);
    expect(landed()).toEqual([
      [
        'player-braked',
        {
          position: { ...player.position },
          radius: apex.radius,
          knockback: apex.knockback,
        },
      ],
    ]);
  });
});

describe("the Solar Slicer's dash cut", () => {
  beforeEach(() => setupGlobalMocks());
  afterEach(() => cleanupGlobalState());

  const { damage, refund } = shipModels.solarSlicer.trait.dashCut;

  function makeSlicer(hull = shipModels.solarSlicer) {
    const eventBus = createEventBusMock();
    const player = new PlayerSystem({
      eventBus,
      input: { takeStepFrame: vi.fn(() => ({})) },
    });
    player.setHull(hull);
    player.position = { x: 400, y: 300 };
    player.velocity = { vx: 0, vy: 0 };
    player.angle = 0;
    const physics = new PhysicsSystem({ eventBus: createEventBusMock() });
    const enemies = { applyDamage: vi.fn(() => ({ killed: false })) };
    const touch = (enemy) => {
      enemy.x = player.position.x + 5;
      enemy.y = player.position.y;
      physics.handlePlayerAsteroidCollision(player, enemy, enemies);
    };
    const dash = () => {
      eventBus.emit('dash-pressed');
      player.update(DELTA_TIME);
    };
    return { player, eventBus, enemies, touch, dash };
  }
  const drone = (extra = {}) => ({
    x: 0,
    y: 0,
    vx: 0,
    vy: 0,
    radius: 10,
    ...extra,
  });

  it('cuts each enemy the dashing hull touches once per dash, and only while dashing', () => {
    const { enemies, touch, dash, player } = makeSlicer();
    const a = drone();
    touch(a);
    expect(enemies.applyDamage).not.toHaveBeenCalled();
    dash();
    touch(a);
    touch(a);
    expect(enemies.applyDamage).toHaveBeenCalledTimes(1);
    expect(enemies.applyDamage).toHaveBeenCalledWith(a, damage, {
      source: { hitPosition: expect.any(Object) },
    });
    player.maneuvers.dashCooldownTimer = 0;
    dash();
    touch(a);
    expect(enemies.applyDamage).toHaveBeenCalledTimes(2);
  });

  it('adds to Ram Plating, and no other hull cuts', () => {
    const { enemies, touch, dash, player } = makeSlicer();
    player.maneuvers.dashContactDamage = 50;
    dash();
    touch(drone());
    expect(enemies.applyDamage.mock.calls[0][1]).toBe(50 + damage);

    const other = makeSlicer(shipModels.defaultHull);
    other.dash();
    other.touch(drone());
    expect(other.enemies.applyDamage).not.toHaveBeenCalled();
  });

  it('spares a boss, a Herald and a phased Shade, which still take Ram Plating', () => {
    const { enemies, touch, dash, player } = makeSlicer();
    dash();
    touch(drone({ type: 'boss' }));
    touch(drone({ type: 'herald' }));
    touch(drone({ type: 'drone', intangible: true }));
    expect(enemies.applyDamage).not.toHaveBeenCalled();
    player.maneuvers.dashContactDamage = 20;
    player.maneuvers.dashCooldownTimer = 0;
    dash();
    touch(drone({ type: 'herald' }));
    expect(enemies.applyDamage.mock.calls[0][1]).toBe(20);
  });

  it('a kill by the cut gives back part of the cooldown, once per dash', () => {
    const { enemies, touch, dash, player } = makeSlicer();
    const full = player.maneuvers.dashCooldown;
    enemies.applyDamage.mockReturnValue({ killed: true });
    dash();
    const running = player.maneuvers.dashCooldownTimer;
    touch(drone());
    expect(player.maneuvers.dashCooldownTimer).toBeCloseTo(
      running - refund * full,
      6
    );
    touch(drone());
    expect(enemies.applyDamage).toHaveBeenCalledTimes(2);
    expect(player.maneuvers.dashCooldownTimer).toBeCloseTo(
      running - refund * full,
      6
    );
  });
});
