import { describe, expect, it } from 'vitest';
import {
  INPUT_ANALOG_FIELDS,
  INPUT_FRAME_FIELDS,
  REPLAY_VERSION,
  createInputFrame,
  createPlayer,
  createRecorder,
  decodeInputFrame,
  deserialize,
  encodeInputFrame,
  serialize,
} from '../../src/core/replay.js';
import { EventBus } from '../../src/core/EventBus.js';
import { CONTROL_ITEMS, HANGAR_ITEMS } from '../../src/data/hangar.js';
import HangarService from '../../src/services/HangarService.js';
import { installDomStubs } from '../__helpers__/domStubs.js';

describe('replay recording', () => {
  it('round-trips every input frame field through the encoded mask', () => {
    for (const field of INPUT_FRAME_FIELDS) {
      const frame = createInputFrame({ [field]: true });
      expect(decodeInputFrame(encodeInputFrame(frame))).toEqual(frame);
    }
    expect(Object.keys(createInputFrame())).toEqual([
      ...INPUT_FRAME_FIELDS,
      ...INPUT_ANALOG_FIELDS,
    ]);
  });

  it('stores only the steps where the input changes', () => {
    const recorder = createRecorder({ seed: 42, hull: 'default' });
    const thrust = createInputFrame({ up: true });
    recorder.record(0, thrust);
    recorder.record(1, thrust);
    recorder.record(2, createInputFrame({ up: true, shield: true }));
    recorder.record(3, thrust);
    recorder.record(4, thrust);

    const json = recorder.toJSON();
    expect(json).toMatchObject({
      version: REPLAY_VERSION,
      seed: 42,
      hull: 'default',
      steps: 5,
    });
    expect(json.inputs).toEqual([
      [0, 1],
      [2, 17],
      [3, 1],
    ]);
  });

  it('plays back the recorded frame for every step and null past the end', () => {
    const recorder = createRecorder({ seed: 7 });
    const frames = [
      { left: true },
      { left: true },
      {},
      { right: true, aim: true },
      { right: true },
    ].map((values) => createInputFrame(values));
    frames.forEach((frame, step) => recorder.record(step, frame));

    const player = createPlayer(recorder.toJSON());
    frames.forEach((frame, step) => {
      expect(player.frameAt(step)).toEqual(frame);
    });
    expect(player.frameAt(frames.length)).toBeNull();
    // Reading backwards still works (cursor rewinds).
    expect(player.frameAt(0)).toEqual(frames[0]);
  });

  it('returns level-up picks in the order they were made', () => {
    const recorder = createRecorder({ seed: 1 });
    recorder.record(0, createInputFrame());
    recorder.recordUpgrade(120, 'plasma');
    recorder.recordUpgrade(400, 'multishot');

    const player = createPlayer(recorder.toJSON());
    expect(player.takeUpgrade()).toEqual({ step: 120, upgradeId: 'plasma' });
    expect(player.takeUpgrade()).toEqual({
      step: 400,
      upgradeId: 'multishot',
    });
    expect(player.takeUpgrade()).toBeNull();
  });

  it('returns level-up rerolls and banishes in order with the picks', () => {
    const recorder = createRecorder({ seed: 1 });
    recorder.record(0, createInputFrame());
    recorder.recordReroll(120);
    recorder.recordBanish(120, 'plasma');
    recorder.recordUpgrade(120, 'multishot');

    const player = createPlayer(deserialize(serialize(recorder.toJSON())));
    expect(REPLAY_VERSION).toBeGreaterThanOrEqual(3);
    expect(player.takeUpgrade()).toEqual({ step: 120, action: 'reroll' });
    expect(player.takeUpgrade()).toEqual({
      step: 120,
      action: 'banish',
      upgradeId: 'plasma',
    });
    expect(player.takeUpgrade()).toEqual({ step: 120, upgradeId: 'multishot' });
  });

  it('serializes to JSON and rejects other versions', () => {
    const recorder = createRecorder({ seed: 'abc', hull: 'interceptor' });
    recorder.record(0, createInputFrame({ down: true }));
    const recording = recorder.toJSON();

    expect(deserialize(serialize(recording))).toEqual(recording);
    expect(() =>
      deserialize(JSON.stringify({ ...recording, version: 99 }))
    ).toThrow(/version/);
  });

  it('records dash presses as bit 7', () => {
    expect(REPLAY_VERSION).toBeGreaterThanOrEqual(2);
    expect(encodeInputFrame(createInputFrame({ dash: true }))).toBe(128);
  });

  it('records quantized stick values only while a stick is off centre', () => {
    const recorder = createRecorder({ seed: 5 });
    const frames = [
      createInputFrame({ right: true, moveX: 0.8123, moveY: -0.004 }),
      createInputFrame({ right: true, moveX: 0.81 }),
      createInputFrame({ aimX: -1.5, aimY: 0.333 }),
      createInputFrame(),
    ];
    frames.forEach((frame, step) => recorder.record(step, frame));

    const json = recorder.toJSON();
    // Step 1 quantizes to the same frame as step 0, so it is not stored.
    expect(json.inputs).toEqual([
      [0, 8, 81, 0, 0, 0],
      [2, 0, 0, 0, -100, 33],
      [3, 0],
    ]);
    expect(frames[0].moveX).toBe(0.81);
    const player = createPlayer(deserialize(serialize(json)));
    frames.forEach((frame, step) => {
      expect(player.frameAt(step)).toEqual(frame);
    });
  });

  it('records the difficulty, mode and Daily Field day', () => {
    const json = createRecorder({
      seed: 9,
      difficulty: 'warden',
      mode: 'daily',
      date: '2026-10-18',
    }).toJSON();
    expect(json.version).toBe(REPLAY_VERSION);
    expect(deserialize(serialize(json))).toMatchObject({
      difficulty: 'warden',
      mode: 'daily',
      date: '2026-10-18',
    });
  });

  it('refuses recordings made before version 10', () => {
    const old = { version: 9, seed: 9, hull: null, steps: 1, inputs: [[0, 1]] };
    expect(() => deserialize(old)).toThrow(/version/);
    expect(() => deserialize({ ...old, version: 8 })).toThrow(/version/);
    expect(() => deserialize({ ...old, version: 1 })).toThrow(/version/);
  });

  it('records the stick sensitivity at the start and at each change; an older recording flies Medium', () => {
    const recorder = createRecorder({ seed: 9, stick: 'high' });
    recorder.record(0, createInputFrame({}));
    recorder.recordStick(120, 'low');
    recorder.recordStick(130, 'low');
    const json = recorder.toJSON();
    const recording = deserialize(serialize(json));
    expect(recording.stick).toEqual([
      [0, 'high'],
      [120, 'low'],
    ]);
    const player = createPlayer(recording);
    expect(player.stickAt(0)).toBe('high');
    expect(player.stickAt(119)).toBe('high');
    expect(player.stickAt(120)).toBe('low');

    delete json.stick;
    expect(createPlayer(deserialize(serialize(json))).stickAt(50)).toBe(
      'medium'
    );
  });
});

describe('deserialize rejects damaged recordings', () => {
  const made = () => {
    const recorder = createRecorder({
      seed: 7,
      hull: 'interceptor',
      mode: 'daily',
      date: '2026-11-24',
      hangar: {
        hullMultiplier: 1.05,
        extraRerolls: 1,
        extraBanishes: 0,
        dashCooldownMultiplier: 0.9,
        pickupRadiusMultiplier: 1,
        openCards: ['multishot'],
        sealed: [],
        holds: 0,
        startingCard: null,
      },
    });
    recorder.record(0, createInputFrame({ up: true, moveX: 0.5 }));
    recorder.record(5, createInputFrame());
    recorder.recordReroll(10);
    recorder.recordBanish(10, 'multishot');
    recorder.recordHold(10, 'shield');
    recorder.recordUpgrade(10, 'shield');
    recorder.recordStick(20, 'high');
    return JSON.parse(serialize(recorder.toJSON()));
  };

  it('accepts what the recorder writes', () => {
    const json = made();
    expect(deserialize(JSON.stringify(json))).toEqual(json);
  });

  it.each([
    ['stick: []', { stick: [] }],
    ['stick not starting at 0', { stick: [[5, 'low']] }],
    ['unknown stick value', { stick: [[0, 'ludicrous']] }],
    ['upgrade entry null', { upgrades: [[0, null]] }],
    ['upgrades a string', { upgrades: 'x' }],
    ['banish without id', { upgrades: [[0, { type: 'banish' }]] }],
    ['input null', { inputs: [null] }],
    ['input mask not a number', { inputs: [[0, 'a']] }],
    ['input with half an analog', { inputs: [[0, 1, 5]] }],
    [
      'inputs out of order',
      {
        inputs: [
          [3, 0],
          [1, 0],
        ],
      },
    ],
    ['negative steps', { steps: -1 }],
    ['absurd steps', { steps: Number.MAX_SAFE_INTEGER }],
    ['daily date a number', { date: 123 }],
    ['daily date missing', { date: null }],
    ['unknown mode', { mode: 'chaos' }],
    ['seed an object', { seed: {} }],
    ['sector a number', { sector: 3 }],
    ['openCards a number', { hangar: { openCards: 5 } }],
    ['openCards a string', { hangar: { openCards: 'abc' } }],
    ['sealed an object', { hangar: { sealed: {} } }],
    ['hangar field not a number', { hangar: { holds: 'many' } }],
    ['hangar an array', { hangar: [] }],
  ])('rejects %s', (_name, patch) => {
    expect(() => deserialize({ ...made(), ...patch })).toThrow(/replay/);
  });

  // A hostile link (outside audit 8, verdict A6) flew a ship with a hull of
  // 100,000, a dash every 0.0016 s, a 4,400 px magnet and 100 rerolls.
  it.each([
    ['a hull of 1000', { hullMultiplier: 1000 }],
    ['a dash cooldown of 0.001', { dashCooldownMultiplier: 0.001 }],
    ['a magnet of 40', { pickupRadiusMultiplier: 40 }],
    ['99 rerolls', { extraRerolls: 99 }],
    ['half a banish', { extraBanishes: 1.5 }],
    ['negative holds', { holds: -1 }],
    ['a key no run writes', { damageMultiplier: 1e9 }],
  ])('rejects a Hangar setup with %s', (_name, patch) => {
    const json = made();
    expect(() =>
      deserialize({ ...json, hangar: { ...json.hangar, ...patch } })
    ).toThrow(/replay/);
  });

  it('rejects a Hangar setup missing a key a run writes', () => {
    const json = made();
    delete json.hangar.hullMultiplier;
    expect(() => deserialize(json)).toThrow(/replay/);
  });

  it('accepts the setup of a pilot who owns every item', () => {
    const restoreDom = installDomStubs();
    const hangar = new HangarService({
      eventBus: new EventBus(),
      difficulty: { setPressure() {}, getModifiers: () => ({ salvage: 1 }) },
      achievements: { getEntries: () => [] },
    });
    [...HANGAR_ITEMS, ...CONTROL_ITEMS].forEach((item) => {
      hangar.owned[item.id] = true;
    });
    const json = made();
    json.hangar = JSON.parse(JSON.stringify(hangar.getRunSetup()));
    expect(deserialize(json).hangar).toEqual(json.hangar);
    restoreDom();
  });

  it('allows a missing stick and upgrades, and any string date outside the Daily Field', () => {
    const json = made();
    delete json.stick;
    delete json.upgrades;
    const read = deserialize({ ...json, mode: 'normal', date: 'whenever' });
    expect(read.stick).toEqual([[0, 'medium']]);
    expect(read.upgrades).toEqual([]);
  });
});

describe('a carried build and the hand-overs', () => {
  // What DeathSnapshot.captureBuild writes for a sector run's next sector.
  const build = () => ({
    progression: {
      level: 4,
      experience: 3.5,
      experienceToNext: 40,
      totalExperience: 120,
      appliedUpgrades: [
        ['shield', 2],
        ['multishot', 1],
      ],
      rerollsLeft: 1,
      banishesLeft: 0,
      holdsLeft: 0,
      heldCard: { id: 'shield', level: 4 },
      banishedUpgrades: ['plasma'],
      owed: [4],
      comboState: {
        comboCount: 0,
        comboTimer: 0,
        comboTimeout: 3,
        comboMultiplier: 1,
      },
    },
    maxHealth: 140,
    health: 90,
    upgrades: null,
    retries: 0,
  });
  const made = () => {
    const recorder = createRecorder({
      seed: 7,
      sector: 'salvage-lanes',
      build: build(),
    });
    recorder.record(0, createInputFrame({ up: true }));
    recorder.record(40, createInputFrame());
    recorder.recordEvent(20, 'retry');
    recorder.recordEvent(30, 'continue');
    return JSON.parse(serialize(recorder.toJSON()));
  };
  const ranks = new Map([
    ['shield', 3],
    ['multishot', 2],
    ['plasma', 1],
  ]);

  it('reads back what the recorder writes, and plays its hand-overs in order', () => {
    const json = made();
    const read = deserialize(JSON.stringify(json), { cardRanks: ranks });
    expect(read).toEqual(json);
    const player = createPlayer(read);
    expect(player.peekEvent()).toEqual({ step: 20, type: 'retry' });
    expect(player.takeEvent()).toEqual({ step: 20, type: 'retry' });
    expect(player.takeEvent()).toEqual({ step: 30, type: 'continue' });
    expect(player.takeEvent()).toBeNull();
  });

  it('reads a build written before its hull and Retries went with it', () => {
    const json = made();
    delete json.build.health;
    delete json.build.retries;
    expect(deserialize(json, { cardRanks: ranks }).build).toEqual(json.build);
  });

  it('keeps the build as the run started with it', () => {
    const carried = build();
    const recorder = createRecorder({ seed: 7, build: carried });
    carried.progression.level = 99;
    expect(recorder.toJSON().build.progression.level).toBe(4);
  });

  it.each([
    ['events not a list', { events: 'retry' }],
    ['an unknown event', { events: [[5, 'rewind']] }],
    ['an event past the end', { events: [[42, 'retry']] }],
    ['an event at a negative step', { events: [[-1, 'retry']] }],
    [
      'events out of order',
      {
        events: [
          [30, 'retry'],
          [20, 'retry'],
        ],
      },
    ],
    [
      'two Continues',
      {
        events: [
          [10, 'continue'],
          [20, 'continue'],
        ],
      },
    ],
    [
      'two Equip for me',
      {
        events: [
          [0, 'equip'],
          [5, 'equip'],
        ],
      },
    ],
    ['a build outside a sector run', { sector: null }],
    ['a build that is a list', { build: [] }],
  ])('rejects %s', (_name, patch) => {
    expect(() => deserialize({ ...made(), ...patch })).toThrow(/replay/);
  });

  it.each([
    ['a hull of 100,000', (b) => (b.maxHealth = 100000)],
    ['a level of a million', (b) => (b.progression.level = 1e6)],
    ['XP that is not a number', (b) => (b.progression.experience = 'x')],
    ['99,999 rerolls', (b) => (b.progression.rerollsLeft = 99999)],
    ['a card at rank 0', (b) => (b.progression.appliedUpgrades[0][1] = 0)],
    [
      'a card held twice',
      (b) => b.progression.appliedUpgrades.push(['shield', 1]),
    ],
    ['an owed level of half', (b) => (b.progression.owed = [1.5])],
    [
      'a combo multiplier of 1,000',
      (b) => (b.progression.comboState.comboMultiplier = 1000),
    ],
    ['a held card with no id', (b) => (b.progression.heldCard = { level: 2 })],
    ['a key no build writes', (b) => (b.progression.damage = 9)],
    ['a key missing', (b) => delete b.progression.owed],
    ['ship cards that are not names', (b) => (b.upgrades = [1])],
    ['a hull left below nothing', (b) => (b.health = -1)],
    ['half a Retry', (b) => (b.retries = 0.5)],
    ['a thousand Retries', (b) => (b.retries = 1000)],
  ])('rejects a build with %s', (_name, damage) => {
    const json = made();
    damage(json.build);
    expect(() => deserialize(json)).toThrow(/replay/);
  });

  it.each([
    [
      'a card the game does not have',
      (b) => (b.progression.appliedUpgrades[1][0] = 'laser-eyes'),
    ],
    [
      'a card past its last rank',
      (b) => (b.progression.appliedUpgrades[0][1] = 3 + 1),
    ],
    [
      'a banished card the game does not have',
      (b) => (b.progression.banishedUpgrades = ['nope']),
    ],
    [
      'a held card the game does not have',
      (b) => (b.progression.heldCard.id = 'nope'),
    ],
  ])('holds a build to the game’s cards: rejects %s', (_name, damage) => {
    const json = made();
    damage(json.build);
    expect(() => deserialize(json)).not.toThrow();
    expect(() => deserialize(json, { cardRanks: ranks })).toThrow(/replay/);
  });
});

describe('the run’s field', () => {
  const walled = { width: 1600, height: 1200, edges: 'walls' };
  const roundTrip = (options) =>
    deserialize(serialize(createRecorder({ seed: 7, ...options }).toJSON()));

  it('a run on today’s field writes none, and its file reads back without one', () => {
    const recorder = createRecorder({ seed: 7 });
    expect('field' in recorder.toJSON()).toBe(false);
    expect('field' in roundTrip({})).toBe(false);
  });

  it('a run on another field keeps it, and reads it back', () => {
    expect(roundTrip({ field: walled }).field).toEqual(walled);
  });

  it.each([
    ['a size that is not a whole number', { ...walled, width: 1600.5 }],
    ['an unknown edge', { ...walled, edges: 'bounce' }],
    ['a missing key', { width: 1600, height: 1200 }],
  ])('rejects a field with %s', (_name, field) => {
    const json = createRecorder({ seed: 7 }).toJSON();
    expect(() => deserialize({ ...json, field })).toThrow(/replay/);
  });
});
