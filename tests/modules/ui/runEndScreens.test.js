import { readFileSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { installDomStubs } from '../../__helpers__/domStubs.js';
import {
  RunEndScreens,
  endingChoiceMarkup,
} from '../../../src/modules/ui/RunEndScreens.js';
import { SCREEN_INPUT_LOCKOUT_MS } from '../../../src/modules/ui/LevelUpScreen.js';
import { STORY } from '../../../src/data/story.js';
import { loadRecords } from '../../../src/services/runRecords.js';
import { runModeFor } from '../../../src/core/runMode.js';

describe('Run end screens', () => {
  let restoreDom;
  beforeEach(() => {
    restoreDom = installDomStubs();
  });
  afterEach(() => restoreDom());

  it('fills the death screen: headline, killer, quote, run, salvage, invite, seed', () => {
    const gameOver = { body: {}, invite: {}, seed: {}, copySeedBtn: {} };
    const showScreen = vi.fn();
    const screens = new RunEndScreens({
      refs: { gameOver, victory: {} },
      showScreen,
      progression: () => null,
      combat: () => ({
        getWeaponState: () => ({ weaponId: 'lance', name: 'Amber Lance' }),
      }),
      difficulty: () => ({ runLabel: () => 'Seed 42 · Veteran' }),
      hangar: () => ({ lastAward: { amount: 120, total: 340 } }),
      lastTransmission: () => ({ speaker: 'RING', text: 'Pilot down.' }),
    });
    screens.bestAtStart = 12;

    screens.showGameOverScreen({
      data: {
        wave: { current: 9 },
        stats: {
          timeElapsed: 872,
          totalKills: 612,
          timeline: [
            { kind: 'combo', combo: 48, time: 662, layer: 7 },
            { kind: 'death', time: 872, layer: 9, killer: null },
          ],
        },
        killedBy: { type: 'hunter', displayName: 'Elite Hunter', elite: true },
      },
    });

    expect(showScreen).toHaveBeenCalledWith('gameover', {
      overlay: true,
      show: true,
    });
    const body = gameOver.body.innerHTML;
    expect(body).toContain('Layer 9<small>of 15</small>');
    expect(body).toContain(
      'Killed by an <span class="end-killer__who">Elite Hunter</span>'
    );
    expect(body).toContain('Pilot down.');
    expect(body).toContain('×48 combo');
    expect(body).toContain('+120');
    expect(body).toContain('340 to spend in the Hangar');
    expect(gameOver.invite.innerHTML).toBe(
      'Your best is <b>Layer 12</b>. Three layers to go.'
    );
    expect(gameOver.seed.textContent).toBe('Seed 42 · Veteran');
  });

  it('a death the pilot could not save claims no Salvage and no new best', () => {
    const gameOver = { body: {}, invite: {}, seed: {}, copySeedBtn: {} };
    const screens = new RunEndScreens({
      refs: { gameOver, victory: {} },
      showScreen: vi.fn(),
      progression: () => null,
      combat: () => ({
        getWeaponState: () => ({ weaponId: 'lance', name: 'Amber Lance' }),
      }),
      difficulty: () => ({ runLabel: () => 'Seed 42 · Veteran' }),
      hangar: () => ({ lastAward: { lost: true } }),
      lastTransmission: () => null,
    });
    screens.bestAtStart = 3;

    screens.showGameOverScreen({
      data: { wave: { current: 9 }, stats: { timeElapsed: 872 } },
    });

    expect(gameOver.body.innerHTML).toContain(
      'Not saved: this pilot was changed in another tab.'
    );
    expect(gameOver.body.innerHTML).not.toContain('to spend in the Hangar');
    expect(gameOver.invite.innerHTML).toBe('');
  });

  it('a death the pilot could not save offers no Retry nor New mission: Back to start, first', () => {
    vi.useFakeTimers();
    const focused = [];
    const button = (textContent = '') => {
      const classes = new Set();
      const node = {
        textContent,
        disabled: false,
        children: [],
        attributes: new Set(),
        prepend: (...nodes) => node.children.unshift(...nodes),
        focus: () => focused.push(node),
        toggleAttribute: (name, on) =>
          on ? node.attributes.add(name) : node.attributes.delete(name),
        classList: {
          toggle: (name, on) => (on ? classes.add(name) : classes.delete(name)),
          contains: (name) => classes.has(name),
        },
      };
      return node;
    };
    const [retryBtn, restartBtn] = [button('Retry'), button('New mission')];
    const quitBtn = button('Quit to menu');
    let lastAward = { lost: true };
    const screens = new RunEndScreens({
      refs: {
        gameOver: {
          body: {},
          invite: {},
          seed: {},
          copySeedBtn: {},
          retryBtn,
          restartBtn,
          quitBtn,
          hints: ['⏎', 'A'],
        },
        victory: {},
      },
      showScreen: () => {},
      progression: () => null,
      difficulty: () => ({ runLabel: () => '' }),
      hangar: () => ({ lastAward }),
      lastTransmission: () => null,
    });
    const die = () => screens.showGameOverScreen({ data: { wave: 3 } });

    die();
    vi.advanceTimersByTime(SCREEN_INPUT_LOCKOUT_MS);
    expect(retryBtn.classList.contains('hidden')).toBe(true);
    expect(restartBtn.classList.contains('hidden')).toBe(true);
    expect(quitBtn.textContent).toBe('Back to start');
    expect(quitBtn.classList.contains('end-btn--primary')).toBe(true);
    expect(quitBtn.children).toEqual([]);
    expect(focused).toEqual([quitBtn]);
    // Nothing is left to lose: it goes at one press (PauseScreen).
    expect(quitBtn.attributes.has('data-quits-at-once')).toBe(true);

    // A saved death puts them back.
    lastAward = { amount: 0, total: 0 };
    die();
    expect(retryBtn.classList.contains('hidden')).toBe(false);
    expect(restartBtn.classList.contains('hidden')).toBe(false);
    expect(quitBtn.textContent).toBe('Quit to menu');
    expect(quitBtn.classList.contains('end-btn--quiet')).toBe(true);
    expect(quitBtn.attributes.has('data-quits-at-once')).toBe(false);
    vi.useRealTimers();
  });

  it('the death screen wakes its buttons after the lockout, the retry left first, bright and with the ⏎ hint', () => {
    vi.useFakeTimers();
    const focused = [];
    const button = () => {
      const classes = new Set();
      const node = {
        disabled: false,
        children: [],
        prepend: (...nodes) => node.children.unshift(...nodes),
        focus: () => focused.push(node),
        toggleAttribute: () => {},
        classList: {
          toggle: (name, on) => (on ? classes.add(name) : classes.delete(name)),
        },
        bright: () => classes.has('end-btn--primary'),
      };
      return node;
    };
    const [retryBtn, restartBtn, quitBtn] = [button(), button(), button()];
    const hints = ['⏎', 'A'];
    const screens = new RunEndScreens({
      refs: {
        gameOver: {
          body: {},
          invite: {},
          seed: {},
          copySeedBtn: {},
          retryBtn,
          restartBtn,
          quitBtn,
          hints,
        },
        victory: {},
      },
      showScreen: () => {},
      progression: () => null,
      difficulty: () => ({ runLabel: () => '' }),
      hangar: () => ({ lastAward: { amount: 0, total: 0 } }),
      lastTransmission: () => null,
    });
    const die = () => {
      screens.showGameOverScreen({ data: { wave: 3, stats: {} } });
      return [retryBtn, restartBtn, quitBtn].map(({ disabled }) => disabled);
    };

    const bright = () => [retryBtn, restartBtn].map((b) => b.bright());

    expect(die()).toEqual([true, true, true]);
    expect(retryBtn.children).toEqual(hints);
    expect(bright()).toEqual([true, false]);
    vi.advanceTimersByTime(SCREEN_INPUT_LOCKOUT_MS);
    expect(focused).toEqual([retryBtn]);
    // The retry spent stays off; New mission takes the look, hint and focus.
    retryBtn.disabled = true;
    die();
    vi.advanceTimersByTime(SCREEN_INPUT_LOCKOUT_MS);
    expect([retryBtn, restartBtn, quitBtn].map((b) => b.disabled)).toEqual([
      true,
      false,
      false,
    ]);
    expect(restartBtn.children).toEqual(hints);
    expect(bright()).toEqual([false, true]);
    expect(focused).toEqual([retryBtn, restartBtn]);
    vi.useRealTimers();
  });

  // `watching`: the run is a watched replay ('game-state' watchingReplay).
  function victoryScreen({ watching = false } = {}) {
    const button = () => {
      const classes = new Set(['hidden']);
      const label = { textContent: '' };
      return {
        dataset: {},
        textContent: '',
        disabled: false,
        label,
        focus() {},
        querySelector: () => label,
        classList: {
          toggle: (name, on) => (on ? classes.add(name) : classes.delete(name)),
          contains: (name) => classes.has(name),
        },
      };
    };
    const victory = {
      body: {},
      invite: {},
      continueBtn: button(),
      nextBtn: button(),
      restartBtn: button(),
      quitBtn: button(),
      menuBtn: button(),
      choiceOptions: {
        innerHTML: '',
        querySelectorAll: () => [button(), button()],
      },
    };
    const showScreen = vi.fn();
    const cinematics = {
      playEnding: vi.fn(),
      prepareTravel: vi.fn(),
      prepareEnding: vi.fn(),
    };
    const screens = new RunEndScreens({
      refs: { gameOver: {}, victory },
      showScreen,
      progression: () => null,
      combat: () => null,
      difficulty: () => null,
      hangar: () => ({ lastAward: { amount: 80, total: 80 } }),
      lastTransmission: () => null,
      cinematics,
      watchingReplay: () => watching,
    });
    const win = (sector) =>
      screens.showVictoryScreen({
        data: {
          wave: { current: 10 },
          stats: { timeElapsed: 512, timeline: [] },
          sector,
          mode: runModeFor({ sector: sector?.id ?? null }),
        },
      });
    const show = (data) => screens.showVictoryScreen({ data });
    return { victory, win, show, screens, showScreen, cinematics };
  }

  const CRUCIBLE = {
    id: 'the-crucible',
    time: 512,
    bestTime: 512,
    firstClear: true,
    next: null,
  };

  it('the campaign won opens the choice, never on a replay nor any other sector', () => {
    const { win, screens, showScreen, cinematics } = victoryScreen();
    win({ ...CRUCIBLE, id: 'wardens-reach', next: 'the-crucible' });
    expect(cinematics.prepareEnding).not.toHaveBeenCalled();
    expect(screens.choice).toBe(null);
    expect(showScreen).toHaveBeenLastCalledWith('victory', {
      overlay: true,
      show: true,
    });

    win(CRUCIBLE);
    expect(screens.choice).not.toBe(null);
    // The endings' voices load while the choice is read.
    expect(cinematics.prepareEnding).toHaveBeenCalledTimes(1);
    expect(showScreen).toHaveBeenLastCalledWith('ending', {
      overlay: true,
      show: true,
    });

    // The same test tells act 1 of the ending before it (UISystem 'run-won').
    expect(screens.opensChoice('the-crucible')).toBe(true);
    expect(screens.opensChoice('wardens-reach')).toBe(false);

    const replay = victoryScreen({ watching: true });
    replay.screens.noteRunStart();
    expect(replay.screens.opensChoice('the-crucible')).toBe(false);
    replay.win(CRUCIBLE);
    expect(replay.screens.choice).toBe(null);
    expect(replay.victory.body.innerHTML).toContain('The end');
    // The viewer's own count of the endings is not the replay's to show.
    expect(replay.victory.invite.innerHTML).toBe('');
    expect(loadRecords().endings).toEqual([]);
  });

  it("a replay's end screens offer only the way out to the menu, first and at one press", () => {
    vi.useFakeTimers();
    const replay = victoryScreen({ watching: true });
    replay.screens.noteRunStart();
    const { victory } = replay;
    const hidden = (button) => button.classList.contains('hidden');
    // A sector won with one after it, a Descent won (the Deep Field), the
    // campaign won (the final card).
    const wins = [
      () =>
        replay.win({ ...CRUCIBLE, id: 'debris-wake', next: 'salvage-lanes' }),
      () => replay.show({ wave: 15, stats: {}, mode: runModeFor({}) }),
      () => replay.win(CRUCIBLE),
    ];
    for (const win of wins) {
      win();
      for (const name of ['continueBtn', 'nextBtn', 'restartBtn', 'menuBtn'])
        expect(hidden(victory[name])).toBe(true);
      expect(victory.invite.innerHTML).toBe('');
      expect(victory.quitBtn.textContent).toBe('Quit to menu');
      expect(victory.quitBtn.classList.contains('end-btn--primary')).toBe(true);
    }
    expect(replay.cinematics.prepareTravel).not.toHaveBeenCalled();

    const button = (textContent) => {
      const classes = new Set();
      const attributes = new Set();
      const node = {
        textContent,
        disabled: false,
        children: [],
        attributes,
        prepend: (...nodes) => node.children.unshift(...nodes),
        focus: () => (focused = node),
        toggleAttribute: (name, on) =>
          on ? attributes.add(name) : attributes.delete(name),
        classList: {
          toggle: (name, on) => (on ? classes.add(name) : classes.delete(name)),
          contains: (name) => classes.has(name),
        },
      };
      return node;
    };
    let focused = null;
    const gameOver = {
      body: {},
      invite: {},
      seed: {},
      copySeedBtn: {},
      retryBtn: button('Retry'),
      restartBtn: button('New mission'),
      quitBtn: button('Quit to menu'),
      hints: ['⏎', 'A'],
    };
    const screens = new RunEndScreens({
      refs: { gameOver, victory: {} },
      showScreen: () => {},
      progression: () => null,
      difficulty: () => ({ runLabel: () => '' }),
      hangar: () => ({ lastAward: { amount: 0, total: 0 } }),
      lastTransmission: () => null,
      watchingReplay: () => true,
    });
    screens.noteRunStart();
    screens.showGameOverScreen({ data: { wave: 3 } });
    vi.advanceTimersByTime(SCREEN_INPUT_LOCKOUT_MS);
    const { retryBtn, restartBtn, quitBtn } = gameOver;
    expect([hidden(retryBtn), hidden(restartBtn)]).toEqual([true, true]);
    // Hidden, not switched off: a Retry the replay recorded presses itself.
    expect(retryBtn.disabled).toBe(false);
    expect(quitBtn.textContent).toBe('Quit to menu');
    expect(quitBtn.classList.contains('end-btn--primary')).toBe(true);
    expect(quitBtn.attributes.has('data-quits-at-once')).toBe(true);
    expect(focused).toBe(quitBtn);
    vi.useRealTimers();
  });

  it("a replay claims nothing for the viewer's pilot: no Salvage, best, badge nor invite", () => {
    const gameOver = { body: {}, invite: {}, seed: {}, copySeedBtn: {} };
    let watching = true;
    const screens = new RunEndScreens({
      refs: { gameOver, victory: {} },
      showScreen: () => {},
      progression: () => null,
      difficulty: () => ({ runLabel: () => '' }),
      hangar: () => ({ lastAward: { amount: 0, total: 340 } }),
      lastTransmission: () => null,
      watchingReplay: () => watching,
    });
    screens.noteRunStart();
    // The viewer's own best, ahead of where the replay ended.
    screens.bestAtStart = 6;
    screens.showGameOverScreen({
      data: { wave: { current: 4 }, stats: { timeElapsed: 200 } },
    });
    expect(gameOver.body.innerHTML).toContain('Layer 4');
    expect(gameOver.body.innerHTML).not.toContain('end-salvage');
    expect(gameOver.body.innerHTML).not.toContain('Your best');
    expect(gameOver.invite.innerHTML).toBe('');

    const replay = victoryScreen({ watching: true });
    replay.screens.noteRunStart();
    replay.win({ ...CRUCIBLE, id: 'wardens-reach', next: 'the-crucible' });
    expect(replay.victory.body.innerHTML).toContain('end-stats');
    expect(replay.victory.body.innerHTML).not.toContain('end-salvage');
    expect(replay.victory.body.innerHTML).not.toContain('end-badge');
    expect(replay.victory.invite.innerHTML).toBe('');
    // The viewer's own next run shows them again.
    watching = false;
    screens.noteRunStart();
    screens.bestAtStart = 6;
    screens.showGameOverScreen({
      data: { wave: { current: 4 }, stats: { timeElapsed: 200 } },
    });
    expect(gameOver.body.innerHTML).toContain('340 to spend in the Hangar');
    expect(gameOver.body.innerHTML).toContain('Your best');
    expect(gameOver.invite.innerHTML).toContain('Your best is');
  });

  it('each option of the choice says what it means for the Ring, the archive and the Wake', () => {
    const markup = endingChoiceMarkup();
    Object.values(STORY.ending).forEach(({ title, stakes }) => {
      expect(markup).toContain(title);
      Object.values(stakes).forEach((text) => expect(markup).toContain(text));
    });
  });

  it('a pick records its ending once and plays it, then the final card counts the endings found', () => {
    const { victory, win, screens, showScreen, cinematics } = victoryScreen();
    win(CRUCIBLE);
    expect(screens.chooseEnding('severance')).toBe(true);
    expect(screens.chooseEnding('severance')).toBe(false);
    expect(showScreen).toHaveBeenLastCalledWith('ending', {
      overlay: true,
      show: false,
    });
    expect(loadRecords().endings).toEqual(['severance']);
    expect(cinematics.playEnding).toHaveBeenCalledTimes(1);
    expect(cinematics.playEnding.mock.calls[0][0]).toBe('severance');

    cinematics.playEnding.mock.calls[0][1]();
    expect(victory.body.innerHTML).toContain('The end');
    expect(victory.body.innerHTML).toContain('Severance');
    expect(victory.body.innerHTML).toContain(STORY.ending.severance.epitaph);
    expect(victory.invite.innerHTML).toContain('Endings found <b>1 / 2</b>');
    expect(victory.quitBtn.textContent).toBe('Campaign');
    expect(victory.menuBtn.classList.contains('hidden')).toBe(false);
    expect(victory.restartBtn.classList.contains('hidden')).toBe(true);
    expect(victory.nextBtn.classList.contains('hidden')).toBe(true);
  });

  it('dims the field for Severance only where the scene draws no pictures of it', () => {
    const field = () => {
      const names = new Set();
      return {
        classList: {
          add: (name) => names.add(name),
          toggle: (name, on) => (on ? names.add(name) : names.delete(name)),
          contains: (name) => names.has(name),
        },
      };
    };
    const pick = (ending, drawn) => {
      const { victory, win, screens, cinematics } = victoryScreen();
      victory.field = field();
      cinematics.playEnding.mockReturnValue(drawn);
      win(CRUCIBLE);
      screens.chooseEnding(ending);
      return victory.field.classList;
    };
    expect(pick('severance', true).contains('is-severed')).toBe(false);
    expect(pick('severance', false).contains('is-severed')).toBe(true);
    expect(pick('stewardship', false).contains('is-severed')).toBe(false);
    expect(pick('severance', true).contains('is-ending')).toBe(true);
  });

  it('a sector won: the chapter cleared, its badge, Next Chapter and the way back to the map', () => {
    const { victory, win, cinematics } = victoryScreen();
    win({
      id: 'dense-core',
      time: 512,
      bestTime: 512,
      firstClear: true,
      next: 'wardens-reach',
    });

    expect(victory.body.innerHTML).toContain('Chapter cleared');
    expect(victory.body.innerHTML).toContain('First clear');
    expect(victory.continueBtn.classList.contains('hidden')).toBe(true);
    expect(victory.nextBtn.classList.contains('hidden')).toBe(false);
    expect(victory.nextBtn.dataset.sector).toBe('wardens-reach');
    expect(victory.nextBtn.label.textContent).toBe('Next Chapter');
    // The journey Next Chapter flies readies its voices now.
    expect(cinematics.prepareTravel).toHaveBeenCalledWith({
      sector: 'wardens-reach',
      carried: true,
    });
    expect(victory.quitBtn.textContent).toBe('Campaign map');
  });

  it('a run whose pilot another tab changed claims no Salvage, no badge and no sector opened', () => {
    const { victory, win, screens, cinematics } = victoryScreen();
    screens.hangar = () => ({ lastAward: { lost: true } });
    win({
      id: 'dense-core',
      time: 512,
      bestTime: 512,
      firstClear: true,
      next: 'wardens-reach',
    });
    const body = victory.body.innerHTML;
    expect(body).toContain('Not saved: this pilot was changed in another tab.');
    expect(body).not.toContain('to spend in the Hangar');
    expect(body).not.toContain('First clear');
    expect(victory.invite.innerHTML).toBe('');
    expect(victory.nextBtn.classList.contains('hidden')).toBe(true);
    expect(cinematics.prepareTravel).not.toHaveBeenCalled();
    // No run starts from this tab: one way out, back to the start gate.
    expect(victory.restartBtn.classList.contains('hidden')).toBe(true);
    expect(victory.menuBtn.classList.contains('hidden')).toBe(true);
    expect(victory.quitBtn.textContent).toBe('Back to start');
    expect(victory.quitBtn.classList.contains('end-btn--primary')).toBe(true);
  });

  it("a Boss Rush won shows New best from its clear, not the screen's later time", () => {
    const { victory, show } = victoryScreen();
    show({
      wave: { current: 15 },
      stats: { timeElapsed: 126, timeline: [] },
      rush: { stage: 3, bestStage: 3, bestTime: 120, newBest: true },
      mode: runModeFor({ bossRush: true }),
    });
    expect(victory.body.innerHTML).toContain('New best');
  });

  it('a sector won again in its best time: no New best on a tie', () => {
    const { victory, win } = victoryScreen();
    win({
      id: 'dense-core',
      time: 512,
      bestTime: 512,
      firstClear: false,
      newBest: false,
      next: 'wardens-reach',
    });
    expect(victory.body.innerHTML).not.toContain('New best');
  });

  it('a sector won before its chapter ends: Sector cleared, by its name, and Next Sector', () => {
    const { victory, win } = victoryScreen();
    win({
      id: 'debris-wake',
      time: 512,
      bestTime: 512,
      firstClear: false,
      next: 'salvage-lanes',
    });

    expect(victory.body.innerHTML).toContain('Sector cleared');
    expect(victory.body.innerHTML).toContain('DEBRIS WAKE · 8:32');
    expect(victory.nextBtn.dataset.sector).toBe('salvage-lanes');
    expect(victory.nextBtn.label.textContent).toBe('Next Sector');
  });

  it('no flying tip is drawn behind an end screen, across its title', () => {
    const css = readFileSync(
      new URL('../../../src/styles/runEndScreens.css', import.meta.url),
      'utf8'
    );
    const rule = css
      .split('}')
      .find((part) => part.includes('body:has(.end-screen:not(.hidden))'));
    expect(rule).toContain('.onboarding-tip');
    expect(rule).toMatch(/display:\s*none/);
  });
});
