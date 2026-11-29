import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { GamePools } from '../../src/core/GamePools.js';
import { createHeadlessGame } from '../__helpers__/headlessGame.js';
import { installDomStubs, keyEvent } from '../__helpers__/domStubs.js';
import {
  fetchRecording,
  parseRecording,
  replayFileName,
  saveRunReplay,
} from '../../src/bootstrap/replaySession.js';
import { downloadJSON } from '../../src/utils/PerformanceMonitor.js';

vi.mock('../../src/utils/PerformanceMonitor.js', async (importOriginal) => ({
  ...(await importOriginal()),
  downloadJSON: vi.fn(),
}));

const STEPS = 240; // 4 s at 60 Hz

// Thrust, a turn, a dash: a short run with input that changes.
function recordShortRun() {
  const live = createHeadlessGame();
  live.session.startNewRun({ source: 'test' });
  const input = live.services.input;
  for (let step = 0; step < STEPS; step += 1) {
    if (step === 0) input.onKeyDown(keyEvent('KeyW'));
    if (step === 60) input.onKeyDown(keyEvent('KeyD'));
    if (step === 120) input.onKeyDown(keyEvent('ShiftLeft'));
    if (step === 122) input.onKeyUp(keyEvent('ShiftLeft'));
    if (step === 180) input.onKeyUp(keyEvent('KeyD'));
    const offered = live.takeOfferedUpgrade();
    if (offered) live.services.progression.applyUpgrade(offered);
    live.step();
  }
  return live;
}

function replay(recording) {
  const game = createHeadlessGame();
  game.controller.arm(recording);
  game.session.startNewRun({ source: 'test' });
  for (let step = 0; step < STEPS; step += 1) {
    game.controller.tick();
    game.step();
  }
  return game.snapshot();
}

// The page a link opens on: same origin.
function stubPage() {
  vi.stubGlobal('window', {
    location: { href: 'http://localhost/', origin: 'http://localhost' },
  });
}

describe('a replay file (the dev F9)', () => {
  let restoreDom;

  beforeEach(() => {
    restoreDom = installDomStubs();
    downloadJSON.mockClear();
  });

  afterEach(() => {
    GamePools.releaseAll();
    vi.unstubAllGlobals();
    restoreDom();
  });

  it('saved from a run replays to the same end, and reads back as a link reads it', async () => {
    const live = recordShortRun();
    // Before the replay's game: a new game releases the pools.
    const recorded = live.snapshot();
    expect(saveRunReplay(live.session)).toBe(true);
    const [[name, json]] = downloadJSON.mock.calls;
    expect(name).toMatch(
      /^asteroid-roguefield-normal-\d{4}-\d{2}-\d{2}-\d{4}\.json$/
    );

    const recording = parseRecording(json);
    expect(recording.steps).toBe(STEPS);
    expect(replay(recording)).toEqual(recorded);

    stubPage();
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response(json, { status: 200 }))
    );
    expect(await fetchRecording('/replays/run.json')).toEqual(recording);
  });

  it('names the file by mode, day and time', () => {
    const at = new Date(2026, 10, 28, 9, 5);
    expect(replayFileName({ mode: 'bossRush' }, at)).toBe(
      'asteroid-roguefield-boss-rush-2026-11-28-0905.json'
    );
  });

  it('is not saved from a run with no recording', () => {
    expect(saveRunReplay({ replayRecorder: null })).toBe(false);
    expect(downloadJSON).not.toHaveBeenCalled();
  });
});
