// Rigid machines drawn instanced (PLAN.md §3), for hordes: a live machine of
// a kind in INSTANCED_KINDS keeps its whole view as an undrawn proxy (its
// object taken out of the scene), which holds the pose with the jolt and the
// bob folded in, and everything that raycasts or anchors on it (scorch
// decals, burn marks, outlines, glows, telegraphs), as a rock's does
// (enemies/rocks.js createRock). Its meshes are drawn by one InstancedMesh
// per shared geometry × material: every such machine in one draw.
//
// A glow (kit.emissive, tagged userData.glow) keeps its own material on the
// proxy, whose colour its look drives per view (pulse, gain, an Elite's
// gold), and the burn's twin is made from it as before (dissolve.js); the
// instances draw every glow with one shared white unlit material and that
// colour as the instance's (MeshBasicMaterial × instanceColor is what
// setGain does to the colour). An Elite's ring is one more shared part, one
// mesh for every kind's.
//
// Shadows: each part has a twin InstancedMesh holding only the machines the
// mirror's shadow budget picks (EnemyMirror.budgetShadows), on a layer the
// game camera does not see and the key light's shadow camera does
// (renderSetup.js SHADOW_ONLY_LAYER): the budget stays as it was, at one
// shadow draw per part. A dying machine goes back into the scene and burns
// as a classic view (EnemyMirror.die); an Elite with affixes stays classic
// (its affix parts are its own meshes, and Swift's ghosts copy its hull).
//
// The instances spread over the whole field, so their bounds are never
// right: three does not cull them (frustumCulled false, as the rocks); the
// mirror leaves a machine off screen out of them (EnemyMirror.cull).

import { shown } from './fracture.js';
import { doubled } from './growBuffer.js';
import { SHADOW_ONLY_LAYER } from './renderSetup.js';

// The kinds drawn instanced: every rigid machine, a view whose meshes draw
// only with geometries and materials every view of it shares (glows through
// their colour, above; assertShared checks it at warm-up). Classic: the
// Leech (its belly swells in a material of its own), the Shade (phasing
// swaps in a live dissolve twin), the bosses and Heralds (not machines).
export const INSTANCED_KINDS = new Set([
  'mite',
  'drone',
  'mine',
  'twain',
  'husk',
  'weaver',
  'anvil',
  'ram',
  'hunter',
  'surveyor',
  'sower',
  'aegis',
  'caster',
  'bulwark',
]);

const START_CAP = 64;

export class MachineInstances {
  // `seeded`: three names what it makes with Math.random; a part is made
  // inside the seeded stream, at warm-up or the first time a fight shows it.
  constructor(THREE, scene, seeded) {
    this.THREE = THREE;
    this.scene = scene;
    this.seeded = seeded;
    // geometry → material → { body, caster, drawn, cast }
    this.byGeometry = new Map();
    this.parts = [];
    // every glow's instances, their colour per instance
    this.glowMaterial = new THREE.MeshBasicMaterial({ toneMapped: false });
  }

  // The material the instances draw `mesh` with.
  drawnOf(mesh) {
    return mesh.material.userData.glow ? this.glowMaterial : mesh.material;
  }

  // The part drawing `mesh`'s geometry and material, made the first time; a
  // glow's carries instance colours, and only a lit opaque part casts.
  partOf(mesh) {
    let byMaterial = this.byGeometry.get(mesh.geometry);
    if (!byMaterial) {
      byMaterial = new Map();
      this.byGeometry.set(mesh.geometry, byMaterial);
    }
    const material = this.drawnOf(mesh);
    let part = byMaterial.get(material);
    if (!part) {
      const coloured = material === this.glowMaterial;
      const lit = material.isMeshStandardMaterial && !material.transparent;
      part = this.seeded(() => ({
        body: this.createMesh(mesh.geometry, material, false, coloured),
        caster: lit ? this.createMesh(mesh.geometry, material, true) : null,
        coloured,
        drawn: 0,
        cast: 0,
      }));
      part.body.receiveShadow = lit;
      byMaterial.set(material, part);
      this.parts.push(part);
    }
    return part;
  }

  createMesh(geometry, material, caster, coloured = false) {
    const { THREE } = this;
    const mesh = new THREE.InstancedMesh(geometry, material, START_CAP);
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    // made now, so the warm-up compiles the program that draws with it
    if (coloured) {
      mesh.instanceColor = new THREE.InstancedBufferAttribute(
        new Float32Array(START_CAP * 3),
        3
      );
      mesh.instanceColor.setUsage(THREE.DynamicDrawUsage);
    }
    mesh.frustumCulled = false;
    mesh.castShadow = caster;
    if (caster) mesh.layers.set(SHADOW_ONLY_LAYER);
    mesh.count = 0;
    mesh.visible = false;
    this.scene.add(mesh);
    return mesh;
  }

  // A view's meshes, listed once (its build does not change while alive; an
  // Elite's ring, added later, clears the list: affixes.js applyElite).
  meshesOf(view) {
    if (!view.instanceMeshes) {
      view.instanceMeshes = [];
      view.object.traverse((object) => {
        if (object.isMesh) view.instanceMeshes.push(object);
      });
    }
    return view.instanceMeshes;
  }

  /**
   * Warm-up (EnemyMirror.warm): the parts `view` draws with made now, so
   * their instanced programs compile before play.
   */
  prepare(view) {
    this.meshesOf(view).forEach((mesh) => this.partOf(mesh));
  }

  /**
   * Dev check (EnemyMirror.warm): `views` of one instanced kind draw mesh by
   * mesh with the same geometry and material (the Elite's ring left out),
   * or each machine would get instanced meshes of its own, in silence.
   */
  assertShared(views) {
    const pairs = (view) =>
      this.meshesOf(view)
        .filter((mesh) => mesh !== view.eliteRing)
        .map((mesh) => [mesh.geometry, this.drawnOf(mesh)]);
    const [first, ...rest] = views.map(pairs);
    rest.forEach((other, n) => {
      const same =
        other.length === first.length &&
        other.every(([g, m], i) => g === first[i][0] && m === first[i][1]);
      if (!same) {
        throw new Error(
          `[MachineInstances] ${views[n + 1].kind}: its views do not share ` +
            'their geometries and materials; it cannot be drawn instanced'
        );
      }
    });
  }

  begin() {
    for (let i = 0; i < this.parts.length; i += 1) this.parts[i].drawn = 0;
  }

  /** One live proxy this frame (its matrixWorld up to date): its shown meshes. */
  push(view) {
    const meshes = this.meshesOf(view);
    for (let i = 0; i < meshes.length; i += 1) {
      const mesh = meshes[i];
      if (!shown(mesh)) continue;
      const part = this.partOf(mesh);
      this.place(part.body, part.drawn, mesh.matrixWorld);
      if (part.coloured) part.body.setColorAt(part.drawn, mesh.material.color);
      part.drawn += 1;
    }
  }

  end() {
    for (let i = 0; i < this.parts.length; i += 1) {
      const part = this.parts[i];
      this.upload(part.body, part.drawn);
    }
  }

  beginCasts() {
    for (let i = 0; i < this.parts.length; i += 1) this.parts[i].cast = 0;
  }

  /** One proxy inside the shadow budget: its casters (view.casters). */
  cast(view) {
    const { casters } = view;
    for (let i = 0; i < casters.length; i += 1) {
      const mesh = casters[i];
      if (!shown(mesh)) continue;
      const part = this.partOf(mesh);
      this.place(part.caster, part.cast, mesh.matrixWorld);
      part.cast += 1;
    }
  }

  endCasts() {
    for (let i = 0; i < this.parts.length; i += 1) {
      const part = this.parts[i];
      if (part.caster) this.upload(part.caster, part.cast);
    }
  }

  // Instance `n` of `mesh` at `matrix`; a full mesh doubles first, its
  // colours too (growBuffer.js; the old GL buffers freed by the mesh's
  // dispose, the shared geometry kept).
  place(mesh, n, matrix) {
    if (n >= mesh.instanceMatrix.count) {
      mesh.dispose();
      mesh.instanceMatrix = doubled(mesh.instanceMatrix);
      if (mesh.instanceColor) mesh.instanceColor = doubled(mesh.instanceColor);
    }
    mesh.setMatrixAt(n, matrix);
  }

  // A mesh with no instance this frame is hidden: no draw call.
  upload(mesh, n) {
    mesh.count = n;
    mesh.visible = n > 0;
    if (!n) return;
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  }

  clear() {
    this.begin();
    this.end();
    this.beginCasts();
    this.endCasts();
  }
}
