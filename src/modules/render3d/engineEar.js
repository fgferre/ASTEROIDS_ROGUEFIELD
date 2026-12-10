// The ship's engine heard from the camera, in the story's launch and every
// journey (storyScene.js, travelScene.js): the game's own engine
// (audio/shipEngine.js) is played as the picture shows it, so its level
// follows how lit the jet is and how near the ship is, its pitch the real
// Doppler of the ship's motion along the line of sight, its pan the ship's
// side of the frame. The owner's map (2/12): strong only where the jet is
// big and close, the peak on the pass in front of the camera, silent where
// the ship is dark or a dot. Nothing is allocated per frame.

import { clamp } from '../../utils/mathHelpers.js';
import { smoothstep as smooth } from './cameraRig.js';

// proposta 2/12 (the owner judged round three's films by ear, "Sim, pode
// construir no jogo", then "Quero mais forte": +3 dB on all of it):
// `level` × lit × distance is the engine's gain. lit = thrust ^ `lit`,
// × `idle` at thrust `dark[0]` rising to × 1 by `dark[1]` (a jet nearly out
// stays low). Distance: (`ref` / d) ^ `near` inside `ref` world units,
// ^ `far` beyond, within [`least`, `most`] (the pass is not all distance);
// the story's scene has its own scale, `storyRef`. Doppler: a "speed of
// sound" of `sound` world units per second, within ± `semitones`, the
// line-of-sight speed smoothed over `smooth` seconds and never carried
// across a cut. Pan: the ship's side × `pan`. A journey's jump: the engine
// goes from `white` of the way up the white-out to its peak, and stays gone
// to the end of the shot the ship drops out in; the camera's rise: gone by
// `risen` of it.
export const EAR = Object.freeze({
  level: 8.3,
  lit: 0.12,
  idle: 0.67,
  dark: [0.09, 0.16],
  ref: 110,
  storyRef: 285,
  near: 0.9,
  far: 1.125,
  least: 0.002,
  most: 2.0,
  sound: 900,
  semitones: 7,
  smooth: 0.06,
  pan: 0.85,
  white: 0.6,
  risen: 0.35,
});

/** How lit the engine sounds at `thrust` (the jet the picture draws). */
export function engineLit(thrust) {
  const [dark, lit] = EAR.dark;
  return (
    clamp(thrust, 0, 1.7) ** EAR.lit *
    (EAR.idle + (1 - EAR.idle) * smooth(dark, lit, thrust))
  );
}

/** The engine's level `d` world units from the camera, `ref` at level 1. */
export function engineDistance(d, ref = EAR.ref) {
  const roll = d < ref ? EAR.near : EAR.far;
  return clamp((ref / Math.max(1, d)) ** roll, EAR.least, EAR.most);
}

/**
 * How much of the engine a jump leaves at journey t: `white` the white-out's
 * [up, peak, ...] (t), `dropEnd` the t of the cut after the leap.
 */
export function jumpShare(t, white, dropEnd) {
  const [up, peak] = white;
  if (t >= dropEnd) return 1;
  return 1 - smooth(up + EAR.white * (peak - up), peak, t);
}

/** How much of the engine is left `risen` (0..1) into the camera's rise. */
export function riseShare(risen) {
  return 1 - smooth(0, EAR.risen, risen);
}

export class EngineEar {
  constructor(THREE) {
    this.toShip = new THREE.Vector3();
    this.axis = new THREE.Vector3();
    this.lastShip = new THREE.Vector3();
    this.lastEye = new THREE.Vector3();
    this.cut = null;
    this.at = null;
    this.closing = 0; // line-of-sight speed, world units/s (+ going away)
    this.level = 0;
    this.semitones = 0;
    this.pan = 0;
  }

  /** A new scene: no motion carried in from the last. */
  reset() {
    this.at = null;
  }

  /**
   * This frame at `seconds`: `ship` (position) with its engine at `thrust`,
   * heard from `camera`; `cut` changes on a cut of the film; `ref` the
   * scene's scale. Sets level, semitones and pan.
   */
  hear(ship, camera, thrust, cut, seconds, ref = EAR.ref) {
    const eye = camera.position;
    const d = Math.max(1, this.toShip.subVectors(ship, eye).length());
    if (cut !== this.cut || this.at === null) this.closing = 0;
    else if (seconds > this.at) {
      const dt = seconds - this.at;
      const moved = this.lastShip.sub(ship).sub(this.lastEye.sub(eye));
      const speed = -moved.dot(this.toShip) / d / dt;
      this.closing += (speed - this.closing) * Math.min(1, dt / EAR.smooth);
    }
    this.cut = cut;
    this.at = seconds;
    this.lastShip.copy(ship);
    this.lastEye.copy(eye);
    this.level = EAR.level * engineLit(thrust) * engineDistance(d, ref);
    const heard =
      EAR.sound / Math.max(EAR.sound * 0.2, EAR.sound + this.closing);
    this.semitones = clamp(
      12 * Math.log2(heard),
      -EAR.semitones,
      EAR.semitones
    );
    const side = this.toShip.dot(
      this.axis.set(1, 0, 0).applyQuaternion(camera.quaternion)
    );
    this.pan = clamp((side / d) * EAR.pan, -EAR.pan, EAR.pan);
    return this;
  }
}
