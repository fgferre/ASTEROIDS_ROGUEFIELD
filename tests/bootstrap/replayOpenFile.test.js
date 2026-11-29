import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { GamePools } from '../../src/core/GamePools.js';
import { createHeadlessGame } from '../__helpers__/headlessGame.js';
import { installDomStubs, keyEvent } from '../__helpers__/domStubs.js';
import { REPLAY_VERSION } from '../../src/core/replay.js';
import {
  REPLAY_MAX_BYTES,
  fetchRecording,
  openedReplayText,
  parseRecording,
  readRecordingFile,
} from '../../src/bootstrap/replaySession.js';
import { downloadJSON } from '../../src/utils/PerformanceMonitor.js';
import {
  OPEN_NOTICE_MS,
  openReplayFile,
  saveRunReplay,
} from '../../src/modules/ui/replayActions.js';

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

// The page a link or a file opens on: same origin, its own sessionStorage.
function stubPage(search = '') {
  const stored = new Map();
  const page = {
    location: {
      href: `http://localhost/${search}`,
      origin: 'http://localhost',
      search,
      assign: vi.fn(),
    },
    sessionStorage: {
      getItem: (key) => stored.get(key) ?? null,
      setItem: (key, value) => stored.set(key, String(value)),
    },
    addEventListener() {},
  };
  vi.stubGlobal('window', page);
  return page;
}

describe('a replay file', () => {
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

  it('saved from a run reads back as the link reads it, and replays to the same end', async () => {
    const live = recordShortRun();
    // Before the replay's game: a new game releases the pools.
    const recorded = live.snapshot();
    expect(saveRunReplay(live.session)).toBe(true);
    const [[name, json]] = downloadJSON.mock.calls;
    expect(name).toMatch(
      /^asteroid-roguefield-normal-\d{4}-\d{2}-\d{2}-\d{4}\.json$/
    );

    const { recording } = await readRecordingFile(new File([json], name));
    expect(recording.steps).toBe(STEPS);
    expect(replay(recording)).toEqual(recorded);

    stubPage();
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response(json, { status: 200 }))
    );
    expect(await fetchRecording('/replays/run.json')).toEqual(recording);
  });

  it('is refused unread past the size limit', async () => {
    const file = { size: REPLAY_MAX_BYTES + 1, text: vi.fn() };
    await expect(readRecordingFile(file)).rejects.toThrow('too large');
    expect(file.text).not.toHaveBeenCalled();
  });

  it('opens through the link path: kept for this tab, the page booted on ?replay=', async () => {
    const live = recordShortRun();
    saveRunReplay(live.session);
    const [[name, json]] = downloadJSON.mock.calls;
    const page = stubPage('?desktop=force');

    expect(await openReplayFile(new File([json], name))).toBe(true);
    expect(page.location.assign).toHaveBeenCalledWith(
      'http://localhost/?desktop=force&replay='
    );

    page.location.search = '?desktop=force&replay=';
    expect(parseRecording(openedReplayText())).toEqual(parseRecording(json));
  });

  it('is no part of any other boot, and a lost one fails as a bad link does', () => {
    stubPage('?replay=/replays/run.json');
    expect(openedReplayText()).toBeNull();
    stubPage('');
    expect(openedReplayText()).toBeNull();
    stubPage('?replay=');
    expect(openedReplayText()).toBe('');
    expect(() => parseRecording('')).toThrow();
  });
});

describe('a replay file that does not open', () => {
  let shown;
  let page;

  beforeEach(() => {
    vi.useFakeTimers();
    shown = [];
    page = stubPage();
    vi.stubGlobal('document', {
      createElement: () => ({
        style: {},
        remove() {
          shown.splice(shown.indexOf(this), 1);
        },
      }),
      body: { appendChild: (el) => shown.push(el) },
    });
    vi.spyOn(console, 'warn').mockImplementation(() => {});
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  const open = async (file) => {
    expect(await openReplayFile(file)).toBe(false);
    expect(page.location.assign).not.toHaveBeenCalled();
    return shown.map((el) => el.textContent);
  };
  const recordingOf = (version) =>
    JSON.stringify({ version, steps: 0, inputs: [] });

  it('says a file that is not a replay could not be loaded', async () => {
    expect(await open(new File(['{"name":"photo"}'], 'x.json'))).toEqual([
      "This replay couldn't be loaded.",
    ]);
    expect(await open(new File(['not json'], 'x.json'))).toHaveLength(2);
  });

  it('says one too large could not be loaded', async () => {
    const file = { size: REPLAY_MAX_BYTES + 1, text: vi.fn() };
    expect(await open(file)).toEqual(["This replay couldn't be loaded."]);
  });

  it('names an older or a newer version of the game', async () => {
    expect(
      await open(new File([recordingOf(REPLAY_VERSION - 1)], 'old.json'))
    ).toEqual([
      "This replay was made with an older version of the game and can't be played.",
    ]);
    shown.length = 0;
    expect(
      await open(new File([recordingOf(REPLAY_VERSION + 1)], 'new.json'))
    ).toEqual(['This replay is from a newer version of the game.']);
  });

  it('leaves the menu as it was, the notice gone on its own for a pad', async () => {
    await open(new File(['{}'], 'x.json'));
    expect(shown).toHaveLength(1);
    vi.advanceTimersByTime(OPEN_NOTICE_MS);
    expect(shown).toEqual([]);
  });
});
