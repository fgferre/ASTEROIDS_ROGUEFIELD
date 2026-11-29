// src/modules/ui/replayActions.js
//
// The run's replay as a file the player keeps: Save replay on the death, the
// victory and the pause screens downloads the run's recording (the dev F9
// calls the same saveRunReplay), and the menu's Open replay (or a file
// dropped on the menu) plays one through the `?replay=` link's own checks
// and boot (bootstrap/replaySession.js). The file is read in the page and
// nothing is uploaded.

import { serialize } from '../../core/replay.js';
import { downloadJSON } from '../../utils/PerformanceMonitor.js';
import {
  playOpenedReplay,
  readRecordingFile,
  showReplayNotice,
} from '../../bootstrap/replaySession.js';

/** How long the button says Saved, and a refused file's notice stays (ms). */
export const SAVED_LABEL_MS = 2000;
export const OPEN_NOTICE_MS = 6000;

export const SAVE_LABEL = 'Save replay';
export const SAVED_LABEL = 'Saved';

const SAVE_BUTTON_IDS = [
  'gameover-save-replay-btn',
  'victory-save-replay-btn',
  'pause-save-replay-btn',
];

const pad = (value) => String(value).padStart(2, '0');

/** 'asteroid-roguefield-daily-2026-11-28-2314.json' (the local time `at`). */
export function replayFileName(recording, at = new Date()) {
  const day = `${at.getFullYear()}-${pad(at.getMonth() + 1)}-${pad(at.getDate())}`;
  const time = `${pad(at.getHours())}${pad(at.getMinutes())}`;
  // The recording's mode (core/replay.js REPLAY_MODES), in kebab case.
  const mode = recording.mode.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`);
  return `asteroid-roguefield-${mode}-${day}-${time}.json`;
}

/**
 * Downloads the run's recording so far (src/bootstrap/replaySession.js keeps
 * it on the session); false when the run has none.
 */
export function saveRunReplay(session) {
  const recording = session.replayRecorder?.toJSON();
  if (!recording) return false;
  downloadJSON(replayFileName(recording), serialize(recording));
  return true;
}

/**
 * Whether Save replay is offered: the run has a recording that plays back
 * (none after a Retry, in a sector run that carried its build, past the
 * victory into the Deep Field, or before the first step), and it is the
 * player's own (not a replay being watched, nor a `?content=` scene's
 * demo run).
 */
export function canSaveReplay(session, difficulty) {
  return (
    Boolean(session.replayRecorder?.steps) &&
    !difficulty.replayRun &&
    !difficulty.demo
  );
}

/**
 * Reads a replay file and, when it checks out, boots the page into it;
 * otherwise says why on the menu, which stays as it was.
 */
export async function openReplayFile(file) {
  try {
    const { text } = await readRecordingFile(file);
    playOpenedReplay(text);
    return true;
  } catch (error) {
    console.warn('[replay] Could not open the file:', error);
    // A pad cannot dismiss it with a key or a click: it goes on its own.
    setTimeout(showReplayNotice(error), OPEN_NOTICE_MS);
    return false;
  }
}

// The browser's file picker for one .json file: one input, hidden on the
// page (iOS Safari may not report a pick from a detached one), outside the
// screens, so the pad's focus never lands on it.
let picker = null;
function pickFile(onFile) {
  if (!picker?.isConnected) {
    picker = document.createElement('input');
    picker.type = 'file';
    picker.accept = '.json,application/json';
    picker.hidden = true;
    picker.addEventListener('change', () => {
      const file = picker.files?.[0];
      if (file) onFile(file);
    });
    document.body.appendChild(picker);
  }
  // The same file picked twice is still a change.
  picker.value = '';
  picker.click();
}

/**
 * Wires the buttons (src/index.html): each Save replay shows on its screen
 * only when canSaveReplay, says Saved for a moment once it ran, and starts
 * over at each screen; Open replay and a file dropped on the menu (not on
 * its PRESS START gate) open one.
 */
export function bindReplayActions({ eventBus, session, difficulty }) {
  const saveButtons = SAVE_BUTTON_IDS.map((id) =>
    document.getElementById(id)
  ).filter(Boolean);
  let savedTimer = null;

  const refresh = () => {
    clearTimeout(savedTimer);
    const offered = canSaveReplay(session, difficulty);
    saveButtons.forEach((button) => {
      // A row of its own (the victory screen's) leaves with it.
      const shown = button.closest('[data-replay-row]') ?? button;
      shown.classList.toggle('hidden', !offered);
      button.textContent = SAVE_LABEL;
    });
  };
  ['screen-changed', 'pause-state-changed'].forEach((name) =>
    eventBus.on(name, refresh)
  );
  refresh();

  saveButtons.forEach((button) => {
    button.addEventListener('click', () => {
      if (!canSaveReplay(session, difficulty)) return;
      saveRunReplay(session);
      button.textContent = SAVED_LABEL;
      clearTimeout(savedTimer);
      savedTimer = setTimeout(() => {
        button.textContent = SAVE_LABEL;
      }, SAVED_LABEL_MS);
    });
  });

  document
    .getElementById('menu-open-replay-btn')
    ?.addEventListener('click', () => pickFile(openReplayFile));

  const menu = document.getElementById('menu-screen');
  const carriesFiles = (event) =>
    [...(event.dataTransfer?.types ?? [])].includes('Files');
  menu?.addEventListener('dragover', (event) => {
    if (carriesFiles(event)) event.preventDefault();
  });
  menu?.addEventListener('drop', (event) => {
    const file = event.dataTransfer?.files?.[0];
    if (!file) return;
    // Not a page of its own: the browser would leave the game for the file.
    event.preventDefault();
    if (!menu.classList.contains('menu-screen--gated')) {
      void openReplayFile(file);
    }
  });
}
