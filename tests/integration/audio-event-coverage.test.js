import { describe, expect, it, vi } from 'vitest';
import { createServiceManifest } from '../../src/bootstrap/serviceManifest.js';
import { createAudioContextStub } from '../__helpers__/stubs.js';
import { assertManagerWired } from '../__helpers__/audio-manifest-wiring.js';
import eventInventory from '../fixtures/audio-event-inventory.json' with { type: 'json' };
import { STORY } from '../../src/data/story.js';
import { loadVoiceManifest } from '../../src/modules/audio/voiceLines.js';
import voiceManifest from '../../src/public/audio/voice/manifest.json' with { type: 'json' };
import PlayerSystem from '../../src/modules/PlayerSystem.js';

// ---------------------------------------------------------------------------
// Source-derived audio event-coverage lock (plan 02.01 Task 3).
//
// The set of events the audio service registers is DERIVED FROM SOURCE at test
// time — never a hand-counted constant. Codex counted 32 events vs a claimed 33;
// that dispute is exactly why a manual count rots. The derivation resolves the
// REAL `audio` service through the manifest factory with REAL event-bus /
// settings / random instances (NOT sentinels) and reads the instance's
// `_eventListeners` registry (BaseSystem.registerEventListener is the runtime
// source of truth). The committed fixture (audio-event-inventory.json, produced
// by running this same derivation once) locks the reviewed baseline; drift in
// EITHER direction fails loudly and forces a conscious fixture update.
//
// FUTURE: later plans APPEND boss-warning (D-04), combo-broken, player-died to
// the fixture in their own reviewed diffs as those listeners are added. After
// decomposition (02.07 / 02.09) this test additionally asserts exactly-one-
// MANAGER delegation per event, extending the count===1 check below from "one
// listener on the facade" to "one owning manager".
// ---------------------------------------------------------------------------

/**
 * Resolve the real `audio` service via topological factory construction and
 * return the list of event names it registered (one entry per registered
 * listener — duplicates are intentional so callers can assert count===1).
 *
 * Uses the project manifest's REAL factories for event-bus / settings / random
 * (the FIX-05 discipline: real wiring, not mocks). A `createAudioContextStub`
 * is injected so any registration that touches the context runs in node. The
 * constructed instance is destroyed after derivation to remove its listeners
 * from the bus its manifest factory made for it.
 *
 * @returns {string[]} Event names, one per registered listener.
 */
export function resolveRealAudioService() {
  const manifest = createServiceManifest({
    context: { seed: 'audio-event-coverage' },
  });
  const find = (name) => {
    const entry = manifest.find((item) => item.name === name);
    if (!entry) {
      throw new Error(`manifest has no '${name}' entry`);
    }
    return entry;
  };

  // REAL dependency instances via their own manifest factories.
  const eventBus = find('event-bus').factory({ resolved: {}, context: {} });
  const random = find('random').factory({
    resolved: {},
    context: { seed: 'audio-event-coverage' },
  });
  const settings = find('settings').factory({
    resolved: { 'event-bus': eventBus },
    context: {},
  });

  const audio = find('audio').factory({
    resolved: { 'event-bus': eventBus, settings, random },
  });
  // Inject a stub context so context-dependent registration runs in node.
  audio.context = createAudioContextStub();

  return { audio, eventBus };
}

export function deriveRegisteredAudioEvents() {
  const { audio } = resolveRealAudioService();

  const events = (audio._eventListeners || []).map(
    (listener) => listener.eventName
  );

  // Clean up the audio service's listeners on its bus.
  if (typeof audio.destroy === 'function') {
    audio.destroy();
  }

  return events;
}

describe('audio event coverage (source-derived)', () => {
  it('registers a non-empty set of events on the real audio service', () => {
    const derived = deriveRegisteredAudioEvents();
    expect(Array.isArray(derived)).toBe(true);
    expect(derived.length).toBeGreaterThan(0);
  });

  it('live-derived event set equals the committed fixture set (drift fails loudly in both directions)', () => {
    const derived = deriveRegisteredAudioEvents();
    const liveSet = new Set(derived);
    const fixtureSet = new Set(eventInventory);

    // Drift direction 1: a NEW listener was added without updating the fixture.
    const addedLive = [...liveSet].filter((name) => !fixtureSet.has(name));
    expect(
      addedLive,
      `audio service registers events absent from the fixture (add them in a reviewed diff): ${addedLive.join(', ')}`
    ).toEqual([]);

    // Drift direction 2: a listener was removed/renamed but the fixture still lists it.
    const droppedLive = [...fixtureSet].filter((name) => !liveSet.has(name));
    expect(
      droppedLive,
      `fixture lists events the audio service no longer registers (remove them in a reviewed diff): ${droppedLive.join(', ')}`
    ).toEqual([]);
  });

  it('registers each event exactly once on the audio facade', () => {
    const derived = deriveRegisteredAudioEvents();
    const counts = new Map();
    for (const name of derived) {
      counts.set(name, (counts.get(name) || 0) + 1);
    }
    const duplicated = [...counts.entries()]
      .filter(([, count]) => count !== 1)
      .map(([name, count]) => `${name} (x${count})`);
    expect(
      duplicated,
      `events registered more than once on the audio facade: ${duplicated.join(', ')}`
    ).toEqual([]);
  });

  it('fixture is a sorted array of unique event-name strings', () => {
    expect(Array.isArray(eventInventory)).toBe(true);
    expect(eventInventory.length).toBeGreaterThan(0);
    eventInventory.forEach((name) => expect(typeof name).toBe('string'));

    const unique = new Set(eventInventory);
    expect(unique.size).toBe(eventInventory.length);

    const sorted = [...eventInventory].sort();
    expect(eventInventory).toEqual(sorted);
  });
});

describe('audio manifest wiring (assertManagerWired first consumer)', () => {
  it('audio entry declares event-bus/settings/random and flows real deps through', () => {
    // First real consumer of the Task 2 helper. Validates the known-good `audio`
    // entry: deps-complete + factory-source canary + sentinel flow-through with
    // no swallowed construction failure.
    const sentinels = {
      'event-bus': { __sentinel: 'event-bus', on() {}, off() {}, emit() {} },
      settings: { __sentinel: 'settings', getCategoryValues: () => null },
      random: { __sentinel: 'random' },
    };
    const { entry, constructed } = assertManagerWired(
      createServiceManifest(),
      'audio',
      ['event-bus', 'settings', 'random'],
      { sentinels }
    );
    expect(entry.name).toBe('audio');

    // Plan 02.06/02.07: the audio factory composes ALL of the extracted managers
    // from the same three deps (no new manifest deps — they live inside the
    // factory). Construction must succeed (assertManagerWired never swallows a
    // throw) and expose each manager instance — the FIX-05 "manager silently
    // absent" guard. Plan 02.07 adds the SFXBus to this composition.
    expect(constructed.musicMixer).toBeDefined();
    expect(constructed.fileTrackManager).toBeDefined();
    expect(constructed.duckingController).toBeDefined();
    expect(constructed.sfxBus).toBeDefined();
  });

  it('throws when a sentinel is missing for an expected dep (fail-fast, never swallowed)', () => {
    // Proves the helper fails fast on an incomplete sentinel set rather than
    // masking it via a partial construction.
    const incomplete = {
      'event-bus': { on() {}, off() {}, emit() {} },
      settings: { getCategoryValues: () => null },
      // random deliberately omitted
    };
    expect(() =>
      assertManagerWired(
        createServiceManifest(),
        'audio',
        ['event-bus', 'settings', 'random'],
        { sentinels: incomplete }
      )
    ).toThrow();
  });
});

describe('boss-warning → recorded score delegation', () => {
  // Registration proves a listener exists; delegation proves the listener
  // actually drives the score (review fix: registration ≠ delegation).
  // Emitting through the REAL container must call the COMPOSED score instance.
  it('emitting boss-warning invokes sectorScore.onBossEvent exactly once', () => {
    const { audio, eventBus } = resolveRealAudioService();
    expect(audio.musicMixer).toBeDefined();

    const spy = vi.spyOn(audio.sectorScore, 'onBossEvent');
    eventBus.emit('boss-warning', { wave: 4, nextBossWave: 5 });

    expect(spy).toHaveBeenCalledTimes(1);
    expect(spy.mock.calls[0][0]).toBe('boss-warning');

    spy.mockRestore();
    if (typeof audio.destroy === 'function') audio.destroy();
  });

  it('the boss arc drives only the recorded score (no legacy music controller)', () => {
    const { audio, eventBus } = resolveRealAudioService();
    const spy = vi.spyOn(audio.sectorScore, 'onBossEvent');

    eventBus.emit('boss-spawned', {});
    expect(spy.mock.calls[0][0]).toBe('boss-spawned');
    expect(audio.musicController).toBeUndefined();
    expect(audio.setMusicIntensity).toBeUndefined();

    spy.mockRestore();
    audio.destroy();
  });

  it('pause-state-changed delegates to musicMixer.pause()', () => {
    const { audio, eventBus } = resolveRealAudioService();
    const spy = vi.spyOn(audio.musicMixer, 'pause');

    eventBus.emit('pause-state-changed', { isPaused: true });
    expect(spy).toHaveBeenCalledWith(true);

    eventBus.emit('pause-state-changed', { isPaused: false });
    expect(spy).toHaveBeenCalledWith(false);

    spy.mockRestore();
    if (typeof audio.destroy === 'function') audio.destroy();
  });
});

describe('the journey holds the music', () => {
  it('travel-planned lays out the journey score and holds the score; its end hands over', () => {
    const { audio, eventBus } = resolveRealAudioService();
    audio.journeyCue = { play: vi.fn(() => true), end: vi.fn(), stop: vi.fn() };
    const hold = vi.spyOn(audio.sectorScore, 'holdForJourney');
    const plan = { moments: [{ id: 'ignite', at: 1.4 }], duration: 10 };

    eventBus.emit('game-started', { sector: 'dense-core' });
    eventBus.emit('travel-planned', plan);
    expect(audio.journeyCue.play).toHaveBeenCalledWith({
      ...plan,
      chapter: 2,
      onRunOut: expect.any(Function),
    });
    expect(hold).toHaveBeenLastCalledWith(true);

    eventBus.emit('travel-moment', { id: 'leap' });
    expect(audio.journeyCue.end).not.toHaveBeenCalled();
    eventBus.emit('travel-moment', { id: 'end' });
    expect(audio.journeyCue.end).toHaveBeenCalledTimes(1);
    expect(hold).toHaveBeenLastCalledWith(false);

    vi.restoreAllMocks();
    audio.destroy();
  });
});

describe('player-health-changed → DuckingController EDGE delegation (plan 02.06)', () => {
  // The low-HP duck fires on the CROSSING into ≤25% HP only (edge detection,
  // review fix). Emitting through the REAL container must call the COMPOSED
  // DuckingController exactly once per crossing — not once per below-threshold
  // event. No count LITERALS are asserted against the fixture; the assertions are
  // pure delegation/edge behavior on the composed instance.
  it('three consecutive below-threshold events produce EXACTLY ONE duck (edge crossing)', () => {
    const { audio, eventBus } = resolveRealAudioService();
    expect(audio.duckingController).toBeDefined();

    const spy = vi.spyOn(audio.duckingController, 'duck');

    // Three events, all below 25% — only the FIRST (the crossing) ducks.
    eventBus.emit('player-health-changed', { current: 20, max: 100 });
    eventBus.emit('player-health-changed', { current: 15, max: 100 });
    eventBus.emit('player-health-changed', { current: 10, max: 100 });

    expect(spy).toHaveBeenCalledTimes(1);
    expect(spy.mock.calls[0][0]).toMatchObject({ bus: 'music' });

    spy.mockRestore();
    if (typeof audio.destroy === 'function') audio.destroy();
  });

  it('recovery above threshold re-arms the edge so the next dip ducks again', () => {
    const { audio, eventBus } = resolveRealAudioService();
    const spy = vi.spyOn(audio.duckingController, 'duck');

    eventBus.emit('player-health-changed', { current: 20, max: 100 }); // duck 1
    eventBus.emit('player-health-changed', { current: 50, max: 100 }); // recover (re-arm)
    eventBus.emit('player-health-changed', { current: 20, max: 100 }); // duck 2

    expect(spy).toHaveBeenCalledTimes(2);

    spy.mockRestore();
    if (typeof audio.destroy === 'function') audio.destroy();
  });

  it("a heal moves the music's health level back up, as a hurt moves it down", () => {
    const { audio, eventBus } = resolveRealAudioService();
    eventBus.emit('player-health-changed', { current: 20, max: 100 });
    expect(audio.musicMixer.runState.healthRatio).toBe(0.2);

    const ship = { isDead: false, health: 20, maxHealth: 100, eventBus };
    PlayerSystem.prototype.heal.call(ship, 70);
    expect(audio.musicMixer.runState.healthRatio).toBe(0.9);
    expect(audio.lowHealthDuckArmed).toBe(false);

    if (typeof audio.destroy === 'function') audio.destroy();
  });
});

describe('screen-changed → FileTrackManager delegation (plan 02.06)', () => {
  it('screen-changed to menu delegates to fileTrackManager.playTrack (the menu track)', () => {
    const { audio, eventBus } = resolveRealAudioService();
    expect(audio.fileTrackManager).toBeDefined();

    const spy = vi.spyOn(audio.fileTrackManager, 'playTrack');
    eventBus.emit('screen-changed', { screen: 'menu' });

    expect(spy).toHaveBeenCalledTimes(1);
    expect(spy.mock.calls[0][0]).toBe('menu-opening');

    spy.mockRestore();
    if (typeof audio.destroy === 'function') audio.destroy();
  });
});

describe('SFX event → SFXBus delegation (plan 02.07 — registration ≠ delegation)', () => {
  // The SFX synthesis relocated into SFXBus; emitting each SFX event through the
  // REAL container must invoke the corresponding SFXBus method EXACTLY once on
  // the COMPOSED instance (a spy on registration would only prove a listener
  // exists). No count literals are asserted against the fixture — these are pure
  // delegation assertions on the composed SFXBus. The synthesis bodies do not run
  // (the facade is not initialized, so the ensureRunning gate early-returns) —
  // only the delegation edge is exercised, which is exactly what this locks.

  /**
   * Emit `event` with `payload` through the real container and assert the named
   * SFXBus method fired exactly once.
   */
  function expectDelegates(event, payload, method, argMatcher) {
    const { audio, eventBus } = resolveRealAudioService();
    expect(audio.sfxBus, 'audio service must compose an SFXBus').toBeDefined();
    expect(typeof audio.sfxBus[method], `SFXBus must expose '${method}'`).toBe(
      'function'
    );

    const spy = vi.spyOn(audio.sfxBus, method);
    eventBus.emit(event, payload);

    expect(
      spy,
      `'${event}' must delegate to sfxBus.${method} exactly once`
    ).toHaveBeenCalledTimes(1);
    if (typeof argMatcher === 'function') argMatcher(spy.mock.calls[0]);

    spy.mockRestore();
    if (typeof audio.destroy === 'function') audio.destroy();
  }

  it('weapon-fired → playLaserShot', () => {
    expectDelegates(
      'weapon-fired',
      { targeting: { lockCount: 1 } },
      'playLaserShot'
    );
  });

  it('combat-target-lock → playTargetLock', () => {
    expectDelegates('combat-target-lock', { lockCount: 2 }, 'playTargetLock');
  });

  it('enemy-destroyed → playAsteroidBreak', () => {
    expectDelegates('enemy-destroyed', { size: 'small' }, 'playAsteroidBreak');
  });

  it('asteroid-volatile-exploded → playExplosion', () => {
    expectDelegates('asteroid-volatile-exploded', {}, 'playExplosion');
  });

  it('enemy-telegraph → playEnemyTelegraph', () => {
    expectDelegates('enemy-telegraph', {}, 'playEnemyTelegraph');
  });

  it('the elite, surge and deep-field stings play the recordings, once each', () => {
    const { audio, eventBus } = resolveRealAudioService();
    const play = vi.spyOn(audio.musicStings, 'play');
    eventBus.emit('elite-spawned', {});
    eventBus.emit('surge-started', {});
    eventBus.emit('run-continued', { fromLayer: 1 });
    expect(play.mock.calls).toEqual([['elite'], ['surge'], ['deepField']]);
    vi.restoreAllMocks();
    audio.destroy();
  });

  it('salvage-awarded → playSalvageAwarded', () => {
    expectDelegates('salvage-awarded', { amount: 120 }, 'playSalvageAwarded');
  });

  it('hangar-purchased → playHangarPurchase', () => {
    expectDelegates('hangar-purchased', { id: 'x' }, 'playHangarPurchase');
  });

  it('onboarding-step → playTipChime', () => {
    expectDelegates('onboarding-step', { id: 'x' }, 'playTipChime');
  });

  it('weapon-beam-fired → playHarmonicBeam', () => {
    expectDelegates('weapon-beam-fired', { x: 100, y: 50 }, 'playHarmonicBeam');
  });

  it.each([
    ['synergy-unlocked', 'arc', 'playWeaponEvolved'],
    ['synergy-unlocked', 'maneuver', 'playWeaponEvolved'],
    ['apex-unlocked', 'arc', 'playApexUnlocked'],
    ['apex-unlocked', 'maneuver', 'playApexUnlocked'],
  ])('%s of %s, lit by a pick → %s', (event, family, cue) => {
    expectDelegates(event, { family, picked: true, chime: true }, cue);
  });

  it.each([
    ['synergy first', ['synergy-unlocked', 'apex-unlocked']],
    ['apex first', ['apex-unlocked', 'synergy-unlocked']],
  ])(
    'a Synergy and an Apex one pick lights (%s) play only the Apex sound, once; a rebuild none',
    (_order, events) => {
      const { audio, eventBus } = resolveRealAudioService();
      const synergy = vi.spyOn(audio.sfxBus, 'playWeaponEvolved');
      const apex = vi.spyOn(audio.sfxBus, 'playApexUnlocked');
      events.forEach((event) => eventBus.emit(event, { family: 'arc' }));
      expect(synergy).not.toHaveBeenCalled();
      expect(apex).not.toHaveBeenCalled();
      events.forEach((event) =>
        eventBus.emit(event, {
          family: 'arc',
          picked: true,
          chime: event === 'apex-unlocked',
        })
      );
      expect(synergy).not.toHaveBeenCalled();
      expect(apex).toHaveBeenCalledTimes(1);
      audio.destroy();
    }
  );

  it('player-dashed → playDash, sweeping toward the dash', () => {
    expectDelegates(
      'player-dashed',
      { position: { x: 400, y: 300 }, direction: { x: -1, y: 0 } },
      'playDash',
      ([options]) => expect(options.directionX).toBe(-1)
    );
  });

  it('player-braked → playBrake', () => {
    expectDelegates(
      'player-braked',
      { position: { x: 400, y: 300 }, radius: 110 },
      'playBrake'
    );
  });

  it('boss-telegraph from a Ram → playRamSpinUp, not the shared telegraph', () => {
    const { audio, eventBus } = resolveRealAudioService();
    const spinUp = vi.spyOn(audio.sfxBus, 'playRamSpinUp');
    const shared = vi.spyOn(audio.sfxBus, 'playEnemyTelegraph');

    eventBus.emit('boss-telegraph', { enemy: { type: 'ram', x: 600, y: 300 } });
    expect(spinUp).toHaveBeenCalledTimes(1);
    expect(spinUp.mock.calls[0][0].pan).toBeGreaterThan(0);
    expect(shared).not.toHaveBeenCalled();

    eventBus.emit('boss-telegraph', { enemy: { type: 'seeker' } });
    expect(shared).toHaveBeenCalledTimes(1);

    vi.restoreAllMocks();
    audio.destroy();
  });

  it('boss-attack-started → playBossAttack with the sample the boss’s content names, panned to it', () => {
    expectDelegates(
      'boss-attack-started',
      {
        enemy: { type: 'boss', bossKind: 'kiln-engine', x: 760, y: 300 },
        position: { x: 760, y: 300 },
        cue: 'ignite',
      },
      'playBossAttack',
      ([options]) => {
        expect(options.sample).toBe('kiln-engine-ignite');
        expect(options.pan).toBeGreaterThan(0);
      }
    );
  });

  it('a boss’s shots and warnings play what its content names; a declared silence plays nothing', () => {
    const samplesOf = (event, bossKind, cue, fields = {}) => {
      const { audio, eventBus } = resolveRealAudioService();
      const attack = vi.spyOn(audio.sfxBus, 'playBossAttack');
      const drone = vi.spyOn(audio.sfxBus, 'playDroneFire');
      const shared = vi.spyOn(audio.sfxBus, 'playEnemyTelegraph');
      eventBus.emit(event, {
        enemyType: 'boss',
        enemy: { type: 'boss', bossKind, x: 200, y: 300 },
        cue,
        ...fields,
      });
      expect(drone).not.toHaveBeenCalled();
      expect(shared).not.toHaveBeenCalled();
      const samples = attack.mock.calls.map(([options]) => options.sample);
      vi.restoreAllMocks();
      audio.destroy();
      return samples;
    };
    const at = { position: { x: 200, y: 300 } };
    expect(samplesOf('enemy-fired', 'prime', 'fan', at)).toEqual([
      'warden-volley',
    ]);
    expect(samplesOf('enemy-fired', 'null', 'charge-start', at)).toEqual([
      'prime-charge',
    ]);
    expect(samplesOf('enemy-fired', 'choir', 'chorus', at)).toEqual([
      'choir-chorus',
    ]);
    expect(samplesOf('boss-telegraph', 'prime', 'charge-warn')).toEqual([
      'warden-telegraph',
    ]);
    expect(samplesOf('boss-telegraph', 'prime', 'fan-warn')).toEqual([]);
    expect(samplesOf('boss-telegraph', 'quarry-maw', 'intake-warn')).toEqual(
      []
    );
  });

  it('ram-charged → playRamCharge', () => {
    expectDelegates(
      'ram-charged',
      { position: { x: 200, y: 300 } },
      'playRamCharge'
    );
  });

  it('a Husk’s enemy-destroyed → playHuskRelease', () => {
    expectDelegates(
      'enemy-destroyed',
      { enemyType: 'husk', position: { x: 400, y: 300 } },
      'playHuskRelease'
    );
  });

  it('weaver-tether-laid → playWeaverTether', () => {
    expectDelegates(
      'weaver-tether-laid',
      { position: { x: 400, y: 100 } },
      'playWeaverTether'
    );
  });

  it('bulwark-plate-hit → playBulwarkPlateHit; bulwark-plate-broken → playBulwarkPlateBreak', () => {
    const payload = { position: { x: 400, y: 200 } };
    expectDelegates('bulwark-plate-hit', payload, 'playBulwarkPlateHit');
    expectDelegates('bulwark-plate-broken', payload, 'playBulwarkPlateBreak');
  });

  it('caster-telegraphed → playCasterCharge; caster-shell-fired → playCasterLaunch panning to the landing', () => {
    expectDelegates(
      'caster-telegraphed',
      { position: { x: 100, y: 300 } },
      'playCasterCharge'
    );
    expectDelegates(
      'caster-shell-fired',
      { position: { x: 100, y: 300 }, target: { x: 700, y: 300 } },
      'playCasterLaunch',
      ([options]) => {
        expect(options.pan).toBeLessThan(0);
        expect(options.toPan).toBeGreaterThan(0);
      }
    );
  });

  it('caster-shell-landed → playCasterImpact, with no explosion and no music duck', () => {
    const { audio, eventBus } = resolveRealAudioService();
    const impact = vi.spyOn(audio.sfxBus, 'playCasterImpact');
    const explosion = vi.spyOn(audio.sfxBus, 'playExplosion');
    const duck = vi.spyOn(audio, '_duckBigMoment');

    eventBus.emit('caster-shell-landed', {
      position: { x: 400, y: 300 },
      radius: 110,
    });
    expect(impact).toHaveBeenCalledTimes(1);
    expect(explosion).not.toHaveBeenCalled();
    expect(duck).not.toHaveBeenCalled();

    vi.restoreAllMocks();
    audio.destroy();
  });

  it('shade-phased-out → playShadePhase out; shade-phased-in → playShadePhase in', () => {
    const payload = { position: { x: 400, y: 200 } };
    expectDelegates('shade-phased-out', payload, 'playShadePhase', ([o]) =>
      expect(o.out).toBe(true)
    );
    expectDelegates('shade-phased-in', payload, 'playShadePhase', ([o]) =>
      expect(o.out).toBe(false)
    );
  });

  it('upgrade-rerolled → playCardReroll', () => {
    expectDelegates('upgrade-rerolled', {}, 'playCardReroll');
  });

  it('upgrade-banished → playCardBanish', () => {
    expectDelegates('upgrade-banished', {}, 'playCardBanish');
  });

  it('codex-discovered → playCodexDiscovered', () => {
    expectDelegates('codex-discovered', {}, 'playCodexDiscovered');
  });

  it('transmission-shown → playTransmission', () => {
    expectDelegates('transmission-shown', {}, 'playTransmission');
  });

  it('transmission-shown → playTransmissionVoice with the speaker', () => {
    expectDelegates(
      'transmission-shown',
      { speaker: 'THE CHOIR', key: 'warning' },
      'playTransmissionVoice',
      ([speaker]) => expect(speaker).toBe('THE CHOIR')
    );
  });

  it('transmission-shown of a recorded line → its recording, no synthesized voice', async () => {
    await loadVoiceManifest(async () => ({ json: async () => voiceManifest }));
    const { audio, eventBus } = resolveRealAudioService();
    const spy = vi.spyOn(audio.sfxBus, 'playTransmissionVoice');
    eventBus.emit('transmission-shown', {
      speaker: 'THE RING',
      key: 'victory',
      text: STORY.victory,
    });
    expect(spy).not.toHaveBeenCalled();
    audio.destroy();
  });

  it('a line coming back after a banner: its voice held at the cut, no blip or synthesized voice again', () => {
    const { audio, eventBus } = resolveRealAudioService();
    const blip = vi.spyOn(audio.sfxBus, 'playTransmission');
    const synth = vi.spyOn(audio.sfxBus, 'playTransmissionVoice');
    const hold = vi.fn();
    audio.voiceLines = {
      hold,
      play: () => false,
      clear: vi.fn(),
      expect: vi.fn(),
    };
    const line = { speaker: 'THE CHOIR', key: 'warning', text: 'Unvoiced.' };
    eventBus.emit('transmission-cut', line);
    expect(hold).toHaveBeenCalledWith(line);
    eventBus.emit('transmission-shown', { ...line, resumed: true });
    expect(blip).not.toHaveBeenCalled();
    expect(synth).not.toHaveBeenCalled();
    vi.restoreAllMocks();
    audio.destroy();
  });

  it('a recorded line ducks the music on its own stage (not with the voices off) and leaving the run stops it', async () => {
    await loadVoiceManifest(async () => ({ json: async () => voiceManifest }));
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => ({
        ok: true,
        arrayBuffer: async () => new ArrayBuffer(8),
      }))
    );
    const { audio, eventBus } = resolveRealAudioService();
    audio.voiceGain = audio.context.createGain();
    const sources = [];
    audio.context.createBufferSource = vi.fn(() => {
      const source = { connect() {}, start: vi.fn(), stop: vi.fn() };
      sources.push(source);
      return source;
    });
    const duck = vi.spyOn(audio.duckingController, 'duck');
    const line = { speaker: 'THE RING', key: 'victory', text: STORY.victory };
    const say = async () => {
      eventBus.emit('transmission-queued', line);
      await new Promise((resolve) => setTimeout(resolve, 0));
      eventBus.emit('transmission-shown', line);
    };

    await say();
    expect(sources).toHaveLength(1);
    expect(duck).toHaveBeenCalledWith(
      expect.objectContaining({ bus: 'voice' })
    );
    audio.reset();
    expect(sources[0].stop).toHaveBeenCalled();

    duck.mockClear();
    audio.updateVolumeState({ voiceVolume: 0 });
    await say();
    expect(sources).toHaveLength(2);
    expect(duck).not.toHaveBeenCalled();

    vi.unstubAllGlobals();
    audio.destroy();
  });

  it('voice-lines-coming → the coming lines readied ahead of their showing', () => {
    const { audio, eventBus } = resolveRealAudioService();
    const expectLines = vi.fn();
    audio.voiceLines = { expect: expectLines, clear: vi.fn() };
    const entries = [{ key: 'travel:x:0' }, { key: 'chapter:x' }];
    eventBus.emit('voice-lines-coming', { entries });
    expect(expectLines).toHaveBeenCalledWith(entries);
    audio.destroy();
  });

  it('enemy-telegraph far from the player → playEnemyTelegraph with a distance mix', () => {
    expectDelegates(
      'enemy-telegraph',
      { position: { x: 400, y: 1200 } },
      'playEnemyTelegraph',
      ([options]) => {
        expect(options.distance.gain).toBeLessThan(1);
        expect(options.distance.cutoff).toBeLessThan(18000);
      }
    );
  });

  it('pickup-collected → playPickupCollected', () => {
    expectDelegates(
      'pickup-collected',
      { kind: 'magnet' },
      'playPickupCollected'
    );
  });

  it('pickup-spawned → playPickupSpawned', () => {
    expectDelegates('pickup-spawned', { x: 100 }, 'playPickupSpawned');
  });

  it('player-leveled-up → playLevelUp', () => {
    expectDelegates('player-leveled-up', {}, 'playLevelUp');
  });

  it('xp-collected → playXPCollect', () => {
    expectDelegates('xp-collected', {}, 'playXPCollect');
  });

  it('health-heart-collected → playHeartPickup', () => {
    expectDelegates('health-heart-collected', {}, 'playHeartPickup');
  });

  it('travel-moment → its sample, all off at the end; no burn loop', () => {
    expectDelegates(
      'travel-moment',
      { id: 'leap' },
      'playTravelMoment',
      (args) => expect(args[0]).toBe('leap')
    );
    expectDelegates('travel-moment', { id: 'end' }, 'stopTravelSounds');
    const { audio } = resolveRealAudioService();
    expect(audio.sfxBus.playTravelBurn).toBeUndefined();
    expect(audio.sfxBus.stopTravelBurn).toBeUndefined();
    if (typeof audio.destroy === 'function') audio.destroy();
  });

  it('the journey ignites, but not right after the story’s launch did', () => {
    const { audio, eventBus } = resolveRealAudioService();
    const travel = vi.spyOn(audio.sfxBus, 'playTravelMoment');
    const story = vi.spyOn(audio.sfxBus, 'playStoryMoment');
    const ignitions = () =>
      travel.mock.calls.filter(([id]) => id === 'ignite').length +
      story.mock.calls.filter(([id]) => id === 'launch').length;
    // Without the story: the journey's own ignition.
    eventBus.emit('travel-moment', { id: 'ignite' });
    eventBus.emit('travel-moment', { id: 'end' });
    expect(ignitions()).toBe(1);
    // With it: the launch's ignition only; the journey's other sounds stay.
    eventBus.emit('story-moment', { id: 'launch' });
    eventBus.emit('story-moment', { id: 'end' });
    eventBus.emit('travel-moment', { id: 'ignite' });
    eventBus.emit('travel-moment', { id: 'leap' });
    eventBus.emit('travel-moment', { id: 'end' });
    expect(ignitions()).toBe(2);
    expect(travel).toHaveBeenCalledWith('leap');
    // The next journey ignites again.
    eventBus.emit('travel-moment', { id: 'ignite' });
    eventBus.emit('travel-moment', { id: 'end' });
    expect(ignitions()).toBe(3);
    // A story skipped before its launch: the journey ignites.
    eventBus.emit('story-moment', { id: 'end' });
    eventBus.emit('travel-moment', { id: 'ignite' });
    expect(ignitions()).toBe(4);
    audio.destroy();
  });

  it('xp-orb-fused → playOrbFusion', () => {
    expectDelegates(
      'xp-orb-fused',
      { toClass: 'xp-green' },
      'playOrbFusion',
      (call) => {
        expect(call[0]).toBe('xp-green');
      }
    );
  });

  it('enemy-spawned (gold) → playGoldSpawn', () => {
    expectDelegates(
      'enemy-spawned',
      { enemy: { variant: 'gold' } },
      'playGoldSpawn'
    );
  });

  it('enemy-fired (drone) → playDroneFire', () => {
    expectDelegates('enemy-fired', { enemyType: 'drone' }, 'playDroneFire');
  });

  it('enemy-fired (shade) → playDroneFire, the Mote’s shot cue', () => {
    expectDelegates('enemy-fired', { enemyType: 'shade' }, 'playDroneFire');
  });

  it('enemy-fired (hunter) → playHunterBurst', () => {
    expectDelegates('enemy-fired', { enemyType: 'hunter' }, 'playHunterBurst');
  });

  it('enemy-fired (herald) → the cue its content names, with the Herald’s kind', () => {
    expectDelegates(
      'enemy-fired',
      {
        enemyType: 'herald',
        enemy: { heraldKind: 'heat', x: 100, y: 50 },
        cue: 'ignite',
      },
      'playHeraldAttack',
      ([options]) => expect(options.kind).toBe('heat')
    );
  });

  it('herald-spawned → playHeraldSpawn with its kind, panned to it', () => {
    expectDelegates(
      'herald-spawned',
      { kind: 'silence', x: 760, y: 300 },
      'playHeraldSpawn',
      ([options]) => {
        expect(options.kind).toBe('silence');
        expect(options.pan).toBeGreaterThan(0);
      }
    );
  });

  it('flak-burst → playFlakBurst', () => {
    expectDelegates(
      'flak-burst',
      { position: { x: 100, y: 300 } },
      'playFlakBurst',
      ([options]) => expect(options.pan).toBeLessThan(0)
    );
  });

  it('leech-ate → playLeechAte; leech-burst → playLeechBurst', () => {
    expectDelegates(
      'leech-ate',
      { position: { x: 400, y: 300 } },
      'playLeechAte'
    );
    expectDelegates(
      'leech-burst',
      { position: { x: 400, y: 300 } },
      'playLeechBurst'
    );
  });

  it('mine-exploded → playMineExplosion', () => {
    expectDelegates(
      'mine-exploded',
      { radius: 120, damage: 40 },
      'playMineExplosion'
    );
  });

  it('bullet-hit (damage) → playBulletHit', () => {
    expectDelegates(
      'bullet-hit',
      { effectiveDamage: 5, killed: false },
      'playBulletHit'
    );
  });

  it('bullet-hit (boss invuln deflect) → playBossShieldDeflect', () => {
    expectDelegates(
      'bullet-hit',
      { blocked: true, invulnerable: true },
      'playBossShieldDeflect'
    );
  });

  it('player-took-damage → playShipHit', () => {
    expectDelegates('player-took-damage', {}, 'playShipHit');
  });

  it('shield-activated → playShieldActivate', () => {
    expectDelegates('shield-activated', {}, 'playShieldActivate');
  });

  it('shield-hit → playShieldImpact', () => {
    expectDelegates('shield-hit', {}, 'playShieldImpact');
  });

  it('shield-broken → playShieldBreak', () => {
    expectDelegates('shield-broken', {}, 'playShieldBreak');
  });

  it('shield-recharged → playShieldRecharged', () => {
    expectDelegates('shield-recharged', {}, 'playShieldRecharged');
  });

  it('shield-activation-failed → playShieldFail', () => {
    expectDelegates('shield-activation-failed', {}, 'playShieldFail');
  });

  it('shield-shockwave has no listener (nothing emits it; a boss wave calls the cue directly)', () => {
    const { audio, eventBus } = resolveRealAudioService();
    const spy = vi.spyOn(audio.sfxBus, 'playShieldShockwave');
    eventBus.emit('shield-shockwave', {});
    expect(spy).not.toHaveBeenCalled();
    audio.destroy();
  });

  it('upgrade-applied → playUpgradeSelect', () => {
    expectDelegates(
      'upgrade-applied',
      { rarity: 'rare' },
      'playUpgradeSelect',
      (call) => {
        expect(call[0]).toBe('rare');
      }
    );
  });

  it('input-confirmed → playUISelect', () => {
    expectDelegates('input-confirmed', {}, 'playUISelect');
  });

  it('game-started → playUIStartGame', () => {
    expectDelegates('game-started', {}, 'playUIStartGame');
  });

  it('ui-hover → playUIHover (debounced — first hover delegates)', () => {
    expectDelegates('ui-hover', {}, 'playUIHover');
  });

  it('thruster-effect → SFXBus.startThrusterLoop (requires init; loop ownership lives in the bus)', () => {
    const { audio, eventBus } = resolveRealAudioService();
    // handleThrusterEffect early-returns when uninitialized; mark initialized so
    // the delegation edge into SFXBus.startThrusterLoop is exercised.
    audio.initialized = true;
    const spy = vi.spyOn(audio.sfxBus, 'startThrusterLoop');

    eventBus.emit('thruster-effect', {
      type: 'main',
      intensity: 0.8,
      isAutomatic: true,
    });

    expect(spy).toHaveBeenCalledTimes(1);
    expect(spy.mock.calls[0][0]).toBe('main');

    spy.mockRestore();
    if (typeof audio.destroy === 'function') audio.destroy();
  });
});
