// A Warden: a dark core inside 8 plates. Phase 2 opens the shell (plates orbit
// as hazards) and inverts the XP pull; phase 3 sheds the plates (`cycle`).
// Listed by src/data/enemies/boss.js. Numbers: proposta 18/10 — the owner's
// play decides.
export default {
  id: 'null',
  order: 3,
  tier: 'warden',
  displayName: 'Warden Null',
  subtitle: 'The silence at the center',
  codex: {
    lore: 'The stillness the Ring kept for its ending. It opens the Ring itself. Everything that falls through the Field falls toward it, and for a thousand years nothing has arrived still burning.',
    hint: 'Pulls the sparks back. Its plates burn when the shell is open.',
    glyph:
      '<circle r="13" fill="none" stroke-width="2"/><circle r="7"/><circle class="eye" r="3"/>',
  },
  // Its attacks and warnings, by the name its code announces each with
  // (enemies/boss/attackCue.js): a sample (sfx/manifest.json), { cue: an
  // SFXBus cue, played with its kind }, or { silent: why }.
  cues: {
    'charge-warn': 'warden-telegraph',
    'charge-start': 'prime-charge',
    'charge-end': 'warden-volley',
    pull: 'null-pull',
  },
  healthFactor: 1.65, // proposta 8/12: was 1.35; its fight back to its length
  damageFactor: 1.14, // proposta 8/12: explained in prime.js
  // proposta 8/12: explained in prime.js; was [1, 0.5, 1.01]. Its open
  // plates no longer ride the charge through the ship (`gatherDuration`):
  // measured at 1 in every stage (5 seeds), its boss hull a minute ran
  // x1.59 and x2.51 the first stage's (boss hits a minute x1.6, x2.5)
  stageDamage: [1, 2, 1.06],
  // proposta 8/12: where each stage starts, so the last stage lasts at
  // least as long as the first (kill rates measured per stage)
  phaseThresholds: [0.8, 0.63],
  // Its entrance, the weight: slow and heavy with its plates spread wide,
  // and they shut at once when it stops. The camera hugs the field. The
  // fields are explained in prime.js. Numbers: proposta 19/10.
  arrival: {
    start: 160,
    motion: 'heavy',
    curve: 0,
    travel: 1.3,
    close: 0.2,
    open: 1,
    spin: 1.5,
    world: 0.25,
    recover: 0.5,
    flare: '#b48cff',
    shot: { tilt: [76, 70], turn: [12, 0], distance: [560, 440], look: 0.6 },
  },
  radius: 70,
  plateCount: 8,
  plateRadius: 16,
  shellSpin: 0.6, // rad/s, closed
  openSpin: 1.1, // rad/s, open
  openOrbitRadius: 150,
  openDuration: 1.2, // s for the shell to spread
  // proposta 8/12: s for the open shell to gather in when a charge winds up
  // (half of it before the plates stop hurting), so the plates no longer
  // ride the dash through the ship (they hit ~20 times a minute, now ~0.5)
  gatherDuration: 0.3,
  plateDamageFactor: 0.6, // of contactDamage
  firstPullDelay: 2, // s after the shell opens
  pullDuration: 3,
  pullSpeed: 260,
  pullAcceleration: 120,
  // Its stages (boss/phases.js stageCycle): the first whole, each later one
  // only what it adds. The charge from the start; the second opens the shell
  // (the plates hurt) and inverts the XP pull; the third sheds the plates,
  // its core exposed, so in their place the pull keeps going and the
  // charge's ring of shots grows. The pull's numbers sit in the first stage
  // though it starts at the second (the rule keeps every timer there).
  // Numbers: proposta 8/12 — the owner's play decides.
  cycle: [
    {
      chargeCooldown: 5.5,
      chargeWindup: 0.8,
      chargeProjectileCount: 8,
      pullInterval: 12,
      pullWindup: 1.0,
    },
    { open: true, pull: true },
    { shed: true, chargeProjectileCount: 16 },
  ],
  timing: {
    pace: ['chargeCooldown', 'pullInterval'],
    warn: ['chargeWindup', 'pullWindup'],
  },
  movementPhases: [
    {
      strategy: 'seeking',
      acceleration: 80,
      maxSpeed: 45,
      safeDistance: 300,
      damping: 0.96,
    },
    {
      strategy: 'orbit',
      acceleration: 200,
      maxSpeed: 90,
      preferredDistance: 240,
    },
    {
      strategy: 'seeking',
      acceleration: 140,
      maxSpeed: 80,
      safeDistance: 200,
      damping: 0.95,
    },
  ],
};
