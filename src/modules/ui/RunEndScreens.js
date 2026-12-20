// src/modules/ui/RunEndScreens.js
//
// The two screens that end a run (the owner's mock-ups of 20/10): the
// headline by how far it got, the last transmission, the run as a timeline
// across its layers (ui/runTimeline.js), the build, the best moment, four
// numbers and the salvage, the line that invites the next run and its
// buttons; the death screen ends with the seed and its share link. The
// campaign's last win (ENDING_SECTOR) opens the choice between its endings
// first; the pick plays its ending (ui/runCinematics.js) and the victory
// screen becomes the final card.

import { loadRecords, updateRecords } from '../../services/runRecords.js';
import { ENDING_SECTOR, STORY } from '../../data/story.js';
import { RUN_FINAL_LAYER } from '../../data/constants/gameplay.js';
import { localLayer, nextInChapter, sectorById } from '../../data/sectors.js';
import { SCREEN_INPUT_LOCKOUT_MS } from './LevelUpScreen.js';
import { collectBuild, endBuildMarkup, formatRunTime } from './runRecap.js';
import { salvageLine } from './hangar.js';
import { glyphMarkup } from './upgradeCard.js';
import {
  bestMoment,
  inviteLine,
  killedByLine,
  runHeadline,
  timelineMarkup,
  timelineModel,
} from './runTimeline.js';
import { asArray } from '../upgradeCatalog.js';
import { FIRST_RUN_MODE } from '../../core/runMode.js';
import { EndCredits } from './EndCredits.js';
import { inputLayers } from '../input/inputLayers.js';

const ENDINGS = Object.keys(STORY.ending);

// What each ending settles, in the order its option lists it.
const STAKES = [
  ['ring', 'The Ring'],
  ['archive', 'The archive'],
  ['wake', 'The Wake'],
];

/**
 * The choice's options, side by side: each ending's title and sentence,
 * then what it means for the Ring, the archive and the Wake.
 */
export function endingChoiceMarkup() {
  return ENDINGS.map((id, i) => {
    const { title, choice, stakes } = STORY.ending[id];
    const rows = STAKES.map(
      ([key, label]) =>
        `<span class="ending-stake"><span class="ending-stake__who">${label}</span><span class="ending-stake__what">${stakes[key]}</span></span>`
    ).join('');
    return `<button type="button" id="ending-${id}-btn" class="ending-option ending-option--${id}" data-ending="${id}">
        <kbd data-device="keyboard">${i + 1}</kbd>
        <span class="ending-option__title">${title}</span>
        <span class="ending-option__text">${choice}</span>
        <span class="ending-stakes">${rows}</span>
      </button>`;
  }).join('');
}

/**
 * The run end's numbers from the summary the session hands the screen; a won
 * run's time is the last Warden's fall (the screen opens a while later).
 */
function runNumbers(data, outcome) {
  const wave = typeof data.wave === 'number' ? data.wave : data.wave?.current;
  const timeline = asArray(data.stats?.timeline);
  const last = timeline[timeline.length - 1];
  const end =
    outcome === 'victory' && last?.kind === 'warden'
      ? last.time
      : data.stats?.timeElapsed;
  return {
    layer: Math.max(1, Math.floor(Number(wave) || 1)),
    time: Math.max(0, Math.floor(Number(end) || 0)),
    kills: data.stats?.totalKills ?? data.stats?.kills ?? 0,
    level: data.player?.level ?? data.level ?? '—',
    timeline,
  };
}

export class RunEndScreens {
  /**
   * `refs`: { gameOver: { screen, body, invite, seed, copySeedBtn, retryBtn, restartBtn, quitBtn, hints }, victory: { body, invite, continueBtn, nextBtn, restartBtn, quitBtn, menuBtn, choiceOptions, field } }.
   * A sector run's screens (`data.sector`, runEnd.js) speak of its chapter;
   * what depends on the kind of run asks `data.mode` (src/core/runMode.js).
   * `showScreen(name, options)`: shows the gameover or victory overlay.
   * `progression()`: the progression service (the build), or none.
   * `combat()`: the combat service (the build's weapon).
   * `difficulty()`: the difficulty service (seed label and share link).
   * `hangar()`: the hangar service; its lastAward is the salvage line.
   * `lastTransmission()`: the line shown since the death or the win, or null.
   * `cinematics`: the run's cinematics (playEnding).
   * `cancelQuit()`: disarms the death screen's Quit (PauseScreen asks twice).
   * `watchingReplay()`: the run is a watched replay (the 'game-state'
   * service's `watchingReplay`): its screens never open the choice.
   */
  constructor({
    refs,
    showScreen,
    progression,
    combat,
    difficulty,
    hangar,
    lastTransmission,
    cinematics,
    cancelQuit,
    watchingReplay = () => false,
    announceOverlay = () => {},
  }) {
    this.refs = refs;
    this.showScreen = showScreen;
    this.progression = progression;
    this.combat = combat;
    this.difficulty = difficulty;
    this.hangar = hangar;
    this.lastTransmission = lastTransmission;
    this.cinematics = cinematics;
    this.announceOverlay = announceOverlay;
    this.watchingReplay = watchingReplay;
    this.endCredits = new EndCredits({
      refs: refs.endCredits ?? {},
      showScreen,
      announceVisibility: (isOpen, payload) =>
        announceOverlay('end-credits', isOpen, payload),
    });
    this.lockoutTimer = null;
    this.bestAtStart = 0;
    // The won run's victory payload while the choice is on screen.
    this.choice = null;
    // Each screen, up, on the input layer stack; Enter and Space press the
    // focused button (the browser's), the pad moves and presses in it. The
    // pause key still goes to the game, which ignores it there. On the death
    // screen Escape disarms its Quit; on the choice the keys pick and move.
    this.gameOverLayer = {
      name: 'gameover',
      element: refs.gameOver.screen,
      passes: ['pause'],
      settingsButton: true,
      onKey: (event) => {
        if (event.key === 'Escape') cancelQuit();
        return false;
      },
    };
    this.victoryLayer = {
      name: 'victory',
      element: refs.victory.screen,
      passes: ['pause'],
      settingsButton: true,
    };
    // By touch, the Settings button shows over each end screen.
    this.choiceLayer = {
      name: 'ending',
      element: refs.victory.choiceScreen,
      passes: ['pause'],
      settingsButton: true,
      onKey: (event) => this.handleChoiceKey(event),
    };
  }

  /** A full screen change left the run's end (a new run, a retry's end,
   * the menu). */
  markClosed() {
    [this.gameOverLayer, this.victoryLayer, this.choiceLayer].forEach((layer) =>
      inputLayers.remove(layer)
    );
  }

  // After the lockout the screen's first button takes the focus, unless
  // another screen is over it.
  focusAfterLockout(layer, button) {
    if (!inputLayers.covered(layer)) button?.focus({ preventScroll: true });
  }

  /** A run starts ('game-started'): the best layer it plays against. */
  noteRunStart() {
    this.bestAtStart = loadRecords().bestLayer;
    this.choice = null;
    this.refs.victory.field?.classList.remove('is-ending', 'is-severed');
  }

  // Headline, quote, timeline, build, best moment, numbers and salvage; a
  // `final` ending (STORY.ending's) makes the headline the campaign's final
  // card: its title, and its epitaph for the line under it.
  bodyMarkup(outcome, data, numbers, final = null) {
    const { layer, time, timeline } = numbers;
    const wardens = timeline.filter(({ kind }) => kind === 'warden').length;
    const { mode = FIRST_RUN_MODE } = data;
    const sector = sectorById(data.sector?.id);
    const head = runHeadline({
      outcome,
      layer,
      rush: data.rush ?? null,
      sector,
      firstClear: Boolean(data.sector?.firstClear),
      wardens,
      time,
      // A Boss Rush and a sector run record their clear time (runEnd.js).
      newBest:
        outcome === 'victory' &&
        (mode.writesRushRecord
          ? Boolean(data.rush.newBest)
          : mode.writesSectorRecord
            ? Boolean(data.sector.newBest)
            : this.bestAtStart < RUN_FINAL_LAYER),
    });
    if (final) {
      head.kicker = 'The end';
      head.title = final.title;
      head.line = final.epitaph ?? head.line;
    }
    const lost = this.notSaved();
    // A replay is someone else's run: nothing on its screen compares with or
    // claims anything for the viewer's pilot (badge, best, Salvage, invite).
    const badge =
      head.badge && !lost && !this.watchingReplay()
        ? `<span class="end-badge">${head.badge}</span>`
        : '';
    const of = head.of ? `<small>${head.of}</small>` : '';
    const killer =
      outcome === 'death'
        ? (() => {
            const { lead, name } = killedByLine(data.killedBy);
            return `<p class="end-killer">${lead} <span class="end-killer__who">${name}</span><span class="end-sep">·</span>${formatRunTime(time)}</p>`;
          })()
        : '';
    const transmission = this.lastTransmission();
    const quote = transmission
      ? `<p class="end-quote"><span class="end-quote__who">${transmission.speaker}</span>${transmission.text}</p>`
      : '';
    const model = timelineModel({
      timeline,
      outcome,
      layer,
      // The best layer is a full run's record, and the viewer's.
      bestAtStart: sector || this.watchingReplay() ? 0 : this.bestAtStart,
      sector,
    });
    const progression = this.progression();
    const build = progression
      ? endBuildMarkup(collectBuild(progression, this.combat()))
      : '';
    const moment = bestMoment(timeline, outcome, sector);
    const momentMarkup = moment
      ? `<p class="end-moment__big is-${moment.tone}">${moment.title}</p><p class="end-moment__where">${moment.where}</p>`
      : `<p class="end-moment__big">Layer ${sector ? localLayer(sector, layer) : layer}</p><p class="end-moment__where">${formatRunTime(time)}</p>`;
    const fourth =
      outcome === 'victory'
        ? ['Max combo', `×${data.maxCombo ?? 0}`]
        : ['Wardens', `${wardens}/${model.wardenLayers.length}`];
    const stats = [
      ['Time', formatRunTime(time)],
      ['Kills', Number(numbers.kills).toLocaleString('en-US')],
      ['Level', numbers.level],
      fourth,
    ]
      .map(
        ([label, value]) =>
          `<div class="end-stat"><span class="end-stat__v">${value}</span><span class="end-lbl">${label}</span></div>`
      )
      .join('');
    const award = salvageLine(this.hangar().lastAward);
    const salvage = this.watchingReplay()
      ? ''
      : lost
        ? '<p class="end-salvage">Not saved: this pilot was changed in another tab.</p>'
        : `<p class="end-salvage">${glyphMarkup('salvage')}<span class="end-salvage__v">${award.amount}</span><span>${award.text}</span></p>`;
    return `<header class="end-head">
        <p class="end-kicker">${head.kicker}</p>
        <h1 class="end-title">${head.title}${of}</h1>
        <p class="end-chapter">${head.line}${badge}</p>
        ${killer}${quote}
      </header>
      <section class="end-run"><p class="end-lbl">The run</p>${timelineMarkup(model)}</section>
      <div class="end-cols">
        <section class="end-build"><p class="end-lbl">Build</p>${build}</section>
        <section class="end-moment">
          <p class="end-lbl">Best moment</p>${momentMarkup}
          <div class="end-stats">${stats}</div>
          ${salvage}
        </section>
      </div>`;
  }

  // Another tab changed the pilot: this run kept nothing (HangarService.award),
  // so the screen claims no Salvage, no best and no sector opened, and starts
  // no run from this tab (menuButtons.js): its way out is back to the start
  // gate, where Continue loads the pilot as it now is.
  notSaved() {
    return Boolean(this.hangar().lastAward?.lost);
  }

  showGameOverScreen(payload) {
    // Show gameover as overlay so game canvas stays visible with asteroids wandering
    this.showScreen('gameover', { overlay: true, show: true });
    inputLayers.push(this.gameOverLayer);

    const data = payload?.data || {};
    const refs = this.refs.gameOver;
    const numbers = runNumbers(data, 'death');
    refs.body.innerHTML = this.bodyMarkup('death', data, numbers);
    refs.invite.innerHTML =
      this.notSaved() || this.watchingReplay()
        ? ''
        : inviteLine({
            outcome: 'death',
            layer: numbers.layer,
            bestAtStart: this.bestAtStart,
            rush: data.rush ?? null,
            sector: sectorById(data.sector?.id),
          });
    refs.seed.textContent = this.difficulty().runLabel();
    refs.copySeedBtn.textContent = 'Copy seed link';
    // The run's retry, while it's left, comes first: the bright look, the
    // ⏎ / A hint, and the focus once the buttons wake after the lockout, so
    // a key held through the death neither spends it nor starts a new run.
    // A retry spent stays off. A replay's way on is the menu alone (the
    // session starts nothing from it); a Retry it recorded presses itself.
    const { retryBtn, restartBtn, quitBtn } = refs;
    const lost = this.notSaved();
    const menuOnly = lost || this.watchingReplay();
    [retryBtn, restartBtn].forEach((button) =>
      button?.classList.toggle('hidden', menuOnly)
    );
    if (quitBtn) quitBtn.textContent = lost ? 'Back to start' : 'Quit to menu';
    quitBtn?.classList.toggle('end-btn--quiet', !menuOnly);
    // Not saved, or a replay, nothing is left to lose: the way out goes at
    // one press, as the victory screen's does (PauseScreen asks twice
    // otherwise).
    quitBtn?.toggleAttribute('data-quits-at-once', menuOnly);
    const primary = menuOnly
      ? quitBtn
      : retryBtn && !retryBtn.disabled
        ? retryBtn
        : restartBtn;
    [restartBtn, retryBtn, quitBtn].forEach((button) =>
      button?.classList.toggle('end-btn--primary', button === primary)
    );
    // Not on the way out: its label, set at each death, replaces what it holds.
    if (!menuOnly) primary?.prepend(...refs.hints);
    const buttons = [restartBtn, retryBtn, quitBtn].filter(
      (button) => button && !button.disabled
    );
    buttons.forEach((button) => {
      button.disabled = true;
    });
    clearTimeout(this.lockoutTimer);
    this.lockoutTimer = setTimeout(() => {
      buttons.forEach((button) => {
        button.disabled = false;
      });
      this.focusAfterLockout(this.gameOverLayer, primary);
    }, SCREEN_INPUT_LOCKOUT_MS);
  }

  /**
   * The victory screen; the campaign's last win opens the choice instead
   * (not on a replay), and comes back here as the final card with the
   * `ending` picked (a replay's has none).
   */
  showVictoryScreen(payload, ending = null) {
    const data = payload?.data || {};
    const finale = data.sector?.id === ENDING_SECTOR;
    if (!ending && this.opensChoice(data.sector?.id)) {
      this.showEndingChoice(payload);
      return;
    }
    this.showScreen('victory', { overlay: true, show: true });
    inputLayers.push(this.victoryLayer);

    const refs = this.refs.victory;
    const { mode = FIRST_RUN_MODE } = data;
    const sector = sectorById(data.sector?.id);
    // Not saved: the next sector did not open, so nothing offers it; nor
    // does a replay, whose way on is the menu alone (no Continue, no New
    // Mission, no count of the viewer's endings).
    const watched = this.watchingReplay();
    const next =
      this.notSaved() || watched ? null : sectorById(data.sector?.next);
    refs.body.innerHTML = this.bodyMarkup(
      'victory',
      data,
      runNumbers(data, 'victory'),
      finale ? STORY.ending[ending] ?? { title: 'Sovereign down' } : null
    );
    refs.invite.innerHTML =
      finale && !watched
        ? `<span class="end-endings">Endings found <b>${loadRecords().endings.length} / ${ENDINGS.length}</b></span>`
        : this.notSaved() || watched
          ? ''
          : inviteLine({
              outcome: 'victory',
              rush: data.rush ?? null,
              sector,
              next,
            });
    // A Boss Rush or a sector run ends here: no Deep Field after it; a
    // sector won opens the next one, and the map is where it goes back to
    // (ui/CampaignMap.js).
    const goesOn = mode.goesOnAfterVictory && !watched;
    refs.continueBtn?.classList.toggle('hidden', !goesOn);
    if (refs.nextBtn) {
      refs.nextBtn.classList.toggle('hidden', !next);
      refs.nextBtn.dataset.sector = next?.id ?? '';
      if (next)
        this.cinematics.prepareTravel({ sector: next.id, carried: true });
      const label = refs.nextBtn.querySelector?.('.end-btn__label');
      if (label) {
        label.textContent = nextInChapter(sector)
          ? 'Next Sector'
          : 'Next Chapter';
      }
    }
    // The final card: back to the map (first) or the main menu, nothing else.
    // Not saved: back to the start gate, and the Deep Field's rest of the run.
    const lost = this.notSaved();
    refs.restartBtn?.classList.toggle('hidden', finale || lost || watched);
    refs.menuBtn?.classList.toggle('hidden', !finale || lost || watched);
    if (refs.quitBtn) {
      refs.quitBtn.textContent = lost
        ? 'Back to start'
        : watched
          ? 'Quit to menu'
          : finale
            ? 'Campaign'
            : sector
              ? 'Campaign map'
              : 'Quit to menu';
      const first = finale || watched || (lost && !goesOn);
      refs.quitBtn.classList.toggle('end-btn--primary', first);
      refs.quitBtn.classList.toggle('end-btn--quiet', !first);
    }

    const buttons = [
      refs.continueBtn,
      refs.nextBtn,
      refs.restartBtn,
      refs.quitBtn,
      refs.menuBtn,
    ];
    buttons.forEach((button) => {
      if (button) button.disabled = true;
    });
    clearTimeout(this.lockoutTimer);
    this.lockoutTimer = setTimeout(() => {
      buttons.forEach((button) => {
        if (button) button.disabled = false;
      });
      const primary =
        finale || watched
          ? refs.quitBtn
          : next
            ? refs.nextBtn
            : goesOn
              ? refs.continueBtn
              : lost
                ? refs.quitBtn
                : refs.restartBtn;
      this.focusAfterLockout(this.victoryLayer, primary);
    }, SCREEN_INPUT_LOCKOUT_MS);
  }

  /**
   * Whether a win in sector `sectorId` opens the choice between the endings
   * (and is told the truth before it, ui/runCinematics.js): the campaign's
   * last sector, never on a replay.
   */
  opensChoice(sectorId) {
    return sectorId === ENDING_SECTOR && !this.watchingReplay();
  }

  /**
   * The choice between the endings, after the campaign's last win: no other
   * way out; its options wake after the screens' lockout, the first focused.
   */
  showEndingChoice(payload) {
    this.choice = payload;
    this.cinematics.prepareEnding();
    const options = this.refs.victory.choiceOptions;
    options.innerHTML = endingChoiceMarkup();
    this.showScreen('ending', { overlay: true, show: true });
    inputLayers.push(this.choiceLayer);
    this.announceOverlay('ending', true);
    const buttons = this.choiceButtons();
    buttons.forEach((button) => {
      button.disabled = true;
    });
    clearTimeout(this.lockoutTimer);
    this.lockoutTimer = setTimeout(() => {
      buttons.forEach((button) => {
        button.disabled = false;
      });
      this.focusAfterLockout(this.choiceLayer, buttons[0]);
    }, SCREEN_INPUT_LOCKOUT_MS);
  }

  choiceButtons() {
    return [
      ...this.refs.victory.choiceOptions.querySelectorAll('[data-ending]'),
    ];
  }

  /**
   * An ending picked on the choice: recorded once, the choice leaves, its
   * beats play (the ending's act 2), the HUD down to its transmission, as
   * the Ring answers, then the end credits and the final card. Severance
   * dims the field only where the scene draws no pictures (it darkens its
   * own otherwise).
   * False when no choice is open.
   */
  chooseEnding(ending) {
    const payload = this.choice;
    if (!payload || !STORY.ending[ending]) return false;
    this.choice = null;
    this.showScreen('ending', { overlay: true, show: false });
    inputLayers.remove(this.choiceLayer);
    this.announceOverlay('ending', false);
    updateRecords({ ending });
    const field = this.refs.victory.field;
    field?.classList.add('is-ending');
    const drawn = this.cinematics.playEnding(ending, () =>
      this.endCredits.play(() => this.showVictoryScreen(payload, ending))
    );
    field?.classList.toggle('is-severed', ending === 'severance' && !drawn);
    return true;
  }

  bindControls() {
    this.endCredits.bindControls();
    this.bindCopySeedLink();
    this.bindEndingChoice();
  }

  // The choice: a click on an option; keys 1 and 2 pick, left and right
  // move between them (Enter presses the focused one); the pad moves the
  // focus as on any screen (gamepadNav.js).
  bindEndingChoice() {
    const options = this.refs.victory.choiceOptions;
    if (!options) return;
    options.addEventListener('click', (event) => {
      const option = event.target.closest?.('[data-ending]');
      if (option && !option.disabled) this.chooseEnding(option.dataset.ending);
    });
  }

  // A key on the choice (its layer), once its options woke.
  handleChoiceKey(event) {
    const buttons = this.choiceButtons();
    if (!buttons.length || buttons[0].disabled || event.repeat) return false;
    const picked = buttons[Number(event.key) - 1];
    const step = { ArrowLeft: -1, ArrowRight: 1 }[event.key];
    if (picked) {
      event.preventDefault();
      this.chooseEnding(picked.dataset.ending);
    } else if (step) {
      event.preventDefault();
      const at = Math.max(0, buttons.indexOf(document.activeElement));
      const to = Math.min(buttons.length - 1, Math.max(0, at + step));
      buttons[to].focus({ preventScroll: true });
    }
    return false;
  }

  // The death recap's "Copy seed link": this run's seed and difficulty as a
  // `?seed=&difficulty=` link (clipboard may be missing or refused).
  bindCopySeedLink() {
    const button = this.refs.gameOver.copySeedBtn;
    if (!button) return;
    button.addEventListener('click', () => {
      const link = this.difficulty().shareLink(
        window.location.origin,
        import.meta.env.BASE_URL
      );
      const done = (label) => {
        button.textContent = label;
      };
      if (!navigator.clipboard?.writeText) {
        done('Copy unavailable');
        return;
      }
      navigator.clipboard.writeText(link).then(
        () => done('Link copied'),
        () => done('Copy failed')
      );
    });
  }
}
