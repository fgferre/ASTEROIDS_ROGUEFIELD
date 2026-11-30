// src/modules/menu/openingScene.js
//
// The opening scene behind the title (proposta 17/11): the place the pilot
// arrives at, built from the game's own pieces — its space (nebula, stars,
// dust: render3d/spaceField.js), the broken Ring (render3d/fieldBackdrop.js)
// and its rocks with the light inside (render3d/enemies/rocks.js) — under
// the game's lights, skies and post chain (render3d/renderSetup.js), in a
// world of its own; the menu's own scene (the hull preview) draws over it in
// the same chain. Each time the game opens it draws one of three shots, and
// the camera drifts slowly about it; rocks of every size drift there and now
// and then one is hurled into another (openingRocks.js). With reduced motion it all holds still.

import { BIOMES } from '../../data/biomes.js';
import { IS_DEV } from '../../core/env.js';
import { BiomeController } from '../render3d/biomes3d.js';
import { MAP_SEED } from '../render3d/enemyMirror.js';
import { createRockViews } from '../render3d/enemies/rocks.js';
import { createOpeningRocks } from './openingRocks.js';
import { FieldBackdrop } from '../render3d/fieldBackdrop.js';
import { ringPoint } from '../render3d/ring/ringShape.js';
import { useHullEnvironment } from '../render3d/hullModel.js';
import { ImpactKick } from '../render3d/impactPass.js';
import { QUALITY_PRESETS } from '../../core/qualityPresets.js';
import {
  BLOOM,
  applyQualityToChain,
  buildPostChain,
  buildSceneLights,
  buildSkies,
  sizeChain,
  watchContextRestore,
} from '../render3d/renderSetup.js';
import { CAMERA_FAR, SpaceField } from '../render3d/spaceField.js';

const DEG = Math.PI / 180;

// The shots, one per direction (proposta 17/11). `biome`: whose sky, haze
// and lights (src/data/biomes.js); `aim`: a point by the Ring [s along the
// arc from the break, r out from its centre line, y up from the deck];
// `az`/`el`/`d`: the camera about it (degrees round from outside the Ring,
// degrees up, units away); `fov` degrees; `keyFrom`: the key light from the
// camera's [right, up, back] (else the field's fixed key); `drift`: the slow
// swing (degrees of az and el, share of d) over `period` seconds; `field`:
// the rocks' box, `near`..`far` units ahead of the camera, how many drift
// there and their size (openingRocks.js).
const CAMERA_KEY = [-0.6, 0.6, 0.5];
export const SHOTS = {
  // The Ring sweeping overhead down to its break, beside the title.
  anel: {
    biome: 0,
    aim: [0, 0, 170],
    az: -50,
    el: 24,
    d: 560,
    fov: 40,
    keyFrom: CAMERA_KEY,
    drift: { az: 4, el: 1.5, d: 0.04, period: 80 },
    field: { near: 180, far: 700, count: 7 },
  },
  // Low over the deck, the Ring running away into the dark.
  estrada: {
    biome: 0,
    aim: [240, 0, -10],
    az: 75,
    el: 22,
    d: 900,
    fov: 34,
    keyFrom: CAMERA_KEY,
    drift: { az: 3, el: 1.5, d: 0.04, period: 80 },
    field: { near: 120, far: 520, count: 6 },
  },
  // The field from above, as the player sees it, the Ring far below.
  campo: {
    biome: 0,
    aim: [300, 0, 0],
    az: 0,
    el: 70,
    d: 1100,
    fov: 38,
    drift: { az: 10, el: 2, d: 0.03, period: 90 },
    field: { near: 600, far: 1050, count: 10, scale: 1.5 },
  },
};

/** `?abertura=anel|estrada|campo` holds one shot (dev captures). */
export function openingShotFromUrl() {
  if (!IS_DEV) return null;
  return new URLSearchParams(window.location.search).get('abertura');
}

/**
 * The scene for the menu (its THREE, renderer, scene, camera), whose own
 * scene (the hull preview) draws over it; `random` a seeded () => [0, 1).
 * One of SHOTS, drawn each time the game opens (the owner, 17/11: "vamos
 * sempre sortear qq um dos 3"), or `shotName`. A generator: each `yield`
 * a place the loading screen may repaint (MenuBackgroundSystem.preloadAssets
 * steps it, seeded); returns the scene.
 */
export function* createOpeningSceneSteps(menu, random, shotName = null) {
  const { THREE, renderer, scene: overlayScene, camera: overlayCamera } = menu;
  // Three draws its UUIDs from Math.random: new rocks and the Ring's levels
  // of detail are built from the menu's seeded stream.
  const seeded = (fn) => menu.withSeededMathRandom(fn);
  const names = Object.keys(SHOTS);
  const name = SHOTS[shotName]
    ? shotName
    : names[Math.floor(random() * names.length)];
  const shot = SHOTS[name];
  const world = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(shot.fov, 16 / 9, 5, CAMERA_FAR);

  // The game's lights and reflection skies; the hull's sky dresses the menu's
  // hull (MenuHullPreview.skyMaterials), as the game's dresses its own.
  const { key, keyDir, fill, hemi } = buildSceneLights(THREE, world);
  const skies = buildSkies(THREE, renderer);
  world.environment = skies.scene;
  const hullMaterials = menu.hullPreview.skyMaterials;
  useHullEnvironment(hullMaterials, skies.hull);

  // No sector's place shows here: none is built.
  const backdrop = new FieldBackdrop(THREE, world, { places: false });
  const ring = backdrop.ring;
  ring.follow = 0;
  // The broken Ring only: the intact one belongs to the deepest place.
  backdrop.structures.group.visible = false;
  yield;
  const space = new SpaceField(THREE, world);
  watchContextRestore(THREE, renderer, world, space, hullMaterials, seeded);

  // The game's post chain, the hull drawn over the world in its scene target,
  // sized and switched as the game's (applyQuality, resize). The impact pass
  // lays the game's grain and vignette where the preset has them
  // (ImpactKick.apply); it never kicks here.
  const size = renderer.getDrawingBufferSize(new THREE.Vector2());
  const chain = buildPostChain(THREE, renderer, {
    scene: world,
    camera,
    width: size.x,
    height: size.y,
    overlay: { scene: overlayScene, camera: overlayCamera },
  });
  const { composer, bloomPass, impactPass } = chain;
  const impact = new ImpactKick();

  const biomes = new BiomeController(THREE, {
    key,
    fill,
    hemi,
    hemiBase: hemi.intensity,
    bloomPass,
    bloomBase: BLOOM.strength,
    backdrop,
    space,
  });
  const biome = BIOMES[shot.biome] ?? BIOMES[0];
  const look = { from: biome, to: biome, mix: 1 };
  biomes.update(look, 0);
  // What applyQualityToChain and sizeChain read and write.
  const view = { ...chain, biomes, width: size.x, height: size.y };

  // The rocks: the game's instanced rock views, posed in front of the shot.
  const kit = {
    THREE,
    scene: world,
    mapSeed: MAP_SEED,
    quality: { surfaceMaps: true },
    seeded: (build) => build(),
  };
  yield;
  const rockViews = createRockViews(kit);
  // A new rock names its mesh from Math.random: its making alone is seeded
  // (the frames that make none enter no swap).
  const makeRock = rockViews.createRock;
  rockViews.createRock = () => seeded(makeRock);
  yield;

  const aim = new THREE.Vector3();
  const axis = new THREE.Vector3();
  const local = new THREE.Vector3();
  const pose = (az, el, d) => {
    const [s, r, y] = shot.aim;
    const [ax, , az0] = ringPoint(s, r, y);
    const phi = Math.atan2(az0, ax);
    const out = [Math.cos(phi), Math.sin(phi)];
    const along = [Math.sin(phi), -Math.cos(phi)];
    const flat = d * Math.cos(el * DEG);
    local.set(
      ax + flat * (Math.cos(az * DEG) * out[0] + Math.sin(az * DEG) * along[0]),
      y + d * Math.sin(el * DEG),
      az0 + flat * (Math.cos(az * DEG) * out[1] + Math.sin(az * DEG) * along[1])
    );
    ring.object.updateMatrixWorld(true);
    aim.set(ax, y, az0);
    ring.object.localToWorld(aim);
    camera.position.copy(ring.object.localToWorld(local));
    camera.up.set(0, 1, 0);
    camera.lookAt(aim);
    camera.updateMatrixWorld();
  };

  // The rocks' box hangs in the held shot, so the drift parallaxes it.
  pose(shot.az, shot.el, shot.d);
  camera.aspect = size.x / size.y;
  camera.updateProjectionMatrix();
  const rocks = createOpeningRocks({
    THREE,
    world,
    frame: camera.matrixWorld,
    fov: shot.fov,
    aspect: camera.aspect,
    field: shot.field,
    rockViews,
    random,
    debris: backdrop.debris,
  });
  const shake = new THREE.Vector3();

  let time = 0;
  let overlayHidden = false;
  let drawn = false;
  return {
    name,
    // Its rocks, for captures (rocks.burstAt).
    rocks,
    world,
    camera,
    composer,
    // A quality preset and the Graphics settings (renderSetup.js
    // readGraphics) on the chain, the nebula's layers and the rocks' surface
    // maps, as Renderer3D.applyQuality puts them on the game's.
    applyQuality(preset, graphics) {
      applyQualityToChain(view, preset, graphics);
      biomes.update(look, 0);
      space.setLayers(preset.spaceLayers);
      if (kit.quality.surfaceMaps !== preset.surfaceMaps) {
        kit.quality.surfaceMaps = preset.surfaceMaps;
        rockViews.refreshSurfaceMaps();
      }
    },
    // The canvas at `width` × `height` drawing-buffer pixels of the device's
    // ratio `dpr`, the chain at the preset's cap (renderSetup.js sizeChain).
    resize(width, height, preset, dpr) {
      sizeChain(view, renderer, width, height, preset, dpr);
      camera.aspect = width / Math.max(1, height);
      camera.updateProjectionMatrix();
    },
    // While the menu is stopped (in play) the canvas and its big targets
    // shrink to 1x1 and the nebula's baked maps go; resize() brings the
    // targets back and the first frame drawn bakes the maps again, with no
    // object rebuilt.
    release() {
      sizeChain(view, renderer, 1, 1, QUALITY_PRESETS.low, 1);
      space.releaseBakes();
    },
    update(dt, still) {
      // Only the hull stays of the menu's own scene (its belt never spawns).
      if (!overlayHidden) {
        overlayHidden = true;
        overlayScene.children.forEach((child) => {
          if (child !== overlayCamera && !child.isLight) child.visible = false;
        });
      }
      if (!still) time += dt;
      const { az, el, d, period } = shot.drift;
      const k = (2 * Math.PI * time) / period;
      pose(
        shot.az + az * Math.sin(k),
        shot.el + el * Math.sin(k * 0.7 + 1),
        shot.d * (1 + d * Math.sin(k * 0.5))
      );
      key.target.position.copy(aim);
      key.target.updateMatrixWorld();
      if (shot.keyFrom) {
        // From the camera's side, as the game lights the Ring's own shots
        // (bootstrap/ringScene.js): the forms model from any view.
        const [x, y, z] = shot.keyFrom;
        key.position
          .set(0, 0, 0)
          .addScaledVector(axis.setFromMatrixColumn(camera.matrixWorld, 0), x)
          .addScaledVector(axis.setFromMatrixColumn(camera.matrixWorld, 1), y)
          .addScaledVector(axis.setFromMatrixColumn(camera.matrixWorld, 2), z)
          .setLength(1000)
          .add(aim);
      } else {
        key.position.copy(keyDir).multiplyScalar(1000).add(aim);
      }
      const { height } = view;
      const pointScale = height / (2 * Math.tan((camera.fov * DEG) / 2));
      rocks.update(dt, time, still, pointScale);
      // A hard hit shakes the camera a little.
      const amount = rocks.shake.amount;
      if (amount > 0.01) {
        shake.set(Math.sin(time * 61), Math.sin(time * 47 + 1), 0);
        shake.multiplyScalar(amount).applyQuaternion(camera.quaternion);
        camera.position.add(shake);
        camera.updateMatrixWorld();
      }
      space.update(400, 300, still ? 0 : dt, {
        ship: null,
        shipLight: 0,
        pointScale,
        pixel: height / 900,
      });
    },
    // The first frame makes what three makes lazily (seeded, its names from
    // Math.random); the next ones make nothing.
    render() {
      impact.apply(impactPass, view.width, view.height, false, view.grain);
      renderer.info.reset();
      if (drawn) {
        composer.render();
        return;
      }
      drawn = true;
      seeded(() => composer.render());
    },
  };
}
