// Records every run and plays back `?replay=<url>` recordings, and a file
// the menu's Open replay read (`?replay=` with no link: the text waits in
// this tab's sessionStorage, and the page boots into it as a link's would).
//
// Recording starts when a run starts ('game-started') and stops at death,
// going on from the death's step after a Retry (recorded as a hand-over, as
// is the victory's Continue into the Deep Field, at the step it was pressed
// at); a sector run that carried its build in keeps that build. The
// run's seed, difficulty and Daily Field day come from the difficulty service,
// its mode from the session and its control scheme and Stick Sensitivity (and
// each change of it from the pause) from the player. An armed recording sets
// that service's difficulty and day and the session's start mode and hull
// before its run begins, its control scheme once the run has started, and its
// Stick Sensitivity at each step it feeds; its Hangar setup stands in for the viewer's for the whole run, a
// Retry's restore included, until the session starts the next run. The
// recorder lives on the session
// (`session.replayRecorder`). Input is captured and substituted at
// InputSystem's per-step seam (`setInputSource`); level-up
// picks (and the rerolls/banishes before them) are recorded in order and
// re-applied at the next frame boundary, which is when a player's click lands
// too (the loop stops stepping on level-up). A recorded Retry is pressed as
// soon as the death's screen is up; a recorded Continue before the step it
// was pressed at, its victory screen kept shut. A chest's cards, which wait for
// Continue, go on their own once the last has had its reveal, and the flight
// briefing as soon as it takes Continue; the run is paused under them, so the
// moment they go does not change it.

import {
  REPLAY_VERSION,
  createPlayer,
  createRecorder,
  deserialize,
} from '../core/replay.js';
import { CHEST_REVEAL_MS } from '../data/pickups.js';
import UPGRADE_LIBRARY from '../data/upgrades/index.js';
import { resolveService } from '../core/serviceUtils.js';
import { replayModeOptions } from '../core/runMode.js';
import { debugLog } from '../core/debugLogging.js';

/** `?replay=<url>` value, or null. */
export function getReplayUrl() {
  if (typeof window === 'undefined' || !window.location) {
    return null;
  }
  return new URLSearchParams(window.location.search).get('replay') || null;
}

/**
 * The address's `search` without its `replay` (a link's, or a file's with
 * no link), every other parameter kept; null when it has none.
 */
export function withoutReplay(search) {
  const params = new URLSearchParams(search);
  if (!params.has('replay')) return null;
  params.delete('replay');
  const rest = params.toString();
  return rest ? `?${rest}` : '';
}

/** A replay link that never answers must not hold the game at "Loading the game". */
export const REPLAY_FETCH_TIMEOUT_MS = 10000;

/** A recording is a few hundred KB at most; a body past this is refused. */
export const REPLAY_MAX_BYTES = 5 * 1024 * 1024;

// Same-origin only: a link may not make the page ask another site (which
// would learn who opened it), nor read a local, data or file URL.
function resolveReplayUrl(url) {
  const target = new URL(url, window.location.href);
  if (target.origin !== window.location.origin) {
    throw new Error(`[replay] Links to another site are not allowed`);
  }
  return target.href;
}

async function readCapped(response) {
  const declared = Number(response.headers?.get('content-length'));
  if (declared > REPLAY_MAX_BYTES) {
    throw new Error('[replay] Recording is too large');
  }
  if (!response.body) {
    const text = await response.text();
    if (text.length > REPLAY_MAX_BYTES) {
      throw new Error('[replay] Recording is too large');
    }
    return text;
  }
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let received = 0;
  let text = '';
  for (;;) {
    const { done, value } = await reader.read();
    if (done) return text + decoder.decode();
    received += value.byteLength;
    if (received > REPLAY_MAX_BYTES) {
      await reader.cancel();
      throw new Error('[replay] Recording is too large');
    }
    text += decoder.decode(value, { stream: true });
  }
}

// Each card of the game with its ranks: a carried build holds no other.
const CARD_RANKS = new Map(
  UPGRADE_LIBRARY.map((card) => [card.id, card.levels.length])
);

/** Checks a recording's text, from a link or a file: too large or invalid throws. */
export function parseRecording(text) {
  if (text.length > REPLAY_MAX_BYTES) {
    throw new Error('[replay] Recording is too large');
  }
  return deserialize(text, { cardRanks: CARD_RANKS });
}

/** A replay file the player picked or dropped, read here: nothing is sent. */
export async function readRecordingFile(file) {
  if (file.size > REPLAY_MAX_BYTES) {
    throw new Error('[replay] Recording is too large');
  }
  const text = await file.text();
  return { text, recording: parseRecording(text) };
}

const OPENED_REPLAY_KEY = 'roguefield:opened-replay';

/**
 * Keeps a checked replay file's text for this tab and boots the page into
 * it, through the link's path (`?replay=` with no link: the gate stays down
 * as for a link, and a reload plays it again). Throws when the tab may not
 * keep it (storage blocked or full).
 */
export function playOpenedReplay(text) {
  window.sessionStorage.setItem(OPENED_REPLAY_KEY, text);
  const url = new URL(window.location.href);
  url.searchParams.set('replay', '');
  window.location.assign(url.href);
}

/**
 * The text of the replay file this tab opened, when the page booted into it
 * (`?replay=` with no link): '' if it is gone. Null on any other boot.
 */
export function openedReplayText() {
  if (typeof window === 'undefined' || !window.location) return null;
  const params = new URLSearchParams(window.location.search);
  if (params.get('replay') !== '') return null;
  try {
    return window.sessionStorage.getItem(OPENED_REPLAY_KEY) ?? '';
  } catch {
    return '';
  }
}

export async function fetchRecording(url) {
  const href = resolveReplayUrl(url);
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REPLAY_FETCH_TIMEOUT_MS);
  try {
    const response = await fetch(href, { signal: controller.signal });
    if (!response.ok) {
      throw new Error(`[replay] ${href}: HTTP ${response.status}`);
    }
    return parseRecording(await readCapped(response));
  } finally {
    clearTimeout(timer);
  }
}

/**
 * @param {object} deps
 * @param {() => number} deps.getStep - fixed steps simulated so far (app loop).
 */
export function createReplayController({
  eventBus,
  input,
  session,
  progression,
  ui,
  getStep,
}) {
  let runStartStep = 0;
  let recorder = null;
  let player = null;
  let armedRecording = null;
  // A replay started and not yet left.
  let replayed = false;
  // The replay is left (the menu: the session starts no run of the viewer's
  // before it): the address stops pointing at it, so a reload opens the
  // game, not the replay again; while it plays, a reload still replays it.
  const leaveReplay = () => {
    if (!replayed) return;
    replayed = false;
    // No page (the headless runs): no address.
    if (typeof window === 'undefined') return;
    const { pathname, search, hash } = window.location;
    const rest = withoutReplay(search);
    if (rest === null) return;
    window.history.replaceState(
      window.history.state,
      '',
      `${pathname}${rest}${hash}`
    );
  };
  let pickPending = false;
  // A replay's ship died where its recording holds a Retry.
  let retryDue = false;
  // When a replay's chest cards, all revealed, go (Date.now ms), or null.
  let chestDoneAt = null;
  // The viewer's own Stick Sensitivity while a replay flies the recorded one.
  let viewerStick = null;
  const difficulty = resolveService('difficulty', session.services);
  const playerService = resolveService('player', session.services);
  const hangar = resolveService('hangar', session.services);

  const runStep = () => getStep() - runStartStep;

  const recordSource = (frame) => {
    recorder.record(runStep(), frame);
    return frame;
  };

  const replaySource = () => {
    const step = runStep();
    // The victory's Continue goes before the step it was pressed at, as the
    // player's did (no step runs under the victory screen). Only the effects'
    // clock has run for this step, and nothing of a Continue reaches it.
    const event = player.peekEvent();
    if (event?.type === 'continue' && event.step <= step) {
      player.takeEvent();
      session.runEnd.continueBeyondVictory();
    }
    const frame = player.frameAt(step);
    if (frame) playerService.stickSensitivity = player.stickAt(step);
    if (!frame) {
      // Recording over: hand control back to the devices.
      input.setInputSource(null);
      player = null;
    }
    return frame;
  };

  eventBus.on('game-started', ({ build = null } = {}) => {
    runStartStep = getStep();
    pickPending = false;
    retryDue = false;

    if (armedRecording) {
      player = createPlayer(armedRecording);
      viewerStick ??= playerService.stickSensitivity;
      armedRecording = null;
      replayed = true;
      recorder = null;
      // Someone else's run: nothing of it is the viewer's to save.
      session.replayRecorder = null;
      input.setInputSource(replaySource);
      return;
    }

    player = null;
    if (viewerStick) {
      playerService.stickSensitivity = viewerStick;
      viewerStick = null;
    }
    recorder = createRecorder({
      seed: difficulty.getRunSeed(),
      hull: session.getConfiguredHullId(),
      difficulty: difficulty.getDifficulty(),
      mode: session.mode.replayMode,
      date: difficulty.dateKey,
      sector: session.mode.sector?.id ?? null,
      stick: playerService.stickSensitivity,
      hangar: hangar.getRunSetup(),
      // A sector run that carries the build of the sector before.
      build,
    });
    session.replayRecorder = recorder;
    input.setInputSource(recordSource);
  });

  // A change from the pause: recorded for the run, or kept for the viewer's
  // own next run while a replay flies the recorded one.
  eventBus.on('settings-controls-changed', ({ values } = {}) => {
    const value = values?.stickSensitivity;
    if (!value) return;
    if (recorder) recorder.recordStick(runStep(), value);
    if (viewerStick) viewerStick = value;
  });

  // The run's steps stop at the death: the field plays on under the end
  // screen for as long as the clock keeps it up, and a Retry rewinds all of
  // that to the death. A replay that recorded one waits for it. A death
  // after the victory is not the run's (the session ignores it): the ship
  // comes back with the Continue, and the recording goes on.
  eventBus.on('player-died', () => {
    if (session.getSessionState() === 'victory') return;
    recorder = null;
    input.setInputSource(null);
    if (player?.peekEvent()?.type === 'retry') {
      retryDue = true;
      return;
    }
    player = null;
  });

  // The ship back from its death: the run's steps go on from the death's.
  eventBus.on('screen-changed', ({ screen, source } = {}) => {
    if (screen === 'menu') leaveReplay();
    if (source !== 'retry-complete') return;
    if (player) {
      retryDue = false;
      const event = player.takeEvent();
      runStartStep = getStep() - (event?.step ?? runStep());
      input.setInputSource(replaySource);
      return;
    }
    recorder = session.replayRecorder;
    if (!recorder) return;
    runStartStep = getStep() - recorder.steps;
    recorder.recordEvent(recorder.steps, 'retry');
    input.setInputSource(recordSource);
  });

  // A run won by shots still flying under its death's screen goes on from
  // steps its recording never took: nothing of it is offered.
  eventBus.on('run-continued', () => {
    if (recorder) recorder.recordEvent(runStep(), 'continue');
    else session.replayRecorder = null;
  });

  // "Equip for me" (session/headStart.js): one hand-over, its picks in it.
  let equipping = false;
  eventBus.on('head-start-equip', ({ phase } = {}) => {
    equipping = phase === 'start';
    if (equipping && recorder) recorder.recordEvent(runStep(), 'equip');
  });

  // A pick answers an offer on screen; a chest's cards (collectibles/
  // chests.js) land with none up, and the replayed run grants them itself.
  eventBus.on('upgrade-applied', (payload = {}) => {
    const picked = progression.pendingUpgradeOptions.length > 0;
    if (recorder && payload.upgradeId && picked && !equipping) {
      recorder.recordUpgrade(runStep(), payload.upgradeId);
    }
  });

  eventBus.on('upgrade-rerolled', () => {
    if (recorder) {
      recorder.recordReroll(runStep());
    }
  });

  eventBus.on('upgrade-banished', (payload = {}) => {
    if (recorder && payload.upgradeId) {
      recorder.recordBanish(runStep(), payload.upgradeId);
    }
  });

  eventBus.on('upgrade-held', (payload = {}) => {
    if (recorder && payload.upgradeId) {
      recorder.recordHold(runStep(), payload.upgradeId);
    }
  });

  eventBus.on('upgrade-options-ready', (payload = {}) => {
    if (player && (payload.options || []).length > 0) {
      pickPending = true;
    }
  });

  // The chest's cards on screen (ui/ChestCeremony.js) go a reveal's length
  // after the last one starts its own, as if Continue were pressed.
  const passChestCards = () => {
    const chest = ui.chestCeremony;
    const shown = chest.current;
    if (!shown || shown.revealed < shown.elements.length) {
      chestDoneAt = null;
      return;
    }
    chestDoneAt ??= Date.now() + CHEST_REVEAL_MS;
    if (Date.now() < chestDoneAt) return;
    chestDoneAt = null;
    chest.continue();
  };

  return {
    /** Plays `recording` on the next run start, in its recorded mode. */
    arm(recording) {
      armedRecording = recording;
      difficulty.useReplay(recording);
      hangar.useReplaySetup(recording.hangar);
      session.replayStart = {
        ...replayModeOptions(recording.mode),
        sector: recording.sector ?? null,
        hull: recording.hull,
        build: recording.build ?? null,
      };
    },
    /**
     * Once per frame, before the fixed steps: presses a recorded Retry once
     * the death's screen is up, keeps a recorded Continue's victory screen
     * shut, passes a chest's cards and the flight briefing (as soon as it
     * takes Continue), and applies a pending replay pick after the
     * rerolls/banishes/holds recorded before it.
     */
    tick() {
      if (!player) {
        return;
      }
      // A recorded Continue is pressed at its step (the run's own), not when
      // this victory screen would open on the clock: it does not open.
      if (
        player.peekEvent()?.type === 'continue' &&
        session.getSessionState() === 'victory'
      ) {
        session.runEnd.clearPendingGameOverTransition();
      }
      // The recorded Retry, as soon as the death's screen is up.
      if (retryDue && session.getScreen() === 'gameover') {
        retryDue = false;
        if (!session.retry.requestRetry({ source: 'replay' })) player = null;
        return;
      }
      passChestCards();
      ui.flightBriefing.continue();
      if (!pickPending) {
        return;
      }
      pickPending = false;
      // "Equip for me" on this offer: the rerolls/banishes/holds made on it
      // first, then the head start's picks left, made the same way.
      const event = player.peekEvent();
      const equip = event?.type === 'equip' && event.step <= runStep();
      let entry = player.peekUpgrade();
      while (entry?.action && (!equip || entry.step <= event.step)) {
        player.takeUpgrade();
        const options =
          entry.action === 'reroll'
            ? progression.rerollUpgradeOptions()
            : entry.action === 'hold'
              ? progression.holdUpgrade(entry.upgradeId)
              : progression.banishUpgrade(entry.upgradeId);
        if (options?.length === 0) {
          // Banished the last card: the screen closed with no pick.
          ui.showGameUI();
          return;
        }
        entry = player.peekUpgrade();
      }
      // A pick made by hand before it, on an earlier offer, goes first.
      if (equip && !(entry && entry.step <= event.step)) {
        player.takeEvent();
        session.headStart.equipRest();
        // Its picks dealt their offers unseen, with no pick of the file's.
        pickPending = false;
        ui.showGameUI();
        return;
      }
      entry = player.takeUpgrade();
      if (entry && progression.applyUpgrade(entry.upgradeId)) {
        ui.showGameUI();
      }
    },
  };
}

// Why a replay did not open, from the error deserialize() threw: its
// version, older or newer than this game's; anything else (no version at
// all included) could not be read.
function replayNoticeText(message = '') {
  const version = Number(/version (\d+)/.exec(message)?.[1]);
  if (version < REPLAY_VERSION) {
    return "This replay was made with an older version of the game and can't be played.";
  }
  return version > REPLAY_VERSION
    ? 'This replay is from a newer version of the game.'
    : "This replay couldn't be loaded.";
}

/**
 * Tells the player, on screen, why a replay did not open. It stays until
 * the first key or click (the loading screen outlasts any timer); returns
 * what takes it down sooner.
 */
export function showReplayNotice(error) {
  const notice = document.createElement('div');
  notice.textContent = replayNoticeText(error?.message);
  Object.assign(notice.style, {
    position: 'fixed',
    left: '50%',
    bottom: '32px',
    transform: 'translateX(-50%)',
    zIndex: '10000',
    padding: '10px 16px',
    background: 'rgba(0, 0, 0, 0.8)',
    color: '#eaf2ff',
    font: 'inherit',
    textAlign: 'center',
    pointerEvents: 'none',
  });
  document.body.appendChild(notice);
  const dismiss = () => notice.remove();
  window.addEventListener('keydown', dismiss, { once: true });
  window.addEventListener('pointerdown', dismiss, { once: true });
  return dismiss;
}

/**
 * Clicks the menu start button and waits for the first wave to begin, so a
 * replay (and the dev scenes) runs without manual input. Bounded wait;
 * failures are debug-logged.
 */
export async function startRun(enemiesService) {
  // Clicking before the menu loader finishes lets it re-show the menu over
  // the running game.
  const loadingScreen = document.getElementById('loading-screen');
  for (let i = 0; i < 240 && loadingScreen; i++) {
    if (loadingScreen.classList.contains('hidden')) break;
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
  document.getElementById('start-game-btn')?.click();
  for (let i = 0; i < 80; i++) {
    if (enemiesService?.waveManager?.waveInProgress) return;
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
  debugLog('[replay] Run did not start within 20s');
}
