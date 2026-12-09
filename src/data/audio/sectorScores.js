// Recorded music of a campaign sector, played by src/modules/audio/SectorScore.js
// in place of the procedural mixer: the `score` of its file in
// src/content/sectors/ names its recordings in assets/Music/score/. Every
// sector has both (tests/data/sectors.test.js); the player still copes
// without them: no `score` keeps the procedural music, no `boss` opens the
// stage fully on a Warden.
// `stage` and `boss` are the same length and beat-aligned: they play
// sample-synced and crossfade. `loopSeconds` is the length of the loop,
// counted from the first audible sample.

import { SECTORS } from '../sectors.js';

const url = (file) =>
  new URL(`../../../assets/Music/score/${file}`, import.meta.url).href;

export const SECTOR_SCORES = Object.freeze(
  Object.fromEntries(
    SECTORS.filter((sector) => sector.score).map(({ id, score }) => [
      id,
      Object.freeze({
        stage: url(score.stage),
        boss: score.boss && url(score.boss),
        loopSeconds: score.loopSeconds,
      }),
    ])
  )
);

// A run with no sector (Descent, Daily Field, Boss Rush, the Deep Field) plays
// the score of the chapter its layer is in. These reuse the campaign sectors
// whose Warden ends that chapter: Warden Prime ends layer 5, the Choir 10,
// Null 15; from layer 16 on (Deep Field) the Crucible.
const CHAPTER_SCORES = [
  [5, 'prime-gate'],
  [10, 'dense-core'],
  [15, 'wardens-reach'],
];
export const chapterScoreForLayer = (layer) =>
  CHAPTER_SCORES.find(([last]) => layer <= last)?.[1] ?? 'the-crucible';

// Short one-shots, shared by every sector with a score.
export const SECTOR_SCORE_STINGERS = Object.freeze({
  bossWarning: url('sting-boss-warning.mp3'),
  sectorCleared: url('sting-sector-cleared.mp3'),
});

// Musical one-shots of the run, played in any run (audio/musicStings.js).
export const MUSIC_STINGS = Object.freeze({
  elite: url('sting-elite.mp3'),
  surge: url('sting-surge.mp3'),
  deepField: url('sting-deep-field.mp3'),
});

// The journey between sectors plays the recording of its destination's
// chapter (1-4); each file's jump hit is this many seconds in.
export const JOURNEY_CUES = Object.freeze({
  1: url('journey-outer-ring.mp3'),
  2: url('journey-dense-core.mp3'),
  3: url('journey-wardens-reach.mp3'),
  4: url('journey-crucible.mp3'),
});
export const JOURNEY_CUE_HIT_SECONDS = 6;
// The story before the first journey (render3d/storyScene.js) plays its own
// recording (Flow Music "Story of the Wake", take 2, from 3.32 s): in from
// its first shot, its hits on the ring shot, near the launch and on the
// leap, held on until the journey after it ends (the owner's pick Nova 2,
// card som-cena-3, 20/11).
export const STORY_CUE = url('story-outer-ring.mp3');

// Feel values (proposta): the danger (0..1, MusicMixer.runIntensity) opens
// the stage's lowpass and lifts its level; the boss and the ends crossfade.
export const SECTOR_SCORE_MIX = Object.freeze({
  startAt: 0.1, // seconds ahead of now both tracks are scheduled
  fadeInSeconds: 2.5,
  fadeOutSeconds: 1.5,
  chapterFadeSeconds: 2.5, // a sectorless run changing chapter
  victoryFadeSeconds: 3,
  bossCrossfadeSeconds: 6,
  clearedCrossfadeSeconds: 4,
  pollMs: 200,
  dangerFull: 0.8, // danger at which the stage is fully open
  lowpassCalmHz: 900,
  lowpassOpenHz: 18000,
  stageGainCalm: 0.7,
  stageGainOpen: 1,
  dangerTimeConstant: 1.2,
  pauseLowpassHz: 700,
  pauseGain: 0.5,
  pauseRampSeconds: 0.4,
});
