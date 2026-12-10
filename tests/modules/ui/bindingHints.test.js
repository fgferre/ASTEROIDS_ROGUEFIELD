import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { fillBindingHints } from '../../../src/modules/ui/bindingHints.js';
import { getSettingsSchema } from '../../../src/data/settingsSchema.js';

const html = readFileSync(
  new URL('../../../src/index.html', import.meta.url),
  'utf8'
);
const defaults = () =>
  Object.fromEntries(
    getSettingsSchema()
      .find((category) => category.id === 'controls')
      .fields.map((field) => [field.key, structuredClone(field.default)])
  );

// A <kbd> as fillBindingHints reads it: its marks and its device's holder.
const kbd = (text, binding, device, slot) => ({
  textContent: text,
  dataset: { binding, ...(slot === undefined ? {} : { bindingSlot: slot }) },
  closest: () => ({ dataset: { device } }),
});

describe('Key hints follow the bindings', () => {
  it('show a rebound key, and the default text again once it is restored', () => {
    const hints = {
      dash: kbd('Shift', 'dash', 'keyboard'),
      wasd: kbd('WASD', 'moveUp moveLeft moveDown moveRight', 'keyboard'),
      up: kbd('↑', 'moveUp', 'keyboard', '1'),
      pad: kbd('RT', 'dash', 'gamepad'),
    };
    const root = { querySelectorAll: () => Object.values(hints) };
    const controls = defaults();

    fillBindingHints(controls, root);
    expect(hints.dash.textContent).toBe('Shift');
    expect(hints.up.textContent).toBe('↑');

    controls.dash = { keyboard: ['KeyK', 'ShiftRight'], gamepad: ['button:2'] };
    controls.moveUp.keyboard = ['KeyI', 'ArrowUp'];
    fillBindingHints(controls, root);
    expect(hints.dash.textContent).toBe('K');
    expect(hints.pad.textContent).toBe('X');
    expect(hints.wasd.textContent).toBe('IASD');
    expect(hints.up.textContent).toBe('↑');

    fillBindingHints(defaults(), root);
    expect(hints.dash.textContent).toBe('Shift');
    expect(hints.pad.textContent).toBe('RT');
    expect(hints.wasd.textContent).toBe('WASD');
  });

  it('show a dash for an action with no key, hide an empty second slot, and show a key bound again', () => {
    const shield = kbd('E', 'activateShield', 'keyboard');
    const wasd = kbd('WASD', 'moveUp moveLeft moveDown moveRight', 'keyboard');
    const up2 = kbd('↑', 'moveUp', 'keyboard', '1');
    const root = { querySelectorAll: () => [shield, wasd, up2] };
    const controls = defaults();

    controls.activateShield.keyboard = [];
    controls.moveUp.keyboard = ['', 'ArrowUp'];
    controls.moveDown.keyboard = [];
    fillBindingHints(controls, root);
    expect(shield.hidden).toBe(false);
    expect(shield.textContent).toBe('—');
    expect(wasd.hidden).toBe(false);
    expect(wasd.textContent).toBe('AD');
    expect(up2.hidden).toBe(false);

    controls.moveUp.keyboard = [];
    fillBindingHints(controls, root);
    expect(up2.hidden).toBe(true);

    for (const action of ['moveUp', 'moveLeft', 'moveDown', 'moveRight'])
      controls[action].keyboard = [];
    fillBindingHints(controls, root);
    expect(wasd.hidden).toBe(false);
    expect(wasd.textContent).toBe('—');

    controls.activateShield.keyboard = ['KeyQ'];
    fillBindingHints(controls, root);
    expect(shield.hidden).toBe(false);
    expect(shield.textContent).toBe('Q');
  });

  it("show a pad that strafes on its hold its hold and the stick, not the bumpers'", () => {
    const line = (padStrafe, kbds = []) => ({
      dataset: { padStrafe },
      hidden: padStrafe === 'hold',
      kbds,
    });
    const hold = kbd('LB', 'strafeHold', 'gamepad');
    const lines = [line('bumpers'), line('hold', [hold])];
    const root = {
      querySelectorAll: (selector) =>
        selector === '[data-pad-strafe]' ? lines : [hold],
    };
    const controls = defaults();
    fillBindingHints(controls, root);
    expect(lines.map((l) => l.hidden)).toEqual([false, true]);

    // A save kept as it was: no bumper strafes, the hold on RB.
    controls.strafeLeft.gamepad = [];
    controls.strafeRight.gamepad = [];
    controls.strafeHold.gamepad = ['button:5'];
    fillBindingHints(controls, root);
    expect(lines.map((l) => l.hidden)).toEqual([true, false]);
    expect(hold.textContent).toBe('RB');
    const pauseHold = html.match(
      /<li data-pad-strafe="hold" hidden>\s*<kbd data-binding="strafeHold">LB<\/kbd> \+\s*<kbd>L-Stick<\/kbd> strafe/
    );
    expect(pauseHold).not.toBeNull();
  });

  // The menu's list left with the flight keys' manual (Felipe's pick C,
  // 28/11): the pause keeps it.
  it('are marked in the pause lists and the briefing', () => {
    expect(html.match(/<kbd data-binding="dash">Shift<\/kbd>/g)).toHaveLength(
      1
    );
    expect(html.match(/<kbd data-binding="dash">RT<\/kbd>/g)).toHaveLength(1);
    const briefing = html.slice(html.indexOf('id="flight-screen"'));
    expect(briefing).toMatch(/<kbd data-binding="strafeLeft">Z<\/kbd>/);
    expect(briefing).toMatch(/<kbd data-binding="strafeRight">RB<\/kbd>/);
  });
});
