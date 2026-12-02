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
// The far fragments wear the game's own rock recipe (asteroidMesh.js), a few
// seeds picked by eye, each stretched [x, y, z] into its own kind of rock:
// long shards, a flat slab, chunky blocks, cratered lumps. One instanced
// mesh each, one draw each, all in one material; fragment i wears shape
// i mod their count, so any share of them shows every kind.
const DEBRIS_SHAPES = [
  { seed: 131.46, stretch: [1.9, 0.8, 0.9] },
  { seed: 109.55, stretch: [1, 1, 1] },
  { seed: 37.56, stretch: [1.25, 0.6, 1.1] },
  { seed: 21.91, stretch: [1.6, 1, 0.7] },
  { seed: 118.94, stretch: [1.4, 0.75, 1] },
  { seed: 162.76, stretch: [1.1, 1, 1] },
  { seed: 140.85, stretch: [1, 0.85, 1] },
];
// 320 faces a rock: craters and cuts read when the journey and the ending
// come close.
const DEBRIS_DETAIL = 3;
// How far below the field they drift, the nearest and the deepest: the
// haze below (DEBRIS_HAZE_DEPTH) leaves the near ones dark and crisp and
// pales the deep ones toward the place's haze.
const DEBRIS_NEAR = 500;
const DEBRIS_DEEP = 1600;
// The game camera's height over the field: spread and size grow with the
// sight length down to a fragment (DEBRIS_VIEW + depth), so the deep ones
// fill the wider view they sit in and are no specks.
const DEBRIS_VIEW = 1350;
const DEBRIS_COLOR = '#16130f';
// The far fragments sink into the place's haze with depth, as far mountains
// pale behind dust (Felipe, 1/12: "quanto mais longe mais névoa"): their lit
// colour goes toward the Ring's haze by 1 - exp(-length / this), the length
// of the view below the field, as a place's set does (places/kit.js). From
// the game camera, about a third on the nearest and three fifths on the
// deepest.
const DEBRIS_HAZE_DEPTH = 1200;
const DEBRIS_VERTEX = `
vec4 debrisWorld = modelMatrix * instanceMatrix * vec4(transformed, 1.0);
float debrisReach = distance(debrisWorld.xyz, cameraPosition);
float debrisBelow = clamp(-debrisWorld.y
  / max(cameraPosition.y - debrisWorld.y, 1.0), 0.0, 1.0);
vDebrisHaze = 1.0 - exp(-debrisReach * debrisBelow / ${DEBRIS_HAZE_DEPTH.toFixed(1)});`;
const DEBRIS_SURFACE = `
gl_FragColor.rgb = mix(gl_FragColor.rgb, uHaze, vDebrisHaze);`;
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

// A far fragment's rock (DEBRIS_SHAPES), centred and of radius 1 like the
// sizes they take.
function debrisShape(THREE, { seed, stretch }) {
  const geometry = createAsteroidGeometry(THREE, seed, {
    detail: DEBRIS_DETAIL,
  });
  geometry.computeBoundingBox();
  const middle = geometry.boundingBox.getCenter(new THREE.Vector3());
  geometry.translate(-middle.x, -middle.y, -middle.z);
  geometry.scale(...stretch);
  geometry.computeBoundingSphere();
  const k = 1 / geometry.boundingSphere.radius;
  geometry.scale(k, k, k);
  return geometry;
}

// `source` with its one `target` followed by `by`: a target that is not
// there (three's chunks changed) is an error, never a shader left unhazed.
function after(source, target, by) {
  if (!source.includes(target)) {
    throw new Error(`debris shader: no "${target}" to patch`);
  }
  return source.replace(target, `${target}${by}`);
}

// The far fragments' material, in the haze `uHaze` (the Ring's, one colour
// object every look updates in place, held here, never copied).
function debrisMaterial(THREE, uHaze) {
  const material = new THREE.MeshStandardMaterial({
    color: colorOf(THREE, DEBRIS_COLOR),
    roughness: 1,
    metalness: 0,
    flatShading: true,
  });
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uHaze = uHaze;
    shader.vertexShader = after(
      after(
        shader.vertexShader,
        '#include <common>',
        '\nvarying float vDebrisHaze;'
      ),
      '#include <fog_vertex>',
      DEBRIS_VERTEX
    );
    shader.fragmentShader = after(
      after(
        shader.fragmentShader,
        '#include <common>',
        '\nuniform vec3 uHaze;\nvarying float vDebrisHaze;'
      ),
      '#include <fog_fragment>',
      DEBRIS_SURFACE
    );
  };
  material.customProgramCacheKey = () => 'field-debris';
  return material;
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
    // the biome's `debris` share decides how many show, sunk in its haze.
    // One group of a mesh per shape. The menu's far rocks keep places of
    // their own (menu/openingRocks.js farRockPlaces) and take only the
    // share (debrisShare).
    const material = debrisMaterial(THREE, this.ring.uniforms.uHaze);
    const kinds = DEBRIS_SHAPES.length;
    this.debris = new THREE.Group();
    this.debrisMeshes = DEBRIS_SHAPES.map((shape, k) => {
      const mesh = new THREE.InstancedMesh(
        debrisShape(THREE, shape),
        material,
        Math.ceil((DEBRIS_COUNT - k) / kinds)
      );
      // Never culled: they grow in and out with each place and drift, and
      // three culls an instanced mesh by one sphere round its instances
      // worked out once; the far ones went missing at the edge of the
      // ending's views.
      mesh.frustumCulled = false;
      this.debris.add(mesh);
      return mesh;
    });
    this.debrisState = [];
    for (let i = 0; i < DEBRIS_COUNT; i += 1) {
      // Depths spread evenly along the fragments' order, so any share of
      // them reaches from near to deep.
      const deep = (i * 0.618034 + random() * 0.15) % 1;
      const depth = DEBRIS_NEAR + deep * (DEBRIS_DEEP - DEBRIS_NEAR);
      const reach = (DEBRIS_VIEW + depth) / (DEBRIS_VIEW + 780);
      this.debrisState.push({
        position: new THREE.Vector3(
          (random() - 0.5) * 2200 * reach,
          -depth,
          (random() - 0.5) * 1700 * reach
        ),
        rotation: new THREE.Quaternion().setFromEuler(
          new THREE.Euler(random() * 6, random() * 6, random() * 6)
        ),
        scale: new THREE.Vector3(
          1,
          0.75 + random() * 0.3,
          0.85 + random() * 0.3
        ).multiplyScalar((10 + random() * 18) * reach),
      });
    }
    // the look's share of them (setLook)
    this.debrisShare = 0;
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
    this.debrisShare = look.debris;
    const shown = look.debris * DEBRIS_COUNT;
    const kinds = DEBRIS_SHAPES.length;
    for (let i = 0; i < DEBRIS_COUNT; i += 1) {
      const d = this.debrisState[i];
      const k = Math.max(0, Math.min(1, shown - i));
      this.debrisScale.copy(d.scale).multiplyScalar(k);
      this.debrisMatrix.compose(d.position, d.rotation, this.debrisScale);
      this.debrisMeshes[i % kinds].setMatrixAt(
        Math.floor(i / kinds),
        this.debrisMatrix
      );
    }
    this.debrisMeshes.forEach((mesh) => {
      mesh.instanceMatrix.needsUpdate = true;
    });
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
