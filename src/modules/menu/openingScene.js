// src/modules/menu/openingScene.js
//
// The opening scene behind the title (proposta 17/11): the place the pilot
// arrives at, built from the game's own pieces — its space (nebula, stars,
// dust: render3d/spaceField.js), the broken Ring (render3d/fieldBackdrop.js)
// and its rocks with the light inside (render3d/enemies/rocks.js) — under
// the game's lights and skies (render3d/renderSetup.js), in a world of its
// own, drawn by the game's renderer through its one post chain
// (Renderer3D.renderStage) with the menu's own scene (the hull preview) over
// it. What the menu sees of it: built, updated, its scene and camera. Each time the game opens it draws one of three shots, and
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
import {
  BLOOM,
  applyQualityToLights,
  buildSceneLights,
  wearSkies,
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
 * The scene for the menu (its THREE, its own scene and camera), whose own
 * scene (the hull preview) draws over it, on the game's `screen`
 * (Renderer3D.screen: its bloom pass and skies); `random` a seeded
 * () => [0, 1).
 * One of SHOTS, drawn each time the game opens (the owner, 17/11: "vamos
 * sempre sortear qq um dos 3"), or `shotName`. A generator: each `yield`
 * a place the loading screen may repaint (MenuBackgroundSystem.preloadAssets
 * steps it, seeded); returns the scene.
 */
export function* createOpeningSceneSteps(
  screen,
  menu,
  random,
  shotName = null
) {
  const { THREE, scene: overlayScene, camera: overlayCamera } = menu;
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

  // The game's lights; its reflection skies below (wearSkies).
  const { key, keyDir, fill, hemi } = buildSceneLights(THREE, world);

  // No sector's place shows here: none is built.
  const backdrop = new FieldBackdrop(THREE, world, { places: false });
  const ring = backdrop.ring;
  ring.follow = 0;
  // The broken Ring only: the intact one belongs to the deepest place.
  backdrop.structures.group.visible = false;
  yield;
  const space = new SpaceField(THREE, world);
  // The game's skies, the scene's on the world and the hull's on the menu's
  // hull (MenuHullPreview.skyMaterials), as the game's dresses its own.
  wearSkies(screen, {
    scene: world,
    hullMaterials: menu.hullPreview.skyMaterials,
    space,
  });

  // The chain's bloom strength while this stage is on screen.
  const biomes = new BiomeController(THREE, {
    key,
    fill,
    hemi,
    hemiBase: hemi.intensity,
    bloomPass: screen.bloomPass,
    bloomBase: BLOOM.strength,
    backdrop,
    space,
  });
  const biome = BIOMES[shot.biome] ?? BIOMES[0];
  const look = { from: biome, to: biome, mix: 1 };
  biomes.update(look, 0);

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
  camera.aspect = screen.canvas.width / Math.max(1, screen.canvas.height);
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
  return {
    name,
    // Its rocks, for captures (rocks.burstAt).
    rocks,
    world,
    camera,
    biomes,
    // A quality preset and the Graphics settings (renderSetup.js
    // readGraphics) on its lights and bloom strength, the nebula's layers
    // and the rocks' surface maps, as Renderer3D.applyQuality puts them on
    // the game's; the chain's passes are the renderer's (syncPasses).
    applyQuality(preset, graphics) {
      applyQualityToLights(biomes, preset, graphics.bloomLevel);
      biomes.update(look, 0);
      space.setLayers(preset.spaceLayers);
      if (kit.quality.surfaceMaps !== preset.surfaceMaps) {
        kit.quality.surfaceMaps = preset.surfaceMaps;
        rockViews.refreshSurfaceMaps();
      }
    },
    // While the menu is stopped (in play) the nebula's baked maps go; the
    // first frame drawn again bakes them, with no object rebuilt.
    rest() {
      space.releaseBakes();
    },
    // `height`: the chain's drawing pixels, `aspect` the canvas's shape
    // (Renderer3D.renderStage).
    update(dt, still, height, aspect) {
      if (camera.aspect !== aspect) {
        camera.aspect = aspect;
        camera.updateProjectionMatrix();
      }
      biomes.update(look, 0);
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
  };
}
