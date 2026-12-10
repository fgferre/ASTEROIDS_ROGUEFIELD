import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { installDomStubs } from '../../__helpers__/domStubs.js';
import { createEventBusMock } from '../../__helpers__/mocks.js';
import { holdProgress } from '../../../src/core/storage.js';
import SettingsSystem from '../../../src/modules/SettingsSystem.js';
import UISystem from '../../../src/modules/UISystem.js';
import {
  CARDS_TIP_TEXT,
  CARDS_TIP_TEXT_GAMEPAD,
  CARDS_TIP_TEXT_HEAD_START,
  CARDS_TIP_TEXT_HEAD_START_GAMEPAD,
  CARDS_TIP_TEXT_TOUCH,
  DASH_TIP_SECONDS,
  MENU_TIPS,
  MOVE_HOLD_SECONDS,
  ONBOARDING_GAP_SECONDS,
  ONBOARDING_STORAGE_KEY,
  Onboarding,
  SHIELD_TIP_SECONDS,
  TIP_EXPIRIES_TO_DONE,
  isFlying,
  isStrafing,
  modeNotice,
  onboardingPrompts,
} from '../../../src/modules/ui/onboarding.js';
import { updateOnboarding } from '../../../src/modules/ui/onboardingTips.js';

const STEP = 1 / 60;

function fakeView() {
  return {
    showing: null,
    showTip(id) {
      this.showing = id;
    },
    hideTip() {
      this.showing = null;
    },
  };
}

function run(onboarding, seconds, state = {}) {
  for (let t = 0; t < seconds; t += STEP) {
    onboarding.update(STEP, state);
  }
}

const saved = () =>
  JSON.parse(localStorage.getItem(ONBOARDING_STORAGE_KEY)).done;

describe('Onboarding', () => {
  let restoreDom;
  beforeEach(() => {
    restoreDom = installDomStubs();
  });
  afterEach(() => restoreDom());

  it('writes nothing to the pilot while progress is held', () => {
    holdProgress(true);
    try {
      new Onboarding(fakeView()).markDone('move');
    } finally {
      holdProgress(false);
    }
    expect(localStorage.getItem(ONBOARDING_STORAGE_KEY)).toBeNull();
  });

  it('teaches move, dash, strafe, shield in order, each after a gap', () => {
    const view = fakeView();
    const shown = [];
    const onboarding = new Onboarding(view, (id) => shown.push(id));
    onboarding.start();

    onboarding.update(STEP);
    expect(view.showing).toBe('move');
    run(onboarding, MOVE_HOLD_SECONDS + STEP, { moving: true });
    expect(view.showing).toBeNull();

    run(onboarding, ONBOARDING_GAP_SECONDS - 0.1);
    expect(view.showing).toBeNull();
    run(onboarding, 0.2);
    expect(view.showing).toBe('dash');
    onboarding.dashed();
    expect(view.showing).toBeNull();

    run(onboarding, ONBOARDING_GAP_SECONDS + STEP);
    expect(view.showing).toBe('strafe');
    onboarding.update(STEP, { strafing: true });
    expect(view.showing).toBeNull();

    run(onboarding, ONBOARDING_GAP_SECONDS + 1);
    expect(view.showing).toBeNull(); // no shield on the ship yet
    run(onboarding, STEP * 2, { shieldReady: true });
    expect(view.showing).toBe('shield');
    onboarding.shieldRaised();
    expect(view.showing).toBeNull();
    expect(shown).toEqual(['move', 'dash', 'strafe', 'shield']);
  });

  it('waits for a HUD banner before showing a tip', () => {
    const view = fakeView();
    const onboarding = new Onboarding(view);
    onboarding.start();
    run(onboarding, 2, { bannerBusy: true });
    expect(view.showing).toBeNull();
    onboarding.update(STEP);
    expect(view.showing).toBe('move');
  });

  it('sets an unused shield tip aside for the run, not forever', () => {
    localStorage.setItem(
      ONBOARDING_STORAGE_KEY,
      JSON.stringify({ done: ['move', 'dash', 'strafe'] })
    );
    const view = fakeView();
    const onboarding = new Onboarding(view);
    onboarding.start();
    onboarding.update(STEP, { shieldReady: true });
    expect(view.showing).toBe('shield');
    run(onboarding, SHIELD_TIP_SECONDS + STEP, { shieldReady: true });
    expect(view.showing).toBeNull();
    expect(saved()).not.toContain('shield');
    run(onboarding, ONBOARDING_GAP_SECONDS + 1, { shieldReady: true });
    expect(view.showing).toBeNull(); // not again in this run
    expect(onboarding.complete).toBe(false);
  });

  it('lets the next tip follow a dash tip that ran out', () => {
    localStorage.setItem(
      ONBOARDING_STORAGE_KEY,
      JSON.stringify({ done: ['move'] })
    );
    const view = fakeView();
    const onboarding = new Onboarding(view);
    onboarding.start();
    onboarding.update(STEP);
    expect(view.showing).toBe('dash');
    run(onboarding, DASH_TIP_SECONDS + STEP);
    expect(view.showing).toBeNull();
    expect(saved()).not.toContain('dash');
    run(onboarding, ONBOARDING_GAP_SECONDS + STEP);
    expect(view.showing).toBe('strafe');
  });

  it("holds a tip's time while a notice covers it", () => {
    localStorage.setItem(
      ONBOARDING_STORAGE_KEY,
      JSON.stringify({ done: ['move'] })
    );
    const view = fakeView();
    const onboarding = new Onboarding(view);
    onboarding.start();
    onboarding.update(STEP);
    expect(view.showing).toBe('dash');
    run(onboarding, DASH_TIP_SECONDS - 1);
    run(onboarding, 4, { tipCovered: true });
    expect(view.showing).toBe('dash');
    run(onboarding, 1 + STEP);
    expect(view.showing).toBeNull();
  });

  it('brings a tip that ran out back next run, until the third time', () => {
    localStorage.setItem(
      ONBOARDING_STORAGE_KEY,
      JSON.stringify({ done: ['move', 'strafe', 'shield'] })
    );
    const view = fakeView();
    for (let time = 1; time <= TIP_EXPIRIES_TO_DONE; time += 1) {
      const onboarding = new Onboarding(view);
      onboarding.start();
      onboarding.update(STEP);
      expect(view.showing).toBe('dash');
      run(onboarding, DASH_TIP_SECONDS + STEP);
      expect(saved().includes('dash')).toBe(time === TIP_EXPIRIES_TO_DONE);
      onboarding.stop();
    }
    const after = new Onboarding(view);
    after.start();
    expect(after.current).toBeNull();
  });

  it('leaves the screen at the win that opens the ending, uncounted, and is taught again next run', () => {
    localStorage.setItem(
      ONBOARDING_STORAGE_KEY,
      JSON.stringify({ done: ['move'] })
    );
    const view = fakeView();
    const onboarding = new Onboarding(view);
    onboarding.start();
    onboarding.update(STEP);
    expect(view.showing).toBe('dash');
    const handlers = new Map();
    UISystem.prototype.setupEventListeners.call(
      Object.setPrototypeOf(
        {
          onboarding,
          mainMenu: { noteRunWon() {} },
          chestCeremony: { clear() {} },
          runEndScreens: { opensChoice: () => true },
          cinematics: { startRevelation() {} },
          registerEventListener: (name, fn) => handlers.set(name, fn),
        },
        UISystem.prototype
      )
    );

    handlers.get('run-won')({ wave: 20, sector: 'the-crucible' });
    expect(view.showing).toBeNull();
    // the ending's scenes and its choice go by: no tip's time runs under them
    run(onboarding, DASH_TIP_SECONDS + ONBOARDING_GAP_SECONDS + 1, {
      shieldReady: true,
    });
    expect(view.showing).toBeNull();

    const next = new Onboarding(view);
    next.start();
    next.update(STEP);
    expect(view.showing).toBe('dash');
    expect(next.expired.dash).toBeUndefined();
  });

  it('counts the shield raised while its tip is up', () => {
    localStorage.setItem(
      ONBOARDING_STORAGE_KEY,
      JSON.stringify({ done: ['move', 'dash', 'strafe'] })
    );
    const view = fakeView();
    const onboarding = new Onboarding(view);
    onboarding.start();
    onboarding.update(STEP, { shieldReady: true });
    onboarding.shieldRaised();
    expect(view.showing).toBeNull();
    expect(saved()).toContain('shield');
  });

  it('counts a dash made later in the run the tip ran out in', () => {
    localStorage.setItem(
      ONBOARDING_STORAGE_KEY,
      JSON.stringify({ done: ['move', 'shield'] })
    );
    const view = fakeView();
    const onboarding = new Onboarding(view);
    onboarding.start();
    onboarding.update(STEP);
    run(onboarding, DASH_TIP_SECONDS + STEP);
    expect(saved()).not.toContain('dash');
    onboarding.dashed();
    expect(saved()).toContain('dash');
    expect(view.showing).toBeNull();
  });

  it('counts the strafe only once its tip is due, and later in the run it ran out in', () => {
    localStorage.setItem(
      ONBOARDING_STORAGE_KEY,
      JSON.stringify({ done: ['move'] })
    );
    const view = fakeView();
    const onboarding = new Onboarding(view);
    onboarding.start();
    onboarding.update(STEP, { strafing: true }); // the dash tip is up
    expect(view.showing).toBe('dash');
    onboarding.dashed();
    run(onboarding, ONBOARDING_GAP_SECONDS + STEP);
    expect(view.showing).toBe('strafe');
    run(onboarding, DASH_TIP_SECONDS + STEP);
    expect(view.showing).toBeNull();
    expect(saved()).not.toContain('strafe');
    onboarding.update(STEP, { strafing: true });
    expect(saved()).toContain('strafe');
  });

  it('teaches the strafe to a record that finished before it', () => {
    localStorage.setItem(
      ONBOARDING_STORAGE_KEY,
      JSON.stringify({
        done: ['move', 'dash', 'shield', 'cards', 'cardsHeadStart'],
      })
    );
    const view = fakeView();
    const onboarding = new Onboarding(view);
    onboarding.start();
    onboarding.update(STEP);
    expect(view.showing).toBe('strafe');
  });

  it('takes the strafe tip off at the win that opens the ending, uncounted', () => {
    localStorage.setItem(
      ONBOARDING_STORAGE_KEY,
      JSON.stringify({ done: ['move', 'dash'] })
    );
    const view = fakeView();
    const onboarding = new Onboarding(view);
    onboarding.start();
    onboarding.update(STEP);
    expect(view.showing).toBe('strafe');
    const handlers = new Map();
    UISystem.prototype.setupEventListeners.call(
      Object.setPrototypeOf(
        {
          onboarding,
          mainMenu: { noteRunWon() {} },
          chestCeremony: { clear() {} },
          runEndScreens: { opensChoice: () => true },
          cinematics: { startRevelation() {} },
          registerEventListener: (name, fn) => handlers.set(name, fn),
        },
        UISystem.prototype
      )
    );
    handlers.get('run-won')({ wave: 20, sector: 'the-crucible' });
    expect(view.showing).toBeNull();
    run(onboarding, DASH_TIP_SECONDS + 1, { strafing: true });
    expect(view.showing).toBeNull();
    expect(saved()).not.toContain('strafe');
  });

  it("the move tip counts a pad's sticks as the flight reads them, not only the move keys", () => {
    const idle = { up: false, down: false, left: false, right: false };
    const pad = { ...idle, pad: true, moveX: 0, moveY: 0, aimX: 0, aimY: 0 };
    expect(isFlying({ ...pad, moveY: -1 }, 'classic')).toBe(true); // thrust
    expect(isFlying({ ...pad, aimX: 1 }, 'classic')).toBe(true); // turn
    expect(isFlying({ ...pad, moveX: 1 }, 'classic')).toBe(false); // nothing
    expect(isFlying({ ...pad, moveX: 1 })).toBe(true); // modern: the way
    expect(isFlying({ ...pad, aimX: 1 })).toBe(false); // modern: aims
    expect(isFlying({ ...idle, up: true }, 'classic')).toBe(true); // d-pad
    expect(isFlying(pad)).toBe(false);

    // The step feeds it: full left stick forward, no move key set.
    const seen = [];
    updateOnboarding(
      {
        onboarding: { active: true, update: (dt, step) => seen.push(step) },
        dependencies: {
          input: {
            stepFrame: { ...pad, moveY: -1 },
            getMovementInput: () => idle,
          },
          player: {
            controlScheme: 'classic',
            getShieldState: () => ({ maxHits: 0 }),
          },
        },
        tacticalHud: {},
      },
      1 / 60
    );
    expect(seen[0].moving).toBe(true);
  });

  it('tells a strafe from a turn in each flight and on each device', () => {
    const frame = (values) => ({
      up: false,
      down: false,
      left: false,
      right: false,
      strafeLeft: false,
      strafeRight: false,
      strafeHold: false,
      pad: false,
      moveX: 0,
      moveY: 0,
      ...values,
    });
    expect(isStrafing(frame({ strafeLeft: true }))).toBe(true); // Z
    expect(isStrafing(frame({ left: true }))).toBe(false); // A alone
    expect(isStrafing(frame({ strafeHold: true }))).toBe(false); // Space alone
    expect(
      isStrafing(frame({ strafeHold: true, right: true }), 'classic')
    ).toBe(true); // Space + D, or STRAFE + the thumb
    expect(isStrafing(frame({ strafeHold: true, pad: true, moveX: 0.8 }))).toBe(
      true
    ); // a hold bound on the pad + the stick
    expect(isStrafing(frame({ pad: true, moveX: 0.8 }))).toBe(false);
    expect(isStrafing(frame({ pad: true, moveX: 0.8 }), 'classic')).toBe(false);
    expect(isStrafing(null)).toBe(false);
  });

  it('shows the cards tip on the first level-up and counts the pick', () => {
    const onboarding = new Onboarding(fakeView());
    onboarding.start();
    onboarding.cardPicked(); // an auto-resolved pick never showed the tip
    expect(onboarding.cardsTip()).toBe(CARDS_TIP_TEXT);
    onboarding.cardPicked();
    expect(onboarding.cardsTip()).toBeNull();
    expect(saved()).toEqual(['cards']);
  });

  it('shows the head-start cards tip once, after the ordinary one', () => {
    const onboarding = new Onboarding(fakeView());
    onboarding.start();
    expect(onboarding.cardsTip()).toBe(CARDS_TIP_TEXT);
    onboarding.cardPicked();
    expect(onboarding.cardsTip('keyboard', true)).toBe(
      CARDS_TIP_TEXT_HEAD_START
    );
    onboarding.cardPicked();
    expect(onboarding.cardsTip('keyboard', true)).toBeNull();
    expect(saved()).toContain('cardsHeadStart');
  });

  it('counts the head-start cards tip as the ordinary one too', () => {
    const onboarding = new Onboarding(fakeView());
    onboarding.start();
    onboarding.cardsTip('keyboard', true);
    onboarding.cardPicked();
    expect(onboarding.cardsTip()).toBeNull();
    expect(saved()).toEqual(
      expect.arrayContaining(['cards', 'cardsHeadStart'])
    );
  });

  it('still teaches the head start to a record from before it', () => {
    localStorage.setItem(
      ONBOARDING_STORAGE_KEY,
      JSON.stringify({ done: ['move', 'dash', 'strafe', 'shield', 'cards'] })
    );
    const onboarding = new Onboarding(fakeView());
    onboarding.start();
    expect(onboarding.current).toBeNull();
    expect(onboarding.cardsTip()).toBeNull();
    expect(onboarding.cardsTip('keyboard', true)).toBe(
      CARDS_TIP_TEXT_HEAD_START
    );
    onboarding.cardPicked();
    expect(onboarding.complete).toBe(true);
    expect(onboarding.active).toBe(false);
  });

  it('remembers finished tips across runs until replayed', () => {
    localStorage.setItem(
      ONBOARDING_STORAGE_KEY,
      JSON.stringify({
        done: ['move', 'dash', 'strafe', 'shield', 'cards', 'cardsHeadStart'],
        expired: { dash: 2 },
      })
    );
    const done = new Onboarding(fakeView());
    done.start();
    expect(done.current).toBeNull();
    expect(done.cardsTip()).toBeNull();

    done.replay();
    expect(JSON.parse(localStorage.getItem(ONBOARDING_STORAGE_KEY))).toEqual({
      done: [],
      expired: {},
    });
    const again = new Onboarding(fakeView());
    again.start();
    expect(again.current).toBe('move');
  });

  it('keeps a menu line until the player does what it says, then never again', () => {
    const tips = new Onboarding(fakeView());
    expect(tips.menuTip('menu', true)).toBe(MENU_TIPS.menu);
    tips.menuActed('salvage'); // never on screen: not learned
    expect(tips.menuTip('salvage', false)).toBeNull();
    tips.menuActed('salvage');
    tips.menuActed('menu');
    expect(saved()).toEqual(['menu']);
    expect(new Onboarding(fakeView()).menuTip('menu', true)).toBeNull();
  });

  it('keeps the menu lines apart from the in-play tips, and replays them too', () => {
    localStorage.setItem(
      ONBOARDING_STORAGE_KEY,
      JSON.stringify({
        done: [
          'move',
          'dash',
          'strafe',
          'shield',
          'cards',
          'cardsHeadStart',
          'hangar',
        ],
      })
    );
    const tips = new Onboarding(fakeView());
    expect(tips.complete).toBe(true);
    expect(tips.flown).toBe(true);
    expect(tips.menuTip('salvage', true)).toBe(MENU_TIPS.salvage);
    expect(tips.menuTip('hangar', true)).toBeNull();
    tips.replay();
    expect(tips.menuTip('hangar', true)).toBe(MENU_TIPS.hangar);
  });

  it('shows Mission Control one line at a time, and the Hangar its own once', () => {
    const node = () => ({
      hidden: true,
      dataset: {},
      innerHTML: '',
      classList: {
        lit: false,
        toggle(_, on) {
          this.lit = on;
        },
      },
    });
    let purchase = { bought: false, affordable: false };
    const ui = {
      onboarding: new Onboarding(fakeView()),
      isOnboardingEnabled: () => true,
      dependencies: {
        serviceResolver: () => ({ purchaseState: () => purchase }),
      },
      hangarScreen: { hangarState: { isOpen: false } },
      domRefs: {
        menu: { tip: node(), hangarTip: node(), hangarBtn: node() },
        hangar: { tip: node() },
      },
    };
    const refresh = (open) => UISystem.prototype.refreshMenuTips.call(ui, open);
    const { menu, hangar } = ui.domRefs;

    refresh();
    expect(menu.tip.hidden).toBe(false);
    expect(menu.tip.innerHTML).toContain(MENU_TIPS.menu.text);
    purchase = { bought: false, affordable: true };
    refresh();
    expect(menu.hangarTip.hidden).toBe(true); // waits for the Launch line

    ui.onboarding.menuActed('menu'); // launched
    refresh();
    expect(menu.tip.hidden).toBe(true);
    expect(menu.hangarTip.hidden).toBe(false);
    expect(menu.hangarBtn.classList.lit).toBe(true);

    ui.onboarding.menuActed('salvage'); // the Hangar opens
    refresh(true);
    expect(menu.hangarTip.hidden).toBe(true);
    expect(hangar.tip.innerHTML).toContain(MENU_TIPS.hangar.text);

    ui.onboarding.menuActed('hangar'); // and closes
    refresh(false);
    expect([menu.tip, menu.hangarTip, hangar.tip].every((n) => n.hidden)).toBe(
      true
    );
  });

  it('names the bound keys for each control scheme', () => {
    const keys = {
      moveUp: 'W',
      moveDown: 'S',
      moveLeft: 'A',
      moveRight: 'D',
      dash: 'Shift',
      activateShield: 'E',
    };
    expect(onboardingPrompts(keys).move.keys).toEqual(['W', 'A', 'S', 'D']);
    expect(onboardingPrompts(keys, 'classic').move.keys).toEqual([
      'A',
      'W',
      'S',
      'D',
    ]);
    expect(onboardingPrompts(keys).dash.keys).toEqual(['⇧ Shift']);
    const strafe = onboardingPrompts({
      ...keys,
      strafeLeft: 'Z',
      strafeRight: 'C',
      strafeHold: 'Spacebar',
    }).strafe;
    expect(strafe.keys).toEqual(['Z', 'C']);
    expect(strafe.text).toBe(
      'Slide sideways with Z and C, or hold Space with A and D.'
    );
  });

  it('shows the gesture and the on-screen buttons on touch', () => {
    const prompts = onboardingPrompts({}, 'classic', 'touch');
    expect(prompts.move.keys).toEqual([]);
    expect(prompts.move.text).toMatch(/left thumb/);
    expect(prompts.dash.keys).toEqual(['DASH']);
    expect(prompts.shield.keys).toEqual(['SHIELD']);
    expect(prompts.strafe.keys).toEqual(['STRAFE']);
  });

  it('names the pad buttons when the gamepad was used last', () => {
    const buttons = {
      moveUp: 'L-Stick ↑',
      moveDown: 'L-Stick ↓',
      moveLeft: 'L-Stick ←',
      moveRight: 'L-Stick →',
      dash: 'RT',
      activateShield: 'LT',
      strafeLeft: 'LB',
      strafeRight: 'RB',
    };
    const prompts = onboardingPrompts(buttons, 'modern', 'gamepad');
    expect(prompts.move.keys).toEqual(['L-Stick']);
    expect(prompts.move.text).toMatch(/left stick/);
    expect(prompts.dash.keys).toEqual(['RT']);
    expect(prompts.shield.keys).toEqual(['LT']);
    expect(prompts.strafe.keys).toEqual(['LB', 'RB']);
    expect(prompts.strafe.text).toBe(
      'Hold LB to slide left, RB to slide right.'
    );
    expect(onboardingPrompts(buttons, 'classic', 'gamepad').strafe).toEqual(
      prompts.strafe
    );
    // A kept layout without bumper slides teaches its hold.
    const kept = {
      ...buttons,
      strafeLeft: null,
      strafeRight: null,
      strafeHold: 'LB',
    };
    expect(onboardingPrompts(kept, 'classic', 'gamepad').strafe).toEqual({
      keys: ['LB', 'L-Stick'],
      text: 'Hold LB and push the left stick sideways to slide.',
    });

    const onboarding = new Onboarding(fakeView());
    onboarding.start();
    expect(onboarding.cardsTip('gamepad')).toBe(CARDS_TIP_TEXT_GAMEPAD);
  });

  it('names the Equip for me key during a head start', () => {
    const onboarding = new Onboarding(fakeView());
    onboarding.start();
    expect(onboarding.cardsTip('keyboard', true)).toBe(
      CARDS_TIP_TEXT_HEAD_START
    );
    expect(CARDS_TIP_TEXT_HEAD_START).toMatch(/\bQ equips/);
    expect(onboarding.cardsTip('gamepad', true)).toBe(
      CARDS_TIP_TEXT_HEAD_START_GAMEPAD
    );
    expect(CARDS_TIP_TEXT_HEAD_START_GAMEPAD).toMatch(/\bRB equips/);
  });

  it('names no keys by touch, plain or during a head start', () => {
    const onboarding = new Onboarding(fakeView());
    onboarding.start();
    expect(onboarding.cardsTip('touch')).toBe(CARDS_TIP_TEXT_TOUCH);
    expect(onboarding.cardsTip('touch', true)).toBe(CARDS_TIP_TEXT_TOUCH);
    expect(CARDS_TIP_TEXT_TOUCH).not.toMatch(/\b[RBQ]\b/);
  });

  it('names the new mode, its key and the way back for each toggle', () => {
    const keys = { toggleAimMode: 'T', toggleSpreadMode: 'G' };
    const pad = { toggleAimMode: 'Y', toggleSpreadMode: 'X' };
    const notices = [
      [{ kind: 'aim', mode: 'auto' }, keys, 'keyboard', 'T', /^AIM AUTO\b/],
      [{ kind: 'aim', mode: 'manual' }, keys, 'keyboard', 'T', /nose/],
      [{ kind: 'aim', mode: 'manual' }, pad, 'gamepad', 'Y', /right stick/],
      [{ kind: 'aim', mode: 'auto' }, pad, 'gamepad', 'Y', /^AIM AUTO\b/],
      [{ kind: 'spread', mode: 'fan' }, keys, 'keyboard', 'G', /^SPREAD FAN\b/],
      [
        { kind: 'spread', mode: 'concentrated' },
        pad,
        'gamepad',
        'X',
        /^SPREAD CONC\b/,
      ],
    ];
    notices.forEach(([toggled, bound, device, key, pattern]) => {
      const notice = modeNotice(toggled, bound, device);
      expect(notice.keys).toEqual([key]);
      expect(notice.text).toMatch(pattern);
      expect(notice.text).toMatch(/Press again/);
      expect(notice.text.length).toBeLessThanOrEqual(70);
    });
    expect(
      modeNotice({ kind: 'aim', mode: 'manual' }, pad, 'gamepad').text
    ).not.toMatch(/nose/);
  });

  it('tells a classic-flight pad to thrust with one stick and turn with the other', () => {
    const prompts = onboardingPrompts({}, 'classic', 'gamepad');
    expect(prompts.move.keys).toEqual(['L-Stick', 'R-Stick']);
    expect(prompts.move.text).toMatch(/left stick.*turn with the right/);
  });

  it('says shots fly along the nose for a classic-flight pad', () => {
    const pad = { toggleAimMode: 'Y', toggleSpreadMode: 'X' };
    const toggled = { kind: 'aim', mode: 'manual' };
    expect(modeNotice(toggled, pad, 'gamepad', 'classic').text).toMatch(/nose/);
    expect(modeNotice(toggled, pad, 'gamepad', 'modern').text).toMatch(
      /right stick/
    );
  });

  it('names no key by touch, where the mode word is tapped', () => {
    const unbound = { toggleAimMode: 'Set', toggleSpreadMode: 'Set' };
    const notice = modeNotice(
      { kind: 'spread', mode: 'fan' },
      unbound,
      'touch'
    );
    expect(notice.keys).toEqual([]);
    expect(notice.text).toMatch(/^SPREAD FAN\b.*Tap again/);
  });

  it('is off when the Settings toggle is off', () => {
    const settings = new SettingsSystem({ eventBus: createEventBusMock() });
    const ui = {
      controlsToastDisabled: false,
      resolveSettingsService: () => settings,
    };
    const enabled = () => UISystem.prototype.isOnboardingEnabled.call(ui);
    expect(enabled()).toBe(true);
    settings.setSetting('gameplay', 'onboardingTips', false);
    expect(enabled()).toBe(false);
  });
});
