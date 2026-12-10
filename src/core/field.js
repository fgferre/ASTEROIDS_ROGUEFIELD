// src/core/field.js
//
// The arena the simulation plays on: its size and the kind of edge it has
// ('wrap': what leaves one side comes back on the other, as in Asteroids;
// 'walls': the ship flies freely inside a closed map, as in Vampire
// Survivors, each kind of thing walled by its own rule: PlayerSystem
// slideAlongWalls, MovementComponent keepInsideWalls, the ship's shots in
// Projectiles; orbs, hearts and pickups were already kept on the field). The
// simulation asks this object at the
// moment it needs the arena, never a copy taken at import, so a stage that
// declares another field changes every reader at once. 800×600 with wrap is
// only today's value. Not the camera's view (core/camera.js) nor the HUD's
// 800×600 screen space (core/viewport.js): those have names of their own.

import { IS_DEV } from './env.js';

const DEFAULT_FIELD = Object.freeze({ width: 800, height: 600, edges: 'wrap' });
const EDGES = Object.freeze(['wrap', 'walls']);
// A field asked for by hand (the dev address) past this many of today's
// fields a side is a typo, not a stage.
const MAX_FIELD_SCALE = 10;

export const field = {
  width: DEFAULT_FIELD.width,
  height: DEFAULT_FIELD.height,
  edges: DEFAULT_FIELD.edges,
  halfWidth: DEFAULT_FIELD.width / 2,
  halfHeight: DEFAULT_FIELD.height / 2,
};

/** Sets the field for a run; with nothing given, today's 800×600 with wrap. */
export function setField({
  width = DEFAULT_FIELD.width,
  height = DEFAULT_FIELD.height,
  edges = DEFAULT_FIELD.edges,
} = {}) {
  field.width = width;
  field.height = height;
  field.edges = edges;
  field.halfWidth = width / 2;
  field.halfHeight = height / 2;
}

/** True for today's field (a run or a recording given it needs no field of its own). */
export function isDefaultField({ width, height, edges }) {
  return (
    width === DEFAULT_FIELD.width &&
    height === DEFAULT_FIELD.height &&
    edges === DEFAULT_FIELD.edges
  );
}

/**
 * The field `?arena=<W>x<H>` and `?edges=wrap|walls` ask for, or null for
 * today's. A size under today's or over MAX_FIELD_SCALE times it, or not
 * read as one, gives today's size; an unknown edge today's edge.
 */
export function fieldFromSearch(search) {
  const params = new URLSearchParams(search);
  const size = /^(\d+)x(\d+)$/.exec(params.get('arena') ?? '');
  const width = Number(size?.[1]);
  const height = Number(size?.[2]);
  const sane =
    width >= DEFAULT_FIELD.width &&
    height >= DEFAULT_FIELD.height &&
    width <= DEFAULT_FIELD.width * MAX_FIELD_SCALE &&
    height <= DEFAULT_FIELD.height * MAX_FIELD_SCALE;
  const edges = params.get('edges');
  const asked = {
    width: sane ? width : DEFAULT_FIELD.width,
    height: sane ? height : DEFAULT_FIELD.height,
    edges: EDGES.includes(edges) ? edges : DEFAULT_FIELD.edges,
  };
  return isDefaultField(asked) ? null : asked;
}

/** The page address's field in a dev build (fieldFromSearch); null in production. */
export function devFieldFromUrl() {
  if (!IS_DEV || typeof window === 'undefined' || !window.location) return null;
  return fieldFromSearch(window.location.search);
}
