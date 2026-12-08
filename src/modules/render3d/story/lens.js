// src/modules/render3d/story/lens.js
//
// A lens looking at one bright point (the story's signal: storySignal.js):
// a wide soft halo and a thin horizontal streak on the point, and a few
// faint ghosts strung along the line from the point through the frame's
// centre. They live on the screen, not in the world: each frame they are
// laid on a plane just past the lens's near plane where the point falls in
// the picture, so they slide and spread as the camera moves. Drawn over
// everything (a lens's glare is), as sprites in the scene's own pass, so
// they show without bloom (?quality=low). They fade as the point nears the
// frame's edge, leaves it, or goes behind something solid (`blockers`).

import { drain } from '../../../core/seededMathRandom.js';
import { eachSteps } from '../travel/wakeSurface.js';

// A square of `n` texels: white light tinted toward `tint` away from the
// centre, its strength (alpha) from `strength(x, y)` (−1..1 each).
export function paintTexture(THREE, n, tint, strength) {
  return drain(paintTextureSteps(THREE, n, tint, strength));
}

/** The same, a generator: a `yield` every few rows (eachSteps). */
export function* paintTextureSteps(THREE, n, tint, strength) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = n;
  const g = canvas.getContext('2d');
  const image = g.createImageData(n, n);
  const [tr, tg, tb] = tint;
  yield* eachSteps({ size: n }, 0, 0, n, n, false, (texel, i, j) => {
    const x = ((i + 0.5) / n) * 2 - 1;
    const y = ((j + 0.5) / n) * 2 - 1;
    const a = Math.min(1, strength(x, y));
    const w = Math.min(1, Math.hypot(x, y) * 6);
    const k = texel * 4;
    image.data[k] = 255 + (tr - 255) * w;
    image.data[k + 1] = 255 + (tg - 255) * w;
    image.data[k + 2] = 255 + (tb - 255) * w;
    image.data[k + 3] = a * 255;
  });
  g.putImageData(image, 0, 0);
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  return map;
}

/** An additive sprite of light: `map` tinted `color`, turned `turn`. */
export function glowSprite(THREE, map, color, turn = 0) {
  return new THREE.Sprite(
    new THREE.SpriteMaterial({
      color: new THREE.Color(color),
      map,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      toneMapped: false,
      rotation: turn,
    })
  );
}

const smooth = (a, b, x) => {
  const u = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return u * u * (3 - 2 * u);
};

// The shapes, white (the sprite's colour tints them).
const WHITE = [255, 255, 255];
const SHAPES = {
  halo: (x, y) => Math.max(0, 1 - Math.hypot(x, y)) ** 3,
  streak: (x, y) =>
    Math.exp(-((y / 0.07) ** 2)) * Math.max(0, 1 - Math.abs(x)) ** 2.2,
  disc: (x, y) => {
    const r = Math.hypot(x, y);
    return (1 - smooth(0.86, 1, r)) * (0.45 + 0.55 * r ** 4);
  },
  ring: (x, y) => Math.exp(-(((Math.hypot(x, y) - 0.84) / 0.07) ** 2)),
  hexagon: (x, y) => {
    let d = 0;
    for (let k = 0; k < 6; k += 1) {
      const a = (k * Math.PI) / 3;
      d = Math.max(d, x * Math.cos(a) + y * Math.sin(a));
    }
    d /= 0.87;
    return (1 - smooth(0.88, 1, d)) * (0.4 + 0.6 * d ** 4);
  },
};

// The lens's pieces: their shape, where along the line from the point
// (0) through the centre (1) and beyond, their size (of the frame's
// height; [width, height] for the streak), tint and strength.
export const LENS = [
  { shape: 'halo', at: 0, size: 0.34, color: '#86d4ff', alpha: 0.2 },
  { shape: 'streak', at: 0, size: [1.1, 0.05], color: '#a9e6ff', alpha: 0.5 },
  { shape: 'disc', at: 0.42, size: 0.045, color: '#7cc6ff', alpha: 0.12 },
  { shape: 'ring', at: 0.78, size: 0.15, color: '#9adfff', alpha: 0.07 },
  { shape: 'hexagon', at: 1.28, size: 0.075, color: '#ffae78', alpha: 0.1 },
  { shape: 'disc', at: 1.62, size: 0.028, color: '#c4ecff', alpha: 0.16 },
  { shape: 'hexagon', at: 2.05, size: 0.12, color: '#7fa8ff', alpha: 0.045 },
];

/**
 * The lens: `group` to add to the bright point's parent (hiding the parent
 * hides the glare), `place(...)` each frame after the camera is set.
 */
export class Lens {
  constructor(THREE, pieces = LENS) {
    this.THREE = THREE;
    this.pieces = pieces;
    this.group = new THREE.Group();
    const maps = {};
    this.sprites = pieces.map((piece) => {
      maps[piece.shape] ??= paintTexture(
        THREE,
        piece.shape === 'halo' || piece.shape === 'streak' ? 128 : 64,
        WHITE,
        SHAPES[piece.shape]
      );
      const s = glowSprite(THREE, maps[piece.shape], piece.color);
      s.material.depthTest = false;
      s.renderOrder = 10;
      s.frustumCulled = false;
      this.group.add(s);
      return s;
    });
    this.seen = 0;
    this.ndc = new THREE.Vector3();
    this.at = new THREE.Vector3();
    this.ray = new THREE.Raycaster();
  }

  /**
   * What can hide the point: each solid mesh (each instance) under
   * `roots` with its box in the world, taken once; the ray tests a mesh's
   * triangles only through its box (a ray through the whole hull every
   * frame cost milliseconds), so the roots must stand still meanwhile.
   */
  static blockersOf(THREE, roots) {
    const boxes = [];
    const m = new THREE.Matrix4();
    roots.forEach((root) => {
      root.updateMatrixWorld(true);
      root.traverse((o) => {
        if (!o.isMesh || o.material.transparent) return;
        if (!o.geometry.boundingBox) o.geometry.computeBoundingBox();
        const box = o.geometry.boundingBox;
        if (!o.isInstancedMesh) {
          boxes.push([box.clone().applyMatrix4(o.matrixWorld), o]);
          return;
        }
        for (let i = 0; i < o.count; i += 1) {
          o.getMatrixAt(i, m);
          boxes.push([
            box.clone().applyMatrix4(m.premultiply(o.matrixWorld)),
            o,
          ]);
        }
      });
    });
    return boxes;
  }

  /**
   * The glare of `point` (world) as `camera` sees it, at `strength`
   * (0..1); hidden while one of `blockers` (from blockersOf) stands in
   * front.
   */
  place(camera, point, strength, blockers = []) {
    const { ndc, at } = this;
    ndc.copy(point).project(camera);
    const inside =
      ndc.z < 1
        ? 1 - smooth(0.78, 1.12, Math.max(Math.abs(ndc.x), Math.abs(ndc.y)))
        : 0;
    let clear = inside > 0 ? 1 : 0;
    if (clear) {
      at.copy(point).sub(camera.position);
      const far = at.length();
      this.ray.set(camera.position, at.divideScalar(far));
      this.ray.far = far;
      const { ray } = this.ray;
      const near = new Set();
      // A box round the eye itself (the deck it looks out from) is skipped:
      // its triangles would be tested every frame, at a cost of milliseconds.
      blockers.forEach(([box, mesh]) => {
        if (box.containsPoint(ray.origin)) return;
        if (ray.intersectBox(box, at) && ray.origin.distanceTo(at) < far) {
          near.add(mesh);
        }
      });
      for (const mesh of near) {
        if (this.ray.intersectObject(mesh, false).length) clear = 0;
      }
    }
    // Eased in and out, so a passing mast does not blink it.
    this.seen += (clear - this.seen) * 0.25;
    const glare = strength * inside * this.seen;
    this.group.visible = glare > 0.002;
    if (!this.group.visible) return;
    // A plane just past the near plane, in world units per frame height.
    const depth = camera.near * 2;
    const tall = 2 * depth * Math.tan((camera.fov * Math.PI) / 360);
    const parent = this.group.parent;
    this.pieces.forEach((piece, i) => {
      const s = this.sprites[i];
      const k = 1 - piece.at;
      s.position
        .set(
          ndc.x * k * tall * 0.5 * camera.aspect,
          ndc.y * k * tall * 0.5,
          -depth
        )
        .applyMatrix4(camera.matrixWorld);
      if (parent) parent.worldToLocal(s.position);
      const [w, h] = Array.isArray(piece.size)
        ? piece.size
        : [piece.size, piece.size];
      s.scale.set(w * tall, h * tall, 1);
      s.material.opacity = piece.alpha * glare;
    });
  }
}
