// The recorded music of a campaign sector (data/audio/sectorScores.js): a
// looping stage track and a boss track of the same length that play
// sample-synced, the boss one silent until a Warden warns. Decoded, each
// track holds about 60 MB: the boss one is only decoded from two layers
// before its Warden's (or at a boss event), then joins the stage in phase,
// silent until its crossfade. The run's danger
// (the mixer's run intensity) opens and lifts the stage track. Three one-shot stingers mark the boss
// warning, the sector cleared and the signal lost.
//
//   stage → lowpass (danger) → dangerGain → stageFade ┐
//   boss → bossFade ──────────────────────────────────┴→ output (fades)
//     → pauseLowpass → pauseGain → target (the music duck node)
//   stingers → target
import { directorFor } from '../../data/layers.js';
import {
  SECTOR_SCORES,
  SECTOR_SCORE_MIX as MIX,
  SECTOR_SCORE_STINGERS,
} from '../../data/audio/sectorScores.js';

// Encoder padding: the first sample louder than this starts the music.
const AUDIBLE = 1e-4;
const CURVE_POINTS = 64;

async function fetchBytes(url) {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`${url}: ${response.status}`);
  return response.arrayBuffer();
}

// `bytes`: the file already fetched (prefetch), decoded here.
async function fetchAndDecode(context, url, bytes) {
  return context.decodeAudioData(bytes ?? (await fetchBytes(url)));
}

function firstAudibleSeconds(buffer) {
  let first = buffer.length;
  for (let c = 0; c < buffer.numberOfChannels; c++) {
    const data = buffer.getChannelData(c);
    let i = 0;
    while (i < first && Math.abs(data[i]) <= AUDIBLE) i++;
    first = Math.min(first, i);
  }
  return first / buffer.sampleRate;
}

class SectorScore {
  /**
   * @param {object} deps
   * @param {object} deps.mixer - the MusicMixer (runIntensity).
   * @param {(context, url, bytes?) => Promise<AudioBuffer>} [deps.load]
   * @param {(url) => Promise<ArrayBuffer>} [deps.fetchBytes]
   */
  constructor({
    mixer,
    load = fetchAndDecode,
    fetchBytes: fetchFile = fetchBytes,
  }) {
    this.mixer = mixer;
    this.load = load;
    this.fetchBytes = fetchFile;
    // The one sector picked, its two files fetched and not yet decoded.
    this._prefetch = null;
    // The sector picked last (eventHandlers): an earlier pick's late
    // prefetch must not replace its own.
    this.pickedSectorId = null;
    this.context = null;
    this.target = null;
    this._chapterId = null; // the chapter score of a sectorless run
    this.sectorId = null; // the sector with a score: kept to restart a retry
    this.active = false;
    this._token = 0;
    this._held = false;
    this._paused = false;
    this._bossOn = false;
    this._bossWanted = false; // a boss is on, whether or not loaded yet
    this._layer = null; // the run's layer (wave-started), kept through a retry
    // The playing score's boss track: its file (fetched, not decoded), its
    // decode, the buffer waiting to join and the source once joined.
    this._bossFile = null;
    this._bossLoad = null;
    this._bossBuffer = null;
    this._bossSource = null;
    this._stageStartAt = 0;
    this._loopSeconds = 0;
    this.wantedChapter = null;
    this._nodes = null;
    this._sources = [];
    this._stingers = null;
    this._pollHandle = null;
  }

  init(context, target) {
    this.context = context;
    this.target = target;
  }

  /**
   * A sector is picked: fetch its two files now (not decoded), keeping only
   * this sector's bytes, so start() does not wait for the download.
   */
  prefetch(sectorId) {
    const score = SECTOR_SCORES[sectorId];
    if (!score || this._prefetch?.sectorId === sectorId) return;
    const bytes = Promise.all([
      this.fetchBytes(score.stage),
      this.fetchBytes(score.boss),
    ]).catch(() => null);
    this._prefetch = { sectorId, bytes };
  }

  /** The prefetched bytes of `sectorId` (once: start decodes them) or null. */
  async _takePrefetch(sectorId) {
    const prefetch = this._prefetch;
    if (prefetch?.sectorId !== sectorId) return null;
    this._prefetch = null;
    return prefetch.bytes;
  }

  /** Play the sector's score; a sector without one plays nothing. */
  async start(sectorId) {
    // A sectorless run's first wave can start its chapter score in the same
    // instant as the run itself: keep it rather than cut it.
    if (!sectorId && this._chapterId) {
      this.sectorId = null;
      return undefined;
    }
    this.sectorId = sectorId ?? null;
    this._chapterId = null;
    this._stopNow();
    return this._play(sectorId);
  }

  /**
   * A run with no sector (Descent, Daily, Boss Rush, Deep Field): the score of
   * the layer's chapter. A change fades the playing one out and brings the
   * next in; a campaign sector's own score is left alone.
   */
  async playChapter(sectorId) {
    // The chapter the run is on, kept through a stop: a retry plays it again.
    this.wantedChapter = sectorId;
    if (this.sectorId || this._chapterId === sectorId) return;
    this.stop({ seconds: MIX.chapterFadeSeconds });
    this._chapterId = sectorId;
    return this._play(sectorId);
  }

  async _play(sectorId) {
    const score = SECTOR_SCORES[sectorId];
    if (!score || !this.context || !this.target) return;
    const token = ++this._token;
    const context = this.context;
    let stage;
    this._bossLoad = null;
    this._bossBuffer = null;
    // The stingers load on their own: the music never waits for them.
    this._loadStingers((this._stingers = {}));
    try {
      const bytes = await this._takePrefetch(sectorId);
      // A campaign run's first wave asks for the layer's chapter score just
      // before its start names the sector (same instant): never fetched.
      if (token !== this._token) return;
      // The boss file is fetched now (small); decoded only once it is due.
      this._bossFile = {
        token,
        url: score.boss,
        bytes: bytes?.[1] ?? this.fetchBytes(score.boss).catch(() => null),
      };
      if (this._bossDue()) this._loadBoss();
      stage = await this.load(context, score.stage, bytes?.[0]);
      // A boss decoding meanwhile starts with the stage, as both did before.
      await this._bossLoad;
    } catch (error) {
      console.warn('[SectorScore] could not load the score:', error);
      return;
    }
    if (token !== this._token) return;

    this._build(stage, score.loopSeconds);
    this.active = true;
    this._bossOn = false;
    if (this._bossBuffer) this._joinBoss(this._stageStartAt);
    else if (this._bossDue()) this._loadBoss();
    if (this._bossWanted && this._bossSource) {
      this._crossfade(true, MIX.bossCrossfadeSeconds);
    }
    this._fadeOutput(this._held ? 0 : 1, MIX.fadeInSeconds);
    this._pollHandle = setInterval(() => this._followDanger(), MIX.pollMs);
    this._followDanger(true);
  }

  /** Each stinger lands in `into` when it arrives; one that fails stays silent. */
  _loadStingers(into) {
    for (const [name, url] of Object.entries(SECTOR_SCORE_STINGERS)) {
      this.load(this.context, url).then(
        (buffer) => {
          into[name] = buffer;
        },
        (error) =>
          console.warn(`[SectorScore] could not load stinger ${name}:`, error)
      );
    }
  }

  /** The layer the run is on: from two layers before a Warden's, its music decodes. */
  followLayer(layer) {
    this._layer = layer;
    if (this._bossDue()) this._loadBoss();
  }

  _bossDue() {
    if (this._bossWanted) return true;
    if (this._layer === null) return false;
    return [0, 1, 2].some((ahead) => directorFor(this._layer + ahead).warden);
  }

  /** Decode the boss track once; it joins the stage when both are there. */
  _loadBoss() {
    const file = this._bossFile;
    if (!file || file.token !== this._token || this._bossLoad) return;
    this._bossLoad = Promise.resolve(file.bytes)
      .then((bytes) => this.load(this.context, file.url, bytes ?? undefined))
      .then(
        (buffer) => {
          if (file.token !== this._token) return;
          this._bossBuffer = buffer;
          // Late (the stage already plays): in a moment, in phase, and the
          // crossfade a boss event asked for meanwhile starts with it.
          if (!this._nodes) return;
          const joinAt = this.context.currentTime + MIX.startAt;
          this._joinBoss(joinAt);
          if (this._bossWanted) {
            this._crossfade(true, MIX.bossCrossfadeSeconds, joinAt);
          }
        },
        (error) =>
          console.warn('[SectorScore] could not load the boss track:', error)
      );
  }

  /**
   * The boss source starts at `joinAt` where the stage, looping since
   * `_stageStartAt`, is then: both play the same bar.
   */
  _joinBoss(joinAt) {
    const loop = this._loopSeconds;
    const at = Math.max(joinAt, this._stageStartAt);
    const phase = (((at - this._stageStartAt) % loop) + loop) % loop;
    this._bossSource = this._loopSource(
      this._bossBuffer,
      this._nodes.bossFade,
      at,
      phase
    );
    this._bossBuffer = null;
    this._sources.push(this._bossSource);
  }

  /** A source looping `buffer` from its first sound, `phase` s into the loop. */
  _loopSource(buffer, destination, at, phase) {
    const loopStart = firstAudibleSeconds(buffer);
    const source = this.context.createBufferSource();
    source.buffer = buffer;
    source.loop = true;
    source.loopStart = loopStart;
    source.loopEnd = loopStart + this._loopSeconds;
    source.connect(destination);
    source.start(at, loopStart + phase);
    return source;
  }

  _build(stageBuffer, loopSeconds) {
    const context = this.context;
    const now = context.currentTime;
    const gain = (value) => {
      const node = context.createGain();
      node.gain.setValueAtTime(value, now);
      return node;
    };
    const lowpass = context.createBiquadFilter();
    lowpass.type = 'lowpass';
    lowpass.frequency.setValueAtTime(MIX.lowpassCalmHz, now);

    const nodes = {
      lowpass,
      dangerGain: gain(MIX.stageGainCalm),
      stageFade: gain(1),
      bossFade: gain(0),
      output: gain(0),
      pauseLowpass: context.createBiquadFilter(),
      pauseGain: gain(1),
    };
    nodes.pauseLowpass.type = 'lowpass';
    nodes.pauseLowpass.frequency.setValueAtTime(MIX.lowpassOpenHz + 2000, now);

    this._loopSeconds = loopSeconds;
    this._stageStartAt = now + MIX.startAt;
    this._sources = [
      this._loopSource(stageBuffer, lowpass, this._stageStartAt, 0),
    ];

    lowpass.connect(nodes.dangerGain);
    nodes.dangerGain.connect(nodes.stageFade);
    nodes.stageFade.connect(nodes.output);
    nodes.bossFade.connect(nodes.output);
    nodes.output.connect(nodes.pauseLowpass);
    nodes.pauseLowpass.connect(nodes.pauseGain);
    nodes.pauseGain.connect(this.target);
    this._nodes = nodes;
    if (this._paused) this._applyPause(true);
  }

  /** Danger 0..1 → the stage's cutoff (exponential) and level. */
  _followDanger(immediate = false) {
    const nodes = this._nodes;
    if (!nodes) return;
    const open = Math.min(
      1,
      Math.max(0, (this.mixer.runIntensity || 0) / MIX.dangerFull)
    );
    const cutoff =
      MIX.lowpassCalmHz * (MIX.lowpassOpenHz / MIX.lowpassCalmHz) ** open;
    const level =
      MIX.stageGainCalm + (MIX.stageGainOpen - MIX.stageGainCalm) * open;
    const now = this.context.currentTime;
    const tc = immediate ? 0.01 : MIX.dangerTimeConstant;
    nodes.lowpass.frequency.setTargetAtTime(cutoff, now, tc);
    nodes.dangerGain.gain.setTargetAtTime(level, now, tc);
  }

  /** boss-warning / boss-defeated: the stinger and the crossfade. */
  onBossEvent(eventName) {
    if (eventName === 'boss-warning' || eventName === 'boss-spawned') {
      this._bossWanted = true;
      // Not decoded yet (a run that starts on a Warden, a retry): now; the
      // stage plays on alone until it joins.
      this._loadBoss();
      if (!this.active) return;
      // A boss that spawns without a warning brings the layer in, no stinger.
      if (eventName === 'boss-warning') this._playStinger('bossWarning');
      if (this._bossSource) this._crossfade(true, MIX.bossCrossfadeSeconds);
    } else if (eventName === 'boss-defeated') {
      this._bossWanted = false;
      if (!this.active) return;
      this._playStinger('sectorCleared');
      this._crossfade(false, MIX.clearedCrossfadeSeconds);
    }
  }

  // Equal-power: the two gains follow sin/cos of the same angle, so the
  // summed power stays level through the crossfade, from `at` (now).
  _crossfade(toBoss, seconds, at = this.context.currentTime) {
    const { stageFade, bossFade } = this._nodes;
    if (this._bossOn === toBoss) return;
    this._bossOn = toBoss;
    const now = this.context.currentTime;
    const curve = (param, to) => {
      const from = typeof param.value === 'number' ? param.value : 1 - to;
      const values = new Float32Array(CURVE_POINTS);
      for (let i = 0; i < CURVE_POINTS; i++) {
        const angle = (i / (CURVE_POINTS - 1)) * (Math.PI / 2);
        values[i] =
          to === 1
            ? from + (1 - from) * Math.sin(angle)
            : from * Math.cos(angle);
      }
      param.cancelScheduledValues(now);
      param.setValueCurveAtTime(values, at, seconds);
    };
    curve(bossFade.gain, toBoss ? 1 : 0);
    curve(stageFade.gain, toBoss ? 0 : 1);
  }

  _playStinger(name) {
    const buffer = this._stingers?.[name];
    if (!buffer || !this.context) return;
    const source = this.context.createBufferSource();
    source.buffer = buffer;
    source.connect(this.target);
    source.start();
  }

  /** The journey between sectors plays alone: hold the score down meanwhile. */
  holdForJourney(held) {
    this._held = !!held;
    if (this.active) this._fadeOutput(held ? 0 : 1, MIX.fadeInSeconds);
  }

  /** Pause: the whole score underwater (700 Hz) at half level. */
  pause(isPaused) {
    this._paused = !!isPaused;
    if (this._nodes) this._applyPause(this._paused);
  }

  _applyPause(paused) {
    const { pauseLowpass, pauseGain } = this._nodes;
    const now = this.context.currentTime;
    const tc = MIX.pauseRampSeconds / 3;
    pauseLowpass.frequency.setTargetAtTime(
      paused ? MIX.pauseLowpassHz : MIX.lowpassOpenHz + 2000,
      now,
      tc
    );
    pauseGain.gain.setTargetAtTime(paused ? MIX.pauseGain : 1, now, tc);
  }

  _fadeOutput(level, seconds) {
    const param = this._nodes.output.gain;
    const now = this.context.currentTime;
    param.cancelScheduledValues(now);
    param.setValueAtTime(param.value, now);
    param.linearRampToValueAtTime(level, now + seconds);
  }

  /**
   * Fade the score out. `stinger` names a stinger played as it goes.
   * screens. Drops the buffers once the sources are stopped.
   */
  stop({ seconds = MIX.fadeOutSeconds, stinger = null } = {}) {
    this._token++;
    this._chapterId = null;
    this._bossWanted = false;
    if (!this.active) return;
    if (stinger) this._playStinger(stinger);
    this._fadeOutput(0, seconds);
    this._teardown(this.context.currentTime + seconds);
  }

  /** Immediately, for a new start or reset: no fade, no stinger. */
  _stopNow() {
    this._token++;
    this._bossWanted = false;
    if (!this.active && !this._nodes) return;
    this._teardown(this.context.currentTime);
  }

  _teardown(stopAt) {
    clearInterval(this._pollHandle);
    this._pollHandle = null;
    const sources = this._sources;
    const nodes = this._nodes;
    sources.forEach((source) => {
      try {
        source.stop(stopAt);
      } catch {
        // Already stopped.
      }
    });
    // The graph is released once the fade has played out.
    setTimeout(
      () => {
        sources.forEach((source) => source.disconnect());
        Object.values(nodes || {}).forEach((node) => node.disconnect());
      },
      Math.max(0, (stopAt - this.context.currentTime) * 1000) + 100
    );
    this._sources = [];
    this._nodes = null;
    this._stingers = null;
    // No reference left: the decoded tracks go with the sources.
    this._bossFile = null;
    this._bossLoad = null;
    this._bossBuffer = null;
    this._bossSource = null;
    this.active = false;
  }

  /** AudioSystem.reset / destroy: back to nothing. */
  reset() {
    this._stopNow();
    this.sectorId = null;
    this._chapterId = null;
    this._held = false;
    this._layer = null;
  }
}

export default SectorScore;
