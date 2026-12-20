// The emergency brake's blast (Braking System 3, the owner's pick 19/12,
// "C, a blast of pressure"): a white-hot flash at the hull, flame tongues
// dumped all round it and a burst thrown ahead of the motion it stops, embers
// dragged out with the front, then a soft thick shell of hot exhaust that
// rides out to the shove's reach and cools. In the hull's flame colour, along
// the travel stopped (the event's direction), never the nose; Blink's landing
// sends none and gets it even all round, without the burst. Built once with
// the mirror, hidden until `player-braked` (cameraEvents.js); the tongues are
// the jets' own needle, the embers the engines' lozenge.

import { sceneX, sceneZ } from '../batches.js';
import { NOZZLE_HEIGHT, VISUAL_SCALE } from '../hullModel.js';
import { glow } from './engines.js';

const SHELL_S = 0.3; // the shell reaches the shove's reach in this time
const END_S = 0.5; // everything gone by then
const FLASH_S = 0.075;
// The burst thins and fades out over this span (s), so no hard-edged cone is
// left standing after the flash.
const BURST_FADE = [0.07, 0.14];
const JET_H = NOZZLE_HEIGHT * VISUAL_SCALE;
// The approved film's one draw of its scatter, fixed (no randomness near the
// simulation). Angles from the travel stopped, field units, seconds.
// The burst ahead: [angle, reach, width, life]; the middle one longest.
const AHEAD = [
  [0.029, 43.727, 6.5, 0.17],
  [-0.165, 32.365, 5, 0.15],
  [0.19, 32.08, 5, 0.15],
];
// The tongues dumped round the hull, behind the motion: [angle, reach,
// width, life]; all round without a direction (their jitter kept).
const SIDE = [
  [1.657, 9.925, 1.716, 0.122],
  [2.321, 9.121, 1.954, 0.139],
  [2.939, 8.168, 1.735, 0.131],
  [3.527, 9.277, 1.617, 0.139],
  [4.054, 8.708, 1.819, 0.131],
  [4.82, 10.944, 1.911, 0.144],
];
// [angle, share of the front, speed, size, life]
const EMBERS = [
  [-0.56, 0.807, 32.405, 1.153, 0.359],
  [-0.47, 0.545, 20.829, 1.493, 0.433],
  [5.813, 0.559, 22.393, 1.498, 0.405],
  [2.908, 0.516, 31.35, 1.677, 0.385],
  [-0.229, 0.898, 28.033, 1.363, 0.414],
  [2.26, 0.502, 43.469, 1.425, 0.407],
  [0.266, 0.88, 43.822, 1.735, 0.397],
  [1.897, 0.789, 37.015, 1.532, 0.434],
  [0.32, 0.709, 44.496, 1.391, 0.324],
];

// A unit square stretched to uHalf field units each way.
const DISC_VERTEX = `
uniform float uHalf;
varying vec2 vP;
void main() {
  vP = position.xy * uHalf;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(vP, 0.0, 1.0);
}`;

// The shell: a feathered front torn by radial wisps, hot where the brakes
// blow and thin behind, never past uR. uFlash: Reduce Flashing dims its
// white-hot start.
const SHELL_FRAGMENT = `
uniform float uT, uR, uFlash, uEven;
uniform vec3 uAcc;
uniform vec2 uDir;
varying vec2 vP;
float h(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7)) + 0.715) * 43758.5453); }
float n(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(h(i), h(i + vec2(1.0, 0.0)), f.x), mix(h(i + vec2(0.0, 1.0)), h(i + vec2(1.0, 1.0)), f.x), f.y);
}
void main() {
  float r = length(vP);
  vec2 ac = vP / max(r, 1e-3);
  float p = clamp(uT / ${SHELL_S.toFixed(3)}, 0.0, 1.0);
  float ease = 1.0 - pow(1.0 - p, 1.7);
  float front = mix(8.0, uR, ease);
  front -= n(ac * 3.0 + 1.7) * 3.0;
  float fe = n(ac * 42.0 + 5.3) * 0.6 + n(ac * 95.0 + 9.1) * 0.4;
  float fore = mix(0.5 + 0.5 * dot(ac, uDir), 0.75, uEven);
  float wisp = mix(4.0, 16.0, p) * (fe - 0.65) * (0.5 + 0.9 * fore);
  float d = front + wisp - r;
  float width = min(front * 0.5, 24.0) * (0.45 + 0.75 * fore);
  float streak = n(ac * 30.0 + vec2(r * 0.04 - uT * 5.0)) * 0.55 + n(ac * 64.0 + vec2(r * 0.08 - uT * 9.0, 2.0)) * 0.45;
  float inside = smoothstep(-8.0, 1.5, d) * (1.0 - smoothstep(uR - 6.0, uR, r));
  float band = inside * pow(1.0 - clamp(d / width, 0.0, 1.0), 2.6);
  float crest = inside * exp(-max(d, 0.0) / 6.0) * (0.35 + 0.9 * n(ac * 70.0 + vec2(r * 0.06 - uT * 6.0, 4.0)));
  float drop = mix(0.6, 1.0, n(ac * 5.0 + vec2(11.0, 3.0)));
  float arcs = smoothstep(0.2, 0.8, n(ac * 9.0 + vec2(uT * 1.5, 7.0)));
  float body = band * (0.25 + 0.9 * streak) * 0.5 + crest * (0.1 + 0.9 * arcs) * (0.5 + 0.6 * streak) * 0.85;
  float ahead = mix(0.05, 1.9, fore * fore);
  float haze = exp(-r / max(front * 0.4, 1.0)) * (1.0 - smoothstep(0.0, 0.3, p)) * 0.08;
  float fade = (1.0 - smoothstep(0.62, 0.99, ease)) * smoothstep(0.0, 0.02, uT);
  float I = (body * ahead * drop + haze) * fade * 0.6 * mix(0.35, 1.0, smoothstep(0.04, 0.3, p)) * smoothstep(14.0, 36.0, r);
  if (I < 0.002) discard;
  float heat = clamp((1.15 - ease) * (0.15 + 1.2 * crest * arcs) * (0.4 + 0.8 * fore), 0.0, 1.0) * uFlash;
  vec3 col = mix(uAcc, vec3(1.0), heat * heat);
  gl_FragColor = vec4(col * I, 1.0);
}`;

// The white-hot flash at the hull: a core in a faint halo of the flame's
// colour.
const FLASH_FRAGMENT = `
uniform float uK;
uniform vec3 uAcc;
varying vec2 vP;
void main() {
  float r = length(vP);
  float core = exp(-r * r / 22.0);
  float halo = exp(-r / 6.0);
  float I = (core * 1.0 + halo * 0.12) * uK;
  if (I < 0.003) discard;
  vec3 col = mix(uAcc * 1.2, vec3(1.0), clamp(core * 1.4, 0.0, 1.0));
  gl_FragColor = vec4(col * I, 1.0);
}`;

// A square lying in the field plane; its local (x, y) is the field's (x, -y).
function disc(THREE, half, fragmentShader, uniforms) {
  const mesh = new THREE.Mesh(
    new THREE.PlaneGeometry(2, 2),
    new THREE.ShaderMaterial({
      uniforms: { uHalf: { value: half }, ...uniforms },
      vertexShader: DISC_VERTEX,
      fragmentShader,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      toneMapped: false,
    })
  );
  mesh.rotation.x = -Math.PI / 2;
  mesh.frustumCulled = false;
  return mesh;
}

// The blast's meshes, hidden, in field space. After createJets and
// createEngines: the needle and the lozenge.
export function createBrake(mirror, THREE, scene) {
  const group = new THREE.Group();
  group.visible = false;
  scene.add(group);
  const accent = new THREE.Color();
  const shell = disc(THREE, 1, SHELL_FRAGMENT, {
    uT: { value: 0 },
    uR: { value: 1 },
    uFlash: { value: 1 },
    uEven: { value: 0 },
    uAcc: { value: accent },
    uDir: { value: new THREE.Vector2(1, 0) },
  });
  const flash = disc(THREE, 35, FLASH_FRAGMENT, {
    uK: { value: 0 },
    uAcc: { value: accent },
  });
  group.add(shell, flash);
  // the jets' white-hot needle, brighter, and a hotter core in the burst
  const tinted = (gain) => {
    const material = glow(THREE);
    material.vertexColors = true;
    material.color.setScalar(gain);
    return material;
  };
  const tongueMaterial = tinted(1.7);
  const burstMaterial = tinted(1.7);
  const coreMaterial = tinted(1.1);
  const needle = (material) => {
    const mesh = new THREE.Mesh(mirror.needle, material);
    group.add(mesh);
    return mesh;
  };
  const tongues = [...AHEAD, ...SIDE].map(([angle, reach, width, life], i) => ({
    angle,
    reach,
    width,
    life,
    ahead: i < AHEAD.length,
    from: i < AHEAD.length ? 15 : 14,
    mesh: needle(i < AHEAD.length ? burstMaterial : tongueMaterial),
    core: i < AHEAD.length ? needle(coreMaterial) : null,
  }));
  const emberMaterial = glow(THREE);
  const embers = EMBERS.map(([angle, share, speed, size, life]) => {
    const mesh = new THREE.Mesh(mirror.diamond, emberMaterial);
    group.add(mesh);
    return { angle, share, speed, size, life, mesh };
  });
  group.children.forEach((child) => (child.frustumCulled = false));
  mirror.brake = {
    group,
    shell,
    flash,
    accent,
    tongueMaterial,
    burstMaterial,
    coreMaterial,
    emberMaterial,
    tongues,
    embers,
    radius: 0,
    t: Infinity,
    flashScale: 1,
    x: 0,
    y: 0,
  };
}

// The hull's flame colour (rebuild): the shell, the flash and the embers.
export function paintBrake(mirror) {
  const { accent, emberMaterial } = mirror.brake;
  accent.copy(mirror.accent);
  emberMaterial.color.setRGB(
    accent.r * 1.1 + 0.25,
    accent.g * 1.1 + 0.25,
    accent.b * 1.1 + 0.25
  );
}

// Fires the blast (`player-braked`): at `position`, out to `radius`, along
// `direction` (the travel stopped) or, without one, even all round;
// `flashScale`: Reduce Flashing (0.3) dims the flash, the flames and the
// shell's white heat.
export function startBrake(
  mirror,
  { position, radius, direction },
  flashScale
) {
  const b = mirror.brake;
  b.t = 0;
  b.x = position.x;
  b.y = position.y;
  b.radius = radius;
  b.flashScale = flashScale;
  aimBrake(b, direction);
}

// The blast `dt` s on.
export function lightBrake(mirror, dt) {
  const b = mirror.brake;
  b.t += dt;
  const { t, flashScale } = b;
  b.group.visible = t <= END_S;
  if (!b.group.visible) return;

  const { x, y } = mirror.at;
  b.shell.material.uniforms.uT.value = t;
  b.shell.material.uniforms.uFlash.value = flashScale;
  b.flash.position.set(sceneX(x), JET_H - 0.6, sceneZ(y));
  b.flash.material.uniforms.uK.value =
    Math.max(0, 1 - t / FLASH_S) ** 1.5 * 0.22 * flashScale;

  const burst = 1 - smoothstep(BURST_FADE[0], BURST_FADE[1], t);
  for (let i = 0; i < b.tongues.length; i += 1) {
    const tg = b.tongues[i];
    const u = t / tg.life;
    tg.mesh.visible = u < 1 && !(tg.ahead && b.even);
    if (tg.core) tg.core.visible = tg.mesh.visible;
    if (!tg.mesh.visible) continue;
    const a = tg.heading;
    const out = 1 - (1 - Math.min(1, u * 5)) ** 2;
    const k = (1 - u) ** 0.9;
    tg.mesh.position.set(
      sceneX(x + Math.cos(a) * tg.from),
      JET_H,
      sceneZ(y + Math.sin(a) * tg.from)
    );
    const w =
      tg.width * (0.85 + 0.15 * k) * (tg.ahead ? 0.35 + 0.65 * burst : 1);
    const len = tg.reach * (0.3 + 0.7 * out) * (tg.ahead ? 1 - 0.45 * u : 1);
    tg.mesh.scale.set(len, w, w);
    if (!tg.core) continue;
    tg.core.position.copy(tg.mesh.position);
    tg.core.position.y += 0.2;
    tg.core.scale.set(len * 0.5, w * 0.45, w * 0.45);
  }
  b.tongueMaterial.opacity = Math.max(0, 1 - t / 0.2) ** 0.9 * flashScale;
  b.burstMaterial.opacity = b.tongueMaterial.opacity * burst;
  b.coreMaterial.opacity =
    Math.max(0, 1 - t / 0.16) ** 1.2 * burst * flashScale;

  const p = Math.min(1, t / SHELL_S);
  const front = 8 + (b.radius - 8) * (1 - (1 - p) ** 2.2);
  for (let i = 0; i < b.embers.length; i += 1) {
    const e = b.embers[i];
    const u = t / e.life;
    e.mesh.visible = u < 1 && t > 0.02;
    if (!e.mesh.visible) continue;
    const r = Math.min(b.radius - 4, front * e.share + e.speed * t);
    e.mesh.position.set(
      sceneX(b.x + Math.cos(e.heading) * r),
      JET_H - 1,
      sceneZ(b.y + Math.sin(e.heading) * r)
    );
    const s = e.size * (1 - u);
    e.mesh.scale.set(s * (1.6 + 1.6 * (1 - p)), s * 0.8, s * 0.8);
  }
}

const smoothstep = (a, b, x) => {
  const k = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return k * k * (3 - 2 * k);
};

// The blast laid along `direction`, the travel stopped: the shell at the
// brake point, each tongue and ember turned to its heading. Without one,
// the tongues and embers spread evenly round the hull, each kept off its
// even slot by its own jitter.
function aimBrake(b, direction) {
  b.even = !direction;
  const phi = direction ? Math.atan2(direction.y, direction.x) : 0;
  b.shell.position.set(sceneX(b.x), 1.2, sceneZ(b.y));
  const { uniforms } = b.shell.material;
  uniforms.uHalf.value = b.radius + 20;
  uniforms.uR.value = b.radius;
  uniforms.uEven.value = b.even ? 1 : 0;
  uniforms.uFlash.value = b.flashScale;
  uniforms.uDir.value.set(Math.cos(phi), -Math.sin(phi));
  for (let i = 0; i < b.tongues.length; i += 1) {
    const tg = b.tongues[i];
    const side = i - AHEAD.length;
    tg.heading =
      b.even && side >= 0
        ? (side / SIDE.length) * Math.PI * 2 +
          tg.angle -
          (Math.PI / 2 + (side / (SIDE.length - 1)) * Math.PI)
        : phi + tg.angle;
    tg.mesh.rotation.y = Math.PI - tg.heading;
    if (tg.core) tg.core.rotation.y = tg.mesh.rotation.y;
  }
  for (let i = 0; i < b.embers.length; i += 1) {
    const e = b.embers[i];
    e.heading = b.even
      ? ((i + e.share) / b.embers.length) * Math.PI * 2
      : phi + e.angle;
    e.mesh.rotation.y = -e.heading;
  }
}

// Out at once (a death, a hidden ship, a cinematic, a new run).
export function endBrake(mirror) {
  mirror.brake.t = Infinity;
  mirror.brake.group.visible = false;
}
