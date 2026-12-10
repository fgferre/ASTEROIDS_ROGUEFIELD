// A Sentinel (CONTENT.md "Boss"): the boss that ends a sector (a Warden ends a
// chapter). A mining machine of the old Ring that still eats stone: a heavy
// hull, two jaw plates round a furnace core. Its loop: INTAKE (a cone in front of the mouth, then
// the jaws open and pull: rocks in the cone are swallowed, the ship is drawn
// gently in, the open core takes full damage), EJECT (the jaws shut, it turns
// to the ship and spits what it ate as a fan of small rocks), a drift, again.
// Below `phaseThresholds` one phase change: the stage rule speeds the cycle
// (phases.js), and it spits twice, wider, with a heavy rock.
// Behavior: src/modules/enemies/types/bosses/quarry-maw.js; listed by
// src/data/enemies/boss.js (SENTINEL_KINDS). Seconds, field px, radians.
// Numbers: proposta 12/11 — the owner's play decides.
export default {
  id: 'quarry-maw',
  order: 7,
  tier: 'sentinel',
  displayName: 'Quarry Maw',
  subtitle: 'It still eats stone',
  codex: {
    lore: 'We built the Maw to feed the Ring its own stone. The Ring broke; the order to feed it did not. It still eats what drifts past and gives it back smaller, and counted.',
    hint: 'Shut jaws shrug off shots. Fire into the open mouth, from its flank.',
    glyph:
      '<path d="M-12,-9 L2,-11 L12,-3 L3,-3 L-3,-5 L-12,-5Z"/><path d="M-12,9 L2,11 L12,3 L3,3 L-3,5 L-12,5Z"/><circle class="eye" cx="3" r="2.5"/>',
  },
  // Its attacks and warnings, by the name its code announces each with
  // (enemies/boss/attackCue.js): a sample (sfx/manifest.json), { cue: an
  // SFXBus cue, played with its kind }, or { silent: why }.
  cues: {
    'intake-warn': {
      silent:
        'the cone shows the suction coming; it sounds as it pulls (`intake`)',
    },
    intake: 'quarry-maw-intake',
    'eject-warn': {
      silent:
        'the lines show where the rocks will fly; the salvo sounds as it leaves (`eject`)',
    },
    eject: 'quarry-maw-eject',
  },
  layer: 5, // proposta 12/11: the layer it fights on (health scales by it)
  healthFactor: 0.592, // proposta 8/12: was 0.7; its fight back to its length
  damageFactor: 0.34, // proposta 8/12: explained in prime.js
  // proposta 8/12: explained in prime.js
  stageDamage: [1, 0.5],
  radius: 66, // proposta 12/11
  // XP on top of the type-wide boss drop (RewardManager, the same for every
  // boss): 100 + 500 = 600, 60 % of a Warden's 500 + 500.
  rewards: { xp: 100 }, // proposta 12/11
  // proposta 8/12: where each stage starts, so the last stage lasts at
  // least as long as the first (kill rates measured per stage)
  phaseThresholds: [0.68],
  phaseCount: 2,
  invulnerabilityDuration: 1, // proposta 12/11: s, at the phase change
  // Its entrance: heavy and short, jaws flung open, they slam shut when it
  // stops. Fields explained in prime.js.
  arrival: {
    start: 160,
    motion: 'heavy',
    curve: 0,
    travel: 0.7, // proposta 12/11
    close: 0.2, // proposta 12/11
    open: 1,
    spin: 0,
    world: 0.3,
    recover: 0.4,
    flare: '#ffb347',
    shot: { tilt: [66, 64], turn: [-18, -4], distance: [640, 560], look: 0.45 },
  },
  turnRate: 1.1, // proposta 12/11: rad/s, drifting and announcing the intake
  ejectTurnRate: 1.8, // proposta 12/11: rad/s, turning to spit
  jawSpeed: 3.5, // proposta 12/11: open (0..1) per s
  closedDamageFactor: 0.3, // proposta 12/11: shut plates soak 70 %
  cone: { arc: 1.0, range: 340 }, // proposta 12/11: the intake's wedge
  rockPullAcceleration: 420, // proposta 12/11: px/s², rocks in the cone
  rockPullMaxSpeed: 240, // proposta 12/11
  swallowReach: 24, // proposta 12/11: px past the mouth a rock is eaten
  mouthReach: 34, // proposta 12/11: px round the open mouth that hurt
  mouthDamageFactor: 0.6, // proposta 12/11: of contactDamage
  eject: { max: 8, size: 'small', heavySize: 'medium' }, // proposta 12/11
  // The first stage's cycle (the stage rule, phases.js): drift (recovery),
  // the intake's warning and pull, the eject's warning; the fan's arc, its
  // fewest rocks and their speed. `shipPull` (px/s²; the ship thrusts 280)
  // draws the ship in. `salvos` fans leave one after another, `salvoGap` s
  // apart (the next fan's lines show meanwhile), each aimed through the gaps
  // of the one before; `heavy` rocks at a fan's centre are bigger ones that
  // break into more. The intake is the open mouth, the damage window: as
  // written at every stage.
  cycle: [
    {
      drift: 2.4,
      intakeWindup: 1.2,
      intake: 3,
      ejectWindup: 0.9,
      fanArc: 0.8,
      // proposta 8/12: the first stage's fan landed almost nothing (3 rocks
      // at 170 px/s: the good pilot took 7 % hull/min from it against 46 in
      // the second stage): a ship more than 180 px off stepped out of it
      // every time. Fuller (the centre rock still at the ship) and faster,
      // its thrown rocks took the good pilot 10 → 17 % hull/min (9 → 14
      // hits, 20 campaign seeds); the second stage still spits twice,
      // wider, faster and pulls harder.
      ejectMin: 5, // was 3
      ejectSpeed: 220, // was 170
      shipPull: 90,
      salvos: 1,
      salvoGap: 0.55,
      heavy: 0,
    },
    // The second stage (owner, 12/11: "não inova, não fica mais difícil… 3
    // asteroides que são muito fáceis de destruir") spits twice (the second
    // fan through the gaps of the first: more rocks), wider and faster, with
    // a heavy one, and pulls harder.
    {
      salvos: 2,
      heavy: 1,
      fanArc: 1.5,
      ejectSpeed: 230,
      shipPull: 150,
    },
  ], // proposta 12/11; the stage step, proposta 8/12 — the owner's play decides
  timing: {
    pace: ['drift'],
    warn: ['intakeWindup', 'ejectWindup'],
  }, // proposta 8/12 — the owner's play decides
  movementPhases: [
    {
      strategy: 'seeking',
      acceleration: 60,
      maxSpeed: 40,
      safeDistance: 280,
      damping: 0.96,
      jitter: 0.03,
    },
    {
      strategy: 'seeking',
      acceleration: 80,
      maxSpeed: 55,
      safeDistance: 240,
      damping: 0.95,
      jitter: 0.03,
    },
  ], // proposta 12/11
};
