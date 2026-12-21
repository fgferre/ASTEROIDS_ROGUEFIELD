// A vortex: bits of matter spiralling in to a dark core, the one look of a
// pull into a point — the Singularity's wells (weaponMirror.js) and a
// Gravity Well (field event, drawn here from LayerEvents' own entry, so a
// pause holds it and a Retry finds it where it was).

import { PALETTE } from '../../data/constants/palette.js';
import { FIELD_EVENTS } from '../../data/layerParts.js';
import { gravityWellPower } from '../enemies/waves/LayerEvents.js';
import { glint, rgbOf } from './batches.js';

// the core's dark (also the Singularity's trench smoke)
export const VORTEX_DARK = [0.012, 0.006, 0.02];
// proposta 20/12: a Gravity Well under the action — ARMS spiral arms of
// BITS bits each (± SPREAD rad, starting at 1 − RIM_SPREAD..1 of its reach),
// every bit falling from its reach to the eye every PERIOD s, turning TURN
// rad on the way; a bit is TAIL of the fall long and WIDTH px across at the
// reach, + TAIL_IN and × (1 + WIDTH_IN) at the eye, brighter on the way in
// (GAIN). The eye: a HOLE px dark disc (its smoke CORE px) no bit enters,
// ringed by RIM_BITS arcs RIM px out (± RIM_JITTER), each off its even slot
// by ± RIM_SHIFT of a slot, 0.6–1.8 × RIM_ARC rad long, 0.85–1.25 ×
// RIM_WIDTH across, at 0.7–1 × RIM_GAIN, turning SPIN rad/s — every other
// one RIM_DRIFT slower, so they pair up and part; a GLINT px glint in it.
// It opens from OPEN_SCALE of its reach.
const WELL = {
  h: 0.6,
  arms: 6,
  bits: 24,
  spread: 0.12,
  rimSpread: 0.08,
  period: 3.2,
  turn: 2.6,
  tail: 0.05,
  tailIn: 0.1,
  width: 1.3,
  widthIn: 1,
  gain: 0.4,
  hole: 24,
  core: 56,
  coreAlpha: 0.95,
  rimBits: 18,
  rim: 25,
  rimJitter: 4,
  rimShift: 0.4,
  rimArc: 0.3,
  spin: 4,
  rimDrift: 0.25,
  rimWidth: 1.6,
  rimGain: 0.9,
  glint: 10,
  glintAlpha: 0.3,
  openScale: 0.35,
};
const bit = { k: 0, reach: 0, angle: 0 };

/**
 * Pushes one vortex at (x, y): `streaks` bits, `place(i, seed, bit)`
 * setting the i-th's `k` (how far it has fallen: 1 at its start, 0 at the
 * eye), `reach` (its start, × `radius`) and `angle`; it closes in (× k^0.8)
 * on the eye's edge (`hole` px out) and turns `turn` rad as it falls, a tail
 * `tail` (+ `tailIn` at the eye) of the fall long, `width` (× 1 + `widthIn`
 * at the eye) across, brighter as it nears the eye (`gain`). Then the dark
 * core (`core` px, `coreAlpha`) and the glow in it (`eye`: rgb, size, alpha).
 */
export function pushVortex({ ribbons, smoke, glow }, vortex) {
  const { x, y, h, radius, streaks, turn, tail, place, rgb } = vortex;
  const { hole = 0, tailIn = 0, widthIn = 0 } = vortex;
  const at = (k) => {
    const reach = hole + (radius * bit.reach - hole) * k ** 0.8;
    const angle = bit.angle + (1 - k) * turn;
    return [x + Math.cos(angle) * reach, y + Math.sin(angle) * reach];
  };
  for (let i = 0; i < streaks; i += 1) {
    place(i, x * 0.13 + y * 0.07 + i * 3.1, bit);
    const { k } = bit;
    const [hx, hy] = at(k);
    const [tx, ty] = at(Math.min(1, k + tail + tailIn * (1 - k)));
    ribbons.streak(
      tx,
      ty,
      hx,
      hy,
      h,
      rgb,
      vortex.width * (1 + widthIn * (1 - k)),
      vortex.gain * (1.1 - k)
    );
  }
  smoke.push(x, h, y, VORTEX_DARK, vortex.core, vortex.coreAlpha);
  const [eyeRgb, eyeSize, eyeAlpha] = vortex.eye;
  glow.push(x, h + 0.5, y, eyeRgb, eyeSize, eyeAlpha, 1.4);
}

/**
 * The Gravity Wells running (LayerEvents' entries), each opening and closing
 * with its pull (gravityWellPower); its arms fall in and its rim turns on
 * its own clock.
 */
export function mirrorGravityWells(THREE, layerEvents, batches) {
  const wells = layerEvents?.activeFieldEvents;
  if (!wells?.length) return;
  const rgb = rgbOf(THREE, PALETTE.xp);
  for (const well of wells) {
    if (well.kind !== 'gravity-well') continue;
    const power = gravityWellPower(well);
    if (!(power > 0)) continue;
    const elapsed = well.duration - well.remaining;
    const time = elapsed / WELL.period;
    const place = (i, seed, out) => {
      const arm = i % WELL.arms;
      const fall = time + Math.floor(i / WELL.arms) / WELL.bits;
      out.k = 1 - (fall - Math.floor(fall));
      out.reach = 1 - WELL.rimSpread * glint(seed, 7);
      out.angle =
        ((arm + 0.5) * Math.PI * 2) / WELL.arms +
        WELL.spread * (2 * glint(seed, 8) - 1);
    };
    pushVortex(batches, {
      x: well.x,
      y: well.y,
      h: WELL.h,
      radius:
        FIELD_EVENTS['gravity-well'].radius *
        (WELL.openScale + (1 - WELL.openScale) * power),
      streaks: WELL.arms * WELL.bits,
      turn: WELL.turn,
      tail: WELL.tail,
      tailIn: WELL.tailIn,
      place,
      rgb,
      width: WELL.width,
      widthIn: WELL.widthIn,
      hole: WELL.hole * power,
      gain: WELL.gain * power,
      core: WELL.core * power,
      coreAlpha: WELL.coreAlpha,
      eye: [rgb, WELL.glint * power, WELL.glintAlpha * power],
    });
    pushRim(batches.ribbons, well, elapsed, power, rgb);
  }
}

// The eye's rim: short arcs turning fast round the dark disc.
function pushRim(ribbons, { x, y }, elapsed, power, rgb) {
  for (let i = 0; i < WELL.rimBits; i += 1) {
    const seed = x * 0.11 + y * 0.05 + i * 1.7;
    const r = (WELL.rim + WELL.rimJitter * (2 * glint(seed, 3) - 1)) * power;
    const slot = i + WELL.rimShift * (2 * glint(seed, 5) - 1);
    const spin = WELL.spin * (1 - WELL.rimDrift * (i % 2));
    const a = (slot / WELL.rimBits) * Math.PI * 2 + elapsed * spin;
    const b = a + WELL.rimArc * (0.6 + 1.2 * glint(seed, 6));
    ribbons.streak(
      x + Math.cos(a) * r,
      y + Math.sin(a) * r,
      x + Math.cos(b) * r,
      y + Math.sin(b) * r,
      WELL.h,
      rgb,
      WELL.rimWidth * (0.85 + 0.4 * glint(seed, 9)),
      WELL.rimGain * power * (0.7 + 0.3 * glint(seed, 4))
    );
  }
}
