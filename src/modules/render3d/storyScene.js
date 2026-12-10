// The story before a campaign launch's journey (ui/runCinematics.js):
// the Wake, an old freighter, waits at the Field's edge over a sea of dust
// under a low orange star (story/storySky.js); its reactors stutter, a
// signal pulses in the Field, the broken Ring stands on the horizon, and an
// interceptor drops from the hangar and leaves for the Field. Six shots, each
// a camera move about the ship. It is drawn in a scene of its own (the
// field's scene is not drawn meanwhile), lit by the Wake's own rig; the Ring
// and the player's ship are borrowed into it while it plays. Everything is a
// function of t (0..1): `?cinematic=story&t=` freezes a frame. Its sounds
// follow it ('story-moment', data/audio/eventCues.js): each shot's id as it
// opens, 'pulse' as the signal peaks, 'end' when it stops.

import { STORY_MS, STORY_SHOT_MS, easeInOut } from '../../core/cinematics.js';
import { STORY_SKY, SUN_LENS, buildStorySky } from './story/storySky.js';
import { buildWakeSteps, setWakeLight } from './travel/wake.js';
import { drain } from '../../core/seededMathRandom.js';
import { buildFieldRocks } from './story/storyRocks.js';
import { Lens } from './story/lens.js';
import { SIGNAL, buildSignal, playSignal } from './story/storySignal.js';
import { POINT_DECAY, pointStrength } from './three.js';
import { lightWake } from './travel/wakeRig.js';
import { sceneClock } from '../../core/sceneClock.js';
import { EAR, EngineEar } from './engineEar.js';

// proposta 18/11: the shots, in order: `ms` long, the camera from `from` to
// `to` ([eye, aim], world units about the Wake: +x its bow, y up, −z port),
// eased; `fov` degrees. `on` names what the eye and the aim are about (the
// hangar's mouth, the departing ship); none: the Wake's centre.
export const STORY_SHOTS = [
  {
    id: 'wake',
    fov: 36,
    from: [
      [2700, 720, -4500],
      [-250, 200, 0],
    ],
    to: [
      [2350, 650, -4000],
      [-250, 200, 0],
    ],
  },
  {
    id: 'reactors',
    fov: 34,
    from: [
      [-4300, 380, -1150],
      [-1500, 150, 0],
    ],
    to: [
      [-4050, 340, -980],
      [-1500, 130, 0],
    ],
  },
  {
    id: 'signal',
    fov: 40,
    // A slow pan across the signal (1/12), so its lens's ghosts travel.
    from: [
      [-440, 720, -40],
      [6000, -420, 0],
    ],
    to: [
      [-400, 700, -40],
      [6000, -360, -600],
    ],
  },
  {
    id: 'ring',
    fov: 44,
    from: [
      [420, 600, 520],
      [30000, 1300, 9500],
    ],
    to: [
      [560, 620, 560],
      [30000, 1500, 7500],
    ],
  },
  {
    id: 'hangar',
    fov: 34,
    on: ['hangar', 'hangar'],
    from: [
      [215, -52, 175],
      [-50, -8, 0],
    ],
    to: [
      [190, -48, 150],
      [-20, -12, 0],
    ],
  },
  {
    id: 'launch',
    fov: 44,
    on: ['hangar', 'ship'],
    from: [
      [900, -380, 240],
      [0, 0, 0],
    ],
    to: [
      [1400, -420, 220],
      [60, -20, 0],
    ],
  },
];

STORY_SHOTS.forEach((shot, i) => {
  shot.ms = STORY_SHOT_MS[i];
});

// proposta 18/11: the Wake's rig at sunset: the star behind (its rim, warm
// and strong), a pale key off the bow, the dust sea's violet from below.
const RIG = {
  sun: ['#f2ebe6', 1.5],
  rim: ['#ffa468', 1.9],
  fill: ['#7462a8', 0.55],
};
// proposta 18/11: the Ring standing on the horizon ahead to starboard: its
// scale, where its centre stands, its tilt (radians about x, z). 01/12: the
// dusk it sinks into, `haze` (sRGB) reaching 63% after `hazeDepth` of view
// ray under the sea (the field's dark haze, at the field's depth, drew it
// as a black band).
const RING_POSE = {
  scale: 20,
  at: [62000, -30000, 22000],
  tilt: [0, 1.3],
  haze: '#3a1f3c',
  hazeDepth: 39000,
};
// The lens's far plane while it plays (the field's is 20000).
export const STORY_FAR = 160000;
// The interceptor: where it drops to under the hangar, how far it flies.
export const LAUNCH = {
  inside: [-160, 0, 0],
  out: [2600, 80],
  dive: -420,
  idle: 0.15,
  thrust: 0.6,
};
export class StoryScene {
  constructor(t, emit = () => {}) {
    const { THREE } = t;
    this.t = t;
    this.emit = emit;
    this.cued = null;
    this.beat = null;
    this.THREE = THREE;
    this.active = false;
    this.built = false;
    this.startedAt = 0;
    this.frozenAt = null;
    this.baseFov = null;
    this.eye = new THREE.Vector3();
    this.aim = new THREE.Vector3();
    this.at = new THREE.Vector3();
    this.ship = new THREE.Vector3();
    this.origin = new THREE.Vector3();
    this.shipShown = false;
    this.thrust = 0;
    // The interceptor's engine as the camera hears it (engineEar.js).
    this.ear = new EngineEar(THREE);
    // Its scene, empty until built: the warm-up's job (warmUp.js) compiles
    // in its lights.
    this.scene = new THREE.Scene();
    // The field's sky, taken at each draw: a restored context rebuilds it
    // (renderSetup.js watchContextRestore), and a copy taken once kept the
    // disposed one.
    this.scene.onBeforeRender = () => {
      this.scene.environment = t.scene.environment;
    };
  }

  /** Builds the Wake and its stage (about a second): before it plays. */
  build() {
    if (this.built) return;
    this.building ??= this.buildSteps();
    drain(this.building);
    this.building = null;
  }

  // The build as a generator: each `yield` a place the page may repaint.
  *buildSteps() {
    const { THREE, scene } = this;
    scene.onBeforeRender();
    this.sky = buildStorySky(THREE);
    this.sky.mesh.visible = true;
    scene.add(this.sky.mesh);
    yield;
    this.wake = yield* buildWakeSteps(THREE);
    scene.add(this.wake.group);
    this.wake.group.updateMatrixWorld(true);
    this.rig = lightWake(THREE, this.wake, -1);
    Object.entries(RIG).forEach(([name, [color, intensity]]) => {
      this.rig[name].color.set(color);
      this.rig[name].intensity = intensity * Math.PI;
    });
    this.rig.rim.position
      .set(...STORY_SKY.sun)
      .normalize()
      .multiplyScalar(150);
    this.hangar = this.wake.anchors.hangar.getWorldPosition(
      new THREE.Vector3()
    );
    // The hangar's own light: its mouth lies in the bow's shadow.
    this.bay = new THREE.PointLight(0xe0edff, 0, 900, POINT_DECAY);
    this.bay.position.copy(this.hangar).add(new THREE.Vector3(120, -60, 0));
    scene.add(this.bay);
    yield;
    this.star = yield* buildSignal(THREE);
    this.signal = this.star.group;
    scene.add(this.signal);
    yield;
    // The game's own asteroids (story/storyRocks.js).
    this.rocks = buildFieldRocks(THREE, this.t.rockViews);
    scene.add(this.rocks.group);
    yield;
    // What hides the signal's glare: the Wake and the rocks (they only
    // turn about their centres).
    this.blockers = Lens.blockersOf(THREE, [this.wake.group, this.rocks.group]);
    yield;
    // The low star's own lens, in the first shot only (hidden till then:
    // the ending draws this scene without frame()).
    this.sunLens = new Lens(THREE, SUN_LENS.pieces);
    this.sunLens.group.visible = false;
    this.sunAt = new THREE.Vector3();
    scene.add(this.sunLens.group);
    this.hazeWas = { color: new THREE.Color(), depth: 0 };
    this.haze = new THREE.Color(RING_POSE.haze);
    this.built = true;
  }

  /** Plays it from now; `frozenAt` (dev) holds one t. */
  start(frozenAt = null) {
    this.build();
    this.startedAt = sceneClock.now();
    this.frozenAt = frozenAt;
    this.cued = null;
    this.beat = null;
    this.baseFov = null;
    this.ear.reset();
    this.borrow();
    const { uniforms } = this.t.backdrop.ring;
    this.hazeWas.color.copy(uniforms.uHaze.value);
    this.hazeWas.depth = uniforms.uHazeDepth.value;
    this.active = true;
    // Its shadow, freed at the last story's end (releaseShadow): drawn now,
    // in the launch's held frame with the ship borrowed, so the ship's depth
    // program in the story's lights links here, not on the story's first
    // frame (Renderer3D.playStory runs this seeded: three names programs
    // with Math.random).
    if (this.rig.sun.shadow.needsUpdate) this.drawShadow();
  }

  // The Ring's haze, the story's while it plays; what the field sets
  // meanwhile (a biome's look) is kept, to give back at the end.
  hazeRing() {
    const { uHaze, uHazeDepth } = this.t.backdrop.ring.uniforms;
    if (!uHaze.value.equals(this.haze)) this.hazeWas.color.copy(uHaze.value);
    if (uHazeDepth.value !== RING_POSE.hazeDepth) {
      this.hazeWas.depth = uHazeDepth.value;
    }
    uHaze.value.copy(this.haze);
    uHazeDepth.value = RING_POSE.hazeDepth;
  }

  /** Plays on from `ms` in. */
  seek(ms) {
    this.startedAt = sceneClock.now() - ms;
  }

  // The Ring and the player's ship stand in the story's scene meanwhile
  // (the ending's beats at home borrow them too: endingHome.js).
  borrow() {
    const { t } = this;
    const ring = t.backdrop.ring;
    this.ringWas = {
      follow: ring.follow,
      parent: ring.object.parent,
      turn: ring.object.rotation.clone(),
    };
    this.poseRing();
    this.scene.add(ring.object);
    this.shipWas = t.player.group.parent;
    this.scene.add(t.player.group);
  }

  // The Ring on the horizon, posed once as it is borrowed: the menu's stage
  // has handed the world back before (Renderer3D.startCinematic).
  poseRing() {
    const ring = this.t.backdrop.ring;
    ring.follow = 0;
    ring.offset.set(...RING_POSE.at);
    ring.object.scale.setScalar(RING_POSE.scale);
    ring.object.rotation.set(RING_POSE.tilt[0], 0, RING_POSE.tilt[1]);
  }

  stop() {
    if (!this.active) return;
    this.active = false;
    if (this.cued) this.emit('story-moment', { id: 'end' });
    const { t } = this;
    this.giveBack();
    this.releaseShadow();
    this.sunLens.group.visible = false;
    const { uniforms } = t.backdrop.ring;
    uniforms.uHaze.value.copy(this.hazeWas.color);
    uniforms.uHazeDepth.value = this.hazeWas.depth;
    if (this.baseFov !== null) {
      t.camera.fov = this.baseFov;
      t.camera.far = this.baseFar;
      t.camera.updateProjectionMatrix();
    }
  }

  // The sun's shadow map (4096², about 128 MB on the GPU, wakeRig.js) is
  // read only by this scene: freed once it stops, and drawn again into the
  // same target the next time the scene is (the next launch's story,
  // Renderer3D.playStory; the ending's home beats). three keeps the target
  // and its depth texture, so nothing new is named.
  releaseShadow() {
    const { shadow } = this.rig.sun;
    shadow.map?.dispose();
    shadow.needsUpdate = true;
  }

  // The sun's shadow drawn by one whole draw of the scene into the frame's
  // target, as a frame draws it (the shadow pass reads the renderer's
  // per-frame light state, null between frames: Renderer3D.applyShadows),
  // its programs linked; still owed to the story's first frame, which draws
  // it where its shots put the ship.
  drawShadow() {
    const { renderer, composer, camera } = this.t;
    const { shadow } = this.rig.sun;
    shadow.needsUpdate = true;
    renderer.setRenderTarget(composer.readBuffer);
    try {
      renderer.render(this.scene, camera);
    } finally {
      renderer.setRenderTarget(null);
      shadow.needsUpdate = true;
    }
  }

  /** The Ring and the player's ship back where borrow() found them. */
  giveBack() {
    const ring = this.t.backdrop.ring;
    ring.follow = this.ringWas.follow;
    ring.offset.set(0, 0, 0);
    ring.object.scale.setScalar(1);
    ring.object.rotation.copy(this.ringWas.turn);
    this.ringWas.parent.add(ring.object);
    this.shipWas.add(this.t.player.group);
  }

  get progress() {
    if (this.frozenAt !== null) return Math.min(1, Math.max(0, this.frozenAt));
    return Math.min(1, (sceneClock.now() - this.startedAt) / STORY_MS);
  }

  // The shot at t and how far through it (0..1).
  shotAt(t) {
    let ms = t * STORY_MS;
    for (const shot of STORY_SHOTS) {
      if (ms < shot.ms) return [shot, ms / shot.ms];
      ms -= shot.ms;
    }
    const last = STORY_SHOTS[STORY_SHOTS.length - 1];
    return [last, 1];
  }

  /** This frame: the camera, the lights, the ship. */
  frame(camera, time) {
    const t = this.progress;
    const [shot, k] = this.shotAt(t);
    if (this.frozenAt === null) this.cue(shot, time);
    this.placeShip(shot, k);
    const about = (name) => this[name] ?? this.origin;
    const e = easeInOut(k);
    this.eye
      .set(...shot.from[0])
      .lerp(this.at.set(...shot.to[0]), e)
      .add(about(shot.on?.[0]));
    this.aim
      .set(...shot.from[1])
      .lerp(this.at.set(...shot.to[1]), e)
      .add(about(shot.on?.[1]));
    camera.position.copy(this.eye);
    camera.up.set(0, 1, 0);
    camera.lookAt(this.aim);
    if (this.baseFov === null) {
      this.baseFov = camera.fov;
      this.baseFar = camera.far;
      // The Ring stands far out: the lens sees past the field's far plane.
      camera.far = STORY_FAR;
      camera.updateProjectionMatrix();
    }
    if (camera.fov !== shot.fov) {
      camera.fov = shot.fov;
      camera.updateProjectionMatrix();
    }
    this.sky.place(camera, this.origin);
    // The field's backdrop may have hidden the Ring: here it always stands.
    const ring = this.t.backdrop.ring;
    ring.object.visible = true;
    ring.material.opacity = 1;
    ring.material.transparent = false;
    this.hazeRing();
    this.rocks.turn((t * STORY_MS) / 1000);
    playSignal(this.star, time, camera, this.blockers);
    if (shot.id === 'wake') {
      this.sunAt
        .set(...STORY_SKY.sun)
        .normalize()
        .multiplyScalar(SUN_LENS.far)
        .add(camera.position);
      this.sunLens.place(camera, this.sunAt, 1, this.blockers);
    } else this.sunLens.group.visible = false;
    this.bay.intensity =
      shot.id === 'hangar' ? pointStrength(this.bay, 1.4) : 0;
    // The reactors falter from the second shot on: the port engine dies.
    const failing = shot.id !== 'wake';
    const flicker = 0.55 + 0.45 * Math.sin(time * 23) * Math.sin(time * 7.3);
    const port = failing ? 0.05 : 1;
    const starboard = failing ? flicker : 1;
    setWakeLight(this.wake.lights.engines[0], port);
    setWakeLight(this.wake.lights.engines[1], starboard);
    // The engines sound as they show (the game's engine, audio/shipEngine.js),
    // the interceptor's heard from the camera.
    if (this.frozenAt === null) {
      const ear = this.ear.hear(
        this.ship,
        camera,
        this.thrust,
        shot.id,
        sceneClock.now() / 1000,
        EAR.storyRef
      );
      this.emit('story-engines', {
        port,
        starboard,
        ship: this.shipShown ? this.thrust : 0,
        shipSpeed: this.shipSpeed,
        shipLevel: ear.level,
        shipPitch: 2 ** (ear.semitones / 12),
        shipPan: ear.pan,
      });
    }
  }

  // Its sounds: each shot's as it opens, the signal's as it peaks.
  cue(shot, time) {
    if (shot !== this.cued) {
      this.cued = shot;
      this.emit('story-moment', { id: shot.id });
    }
    const beat = Math.floor(time / SIGNAL.period);
    if (shot.id === 'signal' && beat !== this.beat) {
      this.emit('story-moment', { id: 'pulse' });
    }
    this.beat = beat;
  }

  // The interceptor: hidden till the hangar, dropped out under it, then off
  // toward the Field.
  placeShip(shot, k) {
    this.shipShown = STORY_SHOTS.indexOf(shot) >= 4;
    this.ship.copy(this.hangar);
    if (shot.id === 'hangar') {
      this.ship.add(
        this.at.set(...LAUNCH.inside).multiplyScalar(1 - easeInOut(k))
      );
      this.thrust = LAUNCH.idle;
      this.shipSpeed = 0;
    } else {
      // Down clear of the keel first, then away under the bow.
      const [ahead, side] = LAUNCH.out;
      this.ship.add(
        this.at.set(ahead * k * k, LAUNCH.dive * (1 - (1 - k) ** 3), side * k)
      );
      this.thrust = LAUNCH.thrust * Math.min(1, k * 4);
      this.shipSpeed = k;
    }
  }

  /** The ship mirror on its story pose; after its update. */
  poseShip(mirror, level, time) {
    mirror.group.visible = this.shipShown;
    if (!this.shipShown) return;
    mirror.group.position.copy(this.ship);
    mirror.group.quaternion.identity();
    mirror.lightEngines(this.thrust, level, time);
  }
}
