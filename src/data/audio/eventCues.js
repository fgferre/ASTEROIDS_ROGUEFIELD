// src/data/audio/eventCues.js
// Game event → sound. One row per step an event plays, in the order it plays;
// src/modules/audio/eventDispatch.js registers one listener per event and runs
// its rows top to bottom. Enemy cues are rows, never code; an enemy's own cue
// comes from its content file (`cues`, read by a `cueOf` row).
//
// Row fields:
//   on          the EventBus event.
//   cue         the SFXBus method that plays; facade: true → the facade's own
//               boss voice (src/modules/audio/bossVoice.js).
//   run         instead of a cue, a step with logic (state, music, routing),
//               named in src/modules/audio/eventHandlers.js.
//   when        plays only if this payload path is truthy, or if every
//               { path: value } matches; unless: only if the path is falsy.
//   type        plays only for this enemy type (payload.enemyType, else
//               enemy.type, lowercased); among an event's type rows the first
//               match plays. '*' = any type, but the ones in `except`.
//   cueOf       a type row for enemy items (src/content/enemies): plays the
//               cue the enemy's file names under `cues.<cueOf>`, else `cue`
//               (none → the row plays nothing for that enemy).
//   duck        true → the big-moment music duck right after the cue.
//   throttleMs  plays only if more than this many ms passed since it last did.
// Arguments, in this order (none of them → the cue gets no argument):
//   first       a fixed first argument (the explosion's size).
//   arg         one payload value: a path, or [path, fallback] (`||`).
//   payload     true → the payload itself ({} when there is none); with any
//               option below, the payload's fields start the options object.
//   Options object, built in this order:
//     at        'source' → pan + distance mix from payload.position (else
//               payload.enemy); 'payload' → the payload is the position.
//     panX      pan only, from the x at this path.
//     toPanX    toPan, from the x at this path (where the shot lands).
//     fields    { option: path or [path, fallback] } read from the payload.
//     set       fixed option values.

export const AUDIO_EVENT_CUES = Object.freeze([
  { on: 'settings-audio-changed', run: 'volume' },
  { on: 'weapon-fired', run: 'listener' },
  { on: 'weapon-fired', cue: 'playLaserShot', payload: true },
  { on: 'weapon-fired', run: 'engineShot' },
  {
    on: 'combat-target-lock',
    cue: 'playTargetLock',
    unless: 'lost',
    payload: true,
  },

  { on: 'enemy-destroyed', cue: 'playGoldJackpot', when: { variant: 'gold' } },
  {
    on: 'enemy-destroyed',
    cue: 'playAsteroidBreak',
    when: 'size',
    arg: 'size',
  },
  { on: 'enemy-destroyed', run: 'explosion' },
  // An enemy's own death cue (the Husk's release), over the explosion.
  { on: 'enemy-destroyed', cueOf: 'destroyed', at: 'source' },
  { on: 'enemy-destroyed', run: 'enemyDestroyed' },
  {
    on: 'asteroid-volatile-exploded',
    cue: 'playExplosion',
    first: 'large',
    at: 'source',
    duck: true,
  },

  {
    on: 'player-leveled-up',
    cue: 'playLevelUp',
    unless: 'quiet',
    duck: true,
  },
  // All orbs play the same sound (all are tier 1 blue).
  { on: 'xp-collected', cue: 'playXPCollect' },
  // A health heart picked up: its own sample, not positional.
  { on: 'health-heart-collected', cue: 'playHeartPickup' },
  { on: 'xp-orb-fused', cue: 'playOrbFusion', arg: 'toClass' },
  {
    on: 'enemy-spawned',
    cue: 'playGoldSpawn',
    when: { 'enemy.variant': 'gold' },
  },
  { on: 'enemy-spawned', run: 'enemySpawned' },
  { on: 'enemy-telegraph', cue: 'playEnemyTelegraph', at: 'source' },
  { on: 'elite-spawned', run: 'eliteSting' },
  { on: 'weapon-beam-fired', cue: 'playHarmonicBeam', panX: 'position.x' },
  { on: 'weapon-evolved', cue: 'playWeaponEvolved', duck: true },
  { on: 'upgrade-rerolled', cue: 'playCardReroll' },
  { on: 'upgrade-banished', cue: 'playCardBanish' },
  { on: 'codex-discovered', cue: 'playCodexDiscovered' },
  { on: 'surge-started', run: 'surgeSting' },
  // A formation's marks light up on an edge: the surge's warning sting.
  { on: 'formation-warned', run: 'surgeSting' },
  { on: 'run-continued', run: 'deepFieldSting' },
  { on: 'salvage-awarded', cue: 'playSalvageAwarded', arg: 'amount' },
  { on: 'hangar-purchased', cue: 'playHangarPurchase' },
  { on: 'onboarding-step', cue: 'playTipChime' },

  // An enemy may bring its own windup (the Ram's spin-up); other non-bosses
  // get the enemy cue (the boss keeps EffectsSystem's roar).
  { on: 'boss-telegraph', cueOf: 'telegraph', at: 'source' },
  {
    on: 'boss-telegraph',
    type: '*',
    except: ['boss'],
    cue: 'playEnemyTelegraph',
    at: 'source',
  },
  // A Warden's warning before a big move: the charge's lane (Prime, Null),
  // the Gatekeeper's strip, the Sovereign's cone. Not the fan's wedge.
  {
    on: 'boss-telegraph',
    type: 'boss',
    when: { 'telegraph.type': 'charge' },
    cue: 'playBossAttack',
    at: 'source',
    set: { kind: 'windup' },
  },
  {
    on: 'boss-telegraph',
    type: 'boss',
    when: { 'telegraph.type': 'lane' },
    cue: 'playBossAttack',
    at: 'source',
    set: { kind: 'windup' },
  },
  {
    on: 'boss-telegraph',
    type: 'boss',
    when: { 'telegraph.type': 'intake', 'enemy.bossKind': 'sovereign' },
    cue: 'playBossAttack',
    at: 'source',
    set: { kind: 'windup' },
  },
  // A Warden's signature attack (the Maw's intake, the Kiln's wedges
  // igniting, ...): its kind's own sample, at the boss; any other move it
  // names (the Interdictor's lock, the Kiln's slag, ...): the move's.
  {
    on: 'boss-attack-started',
    cue: 'playBossAttack',
    unless: 'move',
    at: 'source',
    fields: { kind: 'enemy.bossKind' },
  },
  {
    on: 'boss-attack-started',
    cue: 'playBossAttack',
    when: 'move',
    at: 'source',
    fields: { kind: 'move' },
  },
  // A Warden's plain shots (the fans, Prime's volley, the end of a charge's
  // ring, the Sovereign's lanes): one sample per burst (its gap). The Null's
  // charge opens with Prime's.
  {
    on: 'enemy-fired',
    type: 'boss',
    when: { 'meta.pattern': 'spread' },
    cue: 'playBossAttack',
    at: 'source',
    set: { kind: 'volley' },
  },
  {
    on: 'enemy-fired',
    type: 'boss',
    when: { 'meta.pattern': 'volley' },
    cue: 'playBossAttack',
    at: 'source',
    set: { kind: 'volley' },
  },
  {
    on: 'enemy-fired',
    type: 'boss',
    when: { 'meta.pattern': 'lane' },
    cue: 'playBossAttack',
    at: 'source',
    set: { kind: 'volley' },
  },
  {
    on: 'enemy-fired',
    type: 'boss',
    when: { 'meta.pattern': 'charge-burst', 'meta.stage': 'end' },
    cue: 'playBossAttack',
    at: 'source',
    set: { kind: 'volley' },
  },
  {
    on: 'enemy-fired',
    type: 'boss',
    when: {
      'enemy.bossKind': 'null',
      'meta.pattern': 'charge-burst',
      'meta.stage': 'start',
    },
    cue: 'playBossAttack',
    at: 'source',
    set: { kind: 'prime' },
  },
  // Prime's charge and the Choir's chorus go live with a ring or a volley of
  // shots (enemy-fired, one per shot): the attack's sample, once (its gap).
  {
    on: 'enemy-fired',
    cue: 'playBossAttack',
    when: {
      'enemy.bossKind': 'prime',
      'meta.pattern': 'charge-burst',
      'meta.stage': 'start',
    },
    at: 'source',
    fields: { kind: 'enemy.bossKind' },
  },
  {
    on: 'enemy-fired',
    cue: 'playBossAttack',
    when: { 'meta.pattern': 'chorus' },
    at: 'source',
    fields: { kind: 'enemy.bossKind' },
  },
  // Support machines' own cues, at the machine's position.
  { on: 'ram-charged', cue: 'playRamCharge', at: 'source' },
  { on: 'weaver-tether-laid', cue: 'playWeaverTether', at: 'source' },
  { on: 'bulwark-plate-hit', cue: 'playBulwarkPlateHit', at: 'source' },
  { on: 'bulwark-plate-broken', cue: 'playBulwarkPlateBreak', at: 'source' },
  { on: 'caster-telegraphed', cue: 'playCasterCharge', at: 'source' },
  // The launch pans from the Caster toward where the shell will land.
  {
    on: 'caster-shell-fired',
    cue: 'playCasterLaunch',
    at: 'source',
    toPanX: 'target.x',
  },
  // Its own impact, not an explosion: 2-4 Casters land every few seconds, so
  // no music duck either.
  { on: 'caster-shell-landed', cue: 'playCasterImpact', at: 'source' },
  {
    on: 'shade-phased-out',
    cue: 'playShadePhase',
    at: 'source',
    set: { out: true },
  },
  {
    on: 'shade-phased-in',
    cue: 'playShadePhase',
    at: 'source',
    set: { out: false },
  },
  // Each Herald kind arrives with its own cue (its attacks: enemy-fired).
  {
    on: 'herald-spawned',
    cue: 'playHeraldSpawn',
    at: 'payload',
    fields: { kind: 'kind' },
  },
  { on: 'flak-burst', cue: 'playFlakBurst', at: 'source' },
  { on: 'leech-ate', cue: 'playLeechAte', at: 'source' },
  { on: 'leech-burst', cue: 'playLeechBurst', at: 'source' },
  { on: 'pickup-collected', cue: 'playPickupCollected', arg: 'kind' },
  { on: 'chest-opening', cue: 'playPickupCollected', arg: 'kind' },
  { on: 'transmission-shown', cue: 'playTransmission' },
  // A story line's recording, else the speaker's synthesized voice.
  { on: 'transmission-queued', run: 'voiceQueued' },
  { on: 'voice-lines-coming', run: 'voiceComing' },
  { on: 'transmission-shown', run: 'voiceShown' },
  { on: 'transmission-cut', run: 'voiceStopped' },
  { on: 'transmission-finished', run: 'voiceStopped' },
  { on: 'transmission-dropped', run: 'voiceStopped' },
  { on: 'pickup-spawned', cue: 'playPickupSpawned', panX: 'x' },

  // Enemy shots, by the firing machine (the batcher reads the shot's fields):
  // its own shot cue, else the Mote's plain shot.
  {
    on: 'enemy-fired',
    cueOf: 'fired',
    cue: 'playDroneFire',
    payload: true,
    at: 'source',
  },
  // Heat's ignite spread flares; Silence's shard leaves with a vacuum.
  {
    on: 'enemy-fired',
    type: 'herald',
    cue: 'playHeraldAttack',
    at: 'source',
    fields: { kind: 'enemy.heraldKind' },
  },
  {
    on: 'mine-exploded',
    cue: 'playMineExplosion',
    payload: true,
    at: 'source',
  },

  // The run-following music: wave progress and the chapter's score (it
  // crossfades in); the boss arc crossfades the Warden's track.
  { on: 'wave-started', run: 'waveStarted' },
  { on: 'boss-warning', run: 'bossArc' },
  { on: 'boss-spawned', cue: 'playBossRoar', facade: true, payload: true },
  { on: 'boss-spawned', run: 'bossArc' },
  {
    on: 'boss-phase-changed',
    cue: 'playBossPhaseChange',
    facade: true,
    payload: true,
  },
  { on: 'boss-phase-changed', run: 'bossArc' },
  { on: 'boss-defeated', cue: 'playBossDefeated', facade: true, payload: true },
  { on: 'boss-defeated', run: 'bossArc' },

  { on: 'bullet-hit', run: 'bulletHit' },
  { on: 'player-took-damage', cue: 'playShipHit' },
  // The ship's own moves: centred on it; the dash whoosh sweeps toward where
  // it goes (the engine's own dash and brake, once its files are in).
  {
    on: 'player-dashed',
    cue: 'playDash',
    panX: 'position.x',
    fields: { directionX: ['direction.x', 0] },
  },
  { on: 'player-braked', cue: 'playBrake', panX: 'position.x' },
  { on: 'shield-activated', cue: 'playShieldActivate' },
  { on: 'shield-hit', cue: 'playShieldImpact' },
  { on: 'shield-broken', cue: 'playShieldBreak' },
  { on: 'shield-recharged', cue: 'playShieldRecharged' },
  // Tapping fast plays one blip, not a buzz.
  { on: 'shield-activation-failed', cue: 'playShieldFail', throttleMs: 250 },
  { on: 'player-health-changed', run: 'playerHealth' },
  { on: 'player-healed', run: 'playerHealth' },
  { on: 'thruster-effect', run: 'listener' },
  { on: 'thruster-effect', run: 'thruster' },
  // The engine follows each step's flight (after its thruster-effect events).
  { on: 'player-moved', run: 'engineStep' },

  // Interface.
  {
    on: 'upgrade-applied',
    cue: 'playUpgradeSelect',
    arg: ['rarity', 'common'],
    // "Equip for me" makes a head start's picks at once: one sound.
    throttleMs: 150,
  },
  { on: 'pause-state-changed', run: 'pauseMusic' },
  { on: 'pause-state-changed', run: 'engineStop', when: 'isPaused' },
  { on: 'pause-state-changed', cue: 'playPauseOpen', when: 'isPaused' },
  { on: 'pause-state-changed', cue: 'playPauseClose', unless: 'isPaused' },
  { on: 'screen-changed', run: 'screen' },
  { on: 'opening-left', run: 'openingLeft' },
  { on: 'ui-overlay-visibility-changed', run: 'overlay' },
  { on: 'input-confirmed', cue: 'playUISelect' },
  { on: 'ui-hover', cue: 'playUIHover', throttleMs: 80 },
  { on: 'game-started', cue: 'playUIStartGame' },
  { on: 'press-start', cue: 'playPressStart' },
  { on: 'remote-link-opened', cue: 'playLaunchConfirm' },
  { on: 'remote-link-opened', cue: 'playRemoteLink' },
  { on: 'game-started', run: 'sectorScoreStart' },
  { on: 'run-won', run: 'runWon' },
  // The ending's act 1 (ui/runCinematics.js): the choice's music from its
  // start; and each drawn beat's sample, the rest silent.
  { on: 'cinematic-started', run: 'endingScore', when: { kind: 'revelation' } },
  {
    on: 'cinematic-ended',
    run: 'endingScoreOver',
    when: { kind: 'revelation' },
  },
  {
    on: 'ending-beat',
    cue: 'playEndingBeat',
    arg: 'id',
    when: { id: 'opens' },
  },
  {
    on: 'ending-beat',
    cue: 'playEndingBeat',
    arg: 'id',
    when: { id: 'return' },
  },
  {
    on: 'ending-beat',
    cue: 'playEndingBeat',
    arg: 'id',
    when: { id: 'depart' },
  },
  { on: 'sector-picked', run: 'sectorScorePrefetch' },

  // The journey between sectors (render3d/travel/moments.js): each moment's
  // sample, all of them fading when it ends. Its score (audio/journeyCue.js)
  // is laid out from the plan as it starts and stops early on a skip; the
  // sector's music hands over at the end. The ship's engine, every frame, as
  // the game's engine heard from the camera (audio/shipEngine.js), gone at
  // the end.
  { on: 'travel-planned', run: 'journeyPlanned' },
  { on: 'travel-moment', run: 'travelMoment' },
  { on: 'travel-moment', cue: 'stopTravelSounds', when: { id: 'end' } },
  { on: 'travel-moment', run: 'journeyEnded', when: { id: 'end' } },
  { on: 'travel-engine', run: 'travelEngine' },
  { on: 'travel-moment', run: 'travelEngineEnd', when: { id: 'end' } },
  // The story before the first journey (render3d/storyScene.js): each
  // moment's sample, the reactors' loop from its first shot to the launch,
  // its own music from the first shot over the sector's, held until the
  // journey after it ends; its launch's ignition is the journey's, which then
  // starts without its own.
  { on: 'story-moment', cue: 'playStoryMoment', arg: 'id' },
  { on: 'story-moment', cue: 'playStoryReactor', when: { id: 'wake' } },
  { on: 'story-moment', run: 'holdScore', when: { id: 'wake' } },
  { on: 'story-moment', run: 'storyScore', when: { id: 'wake' } },
  { on: 'story-moment', cue: 'stopStoryReactor', when: { id: 'launch' } },
  { on: 'story-moment', run: 'storyIgnited', when: { id: 'launch' } },
  { on: 'story-moment', cue: 'stopStorySounds', when: { id: 'end' } },
  // Its engines, every frame, as the game's engine (audio/shipEngine.js).
  { on: 'story-engines', run: 'storyEngines' },
  { on: 'story-moment', run: 'storyEnginesEnd', when: { id: 'end' } },
  { on: 'story-moment', run: 'releaseScore', when: { id: 'end' } },
]);
