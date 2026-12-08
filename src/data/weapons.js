// src/data/weapons.js

import { listContent } from '../content/registry.js';
import { deepFreeze } from '../utils/deepFreeze.js';
import { PALETTE } from './constants/palette.js';
import { UPGRADE_FAMILIES } from './upgrades/families.js';

// docs/NORTE.md §7 pillar 4 — numbers "proposta 18/10", for the owner to
// judge by playing.

// Colours the palette does not have: the white-hot orange of a burning
// lance and the light violet of a gravitic one (PALETTE.boss is too dark to
// read on an additive trail).
export const WEAPON_COLOR_INCENDIARY = '#ffc98a';
export const WEAPON_COLOR_GRAVITIC = '#b38cff';

/**
 * The weapons by id, one file each in src/content/weapons/ (lance.js says
 * what a weapon declares); `order` is the registry's bookkeeping. A run starts
 * with DEFAULT_WEAPON_ID, the lowest order; the others come from their card.
 */
export const WEAPONS = deepFreeze(
  Object.fromEntries(
    listContent('weapons').map(({ order: _order, ...weapon }) => [
      weapon.id,
      weapon,
    ])
  )
);
export const DEFAULT_WEAPON_ID = listContent('weapons')[0].id;

// A weapon's own form (its `evolution` or `apex`): the weapon with the form's
// name, chip, description and fire list, and its projectile and colours when
// the form names them. `form` says which one it is.
function ownForm(weapon, stage) {
  const { id, name, chip, description, fire, projectile, colors } =
    weapon[stage];
  return {
    ...weapon,
    name,
    chip,
    description,
    fire,
    projectile: projectile ?? weapon.projectile,
    colors: colors ?? weapon.colors,
    form: { id, stage },
  };
}

/**
 * Each weapon in its three forms: `base`, and its own `evolution` and `apex`
 * (null when the weapon has none: the family's lance evolution applies).
 */
export const WEAPON_FORMS = deepFreeze(
  Object.fromEntries(
    Object.values(WEAPONS).map((weapon) => [
      weapon.id,
      {
        base: weapon,
        evolution: weapon.evolution ? ownForm(weapon, 'evolution') : null,
        apex: weapon.apex ? ownForm(weapon, 'apex') : null,
      },
    ])
  )
);

/** A weapon's first `fire` entry of this pattern ('beam', ...), or null. */
export function firePattern(weapon, pattern) {
  return weapon.fire.find((entry) => entry.pattern === pattern) ?? null;
}

// The fire patterns that never read the aim: they strike round the ship
// (fireOrbit, fireAura). Every other pattern fires along the aim or at a lock.
const AIMLESS_PATTERNS = new Set(['orbit', 'aura']);

/** Whether aiming changes anything for weapon `id`: some form fires along it. */
export function weaponAims(id) {
  return Object.values(WEAPON_FORMS[id]).some((form) =>
    form?.fire.some(({ pattern }) => !AIMLESS_PATTERNS.has(pattern))
  );
}

// How a lance looks before any evolution. `trailLength`, `width` and
// `headLength` are multipliers; an evolution overrides colours and
// multiplies the rest.
export const LANCE_BASE_LOOK = deepFreeze({
  body: PALETTE.shot,
  trail: PALETTE.shot,
  head: PALETTE.text,
  trailLength: 1,
  width: 1,
  headLength: 1,
});

/**
 * Family → weapon evolution, switched on by the family's "3 of a kind"
 * synergy and kept for the run. `look` changes the lance in 2D and 3D. A
 * weapon with its own `evolution` takes that instead on its card's family.
 */
export const WEAPON_EVOLUTIONS = deepFreeze({
  thermal: {
    id: 'incendiary',
    family: 'thermal',
    name: 'Incendiary Lance',
    description: 'Hits burn for 1.2 s: 3 ticks of 15% damage.',
    burn: { duration: 1.2, ticks: 3, damageFraction: 0.15 },
    look: { trail: WEAPON_COLOR_INCENDIARY, trailLength: 1.8, width: 1.25 },
  },
  kinetic: {
    id: 'railshot',
    family: 'kinetic',
    name: 'Railshot',
    description: 'Lances pierce one extra target.',
    pierce: 1,
    look: { head: PALETTE.text, trailLength: 1.6, width: 0.6, headLength: 1.7 },
  },
  arc: {
    id: 'chain',
    family: 'arc',
    name: 'Chain Lance',
    description: 'Hits arc to the nearest enemy within 140 px for 50% damage.',
    chain: { range: 140, damageFraction: 0.5, jumps: 1, duration: 0.16 },
    look: { head: PALETTE.player, arc: PALETTE.player },
  },
  field: {
    id: 'gravitic',
    family: 'field',
    name: 'Gravitic Lance',
    description: 'Hits slow the target to 60% speed for 0.4 s.',
    slow: { duration: 0.4, factor: 0.6 },
    look: { trail: WEAPON_COLOR_GRAVITIC, body: WEAPON_COLOR_GRAVITIC },
  },
  salvage: {
    id: 'prospector',
    family: 'salvage',
    name: 'Prospector Lance',
    description: 'Lance kills drop 25% more orbs.',
    orbBonus: 0.25,
    look: { head: PALETTE.xp },
  },
});

// Apex colours: whiter versions of each evolution's colour, so a second
// stage reads hotter than the first on the additive trails.
export const APEX_COLOR_FLARE = '#ffeccc';
export const APEX_COLOR_COIL = '#c8fbff';
export const APEX_COLOR_STORM = '#e6ffb0';
export const APEX_COLOR_SINGULARITY = '#ded0ff';
export const APEX_COLOR_MOTHERLODE = '#fff0a0';

/**
 * Family → Apex evolution, switched on at FAMILY_APEX_THRESHOLD cards of the
 * family and kept for the run. It replaces the family's first-stage
 * behaviour; `look` is applied on top of the evolved look. `short` is the
 * HUD chip ("APEX <short>"). Numbers: proposta 18/10.
 */
export const WEAPON_APEX = deepFreeze({
  thermal: {
    id: 'solar-flare',
    family: 'thermal',
    name: 'Solar Flare Lance',
    short: 'FLARE',
    description:
      'Burns spread to enemies within 70 px of a burning one, at half duration.',
    // `radius`: rim to rim. A spread burn: `ticks` ticks over
    // durationFraction × the burn's duration, same damage per tick; spread
    // burns do not spread again.
    spread: { radius: 70, durationFraction: 0.5, ticks: 2 },
    look: { trail: APEX_COLOR_FLARE, outer: PALETTE.shot, width: 1.15 },
  },
  kinetic: {
    id: 'coilgun',
    family: 'kinetic',
    name: 'Coilgun',
    short: 'COIL',
    description: 'Lances pierce everything on their line for +25% damage.',
    pierce: Infinity,
    damageMultiplier: 1.25,
    look: { trail: APEX_COLOR_COIL, outer: PALETTE.player, headLength: 1.25 },
  },
  arc: {
    id: 'storm',
    family: 'arc',
    name: 'Storm Lance',
    short: 'STORM',
    description:
      'Hits arc 3 times for 50% damage; the first jump forks into two.',
    chain: { jumps: 3, fork: 2 },
    look: {
      head: APEX_COLOR_STORM,
      arc: PALETTE.status,
      outer: PALETTE.status,
    },
  },
  field: {
    id: 'singularity',
    family: 'field',
    name: 'Singularity Lance',
    short: 'SINGULARITY',
    description:
      'Hits pull the target and enemies within 90 px toward the hit for 0.5 s.',
    pull: { radius: 90, duration: 0.5, speed: 160 }, // radius: to the rim
    look: { body: APEX_COLOR_SINGULARITY, outer: WEAPON_COLOR_GRAVITIC },
  },
  salvage: {
    id: 'motherlode',
    family: 'salvage',
    name: 'Motherlode',
    short: 'MOTHERLODE',
    description:
      'Lance kills drop twice the orbs; Elites always drop a pickup.',
    orbBonus: 1, // +100 %: orbs ×2
    eliteAlwaysDrops: true,
    look: { head: APEX_COLOR_MOTHERLODE, sparkle: PALETTE.xp },
  },
});

/**
 * A family's evolution (or Apex) as the held weapon has it: the weapon's own
 * `evolution`/`apex` on its card's family, else the lance's, under the name
 * the weapon gives it (`familyForms.names`, the Scatter's); Maneuver's are
 * the dash's (its bonus and its Apex).
 */
export function familyForm(family, weaponId, apex = false) {
  const weapon = WEAPONS[weaponId];
  const own =
    weapon?.card?.family === family
      ? weapon[apex ? 'apex' : 'evolution']
      : null;
  const lance = (apex ? WEAPON_APEX : WEAPON_EVOLUTIONS)[family];
  const named = weapon?.familyForms?.names?.[family]?.[apex ? 1 : 0];
  const dash = apex
    ? UPGRADE_FAMILIES[family].apex
    : UPGRADE_FAMILIES[family].bonus;
  return own ?? (lance && named ? { ...lance, name: named } : lance) ?? dash;
}
