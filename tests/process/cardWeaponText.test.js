// A card worded per weapon (`weaponText`) decides its wording for every
// weapon: each weapon is worded there or listed in the card's `baseTextFor`,
// the weapons that read the card's usual text on purpose. So a new weapon
// fails here, card by card, until someone has read each such card with it in
// mind, where it used to fall to the usual text without a word.

import { describe, expect, it } from 'vitest';
import { listContent } from '../../src/content/registry.js';
import UPGRADE_LIBRARY from '../../src/data/upgrades/index.js';

const WEAPON_IDS = listContent('weapons').map(({ id }) => id);
const WORDED = UPGRADE_LIBRARY.filter(({ weaponText }) => weaponText);

describe('cards worded per weapon', () => {
  it('some cards are worded per weapon (the check reads something)', () => {
    expect(WORDED.length).toBeGreaterThan(0);
  });

  it('decide their wording for every weapon, once', () => {
    const problems = WORDED.flatMap(({ id, weaponText, baseTextFor = [] }) => {
      const worded = Object.keys(weaponText);
      return [
        ...WEAPON_IDS.filter(
          (weapon) => !worded.includes(weapon) && !baseTextFor.includes(weapon)
        ).map(
          (weapon) =>
            `card ${id} has no wording decision for weapon ${weapon}: add weaponText['${weapon}'] or list it in baseTextFor`
        ),
        ...worded
          .filter((weapon) => baseTextFor.includes(weapon))
          .map(
            (weapon) =>
              `card ${id} both words weapon ${weapon} and lists it in baseTextFor: keep one`
          ),
        ...[...worded, ...baseTextFor]
          .filter((weapon) => !WEAPON_IDS.includes(weapon))
          .map(
            (weapon) =>
              `card ${id} names weapon ${weapon}, which does not exist: remove it`
          ),
      ];
    });
    expect(problems, problems.join('\n')).toEqual([]);
  });

  it('only a card worded per weapon lists baseTextFor', () => {
    const stray = UPGRADE_LIBRARY.filter(
      ({ weaponText, baseTextFor }) => baseTextFor && !weaponText
    ).map(({ id }) => id);
    expect(stray).toEqual([]);
  });
});
