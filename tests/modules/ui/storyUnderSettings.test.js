import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { mountScreens } from '../../__helpers__/screenRig.js';
import { STORY_LINE_LEAD_MS, STORY_MS } from '../../../src/core/cinematics.js';
import { RunCinematics } from '../../../src/modules/ui/runCinematics.js';
import { TransmissionQueue } from '../../../src/modules/ui/transmissions.js';

// Settings over the story before a campaign launch, opened by its key (F10)
// through the skip hold: the story's timers and its line on air stop under
// it, and go on from the same point when it closes. Never opened, the story
// keeps its exact length. The real cinematics, skip hold and transmission
// queue on the screens' rig.

describe('Settings over the story', () => {
  let rig;
  let cinematics;
  let renderer;
  let typed;
  beforeEach(() => {
    rig = mountScreens();
    renderer = {
      playStory: () => true,
      seekStory: vi.fn(),
      endStory: vi.fn(),
      playTravel: () => true,
      endTravel() {},
      endCinematic() {},
    };
    typed = [];
    rig.ui.transmissions = new TransmissionQueue(
      {
        isBannerBusy: () => false,
        showTransmission() {},
        typeTransmission: (text) => typed.push(text),
        hideTransmission() {},
      },
      () => {}
    );
    rig.ui.prefersReducedMotion = () => false;
    cinematics = new RunCinematics({
      eventBus: rig.bus,
      renderer: () => renderer,
      hud: () => ({ cancelBanner() {}, showLetterbox() {} }),
      holdSim: () => {},
      speak: (entry) => rig.ui.queueTransmission(entry),
      hush: () => rig.ui.transmissions.clear(),
      nextLine: () => rig.ui.transmissions.next(),
    });
    rig.cleanups.push(() => cinematics.stop());
    rig.fly();
    cinematics.armTravel({
      sector: 'debris-wake',
      source: 'campaign-launch-btn',
    });
    cinematics.startIntro();
  });
  afterEach(() => {
    expect(rig.errors()).toEqual([]);
    rig.destroy();
  });

  it('never opened, the story ends on its exact time', () => {
    expect(cinematics.kind).toBe('story');
    rig.wait(STORY_MS - 1);
    expect(cinematics.kind).toBe('story');
    rig.wait(1);
    expect(cinematics.kind).toBe('travel');
  });

  it('F10 stops the story and its line; Escape and a Space held from before it neither skip nor advance, and the story ends after what was left', () => {
    const before = STORY_LINE_LEAD_MS + 300;
    rig.wait(STORY_LINE_LEAD_MS);
    rig.dom.frame(); // the first line shows
    rig.wait(300);
    rig.dom.frame();
    const shown = typed.at(-1);
    expect(shown.length).toBeGreaterThan(0);
    rig.keyDown('Space'); // a hold begins
    rig.tap('F10');
    expect(rig.snapshot()).toMatchObject({ settings: true, top: 'settings' });

    rig.wait(STORY_MS * 2);
    rig.dom.frame();
    expect(typed.at(-1)).toBe(shown);
    expect(cinematics.kind).toBe('story');

    rig.tap('Escape');
    rig.keyUp('Space');
    rig.dom.frame();
    expect(rig.snapshot().settings).toBe(false);
    expect(renderer.seekStory).not.toHaveBeenCalled();
    expect(renderer.endStory).not.toHaveBeenCalled();
    rig.wait(STORY_MS - before - 1);
    expect(cinematics.kind).toBe('story');
    rig.wait(1);
    expect(cinematics.kind).toBe('travel');
  });
});
