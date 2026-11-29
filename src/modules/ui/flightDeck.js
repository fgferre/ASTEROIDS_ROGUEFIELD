// src/modules/ui/flightDeck.js
//
// The menu's third step, the Flight deck (Felipe's pick C, 28/11): the hull,
// the difficulty with the Pressure rungs open, the Seal and the Flight
// School card, each chosen right there with the Hangar's own rules and
// functions (HangarService: unlocked hulls, toggleSeal, setStartingCard,
// setPressure); a locked one says why and how to get it. The Seal and the
// Flight School open a sheet over the deck (the menu's `seal` and `school`
// steps, MainMenu). The deck's Launch buttons are in the page; MainMenu
// shows the shown mode's one.

import {
  DEFAULT_DIFFICULTY,
  DIFFICULTY_LABELS,
  difficultyId,
  pressureNumeral,
  pressureRung,
} from '../../data/difficulty.js';
import { getAllShipModels, getShipModelById } from '../../data/shipModels.js';
import { runModeFor } from '../../core/runMode.js';
import {
  cardName,
  hullTraitsMarkup,
  hullUnlockText,
  launchSetupMarkup,
} from './hangar.js';
import {
  chosenDifficulty,
  difficultyChoices,
  schoolCard,
} from './quickLaunch.js';

/** Why a control rung is not owned yet and how to get it (its Hangar item). */
export function rungLockText(item) {
  if (item.lock?.medal) {
    return `🔒 ${item.lock.medal} medal, then ${item.cost} Salvage`;
  }
  if (item.lock?.item) return `🔒 After ${item.lock.item}, in the Hangar`;
  return `🔒 ${item.cost} Salvage in the Hangar`;
}

// The keys of the deck's and the sheet's controls.
const KEYS = [
  'data-menu-hull',
  'data-menu-difficulty',
  'data-hangar-seal',
  'data-hangar-start',
];

/** Fills `container` with `markup` when it changed; the control focused in
 * it keeps the focus in the new markup (the same key). */
function fill(container, markup) {
  if (container.dataset.markup === markup) return;
  const focused = container.contains(document.activeElement)
    ? document.activeElement
    : null;
  const key = focused && KEYS.find((name) => focused.getAttribute(name));
  const value = key && focused.getAttribute(key);
  container.dataset.markup = markup;
  container.innerHTML = markup;
  if (key) {
    container
      .querySelector(`[${key}="${value}"]`)
      ?.focus({ preventScroll: true });
  }
}

/** A picker button's inside: the small line over its value. */
function pickMarkup(small, value, locked) {
  return `<span class="menu-pick__text"><small>${small}</small><span class="menu-pick__value">${value}</span></span>${
    locked ? '' : '<span class="menu-pick__go" aria-hidden="true">›</span>'
  }`;
}

/** The Seal picker: the cards sealed, or how to get a Seal. */
export function sealPick(hangar) {
  const slots = hangar.contractTotal('seals');
  if (slots <= 0) {
    const item = hangar
      .getControlItems()
      .find((entry) => entry.contract?.seals);
    return {
      locked: true,
      markup: pickMarkup('Seal · locked', rungLockText(item), true),
    };
  }
  const sealed = hangar.getSealed().map(cardName);
  return {
    locked: false,
    markup: pickMarkup(
      `Seal ${sealed.length}/${slots} · out of the draw`,
      sealed.length ? sealed.join(', ') : 'Nothing sealed'
    ),
  };
}

/** The Flight School picker: its card, or how to get the Flight School. */
export function schoolPick(hangar) {
  if (!hangar.owned['flight-school']) {
    const item = hangar
      .getControlItems()
      .find((entry) => entry.id === 'flight-school');
    return {
      locked: true,
      markup: pickMarkup('Flight School · locked', rungLockText(item), true),
    };
  }
  const card = schoolCard(hangar);
  return {
    locked: false,
    markup: pickMarkup(
      'Flight School · start with',
      card ? cardName(card) : 'No card'
    ),
  };
}

export class FlightDeck {
  /**
   * `refs`: the deck's nodes (ui/domRefs.js `deck`).
   * `settings`: the settings service (the hull and the preset chosen).
   * `hangar()`: the hangar service. `emit(name, payload)`: the hovered hull
   * (MenuBackgroundSystem previews it, a locked one as its silhouette).
   * `mode()`: the menu mode shown ('campaign', 'daily'...).
   */
  constructor({ refs, settings, hangar, emit, mode }) {
    this.refs = refs;
    this.settings = settings;
    this.hangar = hangar;
    this.emit = emit;
    this.mode = mode;
    this.sheet = null;
  }

  /** The hull the next run flies (the selected one, if unlocked). */
  selectedHull() {
    const id = this.settings.getSetting('gameplay', 'selectedHull');
    return this.hangar().hullFor(getShipModelById(id).id);
  }

  /** The hull chosen in Settings, owned by this pilot or not. */
  hullSetting() {
    return getShipModelById(
      this.settings.getSetting('gameplay', 'selectedHull')
    ).id;
  }

  /** The Settings preset chosen (the one a rung's absence flies). */
  preset() {
    return (
      difficultyId(this.settings.getSetting('gameplay', 'difficulty')) ??
      DEFAULT_DIFFICULTY
    );
  }

  /** The difficulty the pilot has chosen (a rung, else the preset). */
  chosen() {
    return chosenDifficulty(this.preset(), this.hangar().pressure);
  }

  /** Picks `id`, a preset or an open Pressure rung, as the Hangar and
   * Settings would: a rung is the Hangar's, a preset turns the rung off. */
  chooseDifficulty(id) {
    const hangar = this.hangar();
    const rung = pressureRung(id);
    if (rung > 0) {
      hangar.setPressure(rung);
      return;
    }
    if (this.settings.getSetting('gameplay', 'difficulty') !== id) {
      this.settings.setSetting('gameplay', 'difficulty', id, { source: 'ui' });
    }
    if (hangar.pressure.selected > 0) hangar.setPressure(0);
  }

  render() {
    this.renderHulls();
    this.renderDifficulty();
    this.renderPicks();
    if (this.sheet) this.renderSheet();
  }

  renderHulls() {
    const hangar = this.hangar();
    const selected = this.selectedHull();
    const markup = getAllShipModels()
      .map((hull) => {
        const locked = !hangar.isHullUnlocked(hull.id);
        return `<button type="button" class="menu-hull${locked ? ' is-locked' : ''}" data-menu-hull="${hull.id}" aria-pressed="${hull.id === selected}"${
          locked ? ' aria-disabled="true"' : ''
        }>${hull.name}</button>`;
      })
      .join('');
    fill(this.refs.hulls, markup);
    this.showHullLine();
  }

  /** The line under the hulls: `hullId`'s traits (hovered or focused), else
   * the selected hull's and what unlocks each locked one. */
  showHullLine(hullId = null) {
    const hangar = this.hangar();
    if (hullId) {
      const lock = hangar.isHullUnlocked(hullId) ? '' : hullUnlockText(hullId);
      this.refs.hullLine.innerHTML = hullTraitsMarkup(
        getShipModelById(hullId),
        lock
      );
      return;
    }
    const locks = getAllShipModels()
      .filter((hull) => !hangar.isHullUnlocked(hull.id))
      .map((hull) => `${hull.name} ${hullUnlockText(hull.id)}`)
      .join(' · ');
    this.refs.hullLine.innerHTML = hullTraitsMarkup(
      getShipModelById(this.selectedHull()),
      locks
    );
  }

  renderDifficulty() {
    const { difficulty, difficultyLabel, difficultyNote } = this.refs;
    const { pressure } = this.hangar();
    // The Daily Field flies its own preset whatever was chosen.
    const { forcedDifficulty } = runModeFor({ daily: this.mode() === 'daily' });
    const selected = forcedDifficulty ?? this.chosen();
    const markup = difficultyChoices(pressure.open)
      .map((id) => {
        const on = id === selected;
        const rung = pressureRung(id) > 0;
        return `<button type="button" data-menu-difficulty="${id}" class="${rung ? 'is-rung' : ''}" aria-pressed="${on}"${
          forcedDifficulty && !on ? ' disabled' : ''
        }>${DIFFICULTY_LABELS[id]}</button>`;
      })
      .join('');
    fill(difficulty, markup);
    difficultyLabel.textContent =
      pressure.open > 0
        ? `Difficulty · Pressure won: ${pressure.best > 0 ? pressureNumeral(pressure.best) : '—'}`
        : 'Difficulty';
    difficultyNote.textContent = forcedDifficulty
      ? 'Daily Field is always Veteran'
      : `Pilot is gentler. Warden hits harder and pays more Salvage.${
          pressure.open > 0 ? ' Rungs open in the Hangar.' : ''
        }`;
  }

  renderPicks() {
    const hangar = this.hangar();
    [
      [this.refs.sealBtn, sealPick(hangar)],
      [this.refs.schoolBtn, schoolPick(hangar)],
    ].forEach(([button, { locked, markup }]) => {
      button.innerHTML = markup;
      button.classList.toggle('is-locked', locked);
      if (locked) button.setAttribute('aria-disabled', 'true');
      else button.removeAttribute('aria-disabled');
    });
  }

  /** The picker `kind` ('seal' or 'school') can open: it is owned. */
  canOpen(kind) {
    const hangar = this.hangar();
    return kind === 'seal'
      ? hangar.contractTotal('seals') > 0
      : Boolean(hangar.owned['flight-school']);
  }

  /** The sheet over the deck for `kind`, or none (null). */
  showSheet(kind) {
    this.sheet = kind;
    this.refs.sheet.hidden = !kind;
    if (!kind) return;
    this.renderSheet();
    const body = this.refs.sheetBody;
    (
      body.querySelector('[aria-pressed="true"]') ??
      body.querySelector('button:not([disabled])')
    )?.focus({ preventScroll: true });
  }

  renderSheet() {
    const hangar = this.hangar();
    const { sheetTitle, sheetNote, sheetBody } = this.refs;
    const seals = this.sheet === 'seal' ? hangar.contractTotal('seals') : 0;
    sheetTitle.textContent = this.sheet === 'seal' ? 'Seal' : 'Flight School';
    sheetNote.textContent =
      this.sheet === 'seal'
        ? `${seals === 1 ? 'One Seal' : `${seals} Seals`} owned: press a card to seal it out of the draw, press it again to let it back. More Seals are bought in the Hangar.`
        : 'The piloting card you launch with.';
    fill(
      sheetBody,
      launchSetupMarkup({
        sealSlots: seals,
        sealed: hangar.getSealed(),
        openCards: hangar.getOpenCards(),
        flightSchool: this.sheet === 'school',
        schoolCards: hangar.getFlightSchoolCards(),
        startingCard: hangar.startingCard,
      })
    );
  }

  /**
   * The deck's clicks: a hull, a difficulty, a Seal card or a Flight School
   * card (the Hangar's own calls). `onSchool()`: a Flight School card was
   * picked (its sheet closes). Hovering or focusing a hull shows its line
   * and previews it.
   */
  bind({ onSchool }) {
    const { refs } = this;
    refs.hulls.addEventListener('click', (event) => {
      const hull = event.target.closest('[data-menu-hull]');
      if (!hull || hull.getAttribute('aria-disabled') === 'true') return;
      this.settings.setSetting(
        'gameplay',
        'selectedHull',
        hull.dataset.menuHull,
        {
          source: 'ui',
        }
      );
    });
    refs.difficulty.addEventListener('click', (event) => {
      const choice = event.target.closest('[data-menu-difficulty]');
      if (!choice || choice.disabled) return;
      this.chooseDifficulty(choice.dataset.menuDifficulty);
      this.renderDifficulty();
    });
    refs.sheetBody.addEventListener('click', (event) => {
      const hangar = this.hangar();
      const seal = event.target.closest('[data-hangar-seal]');
      if (seal) {
        hangar.toggleSeal(seal.dataset.hangarSeal);
        this.render();
        return;
      }
      const start = event.target.closest('[data-hangar-start]');
      if (start) {
        const id = start.dataset.hangarStart;
        hangar.setStartingCard(id === 'none' ? null : id);
        this.render();
        onSchool();
      }
    });
    const preview = (event) => {
      const hull = event.target.closest?.('[data-menu-hull]');
      if (!hull) return;
      const hullId = hull.dataset.menuHull;
      this.showHullLine(hullId);
      this.emit('hangar-hull-hovered', {
        hullId,
        locked: hull.getAttribute('aria-disabled') === 'true',
      });
    };
    const leave = () => {
      this.showHullLine();
      this.emit('hangar-hull-hovered', { hullId: null });
    };
    refs.hulls.addEventListener('pointerover', preview);
    refs.hulls.addEventListener('focusin', preview);
    refs.hulls.addEventListener('pointerleave', leave);
    refs.hulls.addEventListener('focusout', (event) => {
      if (!refs.hulls.contains(event.relatedTarget)) leave();
    });
  }
}
