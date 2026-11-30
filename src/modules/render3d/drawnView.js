// What the frame being drawn shows of the field, so the mirrors skip what
// lies off screen and the drawing's cost follows the screen, not the size of
// the field (PLAN.md §4). Set once a frame from the camera as posed for the
// draw (Renderer3D, after the camera rig and any scene's own shot), read by
// onScreen. The tilted shot sees a trapezoid of the field plane: the box
// kept here is the rectangle around it, so it only ever errs toward drawing.
// Nothing is drawn across a wrapping field's seam (no copies: past the edge
// the shot shows empty space), so the box needs no wrap.

import { fieldX, fieldY } from './batches.js';

// The bloom spreads a bright thing's light past its body: its widest mip
// (1/32 of the frame, 11 taps) reaches about a third of the frame's height,
// at its faint tail; past this share of the frame's height an off-screen
// glow's halo no longer shows on screen.
export const BLOOM_SHARE = 0.15;

const CORNERS = [
  [-1, 1],
  [1, 1],
  [1, -1],
  [-1, -1],
];

// `all`: no box this frame (none set, or a shot that sees past the far plane
// or the horizon), so everything is drawn. Field units; `slant` is the
// steepest sight line's run per unit of fall (how far a body's height moves
// it on screen), `shadow` the key light's (how far a shadow falls from what
// casts it, per unit of height).
const view = {
  all: true,
  left: 0,
  top: 0,
  right: 0,
  bottom: 0,
  slant: 0,
  shadow: 0,
};

/**
 * The frame's view from `camera` (a posed PerspectiveCamera) and the key
 * light's direction `keyDir` (toward the light); `null` draws everything.
 */
export function setDrawnView(camera, keyDir) {
  view.all = true;
  if (!camera) return;
  camera.updateMatrixWorld();
  const e = camera.matrixWorld.elements;
  const tanV = Math.tan((camera.fov * Math.PI) / 360) / camera.zoom;
  const tanH = tanV * camera.aspect;
  let minX = Infinity;
  let maxX = -Infinity;
  let minZ = Infinity;
  let maxZ = -Infinity;
  let slant = 0;
  for (let i = 0; i < 4; i += 1) {
    const sx = CORNERS[i][0] * tanH;
    const sy = CORNERS[i][1] * tanV;
    // the corner's sight line: forward (−back) one unit deep, so the plane
    // is met `depth` deep
    const dx = -e[8] + e[0] * sx + e[4] * sy;
    const dh = -e[9] + e[1] * sx + e[5] * sy;
    const dz = -e[10] + e[2] * sx + e[6] * sy;
    const depth = dh < -1e-6 ? -e[13] / dh : -1;
    if (!(depth > 0 && depth <= camera.far)) return;
    const x = e[12] + dx * depth;
    const z = e[14] + dz * depth;
    minX = Math.min(minX, x);
    maxX = Math.max(maxX, x);
    minZ = Math.min(minZ, z);
    maxZ = Math.max(maxZ, z);
    slant = Math.max(slant, Math.hypot(dx, dz) / -dh);
  }
  const margin = BLOOM_SHARE * (maxZ - minZ);
  view.left = fieldX(minX) - margin;
  view.right = fieldX(maxX) + margin;
  view.top = fieldY(minZ) - margin;
  view.bottom = fieldY(maxZ) + margin;
  view.slant = slant;
  view.shadow = keyDir ? Math.hypot(keyDir.x, keyDir.z) / keyDir.y : 0;
  view.all = false;
}

/**
 * Whether field point (x, y) may show in this frame: anything of it within
 * `radius`, `height` over (or under) the plane, lands in the view or its
 * bloom margin. A body that casts a shadow adds shadowReach to its radius.
 */
export function onScreen(x, y, radius = 0, height = 0) {
  if (view.all) return true;
  const r = radius + Math.abs(height) * view.slant;
  return (
    x + r >= view.left &&
    x - r <= view.right &&
    y + r >= view.top &&
    y - r <= view.bottom
  );
}

/** How far the shadow of something `top` tall falls from it (the key light). */
export function shadowReach(top) {
  return top * view.shadow;
}
