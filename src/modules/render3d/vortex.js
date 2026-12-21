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
// every bit falling from the rim to the point every PERIOD s, turning TURN
// rad on the way, a TAIL of the fall long, WIDTH px across at GAIN; a GLINT
// px gold glint (alpha GLINT_ALPHA) at its eye, in its dark core (CORE px).
// It opens from OPEN_SCALE of its reach.
const WELL = {
  h: 0.6,
  arms: 4,
  bits: 22,
  spread: 0.12,
  rimSpread: 0.08,
  period: 3.2,
  turn: 2.6,
  tail: 0.06,
  width: 1.5,
  gain: 0.32,
  core: 64,
  coreAlpha: 0.95,
  glint: 16,
  glintAlpha: 0.45,
  openScale: 0.35,
};
const bit = { k: 0, reach: 0, angle: 0 };

/**
 * Pushes one vortex at (x, y): `streaks` bits, `place(i, seed, bit)`
 * setting the i-th's `k` (how far it has fallen: 1 at its start, 0 at the
 * point), `reach` (its start, × `radius`) and `angle`; it closes in (×
 * k^0.8) and turns `turn` rad as it falls, a tail `tail` of the fall long,
 * brighter as it nears the point (`gain`). Then the dark core (`core` px,
 * `coreAlpha`) and the glow round it (`eye`: rgb, size, alpha).
 */
export function pushVortex({ ribbons, smoke, glow }, vortex) {
  const { x, y, h, radius, streaks, turn, tail, place, rgb } = vortex;
  const at = (k) => {
    const reach = radius * bit.reach * k ** 0.8;
    const angle = bit.angle + (1 - k) * turn;
    return [x + Math.cos(angle) * reach, y + Math.sin(angle) * reach];
  };
  for (let i = 0; i < streaks; i += 1) {
    place(i, x * 0.13 + y * 0.07 + i * 3.1, bit);
    const { k } = bit;
    const [hx, hy] = at(k);
    const [tx, ty] = at(Math.min(1, k + tail));
    ribbons.streak(
      tx,
      ty,
      hx,
      hy,
      h,
      rgb,
      vortex.width,
      vortex.gain * (1.1 - k)
    );
  }
  smoke.push(x, h, y, VORTEX_DARK, vortex.core, vortex.coreAlpha);
  const [eyeRgb, eyeSize, eyeAlpha] = vortex.eye;
  glow.push(x, h + 0.5, y, eyeRgb, eyeSize, eyeAlpha, 1.4);
}

/**
 * The Gravity Wells running (LayerEvents' entries), each opening and closing
 * with its pull (gravityWellPower); its arms turn in on its own clock.
 */
export function mirrorGravityWells(THREE, layerEvents, batches) {
  const wells = layerEvents?.activeFieldEvents;
  if (!wells?.length) return;
  const rgb = rgbOf(THREE, PALETTE.xp);
  for (const well of wells) {
    if (well.kind !== 'gravity-well') continue;
    const power = gravityWellPower(well);
    if (!(power > 0)) continue;
    const time = (well.duration - well.remaining) / WELL.period;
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
      place,
      rgb,
      width: WELL.width,
      gain: WELL.gain * power,
      core: WELL.core * power,
      coreAlpha: WELL.coreAlpha,
      eye: [rgb, WELL.glint * power, WELL.glintAlpha * power],
    });
  }
}
