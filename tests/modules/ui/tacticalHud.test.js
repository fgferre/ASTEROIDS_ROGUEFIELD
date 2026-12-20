import { describe, expect, it, vi } from 'vitest';
import { TacticalHud } from '../../../src/modules/ui/TacticalHud.js';
import { STORY } from '../../../src/data/story.js';
import { familyColor } from '../../../src/modules/ui/upgradeCard.js';

describe('Tactical HUD', () => {
  it("pushes the ship's hull, shield and kills into the layout each frame", () => {
    const tacticalHud = new TacticalHud({
      refs: {},
      player: () => ({
        health: 80,
        maxHealth: 120,
        getShieldState: () => ({ currentHP: 30, maxHP: 50 }),
        getDashCooldownFraction: () => 0.5,
        getPosition: () => ({ x: 0, y: 0 }),
        shield: {
          shieldUpgradeLevel: 1,
          isShieldActive: false,
          shieldCooldownTimer: 0,
          shieldMaxCooldown: 15,
        },
      }),
      enemies: () => ({
        getSessionStats: () => ({ timeElapsed: 75, totalKills: 12 }),
        getActiveEnemies: () => [],
      }),
      progression: () => null,
      combat: () => null,
      physics: () => null,
      pickups: () => null,
      renderer: () => null,
      shieldKey: () => 'E',
    });
    const layout = {
      updateShip: vi.fn(),
      updateStats: vi.fn(),
      updateNextWaveTimer: vi.fn(),
      updateEdgeArrows: vi.fn(),
      updateBoss: vi.fn(),
      tickBuffs: vi.fn(),
    };
    tacticalHud.layout = layout;

    tacticalHud.update(0.016);

    expect(layout.updateShip).toHaveBeenCalledWith({
      shield: 30,
      maxShield: 50,
      hull: 80,
      maxHull: 120,
      ship: null,
      dash: 0.5,
      shieldMode: 'ready',
      shieldSeconds: 0,
      shieldCooldown: 0,
      shieldKey: 'E',
      shieldLockedPresses: 0,
    });
    expect(layout.updateStats).toHaveBeenCalledWith({
      clock: '00:01:15',
      seconds: 75,
      layer: 1,
      kills: 12,
      combo: 0,
      multiplier: undefined,
    });
    expect(layout.tickBuffs).toHaveBeenCalledWith(0.016);
  });

  it('projects edge arrows and a hit through each drawn frame, paused too', () => {
    // The camera pans 1:1 along x; worldToScreen sees it as last drawn.
    let cameraX = 0;
    const renderer = {
      shipOnScreen: { x: 400, y: 300 },
      worldToScreen: (x, y) => ({ x: x - cameraX, y }),
    };
    const tacticalHud = new TacticalHud({
      refs: {},
      player: () => ({
        getDashCooldownFraction: () => 0,
        getPosition: () => ({ x: 500, y: 300 }),
      }),
      enemies: () => ({
        getActiveEnemies: () => [{ type: 'boss', x: 2000, y: 300 }],
      }),
      progression: () => null,
      combat: () => null,
      pickups: () => null,
      renderer: () => renderer,
      shieldKey: () => 'E',
    });
    const layout = {
      updateShip: vi.fn(),
      updateNextWaveTimer: vi.fn(),
      updateBoss: vi.fn(),
      tickBuffs: vi.fn(),
      updateEdgeArrows: vi.fn(),
      showDamageFrom: vi.fn(),
      placeOnShip: vi.fn(),
    };
    tacticalHud.layout = layout;
    const arrowX = () => layout.updateEdgeArrows.mock.lastCall[0][0].x;

    tacticalHud.update(0.016);
    tacticalHud.onPlayerTookDamage({
      playerPosition: { x: 500, y: 300 },
      damageSource: { x: 700, y: 300 },
    });
    expect(layout.updateEdgeArrows).not.toHaveBeenCalled();
    expect(layout.showDamageFrom).not.toHaveBeenCalled();

    cameraX = 100; // the frame drawn after that step
    tacticalHud.placeOnField();
    expect(arrowX()).toBe(1900);
    expect(layout.showDamageFrom).toHaveBeenCalledWith(
      { x: 400, y: 300 },
      { x: 600, y: 300 }
    );
    expect(layout.placeOnShip).toHaveBeenCalledWith({ x: 400, y: 300 });

    cameraX = 300; // paused: no step, the camera still moves
    tacticalHud.placeOnField();
    expect(arrowX()).toBe(1700);
    expect(layout.showDamageFrom).toHaveBeenCalledTimes(1);
  });

  it('points edge arrows at enemies and coming hits only while a small screen is closer', () => {
    const drone = { type: 'drone', x: 2000, y: 300 };
    const coming = {
      type: 'asteroid',
      x: 900,
      y: 300,
      vx: -300,
      vy: 0,
      radius: 20,
    };
    const leaving = {
      type: 'asteroid',
      x: 900,
      y: 300,
      vx: 300,
      vy: 0,
      radius: 20,
    };
    const shot = { x: 500, y: 700, vx: 0, vy: -300, radius: 4, active: true };
    const kinds = (closer) => {
      const renderer = {
        camera: { directed: { closer } },
        shipOnScreen: { x: 400, y: 300 },
        worldToScreen: (x, y) => ({ x, y }),
      };
      const tacticalHud = new TacticalHud({
        refs: {},
        player: () => ({
          getDashCooldownFraction: () => 0,
          getPosition: () => ({ x: 500, y: 300 }),
          velocity: { vx: 0, vy: 0 },
        }),
        enemies: () => ({
          getActiveEnemies: () => [drone, coming, leaving],
        }),
        progression: () => null,
        combat: () => ({
          projectiles: { enemyBullets: [shot] },
          getWeaponState: () => null,
          getSpreadMode: () => null,
          getAimMode: () => null,
        }),
        pickups: () => null,
        renderer: () => renderer,
        shieldKey: () => 'E',
      });
      const layout = {
        updateShip: vi.fn(),
        updateBuild: vi.fn(),
        updateNextWaveTimer: vi.fn(),
        updateBoss: vi.fn(),
        tickBuffs: vi.fn(),
        updateEdgeArrows: vi.fn(),
        showDamageFrom: vi.fn(),
        placeOnShip: vi.fn(),
      };
      tacticalHud.layout = layout;
      tacticalHud.update(0.016);
      tacticalHud.placeOnField();
      return layout.updateEdgeArrows.mock.lastCall[0].map((a) => [a.kind, a.x]);
    };
    // nearest first: the coming rock and the shot (both 400 away), the drone;
    // not the rock flying away
    expect(kinds(1.37)).toEqual([
      ['enemy', 900],
      ['enemy', 500],
      ['enemy', 2000],
    ]);
    expect(kinds(1)).toEqual([]);
  });

  it('clears the previous Warden bar when a new run starts', () => {
    const tacticalHud = new TacticalHud({
      refs: {},
      player: () => null,
      enemies: () => null,
      progression: () => null,
      combat: () => null,
      pickups: () => null,
      renderer: () => null,
      shieldKey: () => 'E',
    });
    const layout = {
      setRadarJammed: vi.fn(),
      setRadarRange: vi.fn(),
      setAimStick: vi.fn(),
      clearBuffs: vi.fn(),
      updateBoss: vi.fn(),
    };
    tacticalHud.layout = layout;
    tacticalHud.bossHudState = {
      ...tacticalHud.createInitialBossHudState(),
      active: true,
      bossId: 'warden',
      name: 'Warden',
      health: 40,
      maxHealth: 100,
    };
    tacticalHud.cachedValues.boss = { visible: true };

    tacticalHud.onGameStarted();

    expect(tacticalHud.getBossHudState().active).toBe(false);
    expect(tacticalHud.cachedValues.boss.visible).toBe(false);
    expect(layout.updateBoss).toHaveBeenCalledWith(false);
  });

  it('holds a Synergy or an Apex a pick lit until play resumes, every family, by its name', () => {
    const tacticalHud = new TacticalHud({
      refs: {},
      combat: () => ({ getWeaponState: () => ({ weaponId: 'lance' }) }),
    });
    const layout = { addMilestoneFeed: vi.fn() };
    tacticalHud.layout = layout;
    const lit = [
      ['kinetic', 'Momentum', 'Coilgun'],
      ['thermal', 'Overheat', 'Solar Flare Lance'],
      ['arc', 'Chain Reaction', 'Storm Lance'],
      ['field', 'Bulwark', 'Singularity Lance'],
      ['salvage', 'Scavenger', 'Motherlode'],
      ['maneuver', 'Afterburn', 'Blink'],
    ];

    lit.forEach(([family, name]) => {
      tacticalHud.onFamilyMilestone({ family, name, picked: true });
      tacticalHud.onFamilyMilestone({ family, picked: true }, true);
    });
    // A rebuild (a Retry, a granted card) is no notice.
    tacticalHud.onFamilyMilestone({ family: 'arc', name: 'Chain Reaction' });
    expect(layout.addMilestoneFeed).not.toHaveBeenCalled();

    tacticalHud.showHeldMilestones();
    expect(layout.addMilestoneFeed.mock.calls).toEqual(
      lit.flatMap(([family, synergy, apex]) => [
        ['SYNERGY', synergy, familyColor(family)],
        ['APEX', apex, familyColor(family)],
      ])
    );
    tacticalHud.showHeldMilestones();
    expect(layout.addMilestoneFeed).toHaveBeenCalledTimes(lit.length * 2);
  });

  it('a new run drops the notices still held', () => {
    const tacticalHud = new TacticalHud({
      refs: {},
      combat: () => ({ getWeaponState: () => ({ weaponId: 'lance' }) }),
    });
    tacticalHud.onFamilyMilestone({
      family: 'arc',
      name: 'Chain Reaction',
      picked: true,
    });
    tacticalHud.onGameStarted();
    const layout = { addMilestoneFeed: vi.fn() };
    tacticalHud.layout = layout;
    tacticalHud.showHeldMilestones();
    expect(layout.addMilestoneFeed).not.toHaveBeenCalled();
  });

  it('names a Sentinel with its tier word, on the intro card and the bar', () => {
    const tacticalHud = new TacticalHud({
      refs: {},
      player: () => null,
      enemies: () => null,
      progression: () => null,
      combat: () => null,
      pickups: () => null,
      renderer: () => null,
      shieldKey: () => 'E',
    });
    const layout = {
      showBossIntro: vi.fn(),
      updateShip: vi.fn(),
      updateStats: vi.fn(),
      updateNextWaveTimer: vi.fn(),
      updateEdgeArrows: vi.fn(),
      updateBoss: vi.fn(),
      setRadarJammed: vi.fn(),
      setRadarRange: vi.fn(),
      setAimStick: vi.fn(),
    };
    tacticalHud.layout = layout;
    const enemy = {
      displayName: 'Quarry Maw',
      subtitle: 'It still eats stone',
      bossKind: 'quarry-maw',
    };

    tacticalHud.handleBossEvent('boss-spawned', {
      enemy,
      name: 'Quarry Maw',
      health: 80,
      maxHealth: 100,
    });

    expect(layout.showBossIntro).toHaveBeenCalledWith(
      'Sentinel Quarry Maw',
      'It still eats stone',
      STORY.bossContext['quarry-maw']
    );
    expect(layout.updateBoss).toHaveBeenLastCalledWith(
      true,
      'Sentinel Quarry Maw',
      80,
      expect.any(Object)
    );
  });
});
