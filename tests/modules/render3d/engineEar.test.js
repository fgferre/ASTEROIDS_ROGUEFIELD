import { describe, expect, it } from 'vitest';
import THREE from '../../../src/modules/render3d/three.js';
import {
  EAR,
  EngineEar,
  engineDistance,
  engineLit,
  jumpShare,
  riseShare,
} from '../../../src/modules/render3d/engineEar.js';

// The ship's engine heard from the camera (engineEar.js): the owner's map,
// loud only where the jet is big and close, the pass the peak.

const WHITE = [0.3, 0.355, 0.375, 0.45];

describe('engine ear', () => {
  it('sounds as lit as the jet: a jet nearly out stays low, more thrust is louder', () => {
    const levels = [0.1, 0.15, 0.36, 0.56, 1.18, 1.6].map(engineLit);
    levels.slice(1).forEach((level, i) => {
      expect(level).toBeGreaterThan(levels[i]);
    });
    expect(levels[0] / levels.at(-1)).toBeLessThan(0.6); // the dark jet ≥ 4.4 dB under the pass's
    expect(engineLit(0)).toBe(0);
  });

  it('nearer is louder, within its bounds: the pass is not all distance', () => {
    expect(engineDistance(EAR.ref)).toBeCloseTo(1);
    expect(engineDistance(77)).toBeGreaterThan(1);
    expect(engineDistance(5)).toBe(EAR.most);
    expect(engineDistance(500)).toBeLessThan(engineDistance(150));
    expect(engineDistance(1e9)).toBe(EAR.least);
    // The story's scene has its own scale.
    expect(engineDistance(EAR.storyRef, EAR.storyRef)).toBeCloseTo(1);
  });

  it('a jump silences it from the white-out to the cut out of the drop-out', () => {
    const dropEnd = 0.47;
    expect(jumpShare(0.3, WHITE, dropEnd)).toBe(1);
    expect(jumpShare(0.345, WHITE, dropEnd)).toBeLessThan(1);
    expect(jumpShare(0.355, WHITE, dropEnd)).toBe(0);
    expect(jumpShare(0.42, WHITE, dropEnd)).toBe(0);
    expect(jumpShare(dropEnd, WHITE, dropEnd)).toBe(1);
  });

  it('it is gone as the camera rises', () => {
    expect(riseShare(0)).toBe(1);
    expect(riseShare(EAR.risen / 2)).toBeGreaterThan(0);
    expect(riseShare(EAR.risen / 2)).toBeLessThan(1);
    expect(riseShare(EAR.risen)).toBe(0);
    expect(riseShare(1)).toBe(0);
  });

  it('pitches up as the ship comes, down as it goes, from its side of the frame, and forgets the motion at a cut', () => {
    const ear = new EngineEar(THREE);
    const camera = new THREE.PerspectiveCamera();
    camera.position.set(0, 0, 0);
    camera.lookAt(0, 0, -1);
    const ship = new THREE.Vector3(40, 0, -400);
    const at = (z, seconds, cut = 'a') => {
      ship.z = z;
      return ear.hear(ship, camera, 1, cut, seconds);
    };
    at(-400, 0);
    for (let i = 1; i <= 20; i += 1) at(-400 + i * 10, i / 60); // coming at 600/s
    expect(ear.semitones).toBeGreaterThan(3);
    expect(ear.pan).toBeGreaterThan(0); // on the right
    for (let i = 1; i <= 20; i += 1) at(-200 - i * 10, (20 + i) / 60); // going
    expect(ear.semitones).toBeLessThan(-3);
    at(-600, 41 / 60, 'b');
    expect(ear.semitones).toBe(0);
    expect(Math.abs(ear.semitones)).toBeLessThanOrEqual(EAR.semitones);
  });
});
