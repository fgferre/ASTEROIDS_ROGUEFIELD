import { afterEach, describe, expect, it } from 'vitest';
import { GamePools } from '../../src/core/GamePools.js';
import RandomService from '../../src/core/RandomService.js';
import XPOrbSystem from '../../src/modules/XPOrbSystem.js';
import { FIELD_EVENTS } from '../../src/data/layers.js';
import { PICKUP_KINDS } from '../../src/data/pickups.js';
import { WARDEN_KINDS } from '../../src/data/enemies/boss.js';

// Just the state and methods the pulls use; the ship sits at the origin.
function pullField(orb) {
  const { startGlobalPull, updateGlobalPull, updateTowPulse } =
    XPOrbSystem.prototype;
  return {
    xpOrbs: [orb],
    globalPulls: [],
    cachedPlayer: { getPosition: () => ({ x: 0, y: 0 }) },
    isOrbActive: () => true,
    invalidateSpatialIndex() {},
    startGlobalPull,
    updateGlobalPull,
    updateTowPulse,
  };
}

const WELL = { x: 300, y: 0 };
const startWell = (field) => {
  const { duration, pullSpeed, pullAcceleration } =
    FIELD_EVENTS['gravity-well'];
  field.startGlobalPull(duration, pullSpeed, pullAcceleration, 1, WELL);
};
const startMagnet = (field) => {
  const { duration, pullSpeed, pullAcceleration } = PICKUP_KINDS.magnet;
  field.startGlobalPull(duration, pullSpeed, pullAcceleration);
};
const startNullPush = (field) => {
  const { pullDuration, pullSpeed, pullAcceleration } = WARDEN_KINDS.null;
  field.startGlobalPull(pullDuration, pullSpeed, pullAcceleration, -1);
};
const run = (field, seconds) => {
  for (let i = 0; i < Math.round(seconds * 60); i += 1) {
    field.updateGlobalPull(1 / 60);
  }
};

describe('XPOrbSystem global pull', () => {
  afterEach(() => GamePools.releaseAll());

  it('pulls toward a given world point instead of the ship (Gravity Well)', () => {
    const orb = { x: 100, y: 100, isFusing: false };
    const field = pullField(orb);
    XPOrbSystem.prototype.startGlobalPull.call(field, 8, 50, 0, 1, {
      x: 300,
      y: 100,
    });

    XPOrbSystem.prototype.updateGlobalPull.call(field, 1);

    expect(orb).toMatchObject({ x: 150, y: 100 });
  });

  it('a Gravity Well born during a Magnet pulls to its point once the Magnet ends', () => {
    // Far beyond the ship: the Magnet's 2.5 s draw it in, not all the way.
    const orb = { x: -5000, y: 0, isFusing: false };
    const field = pullField(orb);
    startMagnet(field);
    run(field, 0.5);
    startWell(field);
    run(field, 2 + 1 / 60);
    expect(field.globalPulls).toHaveLength(1);
    const before = orb.x;

    run(field, 1);

    expect(orb.x).toBeGreaterThan(before);
    expect(orb.x).toBeLessThan(WELL.x);
    run(field, FIELD_EVENTS['gravity-well'].duration);
    expect(field.globalPulls).toHaveLength(0);
  });

  it("Warden Null's push governs during a Gravity Well, then the Well resumes", () => {
    const orb = { x: 100, y: 0, isFusing: false };
    const field = pullField(orb);
    startWell(field);
    startNullPush(field);

    run(field, 1);
    expect(orb.x).toBeGreaterThan(100); // pushed away from the ship

    run(field, WARDEN_KINDS.null.pullDuration - 1 + 1 / 60);
    const pushedTo = orb.x;
    run(field, 1);

    expect(field.globalPulls).toHaveLength(1);
    expect(Math.abs(WELL.x - orb.x)).toBeLessThan(Math.abs(WELL.x - pushedTo));
  });

  it('keeps the orbs moving when one pull ends while another runs', () => {
    const orb = { x: 100, y: 0, isFusing: false };
    const field = pullField(orb);
    startWell(field);
    startNullPush(field);
    run(field, WARDEN_KINDS.null.pullDuration + 1 / 60);

    expect(field.globalPulls).toHaveLength(1);
    expect(orb.vx).not.toBe(0);
    run(field, FIELD_EVENTS['gravity-well'].duration);
    expect(orb).toMatchObject({ vx: 0, vy: 0 });
  });

  it("Wide Net's pulse fires during a Gravity Well and waits during a Magnet", () => {
    const field = pullField({ x: 100, y: 0, isFusing: false });
    field.towPulse = { interval: 10, timer: 0 };
    startWell(field);
    field.updateTowPulse(10);
    expect(field.globalPulls).toHaveLength(2);

    field.globalPulls = [];
    startMagnet(field);
    field.updateTowPulse(10);
    expect(field.globalPulls).toHaveLength(1);
  });

  it('a snapshot taken mid-overlap brings back both pulls on their own clocks', () => {
    const system = new XPOrbSystem({
      eventBus: { on() {}, off() {}, emit() {} },
      random: new RandomService('pull-snapshot'),
    });
    startWell(system);
    system.globalPulls[0].elapsed = 2;
    system.globalPulls[0].remaining = 6;
    startNullPush(system);
    const pulls = system.globalPulls.map((pull) => ({ ...pull }));
    const snapshot = system.getSnapshotState();

    system.reset();
    expect(system.globalPulls).toEqual([]);
    system.restoreSnapshotState(snapshot);

    expect(system.globalPulls).toEqual(pulls);
    expect(system.globalPulls[0]).not.toBe(snapshot.globalPulls[0]);
  });
});

describe('XPOrbSystem drift (Magnetic Storm)', () => {
  it('moves every spark driftSpeed px/s on a seeded heading until cleared', () => {
    const orb = { x: 100, y: 100, isFusing: false };
    const field = pullField(orb);
    const params = { driftSpeed: 45, driftTurn: 6, pullScale: 0.6 };
    XPOrbSystem.prototype.setDrift.call(
      field,
      params,
      new RandomService('storm')
    );

    XPOrbSystem.prototype.updateDrift.call(field, 1);

    expect(Math.hypot(orb.x - 100, orb.y - 100)).toBeCloseTo(45);
    expect(field.drift.pullScale).toBe(0.6);
    XPOrbSystem.prototype.setDrift.call(field, null);
    expect(field.drift).toBeNull();
  });
});
