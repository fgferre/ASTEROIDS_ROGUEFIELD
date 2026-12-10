import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it, expect, vi } from 'vitest';
import { AUDIO_EVENT_CUES } from '../../../src/data/audio/eventCues.js';
import SFXBus from '../../../src/modules/audio/SFXBus.js';
import {
  interceptSampleCues,
  sampleIdFor,
} from '../../../src/modules/audio/samplePlayer.js';
import {
  SAMPLE_CUES,
  SAMPLE_PLAYBACK,
  SAMPLE_PRIORITY,
} from '../../../src/data/audio/samples.js';
import { resolveDistanceMix } from '../../../src/modules/audio/SFXBus.js';
import RandomService from '../../../src/core/RandomService.js';
import {
  createAudioContextStub,
  createGainStub,
} from '../../__helpers__/stubs.js';

// The sample layer (SOUND.md): a cue whose sample is loaded plays it, varied
// and within the voice rules, on the synthesis's bus; any other cue
// synthesizes as before.

const SFX = '../../../src/public/audio/sfx/';
const SFX_BUDGET_BYTES = 3 * 1024 * 1024; // SOUND.md

function folderBytes(dir) {
  return readdirSync(dir).reduce((sum, name) => {
    const path = join(dir, name);
    const stat = statSync(path);
    return sum + (stat.isDirectory() ? folderBytes(path) : stat.size);
  }, 0);
}

/** A bus on stub nodes whose buffer sources record what they play. */
function makeBus() {
  const context = createAudioContextStub({ state: 'running' });
  const sources = [];
  context.createBufferSource = vi.fn(() => {
    const source = {
      buffer: null,
      playbackRate: { value: 1 },
      connect: vi.fn(),
      disconnect: vi.fn(),
      start: vi.fn(),
      stop: vi.fn(),
    };
    sources.push(source);
    return source;
  });
  // A decoded file remembers its path; one second long.
  context.decodeAudioData = vi.fn(async (file) => ({
    path: file.path,
    duration: 1,
  }));

  const random = new RandomService('samples:test');
  const fork = (name) => random.fork(name);
  const scopes = {
    base: random,
    families: { impact: fork('impact'), explosion: fork('explosion') },
    bufferFamilies: { explosion: fork('buffer:explosion') },
  };
  const bus = new SFXBus();
  bus.init(context, {
    effectsDuckGain: createGainStub(),
    effectsGain: createGainStub(),
    getContext: () => context,
    getRandomScopes: () => scopes,
    safePlay: (fn) => fn(),
    randomScopes: scopes,
  });
  return { bus, context, sources };
}

/** A fetch for `manifest` whose files resolve to their own path. */
function fetchFor(manifest) {
  return async (path) =>
    path === 'manifest.json'
      ? { json: async () => manifest }
      : { arrayBuffer: async () => ({ path }) };
}

function sample(files, mix = {}) {
  return { files, gain: 0, priority: SAMPLE_PRIORITY.hit, ...mix };
}

/** The sources that started and were not stopped. */
function live(sources) {
  return sources.filter(
    (s) => s.start.mock.calls.length && !s.stop.mock.calls.length
  );
}

describe('sample layer', () => {
  it('draws variations without repeating the last, varied in pitch and gain, on the cue bus', async () => {
    const { bus, context, sources } = makeBus();
    const files = ['ship-hit/1.mp3', 'ship-hit/2.mp3', 'ship-hit/3.mp3'];
    await bus.samples.load(
      fetchFor({ 'ship-hit': sample(files, { gain: -6 }) })
    );

    for (let i = 0; i < 40; i += 1) {
      context.currentTime = i * 2;
      bus.playShipHit();
    }

    const picks = sources.map((s) => s.buffer.path);
    expect(picks).toHaveLength(40);
    expect(new Set(picks)).toEqual(new Set(files));
    picks.slice(1).forEach((path, i) => expect(path).not.toBe(picks[i]));
    sources.forEach((s) => {
      expect(Math.abs(s.playbackRate.value - 1)).toBeLessThanOrEqual(
        SAMPLE_PLAYBACK.pitchSpread
      );
      const voiceGain = s.connect.mock.calls[0][0];
      const db = 20 * Math.log10(voiceGain.gain.value);
      expect(Math.abs(db + 6)).toBeLessThanOrEqual(
        SAMPLE_PLAYBACK.gainSpreadDb + 1e-9
      );
      expect(voiceGain.connect).toHaveBeenCalledWith(bus.protectedBus);
    });
    // The sample replaced the synthesis.
    expect(context.createOscillator).not.toHaveBeenCalled();
  });

  it('drops a start inside the gap and, at the cap, stops the oldest voice of that sample', async () => {
    const { bus, context, sources } = makeBus();
    await bus.samples.load(
      fetchFor({
        'lance-shot': sample(['lance-shot/1.mp3'], { cap: 2, gap: 30 }),
      })
    );

    [0, 0.01, 0.04, 0.08].forEach((time) => {
      context.currentTime = time;
      bus.playLaserShot();
    });

    // 0.01 s fell inside the 30 ms gap; the third start took the first's place.
    expect(sources).toHaveLength(3);
    expect(sources[0].stop).toHaveBeenCalled();
    expect(live(sources)).toEqual([sources[1], sources[2]]);
  });

  it('a voice leaves the mixer only once its source has ended', async () => {
    const { bus, context, sources } = makeBus();
    await bus.samples.load(
      fetchFor({ 'lance-shot': sample(['lance-shot/1.mp3'], { cap: 1 }) })
    );
    context.currentTime = 0;
    bus.playLaserShot();
    context.currentTime = 0.5;
    bus.playLaserShot();

    // The stolen voice is fading out: still connected until `ended`.
    expect(sources[0].stop).toHaveBeenCalled();
    expect(sources[0].disconnect).not.toHaveBeenCalled();
    sources[0].onended();
    expect(sources[0].disconnect).toHaveBeenCalled();
    expect(sources[1].disconnect).not.toHaveBeenCalled();
  });

  it('a run of XP pickups climbs a semitone each, up to +7, and starts over after a pause', async () => {
    const { bus, context, sources } = makeBus();
    await bus.samples.load(
      fetchFor({ 'xp-collect': sample(['xp-collect/1.mp3'], { gap: 25 }) })
    );
    const { window, max } = SAMPLE_CUES.playXPCollect.climb;

    // Pickups 0.1 s apart (one inside the gap, dropped), then a pause.
    const times = [0, 0.1, 0.11, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.9];
    times.forEach((time) => {
      context.currentTime = time;
      bus.playXPCollect();
    });
    context.currentTime = 0.9 + window + 0.01;
    bus.playXPCollect();

    const semitones = sources.map((s) =>
      Math.round(12 * Math.log2(s.playbackRate.value))
    );
    expect(semitones).toEqual([0, 1, 2, 3, 4, 5, 6, 7, max, max, 0]);
    sources.forEach((s, i) =>
      expect(s.playbackRate.value).toBeCloseTo(2 ** (semitones[i] / 12), 9)
    );
  });

  it('with every voice busy, stops the oldest of the lowest priority below the new one, else drops it', async () => {
    const { bus, context, sources } = makeBus();
    await bus.samples.load(
      fetchFor({
        'ui-hover': sample(['ui-hover/1.mp3'], {
          priority: SAMPLE_PRIORITY.interface,
        }),
        'xp-collect': sample(['xp-collect/1.mp3'], {
          priority: SAMPLE_PRIORITY.reward,
        }),
        'ship-hit': sample(['ship-hit/1.mp3'], {
          priority: SAMPLE_PRIORITY.playerDamage,
        }),
      })
    );
    let time = 0;
    const at = (play) => {
      time += 0.001;
      context.currentTime = time;
      play();
    };

    at(() => bus.playUIHover());
    at(() => bus.playUIHover());
    for (let i = 2; i < SAMPLE_PLAYBACK.maxVoices; i += 1) {
      at(() => bus.playXPCollect());
    }
    const [hoverA, hoverB, firstXp] = sources;

    at(() => bus.playShipHit());
    expect(hoverA.stop).toHaveBeenCalled();
    expect(hoverB.stop).not.toHaveBeenCalled();
    at(() => bus.playShipHit());
    at(() => bus.playShipHit());
    expect(hoverB.stop).toHaveBeenCalled();
    expect(firstXp.stop).toHaveBeenCalled();

    // Nothing below an interface sound or a reward: the new one is dropped.
    const started = sources.length;
    at(() => bus.playUIHover());
    at(() => bus.playXPCollect());
    expect(sources).toHaveLength(started);
    expect(live(sources)).toHaveLength(SAMPLE_PLAYBACK.maxVoices);
  });

  it('a voice that cannot connect is dropped before it stops another to make room', async () => {
    const { bus, sources } = makeBus();
    await bus.samples.load(
      fetchFor({ 'xp-collect': sample(['xp-collect/1.mp3'], { cap: 1 }) })
    );

    bus.playXPCollect();
    bus.ambientBus = null; // torn down: the next voice has nowhere to play
    bus.playXPCollect();

    expect(sources).toHaveLength(1);
    expect(sources[0].stop).not.toHaveBeenCalled();
  });

  it('a cue whose sample is not loaded synthesizes, and a failed manifest logs once', async () => {
    const { bus, context, sources } = makeBus();
    let finishDecode;
    context.decodeAudioData = vi.fn(
      (file) =>
        new Promise((resolve) => {
          finishDecode = () => resolve({ path: file.path, duration: 1 });
        })
    );
    const loading = bus.samples.load(
      fetchFor({ 'ship-hit': sample(['ship-hit/1.mp3']) })
    );

    await vi.waitFor(() => expect(finishDecode).toBeDefined());
    bus.playShipHit(); // still decoding
    expect(context.createOscillator).toHaveBeenCalledTimes(1);
    finishDecode();
    await loading;
    bus.playShipHit();
    bus.playShieldBreak(); // not in the manifest
    expect(sources).toHaveLength(1);
    expect(context.createOscillator).toHaveBeenCalledTimes(2);

    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const broken = makeBus();
    await broken.bus.samples.load(async () => {
      throw new Error('offline');
    });
    broken.bus.playShipHit();
    expect(warn).toHaveBeenCalledTimes(1);
    expect(broken.sources).toHaveLength(0);
    expect(broken.context.createOscillator).toHaveBeenCalledTimes(1);
  });

  it('the explosion picks its sample by size, panned and distance-mixed like its synthesis', async () => {
    expect(sampleIdFor('playExplosion', ['small'])).toBe('explosion-small');
    expect(sampleIdFor('playExplosion', ['medium'])).toBe('explosion-medium');
    expect(sampleIdFor('playExplosion', ['large'])).toBe('explosion-large');
    expect(sampleIdFor('playExplosion', ['huge'])).toBeNull();
    expect(sampleIdFor('playLaserShot', [{}])).toBe('lance-shot');
    // A weapon's own shot, else the lance's.
    expect(sampleIdFor('playLaserShot', [{ weaponId: 'arc-caster' }])).toBe(
      'arc-caster-shot'
    );
    expect(sampleIdFor('playLaserShot', [{ weaponId: 'scatter' }])).toBe(
      'lance-shot'
    );

    const { bus, context, sources } = makeBus();
    await bus.samples.load(
      fetchFor({ 'explosion-medium': sample(['explosion-medium/1.mp3']) })
    );
    const ambientInput = vi.spyOn(bus, '_ambientInput');
    const distance = resolveDistanceMix(600, 0);

    bus.playExplosion('medium', { pan: 0.4, distance });
    expect(sources).toHaveLength(1);
    expect(sources[0].buffer.path).toBe('explosion-medium/1.mp3');
    expect(ambientInput).toHaveBeenCalledWith(0.4, distance);
    expect(context.createOscillator).not.toHaveBeenCalled();

    // No small sample: the small one synthesizes.
    bus.playExplosion('small', { pan: 0, distance: null });
    expect(context.createOscillator).toHaveBeenCalled();
    expect(sources.filter((s) => s.buffer?.path)).toHaveLength(1);
  });

  it("a weapon without a shot of its own plays the lance's sample, not the old synthesis", async () => {
    const { bus, context, sources } = makeBus();
    await bus.samples.load(
      fetchFor({ 'lance-shot': sample(['lance-shot/1.mp3']) })
    );

    bus.playLaserShot({ weaponId: 'arc-caster' });
    expect(sources).toHaveLength(1);
    expect(sources[0].buffer.path).toBe('lance-shot/1.mp3');
    expect(context.createOscillator).not.toHaveBeenCalled();
  });

  it('each Warden attack plays its own file once, not again inside its gap, at the boss', async () => {
    const manifest = JSON.parse(
      readFileSync(new URL(`${SFX}manifest.json`, import.meta.url), 'utf8')
    );
    // The samples the bosses' content files name (src/content/bosses `cues`).
    const ids = Object.entries(SAMPLE_CUES.playBossAttack.pick.samples);
    expect(ids).toHaveLength(16);

    for (const [sample, id] of ids) {
      expect(sample).toBe(id);
      const entry = manifest[id];
      expect(entry, id).toBeDefined();
      entry.files.forEach((file) =>
        expect(existsSync(new URL(`${SFX}${file}`, import.meta.url))).toBe(true)
      );
      expect(entry.cap).toBe(1);

      const { bus, context, sources } = makeBus();
      await bus.samples.load(fetchFor({ [id]: entry }));
      const ambientInput = vi.spyOn(bus, '_ambientInput');
      const play = (time) => {
        context.currentTime = time;
        bus.playBossAttack({ sample, pan: -0.3, distance: null });
      };

      // A ring or volley of shots calls it once per shot, the same frame.
      play(0);
      play(0);
      expect(sources).toHaveLength(1);
      expect(sources[0].buffer.path).toBe(`${id}/1.mp3`);
      expect(ambientInput).toHaveBeenCalledWith(-0.3, null);
      play(entry.gap / 1000 - 0.01);
      expect(sources).toHaveLength(1);
      play(entry.gap / 1000 + 0.01);
      expect(sources).toHaveLength(2);
      expect(context.createOscillator).not.toHaveBeenCalled();
    }

    // A sample no boss names plays nothing at all.
    const { bus, context, sources } = makeBus();
    bus.playBossAttack({ sample: 'ship-hit', pan: 0, distance: null });
    expect(sources).toHaveLength(0);
    expect(context.createOscillator).not.toHaveBeenCalled();
  });

  it("the ending's opening sounds Sovereign's shells right after its last protect move, the fight's gap untouched", async () => {
    const manifest = JSON.parse(
      readFileSync(new URL(`${SFX}manifest.json`, import.meta.url), 'utf8')
    );
    const id = 'sovereign-protect';
    const { gap } = manifest[id];
    const { bus, context, sources } = makeBus();
    await bus.samples.load(fetchFor({ [id]: manifest[id] }));
    const fight = (time) => {
      context.currentTime = time;
      bus.playBossAttack({ sample: id, pan: 0, distance: null });
    };
    const scene = (time) => {
      context.currentTime = time;
      bus.playEndingBeat('opens');
    };

    fight(0);
    // Sovereign falls half a second later: the scene's sound starts
    scene(0.5);
    expect(sources).toHaveLength(2);
    // the fight's own gap still counts from its own last start
    fight(gap / 1000 - 0.01);
    expect(sources).toHaveLength(2);
    fight(gap / 1000 + 0.01);
    expect(sources).toHaveLength(3);
    // and the scene's from its own
    scene(0.5 + gap / 1000 - 0.01);
    expect(sources).toHaveLength(3);
    expect(sources.every((s) => s.buffer.path === `${id}/1.mp3`)).toBe(true);
  });

  it('a health heart pickup plays its own file once, not again inside its gap', async () => {
    const manifest = JSON.parse(
      readFileSync(new URL(`${SFX}manifest.json`, import.meta.url), 'utf8')
    );
    const entry = manifest['heart-pickup'];
    expect(entry.cap).toBe(1);
    expect(
      existsSync(new URL(`${SFX}${entry.files[0]}`, import.meta.url))
    ).toBe(true);
    expect(
      AUDIO_EVENT_CUES.find((row) => row.on === 'health-heart-collected').cue
    ).toBe('playHeartPickup');

    const { bus, context, sources } = makeBus();
    await bus.samples.load(fetchFor({ 'heart-pickup': entry }));
    const play = (time) => {
      context.currentTime = time;
      bus.playHeartPickup();
    };
    play(0);
    expect(sources).toHaveLength(1);
    expect(sources[0].buffer.path).toBe('heart-pickup/1.mp3');
    play(entry.gap / 1000 - 0.01);
    expect(sources).toHaveLength(1);
    expect(context.createOscillator).not.toHaveBeenCalled();
  });

  it('the journey plays each moment by its id, has no burn loop, and fades it all out at the end', async () => {
    const manifest = JSON.parse(
      readFileSync(new URL(`${SFX}manifest.json`, import.meta.url), 'utf8')
    );
    // The engine is the game's own now (render3d/engineEar.js): no loop of
    // its own, no file of it left.
    expect(manifest['travel-burn']).toBeUndefined();
    expect(existsSync(new URL(`${SFX}travel-burn/`, import.meta.url))).toBe(
      false
    );
    const ids = Object.values(SAMPLE_CUES.playTravelMoment.sample);
    expect(ids).toHaveLength(5);
    const entries = Object.fromEntries(ids.map((id) => [id, manifest[id]]));
    ids.forEach((id) =>
      expect(
        existsSync(new URL(`${SFX}${entries[id].files[0]}`, import.meta.url))
      ).toBe(true)
    );

    const { bus, context, sources } = makeBus();
    await bus.samples.load(fetchFor(entries));
    context.currentTime = 30;
    bus.playTravelMoment('ignite');
    bus.playTravelMoment('burn'); // no such moment any more: nothing
    expect(sources).toHaveLength(1);
    expect(sources[0].buffer.path).toBe('travel-ignite/1.mp3');

    // The end (or a skip) fades whatever still plays.
    bus.playTravelMoment('leap');
    bus.stopTravelSounds();
    [0, 1].forEach((i) =>
      expect(sources[i].stop).toHaveBeenCalledWith(
        30 + SAMPLE_PLAYBACK.cutFadeSeconds
      )
    );
    expect(context.createOscillator).not.toHaveBeenCalled();
  });

  it('each sound of the 14/11 audition plays its own file in place of its synthesis', async () => {
    const manifest = JSON.parse(
      readFileSync(new URL(`${SFX}manifest.json`, import.meta.url), 'utf8')
    );
    const at = { pan: 0.2, distance: null };
    // [cue, its arguments, the sample it plays]; the Warden attacks have
    // their own test above.
    const bus = [
      ['playLaserShot', [{ weaponId: 'arc-caster' }], 'arc-caster-shot'],
      ['playLaserShot', [{ weaponId: 'shard-halo' }], 'shard-halo-cut'],
      [
        'playLaserShot',
        [{ weaponId: 'furnace-corona' }],
        'furnace-corona-pulse',
      ],
      ['playLaserShot', [{ weaponId: 'seeker-swarm' }], 'seeker-swarm-launch'],
      ['playHarmonicBeam', [at], 'harmonic-beam'],
      ['playFlakBurst', [at], 'scatter-flak'],
      ['playHunterBurst', [at], 'hunter-burst'],
      ['playTargetLock', [{ lockCount: 1 }], 'target-lock'],
      ['playCasterCharge', [at], 'caster-charge'],
      ['playCasterLaunch', [{ ...at, toPan: -0.4 }], 'caster-launch'],
      ['playCasterImpact', [at], 'caster-impact'],
    ];
    const facade = [
      ['playBossPhaseChange', [{ phase: 1 }], 'boss-phase-change'],
      ['playBossDefeated', [{}], 'boss-defeated'],
    ];

    for (const [cue, args, id] of [...bus, ...facade]) {
      const entry = manifest[id];
      expect(entry, id).toBeDefined();
      expect(
        existsSync(new URL(`${SFX}${entry.files[0]}`, import.meta.url))
      ).toBe(true);
      expect(sampleIdFor(cue, args)).toBe(id);

      const made = makeBus();
      // The lance's sample is there too: a weapon must not fall back to it.
      await made.bus.samples.load(
        fetchFor({ [id]: entry, 'lance-shot': manifest['lance-shot'] })
      );
      // A facade cue is the AudioSystem's own: a stand-in with every one.
      const synthesis = vi.fn();
      const isFacade = facade.some(([name]) => name === cue);
      const target = isFacade
        ? Object.fromEntries(
            Object.keys(SAMPLE_CUES)
              .filter((name) => SAMPLE_CUES[name].facade)
              .map((name) => [name, synthesis])
          )
        : made.bus;
      if (isFacade) {
        interceptSampleCues(target, made.bus.samples, { facade: true });
      }
      target[cue](...args);
      expect(made.sources, cue).toHaveLength(1);
      expect(made.sources[0].buffer.path).toBe(`${id}/1.mp3`);
      expect(synthesis).not.toHaveBeenCalled();
      expect(made.context.createOscillator).not.toHaveBeenCalled();
    }
  });

  it("the Hunter's burst plays once per burst, though the game calls it once per shot", async () => {
    const manifest = JSON.parse(
      readFileSync(new URL(`${SFX}manifest.json`, import.meta.url), 'utf8')
    );
    const entry = manifest['hunter-burst'];
    const { bus, context, sources } = makeBus();
    await bus.samples.load(fetchFor({ 'hunter-burst': entry }));
    // Three shots 0.15 s apart (hunter.js burstDelay), a burst every 3.5 s.
    [0, 0.15, 0.3, 3.5, 3.65, 3.8].forEach((time) => {
      context.currentTime = time;
      bus.playHunterBurst({ pan: 0, distance: null });
    });
    expect(sources).toHaveLength(2);
    expect(sources.map((s) => s.start.mock.calls[0][0])).toEqual([0, 3.5]);
  });

  it("a Warden's burst of plain shots plays its volley once, though the game calls it once per shot", async () => {
    const manifest = JSON.parse(
      readFileSync(new URL(`${SFX}manifest.json`, import.meta.url), 'utf8')
    );
    const entry = manifest['warden-volley'];
    const { bus, context, sources } = makeBus();
    await bus.samples.load(fetchFor({ 'warden-volley': entry }));
    // Prime's volley: five shots 0.16 s apart (content/bosses/prime.js);
    // then the Sovereign's lanes, three shots 0.12 s apart (sovereign.js),
    // the next lanes 1.17 s after (its stage 2, the shortest cycle).
    [0, 0.16, 0.32, 0.48, 0.64, 3, 3.12, 3.24, 4.17, 4.29, 4.41].forEach(
      (time) => {
        context.currentTime = time;
        bus.playBossAttack({ sample: 'warden-volley', pan: 0, distance: null });
      }
    );
    expect(sources.map((s) => s.start.mock.calls[0][0])).toEqual([0, 3, 4.17]);
  });

  it('the sfx folder stays within its size budget', () => {
    expect(
      folderBytes(new URL(SFX, import.meta.url).pathname)
    ).toBeLessThanOrEqual(SFX_BUDGET_BYTES);
  });
});
