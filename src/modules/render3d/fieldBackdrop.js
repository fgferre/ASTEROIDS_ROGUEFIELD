// The Field's distant structures (docs/NORTE.md §2 "Fundo com volume"): the
// broken Ring as a lit megastructure far below for scale, the intact Ring of
// Warden's Reach, and dark fragments drifting below the field — 3D shapes at
// real depth in front of the space behind them (spaceField.js). Each biome
// (src/data/biomes.js) decides through setLook() how many far fragments
// drift below, how much of the intact Ring shows and the haze the broken
// Ring sits in; a sector's place sets its own scenery there instead
// (places/placeSets.js).

import { createAsteroidGeometry, createSeededRandom } from './asteroidMesh.js';
import { colorOf } from './batches.js';
import { mergeStatic } from './mergeStatic.js';
import { PlaceSets } from './places/placeSets.js';
import { BrokenRing } from './ring/brokenRing.js';
import { RING_LOOK } from './ring/ringShape.js';

const DEBRIS_COUNT = 48;
// The far fragments wear the game's own rock shape (asteroidMesh.js): this
// seed's lump at detail 1, 80 faces, enough to read as rock at a few pixels.
const DEBRIS_SEED = 7;
const DEBRIS_COLOR = '#16130f';
const STRUCTURE_COLOR = '#07050f';
const STRUCTURE_EDGE = '#8070ff';
const STRUCTURE_EDGE_ALPHA = 0.35;
// The victory epilogue's "wake" (setWake): the broken Ring lights up along
// its arc (ring/ringMaterial.js), the intact structures from their dark
// silhouettes to this.
const STRUCTURE_WAKE_COLOR = '#2c2470';
// What a backdrop built without places reads in their stead: none shows.
const NO_PLACE = { hidesRing: 0, hidesStructures: 0, sleeps: 0 };

// The intact Ring of Warden's Reach: two thick arcs and the beams between
// them, far below, as dark silhouettes with a faint lit edge.
function ringStructures(THREE) {
  const group = new THREE.Group();
  const dark = new THREE.MeshBasicMaterial({
    color: colorOf(THREE, STRUCTURE_COLOR),
    transparent: true,
    opacity: 0,
    depthWrite: false,
  });
  const edge = new THREE.MeshBasicMaterial({
    color: colorOf(THREE, STRUCTURE_EDGE),
    transparent: true,
    opacity: 0,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const center = { x: 1500, z: 1100 };
  const arc = Math.PI * 0.75;
  const start = Math.PI * 0.62;
  [
    { radius: 1500, tube: 46 },
    { radius: 2050, tube: 64 },
  ].forEach(({ radius, tube }) => {
    const band = new THREE.Mesh(
      new THREE.TorusGeometry(radius, tube, 4, 120, arc),
      dark
    );
    const rim = new THREE.Mesh(
      new THREE.TorusGeometry(radius - tube, 3, 4, 120, arc),
      edge
    );
    // None of these writes depth: only the order they draw in layers them.
    // Each arc sorts at the centre of its circle (its bounding sphere is the
    // whole circle's), and the beams with them, so all tie and draw in the
    // order they were made: an edge over its band, the beams over both (the
    // outer edge runs through them). Three's own sphere sits mid-arc, and a
    // band drawn over its edge halved the violet line.
    [band, rim].forEach((mesh) => {
      mesh.geometry.boundingSphere = new THREE.Sphere(
        new THREE.Vector3(),
        radius + tube
      );
      mesh.rotation.x = -Math.PI / 2;
      mesh.rotation.z = start;
      mesh.position.set(center.x, 0, center.z);
      group.add(mesh);
    });
  });
  // Beams joining the arcs, every few degrees: one mesh at the circle's
  // centre, sorting there with the arcs.
  const mid = 1775;
  const beams = new THREE.Mesh(
    mergeStatic(
      THREE,
      Array.from({ length: 7 }, (_, i) => {
        const angle = start + (arc * (i + 0.5)) / 7;
        return {
          geometry: new THREE.BoxGeometry(560, 24, 30),
          position: [Math.cos(angle) * mid, 0, -Math.sin(angle) * mid],
          rotationY: angle,
        };
      })
    ),
    dark
  );
  beams.geometry.boundingSphere = new THREE.Sphere(
    new THREE.Vector3(),
    mid + 300
  );
  beams.position.set(center.x, 0, center.z);
  group.add(beams);
  group.position.y = -1080;
  group.traverse((child) => {
    child.renderOrder = -10;
  });
  return { group, dark, edge };
}

// The far fragments' rock, centred and of radius 1 like the sizes they take.
function debrisShape(THREE) {
  const geometry = createAsteroidGeometry(THREE, DEBRIS_SEED, { detail: 1 });
  geometry.computeBoundingBox();
  const middle = geometry.boundingBox.getCenter(new THREE.Vector3());
  geometry.translate(-middle.x, -middle.y, -middle.z);
  geometry.computeBoundingSphere();
  const k = 1 / geometry.boundingSphere.radius;
  geometry.scale(k, k, k);
  return geometry;
}

export class FieldBackdrop {
  /**
   * `places: false` takes no place sets yet (addPlaces): the world the
   * menu's opening shares with a run is built before the menu shows
   * (sceneSetup.js setupWorldSteps), the places are the run's; until then
   * none shows.
   */
  constructor(THREE, scene, { places = true } = {}) {
    this.THREE = THREE;
    const random = createSeededRandom(4242.5);

    // The broken Ring far below, its break inside the field's view.
    this.ring = new BrokenRing(THREE);
    scene.add(this.ring.object);

    this.places = null;
    if (places) this.addPlaces(scene);

    this.structures = ringStructures(THREE);
    scene.add(this.structures.group);
    this.structureColor = colorOf(THREE, STRUCTURE_COLOR);
    this.structureWakeColor = colorOf(THREE, STRUCTURE_WAKE_COLOR);
    this.structureShare = 0;
    this.wake = 0;

    // Far fragments drifting well below the field, dark and barely lit;
    // the biome's `debris` share decides how many show.
    this.debris = new THREE.InstancedMesh(
      debrisShape(THREE),
      new THREE.MeshStandardMaterial({
        color: colorOf(THREE, DEBRIS_COLOR),
        roughness: 1,
        metalness: 0,
        flatShading: true,
      }),
      DEBRIS_COUNT
    );
    // Never culled: they grow in and out with each place and drift, and three
    // culls an instanced mesh by one sphere round its instances worked out
    // once; the far ones went missing at the edge of the ending's views.
    this.debris.frustumCulled = false;
    this.debrisState = [];
    for (let i = 0; i < DEBRIS_COUNT; i += 1) {
      const depth = 520 + random() * 520;
      this.debrisState.push({
        position: new THREE.Vector3(
          (random() - 0.5) * 2200,
          -depth,
          (random() - 0.5) * 1700
        ),
        rotation: new THREE.Quaternion().setFromEuler(
          new THREE.Euler(random() * 6, random() * 6, random() * 6)
        ),
        scale: new THREE.Vector3(
          1,
          0.5 + random() * 0.6,
          0.7 + random() * 0.6
        ).multiplyScalar(7 + random() * 18),
      });
    }
    this.debrisMatrix = new THREE.Matrix4();
    this.debrisScale = new THREE.Vector3();
    scene.add(this.debris);
  }

  /**
   * The sectors' places (places/placeSets.js), in the Ring's haze, into
   * `scene`, each built when a moment may show it (PlaceSets.keep, need);
   * the next look shows the one it names once it is.
   */
  addPlaces(scene) {
    this.places = new PlaceSets(
      this.THREE,
      scene,
      this.ring.uniforms.uHaze.value
    );
  }

  /** A biome look from BiomeController. */
  setLook(look) {
    this.structureShare = look.structures;
    this.places?.setLook(look);
    this.applyStructures();
    // The haze the broken Ring sits in: the biome's sky and its clouds.
    this.ring.uniforms.uHaze.value
      .copy(look.hazeColor)
      .multiplyScalar(look.hazeDensity * RING_LOOK.hazeGain)
      .add(look.sky0);

    // Fragments past the share shrink away one by one.
    const shown = look.debris * DEBRIS_COUNT;
    for (let i = 0; i < DEBRIS_COUNT; i += 1) {
      const d = this.debrisState[i];
      const k = Math.max(0, Math.min(1, shown - i));
      this.debrisScale.copy(d.scale).multiplyScalar(k);
      this.debrisMatrix.compose(d.position, d.rotation, this.debrisScale);
      this.debris.setMatrixAt(i, this.debrisMatrix);
    }
    this.debris.instanceMatrix.needsUpdate = true;
  }

  /**
   * The epilogue's wake, 0 to 1: the place's set answers its boss's fall,
   * and the Ring lights along its arc where it wakes (applyStructures).
   */
  setWake(wake) {
    if (wake === this.wake) return;
    this.wake = wake;
    if (this.places) this.places.wake = wake;
    this.applyStructures();
  }

  /** The journey's arrival at the place's set (places/placeSets.js). */
  setArrival(arrival) {
    this.places?.setArrival(arrival);
    this.applyStructures();
  }

  // The biome's share of the intact Ring, raised to full while it wakes;
  // a place's set stands instead of it (and of the broken Ring, unless the
  // set keeps it, which fades out as the set fades in), except in the wake.
  // The Ring wakes only where the story has it wake: not in a place whose
  // set sleeps through the win (places/index.js `wakes`).
  applyStructures() {
    const { group, dark, edge } = this.structures;
    const { hidesRing, hidesStructures, sleeps } = this.places ?? NO_PLACE;
    const wake = this.wake * (1 - Math.min(1, sleeps));
    this.ring.uniforms.uWake.value = wake;
    dark.color.copy(this.structureColor).lerp(this.structureWakeColor, wake);
    const ring = 1 - Math.min(1, hidesRing * (1 - wake));
    this.ring.object.visible = ring > 0.001;
    this.ring.material.opacity = ring;
    this.ring.material.transparent = ring < 0.999;
    const share = Math.max(this.structureShare * (1 - hidesStructures), wake);
    group.visible = share > 0.001;
    dark.opacity = share;
    edge.opacity =
      share * (STRUCTURE_EDGE_ALPHA + (1 - STRUCTURE_EDGE_ALPHA) * wake);
  }
}
