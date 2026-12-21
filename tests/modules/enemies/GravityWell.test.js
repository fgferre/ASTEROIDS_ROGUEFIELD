import { describe, expect, it, vi } from 'vitest';
import { FIELD_EVENTS } from '../../../src/data/layerParts.js';
import {
  LayerEvents,
  gravityWellPower,
  wellPull,
} from '../../../src/modules/enemies/waves/LayerEvents.js';
import { createDeterministicRandom } from '../../__helpers__/stubs.js';

const WELL = FIELD_EVENTS['gravity-well'];
const DT = 1 / 60;

// A field with the ship at (400, 300) and `bodies` on it; the stub random
// rolls each range's minimum, so a well opens 220 px to the ship's right.
function setup(bodies = []) {
  const ship = { position: { x: 400, y: 300 }, isDead: false };
  const random = createDeterministicRandom({ floatValue: 0 });
  const xpOrbs = { startGlobalPull: vi.fn() };
  const events = new LayerEvents({
    eventBus: { emit: vi.fn() },
    enemySystem: {
      getCachedPlayer: () => ship,
      getPlayerPositionSnapshot: () => ship.position,
      getCachedWorld: () => ({
        getBounds: () => ({ width: 800, height: 600 }),
      }),
      getCachedXPOrbs: () => xpOrbs,
      forEachActiveEnemy: (callback) => bodies.forEach(callback),
    },
    waveRandom: { createScopedRandom: () => ({ random }) },
    getLayer: () => 4,
  });
  return { events, ship, xpOrbs };
}

const at = (x, y, extra = {}) => ({ type: 'asteroid', x, y, ...extra });
const run = (events, seconds) => {
  for (let t = 0; t < seconds - 1e-9; t += DT) events.updateFieldEvents(DT);
};
const gap = (body, well) => Math.hypot(body.x - well.x, body.y - well.y);

describe('Gravity Well', () => {
  it('keeps its point and length in its entry, and pulls the orbs there once', () => {
    const { events, xpOrbs } = setup();
    events.startFieldEvent({ kind: 'gravity-well', label: 'Gravity Well' });

    expect(events.activeFieldEvents).toEqual([
      { kind: 'gravity-well', remaining: 8, duration: 8, x: 620, y: 300 },
    ]);
    expect(xpOrbs.startGlobalPull).toHaveBeenCalledTimes(1);
  });

  it('pulls nothing at its rim, the most at its core, nothing at its point', () => {
    expect(wellPull(WELL.radius)).toBe(0);
    expect(wellPull(WELL.radius + 50)).toBe(0);
    expect(wellPull(WELL.core)).toBe(WELL.drift);
    expect(wellPull(0)).toBe(0);
    expect(wellPull(WELL.radius / 2)).toBeGreaterThan(0);
    expect(wellPull(WELL.radius / 2)).toBeLessThan(WELL.drift);
  });

  it('draws the ship, rocks and machines in its reach toward its point, none outside', () => {
    const rock = at(620, 160);
    const drone = at(720, 300, { type: 'drone' });
    const far = at(620, 20);
    const { events, ship } = setup([rock, drone, far]);
    events.startFieldEvent({ kind: 'gravity-well', label: 'Gravity Well' });
    const [well] = events.activeFieldEvents;
    ship.position.x = 500;
    const before = [ship.position, rock, drone].map((b) => gap(b, well));

    run(events, 2);

    [ship.position, rock, drone].forEach((body, i) =>
      expect(gap(body, well)).toBeLessThan(before[i] - 5)
    );
    expect(far).toEqual(at(620, 20));
  });

  it('opens over its first second and closes over its last', () => {
    const well = { kind: 'gravity-well', duration: 8, x: 0, y: 0 };
    expect(gravityWellPower({ ...well, remaining: 8 })).toBe(0);
    expect(gravityWellPower({ ...well, remaining: 7.5 })).toBeCloseTo(0.5);
    expect(gravityWellPower({ ...well, remaining: 4 })).toBe(1);
    expect(
      gravityWellPower({ ...well, remaining: WELL.close / 2 })
    ).toBeCloseTo(0.5);

    // a rock half way in moves with the power the well has reached (its
    // clock counts down first)
    const moved = (remaining) => {
      const rock = at(500, 300);
      const { events } = setup([rock]);
      events.activeFieldEvents.push({ ...well, x: 400, y: 300, remaining });
      events.updateFieldEvents(DT);
      return 500 - rock.x;
    };
    expect(moved(7.75)).toBeCloseTo(moved(4) * (0.25 + DT), 6);
  });

  it('leaves a boss, a Herald and a phased Shade where they are', () => {
    const boss = at(700, 300, { type: 'boss' });
    const herald = at(620, 200, { type: 'herald' });
    const shade = at(620, 400, { type: 'shade', intangible: true });
    const { events } = setup([boss, herald, shade]);
    events.startFieldEvent({ kind: 'gravity-well', label: 'Gravity Well' });

    run(events, 3);

    expect([boss, herald, shade]).toEqual([
      at(700, 300, { type: 'boss' }),
      at(620, 200, { type: 'herald' }),
      at(620, 400, { type: 'shade', intangible: true }),
    ]);
  });

  it('lets go as it ends, nothing flung through its point', () => {
    const rock = at(640, 300);
    const { events } = setup([rock]);
    events.startFieldEvent({ kind: 'gravity-well', label: 'Gravity Well' });

    run(events, 8.05);
    expect(events.activeFieldEvents).toEqual([]);
    expect(rock.x).toBeGreaterThan(620); // never past the point
    const resting = { ...rock };
    run(events, 1);
    expect(rock).toEqual(resting);
  });
});
