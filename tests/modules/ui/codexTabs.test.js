import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { EventBus } from '../../../src/core/EventBus.js';
import { installDomStubs } from '../../__helpers__/domStubs.js';
import AchievementService, {
  ACHIEVEMENTS_STORAGE_KEY,
} from '../../../src/services/AchievementService.js';
import CodexService from '../../../src/services/CodexService.js';
import {
  adjacentCodexTab,
  codexTabView,
} from '../../../src/modules/ui/codexTabs.js';

describe('Codex tabs', () => {
  let restoreDom;
  beforeEach(() => {
    restoreDom = installDomStubs();
  });
  afterEach(() => restoreDom());

  const entriesOf = () => ({
    enemies: new CodexService({ eventBus: new EventBus() }).getEntries(),
    achievements: new AchievementService({
      eventBus: new EventBus(),
    }).getEntries(),
  });

  it('steps through the three tabs with either arrow, wrapping', () => {
    expect(adjacentCodexTab('enemies', 1)).toBe('achievements');
    expect(adjacentCodexTab('achievements', 1)).toBe('log');
    expect(adjacentCodexTab('log', 1)).toBe('enemies');
    expect(adjacentCodexTab('enemies', -1)).toBe('log');
  });

  // The Wake Log moved here from the menu (Felipe's pick C, 28/11).
  it('reads the Wake Log: its entries, the next sector, then every line heard', () => {
    const records = {
      sectorsWon: ['debris-wake'],
      sectorTimes: {},
      bestLayer: 0,
      endings: [],
    };
    const log = codexTabView('log', { ...entriesOf(), records });
    expect(log.label).toBe('Wake Log');
    expect(log.markup).toContain('Before launch');
    expect(log.markup).toContain('1 · Debris Wake');
    expect(log.markup).toContain('2 · Salvage Lanes — not flown yet');
    expect(log.markup).toMatch(/Transmissions logged: \d+ · Read again/);
    const reading = codexTabView('log', {
      ...entriesOf(),
      records,
      reading: true,
    });
    expect(reading.markup).toContain('codex-log__speaker');
    expect(reading.markup).toContain('Back to log');
    const none = codexTabView('log', {
      ...entriesOf(),
      records: { ...records, sectorsWon: [] },
    });
    expect(none.markup).not.toContain('Read again');
  });

  it('renders the nineteen achievements, locked ones greyed, with progress or date', () => {
    localStorage.setItem(
      ACHIEVEMENTS_STORAGE_KEY,
      JSON.stringify({
        unlocked: { 'ring-breaker': '2026-10-18T12:00:00.000Z' },
        progress: { 'elite-hunter': 7 },
      })
    );
    const view = codexTabView('achievements', entriesOf());
    const cards = view.markup.match(/<li [^>]*>/g);

    expect(cards).toHaveLength(19);
    expect(cards.filter((card) => card.includes('is-locked'))).toHaveLength(18);
    expect(view.markup).toMatch(
      /is-unlocked" data-achievement="ring-breaker"[\s\S]*?Unlocked 18 Oct 2026/
    );
    expect(view.markup).toContain('7 / 25');
    expect(view.count).toBe('1 / 19 unlocked');
  });

  it('shows first sighting and defeats on Herald and Warden cards', () => {
    const eventBus = new EventBus();
    const codex = new CodexService({ eventBus });
    eventBus.emit('wave-started', { wave: 3 });
    eventBus.emit('herald-spawned', { kind: 'dust' });
    eventBus.emit('enemy-destroyed', {
      enemy: { type: 'herald', heraldKind: 'dust' },
    });
    eventBus.emit('enemy-destroyed', { enemy: { type: 'drone' } });
    const { markup } = codexTabView('enemies', {
      enemies: codex.getEntries(),
      achievements: [],
    });

    expect(markup).toMatch(
      /is-herald">[\s\S]*?Herald of Dust[\s\S]*?FIRST SEEN · LAYER 3 · DEFEATED ×1/
    );
    expect(markup).toContain('First contact: layer 3 · Destroyed: 1');
  });

  it('keeps the enemy list on the Enemies tab', () => {
    const entries = entriesOf();
    const view = codexTabView('enemies', entries);
    expect(view.markup.match(/<li /g)).toHaveLength(entries.enemies.length);
    expect(view.markup).not.toContain('achievement-card');
  });
});
