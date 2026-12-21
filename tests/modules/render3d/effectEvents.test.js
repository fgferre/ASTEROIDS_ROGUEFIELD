import { describe, expect, it, vi } from 'vitest';
import { PALETTE } from '../../../src/data/constants/palette.js';
import { rgbOf } from '../../../src/modules/render3d/batches.js';
import { BLAST_LOOK } from '../../../src/modules/render3d/blasts.js';
import {
  HERALD_FLASH,
  registerEffectEvents,
  shotContact,
} from '../../../src/modules/render3d/effectEvents.js';
import { DECAL_KIND } from '../../../src/modules/render3d/scorchDecals.js';
import THREE from '../../../src/modules/render3d/three.js';

describe('shotContact', () => {
  const rock = { x: 100, y: 100, radius: 10 };

  it('finds where a shot caught inside the rock entered it', () => {
    const at = shotContact(rock, { x: 96, y: 106 }, 500, 0);
    expect(at.x).toBeCloseTo(-8, 5);
    expect(at.y).toBeCloseTo(6, 5);
  });

  it('falls back to straight out from the centre for a hit with no flight', () => {
    const at = shotContact(rock, { x: 100, y: 103 }, 0, 0);
    expect(at.x).toBeCloseTo(0, 5);
    expect(at.y).toBeCloseTo(10, 5);
  });
});

describe('registerEffectEvents on a Herald', () => {
  const setup = () => {
    const listeners = new Map();
    const view = { kind: 'herald-silence' };
    const r = {
      registerEventListener: (name, fn) => listeners.set(name, fn),
      hitSparks: { emit: vi.fn() },
      killPops: { emit: vi.fn() },
      flashScale: 1,
      three: {
        THREE,
        enemies: {
          views: new Map([['h', view]]),
          jolt: vi.fn(),
          killedBy: vi.fn(),
          markDead: vi.fn(),
        },
        decals: { hit: vi.fn() },
        flashes: { hit: vi.fn(), light: vi.fn() },
        blasts: { emit: vi.fn() },
      },
    };
    registerEffectEvents(r);
    const herald = { id: 'h', type: 'herald', x: 300, y: 200, radius: 32 };
    return { r, listeners, view, herald };
  };

  it('marks and jolts a Herald a shot strikes, as it does a machine', () => {
    const { r, listeners, view, herald } = setup();
    const bullet = { vx: 600, vy: 0 };
    listeners.get('bullet-hit')({
      position: { x: 270, y: 200 },
      enemy: herald,
      bullet,
      damage: 20,
    });
    expect(r.three.decals.hit).toHaveBeenCalledWith(
      view,
      expect.any(Number),
      expect.any(Number),
      DECAL_KIND.metal,
      { x: 288, y: 200 },
      null
    );
    expect(r.three.enemies.jolt).toHaveBeenCalledWith(view, 600, 0, 20);
  });

  it('kills a Herald in one fireball of its size and a violet flash', () => {
    const { r, listeners, herald } = setup();
    listeners.get('enemy-destroyed')({ enemy: herald });
    expect(r.three.blasts.emit).toHaveBeenCalledTimes(1);
    expect(r.three.blasts.emit).toHaveBeenCalledWith(
      300,
      200,
      32,
      BLAST_LOOK.herald
    );
    const [x, y, red, green, blue, strength] =
      r.three.flashes.light.mock.calls[0];
    expect([x, y]).toEqual([300, 200]);
    expect([red, green, blue]).toEqual(rgbOf(THREE, PALETTE.boss));
    expect(strength).toBe(HERALD_FLASH);

    // a machine's death has neither
    listeners.get('enemy-destroyed')({
      enemy: { id: 'd', type: 'drone', x: 0, y: 0, radius: 12 },
    });
    expect(r.three.blasts.emit).toHaveBeenCalledTimes(1);
    expect(r.three.flashes.light).toHaveBeenCalledTimes(1);
  });
});
