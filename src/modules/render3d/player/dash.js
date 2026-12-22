// The player ship's guard looks (playerMirror.js), mirroring the 2D
// PlayerSystem render: the dash's i-frames (a brighter cyan rim and a bow
// wave of light wrapped round the hull), its afterimages, and the white
// blink while invulnerable after a hit.

import {
  DASH_DURATION,
  DASH_GHOST_COUNT,
  DASH_GHOST_LIFE,
  DASH_INVULNERABILITY,
} from '../../../data/constants/gameplay.js';
import { SHIP_MAX_SPEED } from '../../../data/constants/physics.js';
import { PALETTE } from '../../../data/constants/palette.js';
import { sceneX, sceneZ, colorOf } from '../batches.js';
import { VISUAL_SCALE } from '../hullModel.js';

// Dash i-frames: the hull's rim burns this much brighter.
const DASH_RIM_BOOST = 3;
const BLINK_HZ = 8;
const GHOST_ALPHA = 0.5;

// The dash's envelope: a bow wave of light the dash wraps round the hull,
// blunt and brightest at the leading edge, swept back along the flanks and
// open behind, laid along the travel (never the nose). Units: the root's
// scale (the hull's extent × 1.3). Its tip, its length back and its widest
// half-width, then how flat it is (height over width).
const WAVE_TIP = 1.2;
const WAVE_LENGTH = 2.7;
const WAVE_RADIUS = 1.2;
const WAVE_FLAT = 0.5;
const WAVE_RINGS = 20;
const WAVE_SIDES = 40;
const WAVE_GAIN = 1.8; // HDR: the crest blooms like the engines
const ONSET_S = 0.05; // the front forms, then sweeps back along the hull
const HEAT_S = 0.12; // the white-hot start cools to cyan
const LEAVE_S = 0.07; // peels back over the protection's last moments
const TURN_RATE = 14; // 1/s: how fast the wave follows a changed course
const MIN_SPEED = 30; // px/s: slower than this keeps the last course

// Open shell round the travel axis (local +x ahead): u 0 at the tip to 1 at
// the open back, a its turn round the axis.
const WAVE_VERTEX = `
attribute vec2 wave;
varying vec2 vWave;
varying vec3 vNormal;
varying vec3 vView;
void main() {
  vWave = wave;
  vec4 view = modelViewMatrix * vec4(position, 1.0);
  vView = -view.xyz;
  vNormal = normalMatrix * normal;
  gl_Position = projectionMatrix * view;
}`;

// Bright where the shell is seen edge-on (its outline reads as a bow from
// the tilted camera), hottest at the crest ahead, streaks of flow running
// back along it, thinning to nothing at the open back. uGrow: the onset's
// sweep back; uPeel: the end's, from the front; uHeat: the white-hot start.
const WAVE_FRAGMENT = `
uniform vec3 uColor;
uniform float uTime, uGrow, uPeel, uHeat, uK;
varying vec2 vWave;
varying vec3 vNormal;
varying vec3 vView;
float h(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
// value noise wrapping every w cells in x, so the turn round the axis has
// no seam
float n(vec2 p, float w) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  float x0 = mod(i.x, w), x1 = mod(i.x + 1.0, w);
  return mix(mix(h(vec2(x0, i.y)), h(vec2(x1, i.y)), f.x), mix(h(vec2(x0, i.y + 1.0)), h(vec2(x1, i.y + 1.0)), f.x), f.y);
}
void main() {
  float u = vWave.x;
  float a = vWave.y;
  float facing = abs(dot(normalize(vNormal), normalize(vView)));
  float edge = pow(1.0 - facing, 3.0);
  float crest = exp(-u * 5.0);
  // streaks round the axis, flowing back
  float flow = n(vec2(a * 24.0, u * 5.0 - uTime * 3.2), 24.0) * 0.6
    + n(vec2(a * 48.0 + 3.0, u * 9.0 - uTime * 5.0), 48.0) * 0.4;
  // solid at the crest, frayed into streamers toward the open back
  float streak = mix(1.0, smoothstep(0.4, 0.8, flow) * 1.7, smoothstep(0.15, 0.75, u));
  // ripples of the push riding back along the shell, broken by the flow
  float ripple = pow(0.5 + 0.5 * sin((u * 2.6 - uTime * 1.4) * 6.2832), 8.0)
    * (0.3 + 0.7 * flow) * smoothstep(0.05, 0.25, u);
  float back = 1.0 - smoothstep(0.3, 1.0, u);
  float grow = 1.0 - smoothstep(uGrow - 0.25, uGrow, u);
  float peel = smoothstep(uPeel, uPeel + 0.3, u);
  float body = (edge * (0.9 * streak + 0.9 * ripple) + 0.04 + 0.1 * ripple) * back * (0.6 + 1.6 * crest) + crest * crest * 0.25;
  float I = body * grow * peel * uK;
  if (I < 0.003) discard;
  float heat = uHeat * crest * 0.8 + crest * edge * 0.3;
  vec3 col = mix(uColor, vec3(1.0) * length(uColor) * 0.75, clamp(heat, 0.0, 1.0));
  gl_FragColor = vec4(col * I, 1.0);
}`;

// The shell's mesh: rings from the blunt tip back, open at the end.
function waveGeometry(THREE) {
  const positions = [];
  const normals = [];
  const waves = [];
  // a paraboloid (x falls with r²): its normal in closed form, smooth at
  // the blunt tip
  const k = (2 * WAVE_LENGTH) / (WAVE_RADIUS * WAVE_RADIUS);
  const index = [];
  for (let i = 0; i <= WAVE_RINGS; i += 1) {
    const u = i / WAVE_RINGS;
    const x = WAVE_TIP - u * WAVE_LENGTH;
    const r = WAVE_RADIUS * Math.sqrt(u);
    for (let j = 0; j <= WAVE_SIDES; j += 1) {
      const a = j / WAVE_SIDES;
      const t = a * Math.PI * 2;
      const y = Math.sin(t) * r;
      const z = Math.cos(t) * r;
      positions.push(x, y * WAVE_FLAT, z);
      const ny = (k * y) / WAVE_FLAT;
      const nz = k * z;
      const len = Math.hypot(1, ny, nz);
      normals.push(1 / len, ny / len, nz / len);
      waves.push(u, a);
    }
  }
  const row = WAVE_SIDES + 1;
  for (let i = 0; i < WAVE_RINGS; i += 1) {
    for (let j = 0; j < WAVE_SIDES; j += 1) {
      const k = i * row + j;
      index.push(k, k + row, k + 1, k + 1, k + row, k + row + 1);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute(
    'position',
    new THREE.Float32BufferAttribute(positions, 3)
  );
  geometry.setAttribute('wave', new THREE.Float32BufferAttribute(waves, 2));
  geometry.setIndex(index);
  geometry.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  return geometry;
}

// The rim's plain and dash colours (`rim`: the hull's rim uniform), the
// dash's wave and the afterimages.
export function createDash(mirror, THREE, scene, rim) {
  mirror.rim = rim.value;
  mirror.rimRgb = rim.value.clone();
  mirror.dashRimRgb = rim.value.clone().multiplyScalar(DASH_RIM_BOOST);
  // the root takes the hull's size (playerMirror); the aim turns the wave
  // to the travel inside it
  const root = new THREE.Group();
  root.visible = false;
  const aim = new THREE.Group();
  const uniforms = {
    uColor: { value: colorOf(THREE, PALETTE.player).multiplyScalar(WAVE_GAIN) },
    uTime: { value: 0 },
    uGrow: { value: 0 },
    uPeel: { value: -1 },
    uHeat: { value: 0 },
    uK: { value: 0 },
  };
  const wave = new THREE.Mesh(
    waveGeometry(THREE),
    new THREE.ShaderMaterial({
      uniforms,
      vertexShader: WAVE_VERTEX,
      fragmentShader: WAVE_FRAGMENT,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      toneMapped: false,
    })
  );
  wave.frustumCulled = false;
  aim.add(wave);
  root.add(aim);
  mirror.group.add(root);
  // `left`: the dash's own protection left (s); `timer`, `dashTimer`: the
  // ship's as last drawn
  mirror.dashWave = {
    root,
    aim,
    uniforms,
    left: 0,
    timer: 0,
    dashTimer: 0,
    on: false,
    start: 0,
    last: 0,
    heading: 0,
    stretch: 1,
  };

  mirror.ghosts = [];
  for (let i = 0; i < DASH_GHOST_COUNT; i += 1) {
    const ghost = new THREE.Mesh(
      new THREE.BufferGeometry(),
      new THREE.MeshBasicMaterial({
        color: colorOf(THREE, PALETTE.player),
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        toneMapped: false,
      })
    );
    ghost.visible = false;
    ghost.rotation.order = 'YXZ';
    ghost.scale.setScalar(VISUAL_SCALE);
    scene.add(ghost);
    mirror.ghosts.push(ghost);
  }
  mirror.ghostRgb = colorOf(THREE, PALETTE.player);
  // afterimages dropped while the ship was hidden (Blink): never drawn, so
  // the hidden stretch of the dash leaves a gap
  mirror.hiddenGhosts = new WeakSet();
}

// A new run: nothing of the last dash's protection stays.
export function resetDash(mirror) {
  Object.assign(mirror.dashWave, {
    left: 0,
    timer: 0,
    dashTimer: 0,
    on: false,
  });
  hideGhosts(mirror);
}

// The seconds left of the dash's own protection, Phase Skin's included,
// never the rest of a longer one it was made in (a Retry's, a boss
// entrance's). The ship's timer is its clock, so it runs in game time; a
// jump up in it is some other protection and adds nothing.
function dashProtection(w, { invulnerableTimer, maneuvers }) {
  const { dashTimer, dashAfterInvulnerability } = maneuvers;
  if (dashTimer > 0) {
    const own = Math.max(
      DASH_INVULNERABILITY,
      DASH_DURATION + dashAfterInvulnerability
    );
    w.left = own - (DASH_DURATION - dashTimer);
  } else if (invulnerableTimer > 0) {
    const ran = Math.max(0, w.timer - invulnerableTimer);
    w.left = Math.max(0, w.left - ran);
  } else {
    w.left = 0;
  }
  w.timer = invulnerableTimer;
  // Phase Skin's part is given only as the push ends: until then the ship's
  // timer is the shorter one
  return Math.min(w.left, invulnerableTimer);
}

// Blink while invulnerable after a hit; the dash's own i-frames, the
// win's steady guard and a hit the shield took whole (holdBlink) do not.
// `flashScale`: Reduce Flashing (0.3) or 1.
export function updateGuard(mirror, player, time, flashScale) {
  const left = dashProtection(mirror.dashWave, player);
  const dashGuard = left > 0;
  mirror.blink.value =
    player.invulnerableTimer > 0 &&
    !dashGuard &&
    !player.steadyGuard &&
    time >= mirror.blinkHeldUntil
      ? 0.35 * (1 + Math.sin(time * Math.PI * 2 * BLINK_HZ))
      : 0;
  mirror.rim.copy(dashGuard ? mirror.dashRimRgb : mirror.rimRgb);
  // the shield shell already reads as protection; the wave would sit inside it
  mirror.dashWave.root.visible = dashGuard && !player.shield.isShieldActive;
  updateWave(mirror, player, time, left, flashScale);
}

// The wave's course, onset, hold and end for this frame, `left` s before the
// dash's protection ends.
function updateWave(mirror, player, time, left, flashScale) {
  const w = mirror.dashWave;
  const { dashTimer, dashDirection } = player.maneuvers;
  // a second dash inside the first one's protection starts it over
  if (dashTimer > w.dashTimer || !w.root.visible) w.on = false;
  w.dashTimer = dashTimer;
  if (!w.root.visible) return;
  const { vx, vy } = player.velocity;
  const speed = Math.hypot(vx, vy);
  if (!w.on) {
    w.on = true;
    w.start = time;
    w.last = time;
    w.stretch = 1;
  }
  const dt = Math.min(0.1, Math.max(0, time - w.last));
  w.last = time;
  // the dash's own course while it pushes, then eased to the ship's
  if (dashTimer > 0) {
    w.heading = Math.atan2(dashDirection.y, dashDirection.x);
  } else if (speed > MIN_SPEED) {
    const d = Math.atan2(vy, vx) - w.heading;
    w.heading +=
      Math.atan2(Math.sin(d), Math.cos(d)) * Math.min(1, dt * TURN_RATE);
  }
  // out of the group's own turn (the nose as drawn): the wave keeps to the
  // field whichever way the ship faces
  w.aim.rotation.y = -w.heading - mirror.group.rotation.y;
  // drawn longer at speed, a little shorter when the ship drifts
  const goal = 0.85 + 0.25 * Math.min(1, speed / SHIP_MAX_SPEED);
  w.stretch += (goal - w.stretch) * Math.min(1, dt * 8);
  w.aim.scale.set(w.stretch, 1, 1);

  const t = time - w.start;
  const leave = Math.min(1, left / LEAVE_S);
  const u = w.uniforms;
  u.uTime.value = time % 1000;
  u.uGrow.value = 0.25 + 1.1 * Math.min(1, t / ONSET_S);
  u.uPeel.value = -0.3 + 1.3 * (1 - leave);
  u.uHeat.value = Math.max(0, 1 - t / HEAT_S) * flashScale;
  u.uK.value = 0.35 + 0.65 * leave;
}

export function updateGhosts(mirror, list) {
  const ghosts = list || [];
  for (let i = 0; i < mirror.ghosts.length; i += 1) {
    const mesh = mirror.ghosts[i];
    const ghost = ghosts[i];
    if (!ghost || mirror.hiddenGhosts.has(ghost)) {
      mesh.visible = false;
      continue;
    }
    const alpha = GHOST_ALPHA * Math.max(0, 1 - ghost.age / DASH_GHOST_LIFE);
    mesh.visible = alpha > 0.01;
    mesh.position.set(sceneX(ghost.x), 0, sceneZ(ghost.y));
    mesh.rotation.y = -(ghost.angle || 0);
    mesh.material.color.copy(mirror.ghostRgb).multiplyScalar(alpha);
  }
}

export function hideGhosts(mirror) {
  for (let i = 0; i < mirror.ghosts.length; i += 1) {
    mirror.ghosts[i].visible = false;
  }
}
