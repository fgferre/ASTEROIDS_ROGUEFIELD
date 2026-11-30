// Rigid machines drawn instanced (PLAN.md §3), for hordes: a live machine of
// a kind in INSTANCED_KINDS keeps its whole view as an undrawn proxy (its
// object taken out of the scene), which holds the pose with the jolt and the
// bob folded in, and everything that raycasts or anchors on it (scorch
// decals, burn marks, outlines, glows, telegraphs), as a rock's does
// (enemies/rocks.js createRock). Its meshes are drawn by one InstancedMesh
// per shared geometry × material: every such machine in one draw.
//
// Shadows: each part has a twin InstancedMesh holding only the machines the
// mirror's shadow budget picks (EnemyMirror.budgetShadows), on a layer the
// game camera does not see and the key light's shadow camera does
// (renderSetup.js SHADOW_ONLY_LAYER): the budget stays as it was, at one
// shadow draw per part. A dying machine goes back into the scene and burns
// as a classic view (EnemyMirror.die); an Elite stays classic (its gold ring
// and affix parts are its own meshes).
//
// The instances spread over the whole field, so their bounds are never
// right: they are not culled (frustumCulled false, as the rocks); culling
// comes with the large fields (PLAN.md §4).

import { shown } from './fracture.js';
import { doubled } from './growBuffer.js';
import { SHADOW_ONLY_LAYER } from './renderSetup.js';

// The kinds drawn instanced. The next is a line here when its view draws
// only with geometries and materials every view of it shares: a per-view
// material (a glow its look dims or recolours) would make an InstancedMesh
// per machine, so those parts need instance colours first.
export const INSTANCED_KINDS = new Set(['mite']);

const START_CAP = 64;

export class MachineInstances {
  constructor(THREE, scene) {
    this.THREE = THREE;
    this.scene = scene;
    // geometry → material → { body, caster, drawn, cast }
    this.byGeometry = new Map();
    this.parts = [];
  }

  // The part drawing `mesh`'s geometry and material, made the first time.
  partOf(mesh) {
    let byMaterial = this.byGeometry.get(mesh.geometry);
    if (!byMaterial) {
      byMaterial = new Map();
      this.byGeometry.set(mesh.geometry, byMaterial);
    }
    let part = byMaterial.get(mesh.material);
    if (!part) {
      part = {
        body: this.createMesh(mesh, false),
        caster: this.createMesh(mesh, true),
        drawn: 0,
        cast: 0,
      };
      byMaterial.set(mesh.material, part);
      this.parts.push(part);
    }
    return part;
  }

  createMesh(source, caster) {
    const { THREE } = this;
    const mesh = new THREE.InstancedMesh(
      source.geometry,
      source.material,
      START_CAP
    );
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    mesh.frustumCulled = false;
    mesh.castShadow = caster;
    mesh.receiveShadow = !caster && source.receiveShadow;
    if (caster) mesh.layers.set(SHADOW_ONLY_LAYER);
    mesh.count = 0;
    mesh.visible = false;
    this.scene.add(mesh);
    return mesh;
  }

  // A view's meshes, listed once (its build does not change while alive).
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
      this.upload(part.caster, part.cast);
    }
  }

  // Instance `n` of `mesh` at `matrix`; a full mesh doubles first
  // (growBuffer.js; the old GL buffer freed by the mesh's dispose, the
  // shared geometry kept).
  place(mesh, n, matrix) {
    if (n >= mesh.instanceMatrix.count) {
      mesh.dispose();
      mesh.instanceMatrix = doubled(mesh.instanceMatrix);
    }
    mesh.setMatrixAt(n, matrix);
  }

  // A mesh with no instance this frame is hidden: no draw call.
  upload(mesh, n) {
    mesh.count = n;
    mesh.visible = n > 0;
    if (n) mesh.instanceMatrix.needsUpdate = true;
  }

  clear() {
    this.begin();
    this.end();
    this.beginCasts();
    this.endCasts();
  }
}
