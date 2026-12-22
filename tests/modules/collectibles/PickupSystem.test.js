import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { GamePools } from '../../../src/core/GamePools.js';
import {
  PICKUP_KINDS,
  PICKUP_TOKEN,
  eliteDropChance,
} from '../../../src/data/pickups.js';
import {
  STEP_SECONDS,
  createHeadlessGame,
} from '../../__helpers__/headlessGame.js';
import { installDomStubs } from '../../__helpers__/domStubs.js';
import { PickupSystem } from '../../../src/modules/collectibles/PickupSystem.js';
import RandomService from '../../../src/core/RandomService.js';

const secondsToSteps = (seconds) => Math.ceil(seconds / STEP_SECONDS);

function startGame() {
  const game = createHeadlessGame();
  game.session.startNewRun({ source: 'test' });
  game.services.player.setInvulnerableTimer(1e9);
  return game;
}

function stepFor(game, seconds) {
  for (let i = 0; i < secondsToSteps(seconds); i += 1) game.step();
}

function dropOnPlayer(game, kind) {
  const { x, y } = game.services.player.getPosition();
  game.services.pickups.spawnPickup(kind, x, y);
  game.step();
}

// The tokens on the field, without the chests an Elite may also drop.
const tokens = (pickups) =>
  pickups.getActivePickups().filter(({ kind }) => kind !== 'chest');

function killPayload(elite) {
  return {
    enemy: { id: 'test-kill', type: 'drone', elite, x: 120, y: 120 },
    position: { x: 120, y: 120 },
  };
}

describe('PickupSystem', () => {
  let restoreDom;
  beforeEach(() => {
    restoreDom = installDomStubs();
    vi.spyOn(console, 'log').mockImplementation(() => {});
    vi.spyOn(console, 'warn').mockImplementation(() => {});
  });
  afterEach(() => {
    vi.restoreAllMocks();
    restoreDom();
    GamePools.releaseAll();
  });

  it('drops pickups from elite deaths and never from plain ones', () => {
    const game = startGame();
    const { pickups } = game.services;

    for (let i = 0; i < 20; i += 1) {
      game.eventBus.emit('enemy-destroyed', killPayload(false));
    }
    expect(pickups.getActivePickups()).toHaveLength(0);

    for (let i = 0; i < 20; i += 1) {
      game.eventBus.emit('enemy-destroyed', killPayload(true));
    }
    expect(pickups.getActivePickups().length).toBeGreaterThan(0);
  });

  it('Motherlode: every Elite death drops a pickup until the run resets', () => {
    const game = startGame();
    const { pickups } = game.services;
    game.eventBus.emit('apex-unlocked', { family: 'salvage' });

    for (let i = 0; i < 10; i += 1) {
      game.eventBus.emit('enemy-destroyed', killPayload(true));
    }
    expect(tokens(pickups)).toHaveLength(10);

    game.eventBus.emit('progression-reset');
    expect(pickups.elitesAlwaysDrop()).toBe(false);
  });

  it("the Seeker Swarm's own Apex is no Motherlode: Elites drop at their chance", () => {
    const game = startGame();
    const { pickups } = game.services;
    game.eventBus.emit('upgrade-weapon', { weaponId: 'seeker-swarm' });
    game.eventBus.emit('apex-unlocked', { family: 'salvage' });

    expect(pickups.elitesAlwaysDrop()).toBe(false);
    for (let i = 0; i < 10; i += 1) {
      game.eventBus.emit('enemy-destroyed', killPayload(true));
    }
    expect(tokens(pickups).length).toBeLessThan(10);
  });

  it("an Elite's drop chance rises gently with the layer", () => {
    const chances = [1, 2, 5, 10, 15, 20].map(eliteDropChance);
    expect(chances[0]).toBeCloseTo(0.35);
    for (let i = 1; i < chances.length; i += 1) {
      expect(chances[i]).toBeGreaterThan(chances[i - 1]);
      expect(chances[i]).toBeLessThan(0.6);
    }
    // a curve: each layer adds less than the one before
    expect(chances[1] - chances[0]).toBeGreaterThan(
      eliteDropChance(15) - eliteDropChance(14)
    );
  });

  it('expires a pickup at its lifetime', () => {
    const game = startGame();
    const { pickups, player } = game.services;
    const { x, y } = player.getPosition();
    pickups.spawnPickup('pulse', x > 400 ? 60 : 740, y > 300 ? 60 : 540);

    // Hit-stop slows the simulated clock, so check well inside each side.
    stepFor(game, PICKUP_TOKEN.lifetime - 2);
    expect(pickups.getActivePickups()).toHaveLength(1);
    stepFor(game, 4);
    expect(pickups.getActivePickups()).toHaveLength(0);
  });

  it('Magnet pulls every XP orb to the ship', () => {
    const game = startGame();
    const { player } = game.services;
    const xpOrbs = game.services['xp-orbs'];
    const collect = vi.spyOn(xpOrbs, 'collectOrb');
    const { x, y } = player.getPosition();
    const orbs = [
      xpOrbs.createXPOrb(x - 350, y - 250, 5),
      xpOrbs.createXPOrb(x + 350, y + 250, 5),
    ];
    const distance = () =>
      orbs.reduce((sum, orb) => sum + Math.hypot(orb.x - x, orb.y - y), 0);

    dropOnPlayer(game, 'magnet');
    const samples = [distance()];
    for (let i = 0; i < 3; i += 1) {
      stepFor(game, 0.15);
      samples.push(distance());
    }

    for (let i = 1; i < samples.length; i += 1) {
      expect(samples[i]).toBeLessThan(samples[i - 1]);
    }
    stepFor(game, PICKUP_KINDS.magnet.duration);
    const collected = collect.mock.calls.map(([orb]) => orb);
    expect(orbs.every((orb) => collected.includes(orb))).toBe(true);
  });

  it('Pulse damages every enemy on the field', () => {
    const game = startGame();
    const { enemies } = game.services;
    enemies.startNextWave();
    stepFor(game, 3);
    const targets = enemies.getActiveEnemies().map((enemy) => ({
      enemy,
      health: enemy.health,
    }));
    expect(targets.length).toBeGreaterThan(1);

    dropOnPlayer(game, 'pulse');

    for (const { enemy, health } of targets) {
      const hit = enemy.destroyed || enemy.health <= health - 1;
      expect(hit).toBe(true);
    }
  });

  it('Overcharge halves the fire interval for 8 s', () => {
    const game = startGame();
    const { combat } = game.services;
    const base = combat.weapons.shootCooldown;

    dropOnPlayer(game, 'overcharge');
    expect(combat.weapons.shootCooldown).toBeCloseTo(base / 2);

    stepFor(game, PICKUP_KINDS.overcharge.duration - 0.5);
    expect(combat.weapons.shootCooldown).toBeCloseTo(base / 2);
    stepFor(game, 1);
    expect(combat.weapons.shootCooldown).toBeCloseTo(base);
  });

  it('Repair restores 25 hull', () => {
    const game = startGame();
    const { player } = game.services;
    player.health = player.maxHealth - 40;

    dropOnPlayer(game, 'repair');
    expect(player.health).toBe(
      player.maxHealth - 40 + PICKUP_KINDS.repair.hull
    );
  });

  it('Stasis freezes machines and their shots for 2.5 s, not a Warden or its shots', () => {
    const game = startGame();
    const { enemies, pickups, player, combat } = game.services;
    const drone = enemies.acquireEnemyViaFactory('drone', {
      x: 120,
      y: 120,
      wave: 1,
    });
    const warden = { type: 'boss', stunTimer: 0 };
    // EnemyUpdateSystem stuns machines only: a rock drifts on.
    const rock = { type: 'asteroid', stunTimer: 0 };
    const visit = enemies.forEachActiveEnemy.bind(enemies);
    const sweep = vi
      .spyOn(enemies, 'forEachActiveEnemy')
      .mockImplementation((callback) => {
        visit(callback);
        callback(warden);
        callback(rock);
      });
    const shot = (type) =>
      combat.projectiles.createEnemyBullet({
        position: { x: 400, y: 100 },
        velocity: { x: 0, y: 120 },
        enemy: { type, x: 400, y: 100 },
      });
    const droneShot = shot('drone');
    const wardenShot = shot('boss');

    const { x, y } = player.getPosition();
    pickups.collect({ kind: 'stasis', x, y });
    sweep.mockRestore();

    const { duration } = PICKUP_KINDS.stasis;
    expect(drone.stunTimer).toBe(duration);
    expect(warden.stunTimer).toBe(0);
    expect(rock.stunTimer).toBe(0);
    combat.projectiles.updateEnemyBullets(0.5, null);
    expect(droneShot.y).toBe(100);
    expect(wardenShot.y).toBeCloseTo(160);
    combat.projectiles.updateEnemyBullets(duration, null);
    combat.projectiles.updateEnemyBullets(0.5, null);
    expect(droneShot.y).toBeCloseTo(160);
  });

  it('Salvage Cache bursts into XP orbs round it', () => {
    const game = startGame();
    const xpOrbs = game.services['xp-orbs'];
    const created = vi.spyOn(xpOrbs, 'createXPOrb');
    const { x, y } = game.services.player.getPosition();

    game.services.pickups.collect({ kind: 'salvage', x, y });
    const { orbs, burstRadius } = PICKUP_KINDS.salvage;
    expect(created).toHaveBeenCalledTimes(orbs);
    for (const [orbX, orbY] of created.mock.calls) {
      expect(Math.hypot(orbX - x, orbY - y)).toBeCloseTo(burstRadius);
    }
  });

  it('keeps the real layer when a run starts above layer 1', () => {
    const rush = createHeadlessGame();
    rush.session.startNewRun({ source: 'test', bossRush: true });
    expect(rush.services.pickups.layer).toBe(5);

    // A carried build owes no picks, so layer 6 starts before 'game-started'.
    const game = createHeadlessGame();
    const { progression, pickups } = game.services;
    game.session.startNewRun({ source: 'test', sector: 'prime-gate' });
    for (let i = 0; i < 25; i += 1) progression.applyLevelUp();
    progression.pendingLevelUpScreens.length = 0;
    progression.pendingUpgradeOptions = [];
    game.session.startNewRun({
      source: 'test',
      sector: 'furnace-drift',
      carry: true,
    });
    for (let s = 0; s < 3; s += 1) game.step();
    expect(pickups.layer).toBe(6);
  });

  describe("the win's spoils", () => {
    function spoilsGame() {
      const game = startGame();
      const cards = [];
      game.eventBus.on('chest-card', (payload) => cards.push(payload));
      return { game, cards, ...game.services };
    }
    // Keeps the chest out of the ship's reach while `hold()` says so.
    function stepUntilSettled(game, chest, hold = () => true) {
      const { pickups } = game.services;
      for (let i = 0; i < 2000 && pickups.spoilsPending(); i += 1) {
        if (chest.state === 'closed' && hold()) {
          chest.x = 760;
          chest.y = 560;
        }
        game.step();
      }
      expect(pickups.spoilsPending()).toBe(false);
    }

    it('brings every token, heart and chest to the ship and opens the chest before they end', () => {
      const { game, cards, pickups, healthHearts } = spoilsGame();
      pickups.spawnPickup('pulse', 700, 100);
      healthHearts.spawnHeart(60, 60);
      const chest = pickups.chests.spawn('warden', 760, 560);
      pickups.gatherSpoils(6);

      stepFor(game, 5.5);
      expect(tokens(pickups)).toEqual([]);
      expect(healthHearts.hearts).toEqual([]);
      expect(chest.state).toBe('spent');
      expect(cards).toHaveLength(chest.cards);
      expect(pickups.spoilsPending()).toBe(true);
      stepUntilSettled(game, chest);
      expect(pickups.chests.list).toEqual([]);
    });

    it('grants a chest that never reached the ship all its cards when they end', () => {
      const { game, cards, pickups } = spoilsGame();
      const chest = pickups.chests.spawn('warden', 760, 560);
      pickups.gatherSpoils(1);
      stepUntilSettled(game, chest);
      expect(chest.state).toBe('spent');
      expect(cards).toHaveLength(chest.cards);
      expect(pickups.chests.list).toEqual([]);
    });

    it('grants the rest of a chest touched in their last moments at once', () => {
      const { game, cards, pickups, player } = spoilsGame();
      const chest = pickups.chests.spawn('warden', 760, 560);
      pickups.gatherSpoils(1);
      let touched = null;
      stepUntilSettled(game, chest, () => {
        if (pickups.spoils.elapsed < 0.9) return true;
        Object.assign(chest, player.getPosition());
        touched ??= cards.length;
        return false;
      });
      // Touched with its cards still to come.
      expect(touched).toBe(0);
      expect(chest.state).toBe('spent');
      expect(cards).toHaveLength(chest.cards);
    });

    it('keeps its own pull on the orbs when a Magnet is taken meanwhile', () => {
      const { game, pickups } = spoilsGame();
      pickups.gatherSpoils(6);
      dropOnPlayer(game, 'magnet');
      const [pull, ...others] = game.services['xp-orbs'].globalPulls;
      expect(others).toHaveLength(0);
      expect(pull.remaining).toBeGreaterThan(PICKUP_KINDS.magnet.duration);
    });
  });

  // The step and the snapshot read reuse their lists; the outcome is the one
  // the filter()/map() versions gave.
  describe('without per-step lists', () => {
    function bareSystem() {
      const events = [];
      const ship = { x: 400, y: 300 };
      const xpOrbs = {};
      const system = new PickupSystem({
        eventBus: {
          on() {},
          off() {},
          emit: (name, payload) => events.push([name, payload.kind]),
        },
        player: { isDead: false, getPosition: () => ship },
        'xp-orbs': xpOrbs,
        enemies: {},
        effects: {},
        progression: {},
        random: new RandomService('pickup-lists'),
      });
      return { system, events, xpOrbs };
    }

    it('keeps the survivors in order, drops the expired and the collected', () => {
      const { system, events, xpOrbs } = bareSystem();
      xpOrbs.startGlobalPull = () => {};
      const at = [100, 200, 400, 600, 700].map((x) =>
        system.spawnPickup('magnet', x, x === 400 ? 300 : 100)
      );
      at[1].age = at[1].lifetime;
      events.length = 0;

      system.update(1 / 60);

      expect(system.pickups).toEqual([at[0], at[3], at[4]]);
      expect(events).toEqual([['pickup-collected', 'magnet']]);
      system.update(1 / 60);
      expect(system.pickups).toEqual([at[0], at[3], at[4]]);
    });

    it('a pickup spawned during a collect stays on the field', () => {
      const { system, events, xpOrbs } = bareSystem();
      const first = system.spawnPickup('magnet', 400, 300);
      const second = system.spawnPickup('pulse', 100, 100);
      let seen = null;
      let dropped = null;
      xpOrbs.startGlobalPull = () => {
        seen = [...system.pickups];
        dropped = system.spawnPickup('repair', 120, 120);
      };
      events.length = 0;

      system.update(1 / 60);

      // During the collect the list is the one the step began with.
      expect(seen).toEqual([first, second]);
      expect(system.pickups).toEqual([second, dropped]);
      expect(dropped.age).toBe(0); // first moves next step
      expect(events).toEqual([
        ['pickup-spawned', 'repair'],
        ['pickup-collected', 'magnet'],
      ]);
    });

    it('a drop whose collect drops another keeps the chain on the field', () => {
      const { system, events, xpOrbs } = bareSystem();
      system.spawnPickup('magnet', 400, 300);
      let pulls = 0;
      // Each collect drops a fresh magnet on the ship, twice.
      xpOrbs.startGlobalPull = () => {
        pulls += 1;
        if (pulls <= 2) system.spawnPickup('magnet', 400, 300);
      };

      system.update(1 / 60);
      expect(pulls).toBe(1);
      expect(system.pickups).toHaveLength(1);
      system.update(1 / 60);
      expect(pulls).toBe(2);
      expect(system.pickups).toHaveLength(1);
      system.update(1 / 60);
      expect(pulls).toBe(3);
      expect(system.pickups).toHaveLength(0);
      expect(events.filter(([name]) => name === 'pickup-spawned')).toHaveLength(
        3
      );
    });

    it('hands out reused plain views, then the chests', () => {
      const { system } = bareSystem();
      const pickup = system.spawnPickup('pulse', 100, 100);
      const read = system.getActivePickups();
      const token = read[0];
      expect(read).toEqual([
        {
          kind: 'pulse',
          x: 100,
          y: 100,
          radius: pickup.radius,
          age: 0,
          lifetime: pickup.lifetime,
          color: pickup.color,
        },
      ]);
      expect(token).not.toBe(pickup);

      system.chests.spawn('warden', 300, 300);
      pickup.x = 150;
      const again = system.getActivePickups();
      expect(again).toBe(read);
      expect(again[0]).toBe(token);
      expect(again.map(({ kind }) => kind)).toEqual(['pulse', 'chest']);
      expect(again[0].x).toBe(150);

      system.pickups.length = 0;
      expect(system.getActivePickups().map(({ kind }) => kind)).toEqual([
        'chest',
      ]);
    });
  });
});
