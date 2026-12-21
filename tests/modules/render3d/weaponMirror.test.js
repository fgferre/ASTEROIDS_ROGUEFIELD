import { beforeAll, describe, expect, it } from 'vitest';
import { GamePools } from '../../../src/core/GamePools.js';
import CombatSystem from '../../../src/modules/CombatSystem.js';
import {
  mirrorWeaponEffects,
  shotColor,
} from '../../../src/modules/render3d/weaponMirror.js';
import { createEventBusMock } from '../../__helpers__/mocks.js';
import THREE from '../../../src/modules/render3d/three.js';

function makeCombat() {
  return new CombatSystem({
    eventBus: createEventBusMock(),
    player: { isDead: false, getPosition: () => ({ x: 100, y: 300 }) },
    enemies: { forEachActiveEnemy: () => {}, applyDamage: () => ({}) },
    physics: { forEachBulletCollision: () => {} },
  });
}

// Counts what the mirror draws; ribbons keep their point arrays.
function makeBatches(drawn) {
  const count = (key) => () => (drawn[key] = (drawn[key] || 0) + 1);
  return {
    ribbons: {
      ring: count('ring'),
      tube: count('tube'),
      streak: count('streak'),
      path: count('path'),
      px: new Float32Array(64),
      py: new Float32Array(64),
    },
    glow: { push: count('glow') },
    smoke: { push() {} },
  };
}

// A bolt across six kinked segments, as CardEffects.addArc lays one.
function boltArc() {
  const points = [];
  for (let i = 0; i <= 6; i += 1) {
    points.push({
      x: 100 + i * 20,
      y: 300 + (i % 2 ? 6 : -6) * (i % 6 ? 1 : 0),
    });
  }
  return { points, life: 0.2, maxLife: 0.2, bolt: true, heavy: false };
}

describe('weapon mirror', () => {
  beforeAll(() => {
    if (!GamePools.initialized) GamePools.initialize();
  });

  it('holds a slowed enemy with static on its hull, not a ring round it', () => {
    const combat = makeCombat();
    const slowed = { id: 'drone-7', x: 200, y: 300, radius: 10 };
    combat.cards.slows.set(slowed, { id: slowed.id, timer: 0.4 });
    const drawn = {};
    const batches = makeBatches(drawn);
    const { px } = batches.ribbons;
    mirrorWeaponEffects(THREE, combat, batches, { observe() {} });

    expect(drawn.ring).toBeUndefined();
    expect(drawn.path).toBeGreaterThan(0);
    // laid over the hull, not round it
    expect(Math.abs(px[0] - slowed.x)).toBeLessThan(slowed.radius * 1.5);
  });

  it('strikes as forked lightning and lights the hull once where a bolt lands', () => {
    const combat = makeCombat();
    combat.cards.arcs.push(boltArc());
    const drawn = {};
    const lights = [];
    const flashes = { observe() {}, light: (...args) => lights.push(args) };
    mirrorWeaponEffects(THREE, combat, makeBatches(drawn), flashes);
    mirrorWeaponEffects(THREE, combat, makeBatches({}), flashes);

    expect(drawn.path).toBe(3); // channel, glow, core
    expect(drawn.tube).toBeGreaterThan(0); // forks off its kinks
    expect(lights).toHaveLength(1);
    expect(lights[0][0]).toBe(220); // at its last point
  });

  it('draws a bolt as one straight rail with the kinetic family', () => {
    const combat = makeCombat();
    combat.evolveWeapon('kinetic');
    combat.cards.arcs.push(boltArc());
    const drawn = {};
    mirrorWeaponEffects(THREE, combat, makeBatches(drawn), {
      observe() {},
      light() {},
    });

    expect(drawn.path).toBeUndefined();
    expect(drawn.tube).toBe(3); // channel, glow, core along one line
    expect(drawn.streak).toBeGreaterThan(0); // metal sprayed out the far side
  });

  it('lights the Harmonic beam a little ahead of the ship, not over it', () => {
    const combat = makeCombat();
    const white = '#ffffff';
    combat.weapons.beams.push({
      x: 100,
      y: 300,
      ex: 600,
      ey: 300,
      width: 10,
      life: 0.1,
      maxLife: 0.1,
      colors: { glow: white, mid: white, core: white },
    });
    const glows = [];
    const batches = makeBatches({});
    batches.glow.push = (x, height, y, rgb, size) => glows.push({ x, size });
    mirrorWeaponEffects(THREE, combat, batches, { observe() {}, light() {} });

    const [nose] = glows;
    expect(nose.x).toBeGreaterThan(100);
    expect(nose.x - nose.size).toBeGreaterThan(100); // clear of the ship
  });

  it("draws a running Gravity Well from the layer's own events", () => {
    const combat = makeCombat();
    const well = { kind: 'gravity-well', duration: 8, x: 400, y: 300 };
    const layerEvents = { activeFieldEvents: [{ ...well, remaining: 4 }] };
    combat.cachedEnemies = { waveManager: { layerEvents } };
    const drawn = {};
    mirrorWeaponEffects(THREE, combat, makeBatches(drawn), { observe() {} });
    expect(drawn.streak).toBeGreaterThan(40);
  });

  it("draws the Afterburn's strip only while the build holds the card", () => {
    const combat = makeCombat();
    combat.cards.afterburnTrail.push(
      { x: 200, y: 300, life: 0.4, maxLife: 0.6, joined: false },
      { x: 208, y: 300, life: 0.4, maxLife: 0.6, joined: true }
    );
    const without = {};
    const batches = (drawn) => {
      const made = makeBatches(drawn);
      made.ribbons.tubeQuad = () => (drawn.quad = (drawn.quad || 0) + 1);
      return made;
    };
    mirrorWeaponEffects(THREE, combat, batches(without), { observe() {} });
    expect(without.glow).toBeUndefined();

    combat.cards.cardEffects.afterburn = { radius: 26 };
    const drawn = {};
    mirrorWeaponEffects(THREE, combat, batches(drawn), { observe() {} });
    expect(drawn.glow).toBeGreaterThan(0);
    expect(drawn.quad).toBeGreaterThan(0);
  });
});

describe('shotColor', () => {
  it('gives each shot the colour it is drawn in, and none to a bolt', () => {
    const weapons = { weaponId: 'scatter', lanceLook: { trail: '#b38cff' } };
    const combat = { weapons };
    expect(shotColor(combat, { kind: 'lance' })).toBe('#b38cff');
    expect(
      shotColor(combat, { kind: 'flak', colors: { tracer: '#ffb347' } })
    ).toBe('#ffb347');
    expect(
      shotColor(
        { weapons: { ...weapons, weaponId: 'harmonic' } },
        { kind: 'beam' }
      )
    ).toBe('#ffb347');
    expect(shotColor(combat, { kind: 'arc' })).toBe(null);
  });
});
