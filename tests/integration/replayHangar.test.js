import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { GamePools } from '../../src/core/GamePools.js';
import { createHeadlessGame } from '../__helpers__/headlessGame.js';
import { installDomStubs, keyEvent } from '../__helpers__/domStubs.js';
import { deserialize, serialize } from '../../src/core/replay.js';
import { STARTING_DRAW } from '../../src/data/hangar.js';
import { resolveService } from '../../src/core/serviceUtils.js';

const STEPS = 600;
const SCRIPT = [
  '',
  'W',
  'W',
  'WAe',
  'WA',
  'Wh',
  'S',
  'A',
  'A',
  'W',
  'g',
  'A',
  'W',
  'WDh',
  'WDt',
  'WA',
  'WD',
  'WAe',
  'A',
  'At',
];
const KEY = {
  W: 'KeyW',
  A: 'KeyA',
  S: 'KeyS',
  D: 'KeyD',
  e: 'KeyE',
  g: 'KeyG',
  t: 'KeyT',
  h: 'ShiftLeft',
};
let restoreDom;
beforeEach(() => {
  restoreDom = installDomStubs();
});
afterEach(() => {
  vi.restoreAllMocks();
  GamePools.releaseAll();
  restoreDom();
});

function profileA(game) {
  const h = resolveService('hangar', game.session.services);
  for (const id of [
    'reinforced-plating',
    'spare-capacitor',
    'reroll-1',
    'seal-1',
    'hold',
    'flight-school',
  ])
    h.owned[id] = true;
  h.sealed = [STARTING_DRAW[0]];
  h.setStartingCard(h.getFlightSchoolCards()[0]);
}
function snap(game, label) {
  const { player, progression } = game.services;
  const s = {
    label,
    maxHealth: player.maxHealth,
    health: player.health,
    rerolls: progression.rerollsLeft,
    holds: progression.holdsLeft,
    sealed: [...progression.sealedCards].join(','),
    startingCard: progression.startingCard,
    applied: [...progression.appliedUpgrades.keys()].join(','),
    pos: `${player.position.x.toFixed(3)},${player.position.y.toFixed(3)}`,
    level: progression.level,
    hull: player.currentHull.id,
    acceleration: player.flight.acceleration,
    maxSpeed: player.flight.maxSpeed,
  };
  return s;
}
function pick(game) {
  if (game.takeOfferedUpgrade()) {
    const { progression } = game.services;
    progression.applyUpgrade(progression.pendingUpgradeOptions[0].id);
  }
}

// The recorder's run: SCRIPT's keys, one entry every 30 steps.
function flyScript(game) {
  const input = game.services.input;
  const press = (l) => input.onKeyDown(keyEvent(KEY[l]));
  const release = (l) => input.onKeyUp(keyEvent(KEY[l]));
  let held = [];
  let taps = [];
  for (let i = 0; i < STEPS; i += 1) {
    pick(game);
    if (i % 30 === 0) {
      const keys = [...SCRIPT[i / 30]];
      const nh = keys.filter((k) => k === k.toUpperCase());
      held.filter((k) => !nh.includes(k)).forEach(release);
      nh.filter((k) => !held.includes(k)).forEach(press);
      held = nh;
      taps = keys.filter((k) => k !== k.toUpperCase());
      taps.forEach(press);
    } else if (taps.length) {
      taps.forEach(release);
      taps = [];
    }
    game.step();
  }
}

describe('replay Hangar setup', () => {
  it("plays the recorder's Hangar setup, not the viewer's", () => {
    const live = createHeadlessGame();
    profileA(live);
    live.session.startNewRun({ source: 'test' });
    live.services.progression.levelCost = () => 10;
    live.services.progression.experienceToNext = 10;
    const a0 = snap(live, 'A start');
    flyScript(live);
    const aEnd = snap(live, 'A end');
    const recording = deserialize(
      serialize(live.session.replayRecorder.toJSON())
    );

    const run = (label, prep) => {
      restoreDom();
      restoreDom = installDomStubs();
      const g = createHeadlessGame();
      prep?.(g);
      g.controller.arm(recording);
      g.session.startNewRun({ source: 'test' });
      g.services.progression.levelCost = () => 10;
      g.services.progression.experienceToNext = 10;
      const s0 = snap(g, label + ' start');
      for (let i = 0; i < STEPS; i += 1) {
        g.controller.tick();
        g.step();
      }
      return [s0, snap(g, label + ' end')];
    };
    let viewerHangar;
    const [b0, bEnd] = run('B(empty)', (g) => {
      viewerHangar = resolveService('hangar', g.session.services);
    });
    expect(viewerHangar.owned['reinforced-plating']).toBeFalsy();
    expect(viewerHangar.sealed).toEqual([]);
    expect(b0).toEqual({ ...a0, label: b0.label });
    expect(bEnd).toEqual({ ...aEnd, label: bEnd.label });
    expect(a0.maxHealth).toBe(105);
    expect(a0.rerolls).toBe(3);
  });

  it("starts a recorded hull on the recorder's setup when the viewer flies another", () => {
    const live = createHeadlessGame();
    profileA(live);
    resolveService('hangar', live.session.services).owned['bastion-hull'] =
      true;
    live.services.settings.setSetting('gameplay', 'selectedHull', 'bastion');
    live.session.startNewRun({ source: 'test' });
    live.services.progression.levelCost = () => 10;
    live.services.progression.experienceToNext = 10;
    const a0 = snap(live, 'A start');
    flyScript(live);
    const aEnd = snap(live, 'A end');
    const recording = deserialize(
      serialize(live.session.replayRecorder.toJSON())
    );

    restoreDom();
    restoreDom = installDomStubs();
    const viewer = createHeadlessGame();
    viewer.controller.arm(recording);
    viewer.session.startNewRun({ source: 'test' });
    viewer.services.progression.levelCost = () => 10;
    viewer.services.progression.experienceToNext = 10;
    const b0 = snap(viewer, 'B start');
    for (let i = 0; i < STEPS; i += 1) {
      viewer.controller.tick();
      viewer.step();
    }
    const bEnd = snap(viewer, 'B end');

    expect(viewer.session.getConfiguredHullId()).not.toBe('bastion');
    expect(
      resolveService('hangar', viewer.session.services).owned[
        'reinforced-plating'
      ]
    ).toBeFalsy();
    expect(a0.hull).toBe('bastion');
    expect(a0.maxHealth).toBe(142);
    expect(b0).toEqual({ ...a0, label: b0.label });
    expect(bEnd).toEqual({ ...aEnd, label: bEnd.label });
  });

  it('plays a recording made with the Emergency Reserve with its extra Retry', () => {
    const live = createHeadlessGame();
    resolveService('hangar', live.session.services).owned['emergency-reserve'] =
      true;
    live.session.startNewRun({ source: 'test' });
    for (let i = 0; i < 5; i += 1) live.step();
    const recording = deserialize(
      serialize(live.session.replayRecorder.toJSON())
    );

    restoreDom();
    restoreDom = installDomStubs();
    const viewer = createHeadlessGame();
    viewer.controller.arm(recording);
    viewer.session.startNewRun({ source: 'test' });
    expect(viewer.session.retry.getRetryCount()).toBe(2);
  });

  it("retries a replay's death on the recorder's setup, not the viewer's", () => {
    const live = createHeadlessGame();
    const hangar = resolveService('hangar', live.session.services);
    hangar.owned['dash-coils'] = true;
    hangar.owned['salvage-magnet'] = true;
    live.session.startNewRun({ source: 'test' });
    for (let i = 0; i < 60; i += 1) live.step();
    const recording = deserialize(
      serialize(live.session.replayRecorder.toJSON())
    );

    restoreDom();
    restoreDom = installDomStubs();
    const viewer = createHeadlessGame();
    viewer.controller.arm(recording);
    viewer.session.startNewRun({ source: 'test' });
    for (let i = 0; i < 60; i += 1) {
      viewer.controller.tick();
      viewer.step();
    }
    const { player } = viewer.services;
    const stats = () => ({
      dashCooldown: player.maneuvers.dashCooldown,
      magnetismRadius: player.magnetismRadius,
    });
    const atStart = stats();
    const { snapshots } = viewer.session;
    const snapshot = snapshots.createDeathSnapshot();
    expect(snapshots.restoreFromSnapshot({ snapshot })).toBe(true);

    expect(atStart.dashCooldown).toBeCloseTo(1.44);
    expect(atStart.magnetismRadius).toBeCloseTo(126.5);
    expect(stats()).toEqual(atStart);

    // The viewer's next own run, from the menu, is back on the viewer's setup.
    viewer.session.exitToMenu({ source: 'gameover' });
    viewer.session.startNewRun({ source: 'test' });
    expect(stats()).toEqual({ dashCooldown: 1.6, magnetismRadius: 110 });
    expect(
      viewer.session.replayRecorder.toJSON().hangar.dashCooldownMultiplier
    ).toBe(1);
  });
});
