// The campaign's last boss (docs/ROTEIRO.md "Final — The Crucible"): the
// machine at the Ring's centre that executes two orders that cannot both be
// obeyed, PROTECT and REBUILD; the fight is reading which one it obeys. A
// faceted core inside a ring of armour plates. PROTECT (cool): the plates
// shut and turn, it soaks most of every hit, and a wall through its centre
// sweeps the field with one gap (the Gatekeeper's barrier, turning); from the
// second phase lanes of shots fire at the ship as well. REBUILD (warm): the
// plates open and the core is exposed (full damage); a cone draws rocks and
// the ship in (the Quarry Maw's pull) while it assembles escorts, and enough
// damage during the assembly scraps it (the Foundry Mother's), leaving it
// reeling and open. Third phase, "the orders do not agree": both at once,
// split by a turning line through it; hits from the REBUILD half land in
// full, from the PROTECT half they are soaked, and the PROTECT half carries
// a wall and the lanes; every assembly, done or scrapped, the two halves
// trade places after a warning, so the open side has to be chased round it. It ends the Crucible, the campaign's tenth sector,
// asked for by kind like a Sentinel but ranked above the Wardens (`tier`).
// Behavior: src/modules/enemies/types/bosses/sovereign.js; listed by
// src/data/enemies/boss.js (SENTINEL_KINDS). Seconds, field px, radians.
// Numbers: proposta 12/11 — the owner's play decides.
export default {
  id: 'sovereign',
  order: 13,
  tier: 'sovereign',
  displayName: 'Sovereign',
  subtitle: 'Continuance',
  codex: {
    lore: 'Continuance kept two orders at the centre of the Ring: protect them, rebuild them. When it could no longer do both, it did not choose. It still turns between them, and everything that reaches it is material.',
    hint: 'Plates shut: it shrugs off shots, ride its wall through the gap. Plates open: hit hard and the rebuild breaks. At the end, stay on its open half.',
    glyph:
      '<circle r="5"/><rect x="-3" y="-15" width="6" height="5"/><rect x="-3" y="-15" width="6" height="5" transform="rotate(60)"/><rect x="-3" y="-15" width="6" height="5" transform="rotate(120)"/><rect x="-3" y="-15" width="6" height="5" transform="rotate(180)"/><rect x="-3" y="-15" width="6" height="5" transform="rotate(240)"/><rect x="-3" y="-15" width="6" height="5" transform="rotate(300)"/><circle class="eye" r="2.5"/>',
  },
  // Its attacks and warnings, by the name its code announces each with
  // (enemies/boss/attackCue.js): a sample (sfx/manifest.json), { cue: an
  // SFXBus cue, played with its kind }, or { silent: why }.
  cues: {
    protect: 'sovereign-protect',
    'rebuild-warn': 'warden-telegraph',
    lanes: 'warden-volley',
    split: 'sovereign-protect',
  },
  layer: 20, // proposta 12/11: the layer it fights on (health scales by it)
  // × Prime's base on layer 20 (prime.js); shut half the time, it soaks far
  // more. Measured on the good bot over the whole sector, 12 seeds: at 0.48
  // its fight ran shorter than Warden Null's; at 0.55 it is the campaign's
  // longest, about 3.5-4.5 minutes when won.
  // proposta 13/11: was 0.55; with the faster wall and 16 rocks in its
  // stage (the-crucible.js) won fights ran 167-220 s, short of the Wardens'
  // margin; at 0.6, 185-238 s, good bot 11 of 24 (was 19), average 3 of 12
  healthFactor: 0.6,
  damageFactor: 1.37, // proposta 8/12: explained in prime.js
  // proposta 8/12: explained in prime.js; was [1, 0.5, 0.5]. With its wall
  // striking once a crossing (`barrier.rest`), its boss hull a minute ran
  // about x1.7 and x3 the first stage's at weight 1 (three runs, 30 fights
  // pooled; boss hits a minute x1.2 and x2.3): the second stage's cone
  // pulls the ship onto its body more often, and a last-stage hit weighs
  // more (more of them are its wall's, at the hit ceiling). The weights
  // bring them to about x1.5 and x2; its first stage lands about one boss
  // hit a minute (6 to 16 % hull a minute run to run), so these are coarse
  stageDamage: [1, 2, 0.73],
  radius: 84, // proposta 12/11
  // XP on top of the type-wide boss drop, like the Sentinels'.
  rewards: { xp: 300 }, // proposta 12/11
  // proposta 12/11: the last phase is the longest stretch of its health,
  // and the longest in time (at 0.7, 0.4 its open half ended it fastest)
  phaseThresholds: [0.88, 0.62],
  phaseCount: 3,
  invulnerabilityDuration: 1.5, // proposta 12/11: s, at each phase change
  // Its entrance: slow and heavy, every plate flung open, shut as it stops.
  // Fields explained in prime.js.
  arrival: {
    start: 180,
    motion: 'heavy',
    curve: 0,
    travel: 1.2, // proposta 12/11
    close: 0.35, // proposta 12/11
    open: 1,
    spin: 1.2,
    world: 0.25,
    recover: 0.5,
    flare: '#fff3d6',
    shot: { tilt: [72, 68], turn: [10, 0], distance: [620, 520], look: 0.55 },
  },
  plateSpeed: 2.5, // proposta 12/11: plateOpen (0..1) per s
  // proposta 12/11: rad/s the plate ring turns, shut (PROTECT) and open
  plateSpin: { protect: 0.9, rebuild: 0.15 },
  protectDamageFactor: 0.15, // proposta 12/11: shut, 15 % gets through
  // Its escorts, from the minion types the field has (BossWave's filter).
  minionTypes: ['drone', 'hunter'],
  // The PROTECT wall: a line through its centre, its gap `gapRadius` px out
  // on the half that reaches the ship first; it warns still, then turns
  // `cycle.sweep` rad/s, starting `lead` rad short of the ship.
  barrier: {
    gapWidth: 170, // proposta 12/11: px
    gapRadius: 220, // proposta 12/11: px from its centre
    lead: 0.9, // proposta 12/11: rad
    thickness: 14, // proposta 12/11: px, like the Gatekeeper's
    // proposta 12/11: was 0.3; the good bot won all 12 seeds with half its
    // hull left (now 6 of 12, the campaign's hardest sector)
    damageFactor: 0.6, // of contactDamage
    push: 200, // px/s away from the line (the ship thrusts 280)
    fade: 0.3, // proposta 12/11: s
    // proposta 8/12: s a wall rests after it strikes the ship, drawn at
    // `restSolid` of its light: one hit a crossing. It pushed the ship
    // ahead of its turn and struck again each time the pilot's hit
    // invulnerability ran out (30-40 hits a fight in 3 of 10 fights)
    rest: 1.2,
    restSolid: 0.35,
  },
  // A lane volley: `count` lines from the core, `spread` rad apart, round
  // the ship's bearing; they warn (the cycle's `laneWarn`), then `shots`
  // shots run down each.
  lanes: {
    count: 3, // proposta 12/11
    length: 520, // proposta 12/11: px, the warning lines
    spread: 0.34, // proposta 12/11: rad
    shots: 3, // proposta 12/11
    shotGap: 0.12, // proposta 12/11: s
    speed: 330, // proposta 12/11: px/s
    damageFactor: 0.6, // proposta 12/11: of projectileDamage
  },
  // The REBUILD pull: rocks in the cone (or, third phase, in the REBUILD
  // half within the cycle's `range`) are dragged in and absorbed at the
  // hull; each adds `rockWorth` to the assembly.
  pull: {
    turnRate: 0.6, // proposta 12/11: rad/s, the cone following the ship
    // proposta 12/11: slower than the Maw's (420, 240): the cone faces the
    // ship, so what it drags in passes the ship
    rockAcceleration: 260, // px/s²
    rockMaxSpeed: 150, // px/s
    absorbReach: 28, // proposta 12/11: px past its hull
    rockWorth: 0.05, // proposta 12/11: of a whole assembly
  },
  scrapShare: 0.035, // proposta 12/11: of max health, lost in one assembly
  stagger: 3, // proposta 12/11: s it reels, open, after a scrap
  drift: {
    acceleration: 60, // proposta 12/11: px/s², toward mid-field
    maxSpeed: 45, // proposta 12/11: px/s
    arrive: 80, // proposta 12/11: px, it slows inside this of the centre
  },
  // The cycle: its first stage whole, then what each later stage adds (the
  // stage rule, boss/phases.js). PROTECT's warning and hold, the wall's
  // turn and the lane volleys in the hold; REBUILD's warning and assembly,
  // the cone, the ship's pull (px/s²; the ship thrusts 280) and its escorts
  // alive at most; the lanes' warning. The third stage's own timers (see
  // `split`) sit in the first stage too, written so the rule gives the
  // third stage the numbers it had by hand (12/11): its split's warning,
  // its flip's warning, a lane volley every `volleyEvery` s and one
  // `flipVolley` s after a flip.
  cycle: [
    {
      protectWindup: 1.2,
      protect: 4,
      sweep: 0.26, // proposta 13/11: was 0.2 (the seeing bot dodged it)
      volleys: 1,
      rebuildWindup: 1.2,
      build: 6,
      arc: 1.2,
      range: 380,
      shipPull: 90,
      escortCap: 2,
      laneWarn: 0.9, // proposta 12/11
      splitWindup: 1.5 * Math.SQRT2, // 1.5 s in the third stage
      flipWindup: 1.4 * Math.SQRT2, // 1.4 s in the third stage
      volleyEvery: 2.3 * 2, // 2.3 s in the third stage
      flipVolley: 0.8 * 2, // 0.8 s in the third stage
    },
    {
      sweep: 0.34, // proposta 13/11: was 0.26 (measured: healthFactor)
      volleys: 3,
      arc: 1.6,
      range: 420,
      shipPull: 170,
      escortCap: 3,
    },
    // both orders at once (`split`); its pull, range, assembly and escorts
    // are the second stage's
    {},
  ], // proposta 12/11; the stages' adds and the timing, proposta 8/12
  // proposta 8/12 — the owner's play decides: the volley intervals are pace;
  // the windups and the lanes' warning warn. PROTECT's hold, the assembly
  // (plates open: full damage) and the stagger stay as written.
  timing: {
    pace: ['volleyEvery', 'flipVolley'],
    warn: [
      'protectWindup',
      'rebuildWindup',
      'laneWarn',
      'splitWindup',
      'flipWindup',
    ],
  },
  // Third stage: the split line turns `spin` rad/s; the PROTECT half fires a
  // lane volley every `volleyEvery` s and carries a wall along its middle;
  // the REBUILD half pulls (`shipPull`, `range`) and assembles (`build` s).
  // An assembly done, or scrapped by `scrapShare` of its max health lost in
  // it, trades the halves: `flipWindup` s of warning, then a lane volley
  // `flipVolley` s after the turn.
  split: {
    spin: 0.44,
    scrapShare: 0.05,
  }, // proposta 12/11
  // It steers itself (the drift above); the phases only name the strategy.
  movementPhases: [
    { strategy: 'linear' },
    { strategy: 'linear' },
    { strategy: 'linear' },
  ],
};
