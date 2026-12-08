// The place a sector is in, as what stands far below and beyond the field
// (docs/ROTEIRO.md "Os lugares"): the backdrop set its look names
// (`backdrop`, places/index.js), each shown at the look's share of it (a
// biome cross-fade fades one set into the next) and at the journey's
// `arrival` (travelScene.js: none while the ship flies, all of it once the
// camera has risen onto the field; the place it flies toward hangs ahead
// meanwhile, through setFlight). Like the broken Ring each layer of a set
// moves with the point the camera aims at, its own `follow` of the way, so
// it parallaxes like something deeper than it sits. A builder returns
// { layers: [{ object, anchor, follow }], update?(seconds, wake) }.
// A look with no backdrop (the Descent) shows none.
// A set is built only while a moment may show it (placesWanted: the menu's
// launch, the run's sector and the next, the ending's cuts): prepared in
// the background (prepare.js) and in `built` once ready, made at once when
// needed sooner (need), disposed once nothing wants or shows it (keep).
// The programs every set shares stay compiled meanwhile (placeAnchors).

import { REVELATION_SHOTS } from '../../../core/cinematics.js';
import { nextSector, sectorById } from '../../../data/sectors.js';
import { ENDING_SECTOR } from '../../../data/story.js';
import { drain } from '../../../core/seededMathRandom.js';
import { releaseSceneSky, takeSceneSky } from '../hullModel.js';
import { ownStream } from '../prepare.js';
import { travelLeg } from '../travelScene.js';
import { createPlaceKit } from './kit.js';
import { setSurfaceRelief } from './surfaces.js';
import { PLACE_SETS } from './index.js';

const placeOf = (sector) => sectorById(sector)?.look?.backdrop ?? null;

/** The places the ending cuts to (core/cinematics.js), its own the last
 * sector's. */
export const ENDING_PLACES = [
  ...new Set(
    [ENDING_SECTOR, ...Object.values(REVELATION_SHOTS).map((s) => s?.sector)]
      .map(placeOf)
      .filter(Boolean)
  ),
];

/**
 * The places a moment may show next, as place ids: the menu's `offered`
 * launch (its sector and the place its journey leaves from), the run's
 * `sector` and the next one (its journey leaves from this one), before the
 * ending its cuts', a journey's both ends (`leg`, travelLeg's) and the
 * ending's while it plays.
 */
export function placesWanted({
  offered = null,
  sector = null,
  leg = null,
  ending = false,
}) {
  const ids = [];
  if (offered) ids.push(placeOf(offered), travelLeg(offered).from);
  if (sector) {
    ids.push(placeOf(sector), placeOf(nextSector(sectorById(sector))?.id));
    if (sector === ENDING_SECTOR) ids.push(...ENDING_PLACES);
  }
  if (leg) ids.push(leg.from, leg.to);
  if (ending) ids.push(...ENDING_PLACES);
  return [...new Set(ids.filter((id) => PLACE_SETS[id]))];
}

/**
 * The places the moment renderer `r` is in may show next (placesWanted: the
 * menu's launch, the run's sector and the next, a journey's ends, the
 * ending's) kept or prepared in the background, the others disposed;
 * `now`: the place shown first (the run's sector's, else the launch's)
 * made at once if it is not ready.
 */
export function wantPlaces(r, now = false) {
  const places = r.three?.backdrop.places;
  if (!places) return;
  places.keep(
    placesWanted({
      offered: r.offered,
      sector: r.runSector,
      leg: r.travel?.active ? r.travel.leg : null,
      ending: Boolean(r.ending?.active),
    })
  );
  const first = placeOf(r.runSector ?? r.offered);
  if (now && first) places.need(first);
}

/**
 * One resident mesh per material kind a set's surfaces share programs
 * through (kit.js `place-${kind}`), opaque and blended as a fading set
 * draws them: never shown nor disposed, so their programs are never freed
 * (three frees one with its last material) and a set built late compiles
 * none of them. Compiled and drawn with the scene on the loading screen
 * (warmUp.js).
 */
function placeAnchors(THREE, haze) {
  const kit = createPlaceKit(THREE, haze, {});
  const group = new THREE.Group();
  group.visible = false;
  const white = new THREE.Color(1, 1, 1);
  const anchor = (kind, name, fading) => {
    const parts = kit.parts();
    kit.put(parts, kit.unit.octahedron, white, [0, 0, 0]);
    const mesh = kit.mesh(parts, kind, name);
    mesh.material.transparent ||= fading;
    group.add(mesh);
  };
  ['matte', 'gem', 'lamp', 'glow'].forEach((kind) => {
    anchor(kind, kind, false);
    if (kind !== 'glow') anchor(kind, `${kind}-fading`, true);
  });
  return { group, materials: [...kit.materials.values()] };
}

// The textures a material owns: its maps and its uniforms' (the scene's sky
// it took is the scene's; a map marked `userData.kept` lives for the page,
// worn by other sets and the broken Ring: the surface families' maps,
// places/surfaces.js).
function ownTextures(material) {
  const found = new Set();
  const own = (value) => {
    if (value?.isTexture && !value.userData.kept) found.add(value);
  };
  Object.entries(material).forEach(([key, value]) => {
    if (key !== 'envMap') own(value);
  });
  Object.values(material.uniforms ?? {}).forEach((uniform) =>
    own(uniform?.value)
  );
  return found;
}

export class PlaceSets {
  /** `haze`: the broken Ring's haze colour, which every set sinks into. */
  constructor(THREE, scene, haze) {
    this.THREE = THREE;
    this.scene = scene;
    this.haze = haze;
    this.built = new Map();
    this.list = [];
    this.from = null;
    this.to = null;
    this.mix = 1;
    this.arrival = 1;
    // The Ring's wake (FieldBackdrop.setWake), for sets whose lights follow it.
    this.wake = 0;
    // Whether the sets show their finer parts: none until the quality preset
    // says (setDetail), which builds them then (a set's `detail()`).
    this.detail = false;
    // Share of the view whose set hides the broken Ring / the intact arcs.
    this.hidesRing = 0;
    this.hidesStructures = 0;
    // The share of a place where the Ring sleeps through a win (`wakes`).
    this.sleeps = 0;
    this.aim = new THREE.Vector3();
    // The sets a journey flies toward and away from (setFlight: slots 0
    // and 1), shown on top of the look.
    this.flights = [
      { id: null, share: 0, x: 0, z: 0 },
      { id: null, share: 0, x: 0, z: 0 },
    ];
    // An LOD's update(camera) runs every frame before its children draw.
    this.object = new THREE.LOD();
    this.object.update = (camera) => this.update(camera);
    scene.add(this.object);
    this.anchors = placeAnchors(THREE, haze);
    takeSceneSky(scene, this.anchors.materials);
    this.object.add(this.anchors.group);
    // The sets being made (id → its job), and who makes them in the
    // background (Renderer3D's prepare.js; none: `need` makes one at once).
    this.making = new Map();
    // The sets being made whose plain geometry is done (make): what `need`
    // shows at once while their bake goes on.
    this.plain = new Map();
    // The bakes of sets shown plain (bakeLater): id → its job.
    this.baking = new Map();
    this.preparer = null;
  }

  /** Who makes the sets in the background from now (Renderer3D). */
  prepareWith(preparer) {
    this.preparer = preparer;
    const ids = [...this.making.keys()];
    this.making.clear();
    ids.forEach((id) => this.start(id));
  }

  /**
   * The places wanted now (placesWanted): each one not built is prepared in
   * the background; every other built or being made is disposed, once
   * nothing shows it (a later call takes it then).
   */
  keep(ids) {
    ids.forEach((id) => {
      if (!this.built.has(id) && !this.making.has(id)) this.start(id);
    });
    [...this.built.keys(), ...this.making.keys()].forEach((id) => {
      if (!ids.includes(id) && !this.showing(id)) this.dispose(id);
    });
  }

  /**
   * Set `id` ready now, made at once if it was not (a held frame, under the
   * transition that needs it); null for no such place. With a preparer only
   * its plain geometry is made at once (with every program and upload it
   * needs, as any ready set): its bake follows as a job of its own
   * (bakeLater), never one long frame.
   */
  need(id) {
    if (!PLACE_SETS[id]) return null;
    if (!this.built.has(id)) {
      if (!this.making.has(id)) this.start(id);
      const job = this.making.get(id);
      if (this.preparer) {
        // its plain geometry, then compiled and uploaded at once as any
        // set is (every program it will draw with: the bake adds none)
        while (!this.plain.has(id) && !this.preparer.slice(job, 4));
        const plain = this.plain.get(id);
        if (plain) plain.later = true;
        this.preparer.finish(job);
      } else this.ready(job.seeded(() => drain(job.spec.build())));
    }
    return this.built.get(id);
  }

  start(id) {
    const spec = {
      id: `place:${id}`,
      seeded: ownStream(`place:${id}`),
      build: () => this.make(id),
      objects: (set) => [set.object],
      scene: this.scene,
      onReady: (set) => this.ready(set),
    };
    this.making.set(id, this.preparer?.prepare(spec) ?? { spec, ...spec });
  }

  // Shown now: in the look, in a journey's flight (never on a stage that
  // hides the run's things: sceneSetup.js setStage).
  showing(id) {
    return (
      this.object.visible &&
      (this.shareOf(id) > 0 || this.flightOf(id) !== null)
    );
  }

  /** A look from BiomeController (its `from`/`to` places and `mix`). */
  setLook(look) {
    this.from = look.from?.backdrop ?? null;
    this.to = look.to?.backdrop ?? null;
    this.mix = look.mix ?? 1;
    this.apply();
  }

  /** The journey's arrival, 0 (flying, no set) to 1 (on the field). */
  setArrival(arrival) {
    if (arrival === this.arrival) return;
    this.arrival = arrival;
    this.apply();
  }

  /**
   * The journey's view of set `id` in `slot` (travelScene.js: 0 the place
   * it flies toward, 1 the place it leaves): shown at `share` on top of the
   * look's without hiding the Ring, its layers laid out for a camera aiming
   * at field point (x, z); the journey poses its group, which this returns.
   * Null ends it and puts the group back in place.
   */
  setFlight(id, share = 0, x = 0, z = 0, slot = 0) {
    const flight = this.flights[slot];
    if (flight.id !== id) {
      const left = this.built.get(flight.id)?.object;
      left?.position.set(0, 0, 0);
      left?.quaternion.identity();
      left?.scale.set(1, 1, 1);
    }
    flight.id = id;
    flight.share = id ? share : 0;
    flight.x = x;
    flight.z = z;
    this.apply();
    return this.built.get(id)?.object ?? null;
  }

  // The flight slot showing set `id`, or null.
  flightOf(id) {
    const [a, b] = this.flights;
    if (a.id === id) return a;
    return b.id === id ? b : null;
  }

  shareOf(id) {
    const from = this.from === id ? 1 - this.mix : 0;
    const to = this.to === id ? this.mix : 0;
    return (from + to) * this.arrival;
  }

  // Loops by index here and in update: nothing allocated per frame.
  apply() {
    this.hidesRing = 0;
    this.hidesStructures = 0;
    this.sleeps = 0;
    for (let i = 0; i < this.list.length; i += 1) {
      const set = this.list[i];
      const look = this.shareOf(set.id);
      const flying = this.flightOf(set.id)?.share ?? 0;
      const share = Math.max(look, flying);
      set.object.visible = share > 0.001;
      for (let m = 0; m < set.materials.length; m += 1) {
        const material = set.materials[m];
        material.opacity = share;
        // A surface blends only while it fades (unless it always blends, to
        // draw after the space behind it); a glow always adds.
        if (material.depthWrite && !material.userData.blended) {
          material.transparent = share < 0.999;
        }
      }
      if (!PLACE_SETS[set.id].ring) this.hidesRing += look;
      if (!PLACE_SETS[set.id].wakes) this.sleeps += look;
      this.hidesStructures += look;
    }
  }

  /**
   * The quality preset's `placeDetail`: a set's finer parts, built on first
   * use, and the relief of its surface (surfaces.js).
   */
  setDetail(on) {
    this.detail = on;
    setSurfaceRelief(on);
    this.list.forEach((set) => this.showDetail(set));
  }

  // In a stream of their own, as the set's (placesWanted builds it anew).
  showDetail(set) {
    if (this.detail && set.detail && !set.fine) {
      set.fine = ownStream(`place:${set.id}:detail`)(() => set.detail());
    }
    set.fine?.forEach((part) => (part.visible = this.detail));
  }

  /**
   * Set `id` as a generator (prepare.js): built with its merges held back,
   * merged plain a part a step and added to the scene hidden (from there
   * `need` may show it), then baked a part a step; `ready` lists it.
   */
  *make(id) {
    const { build, hazeDepth, under, seed } = PLACE_SETS[id];
    const kit = createPlaceKit(this.THREE, this.haze, {
      hazeDepth,
      under,
      seed,
    });
    kit.defer();
    const set = { id, ...build(this.THREE, kit) };
    yield;
    yield* kit.plain();
    set.materials = [...kit.materials.values()];
    takeSceneSky(this.scene, set.materials);
    set.object = new this.THREE.Group();
    set.layers.forEach((layer) => {
      layer.holder = new this.THREE.Group();
      layer.holder.add(layer.object);
      set.object.add(layer.holder);
    });
    set.object.visible = false;
    this.object.add(set.object);
    this.plain.set(id, set);
    set.kit = kit;
    // each baked geometry into its mesh, or a hidden twin once `need` has
    // shown the set plain (bakeLater)
    set.bake = kit.settle((mesh, geometry) => {
      if (set.twin) set.twin(mesh, geometry);
      else {
        mesh.geometry.dispose();
        mesh.geometry = geometry;
      }
    });
    // needed at once (`need`): the rest of the bake goes on in bakeLater
    for (let step = set.bake.next(); !step.done; step = set.bake.next()) {
      if (set.later) return set;
      yield;
    }
    kit.settled();
    return set;
  }

  ready(set) {
    this.making.delete(set.id);
    this.plain.delete(set.id);
    this.built.set(set.id, set);
    this.list.push(set);
    this.showDetail(set);
    this.apply();
    if (set.later) this.bakeLater(set);
  }

  /**
   * The bake of `set`, shown plain (`need`), as a job of its own, queued
   * before the sets still being made (the loading cover makes it ready among its own: warmUp.js
   * coverJobs): its baked geometry built into hidden twins of its meshes
   * (same materials: no program compiles), uploaded in the loader's slices,
   * then swapped in and its light eased on (kit.settle, kit.settled).
   */
  bakeLater(set) {
    set.later = false;
    const twins = [];
    set.twin = (mesh, geometry) => {
      const twin = new this.THREE.Mesh(geometry, mesh.material);
      twin.matrixAutoUpdate = false;
      twin.matrix.copy(mesh.matrix);
      twin.renderOrder = mesh.renderOrder;
      twin.visible = false;
      mesh.parent.add(twin);
      twins.push([mesh, twin]);
    };
    const done = () => {
      this.baking.delete(set.id);
      set.twin = null;
      twins.forEach(([mesh, twin]) => {
        mesh.geometry.dispose();
        mesh.geometry = twin.geometry;
        twin.removeFromParent();
      });
      set.kit.settled();
    };
    if (!this.preparer) {
      drain(set.bake);
      done();
      return;
    }
    this.baking.set(
      set.id,
      this.preparer.prepare({
        id: `place:${set.id}:bake`,
        seeded: ownStream(`place:${set.id}:bake`),
        build: function* bake() {
          yield* set.bake;
          return set;
        },
        objects: () => twins.map(([, twin]) => twin),
        scene: this.scene,
        // it shows plain meanwhile: bounded however slow the frames
        owed: true,
        onReady: done,
      })
    );
    // ahead of the sets still being made (none shows yet: the next
    // sector's whole build and bake kept this one plain 5-7 s longer),
    // behind the rest (the warm-up's programs before a set's light)
    const making = [...this.making.values()];
    this.preparer.first(
      this.preparer.jobs.filter((job) => !making.includes(job))
    );
  }

  /**
   * Set `id` gone: out of the scene, its geometries, materials and their
   * textures freed (what it borrowed apart: the last image's twin draws the
   * opening's Wake), its sky given up; a set still being made is dropped.
   */
  dispose(id) {
    const job = this.making.get(id);
    this.making.delete(id);
    if (job) this.preparer?.drop(job);
    const bake = this.baking.get(id);
    this.baking.delete(id);
    if (bake) this.preparer?.drop(bake);
    const set = this.built.get(id) ?? this.plain.get(id) ?? job?.thing;
    this.plain.delete(id);
    if (!set) return;
    this.built.delete(id);
    const at = this.list.indexOf(set);
    if (at >= 0) this.list.splice(at, 1);
    this.object.remove(set.object);
    const materials = new Set(set.materials);
    const borrowed = new Set();
    set.object.traverse((object) => {
      if (!object.material) return;
      const own = !object.userData.borrowed;
      if (own) object.geometry?.dispose();
      [object.material].flat().forEach((material) => {
        materials.add(material);
        if (!own) borrowed.add(material);
      });
    });
    materials.forEach((material) => {
      if (!borrowed.has(material)) {
        ownTextures(material).forEach((texture) => texture.dispose());
      }
      material.dispose();
    });
    releaseSceneSky(this.scene, [...materials]);
  }

  update(camera) {
    const { aim } = this;
    camera.getWorldDirection(aim);
    const reach = -camera.position.y / Math.min(aim.y, -0.1);
    const time = performance.now() / 1000;
    for (let i = 0; i < this.list.length; i += 1) {
      const set = this.list[i];
      if (!set.object.visible) continue;
      const flying = this.flightOf(set.id);
      const x = flying ? flying.x : camera.position.x + aim.x * reach;
      const z = flying ? flying.z : camera.position.z + aim.z * reach;
      for (let j = 0; j < set.layers.length; j += 1) {
        const { holder, anchor, follow } = set.layers[j];
        holder.position.set(
          anchor[0] + x * follow,
          anchor[1],
          anchor[2] + z * follow
        );
      }
      set.update?.(time, this.wake);
      set.object.updateMatrixWorld(true);
    }
  }
}
