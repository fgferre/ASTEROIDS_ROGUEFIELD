// A Warden: the first one, on layer 5 (BOSS_BY_LAYER). `displayName` and
// `subtitle` are its WARDEN_KINDS entry; `config` and `components` are the
// base every Warden is built from (choir and null override part of it).
// Listed by src/data/enemies/boss.js from its `tier`. Numbers: proposta 18/10 — the owner's
// play decides.
export default {
  id: 'prime',
  order: 1,
  // Its list, every boss and Herald names one: 'warden' (WARDEN_KINDS),
  // 'sentinel' or 'sovereign' (SENTINEL_KINDS), 'herald' (HERALD_KINDS);
  // `order` is its place in it.
  tier: 'warden',
  displayName: 'Warden Prime',
  subtitle: 'Guardian of the Ring',
  // Its Codex entry (src/data/codex.js), every boss and Herald has one:
  // lore, a hint, and its glyph, an SVG body in a -16..16 box whose
  // `eye` part is lit.
  codex: {
    lore: 'The first gate of the Ring, six plates around a violet core. It keeps the count of everything that enters: stone, light, pilot. Breaking it does not close the ledger; it turns the page.',
    hint: 'Each phase breaks a plate. The red band warns of its charge.',
    glyph:
      '<circle r="11" fill="none" stroke-width="5" stroke-dasharray="9.5 2"/><circle class="eye" r="4.5"/>',
  },
  // Its attacks and warnings, by the name its code announces each with
  // (enemies/boss/attackCue.js): a sample (sfx/manifest.json), { cue: an
  // SFXBus cue, played with its kind }, or { silent: why }.
  cues: {
    'fan-warn': { silent: 'the wedge shows the fan; its shots sound (`fan`)' },
    fan: 'warden-volley',
    volley: 'warden-volley',
    'charge-warn': 'warden-telegraph',
    'charge-start': 'prime-charge',
    'charge-end': 'warden-volley',
  },
  // Its health is config.health × healthScaling per layer past the first ×
  // this, the same whatever cards the run owns: aimed at a 60-90 s fight on
  // its layer. Numbers: proposta 20/10 — the owner's play decides.
  healthFactor: 3.3, // proposta 9/12: was 1.0; its fight back to its length (1.81 while its second stage fled from the ship)
  // Its hits (contact and shots, and what is counted from them) are
  // config.contactDamage and config.projectileDamage × this: set per boss so
  // a fight costs the hull its place in the campaign asks (src/data/sectors.js
  // bossRung). Numbers: proposta 8/12, measured — the owner's play decides.
  damageFactor: 0.1,
  // Its hits per stage × this (boss/phases.js applyStageDamage), solved
  // with `damageFactor` from the campaign-carried good pilot (20 seeds, the
  // ship unkillable but its hit protection running as in play) so the last
  // stage costs the hull about twice the first per minute, the stages
  // between in even steps, and a fight 27 % of the hull × its step (27: the
  // original game's mean per boss over the mean step); 0.5-2 at most, and a
  // hit is capped at 20 % of the hull (PlayerSystem). Proposta 9/12;
  // proposta 9/12: stage 2 was 2, making up for a stage that hardly landed
  // (see its movement); now it lands, with stage 1's hit
  stageDamage: [1, 1, 1.15],
  // Its entrance, the charge: straight in and fast with its ring flung open,
  // a hard stop inside the field, the ring slams shut. Every Warden has one
  // (CONTENT.md "Boss"; modules/enemies/boss/arrival.js). Seconds are on
  // screen. Numbers: proposta 19/10 — the owner's play decides.
  arrival: {
    start: 200, // born this far past the edge, beyond its radius
    motion: 'brake', // 'brake' fast then a hard stop, 'glide', 'heavy'
    curve: 0, // the path's sideways bow (0: a straight line)
    travel: 0.9, // from past the edge to where its fight starts
    close: 0.25, // closing up; the fight starts after it
    open: 1, // how open its pieces fly (0 shut .. 1 as open as it opens)
    spin: 0, // extra spin of its pieces while open, rad/s
    world: 0.25, // the world's speed meanwhile
    recover: 0.5, // back to full speed after it closes
    flare: '#ff6b6b', // the edge lights up in this colour where it crosses
    // The live camera, low and moving, from inside the field toward the edge
    // it comes through; each pair goes from the first value to the second
    // over the entrance: tilt from straight down and turn about the edge's
    // facing (degrees), distance (field units) from the point it looks at,
    // which is `look` of the way from its spot to the Warden.
    shot: { tilt: [62, 66], turn: [-28, -8], distance: [760, 620], look: 0.4 },
  },
  // Its stages (boss/phases.js stageCycle): the first whole, each later one
  // only what it adds. The fan from the start; at the second the volley
  // takes the fan's place and the minions join (proposta 9/12: fan and
  // volley together at 1.5× pace landed about 6 times stage 1's hits a
  // minute, the fan alone 3 times: no stage weight in 0.5-2 kept both); at
  // the third the fan comes back and the charge takes the volley's place
  // (proposta 8/12: fan, volley and charge stacked at double pace measured
  // 6× the hull per minute of stage 1, where the rule asks about 2×), and
  // while a charge is under way the fan waits. Timers and counts here; how
  // fast and how wide the shots fly is `config` below. Numbers: proposta
  // 8/12 — the owner's play decides.
  cycle: [
    {
      fan: true,
      spreadCooldown: 2.4,
      spreadWindup: 0.35,
      spreadProjectileCount: 7,
      // the volley comes in stage 2, the charge in stage 3: their pace here
      // is the one they had there, times that stage's pressure (1.5, 2)
      // (proposta 8/12: they were written as here at 1.35 and 6.2).
      // Proposta 9/12: the volley was 2.0 here (1.33 s in stage 2); alone
      // at that pace it landed 3 times stage 1's hits a minute, at 4.0
      // (2.67 s) 1.5 times (20 campaign seeds, good pilot)
      volleyCooldown: 4.0,
      volleyBurstSize: 5,
      // the minions keep one pace, not pressed: faster ones dragged stage 2
      // past two minutes (the pilot shooting minions, not Prime) and cost
      // more hull than Prime's own shots (measured 8/12). Proposta 8/12: half
      // as many (was 6.5): a pilot who starts at its sector lost 8 of 8, two
      // thirds of the hull to the minions; now 5 of 8
      spawnCooldown: 13,
      chargeCooldown: 12.4,
      chargeWindup: 0.6,
      chargeProjectileCount: 10,
    },
    { fan: false, volley: true, minions: true },
    { fan: true, charge: true, volley: false },
  ],
  timing: {
    pace: ['spreadCooldown', 'volleyCooldown', 'chargeCooldown'],
    warn: ['spreadWindup', 'chargeWindup'],
  },
  config: {
    key: 'boss',
    displayName: 'Warden Prime',
    radius: 60,
    safeDistance: 240,
    entryPadding: 24,
    health: 1500,
    healthScaling: 1.2,
    acceleration: 120,
    contactDamage: 45,
    projectileDamage: 35,
    spreadProjectileSpeed: 260,
    spreadVariance: 0.45,
    spreadArc: 0.85,
    spreadAngleVariance: 0.12,
    volleyShotDelay: 0.16,
    volleyVariance: 0.2,
    volleyProjectileSpeed: 320,
    volleySpread: 0.12,
    minionTypes: ['drone', 'hunter'],
    spawnVariance: 1.1,
    chargeDuration: 1.1,
    chargeRecovery: 1.4,
    chargeSpeedMultiplier: 3.1,
    chargeProjectileSpeed: 420,
    chargeProjectileVariance: 0.08,
    chargeAimVariance: 0.18,
    // proposta 8/12: where each stage starts, so the last stage lasts at
    // least as long as the first (kill rates measured per stage)
    phaseThresholds: [0.85, 0.67],
    phaseCount: 3,
    invulnerabilityDuration: 2.0,
    rewards: Object.freeze({
      xp: 500,
      lootTable: Object.freeze(['core-upgrade', 'weapon-blueprint']),
    }),
    phaseColors: Object.freeze(['#ff6b6b', '#f9c74f', '#4d96ff']),
  },
  components: {
    movement: {
      strategy: 'seeking',
      acceleration: 120,
      maxSpeed: 60,
      safeDistance: 240,
      damping: 0.95,
    },
    movementPhases: [
      {
        strategy: 'seeking',
        acceleration: 80,
        maxSpeed: 45,
        safeDistance: 320,
        damping: 0.96,
        jitter: 0.05,
      },
      // proposta 9/12: was 'orbit' (240, 120, 180 px), whose pull pushes it
      // away past that distance (MovementComponent): Prime fled ~540 px off,
      // its shots flew ~2 s and hardly landed. Now it follows the ship as in
      // stage 1, a little quicker; the pilot sets the gap (~270 px measured)
      {
        strategy: 'seeking',
        acceleration: 120,
        maxSpeed: 60,
        safeDistance: 420,
        damping: 0.96,
        jitter: 0.05,
      },
      {
        strategy: 'parasite',
        acceleration: 280,
        maxSpeed: 160,
        minDistance: 90,
      },
    ],
    collision: {
      shape: 'circle',
      radius: 60,
      response: 'damage',
      contactDamage: 45,
    },
    health: {
      base: 1500,
      armor: 0,
      scaling: 1.2,
      phaseThresholds: [0.85, 0.67],
      invulnerabilityDuration: 2.0,
    },
  },
};
