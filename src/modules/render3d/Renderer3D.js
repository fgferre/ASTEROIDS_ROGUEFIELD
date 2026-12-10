// Gameplay renderer in Three.js (docs/NORTE.md §4b): a top-down scene tilted
// 18°, real key + fill lights, UnrealBloom on emissives only, SMAA. The
// simulation stays 2D: every frame the mirrors copy entity state from the
// systems into pooled meshes. Registered as 'renderer'.
//
// World mapping: logical (x, y) on the 800×600 field → world (x − 400, 0,
// y − 300) on the XZ plane, y up, 1 logical unit = 1 world unit.
// The constructor touches no THREE (Node tests build the manifest); the
// WebGL side is created on the first render().

import { BaseSystem } from '../../core/BaseSystem.js';
import { poolLife } from '../../core/ObjectPool.js';
import { createCamera, resolveCameraMode } from '../../core/camera.js';
import { epiloguePath, introPath } from '../../core/cinematics.js';
import { publishRendererInfo } from '../../utils/PerformanceMonitor.js';
import {
  StepInterpolator,
  drawPoses,
  interpolationDisabledByUrl,
  poseOf,
} from '../../core/interpolation.js';
import { AutoQuality, qualityFromUrl } from '../../core/qualityPresets.js';
import { HUD_HEIGHT, HUD_WIDTH, getViewport } from '../../core/viewport.js';
import { BiomeTransition } from '../../data/biomes.js';
import { resolveService } from '../../core/serviceUtils.js';
import { sceneClock } from '../../core/sceneClock.js';
import { PALETTE } from '../../data/constants/palette.js';
import { ENDING_SECTOR } from '../../data/story.js';
import { sectorById } from '../../data/sectors.js';
import { sceneX, sceneZ } from './batches.js';
import { CameraRig } from './cameraRig.js';
import { setDrawnView } from './drawnView.js';
import { EndingScene, isRevelationBeat } from './endingScene.js';
import { markShadowCasters } from './enemyMirror.js';
import {
  mirrorEffects,
  mirrorPickups,
  mirrorProjectiles,
} from './fieldMirrors.js';
import { FormationMarks } from './formationMarks.js';
import {
  HitSparks,
  KillPops,
  MuzzleFlashes,
  SPARK_KIND,
  ShotWisps,
} from './hitSparks.js';
import { PickupFx } from './pickupFx.js';
import { ENDING_PLACES, wantPlaces } from './places/placeSets.js';
import { BurnMarks } from './burnMarks.js';
import { DECAL_KIND, SHIP_DECAL_ID } from './scorchDecals.js';
import { registerCameraEvents } from './cameraEvents.js';
import { registerEffectEvents } from './effectEvents.js';
import { ImpactKick, TRENCH_PULL, lensPull } from './impactPass.js';
import {
  mirrorBossTransitions,
  mirrorLocks,
  mirrorOverlays,
  WardLinks,
} from './overlayMirror.js';
import { SHIP_MIN_CASTER } from './playerMirror.js';
import { setRimLight } from './rimLight.js';
import {
  applyQualityToChain,
  applyQualityToLights,
  readGraphics,
  sizeChain,
} from './renderSetup.js';
import {
  FOV,
  SCENE_FOV,
  setStage,
  setupScreen,
  setupThreeSteps,
  setupWorldSteps,
} from './sceneSetup.js';
import { runSlice } from '../../core/seededMathRandom.js';
import { StoryScene } from './storyScene.js';
import { pointStrength } from './three.js';
import { buildTravelScene, travelLeg } from './travelScene.js';
import {
  createPreparer,
  launchQueue,
  rankQueue,
  readySector,
  readyStory,
  warmEnding,
  watchRestore,
  warmUp,
} from './warmUp.js';

// Point sizes of the star layers are authored for a frame this tall.
const STAR_FRAME_HEIGHT = 900;
// The journey's rig holds the intro's first pose under its own camera.
const INTRO_START = introPath(0);
const holdIntroStart = () => INTRO_START;

// The pose of an entity's angle field, 0 when it has none.
function angleOf(holder, key) {
  return holder && Number.isFinite(holder[key]) ? holder[key] : 0;
}

class Renderer3D extends BaseSystem {
  constructor(dependencies = {}) {
    super(dependencies, {
      systemName: 'Renderer3D',
      serviceName: 'renderer',
    });

    this.camera = createCamera();
    this.camera.setMode(resolveCameraMode());
    // Dolly, roll, field clamp, key shadow and cinematics (cameraRig.js).
    this.cameraRig = new CameraRig(this.camera);
    this.lastRenderTime = null;
    // The ship's screen point as last drawn (trackShip), or null.
    this.shipOnScreen = null;
    this.shipPoint = { x: 0, y: 0 };
    // The renderer, its post chain and the world the menu's opening and a
    // run share (sceneSetup.js), made before the opening, a stage of that
    // world; `three` is the same kit once the run's part is built on it.
    this.base = null;
    this.three = null;
    // The stages drawn once already (their first draw is seeded).
    this.stagesDrawn = new WeakSet();
    // A stage other than the game never kicks (renderStage).
    this.calm = new ImpactKick();
    // The journey between sectors (travelScene.js), built with the scene.
    this.travel = null;
    // The story before the first campaign's journey (storyScene.js).
    this.story = null;
    // What makes the world's pieces ready in the background (prepare.js),
    // once the run's part is built, and the warm-up's queue of them
    // (warmUp.js queueWarmUp).
    this.preparer = null;
    this.warmQueue = null;
    // The sector the menu's launch flies and its menu mode (offerSector),
    // and the run's (its journey, its layers): the places they may show are
    // kept (wantPlaces).
    this.offered = null;
    this.offeredMode = 'campaign';
    this.runSector = null;
    this.failed = false;
    this.graphics = readGraphics();
    this.reducedMotion = false;
    this.flashScale = 1; // Reduce Flashing: 0.3
    // `?quality=` pins a preset (or 'auto') over the Graphics setting.
    this.qualityUrl = qualityFromUrl();
    this.quality = new AutoQuality({
      mode: this.qualityUrl || 'auto',
      onChange: (change) => {
        this.applyQuality();
        this.eventBus?.emit('quality-changed', change);
      },
    });
    // Render interpolation (interpolation.js): poses captured per step.
    // Every body, the ship too, is read as drawn (poseOf), never written.
    this.interp = interpolationDisabledByUrl() ? null : new StepInterpolator();
    this.captureBody = (pos, holder, key, id) => {
      this.interp.capture(pos, pos.x, pos.y, angleOf(holder, key), id);
    };
    // The ship as drawn this frame (poseOf), one scratch for every reader.
    this.shipAt = { x: 0, y: 0, rotation: 0 };
    this.impact = new ImpactKick();
    this.lensSide = { x: 0, y: 0 };
    this.lensAhead = { x: 0, y: 0 };
    this.trenchEnds = [
      { x: 0, y: 0 },
      { x: 0, y: 0 },
      { x: 0, y: 0 },
    ];
    this.hitSparks = new HitSparks();
    this.burnMarks = new BurnMarks();
    this.killPops = new KillPops();
    this.muzzles = new MuzzleFlashes();
    this.shotWisps = new ShotWisps();
    this.pickupFx = new PickupFx();
    this.formationMarks = new FormationMarks();
    this.wardLinks = new WardLinks();
    this.biome = new BiomeTransition();
    // Dense Fog (endless layer modifier): the far rocks and the space dim,
    // with distance from the camera target (the rig's focus).
    this.denseFog = false;
    this.stats = { drawCalls: 0, triangles: 0, frames: 0 };

    this.resolveCachedServices(
      {
        cachedPlayer: 'player',
        cachedXPOrbs: 'xp-orbs',
        cachedHealthHearts: 'healthHearts',
        cachedPickups: 'pickups',
        cachedEffects: 'effects',
        cachedCombat: 'combat',
        cachedEnemies: 'enemies',
      },
      { force: true }
    );

    // Three.js draws UUIDs from Math.random: object creation runs inside the
    // seeded swap of the stream the menu draws from too (three-stream), so
    // the dev RandomGuard stays quiet.
    const stream = resolveService('three-stream', this.dependencies);
    this.seeded = (fn) => stream.seeded(fn);

    // 'settings-graphics-changed' comes at startup, on every graphics edit and
    // after Reset All; accessibility edits arrive as 'settings-changed'.
    const settings = resolveService('settings', this.dependencies);
    if (settings) {
      this.applyGraphicsPreferences(settings.getCategoryValues('graphics'));
      this.applyAccessibilityPreferences(
        settings.getCategoryValues('accessibility')
      );
      this.camera.setLead(settings.getCategoryValues('controls')?.cameraLead);
    }
    this.registerEventListener('settings-graphics-changed', (payload = {}) => {
      if (payload?.values) this.applyGraphicsPreferences(payload.values);
    });
    // Controls → Camera Lead; this event covers live edits and resets too.
    this.registerEventListener('settings-controls-changed', (payload = {}) => {
      if (payload?.values) this.camera.setLead(payload.values.cameraLead);
    });
    this.registerEventListener('settings-changed', (change = {}) => {
      if (
        settings &&
        (change.category === 'accessibility' || change.type === 'reset-all')
      ) {
        this.applyAccessibilityPreferences(
          settings.getCategoryValues('accessibility')
        );
      }
    });
    this.registerEventListener('wave-started', (payload = {}) => {
      // A sector run shows its sector's look (the run's mode).
      const mode = this.cachedEnemies?.waveManager?.mode;
      const sector = mode?.sector;
      this.biome.enterLayer(payload.wave, sector);
      // its place made at once if no journey prepared it (a replay, a dev
      // door), under the layer's title, not under the story (its journey
      // makes it, the ship back); the next one's prepared meanwhile. What
      // the rest of its sector shows too, if the warm-up's queue has not.
      this.runSector = sector?.id ?? null;
      wantPlaces(this, !this.story?.active);
      if (!this.story?.active) readySector(this, mode, payload.wave);
      // The last sector reached with no journey (the dev ?final=1 door):
      // the ending warms before the fight, as the journey would have.
      if (sector?.id === ENDING_SECTOR) warmEnding(this);
      this.camera.trigger('waveStart');
    });
    // A sector offered (the menu's map, the victory screen's Next Sector):
    // its places are prepared while the player decides.
    this.registerEventListener('sector-picked', ({ sector } = {}) =>
      this.offerSector(sector)
    );
    // The mode tab the menu shows: its launch's needs first in the queue.
    this.registerEventListener('mode-picked', ({ mode } = {}) => {
      this.offeredMode = mode;
      rankQueue(this);
    });
    // A run starts: what its first sector shows is made ready now if not yet.
    this.registerEventListener('game-started', ({ mode } = {}) =>
      launchQueue(this, mode)
    );
    // A Warden crossing the edge on its entrance lights the border there.
    this.registerEventListener('boss-arrival-crossed', (payload) => {
      this.three?.veil.flare(
        sceneX(payload.x),
        sceneZ(payload.y),
        payload.flare
      );
    });
    // A formation's marks, and the edge lit where it comes in. They end on
    // the layer clock (emitted as the schedule sets the formation's time).
    this.registerEventListener('formation-warned', (payload) => {
      const clock = this.cachedEnemies?.waveManager?.layerElapsed ?? 0;
      const until = clock + payload.warn;
      for (const { x, y } of this.formationMarks.add({ ...payload, until })) {
        this.three?.veil.flare(sceneX(x), sceneZ(y), PALETTE.threat);
      }
    });
    this.registerEventListener('layer-modifier-started', (payload = {}) => {
      if (payload.id === 'dense-fog') this.denseFog = true;
    });
    this.registerEventListener('layer-modifier-ended', (payload = {}) => {
      if (payload.id === 'dense-fog') this.denseFog = false;
    });
    this.registerEventListener('shield-hit', () => {
      const time = performance.now() / 1000;
      const dir = this.threatDirection();
      this.three?.shield.hit(time, dir.x, dir.y);
      // flecks off the shell where it was struck
      const pos = this.cachedPlayer?.position;
      const len = Math.hypot(dir.x, dir.y);
      if (pos && len > 0) {
        const r = (this.three?.player.shieldRadius || 20) * 0.9;
        this.hitSparks.emit(
          pos.x + (dir.x / len) * r,
          pos.y + (dir.y / len) * r,
          dir.x,
          dir.y,
          -dir.x,
          -dir.y,
          false,
          SPARK_KIND.shield
        );
      }
    });
    this.registerEventListener('shield-activated', () => {
      this.three?.shield.activate(performance.now() / 1000);
    });
    this.registerEventListener('shield-broken', () => {
      this.three?.shield.break(performance.now() / 1000, this.flashScale);
    });
    registerEffectEvents(this);
    registerCameraEvents(this);
  }

  /**
   * Logical field (x, y) → screen point through the perspective camera (last
   * rendered pose), for the HUD: the screen spans 800 × 600 whatever its
   * aspect (hud/direction.js restores real proportions). Right after a draw
   * (UISystem.placeOnField) it is that frame's projection. Null before the
   * first frame.
   */
  worldToScreen(x, y, out = { x: 0, y: 0 }) {
    const t = this.three;
    if (!t) return null;
    const v = this.projected || (this.projected = new t.THREE.Vector3());
    v.set(sceneX(x), 0, sceneZ(y)).project(t.camera);
    out.x = ((v.x + 1) / 2) * HUD_WIDTH;
    out.y = ((1 - v.y) / 2) * HUD_HEIGHT;
    return out;
  }

  /**
   * The ship's screen point as this frame draws it (worldToScreen's units):
   * its drawn pose through the camera as posed this frame, so the HUD drawn
   * on the ship (UISystem.placeOnField, after each drawn frame) sits on it
   * whatever the camera does, paused too. Null when no ship is drawn.
   */
  trackShip(player) {
    const t = this.three;
    const at =
      t.player.group.visible && player?.position && this.shipPose(player);
    // The pose updateCamera set, before the draw would apply it.
    t.camera.updateMatrixWorld();
    this.shipOnScreen = at
      ? this.worldToScreen(at.x, at.y, this.shipPoint)
      : null;
  }

  // The Gravity Brake bends space round the ship out to its reach (the
  // impact pass's lens), harder the more the card slows; `allowed` with the
  // screen pass on.
  aimLens(player, allowed) {
    const brake = this.cachedCombat?.cards?.cardEffects?.gravityBrake;
    const at = this.shipOnScreen;
    if (!allowed || !brake || !at || player?.isDead) {
      this.impact.lens(0.5, 0.5, 0.1, 0.1, 0);
      return;
    }
    const { x, y } = this.shipPose(player);
    const side = this.worldToScreen(x + brake.radius, y, this.lensSide);
    const ahead = this.worldToScreen(x, y + brake.radius, this.lensAhead);
    this.impact.lens(
      at.x / HUD_WIDTH,
      1 - at.y / HUD_HEIGHT,
      Math.hypot(side.x - at.x, side.y - at.y) / HUD_WIDTH,
      Math.hypot(ahead.x - at.x, ahead.y - at.y) / HUD_HEIGHT,
      lensPull(brake.slowFraction)
    );
  }

  // A Field trench (the Harmonic's, beamForms.js) bends space toward its
  // line out to its reach, at the Gravity Brake's strength: in fast, letting
  // go over its last third; `allowed` with the screen pass on.
  aimTrench(allowed) {
    const trench = this.cachedCombat?.weapons.trench;
    if (!allowed || !trench) {
      this.impact.line(0.5, 0.5, 1, 0, 1, 1, 0);
      return;
    }
    const t = this.three;
    const [a, b, side] = this.trenchEnds;
    this.worldToScreen(trench.x, trench.y, a);
    this.worldToScreen(trench.ex, trench.ey, b);
    const length = Math.hypot(trench.ex - trench.x, trench.ey - trench.y) || 1;
    this.worldToScreen(
      trench.x - ((trench.ey - trench.y) / length) * trench.reach,
      trench.y + ((trench.ex - trench.x) / length) * trench.reach,
      side
    );
    const sx = t.width / HUD_WIDTH;
    const sy = t.height / HUD_HEIGHT;
    const dx = (b.x - a.x) * sx;
    const dy = -(b.y - a.y) * sy;
    const k = trench.life / trench.maxLife;
    const strength = Math.min(1, (1 - k) * 8) * Math.min(1, k * 3);
    this.impact.line(
      (a.x + b.x) / 2 / HUD_WIDTH,
      1 - (a.y + b.y) / 2 / HUD_HEIGHT,
      dx,
      dy,
      Math.hypot(dx, dy) / 2,
      Math.hypot((side.x - a.x) * sx, (side.y - a.y) * sy),
      TRENCH_PULL * strength
    );
  }

  /**
   * Runs the intro descent over `durationMs`, then hands back to the follow
   * camera. False when nothing would move (WebGL failed, `?camera=0`,
   * reduced motion): the caller skips the cinematic.
   */
  playIntro(durationMs) {
    return this.startCinematic(introPath, durationMs, false, 'intro');
  }

  /**
   * The journey to sector `to` over `durationMs` (ui/runCinematics.js): the
   * ship flown along the Ring by its own camera, ending on the intro's first
   * pose (playIntro next). False when nothing would move, as playIntro.
   */
  playTravel({ to, durationMs }) {
    if (!this.ready()) return false;
    if (!this.startCinematic(holdIntroStart, 1, true, 'travel')) return false;
    const freeze = this.cameraRig.cinematicFreeze;
    // both ends made at once if they are not ready yet, under the cut
    const { from, to: reached } = travelLeg(to);
    [from, reached].forEach((id) => this.three.backdrop.places.need(id));
    this.travel.start(
      to,
      durationMs,
      this.cachedPlayer,
      freeze?.kind === 'travel' ? freeze.t : null
    );
    this.runSector = sectorById(to)?.id ?? null;
    wantPlaces(this);
    // The way to the Crucible warms its ending (warmUp.js) at the cut into
    // the journey (one held frame, ~80 ms, once a page). Not at the story's
    // start: its lights key other programs, and the warm compiled a hundred
    // more there, holding 0.35 to 2.5 s.
    if (to === ENDING_SECTOR) warmEnding(this);
    return true;
  }

  /**
   * The story before a campaign launch's journey (ui/runCinematics.js),
   * in its own scene. False when nothing would move, as playIntro.
   */
  playStory() {
    if (!this.ready()) return false;
    if (!this.startCinematic(holdIntroStart, 1, true, 'story')) return false;
    const freeze = this.cameraRig.cinematicFreeze;
    readyStory(this);
    const at = freeze?.kind === 'story' ? freeze.t : null;
    this.seeded(() => this.story.start(at)); // seeded: StoryScene.start
    return true;
  }

  /** The story goes on from `ms` in (a tap of the skip key). */
  seekStory(ms) {
    this.story?.seek(ms);
  }

  /**
   * The story is over: the field's scene is drawn again. The Wake stays
   * built for the next launch (rebuilding it stalled the start a second).
   */
  endStory() {
    this.story?.stop();
  }

  /**
   * The journey is over: the Ring and the field are back, and the run's
   * sector shows its own place already (its first layer may wait for cards).
   */
  endTravel() {
    if (!this.travel?.active) return;
    this.travel.stop();
    const sector = this.cachedEnemies?.waveManager?.mode.sector;
    if (sector) this.biome.enterLayer(sector.layers[0], sector);
    wantPlaces(this);
  }

  /** The victory pull-back; it holds its last shot until endCinematic(). */
  playEpilogue(durationMs) {
    return this.startCinematic(epiloguePath, durationMs, true, 'epilogue');
  }

  /**
   * Beat `id` of the campaign's ending (ui/runCinematics.js), `durationMs`
   * long, `ending` the one picked in act 2: every beat of both acts drawn
   * by endingScene.js. False when nothing would move, as playIntro.
   */
  playEndingBeat(id, durationMs, ending) {
    const kind = isRevelationBeat(id) ? 'revelation' : 'ending';
    const drawn = this.startCinematic(holdIntroStart, 1, true, kind);
    if (!drawn) return false;
    // Prepared through the Crucible's fight; made at once here when not
    // (a door that skips it: the dev ?content= capture), under the cut.
    ENDING_PLACES.forEach((place) => this.three.backdrop.places.need(place));
    // Warmed on the way to the Crucible; a door that skips it warms it
    // here, or the last image has no slip.
    warmEnding(this);
    return this.ending.start(id, durationMs, ending);
  }

  /**
   * The menu offers a launch to sector `sector` in menu mode `mode` (its
   * map's pick, the victory screen's Next Sector; app.js on the loading
   * screen: Quick Launch's): its places, and what its first sector shows,
   * are prepared first while the player decides.
   */
  offerSector(sector, mode = 'campaign') {
    this.offered = sectorById(sector)?.id ?? null;
    this.offeredMode = mode;
    wantPlaces(this);
    rankQueue(this);
  }

  startCinematic(path, durationMs, hold, kind) {
    if (this.failed || !this.camera.isEnabled() || this.reducedMotion) {
      return false;
    }
    // the menu's stage hands the world back now, not over what the scene poses
    this.enterStage(null);
    this.cameraRig.startCinematic(path, durationMs, hold, kind);
    return true;
  }

  /**
   * A Warden's entrance: the camera director plays its live shot while it
   * flies in, then a short wide look (only the wide look, a cut, under
   * reduced motion). False when the letterbox should not play (no Warden,
   * WebGL failed, not the dynamic camera, reduced motion): the caller keeps
   * the plain banner.
   */
  playArrival(warden) {
    if (!warden || this.failed || this.camera.mode !== 'dynamic') {
      return false;
    }
    this.camera.trigger('bossArrival');
    return !this.reducedMotion;
  }

  /** Eases from wherever the cinematic is back to the follow camera. */
  endCinematic() {
    this.cameraRig.endCinematic();
  }

  /** Kicks the lens (aberration + radial blur) by `strength` 0..1. */
  kick(strength) {
    this.impact.kick(strength);
  }

  // The graphics settings (renderSetup.js readGraphics, the menu's too).
  applyGraphicsPreferences(values = {}) {
    this.graphics = readGraphics(values);
    if (!this.qualityUrl) this.quality.setMode(values.quality);
    this.camera.setMode(resolveCameraMode(values.cameraMode));
    this.syncPasses();
  }

  // The current preset (qualityPresets.js) on the shared world and, once
  // built, the run's part. Resolution follows in syncSize, every frame.
  applyQuality() {
    const t = this.three ?? this.base;
    if (!t?.scene) return;
    const q = this.quality.settings;
    t.rockViews.setSurfaceMaps(q.surfaceMaps);
    this.applyShadows(q.shadows);
    t.space.setLayers(q.spaceLayers);
    if (this.three) {
      t.enemies.setSurfaceMaps(q.surfaceMaps);
      t.player.setSurfaceMaps(q.surfaceMaps);
      t.debris.limit = q.debrisCap;
      setRimLight(q.rimLight);
      t.decals.setEnabled(q.decals);
      t.backdrop.places.setDetail(q.placeDetail);
    }
    this.syncPasses();
  }

  // The key light's shadow map, `size` texels square (0 = off). Toggling it
  // changes the lit programs, so a preset change recompiles them once. A
  // new map is drawn once here, seeded: three names it with a Math.random
  // UUID. Through a whole render(): shadowMap.render alone reads the
  // renderer's per-frame light state, which is null between frames. Into
  // the target the frame draws to, or it compiles a screen-encoded program
  // for every material, mid-play.
  applyShadows(size) {
    const { renderer, key, scene, camera, composer } = this.three ?? this.base;
    const on = size > 0;
    renderer.shadowMap.enabled = on;
    key.castShadow = on;
    if (on && key.shadow.mapSize.x !== size) {
      key.shadow.mapSize.set(size, size);
      key.shadow.map?.dispose();
      key.shadow.map = null;
      renderer.setRenderTarget(composer.readBuffer);
      this.seeded(() => renderer.render(scene, camera));
      renderer.setRenderTarget(null);
    }
  }

  /**
   * After every simulation step (app.js), where the step hands over to the
   * draw: flushes the step's muzzle flashes and captures poses to
   * interpolate.
   */
  snapshot() {
    // The step's muzzle flashes become particles at its end, as many steps
    // as a frame batches: the particle list (which the determinism suites
    // read) never depends on how often frames are drawn.
    this.cachedEffects?.flushMuzzleFlashQueue();
    if (!this.interp) return;
    this.interp.beginStep();
    this.visitBodies(this.captureBody);
    this.interp.endStep();
  }

  // Every entity drawn at an interpolated pose: visit(pos, angleHolder,
  // angleKey, id), pos holding x/y.
  visitBodies(visit) {
    const enemies = this.cachedEnemies?.getActiveEnemies();
    for (let i = 0; i < (enemies?.length ?? 0); i += 1) {
      const e = enemies[i];
      if (e) visit(e, e, 'rotation', e.id);
    }
    const player = this.cachedPlayer;
    if (player?.position) visit(player.position, player, 'angle', null);
    const combat = this.cachedCombat;
    const lists = [
      combat?.projectiles.bullets,
      combat?.projectiles.enemyBullets,
      this.cachedPickups?.pickups,
      this.cachedXPOrbs?.xpOrbs,
      this.cachedHealthHearts?.hearts,
    ];
    for (let l = 0; l < lists.length; l += 1) {
      const list = lists[l] || [];
      // pooled (shots, orbs) they have no id: their pool life tells a
      // reused one's new life from its last, so it starts where it spawned
      for (let i = 0; i < list.length; i += 1) {
        const item = list[i];
        if (item) visit(item, null, null, poolLife(item));
      }
    }
  }

  // Where `player`'s ship is drawn this frame (poseOf): x, y, rotation.
  shipPose(player) {
    return poseOf(player.position, this.shipAt, player, 'angle');
  }

  // The game's Reduce Motion, or the system's (the camera page's rule).
  applyAccessibilityPreferences(values = {}) {
    this.reducedMotion =
      Boolean(values.reducedMotion) ||
      Boolean(
        globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches
      );
    this.camera.setReducedMotion(this.reducedMotion);
    this.flashScale = values.reduceFlashing ? 0.3 : 1;
    this.impact.scale = this.flashScale;
  }

  // The preset and the graphics settings on the one post chain, and on the
  // game's bloom strength and fill lights once its scene exists, as the
  // menu puts them on its own (renderSetup.js applyQualityToLights).
  syncPasses() {
    const t = this.three ?? this.base;
    if (!t) return;
    const q = this.quality.settings;
    applyQualityToChain(t, q, this.graphics);
    if (!t.biomes) return;
    const level = t.bloomSet ? t.bloomScale : this.graphics.bloomLevel;
    applyQualityToLights(t.biomes, q, level);
  }

  onReset() {
    // a run starts or ends: its places stay until the next moment's wants
    // (wantPlaces) say otherwise; the menu offers its launch again
    this.offered = null;
    this.runSector = null;
    this.camera.reset();
    this.cameraRig.reset();
    this.lastRenderTime = null;
    this.shipOnScreen = null;
    this.three?.backdrop.setWake(0);
    this.travel?.stop();
    this.story?.stop();
    this.ending?.stop();
    this.three?.enemies.clear();
    this.three?.bursts.clear();
    this.three?.player.reset();
    this.three?.decals.clear();
    this.three?.blasts.clear();
    this.three?.shield.reset();
    this.impact.strength = 0;
    this.hitSparks.clear();
    this.killPops.clear();
    this.muzzles.clear();
    this.shotWisps.clear();
    this.pickupFx.clear();
    this.wardLinks.clear();
    this.biome.reset();
    this.interp?.clear();
  }

  // --- setup -----------------------------------------------------------------

  // The WebGL side as a generator: each `yield` a place the loading screen
  // may repaint (setupSlice). `three` is set once the whole is built.
  *setupSteps() {
    const screen = this.screen();
    if (!screen) throw new Error('no screen to build on');
    const t = yield* setupThreeSteps(this.seeded, screen);
    yield;
    this.travel = yield* buildTravelScene(t, (event, payload) =>
      this.eventBus?.emit(event, payload)
    );
    yield;
    this.story = new StoryScene(t, (event, payload) =>
      this.eventBus?.emit(event, payload)
    );
    this.ending = new EndingScene(t, this.eventBus, this.story);
    this.three = t;
    this.preparer = createPreparer(this, t);
    watchRestore(this, t.canvas);
    t.backdrop.places.prepareWith(this.preparer);
    this.applyQuality();
  }

  /**
   * The one renderer, canvas and post chain (sceneSetup.js setupScreen),
   * made on first use, seeded: the menu's opening asks for it first, the
   * game builds on it. Null once setup has failed.
   */
  screen() {
    if (this.failed) return null;
    if (this.base) return this.base;
    try {
      this.base = this.seeded(() => setupScreen(this.seeded));
    } catch (error) {
      this.failed = true;
      console.error('[Renderer3D] WebGL setup failed:', error);
      return null;
    }
    this.syncPasses();
    return this.base;
  }

  // The world the menu's opening and a run share (sceneSetup.js), in the
  // preset it will draw in: steps the menu runs seeded before its opening.
  *worldSteps() {
    const t = this.screen();
    if (!t) throw new Error('no screen to build on');
    if (t.scene) return t;
    yield* setupWorldSteps(this.seeded, t);
    this.applyQuality();
    return t;
  }

  // The WebGL side, built on first use (what a sliced build left, at once);
  // false once setup has failed.
  ready() {
    if (this.failed) return false;
    if (this.three) return true;
    this.setupSlice(Infinity);
    return !this.failed;
  }

  /**
   * The loading screen (warmUp.js): about `budgetMs` of the setup, seeded,
   * continuing where the last slice stopped. True once built or failed.
   */
  setupSlice(budgetMs) {
    if (this.failed || this.three) return true;
    try {
      this.building ??= this.setupSteps();
      if (!runSlice(this.seeded, this.building, budgetMs)) return false;
    } catch (error) {
      this.failed = true;
      console.error('[Renderer3D] WebGL setup failed:', error);
    }
    this.building = null;
    return true;
  }

  // --- warm-up ---------------------------------------------------------------

  /** Loading screen (app.js): warmUp.js. */
  warmUp(onProgress) {
    return warmUp(this, onProgress);
  }

  // --- frame -----------------------------------------------------------------

  /** `alpha`: the fixed stepper's leftover fraction (1 = latest step). */
  render(alpha = 1) {
    if (!this.ready()) return;
    drawPoses(this.interp, alpha);
    try {
      this.drawFrame();
    } finally {
      drawPoses(null);
    }
  }

  drawFrame() {
    const now = performance.now();
    const dt =
      this.lastRenderTime === null
        ? 0
        : Math.min(0.1, Math.max(0, (now - this.lastRenderTime) / 1000));
    const time = now / 1000;
    // The scenes' own time (core/sceneClock.js): under Settings their
    // picture holds still, drawn every frame all the same, and the camera
    // takes no step (a Warden's entrance flies on its springs).
    const sceneTime = sceneClock.now() / 1000;
    this.syncSize();
    this.enterStage(null);

    const player = this.cachedPlayer;
    const effects = this.cachedEffects;
    const enemyList = this.cachedEnemies?.getActiveEnemies() || [];
    const travel = this.travel?.active ? this.travel : null;
    const story = this.story?.active ? this.story : null;
    this.cameraRig.updateCamera(
      this.three,
      player,
      enemyList,
      effects,
      this.cachedCombat,
      this.cachedXPOrbs,
      sceneClock.paused ? 0 : dt,
      this.lastRenderTime === null,
      this.reducedMotion
    );
    this.lastRenderTime = now;

    const t = this.three;
    travel?.frame(t.camera, t.height);
    story?.frame(t.camera, sceneTime);
    this.ending?.frame(t.camera);
    // what the camera as posed sees: the mirrors skip the rest (drawnView.js)
    setDrawnView(t.camera, t.keyDir);
    // The ambient field spawns around the view: drawn dust from a fork
    // nothing else rolls, kept out of the determinism suites (Particles.js),
    // so feeding it the view as drawn moves no simulation state.
    effects?.setAmbientView(this.camera.getView());

    t.ribbons.begin();
    t.lances.begin();
    t.glow.begin();
    t.matte.begin();
    t.smoke.begin();
    t.debris.begin();
    t.bodies.begin();

    const warden = t.enemies.update(enemyList, time, dt, this.hitSparks);
    t.veins.update(t.enemies.views);
    if (t.key.castShadow) {
      t.enemies.budgetShadows(t.key.target.position.x, t.key.target.position.z);
    }
    const { focus } = this.cameraRig;
    const fog = t.enemies.updateFog(dt, this.denseFog, focus.x, focus.z);
    this.burnMarks.update(
      dt,
      this.cachedCombat,
      player,
      this.three,
      this.hitSparks
    );
    t.decals.update(dt, t.enemies.views);
    t.blasts.update(dt, t.camera, this.flashScale);
    t.veil.update(dt);
    t.bursts.update(dt);
    t.wardenLight.intensity = warden ? pointStrength(t.wardenLight, 2.6) : 0;
    if (warden) {
      t.wardenLight.position.copy(warden.object.position).setY(40);
      // A boss view may name its own light (Sovereign: pale gold).
      t.wardenLight.color.copy(warden.light ?? t.wardenLightColor);
    }
    t.player.update(
      player,
      t.ribbons,
      time,
      dt * (effects?.gameTime?.scale ?? 1),
      this.reducedMotion
    );
    if (story) {
      story.poseShip(
        t.player,
        player?.getHullVisualLevels().thruster,
        sceneTime
      );
      this.shipOnScreen = null;
    } else if (travel) {
      travel.poseShip(
        t.player,
        player?.getHullVisualLevels().thruster,
        sceneTime
      );
      this.shipOnScreen = null;
    } else {
      this.trackShip(this.ending?.active ? null : player);
    }
    this.mirrorShield(player, time);
    // a breaking ship casts none: the depth pass draws it whole
    if (!t.player.breaking) markShadowCasters(t.player.group, SHIP_MIN_CASTER);
    t.flashes.update(dt);
    mirrorProjectiles(t, this.cachedCombat);
    mirrorPickups(
      t,
      time,
      this.cachedXPOrbs,
      this.cachedHealthHearts,
      this.cachedPickups
    );
    mirrorEffects(t, effects, this.impact);
    // Hit Markers (Settings): the molten slag off struck metal
    this.hitSparks.slagOn = effects?.hitMarkersEnabled !== false;
    this.hitSparks.update(dt, t.ribbons, t.shotRgb, t.textRgb, t.smoke, t.glow);
    this.killPops.update(dt, t.glow, this.flashScale);
    this.formationMarks.update(
      this.cachedEnemies?.waveManager?.layerElapsed ?? 0,
      t.ribbons,
      t.threatRgb
    );
    this.wardLinks.update(dt, t, enemyList, this.flashScale);
    if (this.muzzles.update(t.glow, t.ribbons, t.shotRgb, t.textRgb) > 0) {
      t.player.flashMuzzle();
    }
    this.shotWisps.update(dt, t.ribbons);
    this.pickupFx.update(dt, t, player, this.flashScale, this.reducedMotion);
    mirrorOverlays(
      t,
      player,
      effects,
      this.cachedXPOrbs,
      this.cachedCombat,
      this.flashScale
    );

    // The journey's points are sized for its lens until it rises into the
    // intro's pose, which is the play lens.
    const lens = story
      ? SCENE_FOV
      : travel
        ? SCENE_FOV + (FOV - SCENE_FOV) * travel.risen
        : t.camera.fov;
    const pointScale = this.pointScale(lens);
    this.biome.update(dt);
    t.biomes.update(travel?.look ?? this.ending?.look ?? this.biome, fog);
    const ship =
      t.player.group.visible &&
      (travel?.focus || (player?.position && this.shipPose(player)));
    const view = travel?.focus || this.camera;
    t.space.update(view.x, view.y, dt, {
      ship: ship || null,
      shipLight: t.player.light.intensity / pointStrength(t.player.light, 1),
      pointScale,
      pixel: t.height / STAR_FRAME_HEIGHT,
    });
    t.ribbons.end();
    t.lances.end();
    t.glow.end(pointScale);
    t.matte.end(pointScale);
    t.smoke.end(pointScale);
    t.debris.end();
    t.bodies.end();
    this.aimLens(player, t.kicks);
    this.aimTrench(t.kicks);
    this.impact.apply(
      t.impactPass,
      t.width,
      t.height,
      this.impact.update(
        dt,
        t.kicks && !this.reducedMotion,
        this.graphics.aberration
      ),
      t.grain
    );

    t.renderer.info.reset();
    // The story draws its own scene in the field's place (the ending's
    // black, an empty one).
    const drawn = story ? story.scene : this.ending?.scene ?? t.scene;
    this.ending?.pose(sceneTime);
    this.present(drawn, dt);
    this.ending?.showField();
    t.renderer.autoClear = false;
    t.renderer.render(t.overlay, t.camera);
    t.renderer.autoClear = true;
    this.recordStats();
    // What is being made ready, in what this frame left of its time; only
    // under the field's own scene: the story and the ending's home beats
    // borrow the ship (its light), and a program built meanwhile would be
    // keyed on a light count the field never draws with.
    if (drawn === t.scene) this.preparer?.step(performance.now() - now);
  }

  // Pixels per unit of tan(half `lens`) on the frame the composer draws, the
  // points' size (one frame height, Post-Processing on or off).
  pointScale(lens) {
    return this.three.height / (2 * Math.tan((lens * Math.PI) / 360));
  }

  // The frame's scene (`drawn`) through the composer, effects on or off:
  // one size (syncSize) and one colour path, the tone curve and sRGB at its
  // end; without effects only the scene and that last step run.
  present(drawn, dt) {
    const t = this.three;
    this.showStage(drawn, t.camera, null);
    t.composer.render(dt);
  }

  /**
   * What the one canvas shows: `scene` through `camera`, `overlay` ({ scene,
   * camera } or null) over it, in the chain's two scene passes; the game's
   * scene, or the menu's opening with its hull.
   */
  showStage(scene, camera, overlay) {
    const { renderPass, overlayPass } = this.three ?? this.base;
    renderPass.scene = scene;
    renderPass.camera = camera;
    overlayPass.enabled = Boolean(overlay);
    overlayPass.scene = overlay?.scene ?? null;
    overlayPass.camera = overlay?.camera ?? null;
  }

  // The world set for the frame's stage, null the game's (sceneSetup.js).
  enterStage(stage) {
    setStage(this.three ?? this.base, stage);
  }

  /**
   * A frame of a stage other than the game's (app.js: the menu's opening,
   * MenuBackgroundSystem.stage), on the same canvas through the same chain:
   * sized as the game's (syncSize), `stage.update(dt, view)` given the
   * chain's size (`view`: width, height, canvasWidth, canvasHeight), then
   * drawn, its first frame seeded (three names what it makes lazily with
   * Math.random); the next ones make nothing and enter no swap. No kick,
   * the preset's grain and vignette.
   */
  renderStage(stage, dt) {
    const t = this.screen();
    if (!t) return;
    if (this.stagesDrawn.has(stage)) this.drawStage(t, stage, dt);
    else {
      this.stagesDrawn.add(stage);
      this.seeded(() => this.drawStage(t, stage, dt));
    }
    publishRendererInfo(t.canvas, t.renderer);
    // What is being made ready, while the player decides: a long frame gets
    // its turn all the same (no fight here to keep the time for, and on a
    // machine whose every frame is long the queue would never move: all of
    // it would fall on the launch's held frame).
    this.preparer?.step();
  }

  drawStage(t, stage, dt) {
    this.syncSize();
    this.enterStage(stage);
    stage.update(dt, t);
    this.showStage(stage.scene, stage.camera, stage.overlay);
    this.calm.apply(t.impactPass, t.width, t.height, false, t.grain);
    t.renderer.info.reset();
    t.composer.render(dt);
  }

  // The canvas stays at native size (viewport.js); the composer draws at
  // the preset's pixel-ratio cap and its last pass scales up, for every
  // stage (renderSetup.js sizeChain). t.width/height are the composer's
  // pixels (point sizes, impact pass). The game's camera follows the
  // canvas's shape once it exists.
  syncSize() {
    const t = this.three ?? this.base;
    sizeChain(
      t,
      t.renderer,
      Math.max(1, t.canvas.width),
      Math.max(1, t.canvas.height),
      this.quality.settings,
      getViewport().dpr
    );
    const aspect = t.canvasWidth / t.canvasHeight;
    if (!t.camera || t.camera.aspect === aspect) return;
    t.camera.aspect = aspect;
    t.camera.updateProjectionMatrix();
    // The logical camera frames the field for this screen (getView, clamp).
    this.camera.setAspect(aspect);
  }

  // The follow point kept inside the field (cameraRig.js).
  clampToField(distance, aspect) {
    return this.cameraRig.clampToField(distance, aspect);
  }

  // The field's particles, shockwaves and screen flash (fieldMirrors.js).

  mirrorEffects(effects) {
    mirrorEffects(this.three, effects, this.impact);
  }

  // The hex dome (shieldMirror.js) is sized from the hull mirror.
  mirrorShield(player, time) {
    const { shield, player: ship } = this.three;
    const state = player?.getShieldState();
    const alive =
      ship.group.visible && player?.position && this.shipPose(player);
    shield.setFlicker(this.flashScale === 1);
    shield.update(
      time,
      Boolean(alive && state?.isActive),
      state?.maxHits > 0 ? state.currentHits / state.maxHits : 1,
      alive ? sceneX(alive.x) : 0,
      alive ? sceneZ(alive.y) : 0,
      alive ? ship.shieldRadius : 0
    );
  }

  // The hull was struck (17/11, efeito/impacto): on the side the blow came
  // from it throws sparks and molten slag, a rock that rammed it adds chips
  // and dust, and the plate there glows white-hot and cools to a dark scar.
  strikeHull(payload) {
    const t = this.three;
    const pos = this.cachedPlayer?.position;
    if (!t || !pos || !t.player.group.visible) return;
    const from = payload.damageSource;
    let dx = from ? from.x - pos.x : 0;
    let dy = from ? from.y - pos.y : 0;
    if (Math.hypot(dx, dy) < 1e-3) {
      const threat = this.threatDirection();
      dx = threat.x;
      dy = threat.y;
    }
    const len = Math.hypot(dx, dy);
    if (len < 1e-3) return;
    const reach = t.player.shieldRadius / 1.7;
    const x = pos.x + (dx / len) * reach * 0.8;
    const y = pos.y + (dy / len) * reach * 0.8;
    this.hitSparks.emit(x, y, dx, dy, -dx, -dy, true, SPARK_KIND.metal);
    if (payload.cause === 'collision') {
      this.hitSparks.emit(x, y, dx, dy, -dx, -dy, false, SPARK_KIND.rock);
    }
    const view = this.shipView || (this.shipView = { id: SHIP_DECAL_ID });
    view.object = t.player.group;
    view.reach = reach;
    t.decals.hit(view, dx, dy, DECAL_KIND.metal);
  }

  // Logical direction from the ship to the nearest threat (enemy shot or
  // enemy): where a shield hit most likely came from.
  threatDirection() {
    const out = this.threatDir || (this.threatDir = { x: 1, y: 0 });
    const pos = this.cachedPlayer?.position;
    if (!pos) return out;
    let best = Infinity;
    const scan = (list) => {
      for (let i = 0; i < list.length; i += 1) {
        const e = list[i];
        if (!e || e.destroyed) continue;
        const dx = e.x - pos.x;
        const dy = e.y - pos.y;
        const d = dx * dx + dy * dy - (e.radius || 0) ** 2;
        if (d < best) {
          best = d;
          out.x = dx;
          out.y = dy;
        }
      }
    };
    scan(this.cachedCombat?.projectiles.enemyBullets || []);
    scan(this.cachedEnemies?.getActiveEnemies() || []);
    return out;
  }

  // The lock marks (overlayMirror.js).
  mirrorLocks() {
    mirrorLocks(this.three, this.cachedCombat);
  }

  // The boss-transition border and wash (overlayMirror.js).
  mirrorBossTransitions(list) {
    mirrorBossTransitions(this.three, list, this.flashScale);
  }

  recordStats() {
    const t = this.three;
    this.stats.drawCalls = t.renderer.info.render.calls;
    this.stats.triangles = t.renderer.info.render.triangles;
    this.stats.frames += 1;
    publishRendererInfo(t.canvas, t.renderer);
  }
}

export default Renderer3D;
