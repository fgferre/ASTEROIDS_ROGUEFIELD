// Renderer3D's camera and lens answers to the run's events: the camera
// director's triggers, the zoom pulses and the impact pass's kicks; listeners
// registered on the renderer itself (its registerEventListener), split from
// Renderer3D.js by subject.

import { CAMERA_ZOOM } from '../../core/camera.js';
import { CAMERA_DIRECTOR } from '../../data/constants/camera.js';
import { HERALD_KINDS } from '../../data/enemies/herald.js';
import { hullLoss } from '../effects/ScreenFeedback.js';

// proposta 17/10: what kicks the impact pass (strength 0..1); big
// shockwaves kick it too (fieldMirrors.js).
const KICK_PLAYER_HIT = 1;
const KICK_BOSS_PHASE = 1;
const KICK_DASH = 0.45;
// proposta 18/10: the dash opens the shot for a beat (zoom × DASH_ZOOM_PULSE)
// and the emergency brake leans in (× BRAKE_ZOOM_PULSE), each over its
// seconds; none with reduced motion, like the slow-motion pulses.
const DASH_ZOOM_PULSE = 0.94;
const DASH_ZOOM_PULSE_SECONDS = 0.3;
const BRAKE_ZOOM_PULSE = 1.04;
const BRAKE_ZOOM_PULSE_SECONDS = 0.25;

/** Registers the camera and lens listeners on the renderer `r`. */
export function registerCameraEvents(r) {
  // What opens the camera director's wide view (core/cameraDirector.js).
  r.registerEventListener('wave-complete', () => {
    r.camera.trigger('cleared');
  });
  r.registerEventListener('elite-spawned', (payload) => {
    r.camera.trigger('elite', payload);
  });
  // A look at an announced attack, only when its source is out of sight.
  r.registerEventListener('boss-telegraph', (payload) => {
    r.camera.trigger('telegraph', payload?.enemy);
  });
  // A boss falling mid-run: the view dives back near, with a short push
  // from above.
  r.registerEventListener('boss-defeated', ({ enemy } = {}) => {
    r.camera.trigger('dive', enemy);
    if (!r.reducedMotion) {
      r.camera.pulseZoom(
        CAMERA_ZOOM * CAMERA_DIRECTOR.bossDown.zoom,
        CAMERA_DIRECTOR.bossDown.duration
      );
    }
  });
  r.registerEventListener('camera-zoom-pulse', ({ zoom, duration }) => {
    r.camera.pulseZoom(zoom, duration);
  });
  // The hull took it: the lens kicks. The shield took it all: no kick and
  // no hurt blink (the i-frames still run; only their look is held).
  r.registerEventListener('player-took-damage', (payload = {}) => {
    if (hullLoss(payload) > 0) {
      r.impact.kick(KICK_PLAYER_HIT);
      r.strikeHull(payload);
    } else r.three?.player.holdBlink(performance.now() / 1000 + 0.5);
  });
  r.registerEventListener('boss-phase-changed', ({ enemy } = {}) => {
    r.impact.kick(KICK_BOSS_PHASE);
    r.camera.trigger('dive', enemy);
  });
  r.registerEventListener('herald-defeated', ({ kind, x, y } = {}) => {
    r.camera.trigger('dive', { x, y, radius: HERALD_KINDS[kind]?.radius });
  });
  r.registerEventListener('player-dashed', () => {
    r.impact.kick(KICK_DASH);
    if (!r.reducedMotion) {
      r.camera.pulseZoom(
        CAMERA_ZOOM * DASH_ZOOM_PULSE,
        DASH_ZOOM_PULSE_SECONDS
      );
    }
  });
  // The ship mirror's blast (player/brake.js), dimmed by Reduce Flashing.
  r.registerEventListener('player-braked', (data) => {
    r.three?.player.startBrake(data, r.flashScale);
    if (!r.reducedMotion) {
      r.camera.pulseZoom(
        CAMERA_ZOOM * BRAKE_ZOOM_PULSE,
        BRAKE_ZOOM_PULSE_SECONDS
      );
    }
  });
  r.registerEventListener('weapon-beam-fired', (data) => {
    r.impact.kick(data.kick);
  });
}
