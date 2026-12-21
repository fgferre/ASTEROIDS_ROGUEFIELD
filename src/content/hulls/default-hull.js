// A hull: its collision outline, thruster ports, flight stats (multiplied in
// PlayerSystem.resetStats before the Hangar's modifiers; proposta 18/10) and
// procedural art (see ./lib/panels.js). Listed by src/data/shipModels.js.
import { SHIP_SIZE } from '../../data/constants/physics.js';
import { panelPair, pt } from './lib/panels.js';

const S = SHIP_SIZE;

const visual = {
  accent: 'player',
  panels: [
    // aft plates (braking upgrade): flaps behind the fins
    ...panelPair({
      points: [
        pt(-0.38, -0.26),
        pt(-0.64, -0.44),
        pt(-0.74, -0.38),
        pt(-0.52, -0.2),
      ],
      facing: { x: -0.6, y: -0.8 },
      minLevel: { key: 'braking', value: 1 },
      grow: { key: 'braking', indices: [1, 2], step: pt(-0.05, -0.05) },
    }),
    // swept fins (rcs upgrade grows the span)
    ...panelPair({
      points: [
        pt(0.06, -0.24),
        pt(-0.6, -0.64),
        pt(-0.7, -0.6),
        pt(-0.42, -0.27),
      ],
      facing: { x: -0.3, y: -1 },
      grow: { key: 'rcs', indices: [1, 2], step: pt(-0.045, -0.075) },
      rcsPort: 1,
    }),
    // body
    ...panelPair({
      points: [
        pt(0.3, 0),
        pt(0.3, -0.21),
        pt(-0.28, -0.31),
        pt(-0.5, -0.2),
        pt(-0.5, 0),
      ],
      facing: { x: -0.05, y: -1 },
    }),
    // nose
    ...panelPair({
      points: [pt(1, 0), pt(0.3, 0), pt(0.3, -0.21)],
      facing: { x: 0.5, y: -0.85 },
    }),
  ],
  nozzles: [
    { ...pt(-0.5, -0.12), r: 0.075 * S },
    { ...pt(-0.5, 0.12), r: 0.075 * S },
    { ...pt(-0.5, 0), r: 0.06 * S, minLevel: 3 },
    { ...pt(-0.42, -0.25), r: 0.055 * S, minLevel: 5 },
    { ...pt(-0.42, 0.25), r: 0.055 * S, minLevel: 5 },
  ],
  nozzleLength: 0.14 * S,
  nozzleLengthPerLevel: 0.025 * S,
  // main flame proportions (render3d/player/engines.js, maquete 16/11): the twin flame as it was
  flame: { length: 1, width: 1 },
  retroPorts: [pt(0.3, -0.21), pt(0.3, 0.21)],
  cockpit: { from: pt(0.4, 0), to: pt(0.66, 0), width: 0.07 * S },
  // its worn coat and markings (render3d/hullLivery.js): kept clean, no
  // rust; chip, the colour under its chipped paint
  livery: { code: 'IC-07', wear: 0.45, rust: 0, chip: [92, 98, 106] },
  // layered plates: a needle prow, armoured shoulders and a vented spine,
  // swept blades with a weapon rail at each tip, canards, canted tail fins,
  // twin nacelles
  form: {
    // Recess, wing, body, upper plate and exposed metal (sRGB).
    tones: ['#222d3a', '#536677', '#8797a5', '#bbc7cc', '#d79a4e'],
    body: [
      [1.0, 0, 0.15, 0, 0],
      [0.94, 0.028, 0.152, 0.022, 0.016],
      [0.82, 0.066, 0.156, 0.055, 0.035],
      [0.62, 0.12, 0.162, 0.1, 0.058],
      [0.4, 0.18, 0.168, 0.14, 0.072],
      [0.15, 0.235, 0.172, 0.168, 0.082],
      [-0.1, 0.268, 0.174, 0.175, 0.086],
      [-0.3, 0.27, 0.174, 0.16, 0.085],
      [-0.44, 0.232, 0.174, 0.142, 0.08],
      [-0.5, 0.2, 0.174, 0.13, 0.076],
    ],
    nacelle: 0.28,
    pods: true,
    canards: true,
    canopy: 0.1,
  },
};

export default {
  id: 'default-hull',
  order: 1,
  name: 'Interceptor',
  role: 'Balanced',
  outline: [
    { x: SHIP_SIZE, y: 0 },
    { x: -SHIP_SIZE / 2, y: -SHIP_SIZE / 2 },
    { x: -SHIP_SIZE / 3, y: 0 },
    { x: -SHIP_SIZE / 2, y: SHIP_SIZE / 2 },
  ],
  shieldPadding: 12,
  // The new flight's nose cannon (PlayerSystem.getMuzzlePoint): its muzzle,
  // px ahead of the hull centre, 1.25 past the 3D nose tip (the form's first
  // station × VISUAL_SCALE); render3d/player/guns.js lays its barrels there.
  noseMuzzle: 21.5,
  // Logical units: the 3D hull's own points × VISUAL_SCALE (render3d/hullModel.js),
  // so the sparks leave the drawn ports; left/right are the aft wingtip jets,
  // noseLeft/noseRight the nose jets of the turn couple.
  thrusterPorts: {
    main: { x: -SHIP_SIZE * 0.95, y: 0 },
    aux: { x: SHIP_SIZE * 0.95, y: 0 },
    left: { x: -SHIP_SIZE * 0.81, y: -SHIP_SIZE * 0.86 },
    right: { x: -SHIP_SIZE * 0.81, y: SHIP_SIZE * 0.86 },
    noseLeft: { x: SHIP_SIZE * 0.81, y: -SHIP_SIZE * 0.16 },
    noseRight: { x: SHIP_SIZE * 0.81, y: SHIP_SIZE * 0.16 },
  },
  stats: {
    acceleration: 1,
    maxSpeed: 1,
    maxHealth: 1,
    dashCooldown: 1,
  },
  // Its passive, the Hangar's last line (ui/hangar.js): every kill's combo
  // window grows by `comboWindow` s (ProgressionSystem.comboWindow).
  trait: {
    text: 'Combo window +0.75 s.',
    comboWindow: 0.75, // proposta 20/12
  },
  visual,
};
