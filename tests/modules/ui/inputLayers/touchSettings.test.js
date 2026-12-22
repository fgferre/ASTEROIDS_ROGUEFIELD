import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { FakeEvent } from '../../../__helpers__/domEvents.js';
import { mountScreens } from '../../../__helpers__/screenRig.js';
import { TouchControls } from '../../../../src/modules/input/touchControls.js';
import { listenForHold } from '../../../../src/modules/ui/skipHold.js';
import { runHolds } from '../../../../src/services/session/runHolds.js';

// The stick library reads the window on import; the buttons need none of it.
vi.mock('nipplejs', () => ({ default: { create: () => ({ on() {} }) } }));

// By touch, Settings opens over the cards, the chest, the briefing, the
// story's skip hold and the end screens from a button in the pause button's
// corner (their layers' `settingsButton`), as F10 or the pad's View there; with keys or a pad, no such button.

function touchControls(rig, declared) {
  const touch = new TouchControls({
    input: rig.input,
    player: {},
    eventBus: rig.bus,
    settings: rig.ui.settings,
    declared,
  });
  rig.input.touch = touch;
  touch.start();
  if (!declared) {
    // Touch play was on once (the button is built), then a key took over.
    touch.show(true);
    touch.show(false);
  }
  return touch;
}

const shown = (touch) =>
  Boolean(touch.settingsButton) && !touch.settingsButton.hidden;

function tap(target) {
  const init = { bubbles: true, pointerId: 1, isTrusted: true };
  target.dispatchEvent(new FakeEvent('pointerdown', init));
  target.dispatchEvent(new FakeEvent('pointerup', init));
}

describe('the touch Settings button over the cards and the ending', () => {
  let rig;
  beforeEach(() => (rig = mountScreens()));
  afterEach(() => {
    expect(rig.errors()).toEqual([]);
    rig.destroy();
  });

  it('shows over the cards by touch, not in flight (the pause button is there)', () => {
    const touch = touchControls(rig, true);
    rig.fly();
    rig.bus.emit('screen-changed', { screen: 'playing' });
    expect(shown(touch)).toBe(false);
    rig.open.levelUp();
    expect(shown(touch)).toBe(true);
  });

  it('never shows with keys or a pad', () => {
    const touch = touchControls(rig, false);
    rig.open.levelUp();
    expect(shown(touch)).toBe(false);
    rig.open.choice();
    expect(shown(touch)).toBe(false);
  });

  it('a tap opens Settings over the cards and picks no card; closed, the same cards are back, the run still held', () => {
    const touch = touchControls(rig, true);
    rig.open.levelUp();
    tap(touch.settingsButton);
    const open = rig.snapshot();
    expect(open.settings).toBe(true);
    expect(open.picked).toBe('');
    expect(shown(touch)).toBe(false);
    rig.tap('Escape');
    const closed = rig.snapshot();
    expect(closed.settings).toBe(false);
    expect(closed.levelUp).toBe(true);
    expect(closed.picked).toBe('');
    expect(runHolds.has('levelup')).toBe(true);
    expect(rig.input.isGameRunning()).toBe(false);
    expect(shown(touch)).toBe(true);
  });

  it('opens Settings over the choice, and is gone once an ending is picked', () => {
    const touch = touchControls(rig, true);
    rig.open.choice();
    tap(touch.settingsButton);
    expect(rig.snapshot().settings).toBe(true);
    expect(shown(touch)).toBe(false);
    rig.tap('Escape');
    expect(shown(touch)).toBe(true);
    rig.ui.runEndScreens.chooseEnding('severance');
    expect(rig.snapshot().choice).toBe(false);
    expect(shown(touch)).toBe(false);
  });

  it('shows over the chest and the flight briefing, and a tap opens Settings over each; closed, each still answers', () => {
    const touch = touchControls(rig, true);
    rig.open.chest();
    expect(shown(touch)).toBe(true);
    tap(touch.settingsButton);
    expect(rig.snapshot().settings).toBe(true);
    rig.tap('Escape');
    expect(rig.snapshot().chest).toBe(true);
    rig.ui.chestCeremony.continue();
    expect(rig.snapshot().chest).toBe(false);
    rig.open.briefing();
    expect(shown(touch)).toBe(true);
    tap(touch.settingsButton);
    expect(rig.snapshot().settings).toBe(true);
    rig.tap('Escape');
    expect(rig.snapshot().briefing).toBe(true);
    rig.ui.flightBriefing.continue();
    expect(rig.snapshot().briefing).toBe(false);
  });

  it('shows over the skip hold, not where it keeps Settings out; a tap opens Settings and the hold still skips after', () => {
    const touch = touchControls(rig, true);
    rig.fly();
    const onSkip = vi.fn();
    const unbind = listenForHold(onSkip, vi.fn());
    rig.cleanups.push(unbind);
    expect(shown(touch)).toBe(true);
    tap(touch.settingsButton);
    expect(rig.snapshot().settings).toBe(true);
    rig.tap('Escape');
    expect(rig.snapshot().settings).toBe(false);
    unbind();
    expect(shown(touch)).toBe(false);
    rig.cleanups.push(listenForHold(vi.fn(), vi.fn(), { noSettings: true }));
    expect(shown(touch)).toBe(false);
  });

  it('shows over the game-over and the victory screens, and a tap opens Settings over each', () => {
    const touch = touchControls(rig, true);
    rig.fly();
    rig.state.screen = 'gameover';
    rig.ui.runEndScreens.showGameOverScreen({ data: { wave: 3 } });
    rig.wait();
    expect(shown(touch)).toBe(true);
    tap(touch.settingsButton);
    expect(rig.snapshot().settings).toBe(true);
    rig.tap('Escape');
    expect(shown(touch)).toBe(true);
    rig.ui.runEndScreens.markClosed();
    rig.state.screen = 'victory';
    rig.ui.runEndScreens.showVictoryScreen({ data: {} }, 'severance');
    rig.wait();
    expect(shown(touch)).toBe(true);
    tap(touch.settingsButton);
    expect(rig.snapshot().settings).toBe(true);
  });

  it('shows over the end credits, and a tap opens Settings over them; closed, they roll on to their end', () => {
    const touch = touchControls(rig, true);
    const done = rig.open.endCredits();
    expect(shown(touch)).toBe(true);
    tap(touch.settingsButton);
    expect(rig.snapshot()).toMatchObject({ endCredits: true, settings: true });
    rig.tap('Escape');
    expect(rig.snapshot()).toMatchObject({ endCredits: true, settings: false });
    expect(shown(touch)).toBe(true);
    rig.ui.runEndScreens.endCredits.finish();
    expect(done).toHaveBeenCalledTimes(1);
    expect(shown(touch)).toBe(false);
  });

  it('is out of the keys’ focus order', () => {
    const touch = touchControls(rig, true);
    rig.open.levelUp();
    expect(touch.settingsButton.tabIndex).toBe(-1);
  });
});
