// The places' backdrop sets (docs/ROTEIRO.md "Os lugares"), by the name a
// sector's look gives as `backdrop` (src/content/sectors/). `build` makes the
// set (placeSets.js), `hazeDepth` how deep its surfaces sink into the haze
// (kit.js), `under` its contrast seen through the arena (kit.js, default
// 1), `seed` its scatter; `ring: true` keeps the broken Ring in view
// (a set stands instead of it and of the intact arcs otherwise). `wakes:
// true` where the Ring itself wakes at the win (Null's place, the Crucible);
// elsewhere it sleeps through it and only the set answers.
// Where the place stands in the journeys' world (travel/world.js;
// docs/ROTEIRO.md "Os lugares"): `angle` (proposta 13/11), degrees along the
// laid Ring as ringPoint counts them: the break at RING.stump, 50°, falling
// along the arc to its far end, −112°. Chapter I from near the break down to
// Prime's wall; II round the crack (the modules missing at −23°); III down
// to the far broken end; the Crucible back toward the middle of the arc.
// `offRing` (proposta 12/11), how far from the Ring: [side, height] in world
// units, inward of the laid Ring's centre line (negative: outside its outer
// wall) and over its deck.
// `marks` (proposta 13/11, read from the set's build: its header and
// layers), what the set gives a journey to fly past and to frame
// (travel/marks.js, travelScene.js): `near`, the structure nearest the
// place, which the camera puts in the foreground as the ship leaves or
// comes in (a freighter's spine, the heat stacks, the crystals' tops, the
// shipyard's slips); `sign`, the place's signature shape, which the arrival
// reveals before the ship is in it (the far freighters, the star, the
// planet, the rebuilt arcs); `through`, a hole the ship leaves by (Prime's
// gate: "one hull through"); `view`, where a place whose shape sits under
// the Ring's deck shows past its edge, which the arrival looks out to over
// the ship (the far crystals). Each names a layer of the set and a point in
// its holder's frame: `share` of the layer's bounds, or `at` in its own
// units.

import { buildAssemblyGraveyard } from './assemblyGraveyard.js';
import { buildCrystalChoir } from './crystalChoir.js';
import { buildDebrisWake } from './debrisWake.js';
import { buildDenseCore } from './denseCore.js';
import { buildFurnaceDrift } from './furnaceDrift.js';
import { buildPrimeGate } from './primeGate.js';
import { buildQuarantineGrid } from './quarantineGrid.js';
import { buildSalvageLanes } from './salvageLanes.js';
import { buildTheCrucible } from './theCrucible.js';
import { buildWardensReach } from './wardensReach.js';

export const PLACE_SETS = Object.freeze({
  'debris-wake': {
    build: buildDebrisWake,
    hazeDepth: 7000,
    seed: 11,
    offRing: [6000, 2600],
    angle: 40,
    marks: {
      near: { layer: 3, share: [0.45, 1, 0.5] },
      sign: { layer: 1, share: [0.5, 0.5, 0.5] },
    },
  },
  'salvage-lanes': {
    build: buildSalvageLanes,
    hazeDepth: 2600,
    seed: 12,
    offRing: [2600, 1100],
    angle: 27,
    marks: {
      near: { layer: 2, share: [0.5, 1, 0.45] },
      sign: { layer: 1, share: [0.5, 0.6, 0.5] },
    },
  },
  'prime-gate': {
    build: buildPrimeGate,
    hazeDepth: 1400,
    seed: 13,
    offRing: [-380, -10],
    angle: 14,
    marks: {
      // GATE.at (520, 330) turned with the wall (0.14 about y).
      near: { layer: 0, at: [561, 40, 254] },
      sign: { layer: 0, at: [561, 0, 254] },
      through: { layer: 0, at: [561, 0, 254] },
    },
  },
  'furnace-drift': {
    build: buildFurnaceDrift,
    hazeDepth: 2600,
    under: 0.7,
    seed: 14,
    offRing: [1500, 500],
    angle: -12,
    marks: {
      near: { layer: 2, share: [0.5, 1, 0.5] },
      sign: { layer: 0, share: [0.5, 0.5, 0.5] },
    },
  },
  'crystal-choir': {
    build: buildCrystalChoir,
    hazeDepth: 1800,
    under: 0.7,
    seed: 15,
    offRing: [300, 120],
    angle: -23,
    marks: {
      near: { layer: 0, share: [0.5, 0.85, 0.5] },
      sign: { layer: 0, share: [0.5, 0.6, 0.45] },
      // 1300 down the seam inward of the deck (the set turns 0.32 about y).
      view: { layer: 0, at: [-409, -100, -1234] },
    },
  },
  'dense-core': {
    build: buildDenseCore,
    hazeDepth: 1500,
    seed: 16,
    offRing: [220, 90],
    angle: -34,
    marks: {
      near: { layer: 0, share: [0.5, 0.95, 0.5] },
      sign: { layer: 0, share: [0.5, 0.5, 0.5] },
    },
  },
  'assembly-graveyard': {
    build: buildAssemblyGraveyard,
    hazeDepth: 3200,
    under: 0.6, // the pale steel competed with the ship under the arena
    seed: 17,
    offRing: [1800, 700],
    angle: -62,
    marks: {
      near: { layer: 0, share: [0.35, 0.9, 0.3] },
      sign: { layer: 0, share: [0.6, 0.6, 0.6] },
    },
  },
  'quarantine-grid': {
    build: buildQuarantineGrid,
    hazeDepth: 5000,
    seed: 18,
    offRing: [2600, 1200],
    angle: -78,
    marks: {
      near: { layer: 1, share: [0.5, 1, 0.5] },
      sign: { layer: 0, share: [0.5, 1, 0.5] },
    },
  },
  'wardens-reach': {
    build: buildWardensReach,
    hazeDepth: 1300,
    seed: 19,
    offRing: [600, 240],
    angle: -102,
    marks: {
      near: { layer: 0, share: [0.5, 1, 0.5] },
      sign: { layer: 0, share: [0.5, 0.5, 0.5] },
    },
    ring: true,
    wakes: true,
  },
  'the-crucible': {
    build: buildTheCrucible,
    hazeDepth: 4000,
    under: 0.55,
    seed: 20,
    offRing: [500, 160],
    angle: -48,
    marks: {
      near: { layer: 0, share: [0.5, 0.95, 0.5] },
      sign: { layer: 0, at: [0, 0, 0] },
    },
    wakes: true,
  },
});
