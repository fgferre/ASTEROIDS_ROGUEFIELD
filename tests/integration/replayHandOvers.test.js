/**
 * Save replay for every run a player can finish (audit 10, 28/11): a run
 * with a Retry, a sector run that carried its build in, a won run that went
 * on into the Deep Field. Each is played through the real systems the way
 * app.js plays it (frames on a clock, the steps only while the run runs),
 * saved, and its file played in a fresh game at another frame pace, to the
 * same end. The deaths come from the field: the ship is set down on a rock.
 */

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { GamePools } from '../../src/core/GamePools.js';
import { createHeadlessGame } from '../__helpers__/headlessGame.js';
import { installDomStubs, keyEvent } from '../__helpers__/domStubs.js';
import { installFakeGamepad } from '../__helpers__/fakeGamepad.js';
import { PAD_BUTTON } from '../../src/data/constants/gamepad.js';
import { parseRecording } from '../../src/bootstrap/replaySession.js';
import { serialize } from '../../src/core/replay.js';
import { spawnViaFactory } from '../../src/bootstrap/contentScene.js';

// The browser's frame and a slower one: the field plays on under a death's
// end screen for a different number of steps in each.
const FRAME_MS = 16;
const SLOW_FRAME_MS = 45;

let restoreDom;
beforeEach(() => {
  restoreDom = installDomStubs();
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
  for (const level of ['log', 'info', 'warn', 'debug']) {
    vi.spyOn(console, level).mockImplementation(() => {});
  }
});
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  GamePools.releaseAll();
  restoreDom();
});

function newGame() {
  const game = createHeadlessGame();
  // The 3-2-1's node (src/index.html has one).
  game.session.retry.retryCountdownElement = {
    textContent: '',
    isConnected: true,
    classList: { add() {}, remove() {} },
  };
  return game;
}

const cheapLevels = (game) => {
  const { progression } = game.services;
  progression.levelCost = () => 10;
  progression.experienceToNext = 10;
};

/**
 * Frames as app.js gameLoop runs them, until `steps` of the run's steps have
 * run (the steps under a death's end screen are not the run's). `live`: the
 * player's side, who takes the first card offered and presses Retry on the
 * death's screen and Continue on the victory's (and, with `equip`, Equip for
 * me once that many of the head start's offers are picked). `act(step,
 * game)` runs
 * before each of the run's steps, on both sides.
 */
function play(game, { steps, frameMs = FRAME_MS, live = false, act, equip }) {
  const { session } = game;
  const { retry } = session;
  let step = 0;
  let handPicks = 0;
  for (let frame = 0; step < steps; frame += 1) {
    if (frame > 50000) throw new Error(`stuck at step ${step}`);
    vi.advanceTimersByTime(frameMs);
    const screen = session.getScreen();
    if (live && screen === 'gameover' && !retry.isRetryCountdownActive) {
      expect(retry.requestRetry({ source: 'retry-game-btn' })).toBe(true);
    }
    if (live && screen === 'victory') session.runEnd.continueBeyondVictory();
    game.controller.tick();
    if (!session.isRunning()) continue;
    if (live && game.takeOfferedUpgrade()) {
      const { progression } = game.services;
      // `equip`: Equip for me, after that many of the head start's offers
      // picked by hand.
      const { headStart } = session;
      if (equip !== undefined && headStart.pending && handPicks >= equip) {
        headStart.equipRest();
      } else {
        if (headStart.pending) handPicks += 1;
        progression.applyUpgrade(progression.pendingUpgradeOptions[0].id);
      }
    }
    if (session.getSessionState() !== 'player-died') {
      act?.(step, game);
      step += 1;
    }
    game.step();
  }
}

// The ship, one hit from its end, set down on a rock: the next step kills it.
function ram(game) {
  const { player, enemies } = game.services;
  let rock = null;
  enemies.forEachActiveEnemy((enemy) => {
    rock ??= enemy;
  });
  player.setInvulnerableTimer(0);
  player.health = 1;
  player.position.x = rock.x;
  player.position.y = rock.y;
}

// The ship dies at each of the run's steps `at` and nowhere else (the run
// has the Retries for those deaths only).
const deathsAt =
  (...at) =>
  (step, game) => {
    if (at.includes(step)) ram(game);
    else game.services.player.setInvulnerableTimer(1e9);
  };

// Keys held in turn, a new one every 40 steps (no shield: it would save the
// ship from its rock).
const KEYS = ['KeyW', 'KeyD', 'KeyG', 'KeyW', 'ShiftLeft', 'KeyA', 'KeyT'];
function pressKeys(step, game) {
  if (step % 40 !== 0) return;
  const { input } = game.services;
  KEYS.forEach((code) => input.onKeyUp(keyEvent(code)));
  input.onKeyDown(keyEvent(KEYS[(step / 40) % KEYS.length]));
}

// What the two runs are compared on. `stream`: the page's own random stream
// too (see the carried build's case).
function digest(game, { stream = true } = {}) {
  const { player, progression, enemies, random, world } = game.services;
  return {
    ...game.snapshot(),
    health: player.health,
    maxHealth: player.maxHealth,
    clock: world.runClock(),
    layer: enemies.waveManager.currentWave,
    ...(stream && { random: JSON.stringify(random.serialize()) }),
    cards: JSON.stringify([...progression.appliedUpgrades]),
    owed: progression.owedLevelUpOffers().length,
    retriesLeft: game.session.retry.getRetryCount(),
    endless: game.session.runEnd.endless,
    state: game.session.getSessionState(),
    field: fieldOf(game),
  };
}

// Every enemy on the field, where it is.
function fieldOf(game) {
  const field = [];
  game.services.enemies.forEachActiveEnemy((enemy) => {
    field.push(`${enemy.type}:${enemy.x},${enemy.y}`);
  });
  return field.join(' ');
}

/**
 * Records a run (`start`, then `steps` of the run with `act` and `keys`),
 * saves it as Save replay does, and plays the file in a fresh game at a
 * slower frame. Returns both ends, the file and the replayed game.
 */
function recordAndReplay({
  steps,
  act = () => {},
  keys = pressKeys,
  start = (game) => game.session.startNewRun({ source: 'test' }),
  setup = () => {},
  stream = true,
  equip,
}) {
  const live = newGame();
  start(live);
  cheapLevels(live);
  setup(live);
  play(live, {
    steps,
    live: true,
    equip,
    act: (step, game) => {
      act(step, game);
      keys(step, game);
    },
  });
  const text = serialize(live.session.replayRecorder.toJSON());
  const recorded = digest(live, { stream });

  const replay = newGame();
  const recording = parseRecording(text);
  replay.controller.arm(recording);
  replay.session.startNewRun({ source: 'start-game-btn' });
  cheapLevels(replay);
  setup(replay);
  play(replay, { steps, frameMs: SLOW_FRAME_MS, act });
  return {
    recorded,
    replayed: digest(replay, { stream }),
    recording,
    text,
    replay,
  };
}

describe('Save replay for every run', () => {
  it('a run with a Retry plays back to the same end', () => {
    const { recorded, replayed, recording } = recordAndReplay({
      steps: 1500,
      act: deathsAt(600),
    });
    expect(recording.events).toEqual([[601, 'retry']]);
    expect(recording.steps).toBe(1500);
    expect(recorded.retriesLeft).toBe(0);
    expect(replayed).toEqual(recorded);
  });

  it('a run with two Retries, one with a card owed at the death, plays back to the same end', () => {
    // A run has one Retry; this one is given a second, on both sides, to
    // show a file can hold any number.
    let owedAtDeath = 0;
    const deaths = deathsAt(600, 1400);
    const { recorded, replayed, recording, text } = recordAndReplay({
      steps: 2100,
      act: (step, game) => {
        if (step === 0) game.session.retry.setRetryCount(2);
        // A level gained the step before the death: its card is owed.
        if (step === 599) game.services.progression.collectXP(10);
        deaths(step, game);
        if (step === 601) {
          owedAtDeath =
            game.session.snapshots.getDeathSnapshot().progression.owed.length;
        }
      },
    });
    expect(owedAtDeath).toBeGreaterThan(0);
    expect(recording.events.map(([, type]) => type)).toEqual([
      'retry',
      'retry',
    ]);
    // A few KB: the run's 35 s with two Retries.
    expect(text.length).toBeLessThan(20000);
    expect(replayed).toEqual(recorded);
  });

  it('a pad run with a Retry plays back to the same end', () => {
    const fake = installFakeGamepad();
    try {
      const sticks = (step) => {
        const t = step / 60;
        fake.set({
          axes: [0.7 * Math.cos(t), 0.7 * Math.sin(t), Math.cos(2 * t), 0],
          pressed: step % 150 === 75 ? [PAD_BUTTON.RB] : [],
        });
        if (step === 1199) fake.disconnect();
      };
      const { recorded, replayed, recording } = recordAndReplay({
        steps: 1200,
        act: deathsAt(500),
        keys: sticks,
      });
      expect(recording.inputs.some((entry) => entry.length === 6)).toBe(true);
      expect(recording.events).toEqual([[501, 'retry']]);
      expect(replayed).toEqual(recorded);
    } finally {
      fake.restore();
    }
  });

  // The sector before: cards picked, then a level gained and not yet chosen;
  // Next Sector carries it all into `next`.
  const carryInto = (next) => (game) => {
    const { progression } = game.services;
    game.session.startNewRun({ source: 'test', sector: 'debris-wake' });
    cheapLevels(game);
    play(game, {
      steps: 400,
      live: true,
      act: (step, played) => {
        deathsAt()(step, played);
        pressKeys(step, played);
      },
    });
    progression.collectXP(10);
    game.session.startNewRun({
      source: 'victory-next-btn',
      sector: next,
      carry: true,
    });
  };

  it('a sector run that carried its build in, a card owed with it, plays back to the same end', () => {
    let carried = null;
    const { recorded, replayed, recording, replay } = recordAndReplay({
      steps: 900,
      act: (step, game) => {
        deathsAt()(step, game);
        // A kind of enemy neither run has met yet opens its random scope.
        if (step === 300) {
          spawnViaFactory(game.services.enemies, 'hunter', { x: 600, y: 120 });
        }
      },
      // The page's own stream stands elsewhere: a scope the sector before
      // opened is not opened again in the next run, and a fresh page opens
      // it in the replay (true of any run after a page's first).
      stream: false,
      start: (game) => {
        carryInto('salvage-lanes')(game);
        carried = JSON.stringify([
          ...game.services.progression.appliedUpgrades,
        ]);
      },
    });
    expect(recording.sector).toBe('salvage-lanes');
    expect(recording.build.progression.owed.length).toBeGreaterThan(0);
    expect(JSON.stringify(recording.build.progression.appliedUpgrades)).toBe(
      carried
    );
    expect(replay.session.mode.sector.id).toBe('salvage-lanes');
    expect(recorded.field).toContain('hunter');
    expect(replayed).toEqual(recorded);
  });

  it("a carried build short of the next sector's head start plays back its picks", () => {
    const { recorded, replayed, recording } = recordAndReplay({
      steps: 600,
      act: deathsAt(),
      stream: false,
      start: carryInto('dense-core'),
    });
    const levels = recording.build.progression.level - 1;
    expect(levels).toBeLessThan(9); // dense-core's head start
    expect(recorded.level).toBeGreaterThanOrEqual(10);
    expect(replayed).toEqual(recorded);
  });

  it.each([0, 2])(
    'a head start equipped in one go (Equip for me) after %i picks by hand plays back',
    (handPicks) => {
      const { recorded, replayed, recording } = recordAndReplay({
        steps: 900,
        act: deathsAt(),
        equip: handPicks,
        start: (game) =>
          game.session.startNewRun({ source: 'test', sector: 'dense-core' }),
      });
      expect(recording.events.map(([, type]) => type)).toEqual(['equip']);
      expect(recorded.level).toBeGreaterThanOrEqual(10);
      expect(replayed).toEqual(recorded);
    }
  );

  it('a build of every card the game has, at its last rank, is read', () => {
    const live = newGame();
    live.session.startNewRun({ source: 'test', sector: 'salvage-lanes' });
    play(live, { steps: 10, live: true, act: deathsAt() });
    const { progression } = live.services;
    const cards = progression.upgradeDefinitions;
    const json = live.session.replayRecorder.toJSON();
    json.build = {
      progression: {
        ...JSON.parse(JSON.stringify(progression.serialize())),
        appliedUpgrades: cards.map((card) => [card.id, card.levels.length]),
        banishedUpgrades: cards.map((card) => card.id),
        heldCard: { id: cards[0].id, level: 12 },
      },
      maxHealth: live.services.player.maxHealth,
      upgrades: null,
    };
    expect(cards.length).toBeGreaterThan(20);
    expect(parseRecording(JSON.stringify(json)).build).toEqual(json.build);
  });

  it('a won run that went on into the Deep Field plays back to the same end, and a Retry after it', () => {
    const dies = deathsAt(1200);
    const { recorded, replayed, recording } = recordAndReplay({
      steps: 1800,
      act: (step, game) => {
        // The final Warden falls (its death, as the field announces it).
        if (step === 300) {
          game.eventBus.emit('boss-defeated', {
            wave: game.session.mode.lastLayer,
          });
        }
        dies(step, game);
      },
    });
    const [[continued, first], [, second]] = recording.events;
    expect([first, second]).toEqual(['continue', 'retry']);
    // The spoils' 6 s at least, on the run's own clock.
    expect(continued).toBeGreaterThanOrEqual(300 + 360);
    expect(recorded.endless).toBe(true);
    expect(replayed).toEqual(recorded);
  });

  it('a file from before these hand-overs (no build, no events) still plays', () => {
    const live = newGame();
    live.session.startNewRun({ source: 'test' });
    cheapLevels(live);
    play(live, { steps: 300, live: true, act: pressKeys });
    const json = live.session.replayRecorder.toJSON();
    delete json.build;
    delete json.events;
    const recorded = digest(live);
    const replay = newGame();
    replay.controller.arm(parseRecording(JSON.stringify(json)));
    replay.session.startNewRun({ source: 'start-game-btn' });
    cheapLevels(replay);
    play(replay, { steps: 300 });
    expect(digest(replay)).toEqual(recorded);
  });

  it('a file whose hand-overs never come plays to its end, and one carrying an unknown card is refused', () => {
    const live = newGame();
    live.session.startNewRun({ source: 'test' });
    play(live, { steps: 120, live: true, act: pressKeys });
    const json = live.session.replayRecorder.toJSON();
    // A Retry where nobody died, a Continue with no victory.
    json.events = [
      [30, 'retry'],
      [60, 'continue'],
    ];
    const replay = newGame();
    replay.controller.arm(parseRecording(JSON.stringify(json)));
    replay.session.startNewRun({ source: 'start-game-btn' });
    play(replay, { steps: 200 });
    expect(replay.session.getSessionState()).toBe('running');
    expect(replay.session.runEnd.endless).toBe(false);

    const carried = {
      ...json,
      events: [],
      sector: 'salvage-lanes',
      build: {
        progression: {
          ...live.services.progression.serialize(),
          appliedUpgrades: [['laser-eyes', 1]],
        },
        maxHealth: 100,
        upgrades: null,
      },
    };
    expect(() => parseRecording(JSON.stringify(carried))).toThrow(/build/);
  });
});
