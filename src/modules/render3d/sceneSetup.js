// The WebGL side of Renderer3D, in three parts. First the screen
// (setupScreen): the one renderer on the one canvas, the composer (bloom,
// impact, sRGB out, SMAA) and the reflection skies. Then the world the menu's
// opening and a run share (setupWorldSteps), built before the opening, in
// slices: the scene and its lights, the space behind it, the broken Ring,
// the rock views, the biome look and the flash lights; the opening is a
// stage of it (Renderer3D.enterStage). Then, under the loading cover in
// slices (setupThreeSteps), the run's own: the sectors' places (each built
// when needed, places/placeSets.js), the overlay scene, every mirror and
// batch, the field's border, the shockwave pool and the DOM flashes. Each part is added to the screen's kit, which
// becomes Renderer3D's `three`. The renderer, the lights, the skies and the
// post chain come from renderSetup.js.

import { PALETTE } from '../../data/constants/palette.js';
import THREE from './three.js';
import { CapsuleBatch, PointBatch, RibbonBatch, rgbOf } from './batches.js';
import { BiomeController } from './biomes3d.js';
import { DebrisChunks } from './debrisChunks.js';
import { DeathBursts } from './dissolve.js';
import { MAP_SEED, buildEnemyMirror } from './enemyMirror.js';
import { createRockViews } from './enemies/rocks.js';
import { FieldBackdrop } from './fieldBackdrop.js';
import { HeartTokens, OrbCrystals } from './fieldTokens.js';
import { createFieldVeil } from './fieldVeil.js';
import { FlashLights, VeinLights } from './flashLights.js';
import { PickupMirror } from './pickupMirror.js';
import { ChestMirror } from './chestMirror.js';
import { PlayerMirror } from './playerMirror.js';
import { takeSceneSky } from './hullModel.js';
import {
  BLOOM,
  buildPostChain,
  buildSceneLights,
  buildSkies,
  createRenderer,
  watchContextRestore,
  wearSkies,
} from './renderSetup.js';
import { Blasts } from './blasts.js';
import { ScorchDecals } from './scorchDecals.js';
import { ShieldMirror } from './shieldMirror.js';
import { CAMERA_FAR, SpaceField } from './spaceField.js';
import { WeaponBodies } from './weaponBodies.js';
import { drain } from '../../core/seededMathRandom.js';

// The play lens (vertical, degrees). Felipe's pick on 23/11/2026 (camera-1,
// "lente fechada"): at 38° the ship looked tilted by where it sat on the
// screen (26° at the sides, 33° on a phone); at 20° it is 14° and 18°. The
// camera director frames the same slice of the field from about twice as far.
export const FOV = 20;
// The lens the journey and the story scenes were made with: their shots set
// the camera's own lens, and the points in them are sized for this one.
export const SCENE_FOV = 38;
const MAX_SHOCKWAVES = 25;
// proposta 18/10: the key light's shadow box follows the camera target: the
// light sits KEY_SHADOW.distance away along its direction, the box spans the
// shot (`span` × the view's half-height at its target, clamped: the same box
// at any lens) and the biases keep rocks from
// shadowing themselves in stripes.
export const KEY_SHADOW = {
  distance: 1000,
  depth: 500,
  span: 1.8,
  min: 380,
  max: 1400,
  bias: -0.0006,
  normalBias: 0.6,
};

// The quad turns to face the camera about the wave's centre, so from any
// angle the ring reads as the rim of an expanding bubble, never a line; the
// top shot sees the ring the flat quad drew.
const SHOCKWAVE_VERTEX = `
uniform float uExtent;
varying vec2 vPos;
void main() {
  vPos = position.xz;
  vec4 centre = modelViewMatrix * vec4(0.0, 0.0, 0.0, 1.0);
  vec2 corner = vec2(position.x, -position.z) * uExtent;
  gl_Position = projectionMatrix * (centre + vec4(corner, 0.0, 0.0));
}`;

// A sharp ring of uWidth world units plus a soft halo, premultiplied color.
const SHOCKWAVE_FRAGMENT = `
uniform float uRadius;
uniform float uWidth;
uniform float uExtent;
uniform vec3 uColor;
varying vec2 vPos;
void main() {
  float d = abs(length(vPos) * uExtent - uRadius);
  float core = 1.0 - smoothstep(uWidth * 0.5, uWidth * 0.5 + 1.0, d);
  float halo = (1.0 - smoothstep(0.0, uWidth * 3.0, d)) * 0.3;
  gl_FragColor = vec4(uColor * (core + halo), 1.0);
}`;

// `?bloom=0` turns the pass off; `?bloom=<n>` (0..3) scales its strength and
// replaces the Bloom Intensity setting (`set`).
function bloomFromUrl() {
  const unset = { enabled: true, scale: 1, set: false };
  try {
    const raw = new URLSearchParams(window.location.search).get('bloom');
    if (raw === null) return unset;
    const value = Number(raw);
    if (!Number.isFinite(value)) return unset;
    return {
      enabled: value > 0,
      scale: Math.min(3, Math.max(0, value)),
      set: true,
    };
  } catch {
    return unset;
  }
}

/**
 * The screen (Renderer3D.screen), once a page and seeded: the renderer on
 * #game-canvas, the post chain at the canvas's size and the two reflection
 * skies (one generator: renderSetup.js buildSkies), which every stage wears
 * (wearSkies) and a restored context rebuilds once for all. The kit the
 * world and the run add theirs to (setupWorldSteps, setupThreeSteps); its
 * size fields are sizeChain's.
 */
export function setupScreen(seeded) {
  const canvas = document.getElementById('game-canvas');
  const renderer = createRenderer(THREE, canvas);
  renderer.setPixelRatio(1);
  renderer.shadowMap.type = THREE.PCFShadowMap; // soft since r182
  const bloomUrl = bloomFromUrl();
  const chain = buildPostChain(THREE, renderer, {
    width: Math.max(1, canvas.width),
    height: Math.max(1, canvas.height),
  });
  const screen = {
    THREE,
    canvas,
    renderer,
    ...chain,
    skies: buildSkies(THREE, renderer),
    wearers: [],
    bloomUrl: bloomUrl.enabled,
    bloomScale: bloomUrl.scale,
    bloomSet: bloomUrl.set,
    width: 0,
    height: 0,
    canvasWidth: 0,
    canvasHeight: 0,
    scale: 1,
  };
  watchContextRestore(THREE, screen, seeded);
  return screen;
}

// `seeded` runs object creation inside the menu's seeded Math.random swap
// (Three.js draws UUIDs from it). A page with no menu (bootstrap/
// ringScene.js) makes its screen and world here.
export function setupThree(seeded, screen = setupScreen(seeded)) {
  return drain(setupThreeSteps(seeded, screen));
}

/**
 * The world the menu's opening and a run share, on `screen` (setupScreen),
 * once a page, as a generator (each `yield` a place the loading screen may
 * repaint, each step seeded by its caller): the scene (its sky worn) and the
 * game camera, the lights, the broken Ring with no place set yet
 * (setupThreeSteps adds them), the space, the biome look, the flash lights
 * and the rock views with their baked maps and instances. `shared` holds
 * what it put in the scene: the stage protocol (Renderer3D.enterStage) hides
 * everything else on a stage other than the game's. Returns `screen` with
 * the world added.
 */
export function* setupWorldSteps(seeded, screen) {
  const scene = new THREE.Scene();
  // Far enough for the nebula from the high and the low shots (spaceField).
  const camera = new THREE.PerspectiveCamera(FOV, 4 / 3, 10, CAMERA_FAR);

  // The key is fixed in direction; on high/ultra it casts shadows between
  // the 3D objects (applyShadows), its target following the camera
  // (updateCamera). The fill and the environment keep the unlit sides
  // readable.
  const { key, keyDir, fill, hemi, wardenLight } = buildSceneLights(
    THREE,
    scene,
    { shadow: KEY_SHADOW, warden: true }
  );
  yield;
  const backdrop = new FieldBackdrop(THREE, scene, { places: false });
  yield;
  const space = new SpaceField(THREE, scene);
  // the hulls that wear the hull's sky come with each stage (the ship's,
  // the menu's)
  wearSkies(screen, { scene, hullMaterials: [], space });
  const biomes = new BiomeController(THREE, {
    key,
    fill,
    hemi,
    hemiBase: hemi.intensity,
    bloomPass: screen.bloomPass,
    bloomBase: BLOOM.strength * screen.bloomScale,
    backdrop,
    space,
  });
  const flashes = new FlashLights(THREE, scene);
  yield;
  const rockViews = createRockViews({
    THREE,
    scene,
    seeded,
    mapSeed: MAP_SEED,
  });
  return Object.assign(screen, {
    scene,
    camera,
    key,
    keyDir,
    wardenLight,
    wardenLightColor: wardenLight.color.clone(),
    backdrop,
    space,
    biomes,
    flashes,
    rockViews,
    // the Warden's light is a run's (dark on any other stage)
    shared: new Set(scene.children.filter((child) => child !== wardenLight)),
    onStage: null,
    hid: [],
  });
}

// What of the scene belongs to the shared world (setupWorldSteps): what it
// put there, and the rock instances a break added since (rockInstances.js
// addShape).
function inWorld(t, object) {
  return (
    t.shared.has(object) ||
    Object.values(t.rockViews.rocks.meshes).some((meshes) =>
      meshes.includes(object)
    )
  );
}

/**
 * The shared world `t` (setupWorldSteps) handed to stage `to` from the one
 * it is set for (`t.onStage`; null is the game's: Renderer3D.enterStage,
 * before each frame). A stage other than the
 * game's (the menu's opening, MenuBackgroundSystem.stage) entering hides
 * what belongs to a run, every child of the scene the world did not build
 * (the field's border, the place sets, the run's bodies and effects), and
 * darkens the run's lights, kept in the scene so the lit programs keep the
 * run's light count (the ship's stand-in light takes its hidden light's
 * place, as when it dies); then it shows its own `props` and sets what it
 * wants of the shared things (`enter(t)`). Leaving, it puts back what it
 * changed (`leave(t)`), hides its props, and the run's things come back as
 * they were (`t.hid`: [object, field, value] triples). Either way the rocks
 * drawn and breaking, the flash lights and the applied biome look go: the
 * stage coming on screen draws its own.
 */
export function setStage(t, to) {
  const from = t.onStage;
  // the game's, unset or null, to the game's: nothing to hand over
  if (to === from || !(to || from)) return;
  t.onStage = to;
  const { hid } = t;
  if (from) {
    from.leave(t);
    from.props.forEach((prop) => (prop.visible = false));
    for (let i = 0; i < hid.length; i += 3) hid[i][hid[i + 1]] = hid[i + 2];
    hid.length = 0;
  }
  if (to) {
    hideRun(t, to, hid);
    clearScreenFlashes(t);
  }
  t.rockViews.rocks.clear();
  t.flashes.clear();
  t.biomes.applied = null;
  if (to) {
    to.props.forEach((prop) => (prop.visible = true));
    to.enter(t);
  }
}

// The damage flash and the boss's border over the canvas (fieldMirrors.js,
// overlayMirror.js) are the run's frames' to drive: a run left in the middle
// of one would leave it lit over the stage. Not there before the run's part
// is built.
function clearScreenFlashes(t) {
  if (!t.flash) return;
  t.flashAlpha = 0;
  t.flash.style.opacity = '0';
  t.bossFlashKey = '';
  t.bossFlash.style.opacity = '0';
}

function hideRun(t, stage, hid) {
  const keep = (object, field, value) => {
    hid.push(object, field, object[field]);
    object[field] = value;
  };
  const shipShown = t.player?.group.visible;
  t.scene.children.forEach((child) => {
    if (inWorld(t, child) || stage.props.includes(child)) return;
    if (child.isLight) keep(child, 'intensity', 0);
    else if (child.visible) keep(child, 'visible', false);
  });
  if (shipShown) keep(t.player.standIn, 'visible', true);
}

// The run's part, a generator on `screen` (setupScreen), on the shared world
// (setupWorldSteps, built first when no menu did): each `yield` is a place
// the loading screen may repaint (Renderer3D.setupSlice); the order of
// everything built is the one above, so the seeded draws are too. Returns
// `screen` with the run's kit added.
export function* setupThreeSteps(seeded, screen) {
  if (!screen.scene) yield* setupWorldSteps(seeded, screen);
  const { canvas, scene, camera, keyDir, backdrop, space, flashes } = screen;

  // Drawn after the composer, never bloomed (the travel veil).
  const overlay = new THREE.Scene();

  // the sectors' places, none built yet (Renderer3D wants them as needed)
  backdrop.addPlaces(scene);
  yield;
  // The arena's border, shown when the camera looks past it (fieldVeil.js).
  const veil = createFieldVeil(THREE, scene);
  const veins = new VeinLights(THREE, scene);
  const debris = new DebrisChunks(THREE, scene);
  const bodies = new WeaponBodies(THREE, scene);
  const bursts = new DeathBursts(debris, flashes);
  yield;
  const enemies = yield* buildEnemyMirror(
    THREE,
    scene,
    seeded,
    bursts,
    screen.rockViews
  );
  yield;
  const player = new PlayerMirror(THREE, scene, seeded);
  // its own reflection sky (not the turret's: its dome mirrored the
  // softboxes vivid blue, 22/11)
  const hullMaterials = [...player.hullMaterials, player.canopyMaterial];
  wearSkies(screen, { scene, hullMaterials, space });
  takeSceneSky(scene, player.turretMaterials);
  const pickups = new PickupMirror(THREE, scene);
  const chests = new ChestMirror(THREE, scene);
  const decals = new ScorchDecals(THREE, scene, camera);
  const blasts = new Blasts(THREE, scene);
  const shield = new ShieldMirror(
    THREE,
    scene,
    rgbOf(THREE, PALETTE.player).map((c) => c * 1.4)
  );

  const ribbons = new RibbonBatch(THREE, 4000);
  const lances = new CapsuleBatch(THREE, 240);
  const glow = new PointBatch(THREE, 900);
  const matte = new PointBatch(THREE, 500, { shape: 'disc' });
  const smoke = new PointBatch(THREE, 300, { shape: 'puff' });
  const orbCrystals = new OrbCrystals(THREE, scene, keyDir);
  const heartTokens = new HeartTokens(THREE, scene, keyDir);
  scene.add(
    ribbons.object,
    lances.mesh,
    glow.object,
    matte.object,
    smoke.object
  );

  // Shockwaves: a camera-facing quad whose shader draws a ring of constant
  // width in world units at any radius (a scaled RingGeometry would thicken).
  const quad = new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2);
  const shockwaves = [];
  for (let i = 0; i < MAX_SHOCKWAVES; i += 1) {
    const mesh = new THREE.Mesh(
      quad,
      new THREE.ShaderMaterial({
        uniforms: {
          uRadius: { value: 1 },
          uWidth: { value: 1 },
          uExtent: { value: 1 },
          uColor: { value: new THREE.Color() },
        },
        vertexShader: SHOCKWAVE_VERTEX,
        fragmentShader: SHOCKWAVE_FRAGMENT,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      })
    );
    mesh.visible = false;
    scene.add(mesh);
    shockwaves.push(mesh);
  }

  // Red damage flash stays in the DOM, over the canvas.
  const flash = document.createElement('div');
  flash.style.cssText =
    'position:absolute;inset:0;pointer-events:none;opacity:0;z-index:6;border-radius:inherit;';
  canvas.after(flash);
  // Boss phase transitions: tinted border + wash, like drawBossTransitions.
  const bossFlash = flash.cloneNode();
  canvas.after(bossFlash);

  return Object.assign(screen, {
    overlay,
    bossFlash,
    bossFlashKey: '',
    veil,
    veins,
    enemies,
    player,
    pickups,
    chests,
    decals,
    blasts,
    shield,
    ribbons,
    lances,
    glow,
    matte,
    smoke,
    orbCrystals,
    heartTokens,
    debris,
    bodies,
    bursts,
    shockwaves,
    flash,
    flashAlpha: 0,
    flashEdges: false,
    shotRgb: rgbOf(THREE, PALETTE.shot),
    threatRgb: rgbOf(THREE, PALETTE.threat),
    statusRgb: rgbOf(THREE, PALETTE.status),
    accentRgb: rgbOf(THREE, PALETTE.player),
    textRgb: rgbOf(THREE, PALETTE.text),
  });
}
