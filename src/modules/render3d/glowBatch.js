// Every machine eye, lens and glowing node in one draw (PLAN.md R8.2): an
// unlit low-poly sphere instanced per glow, its pose from the glow's anchor
// and its colour (accent × gain, above 1 to bloom) per instance. Repacked
// every frame; no glow this frame: hidden, no draw. The file also holds the
// generic InstanceBatch the glows and the field's pickups build on: a full
// batch doubles its buffers in place (still one draw), so a horde never loses
// an eye or an orb.

import { sceneX, sceneZ } from './batches.js';
import { doubled, tellGrowth } from './growBuffer.js';

// the starting size; past it the batch doubles (rare)
export const GLOW_CAP = 256;

/**
 * An InstancedMesh refilled every frame: a pose and a colour per instance
 * (linear, may pass 1 to bloom). `order`: the pose's Euler order ('YXZ'
 * tips first, then turns about the field's up).
 */
export class InstanceBatch {
  constructor(THREE, geometry, material, capacity, order = 'ZXY') {
    this.capacity = capacity;
    this.count = 0;
    this.mesh = new THREE.InstancedMesh(geometry, material, capacity);
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    // set before the first compile: the program is keyed on it
    this.mesh.instanceColor = new THREE.InstancedBufferAttribute(
      new Float32Array(capacity * 3),
      3
    );
    this.mesh.instanceColor.setUsage(THREE.DynamicDrawUsage);
    this.mesh.frustumCulled = false;
    this.mesh.count = 0;
    this.mesh.visible = false;
    // the geometry's own per-instance attributes (a subclass names them,
    // e.g. the orbs' aRich), so they grow and upload with the instances
    this.extras = [];
    this.matrix = new THREE.Matrix4();
    this.scaled = new THREE.Matrix4();
    this.quaternion = new THREE.Quaternion();
    this.euler = new THREE.Euler(0, 0, 0, order);
    this.position = new THREE.Vector3();
    this.scale = new THREE.Vector3();
  }

  begin() {
    this.count = 0;
  }

  /**
   * Logical (x, y) at height `h`, turned `yaw` about its own up axis, then
   * tipped by `pitch` (about x) and `roll` (about z); uniform `scale`;
   * colour `rgb` × `gain`. Its index. A full batch grows first.
   */
  pushPose(x, y, h, yaw, pitch, roll, scale, rgb, gain) {
    if (this.count >= this.capacity) this.grow();
    const i = this.count;
    this.position.set(sceneX(x), h, sceneZ(y));
    this.quaternion.setFromEuler(this.euler.set(pitch, yaw, roll));
    this.scale.setScalar(scale);
    this.matrix.compose(this.position, this.quaternion, this.scale);
    this.mesh.setMatrixAt(i, this.matrix);
    const color = this.mesh.instanceColor.array;
    color[i * 3] = rgb[0] * gain;
    color[i * 3 + 1] = rgb[1] * gain;
    color[i * 3 + 2] = rgb[2] * gain;
    this.count += 1;
    return i;
  }

  /**
   * One instance from a world matrix: `matrix` its anchor's, `color` linear
   * (may pass 1), `scale` shrinks it about its centre. A full batch grows
   * first.
   */
  pushMatrix(matrix, color, scale = 1) {
    if (this.count >= this.capacity) this.grow();
    let pose = matrix;
    if (scale !== 1) {
      pose = this.scaled.copy(matrix);
      const e = pose.elements;
      for (let i = 0; i < 11; i += 1) if (i % 4 !== 3) e[i] *= scale;
    }
    this.mesh.setMatrixAt(this.count, pose);
    color.toArray(this.mesh.instanceColor.array, this.count * 3);
    this.count += 1;
  }

  // Doubles the instance buffers and the extras (growBuffer.js). The old GL
  // buffers are freed first: mesh dispose for the instances, geometry
  // dispose for the extras (the shape's own buffers then upload again once;
  // without extras they are kept). The renderer re-creates what is still in
  // use on the next draw.
  grow() {
    const { mesh } = this;
    mesh.dispose();
    mesh.instanceMatrix = doubled(mesh.instanceMatrix);
    mesh.instanceColor = doubled(mesh.instanceColor);
    const { geometry } = mesh;
    if (this.extras.length) geometry.dispose();
    this.extras.forEach((name) =>
      geometry.setAttribute(name, doubled(geometry.attributes[name]))
    );
    this.capacity *= 2;
    tellGrowth(this, this.capacity);
  }

  /** Uploads what was pushed, extras included. */
  end() {
    const n = this.count;
    this.mesh.count = n;
    this.mesh.visible = n > 0;
    if (!n) return;
    upload(this.mesh.instanceMatrix, n);
    upload(this.mesh.instanceColor, n);
    const { attributes } = this.mesh.geometry;
    this.extras.forEach((name) => upload(attributes[name], n));
  }

  clear() {
    this.begin();
    this.end();
  }
}

function upload(attribute, n) {
  attribute.clearUpdateRanges();
  attribute.addUpdateRange(0, n * attribute.itemSize);
  attribute.needsUpdate = true;
}

export class GlowBatch extends InstanceBatch {
  constructor(THREE, scene, capacity = GLOW_CAP) {
    super(
      THREE,
      new THREE.SphereGeometry(1, 12, 8),
      new THREE.MeshBasicMaterial({ toneMapped: false }),
      capacity
    );
    scene.add(this.mesh);
  }

  /**
   * One glow: `matrix` its anchor's world matrix, `color` linear (may pass
   * 1), `scale` shrinks it about its centre (a burning view's glows).
   */
  push(matrix, color, scale = 1) {
    this.pushMatrix(matrix, color, scale);
  }
}
