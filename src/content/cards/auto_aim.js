// A piloting card (`newFlight`): the run starts with the
// cannon fixed on the nose, aimed by turning the hull; this card frees the
// turret onto today's auto aim. Family, rarity and level: proposta 16/11, the
// cards' own conversation settles where it sits in a run.
export default {
  id: 'auto_aim',
  // Does nothing for a weapon that never aims (the draw leaves it out).
  needsAim: true,
  newFlight: true,
  order: 46,
  category: 'offense',
  family: 'maneuver',
  rarity: 'common',
  icon: '🎯',
  themeColor: '#FFD166',
  // The owner's choice, 17/11: the engine first, the turret certain at level 6.
  unlockLevel: 6,
  unlock: { by: 'pilot', at: 4 },
  newFlightPrerequisites: [{ type: 'upgrade', id: 'propulsors', level: 1 }],
  tags: ['aim', 'turret'],
  text: {
    name: 'Auto Turret',
    summary:
      'Frees the cannon from the nose: the turret turns on its own onto the nearest threat.',
    lore: 'A salvaged fire-control servo. The hull goes where you steer; the gun goes where the danger is.',
    levels: [
      {
        title: 'Free Turret',
        description:
          'The cannon no longer fires only where the nose points: it locks and tracks targets on its own.',
        highlights: ['Fly one way, shoot the other.'],
      },
    ],
  },
  // The weapons that read the base text; weaponText words the others.
  baseTextFor: ['lance', 'harmonic', 'scatter', 'arc-caster', 'seeker-swarm'],
  // With a weapon that never aims it goes in on its own (needsAim): what it is
  // there, where the build shows it.
  weaponText: {
    'shard-halo': {
      levels: [
        {
          description:
            'The Halo needs no aim: the turret only opens the way to the Targeting Matrix and the Flight Computer.',
          highlights: ['Installed on its own: it takes no pick.'],
        },
      ],
    },
    'furnace-corona': {
      levels: [
        {
          description:
            'The Corona needs no aim: the turret only opens the way to the Targeting Matrix and the Flight Computer.',
          highlights: ['Installed on its own: it takes no pick.'],
        },
      ],
    },
  },
  levels: [
    {
      rank: 1,
      effects: [
        {
          type: 'event',
          event: 'upgrade-auto-aim',
          to: ['player', 'combat'],
          payload: {},
        },
      ],
    },
  ],
};
