import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ObjectPool } from '../../../src/core/ObjectPool.js';
import { defaultHull } from '../../../src/data/shipModels.js';
import PlayerSystem from '../../../src/modules/PlayerSystem.js';
import {
  fieldX,
  fieldY,
  sceneX,
  sceneZ,
} from '../../../src/modules/render3d/batches.js';
import { EnemyMirror } from '../../../src/modules/render3d/enemyMirror.js';
import {
  HeartTokens,
  OrbCrystals,
} from '../../../src/modules/render3d/fieldTokens.js';
import { PickupMirror } from '../../../src/modules/render3d/pickupMirror.js';
import { PlayerMirror } from '../../../src/modules/render3d/playerMirror.js';
import Renderer3D from '../../../src/modules/render3d/Renderer3D.js';
import THREE from '../../../src/modules/render3d/three.js';
import { createEventBusMock } from '../../__helpers__/mocks.js';
import { createCanvasDocumentStub } from '../../__helpers__/stubs.js';

// PLAN.md section 2: the renderer reads the simulation and never writes into
// it, not even for the length of a draw.

// Stands in for any part of the scene the test does not look at: every
// property, call and number on it is itself (0 as a number).
function inert() {
  const proxy = new Proxy(function () {}, {
    get: (target, key) => {
      if (key === Symbol.toPrimitive) return () => 0;
      if (key === Symbol.iterator) return [][Symbol.iterator];
      if (key === 'then') return undefined;
      return proxy;
    },
    apply: () => proxy,
    construct: () => proxy,
  });
  return proxy;
}

// `parts`, and inert where it has none.
function orInert(parts) {
  const rest = inert();
  return new Proxy(parts, {
    get: (target, key) => (key in target ? target[key] : rest),
  });
}

// A body whose every write throws.
function sealed(body, name) {
  return new Proxy(body, {
    set(target, key) {
      throw new Error(`the draw wrote ${String(key)} into ${name}`);
    },
  });
}

// A renderer whose scene is a real enemy mirror, real orb, heart and pickup
// batches, the shots' batch as a record of what it was handed, and inert
// everything else.
function mirrorRenderer(enemies = []) {
  const renderer = new Renderer3D();
  const scene = new THREE.Scene();
  const up = new THREE.Vector3(0, 1, 0);
  const shots = [];
  const parts = {
    THREE,
    scene,
    camera: new THREE.PerspectiveCamera(20, 4 / 3, 10, 5000),
    enemies: new EnemyMirror(THREE, scene, (fn) => fn()),
    orbCrystals: new OrbCrystals(THREE, scene, up),
    heartTokens: new HeartTokens(THREE, scene, up),
    pickups: new PickupMirror(THREE, scene),
    player: new PlayerMirror(THREE, scene, (fn) => fn()),
    lances: { begin() {}, end() {}, push: (x, y) => shots.push([x, y]) },
    shots,
    // the world is the game's (sceneSetup.js setStage)
    onStage: null,
  };
  renderer.three = orInert(parts);
  renderer.cachedEnemies = { getActiveEnemies: () => enemies };
  return renderer;
}

// Where instance `i` of an InstanceBatch stands, in field coordinates.
function drawnAt(batch, i = 0) {
  const matrix = new THREE.Matrix4();
  batch.mesh.getMatrixAt(i, matrix);
  const at = new THREE.Vector3().setFromMatrixPosition(matrix);
  return { x: fieldX(at.x), y: fieldY(at.z) };
}

// A flak shot at (x, y), as Projectiles.js leaves one.
const shot = (x, y) => ({
  x,
  y,
  vx: 1,
  vy: 0,
  kind: 'flak',
  colors: { tracer: '#ff8800', core: '#ffffff', burst: '#ffffff' },
  trail: [],
});

// The shots in flight, as CombatSystem holds them; the weapons name the
// ship their beams, blades and aura sit on.
const combatOf = (bullets, enemyBullets, player = null) =>
  orInert({
    projectiles: { bullets, enemyBullets },
    weapons: orInert({ player: () => player }),
  });

// The ship at (400, 300) heading 0, seen by the renderer sealed, its
// position too; the live ones are what the simulation moves.
function sealedShip() {
  const live = new PlayerSystem({
    eventBus: createEventBusMock(),
    input: { takeStepFrame: () => ({}) },
  });
  live.setHull(defaultHull);
  Object.assign(live.position, { x: 400, y: 300 });
  live.angle = 0;
  const position = live.position;
  live.position = sealed(position, "the ship's position");
  return { live, position, seen: sealed(live, 'the ship') };
}

// Steps `live` from (100, 200) to (140, 160), the renderer seeing it sealed
// in `list`, and draws halfway: (120, 180).
function drawHalfway(renderer, live, list) {
  Object.assign(live, { x: 100, y: 200 });
  list.push(sealed(live, 'the body'));
  renderer.snapshot();
  Object.assign(live, { x: 140, y: 160 });
  renderer.snapshot();
  expect(() => renderer.render(0.5)).not.toThrow();
  expect(live).toMatchObject({ x: 140, y: 160 });
}

describe('Renderer3D draws without writing into the simulation', () => {
  it('draws enemies between the last two steps, writing nothing into them', () => {
    const live = [
      { id: 'a', type: 'drone', x: 100, y: 200, rotation: 0, radius: 12 },
      { id: 'b', type: 'hunter', x: 300, y: 300, rotation: 1, radius: 12 },
    ];
    live.forEach((e) => (e.getHitFlash = () => 0));
    // the simulation moves the bodies; the renderer only sees them sealed
    const renderer = mirrorRenderer(live.map((e) => sealed(e, e.id)));
    renderer.snapshot();
    Object.assign(live[0], { x: 140, y: 160, rotation: 0.8 });
    live[1].x = 320;
    renderer.snapshot();

    expect(() => renderer.render(0.5)).not.toThrow();
    // drawn halfway, not at the live place
    const { views } = renderer.three.enemies;
    const a = views.get('a').object;
    expect(a.position.x).toBeCloseTo(sceneX(120), 9);
    expect(a.position.z).toBeCloseTo(sceneZ(180), 9);
    expect(a.rotation.y).toBeCloseTo(-0.4, 9);
    expect(views.get('b').object.position.x).toBeCloseTo(sceneX(310), 9);
    expect(live[0]).toMatchObject({ x: 140, y: 160, rotation: 0.8 });
  });

  it('draws player bullets without writing into them', () => {
    const renderer = mirrorRenderer();
    const bullets = [];
    renderer.cachedCombat = combatOf(bullets, []);
    drawHalfway(renderer, shot(0, 0), bullets);
    expect(renderer.three.shots[0]).toEqual([120, 180]);
  });

  it('draws enemy bullets without writing into them', () => {
    const renderer = mirrorRenderer();
    const enemyBullets = [];
    renderer.cachedCombat = combatOf([], enemyBullets);
    drawHalfway(renderer, { vx: 1, vy: 0, radius: 4 }, enemyBullets);
    expect(renderer.three.shots[0]).toEqual([120, 180]);
  });

  it('draws pickups without writing into them', () => {
    const renderer = mirrorRenderer();
    const pickups = [];
    renderer.cachedPickups = { pickups, getActivePickups: () => [] };
    const pickup = { kind: 'magnet', radius: 12, age: 1, lifetime: 18 };
    drawHalfway(renderer, { ...pickup, color: '#44ccff' }, pickups);
    const { body } = renderer.three.pickups.kinds.magnet;
    expect(drawnAt(body).x).toBeCloseTo(120, 9);
    expect(drawnAt(body).y).toBeCloseTo(180, 9);
  });

  it('draws XP orbs without writing into them', () => {
    const renderer = mirrorRenderer();
    const xpOrbs = [];
    renderer.cachedXPOrbs = { xpOrbs };
    drawHalfway(renderer, { vx: 0, vy: 0, class: 'blue', age: 1 }, xpOrbs);
    const at = drawnAt(renderer.three.orbCrystals);
    expect(at.x).toBeCloseTo(120, 9);
    expect(at.y).toBeCloseTo(180, 9);
  });

  it('draws hearts without writing into them', () => {
    const renderer = mirrorRenderer();
    const hearts = [];
    renderer.cachedHealthHearts = { hearts };
    const heart = { radius: 14, pulsePhase: 0, isCollected: () => false };
    drawHalfway(renderer, heart, hearts);
    const at = drawnAt(renderer.three.heartTokens);
    expect(at.x).toBeCloseTo(120, 9);
    expect(at.y).toBeCloseTo(180, 9);
  });

  it('draws a shot the pool handed out again within a step where it spawned', () => {
    const pool = new ObjectPool(
      () => shot(0, 0),
      () => {},
      1,
      1
    );
    const renderer = mirrorRenderer();
    const bullets = [pool.acquire()];
    renderer.cachedCombat = combatOf(bullets, []);
    Object.assign(bullets[0], { x: 100, y: 200 });
    renderer.snapshot();
    // it hits and goes back; the next shot of the same step takes it, 30 px
    // on: well under a teleport, yet a new life
    pool.release(bullets[0]);
    bullets[0] = pool.acquire();
    Object.assign(bullets[0], { x: 130, y: 200 });
    renderer.snapshot();
    renderer.render(0.5);
    expect(renderer.three.shots[0]).toEqual([130, 200]);
  });

  it('draws the ship and frames the camera between the last two steps, writing nothing into it', () => {
    const renderer = mirrorRenderer();
    const { live, position, seen } = sealedShip();
    renderer.cachedPlayer = seen;
    // the plain follow lands on the ship on the first frame
    renderer.camera.setMode('classic');
    renderer.snapshot();
    Object.assign(position, { x: 440, y: 260 });
    live.angle = 0.8;
    renderer.snapshot();

    expect(() => renderer.render(0.5)).not.toThrow();
    const ship = renderer.three.player.group;
    expect(ship.position.x).toBeCloseTo(sceneX(420), 9);
    expect(ship.position.z).toBeCloseTo(sceneZ(280), 9);
    expect(ship.rotation.y).toBeCloseTo(-0.4, 9);
    expect(renderer.camera.x).toBeCloseTo(420, 9);
    expect(renderer.camera.y).toBeCloseTo(280, 9);
    expect(position).toMatchObject({ x: 440, y: 260 });
    expect(live.angle).toBe(0.8);
  });

  // Every list the renderer interpolates, sealed at once: whatever a future
  // mirror writes into any of them during a draw fails here.
  it('draws a whole frame writing into no body at all', () => {
    const enemy = { id: 'a', type: 'drone', radius: 12, rotation: 0 };
    enemy.getHitFlash = () => 0;
    const bodies = [
      enemy,
      shot(0, 0),
      { vx: 1, vy: 0, radius: 4 },
      { kind: 'magnet', radius: 12, age: 1, lifetime: 18, color: '#44ccff' },
      { vx: 0, vy: 0, class: 'blue', age: 1 },
      { radius: 14, pulsePhase: 0, isCollected: () => false },
    ];
    const lists = bodies.map((body, i) => [sealed(body, `body ${String(i)}`)]);
    const [enemies, bullets, enemyBullets, pickups, xpOrbs, hearts] = lists;
    const renderer = mirrorRenderer(enemies);
    const { live, position, seen } = sealedShip();
    renderer.cachedPlayer = seen;
    renderer.cachedCombat = combatOf(bullets, enemyBullets, seen);
    renderer.cachedPickups = { pickups, getActivePickups: () => [] };
    renderer.cachedXPOrbs = { xpOrbs };
    renderer.cachedHealthHearts = { hearts };
    const move = (dx) => {
      bodies.forEach((body, i) =>
        Object.assign(body, { x: 100 + 40 * i + dx, y: 200 })
      );
      position.x = 400 + dx;
      live.angle = dx / 50;
    };
    move(0);
    renderer.snapshot();
    move(40);
    renderer.snapshot();

    expect(() => renderer.render(0.5)).not.toThrow();
    bodies.forEach((body, i) => expect(body.x).toBe(140 + 40 * i));
    expect(position).toMatchObject({ x: 440, y: 300 });
    expect(live.angle).toBe(0.8);
  });
});

beforeEach(() => {
  // the hull's livery paints in a canvas
  vi.stubGlobal('document', createCanvasDocumentStub());
});
afterEach(() => vi.unstubAllGlobals());
