import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { FakeEvent } from '../../__helpers__/domEvents.js';
import { PAD, mountScreens } from '../../__helpers__/screenRig.js';
import { REVELATION_BEATS, endingBeats } from '../../../src/core/cinematics.js';
import {
  RunCinematics,
  beatTiming,
} from '../../../src/modules/ui/runCinematics.js';
import { HOLD_MS } from '../../../src/modules/ui/skipHold.js';
import {
  endingTransmissions,
  revelationTransmissions,
} from '../../../src/modules/ui/transmissions.js';

// Settings over the ending's acts, opened by the pad as over every scene:
// the act stops under it (core/sceneClock.js) and goes on when it closes,
// the run is not paused, the skip does nothing, and a screen opened under
// it (the choice of an act already over) hears nothing until it closes.
// The real cinematics and skip hold on the screens' rig.

const actMs = (beats, lines) =>
  beats.reduce((sum, beat) => sum + beatTiming(beat, lines).durationMs, 0);

describe("Settings over the ending's acts", () => {
  let rig;
  let cinematics;
  beforeEach(() => {
    rig = mountScreens();
    cinematics = new RunCinematics({
      eventBus: rig.bus,
      renderer: () => ({ playEndingBeat: () => true, endCinematic() {} }),
      hud: () => ({ cancelBanner() {}, showLetterbox() {} }),
      holdSim: () => {},
    });
    rig.cleanups.push(() => cinematics.stop());
    // The Warden fell: the session is won, the screen still in flight.
    rig.fly();
    rig.state.sessionState = 'victory';
  });
  afterEach(() => {
    expect(rig.errors()).toEqual([]);
    rig.destroy();
  });

  // First in the file: the SKIP hint is built once per module, in the page
  // of the first test that shows it.
  it('under Settings in act 1 the SKIP button takes no tap or hold', () => {
    cinematics.startRevelation();
    rig.tap('KeyW'); // shows the hint
    const button = rig.dom.document.querySelector('.skip-hold__button');
    rig.send('pad:VIEW');
    const init = { bubbles: true, pointerId: 1, isTrusted: true };
    button.dispatchEvent(new FakeEvent('pointerdown', init));
    button.dispatchEvent(new FakeEvent('pointerup', init));
    button.dispatchEvent(new FakeEvent('pointerdown', init));
    rig.wait(HOLD_MS + 100);
    rig.dom.frame();
    button.dispatchEvent(new FakeEvent('pointerup', init));
    expect(rig.snapshot().settings).toBe(true);
    expect(cinematics.act.at).toBe(0);
  });

  it('opens over act 1 with the run going on, and neither a hold begun before it nor one under it skips', () => {
    cinematics.startRevelation();
    rig.keyDown('Space'); // a hold begins
    rig.send('pad:VIEW');
    expect(rig.snapshot()).toMatchObject({ settings: true, top: 'settings' });
    expect(rig.state.paused).toBe(false);
    rig.wait(HOLD_MS + 100);
    rig.dom.frame();
    rig.keyUp('Space');
    rig.gamepad.set({ pressed: [PAD.START] });
    rig.dom.frame();
    rig.wait(HOLD_MS + 100);
    rig.dom.frame();
    rig.gamepad.set({ pressed: [] });
    rig.dom.frame();
    expect(cinematics.kind).toBe('revelation');
    expect(cinematics.act.at).toBe(0);
    rig.tap('Escape');
    expect(rig.snapshot().settings).toBe(false);
    expect(rig.state.paused).toBe(false);
    expect(cinematics.act.at).toBe(0);
  });

  it('act 1 stops under Settings for as long as it is up, and goes on from the same point when it closes', () => {
    cinematics.startRevelation();
    const beatMs = beatTiming(
      REVELATION_BEATS[0],
      revelationTransmissions()
    ).durationMs;
    rig.wait(beatMs - 500);
    rig.send('pad:VIEW');
    rig.wait(actMs(REVELATION_BEATS, revelationTransmissions()) + 1000);
    expect(cinematics).toMatchObject({ kind: 'revelation', act: { at: 0 } });
    rig.tap('Escape');
    rig.wait(499);
    expect(cinematics.act.at).toBe(0);
    rig.wait(1);
    expect(cinematics.act.at).toBe(1);
  });

  it('act 1 played out before the choice is due, then Settings: the choice opens under it and no key, pad or confirm picks until Settings closes', async () => {
    cinematics.startRevelation();
    rig.wait(actMs(REVELATION_BEATS, revelationTransmissions()) + 450);
    expect(cinematics).toMatchObject({ kind: 'revelation', act: null });
    rig.send('pad:VIEW');
    // The session opens its screen after the spoils.
    rig.state.screen = 'victory';
    cinematics.deferUntilEpilogueEnds(() =>
      rig.ui.runEndScreens.showEndingChoice({ data: {} })
    );
    rig.wait(); // the choice's lockout
    expect(cinematics.kind).toBe(null);
    expect(rig.snapshot()).toMatchObject({
      choice: true,
      settings: true,
      top: 'settings',
    });
    expect(rig.snapshot().focus).toMatch(/^settings:/);
    for (const input of [
      'Digit1',
      'Digit2',
      'ArrowRight',
      'Enter+click',
      'Space+click',
      'pad:A',
      'pad:RIGHT',
      'bus:confirm',
    ]) {
      await rig.effects(() => rig.send(input));
    }
    expect(rig.snapshot()).toMatchObject({ choice: true, ending: '' });

    rig.tap('Escape');
    expect(rig.snapshot()).toMatchObject({ settings: false, top: 'ending' });
    // Nothing is focused under it: the pad's first press finds the first
    // option, and only then does a press pick.
    expect(rig.snapshot().focus).toBe('body');
    expect(await rig.effects(() => rig.send('pad:A'))).toMatchObject({
      focus: 'ending:severance',
    });
    expect(rig.snapshot()).toMatchObject({ choice: true, ending: '' });
    rig.tap('Digit2');
    expect(rig.snapshot().ending).toBe('stewardship');
  });

  it('act 1 skipped before the choice is due, then Settings: the choice asked for opens under it', () => {
    cinematics.startRevelation();
    rig.send('hold:Space');
    expect(cinematics).toMatchObject({ kind: 'revelation', act: null });
    rig.send('pad:VIEW');
    expect(rig.snapshot().settings).toBe(true);
    rig.state.screen = 'victory';
    cinematics.deferUntilEpilogueEnds(() =>
      rig.ui.runEndScreens.showEndingChoice({ data: {} })
    );
    rig.wait();
    expect(rig.snapshot()).toMatchObject({ choice: true, top: 'settings' });
    rig.tap('Digit1');
    rig.send('pad:A');
    expect(rig.snapshot()).toMatchObject({ choice: true, ending: '' });
  });

  it('act 2 stops under Settings: the credits roll only once it has closed and the act played on', () => {
    rig.state.screen = 'victory';
    const done = vi.fn();
    cinematics.playEnding('severance', () =>
      rig.ui.runEndScreens.endCredits.play(done)
    );
    const act = actMs(
      endingBeats('severance'),
      endingTransmissions('severance')
    );
    rig.send('pad:VIEW');
    rig.wait(act + 1000);
    expect(rig.snapshot()).toMatchObject({ endCredits: false, settings: true });
    rig.tap('Escape');
    rig.wait(act);
    expect(rig.snapshot()).toMatchObject({
      endCredits: true,
      settings: false,
      top: 'end-credits',
    });
  });

  it('the end credits stop rolling under Settings and roll on when it closes', () => {
    rig.state.screen = 'victory';
    const done = vi.fn();
    rig.ui.runEndScreens.endCredits.play(done);
    const roll = rig.ui.runEndScreens.endCredits.refs.roll;
    expect(roll.style.animationPlayState).toBe('');
    rig.send('pad:VIEW');
    expect(rig.snapshot().settings).toBe(true);
    expect(roll.style.animationPlayState).toBe('paused');
    rig.tap('Escape');
    expect(roll.style.animationPlayState).toBe('');
    rig.tap('Enter');
    expect(done).toHaveBeenCalledTimes(1);
  });
});
