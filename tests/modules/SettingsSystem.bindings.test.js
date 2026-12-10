import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import SettingsSystem from '../../src/modules/SettingsSystem.js';
import { createEventBusMock } from '../__helpers__/mocks.js';
import { installDomStubs } from '../__helpers__/domStubs.js';

const STORAGE_KEY = 'astro:settings:v1';

describe('SettingsSystem dash binding migration', () => {
  let restoreDom;

  beforeEach(() => {
    restoreDom = installDomStubs();
  });

  afterEach(() => {
    restoreDom();
  });

  const load = (controls) => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ controls }));
    return new SettingsSystem({ eventBus: createEventBusMock() }).values
      .controls;
  };

  it('moves Shift from the shield to the dash in a save from before the dash', () => {
    const controls = load({
      activateShield: { keyboard: ['KeyE', 'ShiftLeft'], gamepad: [] },
    });
    expect(controls.activateShield.keyboard).toEqual(['KeyE']);
    expect(controls.dash.keyboard).toEqual(['ShiftLeft', 'ShiftRight']);
  });

  it('keeps a save that already binds the dash as it is', () => {
    const controls = load({
      activateShield: { keyboard: ['KeyE', 'ShiftLeft'], gamepad: [] },
      dash: { keyboard: ['KeyQ'], gamepad: [] },
    });
    expect(controls.activateShield.keyboard).toEqual(['KeyE', 'ShiftLeft']);
    expect(controls.dash.keyboard).toEqual(['KeyQ']);
  });

  it('moves a save from before 18/10 onto the new pad table, keeping remaps', () => {
    const controls = load({
      activateShield: { keyboard: ['KeyE'], gamepad: ['button:2', 'button:4'] },
      dash: { keyboard: ['ShiftLeft'], gamepad: ['button:1'] },
      toggleSpreadMode: { keyboard: ['KeyG'], gamepad: [] },
      toggleAimMode: { keyboard: ['KeyT'], gamepad: [] },
    });
    expect(controls.activateShield.gamepad).toEqual(['button:6']);
    expect(controls.dash.gamepad).toEqual(['button:1']);
    expect(controls.toggleSpreadMode.gamepad).toEqual(['button:2']);
    expect(controls.toggleAimMode.gamepad).toEqual(['button:3']);
    expect(controls.vibration).toBe(true);
  });

  it('moves a save on the 18/10 table to the two sticks, keeping remaps', () => {
    const controls = load({
      moveUp: { keyboard: ['KeyW'], gamepad: ['axis:1:-', 'button:12'] },
      moveLeft: { keyboard: ['KeyA'], gamepad: ['axis:0:-', 'button:14'] },
      activateShield: { keyboard: ['KeyE'], gamepad: ['button:6'] },
      dash: { keyboard: ['ShiftLeft'], gamepad: ['button:0'] },
      vibration: true,
    });
    expect(controls.moveUp.gamepad).toEqual(['button:12']);
    expect(controls.moveLeft.gamepad).toEqual(['button:14']);
    expect(controls.activateShield.gamepad).toEqual(['button:6']);
    expect(controls.dash.gamepad).toEqual(['button:0']);
  });

  // LB (button 4) became the strafe and the shield's default LT (6); since
  // 9/12 LB strafes left on its own and the hold has no pad button.
  const pad = (gamepad) => ({ keyboard: [], gamepad });

  it('moves a shield still on LB to LT, and LB strafes left', () => {
    const controls = load({
      activateShield: { keyboard: ['KeyE'], gamepad: ['button:4'] },
      vibration: true,
    });
    expect(controls.activateShield.gamepad).toEqual(['button:6']);
    expect(controls.strafeLeft.gamepad).toEqual(['button:4']);
    expect(controls.strafeHold.gamepad).toEqual([]);
    expect(controls.strafeLeft.keyboard).toEqual(['KeyZ']);
    expect(controls.strafeRight.keyboard).toEqual(['KeyC']);
  });

  it('keeps a shield remapped elsewhere', () => {
    const controls = load({
      activateShield: pad(['button:11']),
      vibration: true,
    });
    expect(controls.activateShield.gamepad).toEqual(['button:11']);
    expect(controls.strafeLeft.gamepad).toEqual(['button:4']);
  });

  it('with LT already taken, the shield stays on LB and the strafe hold starts unbound', () => {
    const controls = load({
      activateShield: pad(['button:4']),
      dash: pad(['button:6']),
      vibration: true,
    });
    expect(controls.activateShield.gamepad).toEqual(['button:4']);
    expect(controls.dash.gamepad).toEqual(['button:6']);
    expect(controls.strafeHold.gamepad).toEqual([]);
  });

  it('the strafe takes no key or button another action holds', () => {
    const controls = load({
      activateShield: pad(['button:11']),
      dash: pad(['button:4']),
      toggleAimMode: { keyboard: ['KeyC'], gamepad: [] },
      vibration: true,
    });
    expect(controls.dash.gamepad).toEqual(['button:4']);
    expect(controls.strafeHold.gamepad).toEqual([]);
    expect(controls.toggleAimMode.keyboard).toEqual(['KeyC']);
    expect(controls.strafeRight.keyboard).toEqual([]);
    expect(controls.strafeLeft.keyboard).toEqual(['KeyZ']);
  });

  it('leaves a save made with the strafe as it is', () => {
    const controls = load({
      activateShield: pad(['button:4']),
      strafeHold: pad(['button:10']),
      vibration: true,
    });
    expect(controls.activateShield.gamepad).toEqual(['button:4']);
    expect(controls.strafeHold.gamepad).toEqual(['button:10']);
  });

  // Space holds the strafe on the keys; confirm (menus only) keeps it too.
  it('gives Space to the hold in a save from before the strafe', () => {
    const controls = load({ vibration: true });
    expect(controls.strafeHold.keyboard).toEqual(['Space']);
    expect(controls.confirm.keyboard).toEqual(['Enter', 'Space']);
  });

  it('gives Space to a hold saved without a key', () => {
    const controls = load({ strafeHold: pad(['button:4']), vibration: true });
    expect(controls.strafeHold.keyboard).toEqual(['Space']);
  });

  it('with Space on another flight action, the hold stays without a key', () => {
    const dash = { keyboard: ['Space'], gamepad: [] };
    [
      { dash, vibration: true },
      { dash, strafeHold: pad(['button:4']), vibration: true },
    ].forEach((saved) => {
      const controls = load(saved);
      expect(controls.dash.keyboard).toEqual(['Space']);
      expect(controls.strafeHold.keyboard).toEqual([]);
    });
  });

  it('keeps a key the player set for the hold', () => {
    const controls = load({
      strafeHold: { keyboard: ['KeyX'], gamepad: ['button:4'] },
      vibration: true,
    });
    expect(controls.strafeHold.keyboard).toEqual(['KeyX']);
  });

  // 9/12: LB and RB strafe, RT dashes; the hold has no pad button.
  const SHOULDERS = {
    strafeLeft: ['button:4'],
    strafeRight: ['button:5'],
    strafeHold: [],
    dash: ['button:7'],
    activateShield: ['button:6'],
  };
  const padOf = (controls) =>
    Object.fromEntries(
      Object.keys(SHOULDERS).map((key) => [key, controls[key].gamepad])
    );

  it('moves a save on the old pad defaults (hold LB, dash RB) to the bumpers', () => {
    const controls = load({
      strafeLeft: { keyboard: ['KeyZ'], gamepad: [] },
      strafeRight: { keyboard: ['KeyC'], gamepad: [] },
      strafeHold: { keyboard: ['Space'], gamepad: ['button:4'] },
      activateShield: { keyboard: ['KeyE'], gamepad: ['button:6'] },
      dash: { keyboard: ['ShiftLeft'], gamepad: ['button:5'] },
      vibration: true,
    });
    expect(padOf(controls)).toEqual(SHOULDERS);
    expect(controls.strafeHold.keyboard).toEqual(['Space']);
  });

  it('moves a save from 20/11 (shield LB, dash RB, no strafe) to the bumpers', () => {
    const controls = load({
      activateShield: { keyboard: ['KeyE'], gamepad: ['button:4'] },
      dash: { keyboard: ['ShiftLeft'], gamepad: ['button:5'] },
      vibration: true,
    });
    expect(padOf(controls)).toEqual(SHOULDERS);
  });

  it('moves the older pad tables to the bumpers too', () => {
    const on1810 = load({
      moveUp: { keyboard: ['KeyW'], gamepad: ['axis:1:-', 'button:12'] },
      activateShield: { keyboard: ['KeyE'], gamepad: ['button:6'] },
      dash: { keyboard: ['ShiftLeft'], gamepad: ['button:7'] },
      vibration: true,
    });
    expect(padOf(on1810)).toEqual(SHOULDERS);
    const before1810 = load({
      activateShield: { keyboard: ['KeyE'], gamepad: ['button:2', 'button:4'] },
      dash: { keyboard: ['ShiftLeft'], gamepad: ['button:5'] },
    });
    expect(padOf(before1810)).toEqual(SHOULDERS);
  });

  // Saves as the old Settings screen wrote them: both strafe sides unbound.
  const oldSave = (pads) =>
    load({
      strafeLeft: pad([]),
      strafeRight: pad([]),
      strafeHold: pad(['button:4']),
      activateShield: pad(['button:6']),
      dash: pad(['button:5']),
      vibration: true,
      ...Object.fromEntries(
        Object.entries(pads).map(([action, buttons]) => [action, pad(buttons)])
      ),
    });

  it('moves a save with the dash put on X by hand to the bumpers, the dash kept on X', () => {
    const controls = oldSave({ dash: ['button:2'], toggleSpreadMode: [] });
    expect(padOf(controls)).toEqual({ ...SHOULDERS, dash: ['button:2'] });
  });

  it('leaves the pad as saved when the shield on RT keeps the dash off it', () => {
    const controls = oldSave({ activateShield: ['button:7'] });
    expect(padOf(controls)).toEqual({
      strafeLeft: [],
      strafeRight: [],
      strafeHold: ['button:4'],
      dash: ['button:5'],
      activateShield: ['button:7'],
    });
  });

  it('leaves the pad as saved when the hold was put on RB by hand', () => {
    const controls = oldSave({ strafeHold: ['button:5'], dash: [] });
    expect(padOf(controls)).toEqual({
      strafeLeft: [],
      strafeRight: [],
      strafeHold: ['button:5'],
      dash: [],
      activateShield: ['button:6'],
    });
  });

  it('moves a save never changed on the pad to the bumpers', () => {
    expect(padOf(oldSave({}))).toEqual(SHOULDERS);
  });

  it('leaves a save already on the bumpers as it is', () => {
    const controls = load({
      strafeLeft: pad(['button:4']),
      strafeRight: pad(['button:11']),
      strafeHold: pad(['button:5']),
      dash: pad(['button:7']),
      vibration: true,
    });
    expect(controls.strafeRight.gamepad).toEqual(['button:11']);
    expect(controls.strafeHold.gamepad).toEqual(['button:5']);
  });

  it("keeps the player's hold on LB and dash on RB, set on this build, through every load", () => {
    const settings = new SettingsSystem({ eventBus: createEventBusMock() });
    settings.setSetting('controls', 'strafeHold', pad(['button:4']));
    settings.setSetting('controls', 'dash', pad(['button:5']));
    expect(JSON.parse(localStorage.getItem(STORAGE_KEY)).version).toBe(1);

    for (let i = 0; i < 3; i += 1) {
      const { controls } = new SettingsSystem({
        eventBus: createEventBusMock(),
      }).values;
      expect(padOf(controls)).toEqual({
        strafeLeft: [],
        strafeRight: [],
        strafeHold: ['button:4'],
        dash: ['button:5'],
        activateShield: ['button:6'],
      });
    }
  });
});

describe('SettingsSystem rebinding a key another action holds', () => {
  let restoreDom;

  beforeEach(() => {
    restoreDom = installDomStubs();
  });

  afterEach(() => {
    restoreDom();
  });

  const create = (eventBus = createEventBusMock()) =>
    new SettingsSystem({ eventBus });

  it('takes the key from the flight action that had it', () => {
    const settings = create();
    settings.setSetting('controls', 'dash', {
      keyboard: ['KeyE', 'ShiftRight'],
      gamepad: ['button:5'],
    });
    expect(settings.getSetting('controls', 'dash').keyboard).toEqual([
      'KeyE',
      'ShiftRight',
    ]);
    expect(settings.getSetting('controls', 'activateShield').keyboard).toEqual(
      []
    );
  });

  it('takes a pad button the same way, and the loser stays unbound after a reload', () => {
    create().setSetting('controls', 'dash', {
      keyboard: ['ShiftLeft', 'ShiftRight'],
      gamepad: ['button:6'],
    });
    const shield = create().getSetting('controls', 'activateShield');
    expect(shield.gamepad).toEqual([]);
    expect(shield.keyboard).toEqual(['KeyE']);
  });

  it('lets a menu action keep sharing a key with a flight action', () => {
    const settings = create();
    settings.setSetting('controls', 'dash', {
      keyboard: ['Enter'],
      gamepad: ['button:5'],
    });
    settings.setSetting('controls', 'confirm', {
      keyboard: ['Enter', 'KeyE'],
      gamepad: [],
    });
    expect(settings.getSetting('controls', 'confirm').keyboard).toEqual([
      'Enter',
      'KeyE',
    ]);
    expect(settings.getSetting('controls', 'dash').keyboard).toEqual(['Enter']);
    expect(settings.getSetting('controls', 'activateShield').keyboard).toEqual([
      'KeyE',
    ]);
  });

  it('Reset Controls gives every action its default back', () => {
    const settings = create();
    settings.setSetting('controls', 'dash', {
      keyboard: ['KeyE', 'KeyW'],
      gamepad: ['button:6'],
    });
    settings.resetCategory('controls');
    expect(settings.getCategoryValues('controls')).toEqual(
      settings.defaults.controls
    );
  });

  it('tells the game once, with both changes', () => {
    const eventBus = createEventBusMock();
    const settings = create(eventBus);
    const heard = [];
    eventBus.on('settings-controls-changed', ({ values }) =>
      heard.push(values)
    );
    settings.setSetting('controls', 'dash', {
      keyboard: ['KeyE'],
      gamepad: ['button:5'],
    });
    expect(heard).toHaveLength(1);
    expect(heard[0].dash.keyboard).toEqual(['KeyE']);
    expect(heard[0].activateShield.keyboard).toEqual([]);
  });
});

describe('SettingsSystem with a save holding options that left', () => {
  let restoreDom;

  beforeEach(() => {
    restoreDom = installDomStubs();
  });

  afterEach(() => {
    restoreDom();
  });

  it('loads it, keeps Hit Markers off and drops the old key on the next save', () => {
    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({ gameplay: { damageNumbers: false, hitMarkers: false } })
    );
    const settings = new SettingsSystem({ eventBus: createEventBusMock() });
    expect(settings.getSetting('gameplay', 'hitMarkers')).toBe(false);

    settings.setSetting('gameplay', 'screenShake', 0.5);
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY)).gameplay;
    expect(saved.hitMarkers).toBe(false);
    expect(saved).not.toHaveProperty('damageNumbers');
  });

  it('loads a saved Reduced Particles, keeps Bloom off and drops it on the next save', () => {
    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({ graphics: { reducedParticles: true, bloom: false } })
    );
    const settings = new SettingsSystem({ eventBus: createEventBusMock() });
    expect(settings.getSetting('graphics', 'bloom')).toBe(false);

    settings.setSetting('graphics', 'postProcessing', false);
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY)).graphics;
    expect(saved.bloom).toBe(false);
    expect(saved).not.toHaveProperty('reducedParticles');
  });
});
