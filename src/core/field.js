// src/core/field.js
//
// The arena the simulation plays on: its size and the kind of edge it has
// ('wrap': what leaves one side comes back on the other, as in Asteroids;
// 'walls' is reserved for stages where the ship flies freely inside a closed
// map, and nothing reads it yet). The simulation asks this object at the
// moment it needs the arena, never a copy taken at import, so a stage that
// declares another field changes every reader at once. 800×600 with wrap is
// only today's value. Not the camera's view (core/camera.js) nor the HUD's
// 800×600 screen space (core/viewport.js): those have names of their own.

const DEFAULT_FIELD = Object.freeze({ width: 800, height: 600, edges: 'wrap' });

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
