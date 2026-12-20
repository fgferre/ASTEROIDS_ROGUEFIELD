// src/modules/ui/screenSwitch.js
//
// Which screen shows (UISystem.showScreen): one screen at a time, or an
// overlay over the run's HUD (the pause, the cards, a chest, the flight
// briefing, the run's end); the session's screen changes followed; and back
// to play once the cards, a chest and a briefing waiting have shown. What
// each screen does on a change is its row in the one table of screens
// (services/session/runHolds.js: overHud, fromSession, hide, close, shown).

import { resolveService } from '../../core/serviceUtils.js';
import { SCREENS, holdersWith } from '../../services/session/runHolds.js';
import { fetchHudEditorOnIntent } from './hudEditorDoor.js';

// The overlays that hold a run over its HUD by being its screen (cards,
// chest, flight briefing), from the table of holds.
const CARD_OVERLAYS = holdersWith('overlay');

/** The session's 'screen-changed': its screen shown, the run's end its way. */
export function handleScreenChanged(ui, payload = {}) {
  const screenName = payload?.screen;
  if (typeof screenName !== 'string' || !screenName.length) {
    return;
  }

  const row = SCREENS[screenName];
  if (row?.fromSession) {
    row.fromSession(ui, payload);
    return;
  }

  if (row?.overHud) {
    ui.showScreen(screenName, {
      overlay: true,
      show: true,
      emitEvent: false,
    });
    return;
  }

  ui.showScreen(screenName, { emitEvent: false });
}

export function showScreen(ui, screenName, options = {}) {
  const { overlay = false, show = true, emitEvent = true } = options;
  try {
    if (overlay) {
      const target = document.getElementById(`${screenName}-screen`);
      if (target) {
        target.classList.toggle('hidden', !show);
      }

      // Keep game-ui visible for pause, card and run end overlays
      if (show && SCREENS[screenName]?.overHud) {
        const gameUI = document.getElementById('game-ui');
        if (gameUI) gameUI.classList.remove('hidden');
      }

      // The session service pauses the game on any non-'playing' screen.
      if (CARD_OVERLAYS.includes(screenName) && show && emitEvent) {
        ui.eventBus?.emit?.('screen-changed', { screen: screenName });
      }
      return;
    }

    // An open Settings stays over the change (a card picked under it would
    // leave it open and unseen); its own close hides it.
    const settings =
      ui.settingsPanel.settingsState.isOpen && ui.domRefs.settings.overlay;
    document.querySelectorAll('.screen').forEach((screen) => {
      if (screen !== settings) screen.classList.add('hidden');
    });

    const gameUI = document.getElementById('game-ui');
    if (gameUI) gameUI.classList.add('hidden');

    if (ui.settingsPanel.isOpenFrom('menu') && screenName !== 'menu') {
      ui.settingsPanel.closeSettingsPanel();
    }

    if (screenName === 'playing' || screenName === 'game') {
      if (gameUI) gameUI.classList.remove('hidden');
    } else {
      const screen = document.getElementById(`${screenName}-screen`);
      if (screen) screen.classList.remove('hidden');
    }

    const rows = Object.entries(SCREENS);
    rows.forEach(([name, { hide }]) => {
      const node = hide && document.getElementById(`${name}-screen`);
      if (node) node.classList.add('hidden');
      if (hide === 'overlay') {
        node?.setAttribute('aria-hidden', 'true');
        document.body?.classList.remove(`is-${name}-open`);
      }
    });
    new Set(rows.map(([, row]) => row.close).filter(Boolean)).forEach((close) =>
      close(ui)
    );

    const row = SCREENS[screenName];
    row?.shown?.(ui);
    // The HUD editor's code is fetched once the menu has shown.
    if (row?.base) fetchHudEditorOnIntent(ui);

    if (emitEvent) {
      ui.eventBus?.emit?.('screen-changed', { screen: screenName });
    }

    // Back in play (the cards closed, a Retry's countdown ended, any way):
    // what holds the run (Settings, the not-saved notice) pauses it now.
    if (screenName === 'playing') {
      resolveService('game-state', ui.dependencies).syncPause();
    }
  } catch (error) {
    console.error('[UISystem] Failed to show screen:', error);
  }
}

/**
 * Back to play; several level-ups at once deal their card choices first,
 * then a chest waiting shows its cards. Nothing is dealt before the run is
 * running: a run's start shows its screen first, and a carried build's owed
 * cards come on the run's own clock, after its 'game-started' (a replay of
 * it, on a page that saw no victory, meets them at the step they were dealt).
 */
export function showGameUI(ui, options = {}) {
  ui.levelUpScreen.resetLevelUpState();
  const running =
    resolveService('game-state', ui.dependencies).getSessionState() ===
    'running';
  if (running && !ui.runWon && !ui.pilotDown) {
    if (resolveService('progression', ui.dependencies).openNextLevelUpOffer())
      return;

    // A level-up overlay stays visible while another overlay is opened.
    if (ui.chestCeremony.queue?.length) {
      ui.showScreen('levelup', {
        overlay: true,
        show: false,
        emitEvent: false,
      });
    }
    if (ui.chestCeremony.openNext()) return;
    if (ui.flightBriefing.openNext()) return;
  }
  ui.showScreen('playing', options);
  ui.tacticalHud.refreshHudFromServices(true);
  ui.tacticalHud.showHeldMilestones();
}
