import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  AAAHudLayout,
  TIMED_NOTICE_MS,
  bossSegments,
  comboTier,
  damageArcAngle,
  edgeArrow,
  spreadEdgeArrows,
} from '../../../src/modules/ui/AAAHudLayout.js';
import { PICKUP_KINDS } from '../../../src/data/pickups.js';
import { bossRushStageTitle } from '../../../src/data/layers.js';
import { WEAPONS } from '../../../src/data/weapons.js';
import { getInstrument } from '../../../src/modules/ui/hud/instruments/registry.js';
import { getHudCss } from '../../../src/modules/ui/hud/hudStyles.js';
import {
  fakeDocument,
  fakeElement as fakeHudElement,
} from '../../__helpers__/fakeHudDom.js';

describe('AAAHudLayout combo tier', () => {
  it('steps the combo color with the multiplier the progression system produces', () => {
    // ProgressionSystem: multiplier = 1 + (combo - 1) * 0.1, capped at 2.0.
    const tierAt = (combo) => comboTier(Math.min(2, 1 + (combo - 1) * 0.1));
    expect([1, 2, 3].map(tierAt)).toEqual(['text', 'text', 'text']);
    expect([4, 5, 6, 7].map(tierAt)).toEqual([
      'status',
      'status',
      'status',
      'status',
    ]);
    expect([8, 9, 10].map(tierAt)).toEqual(['xp', 'xp', 'xp']);
    expect([11, 30].map(tierAt)).toEqual(['boss', 'boss']);
  });
});

// The node test environment has no DOM: just enough element for the chips.
function fakeElement() {
  const classes = new Set();
  const el = {
    parent: null,
    children: [],
    textContent: '',
    dataset: {},
    style: {
      setProperty(name, value) {
        this[name] = value;
      },
    },
    classList: {
      add: (name) => classes.add(name),
      remove: (name) => classes.delete(name),
      contains: (name) => classes.has(name),
      toggle: (name, on) => (on ? classes.add(name) : classes.delete(name)),
    },
    set className(value) {
      classes.clear();
      value.split(' ').forEach((name) => classes.add(name));
    },
    appendChild(child) {
      child.parent = el;
      el.children.push(child);
      return child;
    },
    remove() {
      if (el.parent) {
        el.parent.children = el.parent.children.filter((c) => c !== el);
      }
      el.parent = null;
    },
  };
  return el;
}

describe('AAAHudLayout classic build panel', () => {
  let hud;
  let part;
  beforeEach(() => {
    vi.stubGlobal('document', fakeDocument());
    const container = fakeHudElement();
    const build = Object.create(getInstrument('build', 'classic'));
    build.mount(container);
    hud = new AAAHudLayout();
    hud._instruments = new Map([['build', build]]);
    part = (selector) => container.querySelector(selector);
    pips = container.querySelectorAll('.beam-pip');
  });
  afterEach(() => vi.unstubAllGlobals());

  let pips;
  const filledPips = () =>
    pips.filter((pip) => pip.classList.contains('is-filled')).length;

  const weaponState = (weaponId, shotsToBeam = null, beamEvery = null) => ({
    weaponId,
    name: WEAPONS[weaponId].name,
    chip: WEAPONS[weaponId].chip,
    beamEvery,
    shotsToBeam,
    evolutions: [],
  });

  const update = (weapon, more = {}) =>
    hud.updateBuild({
      weapon,
      families: {},
      spreadMode: 'concentrated',
      aimMode: 'auto',
      dash: 0,
      ...more,
    });

  it('names the weapon and fills a pip per shot toward the Harmonic beam', () => {
    update(weaponState('lance'));
    expect(part('#ui-weapon-name').textContent).toBe('LANCE');
    expect(part('#ui-beam-pips').classList.contains('is-hidden')).toBe(true);

    // Beam every 4th shot: shotsToBeam 4 → 1 fills 0 → 3 pips.
    const pipsAt = (shotsToBeam) => {
      update(weaponState('harmonic', shotsToBeam, 4));
      return filledPips();
    };
    expect([4, 3, 2, 1].map(pipsAt)).toEqual([0, 1, 2, 3]);
    expect(part('#ui-weapon-name').textContent).toBe('HARMONIC');
    expect(part('#ui-beam-pips').classList.contains('is-hidden')).toBe(false);
  });

  it('names a lance form by the held weapon’s own name for it', () => {
    update({
      ...weaponState('seeker-swarm'),
      evolutions: [
        { id: 'incendiary', family: 'thermal', apex: false, short: 'INC' },
      ],
    });
    expect(part('#ui-evolutions').children.map((c) => c.textContent)).toEqual([
      'THERMITE',
    ]);
  });

  it('shows two pips when the Overcharge Coil brings the beam every 3rd shot', () => {
    update(weaponState('harmonic', 3, 3));
    const shown = pips.filter((pip) => !pip.classList.contains('is-hidden'));
    expect(shown).toHaveLength(2);
    expect(filledPips()).toBe(0);
    update(weaponState('harmonic', 1, 3));
    expect(filledPips()).toBe(2);
  });

  it('reads the weapon name from the weapon state: the Scatter Coil has no pips', () => {
    update(weaponState('scatter'));
    expect(part('#ui-weapon-name').textContent).toBe('SCATTER');
    expect(part('#ui-beam-pips').classList.contains('is-hidden')).toBe(true);
  });

  it('adds a family-coloured chip when the weapon evolves', () => {
    const state = weaponState('lance');
    const evolutions = part('#ui-evolutions');
    update(state);
    expect(evolutions.children).toHaveLength(0);

    update({
      ...state,
      evolutions: [{ family: 'thermal', id: 'incendiary', name: 'x' }],
    });
    const [chip] = evolutions.children;
    expect(chip.textContent).toBe('INCENDIARY');
    expect(chip.style['--family-color']).toBeTruthy();

    // A new run clears the evolutions and their chips.
    update(state);
    expect(evolutions.children).toHaveLength(0);
  });

  it('swaps the chip for a brighter APEX chip when the family reaches its Apex', () => {
    const state = weaponState('lance');
    update({
      ...state,
      evolutions: [{ family: 'thermal', id: 'incendiary', name: 'x' }],
    });
    update({
      ...state,
      evolutions: [
        { family: 'thermal', id: 'solar-flare', apex: true, short: 'FLARE' },
      ],
    });
    const chips = part('#ui-evolutions').children;
    expect(chips).toHaveLength(1);
    expect(chips[0].textContent).toBe('APEX FLARE');
    expect(chips[0].classList.contains('is-apex')).toBe(true);
  });

  it('counts the Overcharge chip down and removes it at zero', () => {
    const { label, duration, color } = PICKUP_KINDS.overcharge;
    const buffs = part('#ui-buffs');
    hud.startBuff('overcharge', label, duration, color);
    update(weaponState('lance'));
    const [chip] = buffs.children;
    const [text, meter] = chip.children;
    expect(text.textContent).toBe('OVERCHARGE 8.0s');

    hud.tickBuffs(0.1);
    update(weaponState('lance'));
    expect(text.textContent).toBe('OVERCHARGE 7.9s');
    expect(meter.children[0].style.transform).toBe(`scaleX(${7.9 / duration})`);

    hud.tickBuffs(duration);
    update(weaponState('lance'));
    expect(buffs.children).toHaveLength(0);
  });

  it('reads MANUAL while the right stick aims, AUTO after', () => {
    hud.setAimStick(true);
    update(weaponState('lance'));
    expect(part('#ui-aim-mode').textContent).toBe('MANUAL');
    hud.setAimStick(false);
    update(weaponState('lance'));
    expect(part('#ui-aim-mode').textContent).toBe('AUTO');
  });

  it('flashes the weapon chip once per beam fired', () => {
    update(weaponState('harmonic', 4));
    expect(part('#ui-weapon-chip').classList.contains('is-beam')).toBe(false);
    hud.flashBeam();
    update(weaponState('harmonic', 4));
    expect(part('#ui-weapon-chip').classList.contains('is-beam')).toBe(true);
  });
});

describe('AAAHudLayout layer modifier', () => {
  beforeEach(() => {
    vi.useFakeTimers({
      toFake: ['setTimeout', 'clearTimeout', 'performance'],
    });
    vi.stubGlobal('window', {
      setTimeout: (fn, ms) => setTimeout(fn, ms),
      clearTimeout: (id) => clearTimeout(id),
    });
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it('shows the MODIFIER banner in its colour once the LAYER banner ends', () => {
    const hud = new AAAHudLayout();
    hud.els = {
      layerBanner: fakeElement(),
      layerBannerTitle: fakeElement(),
      layerBannerSub: fakeElement(),
      layerBannerNote: fakeElement(),
    };
    hud.showLayerBanner(17);
    hud.showModifierBanner('Glass Field', '#5eead4');
    vi.advanceTimersByTime(0);
    expect(hud.els.layerBannerTitle.textContent).toBe('LAYER 17');

    vi.advanceTimersByTime(1250);

    const banner = hud.els.layerBanner;
    expect(hud.els.layerBannerTitle.textContent).toBe('MODIFIER');
    expect(hud.els.layerBannerSub.textContent).toBe('Glass Field');
    expect(banner.classList.contains('is-modifier')).toBe(true);
    expect(banner.style['--modifier-color']).toBe('#5eead4');
  });

  it('shows the arrival note under the subtitle, then clears it for a banner without one', () => {
    const hud = new AAAHudLayout();
    hud.els = {
      layerBanner: fakeElement(),
      layerBannerTitle: fakeElement(),
      layerBannerSub: fakeElement(),
      layerBannerNote: fakeElement(),
    };
    hud.showLayerBanner(1, { chapter: 'CHAPTER I', context: 'A scrapyard.' });
    vi.advanceTimersByTime(0);
    expect(hud.els.layerBannerNote.textContent).toBe('A scrapyard.');
    hud.showSurgeBanner('Rockfall');
    vi.advanceTimersByTime(0);
    expect(hud.els.layerBannerNote.textContent).toBe('');
  });

  it('shows an EVENT that falls with a SURGE after it, not over it', () => {
    const hud = new AAAHudLayout();
    hud.els = {
      layerBanner: fakeElement(),
      layerBannerTitle: fakeElement(),
      layerBannerSub: fakeElement(),
      layerBannerNote: fakeElement(),
    };
    hud.showSurgeBanner('Rockfall');
    hud.showFieldEventBanner('Solar Flare');
    vi.advanceTimersByTime(0);
    expect(hud.els.layerBannerTitle.textContent).toBe('SURGE');
    expect(hud.els.layerBannerSub.textContent).toBe('Rockfall');

    vi.advanceTimersByTime(1250);
    expect(hud.els.layerBannerTitle.textContent).toBe('EVENT');
    expect(hud.els.layerBannerSub.textContent).toBe('Solar Flare');
    expect(hud.isBannerBusy()).toBe(true);
  });

  it('titles a Boss Rush Warden banner BOSS RUSH over its stage', () => {
    const hud = new AAAHudLayout();
    hud.els = {
      layerBanner: fakeElement(),
      layerBannerTitle: fakeElement(),
      layerBannerSub: fakeElement(),
      layerBannerNote: fakeElement(),
    };
    hud.showLayerBanner(5, {
      boss: true,
      title: 'BOSS RUSH',
      chapter: bossRushStageTitle(1),
    });
    vi.advanceTimersByTime(0);

    expect(hud.els.layerBannerTitle.textContent).toBe('BOSS RUSH');
    expect(hud.els.layerBannerSub.textContent).toBe('WARDEN 1 OF 3 — PRIME');
    expect(hud.els.layerBanner.classList.contains('is-boss')).toBe(true);
  });

  it('scales the radar range for Dense Fog and back', () => {
    const hud = new AAAHudLayout();
    hud.setRadarRange(0.5);
    expect(hud.radarRangeFactor).toBe(0.5);
    hud.setRadarRange(1);
    expect(hud.radarRangeFactor).toBe(1);
  });
});

describe('AAAHudLayout damage direction', () => {
  it('points the arc from the ship toward the source in screen space', () => {
    const ship = { x: 400, y: 300 };
    expect(damageArcAngle(ship, { x: 500, y: 300 })).toBeCloseTo(0);
    expect(damageArcAngle(ship, { x: 400, y: 200 })).toBeCloseTo(-Math.PI / 2);
    expect(damageArcAngle(ship, { x: 300, y: 400 })).toBeCloseTo(
      (3 * Math.PI) / 4
    );
    expect(damageArcAngle(ship, { x: 400, y: 300 })).toBeNull();
    expect(damageArcAngle(ship, null)).toBeNull();
  });

  it('measures the angle in real screen proportions on a 16:9 screen', () => {
    // 100 screen points across are 100 × (16/9 ÷ 4/3) as tall ones there
    const stretch = 16 / 9 / (4 / 3);
    expect(
      damageArcAngle({ x: 400, y: 300 }, { x: 500, y: 200 }, stretch)
    ).toBeCloseTo(Math.atan2(-100, 100 * stretch));
  });
});

describe('AAAHudLayout off-screen arrows', () => {
  let hud;
  beforeEach(() => {
    vi.stubGlobal('document', { createElement: fakeElement });
    hud = new AAAHudLayout();
    hud.els = { direction: fakeElement() };
    hud._createDirectionPools();
  });
  afterEach(() => vi.unstubAllGlobals());

  const visible = () =>
    hud._arrowPool.filter(({ el }) => el.style.display !== 'none');

  it('hides the arrow while the target is on screen', () => {
    hud.updateEdgeArrows([{ kind: 'warden', x: 120, y: 80, distance: 300 }]);
    expect(visible()).toHaveLength(0);
  });

  it('pins the arrow to the edge facing an off-screen target', () => {
    hud.updateEdgeArrows([
      { kind: 'warden', x: 1400, y: 300, distance: 812 },
      { kind: 'herald', x: 400, y: -500, distance: 640 },
      { kind: 'pickup', x: -60, y: 320, color: '#ffd700' },
    ]);
    const [warden, herald, pickup] = visible();
    expect(visible()).toHaveLength(3);
    expect(warden.el.dataset.edge).toBe('right');
    expect(warden.label.textContent).toBe('810m');
    expect(herald.el.dataset.edge).toBe('top');
    expect(herald.el.dataset.kind).toBe('herald');
    expect(pickup.el.dataset.edge).toBe('left');
    expect(pickup.el.style['--arrow-color']).toBe('#ffd700');
    expect(pickup.label.textContent).toBe('');

    // Back on screen: the arrow goes away.
    hud.updateEdgeArrows([{ kind: 'warden', x: 600, y: 300 }]);
    expect(visible()).toHaveLength(0);
  });

  it('points in real screen proportions on a 16:9 screen', () => {
    const none = { w: 0, h: 0 };
    hud._panelCorners = {
      width: (600 * 16) / 9,
      topLeft: none,
      topRight: none,
      bottomLeft: none,
      bottomRight: none,
    };
    // 800 screen points right of the centre and 600 up
    hud.updateEdgeArrows([{ kind: 'warden', x: 1200, y: -300 }]);
    const angle = Math.atan2(-600, (800 * 16) / 9 / (4 / 3));
    expect(visible()[0].glyph.style.transform).toBe(
      `rotate(${angle.toFixed(3)}rad)`
    );
  });
});

describe('AAAHudLayout off-screen arrows around the panels', () => {
  const corners = {
    topLeft: { w: 220, h: 120 },
    topRight: { w: 230, h: 240 },
    bottomLeft: { w: 260, h: 110 },
    bottomRight: { w: 250, h: 130 },
  };

  it('slides the arrow along its edge off the corner panels', () => {
    const upLeft = edgeArrow({ x: -500, y: -400 }, 800, 600, 28, corners);
    expect(upLeft).toMatchObject({ edge: 'top', x: 248, y: 28 });
    const right = edgeArrow({ x: 1400, y: 50 }, 800, 600, 28, corners);
    expect(right).toMatchObject({ edge: 'right', x: 772, y: 268 });
    // Between the panels it stays where it points.
    const below = edgeArrow({ x: 400, y: 900 }, 800, 600, 28, corners);
    expect(below).toMatchObject({ edge: 'bottom', x: 400, y: 572 });
  });

  it('steps the farther of two arrows on one panel along the edge', () => {
    const far = {
      ...edgeArrow({ x: -500, y: -400 }, 800, 600, 28, corners),
      distance: 900,
    };
    const near = {
      ...edgeArrow({ x: -300, y: -600 }, 800, 600, 28, corners),
      distance: 400,
    };
    const other = {
      ...edgeArrow({ x: 1400, y: 50 }, 800, 600, 28, corners),
      distance: 1200,
    };
    spreadEdgeArrows([far, near, other], 800, 600);
    expect(near).toMatchObject({ edge: 'top', x: 248, y: 28 });
    expect(far).toMatchObject({ edge: 'top', x: 278, y: 28 });
    // Alone on its edge, it stays put.
    expect(other).toMatchObject({ edge: 'right', x: 772, y: 268 });
  });
});

describe('AAAHudLayout boss bar segments', () => {
  it('splits a Warden bar at its phase thresholds and marks the current phase', () => {
    const at = (phase) => bossSegments(3, phase, [0.66, 0.33]);
    expect(at(0).map(({ left, width }) => [left, width])).toEqual([
      [0, 33],
      [33, 33],
      [66, 34],
    ]);
    expect(at(0).map((seg) => seg.state)).toEqual([
      'ahead',
      'ahead',
      'current',
    ]);
    expect(at(1).map((seg) => seg.state)).toEqual([
      'ahead',
      'current',
      'spent',
    ]);
    expect(at(2).map((seg) => seg.state)).toEqual([
      'current',
      'spent',
      'spent',
    ]);
  });

  it("splits a bar at the boss's own thresholds", () => {
    expect(
      bossSegments(2, 0, [0.7]).map(({ left, width }) => [left, width])
    ).toEqual([
      [0, 70],
      [70, 30],
    ]);
  });

  it('gives a Herald one full-width segment', () => {
    expect(bossSegments(1, 0)).toEqual([
      { left: 0, width: 100, state: 'current' },
    ]);
  });
});

describe('AAAHudLayout accessibility styles', () => {
  it('enlarges transmission lines 1.35× with Large Subtitles and stops their flicker with Reduce Flashing', () => {
    const css = AAAHudLayout.prototype._getCSS.call({});
    expect(css).toMatch(
      /body\.subtitles-large \.transmission__line \{ font-size: calc\(var\(--text-md\) \* 1\.35\); \}/
    );
    expect(css).toMatch(
      /body\.flashing-reduced \.transmission\.is-showing \{ animation: none; \}/
    );
  });
});

describe('AAAHudLayout kill feed', () => {
  it('names a Warden by its own displayName, falling back to Warden Prime', () => {
    const hud = new AAAHudLayout();
    const keys = [];
    hud._pushFeed = (key) => keys.push(key);

    hud.addKillFeed('boss', false, 'Warden Choir');
    hud.addKillFeed('boss', true);

    expect(keys).toEqual(['kill:Warden Choir', 'kill:Elite Warden Prime']);
  });

  it("a Synergy's or an Apex's row names it, in the family's colour", () => {
    const hud = new AAAHudLayout();
    const row = { el: { style: {} }, label: {} };
    hud._pushFeed = (key, tone, render) => render(row);

    hud.addMilestoneFeed('SYNERGY', 'Chain Reaction', 'var(--family-arc)');

    expect(row.label.textContent).toBe('SYNERGY — Chain Reaction');
    expect(row.el.style.color).toBe('var(--family-arc)');
    expect(row.el.style.borderRightColor).toBe('var(--family-arc)');
  });
});

describe('AAAHudLayout timed notice', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    vi.stubGlobal('window', {
      setTimeout: (fn, ms) => setTimeout(fn, ms),
      clearTimeout: (id) => clearTimeout(id),
    });
    vi.stubGlobal('document', { createElement: fakeHudElement });
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  function tipHud() {
    const hud = new AAAHudLayout();
    hud.els = {
      onboardingTip: fakeHudElement(),
      onboardingKeys: fakeHudElement(),
      onboardingText: fakeHudElement(),
    };
    const shown = () =>
      hud.els.onboardingTip.classList.contains('is-showing') &&
      !hud.els.onboardingTip.classList.contains('is-leaving')
        ? {
            keys: hud.els.onboardingKeys.children.map((c) => c.textContent),
            text: hud.els.onboardingText.textContent,
          }
        : null;
    return { hud, shown };
  }

  it('shows the key and the line, then leaves on its own', () => {
    const { hud, shown } = tipHud();
    hud.showTimedNotice(['T'], 'AIM MANUAL');
    expect(shown()).toEqual({ keys: ['T'], text: 'AIM MANUAL' });
    vi.advanceTimersByTime(TIMED_NOTICE_MS - 1);
    expect(shown()).not.toBeNull();
    vi.advanceTimersByTime(1);
    expect(shown()).toBeNull();
  });

  it('covers a first-run tip and gives it back afterwards', () => {
    const { hud, shown } = tipHud();
    hud.showOnboardingTip(['⇧ Shift'], 'Dash');
    hud.showTimedNotice(['G'], 'SPREAD FAN');
    expect(shown().text).toBe('SPREAD FAN');
    vi.advanceTimersByTime(TIMED_NOTICE_MS);
    expect(shown()).toEqual({ keys: ['⇧ Shift'], text: 'Dash' });
    hud.hideOnboardingTip(); // the tip can still be completed
    expect(shown()).toBeNull();
  });

  it('does not bring back a tip that ended under the notice', () => {
    const { hud, shown } = tipHud();
    hud.showOnboardingTip(['E'], 'Shield');
    hud.showTimedNotice(['T'], 'AIM AUTO');
    hud.hideOnboardingTip();
    expect(shown().text).toBe('AIM AUTO');
    vi.advanceTimersByTime(TIMED_NOTICE_MS);
    expect(shown()).toBeNull();
  });

  it('tells while it holds the tip slot', () => {
    const { hud } = tipHud();
    expect(hud.isNoticeShowing()).toBe(false);
    hud.showTimedNotice(['T'], 'AIM MANUAL');
    expect(hud.isNoticeShowing()).toBe(true);
    vi.advanceTimersByTime(TIMED_NOTICE_MS);
    expect(hud.isNoticeShowing()).toBe(false);
  });

  it('restarts its time when a second notice replaces it', () => {
    const { hud, shown } = tipHud();
    hud.showTimedNotice(['T'], 'AIM MANUAL');
    vi.advanceTimersByTime(TIMED_NOTICE_MS - 1000);
    hud.showTimedNotice(['T'], 'AIM AUTO');
    vi.advanceTimersByTime(TIMED_NOTICE_MS - 1);
    expect(shown().text).toBe('AIM AUTO');
    vi.advanceTimersByTime(1);
    expect(shown()).toBeNull();
  });

  it('is out of sight, like the instruments, while a journey has them off the screen', () => {
    const rule = getHudCss()
      .split('}')
      .find((part) => part.includes('#hud-layer.is-journey .onboarding-tip'));
    // not by opacity: the slot's entry animation would show through it
    expect(rule).toMatch(/visibility:\s*hidden/);
  });
});

describe('AAAHudLayout damage arcs and edge arrows on the HUD unit', () => {
  const css = getHudCss();
  const rule = (selector) =>
    css
      .split('}')
      .find((part) =>
        part.split('\n').some((line) => line.trim().startsWith(`${selector} {`))
      );

  it('grow with --hud-u above 1 and keep their 1440×900 size below it', () => {
    expect(rule('.hud-direction')).toContain('--dir-u: max(1, var(--hud-u))');
    for (const selector of [
      '.damage-arc',
      '.edge-arrow__glyph',
      '.edge-arrow__label',
      ".edge-arrow[data-edge='left'] .edge-arrow__label",
      ".edge-arrow[data-edge='bottom'] .edge-arrow__label",
    ]) {
      const lengths = rule(selector).match(/-?\d+px|var\(--text-xs\)/g);
      expect(lengths.length).toBeGreaterThan(0);
      for (const length of lengths) {
        expect(rule(selector)).toContain(`${length} * var(--dir-u)`);
      }
    }
  });
});

describe('AAAHudLayout Classic models on the HUD unit', () => {
  // Each top-level calc() that ends on the unit counts as scaled.
  const unscaled = (css) => {
    let out = '';
    for (let i = 0; i < css.length; ) {
      if (!css.startsWith('calc(', i)) {
        out += css[i];
        i += 1;
        continue;
      }
      let depth = 0;
      let j = i + 4;
      do {
        if (css[j] === '(') depth += 1;
        if (css[j] === ')') depth -= 1;
        j += 1;
      } while (depth > 0);
      const expr = css.slice(i, j);
      out += expr.endsWith('* var(--hud-u))') ? 'U' : expr;
      i = j;
    }
    return out;
  };

  it('write every length but the 1 px hairlines in --hud-u', () => {
    for (const slot of [
      'run-info',
      'warden',
      'radar',
      'feed',
      'vitals',
      'xp',
      'build',
      'hull-ring',
    ]) {
      // mount writes its <style> first; the rest needs a DOM this suite has not.
      const container = { querySelector: () => null };
      try {
        getInstrument(slot, 'classic').mount.call({}, container);
      } catch {
        /* the stylesheet is in already */
      }
      const css = container.innerHTML.match(/<style>([^]*?)<\/style>/)[1];
      const left = unscaled(css);
      expect(left.match(/\d+(\.\d+)?px/g) ?? [], slot).toEqual(
        (left.match(/\d+(\.\d+)?px/g) ?? []).filter((px) => px === '1px')
      );
      expect(left, slot).not.toMatch(
        /var\(--(space|text-(xs|sm|md|lg|xl)|radius)/
      );
    }
  });
});
