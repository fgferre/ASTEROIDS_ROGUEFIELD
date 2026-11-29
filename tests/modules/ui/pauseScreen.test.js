import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { installDomStubs } from '../../__helpers__/domStubs.js';
import { PauseScreen } from '../../../src/modules/ui/PauseScreen.js';
import { inputLayers } from '../../../src/modules/input/inputLayers.js';

describe('Pause screen', () => {
  let restoreDom;
  beforeEach(() => {
    restoreDom = installDomStubs();
  });
  afterEach(() => restoreDom());

  it('renders the build, tools left, layer and seed from the services', () => {
    const hidden = new Set();
    const run = {
      classList: { toggle: (name, on) => hidden[on ? 'add' : 'delete'](name) },
    };
    const refs = { build: {}, location: {}, tools: {}, seed: {}, run };
    const pause = new PauseScreen({
      refs,
      showScreen: () => {},
      progression: () => ({
        pilotCardIds: [],
        openCards: null,
        sealedCards: new Set(),
        rerollsLeft: 2,
        banishesLeft: 1,
        upgradeLookup: new Map(),
        getUpgradeProgressSnapshot: () => [],
        getSynergySnapshot: () => ({ families: {}, synergies: [] }),
      }),
      combat: () => ({
        getWeaponState: () => ({ name: 'Amber Lance', evolutions: [] }),
      }),
      difficulty: () => ({ runLabel: () => 'Seed 42 · Veteran' }),
      layer: () => 3,
      settingsOpenHere: () => false,
    });

    pause.updatePauseScreen(true);

    expect(refs.build.innerHTML).toContain(
      '<span class="end-weapon__name">Amber Lance</span>'
    );
    expect(refs.location.textContent).toMatch(/^Layer 3 · /);
    expect(refs.tools.textContent).toBe('Rerolls 2 · Banishes 1');
    expect(refs.seed.textContent).toBe('Seed 42 · Veteran');
    // The old flight has no piloting trail: no card slots column.
    expect(hidden.has('hidden')).toBe(true);
    expect(run.innerHTML).toBe('');
  });

  it('Escape with the quit armed only disarms it: the game never hears that press', () => {
    const classes = new Set();
    const exitBtn = {
      textContent: 'Quit to menu',
      addEventListener: () => {},
      setAttribute: () => {},
      removeAttribute: () => {},
      classList: {
        add: (name) => classes.add(name),
        remove: (name) => classes.delete(name),
      },
    };
    const pause = new PauseScreen({
      refs: { exitBtn },
      showScreen: () => {},
      progression: () => null,
    });
    pause.bindPauseControls();
    pause.updatePauseScreen(true);
    // Its layer on top of the input layer stack: true takes the key alone.
    const escape = (repeat = false) =>
      inputLayers.top().onKey({ key: 'Escape', repeat });

    pause.confirmQuit(exitBtn);
    expect(exitBtn.textContent).toBe('Quit? Press again');
    expect([escape(), escape(true)]).toEqual([true, true]);
    expect(exitBtn.textContent).toBe('Quit to menu');
    expect(classes.has('is-confirming')).toBe(false);
    // Nothing armed: the next Escape resumes as before.
    expect(escape()).toBe(false);
    // By touch the second press is a tap.
    document.body = { dataset: { inputDevice: 'touch' } };
    pause.confirmQuit(exitBtn);
    expect(exitBtn.textContent).toBe('Quit? Tap again');
  });

  it("the death screen's Back to start of a run not saved goes at one press", () => {
    const attributes = new Set();
    let click = null;
    const quitBtn = {
      textContent: 'Back to start',
      addEventListener: (name, handler) => (click = handler),
      hasAttribute: (name) => attributes.has(name),
      setAttribute: () => {},
      removeAttribute: () => {},
      classList: { add: () => {}, remove: () => {} },
    };
    const pause = new PauseScreen({
      refs: {},
      gameOverQuitBtn: quitBtn,
      showScreen: () => {},
      progression: () => null,
    });
    pause.bindPauseControls();
    const press = () => {
      let stopped = false;
      click({ stopPropagation: () => (stopped = true) });
      return stopped;
    };

    attributes.add('data-quits-at-once');
    expect(press()).toBe(false);
    expect(quitBtn.textContent).toBe('Back to start');
    // A saved run's Quit to menu still asks first.
    attributes.clear();
    quitBtn.textContent = 'Quit to menu';
    expect([press(), quitBtn.textContent]).toEqual([true, 'Quit? Press again']);
    pause.cancelQuitConfirm();
  });
});
