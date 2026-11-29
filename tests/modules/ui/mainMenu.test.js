import { readFileSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { installDomEvents } from '../../__helpers__/domEvents.js';
import { EventBus } from '../../../src/core/EventBus.js';
import { resolveActiveSlot } from '../../../src/core/storage.js';
import { runModeFor } from '../../../src/core/runMode.js';
import { inputLayers } from '../../../src/modules/input/inputLayers.js';
import { CampaignMap } from '../../../src/modules/ui/CampaignMap.js';
import { MainMenu } from '../../../src/modules/ui/MainMenu.js';
import { cacheStaticNodes } from '../../../src/modules/ui/domRefs.js';
import {
  LAUNCH_STORAGE_KEY,
  loadLastLaunch,
} from '../../../src/modules/ui/quickLaunch.js';
import HangarService, {
  HANGAR_STORAGE_KEY,
} from '../../../src/services/HangarService.js';
import { RECORDS_STORAGE_KEY } from '../../../src/services/runRecords.js';
import { pilotSummary } from '../../../src/services/pilots.js';

// The main menu in three steps (Felipe's pick C, 28/11) on the page's own
// markup: step 1 with Quick Launch, the Destination, the Flight deck; Enter
// goes on, Esc goes back one step; the deck's choices go through the
// Hangar's rules.

const page = readFileSync(
  new URL('../../../src/index.html', import.meta.url),
  'utf8'
);
const MENU = page.slice(
  page.indexOf('<div id="menu-screen"'),
  page.indexOf('<!-- Level Up Screen')
);

describe('the main menu', () => {
  let dom;
  let settings;
  let hangar;
  let menu;
  let refs;
  let observed;
  let emit;

  // The game's pieces around the menu, on a pilot with these saves.
  // `records` null: a slot never flown (no save at all).
  function mount({
    records = {},
    hangarSave = {},
    launch = null,
    hull = 'default-hull',
  } = {}) {
    if (records) {
      localStorage.setItem(RECORDS_STORAGE_KEY, JSON.stringify(records));
      localStorage.setItem(HANGAR_STORAGE_KEY, JSON.stringify(hangarSave));
    }
    if (launch)
      localStorage.setItem(LAUNCH_STORAGE_KEY, JSON.stringify(launch));
    resolveActiveSlot();
    document.body.innerHTML = MENU;
    refs = cacheStaticNodes();
    const values = { selectedHull: hull, difficulty: 'veteran' };
    settings = {
      getSetting: (_category, key) => values[key],
      setSetting: vi.fn((_category, key, value) => (values[key] = value)),
    };
    hangar = new HangarService({
      eventBus: new EventBus(),
      difficulty: { setPressure() {} },
      achievements: { getEntries: () => [] },
    });
    let map;
    emit = vi.fn();
    menu = new MainMenu({
      refs: refs.menu,
      deckRefs: refs.deck,
      settings,
      emit,
      hangar: () => hangar,
      codex: () => ({ getEntries: () => [{ seen: true }, { seen: false }] }),
      achievements: () => ({ getEntries: () => [{ unlockedAt: null }] }),
      difficulty: () => ({
        todayKey: () => '2026-11-28',
        getDailyRecord: () => ({ bestLayer: 9, bestTime: 780 }),
      }),
      campaignMap: () => map,
      moveFocus: vi.fn(),
    });
    map = new CampaignMap({
      refs: refs.campaign,
      prepareTravel: () => {},
      onSelect: () => menu.sectorSelected(),
    });
    map.bindCampaignControls();
    menu.bindMainMenuControls();
    refs.menu.screen.classList.remove('hidden');
    menu.menuShown();
    return map;
  }

  const byId = (id) => document.getElementById(id);
  const shown = () =>
    [...document.querySelectorAll('[data-menu-step]')]
      .filter((section) => !section.hidden)
      .map((section) => section.dataset.menuStep);

  beforeEach(() => {
    dom = installDomEvents();
    observed = [];
    globalThis.MutationObserver = class {
      constructor(fn) {
        observed.push(fn);
      }
      observe() {}
    };
    inputLayers.install(null);
  });
  afterEach(() => {
    delete globalThis.MutationObserver;
    dom.restore();
  });

  it('opens on step 1; Play, then Next, go on, and Esc or Back go back one step', () => {
    mount({ records: { sectorsWon: ['debris-wake'], bestLayer: 4 } });
    expect(shown()).toEqual(['home']);
    expect(refs.menu.pilotName.textContent).toBe('Pilot 1');
    expect(refs.menu.codexCount.textContent).toBe('1/2 · 0/1 · Log');

    byId('menu-play-btn').click();
    expect(shown()).toEqual(['dest']);
    expect(document.activeElement.id).toBe('menu-next-btn');
    expect(refs.menu.nextWhat.textContent).toBe('Campaign · I-B Salvage Lanes');

    byId('menu-next-btn').click();
    expect(shown()).toEqual(['deck']);
    expect(refs.deck.dest.textContent).toBe('Campaign · I-B Salvage Lanes');
    expect(refs.deck.campaignLaunch.dataset.sector).toBe('salvage-lanes');

    expect(dom.tap('Escape').defaultPrevented).toBe(true);
    expect(shown()).toEqual(['dest']);
    document.querySelector('.menu-dest [data-menu-back]').click();
    expect(shown()).toEqual(['home']);

    // Step 1 leaves Esc to the title (menu/loadingScreen.js).
    expect(dom.tap('Escape').defaultPrevented).toBe(false);
    expect(shown()).toEqual(['home']);
  });

  it('Enter with nothing focused presses the step’s forward control; Q and E change the mode on the Destination', () => {
    mount();
    menu.goTo('dest', { focus: false });
    document.activeElement?.blur();
    dom.tap('KeyE');
    expect(menu.prepTab).toBe('descent');
    dom.tap('KeyQ');
    dom.tap('KeyQ');
    expect(menu.prepTab).toBe('bossrush');
    menu.setPrepTab('campaign');
    dom.tap('Enter');
    expect(shown()).toEqual(['deck']);
    // A held Enter's repeats press nothing more.
    document.activeElement?.blur();
    dom.tap('Enter', { repeat: true });
    expect(shown()).toEqual(['deck']);
  });

  it('a locked sector or a locked Boss Rush says why and does not go on to the deck', () => {
    const map = mount({ records: { sectorsWon: ['debris-wake'] } });
    menu.goTo('dest');
    map.selectSector('prime-gate');
    expect(byId('menu-next-btn').disabled).toBe(true);
    expect(byId('campaign-detail-head-start').textContent).toMatch(
      /^Locked · Defeat/
    );
    byId('menu-next-btn').click();
    expect(shown()).toEqual(['dest']);

    menu.setPrepTab('bossrush');
    expect(byId('menu-next-btn').disabled).toBe(true);
    expect(byId('boss-rush-btn').disabled).toBe(true);
    expect(byId('boss-rush-lock').classList.contains('hidden')).toBe(false);
    menu.setPrepTab('descent');
    expect(byId('menu-next-btn').disabled).toBe(false);
  });

  it('shows each mode only its own record', () => {
    mount({ records: { bestLayer: 14, bestTime: 1490, bossRushStage: 2 } });
    const record = (mode) =>
      document.querySelector(`[data-record="${mode}"]`).textContent;
    expect(record('descent')).toBe('Best layer14Longest run24:50');
    expect(record('daily')).toBe("Today's bestLayer 9Time13:00");
    expect(record('bossrush')).toBe('FurthestWarden 2/3Fastest clear—');
  });

  it("Quick Launch shows the pilot's last destination at the Settings hull and preset, and names the Launch it repeats", () => {
    mount({
      records: { sectorsWon: ['debris-wake'], bestLayer: 4 },
      hangarSave: { owned: { 'solar-slicer-hull': true } },
      launch: { mode: 'campaign', sector: 'debris-wake', won: false },
      hull: 'solar-slicer',
    });
    expect(refs.menu.quickDest.textContent).toBe('Campaign · I-A Debris Wake');
    expect(refs.menu.quickLoadout.textContent).toBe('Solar Slicer · Veteran');
    expect(refs.menu.quickNote.hidden).toBe(true);
    expect(refs.menu.quickBtn.dataset).toMatchObject({
      source: 'campaign-launch-btn',
      sector: 'debris-wake',
    });
    // Settings stays the one source: showing the menu writes nothing there.
    expect(settings.setSetting).not.toHaveBeenCalled();
    // Play opens on the same destination.
    byId('menu-play-btn').click();
    expect(document.querySelector('.campaign-sector.is-selected').id).toBe(
      'campaign-sector-debris-wake'
    );
  });

  it('a remembered choice no longer open: the card says what it flies instead', () => {
    mount({
      launch: { mode: 'campaign', sector: 'dense-core' },
      hull: 'bastion',
    });
    expect(refs.menu.quickDest.textContent).toBe('Campaign · I-A Debris Wake');
    expect(refs.menu.quickNote.hidden).toBe(false);
    expect(refs.menu.quickNote.textContent).toBe(
      'II-C Resonance Chamber is locked: I-A Debris Wake · Bastion is locked: Interceptor'
    );
  });

  it('keeps each run that keeps progress as the last launch; a replay keeps none', () => {
    mount({ hangarSave: { pressure: { open: 1, selected: 1, best: 0 } } });
    menu.noteRunStart({ mode: runModeFor({ daily: true }), replay: true });
    expect(loadLastLaunch()).toBeNull();
    menu.noteRunStart({ mode: runModeFor({ daily: true }) });
    expect(loadLastLaunch()).toEqual({
      mode: 'daily',
      sector: null,
      won: false,
    });
    menu.menuShown();
    expect(refs.menu.quickDest.textContent).toBe('Daily Field · 28 Nov');
    expect(refs.menu.quickLoadout.textContent).toBe('Interceptor · Veteran');
    expect(refs.menu.quickBtn.dataset.source).toBe('daily-field-btn');
  });

  it('after a sector is won the card offers the next one open; lost, the same one', () => {
    mount({ records: { sectorsWon: ['debris-wake'], bestLayer: 4 } });
    menu.noteRunStart({ mode: runModeFor({ sector: 'salvage-lanes' }) });
    menu.menuShown();
    expect(refs.menu.quickDest.textContent).toBe(
      'Campaign · I-B Salvage Lanes'
    );
    // Won: the records keep it, the launch says so.
    localStorage.setItem(
      RECORDS_STORAGE_KEY,
      JSON.stringify({ sectorsWon: ['debris-wake', 'salvage-lanes'] })
    );
    menu.noteRunWon('salvage-lanes');
    menu.menuShown();
    expect(refs.menu.quickDest.textContent).toBe('Campaign · I-C Prime Gate');
    expect(refs.menu.quickBtn.dataset.sector).toBe('prime-gate');
  });

  it('a settings change writes no pilot key: a slot never flown stays empty', () => {
    mount({ records: null, hangarSave: null });
    menu.goTo('deck');
    document.querySelector('[data-menu-difficulty="pilot"]').click();
    settings.setSetting('gameplay', 'shake', false);
    menu.refresh();
    menu.menuShown();
    expect(pilotSummary(1)).toBeNull();
  });

  it("the Hangar's rung shows on the card and as Pressure won over the difficulty", () => {
    mount({ hangarSave: { pressure: { open: 2, selected: 1, best: 1 } } });
    expect(refs.menu.quickLoadout.textContent).toBe('Interceptor · Pressure I');
    menu.goTo('deck');
    expect(refs.deck.difficultyLabel.textContent).toBe(
      'Difficulty · Pressure won: I'
    );
    hangar.pressure.best = 0;
    menu.refresh();
    expect(refs.deck.difficultyLabel.textContent).toBe(
      'Difficulty · Pressure won: —'
    );
  });

  it('the line under each step follows the pointer and the focus, else says its own', () => {
    mount();
    const line = () => document.querySelector('.menu-home .menu-hint');
    expect(line().textContent).toBe(line().dataset.default);
    refs.menu.playBtn.dispatchEvent(
      new Event('pointerover', { bubbles: true })
    );
    expect(line().textContent).toBe(refs.menu.playBtn.dataset.hint);
    refs.menu.nav.dispatchEvent(new Event('pointerleave'));
    refs.menu.hangarBtn.focus();
    expect(line().textContent).toBe(refs.menu.hangarBtn.dataset.hint);
  });

  it('the hull line and the 3D preview follow the pointed hull, and come back when it leaves', () => {
    mount();
    menu.goTo('deck');
    const bastion = document.querySelector('[data-menu-hull="bastion"]');
    bastion.dispatchEvent(new Event('pointerover', { bubbles: true }));
    const named = () =>
      refs.deck.hullLine.querySelector('.hull-traits__name').textContent;
    expect(named()).toBe('Bastion');
    expect(emit).toHaveBeenLastCalledWith('hangar-hull-hovered', {
      hullId: 'bastion',
      locked: true,
    });
    refs.deck.hulls.dispatchEvent(new Event('pointerleave'));
    expect(named()).toBe('Interceptor');
    expect(emit).toHaveBeenLastCalledWith('hangar-hull-hovered', {
      hullId: null,
    });
  });

  it("the deck's hull, difficulty, Seal and Flight School go through the Hangar's rules", () => {
    mount({
      hangarSave: {
        owned: { 'seal-1': true },
        pressure: { open: 1, selected: 0, best: 0 },
      },
    });
    menu.goTo('deck');
    const hulls = [...document.querySelectorAll('[data-menu-hull]')];
    expect(hulls.map((hull) => hull.getAttribute('aria-disabled'))).toEqual([
      null,
      'true',
      'true',
    ]);
    hulls[2].click();
    expect(settings.setSetting).not.toHaveBeenCalled();
    // Nothing pointed at: only the selected hull's traits, no lock list.
    expect(refs.deck.hullLine.textContent).not.toContain('🔒');
    hulls[2].dispatchEvent(new Event('pointerover', { bubbles: true }));
    expect(refs.deck.hullLine.textContent).toContain(
      '🔒 520 Salvage in the Hangar'
    );
    expect(refs.deck.hullLine.textContent).not.toContain('Solar Slicer');

    document.querySelector('[data-menu-difficulty="pressure-1"]').click();
    expect(hangar.pressure.selected).toBe(1);
    document.querySelector('[data-menu-difficulty="pilot"]').click();
    expect(hangar.pressure.selected).toBe(0);
    expect(settings.getSetting('gameplay', 'difficulty')).toBe('pilot');

    // The Flight School is not owned: it says how to get it, opens nothing.
    expect(refs.deck.schoolBtn.textContent).toContain(
      '🔒 First Victory medal, then 500 Salvage'
    );
    refs.deck.schoolBtn.click();
    expect(menu.step).toBe('deck');

    // One Seal: a card sealed, the others wait until it is let back.
    refs.deck.sealBtn.click();
    expect(menu.step).toBe('seal');
    expect(refs.deck.sheet.hidden).toBe(false);
    document.querySelector('[data-hangar-seal="multishot"]').click();
    expect(hangar.getSealed()).toEqual(['multishot']);
    const others = document.querySelectorAll(
      '[data-hangar-seal]:not([data-hangar-seal="multishot"])'
    );
    expect(others.length).toBeGreaterThan(0);
    expect([...others].every((chip) => chip.disabled)).toBe(true);
    dom.tap('Escape');
    expect(menu.step).toBe('deck');
    expect(refs.deck.sheet.hidden).toBe(true);
    expect(refs.deck.sealBtn.textContent).toContain('Multishot');
  });

  it('the Daily Field flies Veteran: the other difficulties cannot be picked', () => {
    mount();
    menu.setPrepTab('daily');
    menu.goTo('deck');
    const choices = [...document.querySelectorAll('[data-menu-difficulty]')];
    expect(
      choices.filter((choice) => !choice.disabled).map((c) => c.textContent)
    ).toEqual(['Veteran']);
    expect(refs.deck.difficultyNote.textContent).toBe(
      'Daily Field is always Veteran'
    );
  });

  it('the press that went through the title and the pilots starts no run: Quick Launch waits a moment', () => {
    mount();
    const gate = (on) => {
      refs.menu.screen.classList.toggle('menu-screen--gated', on);
      observed.forEach((fn) => fn());
    };
    gate(true);
    gate(false);
    const started = vi.fn();
    document.addEventListener('click', started);
    refs.menu.quickBtn.click();
    expect(started).not.toHaveBeenCalled();
    // A moment later Quick Launch answers again.
    const later = performance.now() + 400;
    vi.spyOn(performance, 'now').mockReturnValue(later);
    refs.menu.quickBtn.click();
    expect(started).toHaveBeenCalledOnce();
    vi.restoreAllMocks();
    // A held Enter's repeats are taken from the focused button.
    refs.menu.quickBtn.focus();
    expect(dom.tap('Enter', { repeat: true }).defaultPrevented).toBe(true);
  });

  it('a pilot who has flown but kept no launch (a save from before) reads Quick Launch, on the next sector', () => {
    mount({ records: { runs: 37, sectorsWon: ['debris-wake'], bestLayer: 4 } });
    expect(
      refs.menu.quickBtn.querySelector('.menu-quick__name').textContent
    ).toBe('Quick Launch');
    expect(
      refs.menu.playBtn.querySelector('.menu-entry__aside').textContent
    ).toBe('Change something ›');
    expect(refs.menu.quickDest.textContent).toBe(
      'Campaign · I-B Salvage Lanes'
    );
  });

  it('a pilot who never flew is offered the campaign in one press; from the first run on, the last choice', () => {
    mount();
    const name = () =>
      refs.menu.quickBtn.querySelector('.menu-quick__name').textContent;
    const aside = () =>
      refs.menu.playBtn.querySelector('.menu-entry__aside').textContent;
    const line = () => document.querySelector('.menu-home .menu-hint');
    expect(name()).toBe('Start Campaign');
    expect(refs.menu.quickBtn.dataset.hint).toBe(
      "Fly the campaign's next sector, in one press."
    );
    expect(aside()).toBe('Choose your run ›');
    expect(line().textContent).toBe(
      'Enter or Ⓐ starts the campaign; Play to choose.'
    );
    expect(refs.menu.quickDest.textContent).toBe('Campaign · I-A Debris Wake');
    expect(refs.menu.quickBtn.dataset.source).toBe('campaign-launch-btn');

    menu.noteRunStart({ mode: runModeFor({ sector: 'debris-wake' }) });
    menu.menuShown();
    expect(name()).toBe('Quick Launch');
    expect(refs.menu.quickBtn.dataset.hint).toBe(
      'Fly your last choice again, in one press.'
    );
    expect(aside()).toBe('Change something ›');
    expect(line().textContent).toBe(
      'Enter or Ⓐ flies the last choice again; Play to change it.'
    );
  });

  it("the deck's Launch takes no press that came with the step before it, then answers", () => {
    mount();
    const started = vi.fn();
    document.addEventListener('click', started);
    menu.goTo('deck');
    byId('campaign-launch-btn').click();
    expect(started).not.toHaveBeenCalled();
    const later = performance.now() + 400;
    vi.spyOn(performance, 'now').mockReturnValue(later);
    byId('campaign-launch-btn').click();
    expect(started).toHaveBeenCalledOnce();
    vi.restoreAllMocks();
  });

  it('the idle menu sent back to the title comes back on step 1', () => {
    mount();
    menu.goTo('deck');
    refs.menu.screen.classList.add('menu-screen--gated');
    observed.forEach((fn) => fn());
    expect(shown()).toEqual(['home']);
  });
});
