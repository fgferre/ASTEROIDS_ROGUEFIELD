/**
 * A run draws from its seed, its mode and setup and its inputs only, never
 * from what the page played before: the same seed and inputs give the same
 * run, every random stream included, whether it is the page's first run,
 * its second or third after another seed and mode, the run after a quit to
 * the menu, a Retry's new attempt or a carried sector run, and so does its
 * saved replay in a fresh game. Each run reaches a late layer whose new kinds
 * of enemy open their random scopes for the first time there.
 */

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { GamePools } from '../../../src/core/GamePools.js';
import RandomService from '../../../src/core/RandomService.js';
import { BaseEnemy } from '../../../src/modules/enemies/base/BaseEnemy.js';
import { jumpToLayer } from '../../../src/bootstrap/contentScene.js';
import { parseRecording } from '../../../src/bootstrap/replaySession.js';
import { serialize } from '../../../src/core/replay.js';
import { createHeadlessGame } from '../../__helpers__/headlessGame.js';
import { installDomStubs, keyEvent } from '../../__helpers__/domStubs.js';

const SEED = 4242;
const STEPS = 1300;
const LATE = 700; // the step the run jumps to a layer with new kinds
const LATE_LAYER = 9;
const NORMAL = { bossRush: false, daily: false };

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

// The next run's seed, as a seed typed in or a replay pins it.
function pin(game, seed) {
  game.services.difficulty.pinnedSeed = true;
  game.services.difficulty.runSeed = seed;
}

const KEYS = ['KeyW', 'KeyD', 'KeyG', 'KeyW', 'ShiftLeft', 'KeyA', 'KeyT'];

// The run's script, on both sides: untouchable but at `deathAt` (set down
// on a rock, one hit from its end), the late layer at LATE.
const script =
  ({ deathAt = -1 } = {}) =>
  (step, game) => {
    const { player, enemies } = game.services;
    if (step === deathAt) {
      let rock = null;
      enemies.forEachActiveEnemy((enemy) => {
        rock ??= enemy;
      });
      player.setInvulnerableTimer(0);
      player.health = 1;
      player.position.x = rock.x;
      player.position.y = rock.y;
    } else {
      player.setInvulnerableTimer(1e9);
    }
    if (step === LATE) jumpToLayer(enemies, LATE_LAYER);
  };

/**
 * Frames as app.js plays them, until `steps` of the run's own steps ran.
 * `live`: the player's side (keys, the first card offered, Retry).
 */
function play(game, { steps, act, live = false, frameMs = 16 }) {
  const { session } = game;
  let step = 0;
  for (let frame = 0; step < steps; frame += 1) {
    if (frame > 50000) throw new Error(`stuck at step ${step}`);
    vi.advanceTimersByTime(frameMs);
    if (
      live &&
      session.getScreen() === 'gameover' &&
      !session.retry.isRetryCountdownActive
    ) {
      session.retry.requestRetry({ source: 'retry-game-btn' });
    }
    game.controller.tick();
    if (!session.isRunning()) continue;
    if (live && game.takeOfferedUpgrade()) {
      const { progression } = game.services;
      progression.applyUpgrade(progression.pendingUpgradeOptions[0].id);
    }
    if (session.getSessionState() !== 'player-died') {
      act(step, game);
      if (live && step % 40 === 0) {
        const { input } = game.services;
        KEYS.forEach((code) => input.onKeyUp(keyEvent(code)));
        input.onKeyDown(keyEvent(KEYS[(step / 40) % KEYS.length]));
      }
      step += 1;
    }
    game.step();
  }
}

// Every random stream the simulation holds, by its path, at seed/position.
// The effects' own draws (sparks, shake) are left out: nothing in the
// simulation reads them.
function streams(services) {
  const found = {};
  const seen = new Set();
  let frontier = Object.keys(services)
    .filter((name) => name !== 'effects')
    .sort()
    .map((name) => [name, services[name]]);
  for (let depth = 0; depth < 8 && frontier.length; depth += 1) {
    const next = [];
    for (const [path, value] of frontier) {
      if (!value || typeof value !== 'object' || seen.has(value)) continue;
      seen.add(value);
      if (value.nodeType || value === globalThis) continue;
      if (value instanceof RandomService) {
        found[path] = `${value.seed >>> 0}/${value._state >>> 0}`;
        continue;
      }
      const entries =
        value instanceof Map
          ? [...value.entries()].map(([k, v]) => [String(k), v])
          : Object.keys(value).map((k) => [k, value[k]]);
      for (const [k, v] of entries) {
        if (!v || typeof v !== 'object' || v === services.effects) continue;
        const label = v instanceof BaseEnemy ? `[${v.type}#${v.id}]` : `.${k}`;
        next.push([`${path}${label}`, v]);
      }
    }
    frontier = next;
  }
  return found;
}

function digest(game) {
  const field = [];
  game.services.enemies.forEachActiveEnemy((enemy) => {
    field.push(`${enemy.type}#${enemy.id}:${enemy.x},${enemy.y}`);
  });
  return {
    ...game.snapshot(),
    health: game.services.player.health,
    field,
    streams: streams(game.services),
  };
}

// The kinds of enemy on the field, asteroids aside.
const kinds = (state) =>
  new Set(
    state.field
      .map((entry) => entry.split('#')[0])
      .filter((type) => type !== 'asteroid')
  );

/**
 * Plays the run with SEED in `game` (whatever it played before), saves it,
 * and plays the file in a fresh game. Returns both ends.
 */
function runAndReplay(game, { start = NORMAL, deathAt } = {}) {
  pin(game, SEED);
  game.session.startNewRun({ source: 'test', ...start });
  const act = script({ deathAt });
  play(game, { steps: STEPS, act, live: true });
  const text = serialize(game.session.replayRecorder.toJSON());
  const played = digest(game);

  // As app.js boots a replay: on the recording's seed.
  const recording = parseRecording(text);
  const replay = newGame();
  pin(replay, recording.seed);
  replay.controller.arm(recording);
  replay.session.startNewRun({ source: 'start-game-btn' });
  play(replay, { steps: STEPS, act, frameMs: 45 });
  return { played, replayed: digest(replay), recording };
}

// What a page plays before the run: another seed and mode for a while.
function playBefore(game, seed, start) {
  pin(game, seed);
  game.session.startNewRun({ source: 'test', ...start });
  play(game, { steps: 400, act: script(), live: true });
}

describe('a run does not depend on what the page played before it', () => {
  let first;
  // (a) The page's first run: the reference.
  beforeEach(() => {
    first ??= runAndReplay(newGame());
  });

  it('a first run reaches its late layer, new kinds of enemy on it, and replays to the same end', () => {
    expect(kinds(first.played).size).toBeGreaterThan(0);
    expect(first.replayed).toEqual(first.played);
  });

  it('the same run as a page’s second, after a Boss Rush on another seed', () => {
    const game = newGame();
    playBefore(game, 999, { bossRush: true });
    const { played, replayed } = runAndReplay(game);
    expect(played).toEqual(first.played);
    expect(replayed).toEqual(first.played);
  });

  it('the same run as a page’s third, after a Boss Rush and a Daily Field', () => {
    const game = newGame();
    playBefore(game, 999, { bossRush: true });
    playBefore(game, 31, { daily: true });
    const { played, replayed } = runAndReplay(game);
    expect(played).toEqual(first.played);
    expect(replayed).toEqual(first.played);
  });

  it('the same run after a quit to the menu', () => {
    const game = newGame();
    playBefore(game, 999, { bossRush: true });
    game.session.exitToMenu({ source: 'test' });
    vi.advanceTimersByTime(5000);
    const { played, replayed } = runAndReplay(game);
    expect(played).toEqual(first.played);
    expect(replayed).toEqual(first.played);
  });

  it('a Retry’s new attempt, as a page’s first run and as its second, and its replay', () => {
    const fresh = runAndReplay(newGame(), { deathAt: 400 });
    const game = newGame();
    playBefore(game, 999, { bossRush: true });
    const later = runAndReplay(game, { deathAt: 400 });
    expect(fresh.recording.events).toEqual([[401, 'retry']]);
    expect(fresh.replayed).toEqual(fresh.played);
    expect(later.played).toEqual(fresh.played);
    expect(later.replayed).toEqual(fresh.played);
  });

  it('a carried sector run and its replay', () => {
    const game = newGame();
    playBefore(game, 999, { bossRush: true });
    playBefore(game, 77, { ...NORMAL, sector: 'debris-wake' });
    const carried = runAndReplay(game, {
      start: { sector: 'salvage-lanes', carry: true },
    });
    expect(carried.recording.build).not.toBeNull();
    expect(kinds(carried.played).size).toBeGreaterThan(0);
    expect(carried.replayed).toEqual(carried.played);
  });
});
