// A Warden: three cores orbiting a shared centre; one sings (lit, vulnerable,
// fires) and the voice passes every `singDuration` s. Each phase breaks one
// core. Listed by src/data/enemies/boss.js. Numbers: proposta 18/10 — the
// owner's play decides.
export default {
  id: 'choir',
  order: 2,
  tier: 'warden',
  displayName: 'Warden Choir',
  subtitle: 'Three voices of the Ring',
  codex: {
    lore: 'Three cores that once sang the Ring closed. They were nine; the rest went quiet in the breaking. The hymn was never finished, and what is left still sings it to whoever comes.',
    hint: 'Only the singing core can be hurt. The voice moves on.',
    glyph:
      '<circle cy="-8" r="4.5"/><circle cx="7" cy="5" r="4.5"/><circle cx="-7" cy="5" r="4.5"/><circle class="eye" cy="-8" r="2"/>',
  },
  // Its attacks and warnings, by the name its code announces each with
  // (enemies/boss/attackCue.js): a sample (sfx/manifest.json), { cue: an
  // SFXBus cue, played with its kind }, or { silent: why }.
  cues: {
    'fan-warn': { silent: 'the wedge shows the fan; its shots sound (`fan`)' },
    fan: 'warden-volley',
    'chorus-warn': {
      silent: 'the lines to its focus show it; the chorus sounds as it fires',
    },
    chorus: 'choir-chorus',
  },
  healthFactor: 1.354, // proposta 8/12: was 1.1; its fight back to its length
  damageFactor: 0.72, // proposta 8/12: explained in prime.js
  // proposta 8/12: explained in prime.js
  stageDamage: [1, 0.62, 0.79],
  // proposta 8/12: where each stage starts, so the last stage lasts at
  // least as long as the first (kill rates measured per stage)
  phaseThresholds: [0.9, 0.6],
  // Its entrance, the choir gathers: a curve in, spinning, the three cores
  // far apart (each lights the edge as it crosses), then they draw in. The
  // fields are explained in prime.js. Numbers: proposta 19/10.
  arrival: {
    start: 200,
    motion: 'glide',
    curve: 150,
    travel: 1.3,
    close: 0.35,
    open: 1,
    spin: 4,
    world: 0.25,
    recover: 0.5,
    flare: '#f9c74f',
    shot: { tilt: [60, 64], turn: [-45, 5], distance: [920, 780], look: 0.5 },
  },
  radius: 118, // covers the cores: orbit + core radius
  coreCount: 3,
  coreOrbitRadius: 90,
  coreRadius: 28,
  orbitSpeed: 0.35, // rad/s
  orbitSpeedPerLostCore: 0.35, // rad/s added per broken core
  singDuration: 6,
  dimDamageFactor: 0.25,
  spreadArc: 0.6,
  spreadVariance: 0.3,
  chorusSpread: 0.07,
  // Its stages (boss/phases.js stageCycle): the first whole, each later one
  // only what it adds. The chorus fires `chorusShots` per living core and a
  // core breaks at each stage, so each stage raises the shots to keep the
  // chorus at 9 or more (3×3, 2×5, 1×9). `singDuration`, how long a core is
  // the one to hit, is neither pace nor warning and stays as written.
  // Numbers: proposta 8/12 — the owner's play decides.
  cycle: [
    {
      spreadCooldown: 2.2,
      spreadWindup: 0.45,
      spreadProjectileCount: 5,
      chorusInterval: 10,
      chorusWindup: 1.1,
      chorusShots: 3,
    },
    { chorusShots: 5 },
    { chorusShots: 9 },
  ],
  timing: {
    pace: ['spreadCooldown', 'chorusInterval'],
    warn: ['spreadWindup', 'chorusWindup'],
  },
  chorusProjectileSpeed: 300,
  movementPhases: [
    {
      strategy: 'seeking',
      acceleration: 70,
      maxSpeed: 40,
      safeDistance: 300,
      damping: 0.96,
    },
    {
      strategy: 'seeking',
      acceleration: 80,
      maxSpeed: 50,
      safeDistance: 280,
      damping: 0.96,
    },
    {
      strategy: 'seeking',
      acceleration: 90,
      maxSpeed: 60,
      safeDistance: 260,
      damping: 0.96,
    },
  ],
};
