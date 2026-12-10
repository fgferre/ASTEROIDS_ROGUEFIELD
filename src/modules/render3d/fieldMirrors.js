// The field's small things, copied every frame from the systems into
// Renderer3D's shared batches (`t`, its WebGL kit): shots and their trails,
// XP orbs and hearts, ambient chips, particles, shockwaves and the screen
// flash.

import { poseOf } from '../../core/interpolation.js';
import { PALETTE, withAlpha } from '../../data/constants/palette.js';
import { getOrbConfig } from '../xp/orbClasses.js';
import { sceneX, sceneZ, SHOT_SHAPES, rgbOf } from './batches.js';
import { smoothstep } from './cameraRig.js';
import { onScreen } from './drawnView.js';
import { HEART_HEIGHT, orbHeight } from './fieldTokens.js';
import {
  mirrorWeaponEffects,
  pushFlakBolt,
  pushLance,
  pushSeeker,
} from './weaponMirror.js';
import { pushScrap } from './fanMirror.js';

const MAX_TRAIL_POINTS = 64;
// Lot 5 (efeito/impacto): a hull loss reddens the screen's edges and darkens
// its corners, the centre (where the ship is) clear; EDGE_FLASH_GAIN makes up
// for the smaller area, so it reads as strong as the old full-screen red.
const EDGE_FLASH = `radial-gradient(ellipse at center, transparent 40%, ${withAlpha(PALETTE.threat, 0.45)} 72%, rgba(70, 0, 6, 0.95) 100%)`;
const EDGE_FLASH_GAIN = 2.2;
const WHITE = [1, 1, 1];
// Shockwaves kick the impact pass only from KICK_WAVE_RADIUS up, full at
// KICK_WAVE_FULL.
const KICK_WAVE_RADIUS = 90;
const KICK_WAVE_FULL = 200;
const KICK_WAVE_MIN = 0.25;
const KICK_WAVE_MAX = 0.8;
// proposta 20/10: an orb faster than minSpeed px/s (pulled, or bursting out
// of a kill) trails a streak of its last `seconds` of travel, at most
// maxLength px, `width` × its size across; it fades in over the next
// minSpeed px/s.
const ORB_STREAK = {
  minSpeed: 90,
  seconds: 0.05,
  maxLength: 36,
  width: 0.45,
  gain: 1.3,
};
// proposta 20/10: a fused orb is born `scale` bigger and eases back to its
// size over `seconds`.
const FUSION_POP = { scale: 0.35, seconds: 0.3 };
// What a shot's body and glow reach past its point, past its trail (an
// evolved lance's head and needle sit 7 × 1.7 ahead, its glow 9 across):
// the trail itself is measured shot by shot (shotOnScreen).
const SHOT_REACH = 24;

// The shots, orbs and hearts as drawn (poseOf), each read once into this
// one place: the push helpers take it beside the body.
const at = { x: 0, y: 0, rotation: 0 };

export function mirrorProjectiles(t, combat) {
  if (!combat) return;
  const { lances } = t;

  const bullets = combat.projectiles.bullets || [];
  const look = combat.weapons.lanceLook;
  const evolved = combat.weapons.evolutions.length > 0;
  const trail = pushTrail.bind(null, t);
  for (let i = 0; i < bullets.length; i += 1) {
    const b = bullets[i];
    if (!b || b.hit) continue;
    poseOf(b, at);
    if (!shotOnScreen(b, at)) continue;
    if (b.kind === 'flak' && b.volley?.scrap)
      pushScrap(t.THREE, t, b, at, trail);
    else if (b.kind === 'flak') pushFlakBolt(t.THREE, t, b, at, trail);
    else if (b.kind === 'seeker') pushSeeker(t.THREE, t, b, at, trail);
    else pushLance(t.THREE, t, look, evolved, b, at, trail);
  }
  mirrorWeaponEffects(t.THREE, combat, t, t.flashes);

  // Enemy shots: a barbed dart in the shot's own colour, as its trail.
  const enemyBullets = combat.projectiles.enemyBullets || [];
  for (let i = 0; i < enemyBullets.length; i += 1) {
    const b = enemyBullets[i];
    if (!b || b.hit) continue;
    poseOf(b, at);
    if (!shotOnScreen(b, at)) continue;
    const rgb = b.color ? rgbOf(t.THREE, b.color) : t.threatRgb;
    const r = b.radius || 4;
    pushTrail(t, b, at, rgb, r * 1.2, 1.2);
    lances.push(
      at.x,
      at.y,
      3,
      Math.atan2(b.vy || 0, b.vx || 1),
      r * 1.6,
      r * 0.75,
      rgb,
      1.8,
      SHOT_SHAPES.dart
    );
  }
}

// A shot is kept while any of it may show: the circle around its drawn
// point and the oldest point of its trail, so a trail still crossing the
// view behind a shot that has left it is drawn.
function shotOnScreen(bullet, head) {
  const tail = bullet.trail?.[0] || head;
  const half = Math.hypot(head.x - tail.x, head.y - tail.y) / 2;
  return onScreen(
    (head.x + tail.x) / 2,
    (head.y + tail.y) / 2,
    half + SHOT_REACH
  );
}

// `head`: where the bullet is drawn, the trail's last point.
function pushTrail(t, bullet, head, rgb, width, gain) {
  const trail = bullet.trail;
  if (!trail || !trail.length) return;
  const { ribbons } = t;
  const start = Math.max(0, trail.length - (MAX_TRAIL_POINTS - 1));
  let n = 0;
  for (let i = start; i < trail.length; i += 1) {
    ribbons.px[n] = trail[i].x;
    ribbons.py[n] = trail[i].y;
    n += 1;
  }
  ribbons.px[n] = head.x;
  ribbons.py[n] = head.y;
  ribbons.polyline(n + 1, 2.5, rgb, width, gain);
}

// XP orbs and hearts: their bodies (fieldTokens.js) in the light of a glow;
// pickup tokens and chests (pickupMirror.js, chestMirror.js).
export function mirrorPickups(t, time, xpOrbs, healthHearts, pickups) {
  const orbs = xpOrbs?.xpOrbs || [];
  t.orbCrystals.begin();
  for (let i = 0; i < orbs.length; i += 1) {
    const orb = orbs[i];
    if (!orb || orb.collected) continue;
    const tier = orb.tier || 1;
    const look = getOrbConfig(orb.class);
    const rgb = rgbOf(t.THREE, look.baseColor);
    const age = Number.isFinite(orb.age) ? orb.age : time;
    const base = look.radius * fusionPop(orb, age);
    const pulse = 1 + 0.18 * Math.sin(age * 4 + i * 0.7);
    const h = orbHeight(base);
    poseOf(orb, at);
    // its glow (1.6 × its size, pulsing) and its streak (ORB_STREAK)
    if (!onScreen(at.x, at.y, base * 2 + ORB_STREAK.maxLength, h)) continue;
    t.glow.push(at.x, h, at.y, rgb, base * 1.6 * pulse, 0.45, 1);
    t.orbCrystals.pushOrb(orb, at, tier, base, age, rgb);
    pushOrbStreak(t, orb, at, h, base, rgb);
  }
  t.orbCrystals.end();

  const hearts = healthHearts?.hearts || [];
  t.heartTokens.begin();
  for (let i = 0; i < hearts.length; i += 1) {
    const heart = hearts[i];
    if (!heart || heart.isCollected()) continue;
    const phase = heart.pulsePhase || 0;
    const pulse = 1 + Math.sin(phase) * 0.12;
    const r = heart.radius || 14;
    const h = HEART_HEIGHT;
    poseOf(heart, at);
    // its glow, 1.9 × its radius, pulsing
    if (!onScreen(at.x, at.y, r * 2.2, h)) continue;
    t.glow.push(at.x, h, at.y, t.statusRgb, r * 1.9 * pulse, 0.5, 1);
    t.heartTokens.pushHeart(at.x, at.y, r, phase, t.statusRgb);
  }
  t.heartTokens.end();

  // the tokens from the pickups themselves, read as drawn (pickupMirror):
  // getActivePickups() copies their live places
  t.pickups.update(pickups?.pickups || []);
  t.chests.update(pickups?.getActivePickups() || [], t.glow);
}

function fusionPop(orb, age) {
  if (orb.source !== 'fusion' || !(age < FUSION_POP.seconds)) return 1;
  return 1 + FUSION_POP.scale * (1 - age / FUSION_POP.seconds) ** 2;
}

function pushOrbStreak(t, orb, at, h, size, rgb) {
  const speed = Math.hypot(orb.vx || 0, orb.vy || 0);
  if (!(speed > ORB_STREAK.minSpeed)) return;
  const k = Math.min(ORB_STREAK.seconds, ORB_STREAK.maxLength / speed);
  const fade = Math.min(1, (speed - ORB_STREAK.minSpeed) / ORB_STREAK.minSpeed);
  t.ribbons.streak(
    at.x - orb.vx * k,
    at.y - orb.vy * k,
    at.x,
    at.y,
    h,
    rgb,
    size * ORB_STREAK.width,
    ORB_STREAK.gain * fade
  );
}

// `impact`: the lens kick (ImpactKick) big shockwaves drive.
export function mirrorEffects(t, effects, impact) {
  if (!effects) return;
  const { THREE, glow, matte, ribbons } = t;

  const chips = effects.ambientChips || [];
  for (let i = 0; i < chips.length; i += 1) {
    const c = chips[i];
    matte.push(c.x, -6, c.y, rgbOf(THREE, c.color), c.size * 1.3, c.alpha);
  }
  const motes = effects.ambientMotes || [];
  for (let i = 0; i < motes.length; i += 1) {
    const m = motes[i];
    glow.push(m.x, -4, m.y, t.shotRgb, m.size * 2.4, m.alpha, 1.4);
  }

  const particles = effects.particles || [];
  for (let i = 0; i < particles.length; i += 1) {
    const p = particles[i];
    if (!p || !(p.alpha > 0)) continue;
    const rgb = rgbOf(THREE, p.color);
    if (p.type === 'debris') {
      t.debris.push(p, rgb);
      if (p.material === 'metal') glowHotPlate(t, p);
      continue;
    }
    // climbing or sinking with the chunks (debrisChunks.js), so a burst opens
    // into a ball seen from the side, not a sheet
    const up = t.debris.lift(
      p,
      undefined,
      Math.max(0, (p.maxLife || 0) - (p.life || 0))
    );
    if (p.type === 'smoke') {
      t.smoke.push(p.x, 3 + up, p.y, rgb, p.size * 2.8, p.alpha * 0.5);
    } else if (p.type === 'spark') {
      // stretched along velocity, like the 2D strokeSpark
      const speed = Math.hypot(p.vx, p.vy);
      const stretch = p.size * Math.max(1.5, Math.min(4, speed * 0.012));
      const k = speed > 1 ? stretch / speed : 0;
      ribbons.streak(
        p.x - p.vx * k,
        p.y - p.vy * k,
        p.x + p.vx * k * 0.3,
        p.y + p.vy * k * 0.3,
        2 + up,
        rgb,
        Math.max(0.6, Math.min(stretch * 0.35, p.size * p.alpha)),
        1.6 * p.alpha
      );
    } else if (p.type === 'crack') {
      const half = p.size * 1.6;
      const cx = Math.cos(p.rotation || 0) * half;
      const cy = Math.sin(p.rotation || 0) * half;
      ribbons.streak(
        p.x - cx,
        p.y - cy,
        p.x + cx,
        p.y + cy,
        2 + up,
        rgb,
        Math.max(0.6, p.size * 0.4),
        2 * p.alpha
      );
    } else {
      glow.push(
        p.x,
        2 + up,
        p.y,
        rgb,
        Math.max(1, p.size * p.alpha * 2.4),
        p.alpha,
        2
      );
      if (p.type === 'flare')
        glow.push(p.x, 2.5 + up, p.y, WHITE, p.size * 0.6, p.alpha, 2.5);
    }
  }

  const waves = effects.shockwaves || [];
  for (let i = 0; i < t.shockwaves.length; i += 1) {
    const mesh = t.shockwaves[i];
    const wave = waves[i];
    if (!wave || !(wave.radius > 0)) {
      mesh.visible = false;
      continue;
    }
    const rgb = rgbOf(THREE, wave.color || PALETTE.shot);
    if (t.flashes.observe(wave, rgb)) kickForWave(impact, wave);
    const alpha = Math.max(0, Math.min(1, wave.alpha)) * 1.6;
    const width = Math.max(1.5, (wave.lineWidth || 4) * 0.3);
    const extent = wave.radius + width * 3 + 2;
    const { uniforms } = mesh.material;
    mesh.visible = true;
    mesh.position.set(sceneX(wave.x), 1.5, sceneZ(wave.y));
    mesh.scale.set(extent, 1, extent);
    uniforms.uRadius.value = wave.radius;
    uniforms.uWidth.value = width;
    uniforms.uExtent.value = extent;
    uniforms.uColor.value.setRGB(
      rgb[0] * alpha,
      rgb[1] * alpha,
      rgb[2] * alpha
    );
  }

  // a flash frozen with the run under a cinematic's hold is not shown
  const screenFlash = effects.flashHeld ? null : effects.screenFlash;
  const alpha =
    screenFlash && screenFlash.timer > 0 && screenFlash.duration > 0
      ? (screenFlash.timer / screenFlash.duration) * screenFlash.intensity
      : 0;
  const edges = alpha > 0 && screenFlash.edges;
  if (
    Math.abs(alpha - t.flashAlpha) > 0.01 ||
    (alpha === 0 && t.flashAlpha !== 0) ||
    (alpha > 0 &&
      (screenFlash.color !== t.flashColor || edges !== t.flashEdges))
  ) {
    t.flashAlpha = alpha;
    t.flash.style.opacity = String(
      edges ? Math.min(1, alpha * EDGE_FLASH_GAIN) : alpha
    );
    // a new flash of another colour or shape at the same strength repaints too
    if (alpha > 0) {
      t.flashColor = screenFlash.color;
      t.flashEdges = edges;
      t.flash.style.background = edges ? EDGE_FLASH : screenFlash.color;
    }
  }
}

// A torn plate fresh off a machine still glows at its broken edge: some of
// them (HOT_PLATE_SHARE) carry heat that drops white → orange → red over
// their life (17/11, efeito/impacto).
const HOT_PLATE_SHARE = 0.45;
const HOT_PLATE = [2.4, 1.3, 0.45];
const COOL_PLATE = [0.6, 0.08, 0.01];
const plateRgb = [0, 0, 0];
function glowHotPlate(t, p) {
  const seed = p.rotationSpeed || p.maxLife || 1;
  const roll = Math.sin(seed * 91.17 + 3.1) * 43758.5453;
  if (roll - Math.floor(roll) > HOT_PLATE_SHARE) return;
  const heat = p.maxLife > 0 ? Math.max(0, p.life / p.maxLife) : 0;
  if (heat <= 0.05) return;
  const age = Math.max(0, (p.maxLife || 0) - (p.life || 0));
  const up = t.debris.lift(p, seed, age);
  for (let k = 0; k < 3; k += 1) {
    plateRgb[k] = COOL_PLATE[k] + (HOT_PLATE[k] - COOL_PLATE[k]) * heat;
  }
  t.glow.push(
    p.x,
    2.5 + up,
    p.y,
    plateRgb,
    p.size * 1.2 * (0.5 + heat),
    heat,
    1.2
  );
}

// Only big blasts kick the lens; strength grows with the wave's reach.
function kickForWave(impact, wave) {
  const radius = wave.maxRadius || 0;
  if (radius < KICK_WAVE_RADIUS) return;
  const k = smoothstep(KICK_WAVE_RADIUS, KICK_WAVE_FULL, radius);
  impact.kick(KICK_WAVE_MIN + (KICK_WAVE_MAX - KICK_WAVE_MIN) * k);
}
