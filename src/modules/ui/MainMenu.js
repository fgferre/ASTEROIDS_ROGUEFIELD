// src/modules/ui/MainMenu.js
//
// The main menu in three steps (Felipe's pick C, 28/11, the card menu-funil):
// 1, the main menu: Quick Launch (the last launch again, in one press: what
// it flies is on it, ui/quickLaunch.js), Play, the Hangar, Codex & Log and
// Settings, the corner links; 2, the Destination: the mode tabs, the Ring
// and its sectors (ui/CampaignMap.js), only that mode's record; 3, the
// Flight deck: hull, difficulty, Seal and Flight School (ui/flightDeck.js)
// and Launch. Enter or the pad's A goes on, Esc or B goes back one step (the
// menu's row in services/session/runHolds.js says it for the pad; from step 1
// the name's way back to the title, as before: menu/loadingScreen.js). A
// line under each step says what the pointed control does. Also the hover
// sound for every menu button on any screen.

import { getActiveSlot, isProgressHeld } from '../../core/storage.js';
import { runModeFor } from '../../core/runMode.js';
import { isBossRushUnlocked, loadRecords } from '../../services/runRecords.js';
import { install, onInstallable } from '../../bootstrap/installPrompt.js';
import { inputLayers } from '../input/inputLayers.js';
import { FlightDeck } from './flightDeck.js';
import {
  codexCountText,
  modeRecordItems,
  modeRecordMarkup,
} from './menuStatus.js';
import {
  destinationText,
  loadLastLaunch,
  loadoutText,
  menuMode,
  menuModeOfRun,
  resolveQuickLaunch,
  saveLastLaunch,
} from './quickLaunch.js';

// Back one step from each; the Seal and Flight School sheets are over the deck.
const BACK = { dest: 'home', deck: 'dest', seal: 'deck', school: 'deck' };
const SHEETS = ['seal', 'school'];
const ARROWS = {
  ArrowUp: 'up',
  ArrowDown: 'down',
  ArrowLeft: 'left',
  ArrowRight: 'right',
};
const TAB_KEYS = { q: -1, Q: -1, PageUp: -1, e: 1, E: 1, PageDown: 1 };
// A Launch (Quick Launch, the deck's) takes no press this soon after its
// step shows or the menu opens from the title: the Enter, A or tap that
// went through the pilots or the step before must not also start a run.
const STEP_LOCKOUT_MS = 400;
// Step 1's words: a pilot who has never flown (no launch kept, no run in
// the records) is offered the campaign; from the first run on, the last
// choice again.
export const HOME_TEXTS = Object.freeze({
  first: {
    name: 'Start Campaign',
    hint: "Fly the campaign's next sector, in one press.",
    aside: 'Choose your run ›',
    line: 'Enter or Ⓐ starts the campaign; Play to choose.',
  },
  again: {
    name: 'Quick Launch',
    hint: 'Fly your last choice again, in one press.',
    aside: 'Change something ›',
    line: 'Enter or Ⓐ flies the last choice again; Play to change it.',
  },
});

export class MainMenu {
  /**
   * `refs`: the menu's nodes (ui/domRefs.js `menu`); `deckRefs`: the Flight
   * deck's (`deck`).
   * `settings`: the settings service (the hull and the preset chosen).
   * `emit(name, payload)`: sends ui-hover and the hovered hull.
   * `hangar()`, `codex()`, `achievements()`, `difficulty()`: the services
   * (Salvage, Pressure, Seal and Flight School; the counts; today's Daily).
   * `campaignMap()`: the Destination's Ring (ui/CampaignMap.js).
   * `moveFocus(root, direction)`: the arrow keys move the focus as the pad
   * does (ui/gamepadNav.js).
   */
  constructor({
    refs,
    deckRefs,
    settings,
    emit,
    hangar,
    codex,
    achievements,
    difficulty,
    campaignMap,
    moveFocus,
  }) {
    this.refs = refs;
    this.emit = emit;
    this.hangar = hangar;
    this.codex = codex;
    this.achievements = achievements;
    this.difficulty = difficulty;
    this.campaignMap = campaignMap;
    this.moveFocus = moveFocus;
    this.deck = new FlightDeck({
      refs: deckRefs,
      settings,
      hangar,
      emit,
      mode: () => this.prepTab,
    });
    this.deckRefs = deckRefs;
    // The step shown: 'home', 'dest', 'deck', or a sheet over the deck.
    this.step = 'home';
    // The mode tab shown on the Destination.
    this.prepTab = 'campaign';
    // What Quick Launch flies now (quickLaunch.js resolveQuickLaunch).
    this.quick = null;
    this.refreshFrame = null;
    // When the menu last came out from under the title (performance.now()).
    this.steppedAt = -Infinity;
    this._lastHoverTarget = null;
  }

  /** The step's own section ('deck' for a sheet over it). */
  section(step = this.step) {
    const name = SHEETS.includes(step) ? 'deck' : step;
    return this.refs.nav.querySelector(`[data-menu-step="${name}"]`);
  }

  /** Where the focus moves now: the sheet when one is open, else the step. */
  focusRoot() {
    return SHEETS.includes(this.step) ? this.deckRefs.sheet : this.section();
  }

  /** The step's forward control: Quick Launch, Next or the mode's Launch. */
  primary() {
    return (
      [...this.section().querySelectorAll('[data-menu-primary]')].find(
        (button) =>
          !button.disabled &&
          button.checkVisibility({ visibilityProperty: true })
      ) ?? null
    );
  }

  /** A window under 501 px tall (a phone held sideways: menuTouch.css), with
   * no band to spare for the pad's strip. */
  shortWindow() {
    return window.matchMedia('(max-height: 500px)').matches;
  }

  /** The menu is on screen and its own (not gated, not covered by a run). */
  visible() {
    const { screen } = this.refs;
    return (
      !screen.inert &&
      !screen.classList.contains('hidden') &&
      !screen.classList.contains('menu-screen--gated')
    );
  }

  /** Shows `step`; `focus`: its forward control takes the focus. */
  goTo(step, { focus = true } = {}) {
    const { nav } = this.refs;
    const shown = SHEETS.includes(step) ? 'deck' : step;
    nav.querySelectorAll('[data-menu-step]').forEach((section) => {
      section.hidden = section.dataset.menuStep !== shown;
    });
    nav.dataset.step = shown;
    this.step = step;
    this.steppedAt = performance.now();
    this.refresh();
    const sheet = SHEETS.includes(step) ? step : null;
    // Under a sheet the deck is out of reach of the focus and the pointer.
    nav.querySelector('.menu-deck__panel').inert = Boolean(sheet);
    this.deck.showSheet(sheet);
    if (focus && !sheet) this.primary()?.focus({ preventScroll: true });
    this.showHint();
  }

  /** Esc, B or a Back button: one step back (none from the first). */
  back() {
    const from = this.step;
    const to = BACK[from];
    if (!to) return;
    this.goTo(to, { focus: !SHEETS.includes(from) });
    // Back from a sheet: on the picker that opened it.
    if (SHEETS.includes(from)) {
      this.deckRefs[from === 'seal' ? 'sealBtn' : 'schoolBtn'].focus({
        preventScroll: true,
      });
    }
  }

  /** Shows one mode's panel and Launch (CSS keys on `data-active-tab`). */
  setPrepTab(tab) {
    const { nav, tabs } = this.refs;
    this.prepTab = tab;
    nav.dataset.activeTab = tab;
    tabs.querySelectorAll('[data-prep-tab]').forEach((button) => {
      const active = button.dataset.prepTab === tab;
      button.setAttribute('aria-selected', String(active));
      if (active) button.setAttribute('aria-current', 'true');
      else button.removeAttribute('aria-current');
    });
    this.refreshDest();
    // what its launch shows is made ready first (Renderer3D)
    this.emit('mode-picked', { mode: tab });
  }

  /** LB/RB, Q/E: the previous or next mode shown; its tab button. */
  cyclePrepTab(step) {
    const buttons = [...this.refs.tabs.querySelectorAll('[data-prep-tab]')];
    const index = buttons.findIndex(
      (button) => button.dataset.prepTab === this.prepTab
    );
    const next = buttons[(index + step + buttons.length) % buttons.length];
    this.setPrepTab(next.dataset.prepTab);
    return next;
  }

  /** Every step's numbers and lines, drawn again. */
  refresh() {
    this.refreshHome();
    this.refreshDest();
    this.deck.render();
  }

  /** A refresh on the next frame (several changes in one go draw once). */
  requestRefresh() {
    if (this.refreshFrame !== null) return;
    this.refreshFrame = requestAnimationFrame(() => {
      this.refreshFrame = null;
      this.refresh();
    });
  }

  /** Step 1: the pilot, the Quick Launch card, the Salvage, the counts. */
  refreshHome() {
    const { refs } = this;
    const hangar = this.hangar();
    const records = loadRecords();
    refs.pilotName.textContent = `Pilot ${getActiveSlot()}`;
    refs.salvage.textContent = `${hangar.salvage} Salvage`;
    refs.codexCount.textContent = codexCountText(
      this.codex().getEntries(),
      this.achievements().getEntries()
    );
    const saved = loadLastLaunch();
    // Never flown: no launch kept and no run in the records.
    const words = HOME_TEXTS[saved || records.runs > 0 ? 'again' : 'first'];
    refs.quickBtn.querySelector('.menu-quick__name').textContent = words.name;
    refs.quickBtn.dataset.hint = words.hint;
    refs.playBtn.querySelector('.menu-entry__aside').textContent = words.aside;
    this.section('home').querySelector('.menu-hint').dataset.default =
      words.line;
    const quick = this.resolveQuick(saved, records);
    this.quick = quick;
    const { forcedDifficulty } = runModeFor({ daily: quick.mode === 'daily' });
    refs.quickDest.textContent = destinationText(quick, records);
    refs.quickLoadout.textContent = loadoutText(
      quick,
      hangar,
      forcedDifficulty
    );
    refs.quickNote.textContent = quick.notes.join(' · ');
    refs.quickNote.hidden = quick.notes.length === 0;
    // The Launch it repeats (services/session/menuButtons.js reads these).
    refs.quickBtn.dataset.source = menuMode(quick.mode).button;
    refs.quickBtn.dataset.sector = quick.sector ?? '';
  }

  /** What Quick Launch flies now (quickLaunch.js resolveQuickLaunch). */
  resolveQuick(saved = loadLastLaunch(), records = loadRecords()) {
    return resolveQuickLaunch(saved, {
      records,
      hangar: this.hangar(),
      hull: this.deck.hullSetting(),
      preset: this.deck.preset(),
      today: this.difficulty().todayKey(),
    });
  }

  /** The destination chosen on step 2, as Quick Launch's card names one. */
  selection() {
    return {
      mode: this.prepTab,
      sector:
        this.prepTab === 'campaign' ? this.campaignMap().selectedId : null,
      date: this.difficulty().todayKey(),
    };
  }

  /** Step 2: each mode's record, Boss Rush's lock, Next and its line; the
   * deck's destination line. */
  refreshDest() {
    const { refs, deckRefs } = this;
    const records = loadRecords();
    const daily = this.difficulty().getDailyRecord();
    refs.nav.querySelectorAll('[data-record]').forEach((record) => {
      record.innerHTML = modeRecordMarkup(
        modeRecordItems(record.dataset.record, { records, daily })
      );
    });
    const rushLocked = !isBossRushUnlocked(records);
    refs.bossRushBtn.disabled = rushLocked;
    refs.bossRushLock.classList.toggle('hidden', !rushLocked);
    const row = this.campaignMap().selectedRow();
    if (!row) return;
    const nextBtn = this.campaignMap().refs.nextBtn;
    nextBtn.disabled =
      this.prepTab === 'campaign'
        ? row.state === 'locked'
        : this.prepTab === 'bossrush' && rushLocked;
    const where = destinationText(this.selection(), records);
    refs.nextWhat.textContent = where;
    deckRefs.dest.textContent = where;
    deckRefs.campaignLaunch.dataset.sector = row.id;
  }

  /** CampaignMap: a sector row was selected. */
  sectorSelected() {
    this.refreshDest();
  }

  /**
   * The menu is shown (at boot, back from a run): step 1, Quick Launch
   * drawn from the pilot's last launch, the Destination opened on it.
   */
  menuShown() {
    this.refreshHome();
    this.campaignMap().render(this.quick.sector ?? undefined);
    this.setPrepTab(this.quick.mode);
    this.goTo('home', { focus: false });
  }

  /**
   * 'game-started': a run that keeps progress (not a replay, not a demo) is
   * the pilot's last launch, kept with the pilot.
   */
  noteRunStart({ mode, replay } = {}) {
    if (replay || isProgressHeld() || !mode) return;
    saveLastLaunch({
      mode: menuModeOfRun(mode),
      sector: mode.sector?.id ?? null,
    });
  }

  /** 'run-won': the sector of the last launch was won (Quick Launch goes
   * on to the next one open). */
  noteRunWon(sector) {
    const saved = loadLastLaunch();
    if (!sector || saved?.sector !== sector || isProgressHeld()) return;
    saveLastLaunch({ ...saved, won: true });
  }

  /** The line under the step: what the pointed control does, else what
   * the focused one does, else the step's own line. */
  showHint(target = null) {
    const line = this.section().querySelector('.menu-hint');
    if (!line) return;
    const focused = document.activeElement;
    const pointed =
      target?.closest?.('[data-hint]') ??
      (this.section().contains(focused)
        ? focused.closest('[data-hint]')
        : null);
    line.textContent = pointed?.dataset.hint ?? line.dataset.default;
  }

  bindHints() {
    const { nav } = this.refs;
    nav.addEventListener('pointerover', (event) => this.showHint(event.target));
    nav.addEventListener('pointerleave', () => this.showHint());
    nav.addEventListener('focusin', (event) => this.showHint(event.target));
    nav.addEventListener('focusout', () =>
      queueMicrotask(() => this.showHint())
    );
  }

  bindSteps() {
    const { refs, deckRefs } = this;
    refs.tabs.addEventListener('click', (event) => {
      const tab = event.target.closest('[data-prep-tab]');
      if (tab) this.setPrepTab(tab.dataset.prepTab);
    });
    refs.playBtn.addEventListener('click', () => this.goTo('dest'));
    this.campaignMap().refs.nextBtn.addEventListener('click', () =>
      this.goTo('deck')
    );
    refs.nav.addEventListener('click', (event) => {
      if (event.target.closest('[data-menu-back]')) this.back();
      // A tap beside the sheet closes it.
      if (event.target === deckRefs.sheet) this.back();
    });
    [
      ['seal', deckRefs.sealBtn],
      ['school', deckRefs.schoolBtn],
    ].forEach(([kind, button]) =>
      button.addEventListener('click', () => {
        if (this.deck.canOpen(kind)) this.goTo(kind);
      })
    );
    this.deck.bind({ onSchool: () => this.back() });
    // Before the page's run buttons hear them (services/session/menuButtons.js).
    [refs.quickBtn, ...refs.nav.querySelectorAll('.prep-launch__btn')].forEach(
      (button) =>
        button.addEventListener('click', (event) => {
          if (performance.now() - this.steppedAt < STEP_LOCKOUT_MS) {
            event.stopPropagation();
          }
        })
    );
    // The idle menu goes back to the title (menu/loadingScreen.js): it
    // comes back on step 1.
    let gated = refs.screen.classList.contains('menu-screen--gated');
    new MutationObserver(() => {
      const now = refs.screen.classList.contains('menu-screen--gated');
      if (now && !gated) this.goTo('home', { focus: false });
      if (gated && !now) this.steppedAt = performance.now();
      gated = now;
    }).observe(refs.screen, { attributes: true, attributeFilter: ['class'] });
  }

  /**
   * The menu's own keys (input/inputLayers.js), heard with no screen over
   * it, after the Ring's arrows: Esc one step back (from step 1 the title
   * takes it: loadingScreen.js), Enter with nothing focused goes on, Q and E
   * change the mode on step 2, the arrows move the focus.
   */
  bindKeys() {
    inputLayers.addBase((event) => {
      if (!this.visible() || event.ctrlKey || event.metaKey || event.altKey) {
        return;
      }
      const { key } = event;
      // A held Enter or Space presses nothing more on the menu.
      if ((key === 'Enter' || key === ' ') && event.repeat) {
        event.preventDefault();
        return;
      }
      if (key === 'Escape') {
        if (event.repeat || !BACK[this.step]) return;
        event.preventDefault();
        this.back();
        return;
      }
      if (event.defaultPrevented) return;
      if (key === 'Enter') {
        if (this.focusRoot().contains(document.activeElement)) return;
        event.preventDefault();
        this.primary()?.click();
      } else if (this.step === 'dest' && key in TAB_KEYS) {
        event.preventDefault();
        this.cyclePrepTab(TAB_KEYS[key]);
      } else if (key in ARROWS) {
        event.preventDefault();
        this.moveFocus(this.focusRoot(), ARROWS[key]);
      }
    });
  }

  /** Install, in the corner, while the browser offers it (Felipe's pick A). */
  bindInstallButton() {
    const button = this.refs.nav?.querySelector('#menu-install-btn');
    if (!button) return;
    onInstallable((available) => {
      button.hidden = !available;
    });
    button.addEventListener('click', () => void install());
  }

  bindMainMenuControls() {
    this.bindInstallButton();
    this.bindSteps();
    this.bindHints();
    this.bindKeys();
    this.setPrepTab(this.prepTab);
    // Generic UI Hover Sound Delegation
    // Listens for all menu buttons and interactive elements
    if (typeof document !== 'undefined') {
      document.addEventListener(
        'mouseover',
        (event) => {
          // Check for common button classes or interactive elements
          const target = event.target.closest(
            '#menu-prep button, .menu-screen__button, .btn, .settings-tab-button, [role="button"]'
          );

          // Debounce/Check if it's a new hover target to avoid spam
          if (target && target !== this._lastHoverTarget) {
            this._lastHoverTarget = target;

            // Determine source based on context
            let source = 'ui';
            if (target.closest('#main-menu')) source = 'main-menu';
            else if (target.closest('#pause-screen')) source = 'pause-menu';
            else if (target.closest('#settings-screen'))
              source = 'settings-menu';
            else if (target.closest('#gameover-screen'))
              source = 'gameover-menu';
            else if (target.closest('#victory-screen')) source = 'victory-menu';
            else if (target.closest('#levelup-screen')) source = 'levelup-menu';

            this.emit('ui-hover', {
              source,
              button: target.id || target.className || 'unknown',
            });
          }
        },
        { passive: true }
      );

      // Reset last hover target when mouse leaves
      document.addEventListener(
        'mouseout',
        (event) => {
          if (event.target === this._lastHoverTarget) {
            this._lastHoverTarget = null;
          }
        },
        { passive: true }
      );
    }
  }
}
