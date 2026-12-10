// A Sentinel (CONTENT.md "Boss"): a factory of the old Ring that keeps
// building the same chassis. A wide slab with two assembly bays and two arms.
// Its loop: ASSEMBLE (it stops; its bays open, then each builds one escort
// Drone through the Warden's minion path, never past `escortCap` of its own
// alive; open, it takes full damage, and `scrapShare` of its health lost
// during one assembly scraps the units in progress, staggers it and adds
// `scrapVent` s to its next vent), SWEEP (two opposite arms reach out to just
// past the ship's distance, each a ring segment round the body, shown, then
// swung through `sweepArc` in
// `sweepTime`, the direction alternating each cycle; they hurt only the
// ship), VENT (the arms hang, the shell is open: full damage), a drift toward
// mid-field, again. Shut, its shell lets `shellDamageFactor` through. Below
// `phaseThresholds`: a wider sweep, swung back a second time after its own
// warning, and one more escort, and the stage rule
// (boss/phases.js) presses its timing. Behavior:
// src/modules/enemies/types/bosses/foundry-mother.js;
// listed by src/data/enemies/boss.js (SENTINEL_KINDS). Seconds, field px,
// degrees. Numbers: proposta 12/11 — the owner's play decides.
export default {
  id: 'foundry-mother',
  order: 11,
  tier: 'sentinel',
  displayName: 'Foundry Mother',
  subtitle: 'The line was never told to stop',
  codex: {
    lore: "The Reach built the Ring's machines and was never told the Ring had ended. The Mother still lays down the same chassis, one after another, for a fleet no one will launch.",
    hint: 'Hit it hard while it builds and the escort is scrapped. Strike again when its arms hang open.',
    glyph:
      '<rect x="-11" y="-5" width="22" height="10"/><rect x="-8" y="-10" width="5" height="5"/><rect x="3" y="-10" width="5" height="5"/><rect x="11" y="-1" width="5" height="2" transform="rotate(-35 11 0)"/><rect x="-16" y="-1" width="5" height="2" transform="rotate(-35 -11 0)"/><rect class="eye" x="-2" y="-2" width="4" height="4"/>',
  },
  // Its attacks and warnings, by the name its code announces each with
  // (enemies/boss/attackCue.js): a sample (sfx/manifest.json), { cue: an
  // SFXBus cue, played with its kind }, or { silent: why }.
  cues: {
    sweep: 'foundry-mother-sweep',
  },
  layer: 15, // proposta 12/11: the layer it fights on (health scales by it)
  healthFactor: 0.7425, // proposta 12/11
  damageFactor: 2.03, // proposta 8/12: explained in prime.js
  // proposta 9/12: explained in prime.js (its arms land about three times
  // as often per minute in the second stage: the second pass, `cycle`).
  stageDamage: [1, 1.35],
  radius: 78, // proposta 12/11
  // XP on top of the type-wide boss drop, like the other Sentinels: 100 + 500.
  rewards: { xp: 100 }, // proposta 12/11
  // proposta 8/12: where each stage starts, so the last stage lasts at
  // least as long as the first (kill rates measured per stage)
  phaseThresholds: [0.69],
  phaseCount: 2,
  invulnerabilityDuration: 1, // proposta 12/11: s, at the phase change
  // Its entrance: heavy and short, the arms unfolded, folded when it stops.
  // Fields explained in prime.js.
  arrival: {
    start: 170,
    motion: 'heavy',
    curve: 0,
    travel: 0.7, // proposta 12/11
    close: 0.3, // proposta 12/11
    open: 1,
    spin: 0,
    world: 0.3,
    recover: 0.4,
    flare: '#ffb347',
    shot: { tilt: [66, 64], turn: [-18, -4], distance: [660, 580], look: 0.45 },
  },
  shellDamageFactor: 0.3, // proposta 12/11: shut, 30 % gets through
  // Its escorts, from the minion types the field has (BossWave's filter).
  minionTypes: ['drone'],
  bays: {
    warn: 1.2, // proposta 12/11: s, the bays opening before they build
    closeSpeed: 4, // proposta 12/11: bay open (0..1) per s, shutting
  },
  // proposta 12/11: of max health, lost in one assembly. At 0.05 a strong
  // pilot scrapped eight assemblies in ten and the Mother never built.
  scrapShare: 0.07,
  scrapVent: 1.5, // proposta 12/11: s added to the next vent
  stagger: 0.7, // proposta 12/11: s it reels after a scrap
  // Damage over time: one tick every `burnTick` s while the ship's centre is
  // in a sweeping arm's segment, `arms.damageFactor` of contactDamage.
  // proposta 8/12: more, smaller hits. A hit on the hull leaves the ship
  // 0.5 s untouchable (EnemyDamageSystem), so a tick under 0.5 s is lost;
  // a still ship sits in a 70° arm 0.93 s in stage 1 (120° in 1.6 s) and
  // 0.62 s in stage 2 (180°): at 0.55 s two ticks land a pass in both. Each
  // is round(68 × 0.15) = 10 (68 = 45 × the boss's damageFactor 1.5), so a
  // pass costs 20. Was 0.4 s at 0.6: 41 a tick, every other one lost to
  // that 0.5 s, a pass 82 (stage 1, ticks at 0 and 0.8 s) or 41 (stage 2).
  // A pass at its old cost needs ticks of ~20, or ticks the 0.5 s ignores.
  burnTick: 0.55,
  arms: {
    inner: 78, // proposta 12/11: px from its centre (its own radius)
    // proposta 12/11: px, the least reach; was 230, short of where a pilot
    // stands off a shut boss (~300 px from its centre): in 11 fights the
    // arms never landed. At 320 the pilot parked at the field's edge, past
    // the turret's good range, and two fights in nine ran 14 and 20 minutes.
    outer: 300,
    // proposta 12/11: the arms reach `lead` px past the ship's distance when
    // the warning starts, never under `outer` nor past `maxReach` (was a
    // fixed 300: standing off answered it, 11/12 good wins). A ship that has
    // kept far (boss/habits.js, proposta 8/12) is reached past `maxReach`.
    // proposta 8/12: lead 80 → 170, maxReach 420 → 460. The two arms sweep
    // the whole ring, so the one way out is past the claw: 80 px took the
    // ship about 0.4 s of the ~1 s before an arm came by, and the arms
    // landed on 1 swing in 5 (10 good-pilot fights, 7 and 12 ticks). At
    // 170 a ship still gets out past the claw toward the field's sides and
    // corners, or by a dash, about one swing in three.
    lead: 170,
    maxReach: 460,
    width: 70, // proposta 12/11: degrees, each segment
    reachSpeed: 3, // proposta 12/11: armReach (0..1) per s
    // proposta 12/11: was 0.15; a caught ship lost 7-21 a fight, nothing a
    // health pickup did not undo before the next sweep. proposta 13/11: was
    // 0.3; with the sector's harder stages the good pilot still won 11/12
    // at 0.45; at 0.6, 9/12 (all three lost at the Mother, fights 101-165
    // s), the average pilot 3/6. proposta 8/12: was 0.6, one hit of 41 of a
    // 100 hull; now ticks of about 14 (`burnTick` above).
    damageFactor: 0.15,
  },
  ventSpeed: 3, // proposta 12/11: ventOpen (0..1) per s
  drift: {
    acceleration: 80, // proposta 12/11: px/s², toward mid-field
    maxSpeed: 60, // proposta 12/11: px/s
    arrive: 60, // proposta 12/11: px, it slows inside this of the centre
  },
  // The cycle: its first stage whole, then what the second adds (the stage
  // rule, boss/phases.js): the drift; how long a bay builds; its escorts
  // alive at most; the arms' swing (degrees) and its time; the vent; the
  // arms shown before they swing; the swings a cycle.
  cycle: [
    {
      drift: 1.6,
      build: 3,
      escortCap: 4,
      sweepArc: 120,
      sweepTime: 1.6,
      vent: 2.5,
      // proposta 12/11: s shown before they swing; was 1.0, and the arm's
      // leading edge reaches a ship mid-swing a quarter second later: a
      // pilot building-side always flew clear of it.
      armWarn: 0.7,
      passes: 1,
    },
    // proposta 8/12: passes 2, the arms swing back after a fresh warning,
    // placed and reaching from where the ship went: the pace above moves
    // only the drift (1 s of a 10 s cycle), so swings per minute rose 8 %
    // and the second stage landed as often as the first
    { escortCap: 5, sweepArc: 180, passes: 2 },
  ], // proposta 12/11; the second stage's adds, proposta 8/12
  // proposta 8/12 — the owner's play decides: the drift is pace, the arms'
  // warning warns; the swing, the vent, the bays' opening and the build
  // (open, it takes full damage) stay as written.
  timing: { pace: ['drift'], warn: ['armWarn'] },
  // It steers itself (the drift above); the phases only name the strategy.
  movementPhases: [{ strategy: 'linear' }, { strategy: 'linear' }],
};
