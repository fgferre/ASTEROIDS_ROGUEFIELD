// src/modules/menu/openingScene.js
//
// The opening scene behind the title (proposta 17/11): the place the pilot
// arrives at, a stage of the game's own world (render3d/sceneSetup.js
// setupWorldSteps, shared with a run: its space, the broken Ring, its rocks
// with the light inside, its lights, skies and biome look), drawn by the
// game's renderer through its one post chain (Renderer3D.renderStage) with
// the menu's own scene (the hull preview) over it. Of its own it has only
// its camera and shots, its rocks' choreography (openingRocks.js, posing
// the world's rock views) and what it sets of the world while on screen
// (enter/leave: Renderer3D.enterStage). Each time the game opens it draws
// one of three shots, and the camera drifts slowly about it; rocks of every
// size drift there and now and then one is hurled into another. With
// reduced motion it all holds still.

import { BIOMES } from '../../data/biomes.js';
import { IS_DEV } from '../../core/env.js';
import { FOG_FADE_SECONDS } from '../render3d/enemyMirror.js';
import { createOpeningRocks } from './openingRocks.js';
import { RING, ringPoint } from '../render3d/ring/ringShape.js';
import { wearSkies } from '../render3d/renderSetup.js';
import { KEY_SHADOW } from '../render3d/sceneSetup.js';
import { CAMERA_FAR } from '../render3d/spaceField.js';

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
 * The opening, a stage of the shared world `t` (Renderer3D.worldSteps: its
 * THREE, scene, lights, backdrop, space, biomes, flash lights and rock
 * views), for `menu` (its seeded swap, its own scene and camera, whose hull
 * preview draws over it); `random` a seeded () => [0, 1).
 * One of SHOTS, drawn each time the game opens (the owner, 17/11: "vamos
 * sempre sortear qq um dos 3"), or `shotName`. A generator: each `yield`
 * a place the loading screen may repaint (MenuBackgroundSystem.preloadAssets
 * steps it, seeded); returns the stage's parts.
 */
export function* createOpeningSceneSteps(t, menu, random, shotName = null) {
  const { THREE, scene, key, keyDir, backdrop, biomes, rockViews } = t;
  const { scene: overlayScene, camera: overlayCamera } = menu;
  // Three draws its UUIDs from Math.random: the rocks made later are made
  // in the menu's seeded stream.
  const seeded = (fn) => menu.withSeededMathRandom(fn);
  const names = Object.keys(SHOTS);
  const name = SHOTS[shotName]
    ? shotName
    : names[Math.floor(random() * names.length)];
  const shot = SHOTS[name];
  const camera = new THREE.PerspectiveCamera(shot.fov, 16 / 9, 5, CAMERA_FAR);
  const ring = backdrop.ring;

  // The menu's hull wears the hull's sky, as the ship does.
  wearSkies(t, {
    scene,
    hullMaterials: menu.hullPreview.skyMaterials,
    space: t.space,
  });

  const biome = BIOMES[shot.biome] ?? BIOMES[0];
  const look = { from: biome, to: biome, mix: 1 };
  // the far fragments stand where this look puts them (openingRocks.js)
  biomes.update(look, 0);
  yield;

  const aim = new THREE.Vector3();
  const axis = new THREE.Vector3();
  const local = new THREE.Vector3();
  // The camera about the shot's point by the Ring, held still (no follow).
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
    // where the Ring is drawn with no follow (ring/brokenRing.js update)
    ring.object.position.fromArray(RING.centre).add(ring.offset);
    ring.object.updateMatrixWorld(true);
    aim.set(ax, y, az0);
    ring.object.localToWorld(aim);
    camera.position.copy(ring.object.localToWorld(local));
    camera.up.set(0, 1, 0);
    camera.lookAt(aim);
    camera.updateMatrixWorld();
  };

  // What the opening sets of the world while on screen, and gives back.
  const kept = {
    follow: 0,
    offset: new THREE.Vector3(),
    turn: new THREE.Euler(),
    size: new THREE.Vector3(),
    debris: true,
    key: new THREE.Vector3(),
    target: new THREE.Vector3(),
    box: [0, 0, 0, 0],
  };
  const shadow = key.shadow.camera;
  const enter = () => {
    kept.follow = ring.follow;
    kept.offset.copy(ring.offset);
    kept.turn.copy(ring.object.rotation);
    kept.size.copy(ring.object.scale);
    kept.debris = backdrop.debris.visible;
    kept.key.copy(key.position);
    kept.target.copy(key.target.position);
    kept.box = [shadow.left, shadow.right, shadow.top, shadow.bottom];
    // the Ring holds still under the shot, at its place in the field (a
    // run's follows its camera; the story and the journey pose it their way)
    ring.follow = 0;
    ring.offset.set(0, 0, 0);
    ring.object.rotation.set(-RING.tilt, 0, 0);
    ring.object.scale.setScalar(1);
    // its far fragments are drawn as rocks (openingRocks.js)
    backdrop.debris.visible = false;
    // no Dense Fog left over from a run
    rockViews.updateFog(FOG_FADE_SECONDS, false, 0, 0);
  };
  const leave = () => {
    ring.follow = kept.follow;
    ring.offset.copy(kept.offset);
    ring.object.rotation.copy(kept.turn);
    ring.object.scale.copy(kept.size);
    backdrop.debris.visible = kept.debris;
    key.position.copy(kept.key);
    key.target.position.copy(kept.target);
    key.target.updateMatrixWorld();
    [shadow.left, shadow.right, shadow.top, shadow.bottom] = kept.box;
    shadow.updateProjectionMatrix();
  };

  // The rocks' box hangs in the held shot, so the drift parallaxes it.
  pose(shot.az, shot.el, shot.d);
  camera.aspect = t.canvas.width / Math.max(1, t.canvas.height);
  camera.updateProjectionMatrix();
  const rocks = createOpeningRocks({
    THREE,
    scene,
    frame: camera.matrixWorld,
    fov: shot.fov,
    aspect: camera.aspect,
    field: shot.field,
    rockViews,
    flashes: t.flashes,
    random,
    seeded,
    farShare: backdrop.debrisShare,
  });
  const shake = new THREE.Vector3();
  // the shadow box's centre: mid-box, ahead of the held shot
  const middle = new THREE.Vector3(
    0,
    0,
    -(shot.field.near + shot.field.far) / 2
  ).applyMatrix4(camera.matrixWorld);
  const halfBox =
    Math.tan((shot.fov * DEG) / 2) *
    shot.field.far *
    Math.max(1, camera.aspect);

  let time = 0;
  let overlayHidden = false;
  return {
    name,
    // Its rocks, for captures (rocks.burstAt).
    rocks,
    camera,
    // its own things in the world, shown only while it is on screen
    props: [rocks.effects],
    enter,
    leave,
    // `height`: the chain's drawing pixels, `aspect` the canvas's shape
    // (Renderer3D.renderStage).
    update(dt, still, height, aspect) {
      if (camera.aspect !== aspect) {
        camera.aspect = aspect;
        camera.updateProjectionMatrix();
      }
      biomes.update(look, 0);
      // The broken Ring only: the intact one belongs to the deepest place.
      backdrop.structures.group.visible = false;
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
      if (shot.keyFrom) {
        // From the camera's side, as the game lights the Ring's own shots
        // (bootstrap/ringScene.js): the forms model from any view.
        const [x, y, z] = shot.keyFrom;
        local
          .set(0, 0, 0)
          .addScaledVector(axis.setFromMatrixColumn(camera.matrixWorld, 0), x)
          .addScaledVector(axis.setFromMatrixColumn(camera.matrixWorld, 1), y)
          .addScaledVector(axis.setFromMatrixColumn(camera.matrixWorld, 2), z)
          .normalize();
      } else {
        local.copy(keyDir);
      }
      // The key's shadow box over the rocks' box, as the game's frames its
      // field (cameraRig.js aimKeyShadow).
      key.target.position.copy(middle);
      key.target.updateMatrixWorld();
      key.position.copy(local).multiplyScalar(KEY_SHADOW.distance).add(middle);
      if (shadow.right !== halfBox) {
        shadow.left = -halfBox;
        shadow.right = halfBox;
        shadow.top = halfBox;
        shadow.bottom = -halfBox;
        shadow.updateProjectionMatrix();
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
      t.space.update(400, 300, still ? 0 : dt, {
        ship: null,
        shipLight: 0,
        pointScale,
        pixel: height / 900,
      });
    },
  };
}
