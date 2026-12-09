// The world the journeys fly through (travelScene.js): the broken Ring laid
// at `WORLD.scale` × its size, flat, its centre the origin (ring-local axes,
// ring/ringShape.js ringPoint), and the ten places (docs/ROTEIRO.md "Os
// lugares") fixed in it: each at its `angle` along the Ring and `offRing` off
// its centre line (places/index.js), facing down the Ring's arc — the way
// the field is "up" there, so the ship lands nosed that way. The campaign
// runs down the arc from the Ring's break: a journey inside a chapter is a
// short hop along it; a new chapter lies far along, behind a jump. The scene
// maps this world so the place the journey goes to sits on the ship's spawn,
// facing its heading: the same place stands in the same spot whether the
// ship leaves it or arrives.

import { RING } from '../ring/ringShape.js';
import { PLACE_SETS } from '../places/index.js';

const DEG = Math.PI / 180;

// proposta 13/11: the Ring laid at `scale` × its size (the size the ship
// skims it at); the opening starts `deep` [out, up] world units beyond the
// first place, out in the dark.
export const WORLD = { scale: 5, deep: [16000, 3000] };

/** Place `id`'s angle along the laid Ring (radians, as ringPoint), if any. */
export function placeAngle(id) {
  const degrees = PLACE_SETS[id]?.angle;
  return degrees === undefined ? undefined : degrees * DEG;
}

/** The laid Ring's radius, world units. */
export const LAID_RADIUS = RING.radius * WORLD.scale;

/**
 * Place `id`'s point in the world and its heading (the field's "up" there,
 * down the Ring's arc, level), into `out` { position, heading } (vectors);
 * the deep space before the first place for an unknown id.
 */
export function placeFrame(id, out) {
  const angle = placeAngle(id);
  if (angle === undefined) {
    placeFrame('debris-wake', out);
    const [far, up] = WORLD.deep;
    const c = Math.cos(placeAngle('debris-wake'));
    const s = Math.sin(placeAngle('debris-wake'));
    // Out past the Ring's break, up the arc from the first place.
    out.position.x += far * (c * 0.3 - s);
    out.position.z += far * (s * 0.3 + c);
    out.position.y += up;
    return out;
  }
  const [side, height] = PLACE_SETS[id]?.offRing ?? [0, 0];
  const r = LAID_RADIUS - side;
  out.position.set(r * Math.cos(angle), height, r * Math.sin(angle));
  out.heading.set(Math.sin(angle), 0, -Math.cos(angle));
  out.angle = angle;
  return out;
}

/**
 * The world's map onto the scene for a journey ending at `to`'s frame on
 * `end` (the ship's spawn, scene) headed `turn` (radians, about y, from −z):
 * a turn about y by `yaw` and a shift.
 */
export class WorldMap {
  constructor(THREE) {
    this.origin = new THREE.Vector3();
    this.end = new THREE.Vector3();
    this.yaw = 0;
  }

  set(to, end, turn) {
    this.origin.copy(to.position);
    this.end.copy(end);
    this.yaw = turn - to.angle;
    return this;
  }

  /** World point `p` into the scene, into `out` (may be `p`). */
  point(p, out) {
    const x = p.x - this.origin.x;
    const z = p.z - this.origin.z;
    const c = Math.cos(this.yaw);
    const s = Math.sin(this.yaw);
    return out.set(
      this.end.x + x * c - z * s,
      this.end.y + p.y - this.origin.y,
      this.end.z + x * s + z * c
    );
  }

  /** World direction `d` into the scene, into `out` (may be `d`). */
  direction(d, out) {
    const c = Math.cos(this.yaw);
    const s = Math.sin(this.yaw);
    return out.set(d.x * c - d.z * s, d.y, d.x * s + d.z * c);
  }
}
