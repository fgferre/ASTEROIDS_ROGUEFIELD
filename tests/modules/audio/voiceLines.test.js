import { readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import {
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from 'vitest';
import manifest from '../../../src/public/audio/voice/manifest.json' with { type: 'json' };
import { STORY } from '../../../src/data/story.js';
import { SECTORS } from '../../../src/data/sectors.js';
import { BIOMES } from '../../../src/data/biomes.js';
import {
  STORY_LINE_LEAD_MS,
  STORY_SHOT_MS,
  TRAVEL,
} from '../../../src/core/cinematics.js';
import { runModeFor } from '../../../src/core/runMode.js';
import { sceneClock } from '../../../src/core/sceneClock.js';
import {
  createVoicePlayer,
  loadVoiceManifest,
  startsLate,
  voiceFor,
} from '../../../src/modules/audio/voiceLines.js';
import { travelDurationMs } from '../../../src/modules/ui/runCinematics.js';
import {
  TRANSMISSION_CHARS_PER_SECOND,
  TRANSMISSION_HOLD_MS,
  TransmissionQueue,
  VOICE_TAIL_MS,
  bossRushTransmission,
  chapterTransmission,
  deathTransmission,
  endingTransmissions,
  prologueTransmissions,
  revelationTransmissions,
  hangarTransmission,
  heraldTransmission,
  holdMsFor,
  runVoiceLines,
  sightingTransmission,
  stageTransmission,
  travelTransmissions,
  victoryTransmission,
  wardenTransmission,
} from '../../../src/modules/ui/transmissions.js';
import { createAudioContextStub } from '../../__helpers__/stubs.js';

const VOICE_DIR = new URL('../../../src/public/audio/voice/', import.meta.url)
  .pathname;
// 8 MB since the Wake's and the Ring's new voices (0.8.4): about 7.5 MB.
const VOICE_BUDGET_BYTES = 8 * 1024 * 1024;

// Every line the game can say, through the same builders it uses.
function everyLine() {
  const lines = [];
  Object.keys(STORY.chapter).forEach((biome) =>
    lines.push(chapterTransmission(biome))
  );
  BIOMES.forEach(({ layers }) =>
    STORY.death.forEach((_, i) =>
      lines.push(deathTransmission({ int: () => i }, layers[0]))
    )
  );
  SECTORS.forEach((sector) => {
    lines.push(chapterTransmission(sector.biome, sector.id));
    lines.push(...travelTransmissions(sector.id));
    for (let layer = sector.layers[0]; layer <= sector.layers[1]; layer += 1) {
      STORY.death.forEach((_, i) =>
        lines.push(deathTransmission({ int: () => i }, layer, sector))
      );
    }
  });
  Object.entries(STORY.boss).forEach(([kind, said]) =>
    Object.keys(said).forEach((moment) =>
      lines.push(wardenTransmission(0, moment, kind))
    )
  );
  Object.entries(STORY.herald).forEach(([kind, said]) =>
    Object.keys(said).forEach((moment) =>
      lines.push(heraldTransmission(kind, moment))
    )
  );
  Object.keys(STORY.sighting).forEach((type) =>
    lines.push(sightingTransmission(type))
  );
  Object.keys(STORY.hangar).forEach((id) => lines.push(hangarTransmission(id)));
  Object.entries(STORY.stage).forEach(([sector, stages]) =>
    Object.keys(stages).forEach((stage) =>
      lines.push(stageTransmission(sector, Number(stage)))
    )
  );
  Object.keys(STORY.ending).forEach((ending) =>
    lines.push(...endingTransmissions(ending))
  );
  lines.push(...prologueTransmissions());
  lines.push(...revelationTransmissions());
  lines.push(bossRushTransmission(), victoryTransmission());
  return lines.filter(Boolean);
}

function folderBytes(dir) {
  return readdirSync(dir).reduce((sum, name) => {
    const path = join(dir, name);
    const stat = statSync(path);
    return sum + (stat.isDirectory() ? folderBytes(path) : stat.size);
  }, 0);
}

beforeAll(() =>
  loadVoiceManifest(async () => ({ json: async () => manifest }))
);

const typingMs = (text) => (text.length / TRANSMISSION_CHARS_PER_SECOND) * 1000;

describe('recorded lines (src/public/audio/voice)', () => {
  it('every recording says a line the game can say under its key', () => {
    const lines = everyLine();
    const deathSpeakers = ['ring', 'prime', 'choir', 'null'].map(
      (key) => STORY.speaker[key]
    );
    deathSpeakers.forEach((speaker) =>
      expect(
        lines.some((l) => l.key.startsWith('death:') && l.speaker === speaker)
      ).toBe(true)
    );
    const stale = Object.entries(manifest.lines)
      .filter(([, recording]) => !lines.some((l) => voiceFor(l) === recording))
      .map(([id]) => id);
    expect(stale).toEqual([]);
  });

  it('every line of the Wake and the Ring is said by its recording', () => {
    const voiced = [STORY.speaker.wake, STORY.speaker.ring];
    const silent = everyLine()
      .filter((l) => voiced.includes(l.speaker) && !voiceFor(l))
      .map((l) => l.key);
    expect(silent).toEqual([]);
  });

  it('the voice folder stays within its size budget', () => {
    expect(folderBytes(VOICE_DIR)).toBeLessThanOrEqual(VOICE_BUDGET_BYTES);
  });
});

describe('voiceFor', () => {
  const ring = STORY.speaker.ring;

  it('matches a recording only on its exact text', () => {
    const line = chapterTransmission('outer-ring');
    expect(voiceFor(line)).toBe(manifest.lines['chapter:outer-ring']);
    expect(voiceFor({ ...line, text: `${line.text}!` })).toBeNull();
  });

  it("falls back to the biome's recording under the same key", () => {
    const sector = chapterTransmission('dense-core', 'dense-core');
    const biome = chapterTransmission('dense-core');
    expect(sector.key).toBe(biome.key);
    expect(voiceFor(sector)).toBe(manifest.lines['chapter:dense-core']);
    expect(voiceFor(biome)).toBe(manifest.lines['chapter:dense-core@biome']);
  });

  it("keeps a speaker-only recording to that speaker's mouth", () => {
    const text = STORY.death[0];
    expect(voiceFor({ key: 'death:0', speaker: ring, text })).toBeTruthy();
    expect(
      voiceFor({ key: 'death:0', speaker: STORY.speaker.wake, text })
    ).toBeNull();
  });

  it("gives a line said by several speakers each one's own recording", () => {
    const text = STORY.death[0];
    const said = (speaker) => voiceFor({ key: 'death:0', speaker, text });
    expect(said(STORY.speaker.prime)).toBe(manifest.lines['death:0@prime']);
    expect(said(ring)).toBe(manifest.lines['death:0']);
    expect(said(STORY.speaker.sovereign)).toBeNull();
  });

  it("readies a run's death lines in its chapter's Warden's voice", () => {
    BIOMES.forEach(({ layers }) => {
      const deaths = runVoiceLines(runModeFor({}), layers[0]).filter(
        (l) => l.key.startsWith('death:') && l.speaker !== ring
      );
      expect(deaths.length).toBeGreaterThan(0);
      deaths.forEach((l) => expect(voiceFor(l)?.text).toBe(l.text));
    });
  });
});

describe('a recorded line holds through its voice', () => {
  const line = chapterTransmission('outer-ring');
  const voiced = () => voiceFor(line).seconds * 1000 + VOICE_TAIL_MS;

  it('holds at least its voice plus the tail, whatever the typing', () => {
    [0, typingMs(line.text)].forEach((typed) =>
      expect(typed + holdMsFor(line, typed)).toBeGreaterThanOrEqual(voiced())
    );
  });

  it('a line without a recording keeps its hold', () => {
    // every speaker is recorded now: a line whose words were edited has none
    const plain = {
      ...wardenTransmission(0, 'warning', 'prime'),
      text: 'An edited line.',
    };
    expect(voiceFor(plain)).toBeNull();
    expect(holdMsFor(plain, 0)).toBe(TRANSMISSION_HOLD_MS);
    expect(holdMsFor({ ...plain, holdMs: 1234 }, 0)).toBe(1234);
  });

  it('the queue keeps it on screen until then (reduced motion too)', () => {
    const hud = {
      isBannerBusy: () => false,
      showTransmission() {},
      typeTransmission() {},
      hideTransmission: vi.fn(),
    };
    const queue = new TransmissionQueue(hud, () => {});
    queue.push({ ...line, holdMs: 100 });
    queue.update(0, true);
    queue.update(voiced() - 1, true);
    expect(hud.hideTransmission).not.toHaveBeenCalled();
    queue.update(voiced(), true);
    expect(hud.hideTransmission).toHaveBeenCalledTimes(1);
  });
});

describe('the journey fits its spoken lines', () => {
  it('lasts its lines one after the other, never shorter than before', () => {
    SECTORS.forEach(({ id }) => {
      const lines = travelTransmissions(id, TRAVEL.lineHoldMs);
      const spoken = lines.reduce((sum, line) => {
        const typed = typingMs(line.text);
        const voice = voiceFor(line);
        const onScreen = typed + holdMsFor(line, typed);
        if (voice) {
          expect(onScreen).toBeGreaterThanOrEqual(
            voice.seconds * 1000 + VOICE_TAIL_MS
          );
        }
        return sum + onScreen;
      }, 0);
      const before = Math.min(
        TRAVEL.maxMs,
        Math.max(
          TRAVEL.minMs,
          lines.reduce(
            (sum, line) => sum + typingMs(line.text) + TRAVEL.lineHoldMs,
            TRAVEL.leadMs
          )
        )
      );
      const duration = travelDurationMs(lines);
      expect(duration).toBeGreaterThanOrEqual(spoken);
      expect(duration).toBeGreaterThanOrEqual(before);
    });
  });
});

describe('the story fits its spoken lines', () => {
  it("each line's recording ends 300 ms before its shot's cut", () => {
    prologueTransmissions().forEach((line, i) => {
      const voice = voiceFor(line);
      expect(voice).toBeTruthy();
      expect(
        STORY_LINE_LEAD_MS + voice.seconds * 1000 + 300
      ).toBeLessThanOrEqual(STORY_SHOT_MS[i]);
    });
  });
});

describe('createVoicePlayer', () => {
  const line = chapterTransmission('outer-ring');
  const settle = () => new Promise((resolve) => setTimeout(resolve, 0));
  // The page's clock (the scene clock runs on it), in ms.
  let pageMs = 0;
  let pageClock;
  let unhearScene = null;
  beforeEach(() => {
    pageClock = vi.spyOn(performance, 'now').mockImplementation(() => pageMs);
  });
  afterEach(() => {
    sceneClock.resume();
    unhearScene?.();
    unhearScene = null;
    pageClock.mockRestore();
  });

  // A player whose decoded buffers name the file they came from; `at(s)`
  // moves the audio and the page clocks to `s` seconds.
  function makePlayer({
    audible = () => true,
    fail = () => false,
    arrive = async () => {},
  } = {}) {
    const context = createAudioContextStub();
    context.decodeAudioData = vi.fn(async (file) => ({ file, duration: 2 }));
    const sources = [];
    context.createBufferSource = vi.fn(() => {
      const source = {
        connect() {},
        disconnect: vi.fn(),
        start: vi.fn(),
        stop: vi.fn(),
      };
      sources.push(source);
      return source;
    });
    const fetched = [];
    const duck = vi.fn();
    const unduck = vi.fn();
    const player = createVoicePlayer({
      getContext: () => context,
      getDestination: () => ({}),
      audible,
      duck,
      unduck,
      fetchFile: async (file) => {
        fetched.push(file);
        await arrive(file);
        if (fail(file)) throw new Error('offline');
        return { arrayBuffer: async () => file };
      },
    });
    const at = (seconds) => {
      context.currentTime = seconds;
      pageMs = seconds * 1000;
    };
    return { player, sources, fetched, duck, unduck, context, at };
  }

  async function readyPlayer(options) {
    const made = makePlayer(options);
    made.player.queue(line);
    await settle();
    return made;
  }

  it('plays a queued line and ducks the music', async () => {
    const { player, sources, duck } = await readyPlayer();
    expect(player.play(line)).toBe(true);
    expect(sources).toHaveLength(1);
    expect(sources[0].start).toHaveBeenCalled();
    expect(duck).toHaveBeenCalled();
  });

  it('paused with its scene, a voice stops and plays on from where it was, the music ducked for the rest', async () => {
    const { player, sources, duck, unduck, context } = await readyPlayer();
    context.currentTime = 10;
    player.play(line);
    context.currentTime = 10.5;
    player.pause();
    expect(sources[0].stop).toHaveBeenCalled();
    expect(unduck).toHaveBeenCalled();
    context.currentTime = 40;
    player.resume();
    expect(sources).toHaveLength(2);
    expect(sources[1].start).toHaveBeenCalledWith(0, 0.5);
    expect(duck).toHaveBeenLastCalledWith(1.5);
  });

  it('a line dropped while its scene is paused says nothing more on resume', async () => {
    const { player, sources } = await readyPlayer();
    player.play(line);
    player.pause();
    player.release(line);
    player.resume();
    expect(sources).toHaveLength(1);
  });

  it('a line a banner cut plays on from where it stopped as it comes back, the music up in the gap', async () => {
    const { player, sources, duck, unduck, context } = await readyPlayer();
    context.currentTime = 10;
    player.play(line);
    context.currentTime = 10.5;
    player.hold(line);
    expect(sources[0].stop).toHaveBeenCalledWith(10.5 + 0.08);
    expect(unduck).toHaveBeenCalled();
    context.currentTime = 14;
    expect(player.play(line)).toBe(true);
    expect(sources).toHaveLength(2);
    expect(sources[1].start).toHaveBeenCalledWith(0, 0.5);
    expect(duck).toHaveBeenLastCalledWith(1.5);
  });

  it('a voice that had ended when its line was cut says nothing as it comes back', async () => {
    const { player, sources } = await readyPlayer();
    player.play(line);
    sources[0].onended();
    player.hold(line);
    player.play(line);
    expect(sources).toHaveLength(1);
  });

  it('another line shown after a cut plays from its start, and the cut voice is let go', async () => {
    const other = chapterTransmission('dense-core');
    const { player, sources, context } = await readyPlayer();
    player.queue(other);
    await settle();
    context.currentTime = 10;
    player.play(line);
    context.currentTime = 10.5;
    player.hold(line);
    player.play(other);
    expect(sources[1].start).toHaveBeenCalledWith(0, 0);
    player.play(line);
    expect(sources[2].start).toHaveBeenCalledWith(0, 0);
  });

  it('Settings over a cut line does not bring its voice back under the banner', async () => {
    const { player, sources, context } = await readyPlayer();
    context.currentTime = 10;
    player.play(line);
    context.currentTime = 10.5;
    player.hold(line);
    player.pause();
    player.resume();
    expect(sources).toHaveLength(1);
    player.play(line);
    expect(sources[1].start).toHaveBeenCalledWith(0, 0.5);
  });

  it('a line cut while Settings holds its voice plays on from there as it comes back', async () => {
    const { player, sources, context } = await readyPlayer();
    context.currentTime = 10;
    player.play(line);
    context.currentTime = 10.5;
    player.pause();
    player.hold(line);
    player.resume();
    expect(sources).toHaveLength(1);
    player.play(line);
    expect(sources[1].start).toHaveBeenCalledWith(0, 0.5);
  });

  it('a cut line dropped, or the run left, says nothing more', async () => {
    const { player, sources } = await readyPlayer();
    player.play(line);
    player.hold(line);
    player.release(line);
    player.queue(line);
    await settle();
    player.play(line);
    expect(sources[1].start).toHaveBeenCalledWith(0, 0);
    player.hold(line);
    player.clear();
    player.play(line);
    expect(sources).toHaveLength(2);
  });

  it('a cleared line stops its voice and lets the music back up', async () => {
    const { player, sources, unduck } = await readyPlayer();
    player.play(line);
    player.release(line);
    expect(sources[0].stop).toHaveBeenCalled();
    expect(unduck).toHaveBeenCalled();
  });

  it('a line that ended leaves the mixer, not before', async () => {
    const { player, sources } = await readyPlayer();
    player.play(line);
    expect(sources[0].disconnect).not.toHaveBeenCalled();
    sources[0].onended();
    expect(sources[0].disconnect).toHaveBeenCalled();
  });

  it("another line's end leaves the voice playing", async () => {
    const { player, sources } = await readyPlayer();
    player.play(line);
    player.stop(chapterTransmission('dense-core'));
    expect(sources[0].stop).not.toHaveBeenCalled();
  });

  it('says nothing for a line without a recording', async () => {
    const { player, sources } = await readyPlayer();
    const edited = {
      ...wardenTransmission(0, 'warning', 'prime'),
      text: 'An edited line.',
    };
    expect(player.play(edited)).toBe(false);
    expect(sources).toHaveLength(0);
  });

  it("a line under a shared key plays its own recording, never the other's", async () => {
    const sector = chapterTransmission('dense-core', 'dense-core');
    const biome = chapterTransmission('dense-core');
    const { player, sources } = makePlayer();
    // The map readies the sector's line; Descent then says the biome's.
    player.expect([sector]);
    player.queue(biome);
    await settle();
    player.play(biome);
    expect(sources[0].buffer.file).toBe(
      manifest.lines['chapter:dense-core@biome'].file
    );
    player.queue(sector);
    await settle();
    player.play(sector);
    expect(sources[1].buffer.file).toBe(
      manifest.lines['chapter:dense-core'].file
    );
  });

  it('lets go of what it readied once nothing wants it, and retries a failed load', async () => {
    // As the map offers it: the journey's lines, then the sector's chapter.
    const journey = [
      ...travelTransmissions('dense-core'),
      chapterTransmission('dense-core', 'dense-core'),
    ];
    const offline = { file: voiceFor(journey[0]).file };
    const { player, fetched } = makePlayer({
      fail: (file) => file === offline.file,
    });
    const fetches = (entry) =>
      fetched.filter((file) => file === voiceFor(entry).file).length;
    player.expect(journey);
    await settle();
    // A failed line is fetched again when asked for again.
    offline.file = null;
    player.queue(journey[0]);
    expect(fetches(journey[0])).toBe(2);
    // Asked again while kept: no new fetch.
    player.queue(journey[1]);
    expect(fetches(journey[1])).toBe(1);
    await settle();
    // Another offer replaces this one: its lines not queued go.
    player.expect([line]);
    player.queue(journey[2]);
    expect(fetches(journey[2])).toBe(2);
    // A queued line dropped unshown goes too (journey[1] was queued once).
    player.release(journey[1]);
    player.queue(journey[1]);
    expect(fetches(journey[1])).toBe(2);
  });

  it("a run's lines load as it is offered, stay through its fight, and go when the next run's replace them or the menu lets them go", async () => {
    const run = runVoiceLines(runModeFor({ sector: 'quarantine-grid' }));
    const next = runVoiceLines(runModeFor({ sector: 'wardens-reach' }));
    const { player, fetched } = makePlayer();
    const files = (lines) => [
      ...new Set(
        lines
          .map(voiceFor)
          .filter(Boolean)
          .map(({ file }) => file)
      ),
    ];
    player.expect(run);
    expect(fetched).toEqual(files(run));
    // The same set again (the run starts after its offer): nothing reloads.
    player.expect(run);
    expect(fetched).toHaveLength(files(run).length);
    // Its in-fight line is ready when the fight queues it.
    const warning = wardenTransmission(15, 'warning', 'interdictor');
    player.queue(warning);
    expect(fetched).toHaveLength(files(run).length);
    // Dropped (a banner's interrupt) and queued again: still loaded.
    player.release(warning);
    player.queue(warning);
    expect(fetched).toHaveLength(files(run).length);
    // The next run's set: only its new files load; the queued line stays.
    fetched.length = 0;
    player.expect(next);
    const shared = files(run).filter((file) => files(next).includes(file));
    expect(fetched).toEqual(
      files(next).filter((file) => !shared.includes(file))
    );
    player.queue(warning);
    expect(fetched).not.toContain(voiceFor(warning).file);
    // Back on the menu: every file goes; asked again, it loads again.
    player.release(warning);
    player.release(warning);
    player.expect([]);
    fetched.length = 0;
    player.queue(next[0]);
    expect(fetched).toEqual([voiceFor(next[0]).file]);
  });

  it('a recording that arrives late plays only if it ends before its line leaves', () => {
    expect(startsLate(0.3, 2, 3000)).toBe(true);
    expect(startsLate(1, 2, 3000)).toBe(true);
    expect(startsLate(1.01, 2, 3000)).toBe(false);
    // A line whose time on screen is unknown never starts late.
    expect(startsLate(0.01, 2)).toBe(false);
  });

  it('starts a late voice when it still fits, keeps it silent when it would be cut', async () => {
    let deliver;
    const { player, sources, at } = makePlayer({
      arrive: () => new Promise((resolve) => (deliver = resolve)),
    });
    // decodeAudioData stub: every recording lasts 2 s.
    const show = async (onScreenMs, lateS) => {
      player.queue(line);
      at(10);
      player.play({ ...line, onScreenMs });
      at(10 + lateS);
      deliver();
      await settle();
      await settle();
      player.release(line);
    };
    await show(3000, 0.9);
    expect(sources).toHaveLength(1);
    await show(3000, 1.2);
    expect(sources).toHaveLength(1);
  });

  it('a line cut while its file loads, nothing heard yet, is spoken from the top as it comes back', async () => {
    let deliver;
    const { player, sources, at } = makePlayer({
      arrive: () => new Promise((resolve) => (deliver = resolve)),
    });
    player.queue(line);
    at(10);
    player.play({ ...line, onScreenMs: 3500 });
    at(12.5);
    player.hold(line); // the file has still not come
    at(14);
    // Back with 1 s left of its 3.5 s on screen: a fresh line all the same.
    player.play({ ...line, onScreenMs: 1000, resumed: true, elapsedMs: 2500 });
    at(14.5);
    deliver();
    await settle();
    await settle();
    expect(sources).toHaveLength(1);
    expect(sources[0].start).toHaveBeenCalledWith(0, 0);
  });

  it('a line whose file came during the banner, nothing heard yet, is spoken from the top', async () => {
    let deliver;
    const { player, sources, at } = makePlayer({
      arrive: () => new Promise((resolve) => (deliver = resolve)),
    });
    player.queue(line);
    at(10);
    player.play({ ...line, onScreenMs: 3500 });
    player.hold(line);
    deliver();
    await settle();
    await settle();
    expect(sources).toHaveLength(0);
    player.play({ ...line, onScreenMs: 3000, resumed: true, elapsedMs: 500 });
    expect(sources[0].start).toHaveBeenCalledWith(0, 0);
  });

  it('a late voice counts only scene time: a pause under Settings while it loads costs it nothing', async () => {
    let deliver;
    const { player, sources, at } = makePlayer({
      arrive: () => new Promise((resolve) => (deliver = resolve)),
    });
    // Settings over the scene stops the scene clock, and the voice with it
    // (AudioSystem's wiring).
    unhearScene = sceneClock.onChange((paused) =>
      paused ? player.pause() : player.resume()
    );
    // decodeAudioData stub: every recording lasts 2 s; the caption shows 3 s.
    const show = async ({ pauseAt, arriveAt = null, resumeAt, lateAfter }) => {
      sources.length = 0;
      player.queue(line);
      at(10);
      player.play({ ...line, onScreenMs: 3000 });
      at(10 + pauseAt);
      sceneClock.pause();
      if (arriveAt !== null) {
        at(10 + arriveAt);
        deliver();
        await settle();
        await settle();
      }
      at(10 + resumeAt);
      sceneClock.resume();
      if (arriveAt === null) {
        at(10 + resumeAt + lateAfter);
        deliver();
        await settle();
        await settle();
      }
      const said = sources.length;
      player.release(line);
      return said;
    };
    // The file arrives during the pause: it plays on resume, from the start.
    expect(await show({ pauseAt: 0.1, arriveAt: 5, resumeAt: 30 })).toBe(1);
    expect(sources[0].start).toHaveBeenCalledWith(0, 0);
    // Its caption really ran out in scene time (1.5 s + 2 s > 3 s): silent.
    expect(await show({ pauseAt: 1.5, arriveAt: 5, resumeAt: 30 })).toBe(0);
    // Loading through the pause, it arrives after: the pause does not count.
    expect(await show({ pauseAt: 0.1, resumeAt: 30, lateAfter: 0.5 })).toBe(1);
    expect(await show({ pauseAt: 0.1, resumeAt: 30, lateAfter: 1.2 })).toBe(0);
  });

  it('with the voices off a line ducks nothing (its source still plays)', async () => {
    const { player, sources, duck } = await readyPlayer({
      audible: () => false,
    });
    expect(player.play(line)).toBe(true);
    expect(sources).toHaveLength(1);
    expect(duck).not.toHaveBeenCalled();
  });

  it('leaving a run fades the voice, and a line left over from it stays silent', async () => {
    const { player, sources } = await readyPlayer();
    player.play(line);
    player.clear();
    expect(sources[0].stop).toHaveBeenCalled();
    expect(player.play(line)).toBe(true);
    expect(sources).toHaveLength(1);
  });
});
