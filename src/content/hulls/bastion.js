// A hull (see default-hull.js). Bastion: a broad delta with a blunt prow and a
// heavy flat stern, layered armour plates on the shoulders edged in amber,
// twin amber thrusters and darker steel plates (playerMirror.js reads `armor`
// and `albedo`).
import { SHIP_SIZE } from '../../data/constants/physics.js';
import { panelPair, pt } from './lib/panels.js';

const S = SHIP_SIZE;

const BASTION_ALBEDO = 0.7; // proposta 18/10: share of the Interceptor's tones
const visual = {
  accent: 'shot',
  albedo: BASTION_ALBEDO,
  panels: [
    ...panelPair({
      points: [
        pt(-0.68, -0.44),
        pt(-0.92, -0.64),
        pt(-1.0, -0.58),
        pt(-0.8, -0.38),
      ],
      facing: { x: -0.6, y: -0.8 },
      minLevel: { key: 'braking', value: 1 },
      grow: { key: 'braking', indices: [1, 2], step: pt(-0.04, -0.05) },
    }),
    // delta wings: leading edge from the shoulder to the tip
    ...panelPair({
      points: [
        pt(0.42, -0.24),
        pt(-0.58, -0.9),
        pt(-0.72, -0.86),
        pt(-0.62, -0.36),
      ],
      facing: { x: -0.25, y: -1 },
      grow: { key: 'rcs', indices: [1, 2], step: pt(-0.03, -0.05) },
      rcsPort: 1,
    }),
    // body, wide to the flat stern
    ...panelPair({
      points: [
        pt(0.42, 0),
        pt(0.42, -0.24),
        pt(-0.62, -0.36),
        pt(-0.84, -0.3),
        pt(-0.84, 0),
      ],
      facing: { x: -0.05, y: -1 },
    }),
    // prow
    ...panelPair({
      points: [pt(0.98, 0), pt(0.42, 0), pt(0.42, -0.24)],
      facing: { x: 0.4, y: -0.9 },
    }),
    // shoulder armour over the wing roots
    ...panelPair({
      points: [pt(0.36, -0.2), pt(0, -0.5), pt(-0.42, -0.6), pt(-0.36, -0.26)],
      facing: { x: 0.35, y: -0.95 },
      armor: true,
    }),
  ],
  nozzles: [
    { ...pt(-0.84, -0.17), r: 0.085 * S },
    { ...pt(-0.84, 0.17), r: 0.085 * S },
    { ...pt(-0.84, 0), r: 0.065 * S, minLevel: 3 },
  ],
  nozzleLength: 0.13 * S,
  nozzleLengthPerLevel: 0.025 * S,
  // main flame proportions (render3d/player/engines.js, maquete 16/11): wide, short, heavy
  flame: { length: 0.75, width: 1.3 },
  retroPorts: [pt(0.42, -0.24), pt(0.42, 0.24)],
  cockpit: { from: pt(0.48, 0), to: pt(0.72, 0), width: 0.08 * S },
  // its worn coat and markings (render3d/hullLivery.js): the most worn,
  // rust round its screws and in its seams; chip, the colour under its
  // chipped paint
  livery: { code: 'BX-03', wear: 1, rust: 1, chip: [168, 170, 172] },
  // a blunt, slab-sided body on a flat belly, thick delta wings, armour
  // slabs on the shoulders, stabilisers with the braking upgrade
  form: {
    // Recess, wing, body, upper plate and exposed metal (sRGB).
    tones: ['#1d252e', '#35414e', '#4c5965', '#707d86', '#ac8657'],
    body: [
      [0.985, 0, 0.17, 0, 0],
      [0.97, 0.05, 0.17, 0.035, 0.03],
      [0.93, 0.095, 0.172, 0.07, 0.055],
      [0.84, 0.13, 0.175, 0.1, 0.075],
      [0.65, 0.185, 0.18, 0.145, 0.095],
      [0.42, 0.24, 0.183, 0.18, 0.105],
      [0.1, 0.3, 0.186, 0.205, 0.11],
      [-0.3, 0.335, 0.186, 0.21, 0.11],
      [-0.62, 0.34, 0.186, 0.2, 0.11],
      [-0.78, 0.315, 0.186, 0.19, 0.105],
      [-0.84, 0.3, 0.186, 0.185, 0.1],
    ],
    nacelle: 0.3,
    pods: true,
    canopy: 0.09,
  },
};

export default {
  id: 'bastion',
  order: 3,
  name: 'Bastion',
  role: 'Tough, slow',
  outline: [
    { x: SHIP_SIZE * 0.98, y: 0 },
    { x: SHIP_SIZE * 0.42, y: -SHIP_SIZE * 0.24 },
    { x: -SHIP_SIZE * 0.58, y: -SHIP_SIZE * 0.9 },
    { x: -SHIP_SIZE * 0.72, y: -SHIP_SIZE * 0.86 },
    { x: -SHIP_SIZE * 0.62, y: -SHIP_SIZE * 0.36 },
    { x: -SHIP_SIZE * 0.84, y: -SHIP_SIZE * 0.3 },
    { x: -SHIP_SIZE * 0.84, y: SHIP_SIZE * 0.3 },
    { x: -SHIP_SIZE * 0.62, y: SHIP_SIZE * 0.36 },
    { x: -SHIP_SIZE * 0.72, y: SHIP_SIZE * 0.86 },
    { x: -SHIP_SIZE * 0.58, y: SHIP_SIZE * 0.9 },
    { x: SHIP_SIZE * 0.42, y: SHIP_SIZE * 0.24 },
  ],
  shieldPadding: 14,
  // The new flight's nose cannon (PlayerSystem.getMuzzlePoint): its muzzle,
  // px ahead of the hull centre, 1.25 past the 3D nose tip (the form's first
  // station × VISUAL_SCALE); render3d/player/guns.js lays its barrels there.
  noseMuzzle: 21.2,
  // Logical units: the 3D hull's own points × VISUAL_SCALE (render3d/hullModel.js),
  // so the sparks leave the drawn ports; left/right are the aft wingtip jets,
  // noseLeft/noseRight the nose jets of the turn couple.
  thrusterPorts: {
    main: { x: -SHIP_SIZE * 1.0, y: 0 },
    aux: { x: SHIP_SIZE * 1.0, y: 0 },
    left: { x: -SHIP_SIZE * 0.78, y: -SHIP_SIZE * 1.21 },
    right: { x: -SHIP_SIZE * 0.78, y: SHIP_SIZE * 1.21 },
    noseLeft: { x: SHIP_SIZE * 0.92, y: -SHIP_SIZE * 0.22 },
    noseRight: { x: SHIP_SIZE * 0.92, y: SHIP_SIZE * 0.22 },
  },
  // proposta 18/10: the heavy hull also waits longer between dashes.
  stats: {
    acceleration: 0.85,
    maxSpeed: 0.9,
    maxHealth: 1.35,
    dashCooldown: 1.2,
  },
  // Its passive, the Hangar's last line (ui/hangar.js): a hit from within
  // `arc` degrees round the nose (half each side) loses `reduction` of what
  // passes the shield (PlayerSystem.bowArmorFactor).
  trait: {
    text: 'Hits on the bow do 30% less damage.',
    bowArmor: {
      arc: 120, // proposta 20/12
      reduction: 0.3, // proposta 20/12
    },
  },
  visual,
};
