import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import ProgressionSystem from '../../src/modules/ProgressionSystem.js';
import RandomService from '../../src/core/RandomService.js';
import UPGRADE_LIBRARY, {
  cardsForFlight,
  pilotCardIds,
} from '../../src/data/upgrades/index.js';
import { normalizeUpgradeDefinition } from '../../src/modules/upgradeCatalog.js';
import { listContent } from '../../src/content/registry.js';
import {
  UPGRADE_FAMILIES,
  FAMILY_SYNERGY_THRESHOLD,
  FAMILY_APEX_THRESHOLD,
  SYNERGY_OVERHEAT_DAMAGE_MULTIPLIER,
  SYNERGY_SCAVENGER_XP_MULTIPLIER,
} from '../../src/data/upgrades/families.js';
import { DeathSnapshot } from '../../src/services/session/deathSnapshot.js';
import { createEventBusMock } from '../__helpers__/mocks.js';
import { setupGlobalMocks, cleanupGlobalState } from '../__helpers__/setup.js';

const createProgression = (eventBus) => {
  const progression = new ProgressionSystem({
    random: new RandomService(7),
    eventBus,
    player: {},
    ui: {},
    effects: {},
    'xp-orbs': { attachProgression: () => {} },
  });
  progression.level = 10;
  return progression;
};

describe('upgrade families', () => {
  it('every upgrade has one known family (cursed and fallback ones none) and every family can reach its bonus', () => {
    // Every card file plus every weapon's own card, nothing else (the new
    // flight's own cards are in the catalog by default).
    expect(UPGRADE_LIBRARY).toHaveLength(
      listContent('cards').length +
        listContent('weapons').filter((weapon) => weapon.card).length
    );
    const counts = {};
    UPGRADE_LIBRARY.forEach((upgrade) => {
      if (upgrade.cursed || upgrade.fallback) {
        expect(upgrade.family).toBeNull();
        return;
      }
      expect(UPGRADE_FAMILIES[upgrade.family]).toBeDefined();
      counts[upgrade.family] = (counts[upgrade.family] || 0) + 1;
    });
    Object.keys(UPGRADE_FAMILIES).forEach((id) => {
      expect(counts[id]).toBeGreaterThanOrEqual(FAMILY_SYNERGY_THRESHOLD);
    });
  });

  it('the catalog holds every card, the ones once marked for the new flight too, with the glide texts', () => {
    const cards = cardsForFlight(listContent('cards'));
    const ids = cards.map((card) => card.id);
    const marked = listContent('cards')
      .filter((card) => card.newFlight)
      .map((card) => card.id);
    expect(marked).toEqual(
      expect.arrayContaining([
        'auto_aim',
        'flight_computer',
        'momentum_rounds',
        'close_quarters',
      ])
    );
    expect(ids).toEqual(expect.arrayContaining(marked));

    const braking = cards.find((card) => card.id === 'braking_system').text;
    expect(braking.name).toBe('Braking System');
    expect(braking.summary).toMatch(/computer brakes for you/);
  });

  it('the piloting cards are the Flight Computer and every card on its way', () => {
    expect(
      [...pilotCardIds(cardsForFlight(listContent('cards')))].sort()
    ).toEqual([
      'auto_aim',
      'braking_system',
      'flight_computer',
      'propulsors',
      'rcs_system',
    ]);
  });
});

describe('the piloting trail and the families', () => {
  beforeEach(() => setupGlobalMocks());
  afterEach(() => cleanupGlobalState());

  it('family counts ignore the piloting cards', () => {
    const progression = createProgression(createEventBusMock());
    progression.pilotCardIds = ['magfield'];
    progression.appliedUpgrades.set('magfield', 1);
    const family = progression.upgradeLookup.get('magfield').family;
    expect(progression.getFamilyCounts()[family]).toBe(0);
    progression.pilotCardIds = [];
    expect(progression.getFamilyCounts()[family]).toBe(1);
  });
});

describe('3-of-a-kind synergy', () => {
  let eventBus;
  let progression;

  beforeEach(() => {
    setupGlobalMocks();
    eventBus = createEventBusMock();
    progression = createProgression(eventBus);
  });

  afterEach(() => cleanupGlobalState());

  it('switches the Thermal bonus on once, at the third distinct upgrade', () => {
    const unlocked = vi.fn();
    const damage = vi.fn();
    eventBus.on('synergy-unlocked', unlocked);
    eventBus.on('upgrade-damage-boost', damage);

    progression.applyUpgrade('plasma');
    progression.applyUpgrade('plasma');
    progression.applyUpgrade('heat_sink');
    expect(unlocked).not.toHaveBeenCalled();

    const option = progression.buildUpgradeOption(
      progression.upgradeLookup.get('afterburn_lance')
    );
    expect(option.family).toMatchObject({
      id: 'thermal',
      owned: 2,
      completesSynergy: true,
      bonusName: 'Overheat',
    });

    progression.applyUpgrade('afterburn_lance');
    progression.applyUpgrade('reactor_bleed');

    expect(unlocked).toHaveBeenCalledTimes(1);
    expect(unlocked).toHaveBeenCalledWith(
      expect.objectContaining({ family: 'thermal', name: 'Overheat' })
    );
    expect(damage).toHaveBeenCalledWith(
      expect.objectContaining({
        multiplier: SYNERGY_OVERHEAT_DAMAGE_MULTIPLIER,
        synergy: 'thermal',
      })
    );
    expect(progression.getSynergySnapshot()).toMatchObject({
      families: { thermal: 4 },
      synergies: [{ family: 'thermal', name: 'Overheat' }],
    });
  });

  it('emits apex-unlocked once, at the fifth distinct upgrade of a family, after its synergy', () => {
    const order = [];
    eventBus.on('synergy-unlocked', ({ family }) =>
      order.push(`synergy:${family}`)
    );
    eventBus.on('apex-unlocked', ({ family }) => order.push(`apex:${family}`));
    const thermal = [
      'plasma',
      'heat_sink',
      'afterburn_lance',
      'reactor_bleed',
      'harmonic_resonator',
    ];
    expect(thermal).toHaveLength(FAMILY_APEX_THRESHOLD);

    thermal.slice(0, 4).forEach((id) => progression.applyUpgrade(id));
    progression.applyUpgrade('plasma'); // a second rank is not a new card
    expect(order).toEqual(['synergy:thermal']);

    progression.applyUpgrade('harmonic_resonator');
    progression.applyUpgrade('cinder_trail');
    expect(order).toEqual(['synergy:thermal', 'apex:thermal']);

    progression.reset();
    progression.level = 10;
    thermal.forEach((id) => progression.applyUpgrade(id));
    expect(order.filter((entry) => entry === 'apex:thermal')).toHaveLength(2);
  });

  it('Maneuver reaches its Apex on five cards that need no other family', () => {
    const unlocked = vi.fn();
    eventBus.on('apex-unlocked', unlocked);
    [
      'afterburner',
      'gyro_servos',
      'inertial_dampers',
      'ram_plating',
      'phase_dash',
    ].forEach((id) => expect(progression.applyUpgrade(id), id).toBe(true));
    expect(progression.getSynergySnapshot()).toMatchObject({
      families: { maneuver: 5 },
      synergies: [{ family: 'maneuver', name: 'Afterburn' }],
    });
    expect(unlocked).toHaveBeenCalledWith({ family: 'maneuver' });
  });

  it("a milestone a pick lights is marked for its celebration, with one chime: the Apex's when the pick lights one", () => {
    const lit = [];
    eventBus.on('synergy-unlocked', ({ family, picked, chime }) =>
      lit.push(['synergy', family, picked, chime])
    );
    eventBus.on('apex-unlocked', ({ family, picked, chime }) =>
      lit.push(['apex', family, picked, chime])
    );
    ['plasma', 'heat_sink'].forEach((id) => progression.applyUpgrade(id));
    progression.applyUpgrade('afterburn_lance', { picked: true });
    expect(lit).toEqual([['synergy', 'thermal', true, true]]);

    // Two lit in one pass (five cards met at once): one chime, the Apex's.
    lit.length = 0;
    ['afterburner', 'gyro_servos', 'inertial_dampers', 'ram_plating'].forEach(
      (id) => progression.appliedUpgrades.set(id, 1)
    );
    progression.applyUpgrade('phase_dash', { picked: true });
    expect(lit).toEqual([
      ['synergy', 'maneuver', true, false],
      ['apex', 'maneuver', true, true],
    ]);
  });

  it('a rebuild (a Retry, a carried build, a granted card) lights its milestones unmarked', () => {
    const payloads = [];
    eventBus.on('synergy-unlocked', (payload) => payloads.push(payload));
    eventBus.on('apex-unlocked', (payload) => payloads.push(payload));
    const maneuver = [
      'afterburner',
      'gyro_servos',
      'inertial_dampers',
      'ram_plating',
      'phase_dash',
    ];
    // A granted card (?cards=, a head start's Equip, the starting card).
    maneuver.forEach((id) => progression.applyUpgrade(id));
    // A Retry: the snapshot restored, every rank re-applied.
    const snapshot = progression.serialize();
    progression.restoreState(snapshot);
    new DeathSnapshot({}).reapplyProgressionUpgrades({ progression, snapshot });
    expect(payloads).toHaveLength(4);
    payloads.forEach((payload) => {
      expect(payload.picked).toBeUndefined();
      expect(payload.chime).toBeUndefined();
    });
  });

  it('never offers a card beside one it rules out, whichever card lists it', () => {
    const offered = () =>
      progression.getEligibleUpgradeDefinitions().map(({ id }) => id);
    expect(offered()).toContain('scatter_coil');
    progression.applyUpgrade('harmonic_resonator');
    expect(offered()).not.toContain('scatter_coil');
    expect(progression.applyUpgrade('scatter_coil')).toBe(false);

    // Owned `loner` lists plasma; plasma does not list it back.
    const loner = normalizeUpgradeDefinition({
      id: 'loner',
      levels: [{ effects: [] }],
      excludes: ['plasma'],
    });
    progression.upgradeLookup.set('loner', loner);
    expect(offered()).toContain('plasma');
    progression.applyUpgrade('loner');
    expect(offered()).not.toContain('plasma');
  });

  it('Scavenger raises XP from orbs and a new run clears it', () => {
    ['magfield', 'core_extractor', 'wide_net'].forEach((id) =>
      progression.applyUpgrade(id)
    );
    // core_extractor rank 1 × Scavenger.
    expect(progression.xpGainMultiplier).toBeCloseTo(
      1.15 * SYNERGY_SCAVENGER_XP_MULTIPLIER,
      6
    );
    expect(progression.collectXP(10).gained).toBe(
      Math.round(10 * 1.15 * SYNERGY_SCAVENGER_XP_MULTIPLIER)
    );

    progression.reset();
    expect(progression.xpGainMultiplier).toBe(1);
    expect(progression.getSynergySnapshot().synergies).toEqual([]);
  });
  it('Chain Reaction raises the combo cap to 2.5, stacks with Bounty Ledger, and a new run clears it', () => {
    const kill = () =>
      progression.handleEnemyDestroyed({ enemy: {}, cause: 'player' });
    ['arc_lattice', 'capacitor_bank', 'chain_capacitor'].forEach((id) =>
      progression.applyUpgrade(id)
    );
    expect(progression.comboMultiplierCap).toBeCloseTo(2.5, 6);
    for (let i = 0; i < 11; i += 1) kill();
    expect(progression.comboMultiplier).toBeGreaterThan(2);
    expect(progression.comboMultiplier).toBeCloseTo(2.5, 6);

    ['bounty_ledger', 'bounty_ledger', 'bounty_ledger'].forEach((id) =>
      progression.applyUpgrade(id)
    );
    expect(progression.comboMultiplierCap).toBeCloseTo(3.25, 6);

    progression.reset();
    expect(progression.comboMultiplierCap).toBe(2);
  });

  it('a Retry rebuild restores the Chain Reaction cap once, not twice', () => {
    ['arc_lattice', 'capacitor_bank', 'chain_capacitor'].forEach((id) =>
      progression.applyUpgrade(id)
    );
    const snapshot = progression.serialize();
    progression.restoreState(snapshot);
    new DeathSnapshot({}).reapplyProgressionUpgrades({ progression, snapshot });
    expect(progression.comboMultiplierCap).toBeCloseTo(2.5, 6);
  });
});
