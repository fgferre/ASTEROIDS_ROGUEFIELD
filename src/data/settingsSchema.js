// The Settings options: each field is one option's whole descriptor.
// To add an option: write its field in its category below (key, type, label,
// description, default; options for a select, min/max/step for a range) and
// one 'category.key' line where it shows in the panel's section table
// (modules/ui/settings/settingsGroups.js), and raise the count of visible
// options in tests/modules/ui/settingsPanel.test.js. Then, only if it needs:
// `inactive(state)` returns why its row is greyed (or null), `preview(value,
// context)` the live line under it, `derive` (and `derivedAs`) its entry in
// the derived preferences, `percent` shows a range as a percentage. The game
// code that uses the value reads it from its category's settings event.
import { DEFAULT_HULL_ID, getAllShipModels } from './shipModels.js';
// Plan 01.07 FIX-05 (fix-pass-2 C7a): import the keybind default constants
// from gameplay.js so the toggle bindings live in a single source of truth.
// The first fix-pass exported these but left settingsSchema.js with the
// hardcoded literals 'KeyG' / 'KeyT'; a future designer change would have
// silently drifted between the two files.
import {
  COMBAT_DEFAULT_KEYBIND_TOGGLE_SPREAD,
  COMBAT_DEFAULT_KEYBIND_TOGGLE_AIM,
} from './constants/gameplay.js';
import { GAMEPAD_BINDINGS } from './constants/gamepad.js';
import {
  DEFAULT_DIFFICULTY,
  DIFFICULTY_IDS,
  DIFFICULTY_LABELS,
} from './difficulty.js';

const DEFAULT_BINDING_METADATA = {
  keyboard: {
    max: 2,
    label: 'Keyboard',
  },
  gamepad: {
    max: 2,
    label: 'Gamepad',
    allowAxis: true,
    threshold: 0.45,
  },
};

const HULL_OPTION_IDS = getAllShipModels().map((hull) => hull.id);

// How a stored value becomes its derived preference (`derive`).
const onUnlessOff = (value) => value !== false;
const numberOrOne = (value) =>
  Number.isFinite(Number(value)) ? Number(value) : 1;

// The grey rules (`inactive`): `state` is { value(category, key),
// pressureRung, aimByNose }, read afresh at every render.
const needsPostProcessing = (state) =>
  state.value('graphics', 'postProcessing') === false
    ? 'Needs Post-Processing.'
    : null;
const ROMAN = ['', 'I', 'II', 'III', 'IV', 'V'];

const title = (word) => word.charAt(0).toUpperCase() + word.slice(1);

const SETTINGS_SCHEMA = [
  {
    id: 'gameplay',
    label: 'Gameplay',
    description: 'Visual feedback and game mechanics adjustments.',
    fields: [
      {
        key: 'selectedHull',
        type: 'select',
        // Picked in the menu and the Hangar; kept out of the Settings panel,
        // so its resets leave it alone.
        hidden: true,
        keepOnReset: true,
        default: DEFAULT_HULL_ID,
        options: HULL_OPTION_IDS,
      },
      {
        key: 'difficulty',
        type: 'select',
        control: 'segmented',
        label: 'Difficulty',
        description:
          'Pilot: softer enemies and hits, thinner fields. Warden: tougher, harder-hitting enemies, denser fields, more XP. Applies from the next run.',
        options: [...DIFFICULTY_IDS],
        optionLabels: { ...DIFFICULTY_LABELS },
        default: DEFAULT_DIFFICULTY,
        inactive: ({ pressureRung: rung }) =>
          rung > 0
            ? `Pressure ${ROMAN[rung] ?? rung} is on, set in the Hangar. Turn it off there to use this.`
            : null,
      },
      {
        key: 'hitMarkers',
        type: 'toggle',
        label: 'Hit Markers',
        description:
          'Sparks and molten fragments where your shots strike metal.',
        default: true,
        derive: onUnlessOff,
      },
      {
        key: 'screenShake',
        type: 'range',
        label: 'Screen Shake Intensity',
        description:
          'Controls camera shake intensity during explosions and collisions.',
        default: 1,
        min: 0,
        max: 1,
        step: 0.1,
        derive: numberOrOne,
      },
      {
        key: 'onboardingTips',
        type: 'toggle',
        label: 'Show Onboarding Tips',
        description:
          'Menu and flight tips on your first visits and runs. Turning this back on shows them again.',
        default: true,
      },
    ],
  },
  {
    id: 'controls',
    label: 'Controls',
    description:
      'Remap main actions for keyboard and gamepad. Changes are saved immediately.',
    fields: [
      {
        key: 'cameraLead',
        type: 'select',
        control: 'segmented',
        label: 'Camera Lead',
        description:
          'Where the Dynamic camera looks ahead: toward your aim, or along the hull.',
        options: ['aim', 'hull'],
        optionLabels: { aim: 'Aim', hull: 'Hull' },
        default: 'aim',
        inactive: (state) =>
          state.value('graphics', 'cameraMode') === 'classic'
            ? 'Only with the Dynamic camera.'
            : null,
        preview: (value) => ({
          text:
            value === 'hull'
              ? 'Hull: the camera looks ahead along the nose.'
              : 'Aim: the camera looks ahead toward your target.',
        }),
      },
      {
        key: 'moveUp',
        type: 'binding',
        label: 'Thrust Forward',
        description: 'Thrust along the nose.',
        default: {
          keyboard: ['KeyW', 'ArrowUp'],
          gamepad: GAMEPAD_BINDINGS.moveUp,
        },
        metadata: {
          keyboard: { ...DEFAULT_BINDING_METADATA.keyboard },
          gamepad: { ...DEFAULT_BINDING_METADATA.gamepad },
        },
      },
      {
        key: 'moveDown',
        type: 'binding',
        label: 'Thrust Back',
        description: 'Reverse thrust along the nose.',
        default: {
          keyboard: ['KeyS', 'ArrowDown'],
          gamepad: GAMEPAD_BINDINGS.moveDown,
        },
        metadata: {
          keyboard: { ...DEFAULT_BINDING_METADATA.keyboard },
          gamepad: { ...DEFAULT_BINDING_METADATA.gamepad },
        },
      },
      {
        key: 'moveLeft',
        type: 'binding',
        label: 'Turn Left',
        description: 'Turns the hull. In Modern flight, slides to port.',
        default: {
          keyboard: ['KeyA', 'ArrowLeft'],
          gamepad: GAMEPAD_BINDINGS.moveLeft,
        },
        metadata: {
          keyboard: { ...DEFAULT_BINDING_METADATA.keyboard },
          gamepad: { ...DEFAULT_BINDING_METADATA.gamepad },
        },
      },
      {
        key: 'moveRight',
        type: 'binding',
        label: 'Turn Right',
        description: 'Turns the hull. In Modern flight, slides to starboard.',
        default: {
          keyboard: ['KeyD', 'ArrowRight'],
          gamepad: GAMEPAD_BINDINGS.moveRight,
        },
        metadata: {
          keyboard: { ...DEFAULT_BINDING_METADATA.keyboard },
          gamepad: { ...DEFAULT_BINDING_METADATA.gamepad },
        },
      },
      {
        key: 'strafeLeft',
        type: 'binding',
        label: 'Strafe Left',
        description:
          'The side jets push the hull to port, the nose held; harder with the RCS System. Holding Space, A does it too.',
        default: {
          keyboard: ['KeyZ'],
          gamepad: GAMEPAD_BINDINGS.strafeLeft,
        },
        metadata: {
          keyboard: { ...DEFAULT_BINDING_METADATA.keyboard },
          gamepad: { ...DEFAULT_BINDING_METADATA.gamepad },
        },
      },
      {
        key: 'strafeRight',
        type: 'binding',
        label: 'Strafe Right',
        description:
          'The side jets push the hull to starboard, the nose held; harder with the RCS System. Holding Space, D does it too.',
        default: {
          keyboard: ['KeyC'],
          gamepad: GAMEPAD_BINDINGS.strafeRight,
        },
        metadata: {
          keyboard: { ...DEFAULT_BINDING_METADATA.keyboard },
          gamepad: { ...DEFAULT_BINDING_METADATA.gamepad },
        },
      },
      {
        key: 'strafeHold',
        type: 'binding',
        label: 'Strafe Hold',
        description:
          'While held (Space on the keys), left and right strafe instead of turning or steering. On a pad, LB and RB strafe on their own.',
        default: {
          keyboard: ['Space'],
          gamepad: GAMEPAD_BINDINGS.strafeHold,
        },
        metadata: {
          keyboard: { ...DEFAULT_BINDING_METADATA.keyboard },
          gamepad: { ...DEFAULT_BINDING_METADATA.gamepad },
        },
      },
      {
        key: 'activateShield',
        type: 'binding',
        label: 'Activate Shield',
        description: 'Deploys energy protection when available.',
        default: {
          keyboard: ['KeyE'],
          gamepad: GAMEPAD_BINDINGS.activateShield,
        },
        metadata: {
          keyboard: { ...DEFAULT_BINDING_METADATA.keyboard },
          gamepad: { ...DEFAULT_BINDING_METADATA.gamepad },
        },
      },
      {
        key: 'dash',
        type: 'binding',
        label: 'Dash',
        description: 'Short burst forward (or backward while braking).',
        default: {
          keyboard: ['ShiftLeft', 'ShiftRight'],
          gamepad: GAMEPAD_BINDINGS.dash,
        },
        metadata: {
          keyboard: { ...DEFAULT_BINDING_METADATA.keyboard },
          gamepad: { ...DEFAULT_BINDING_METADATA.gamepad },
        },
      },
      {
        key: 'pause',
        type: 'binding',
        label: 'Pause / Resume',
        description: 'Freezes game and opens quick menu.',
        default: {
          keyboard: ['Escape', 'KeyP'],
          gamepad: GAMEPAD_BINDINGS.pause,
        },
        metadata: {
          keyboard: { ...DEFAULT_BINDING_METADATA.keyboard },
          gamepad: { ...DEFAULT_BINDING_METADATA.gamepad },
        },
      },
      {
        key: 'openSettings',
        type: 'binding',
        label: 'Open Settings',
        description: 'Direct shortcut to settings panel.',
        default: {
          keyboard: ['F10'],
          gamepad: GAMEPAD_BINDINGS.openSettings,
        },
        metadata: {
          keyboard: { ...DEFAULT_BINDING_METADATA.keyboard },
          gamepad: { ...DEFAULT_BINDING_METADATA.gamepad },
        },
      },
      {
        key: 'toggleFullscreen',
        type: 'binding',
        label: 'Toggle Fullscreen',
        description: 'Enter or leave fullscreen.',
        default: {
          keyboard: ['KeyF'],
          gamepad: [],
        },
        metadata: {
          keyboard: { ...DEFAULT_BINDING_METADATA.keyboard },
          gamepad: { ...DEFAULT_BINDING_METADATA.gamepad },
        },
      },
      {
        key: 'confirm',
        type: 'binding',
        label: 'Confirm / Interact',
        description: 'Confirm selections in menus and dialogs.',
        default: {
          keyboard: ['Enter', 'Space'],
          gamepad: GAMEPAD_BINDINGS.confirm,
        },
        metadata: {
          keyboard: { ...DEFAULT_BINDING_METADATA.keyboard },
          gamepad: { ...DEFAULT_BINDING_METADATA.gamepad },
        },
      },
      {
        key: 'toggleSpreadMode',
        type: 'binding',
        label: 'Toggle Spread Mode',
        description: 'Switch between concentrated and fan burst shape.',
        default: {
          keyboard: [COMBAT_DEFAULT_KEYBIND_TOGGLE_SPREAD],
          gamepad: GAMEPAD_BINDINGS.toggleSpreadMode,
        },
        metadata: {
          keyboard: { ...DEFAULT_BINDING_METADATA.keyboard },
          gamepad: { ...DEFAULT_BINDING_METADATA.gamepad },
        },
      },
      {
        key: 'toggleAimMode',
        type: 'binding',
        label: 'Toggle Aim Mode',
        description:
          "After the Auto Turret card: switch between the turret's own aim and aiming by the nose.",
        default: {
          keyboard: [COMBAT_DEFAULT_KEYBIND_TOGGLE_AIM],
          gamepad: GAMEPAD_BINDINGS.toggleAimMode,
        },
        inactive: (state) =>
          state.aimByNose ? 'Works after the Auto Turret card.' : null,
        metadata: {
          keyboard: { ...DEFAULT_BINDING_METADATA.keyboard },
          gamepad: { ...DEFAULT_BINDING_METADATA.gamepad },
        },
      },
      {
        key: 'touchControls',
        type: 'select',
        control: 'segmented',
        label: 'Touch Controls',
        description:
          'Auto: the stick and buttons show when a finger touches the screen, and hide when you press a key. Always: they stay, and a mouse can work them, for screens that send touches as a mouse.',
        options: ['auto', 'always'],
        optionLabels: { auto: 'Auto', always: 'Always' },
        default: 'auto',
        preview: (value, { screenReport }) => {
          const { pointer, touchPoints, lastPress } = screenReport();
          return {
            text: `This screen says: ${pointer} pointer · ${touchPoints} touch points · last press: ${lastPress}`,
          };
        },
      },
      {
        key: 'vibration',
        type: 'toggle',
        label: 'Gamepad Vibration',
        description:
          'Rumble on hull hits, dashes and Warden arrivals. Off with Reduce Motion.',
        default: true,
        inactive: (state) =>
          state.value('accessibility', 'reducedMotion') === true
            ? 'Off while Reduce Motion is on.'
            : null,
      },
      {
        key: 'stickSensitivity',
        type: 'select',
        control: 'segmented',
        label: 'Stick Sensitivity',
        description:
          'Gamepad: how hard the engines push with the stick part-way. Low: gentler at small tilts, for fine moves. High: the push grows as far as the stick leans. Full tilt is full push on all three.',
        options: ['low', 'medium', 'high'],
        optionLabels: { low: 'Low', medium: 'Medium', high: 'High' },
        default: 'medium',
      },
    ],
  },
  {
    id: 'video',
    label: 'Interface',
    description: 'Customize HUD layout and scaling.',
    fields: [
      {
        key: 'fullscreen',
        type: 'toggle',
        label: 'Fullscreen',
        description: 'Fill the whole screen. Esc leaves it.',
        default: false,
      },
      {
        key: 'hudScale',
        type: 'range',
        label: 'HUD Scale',
        description: 'Adjust size of interface elements.',
        default: 1,
        min: 0.8,
        max: 1.3,
        step: 0.05,
        percent: true,
        derive: numberOrOne,
      },
      // The active layout: a built-in preset's id (data/ui/hudPresets.js)
      // or one of `hudPresets`' (modules/ui/hud/editor/layoutStore.js).
      {
        key: 'hudLayout',
        type: 'hudLayout',
        label: 'HUD Layout',
        description:
          'Instrument: fine instruments that fade until needed. Classic: the panels from before. Minimal: the least on screen. Then your own layouts.',
        default: 'instrument',
      },
      // The player's own layouts, saved from the HUD editor; a reset of
      // the Interface tab keeps them.
      {
        key: 'hudPresets',
        type: 'hudPresets',
        label: 'HUD Edit Mode',
        description:
          'Move, resize and swap every instrument on the live HUD, then save it as your own layout or share it as a code.',
        default: [],
        keepOnReset: true,
      },
      {
        key: 'damageFlash',
        type: 'toggle',
        label: 'Damage Flash',
        description: 'Enable/disable white screen flash when taking damage.',
        default: true,
        derive: onUnlessOff,
      },
    ],
  },
  {
    id: 'graphics',
    label: 'Graphics',
    description: 'Visual quality and post-processing effects.',
    fields: [
      {
        key: 'quality',
        type: 'select',
        control: 'segmented',
        label: 'Quality',
        description:
          'Auto lowers the 3D detail when frames get slow and raises it back when they recover.',
        options: ['auto', 'ultra', 'high', 'medium', 'low'],
        optionLabels: {
          auto: 'Auto',
          ultra: 'Ultra',
          high: 'High',
          medium: 'Medium',
          low: 'Low',
        },
        default: 'auto',
        // `context.livePreset` is the preset Auto is running now (null before
        // a run); settingsPreview.js adds the presets' summary and Auto's fps.
        preview: (value, { livePreset, presetSummary, slowFps }) => {
          if (value !== 'auto') {
            return { text: `${title(value)}: ${presetSummary(value)}` };
          }
          const preset = livePreset || 'ultra';
          const now = livePreset ? 'Running' : 'Starts at';
          return {
            text: `Auto: ${now} ${title(preset)}, one step down below ${slowFps} fps. ${presetSummary(preset)}`,
          };
        },
      },
      {
        key: 'postProcessing',
        type: 'toggle',
        label: 'Post-Processing',
        description: 'Enable advanced visual effects pipeline.',
        default: true,
        derive: onUnlessOff,
      },
      {
        key: 'bloom',
        type: 'toggle',
        label: 'Bloom',
        description:
          'Intense glow effect on lasers, thrusters, and explosions.',
        default: true,
        inactive: needsPostProcessing,
        preview: (value) => {
          const on = value !== false;
          return {
            text: on
              ? 'Glow on: shots, thrusters and blasts bloom.'
              : 'Glow off: flat light on shots and thrusters.',
            glow: on,
          };
        },
        derive: onUnlessOff,
      },
      {
        key: 'bloomIntensity',
        type: 'select',
        control: 'segmented',
        label: 'Bloom Intensity',
        description:
          'How strong the glow is. Turn Bloom off above to remove it.',
        options: ['low', 'normal', 'high'],
        optionLabels: { low: 'Low', normal: 'Normal', high: 'High' },
        default: 'normal',
        inactive: (state) =>
          needsPostProcessing(state) ??
          (state.value('graphics', 'bloom') === false
            ? 'Turn Bloom on to adjust it.'
            : null),
      },
      {
        key: 'chromaticAberration',
        type: 'toggle',
        label: 'Chromatic Aberration',
        description: 'Simulates lens distortion at screen edges.',
        default: true,
        inactive: needsPostProcessing,
        derive: onUnlessOff,
      },
      {
        key: 'antialiasing',
        type: 'select',
        label: 'Anti-aliasing',
        description: 'Reduces jagged edges.',
        options: ['None', 'SMAA'],
        default: 'SMAA',
        inactive: needsPostProcessing,
        derive: (value) => value,
      },
      {
        key: 'cameraMode',
        type: 'select',
        control: 'segmented',
        label: 'Camera',
        description:
          'Dynamic leads toward your aim, pulls out in crowds and frames bosses; Classic is the plain follow.',
        options: ['dynamic', 'classic'],
        optionLabels: { dynamic: 'Dynamic', classic: 'Classic' },
        default: 'dynamic',
        preview: (value) => ({
          text:
            value === 'classic'
              ? 'Classic: the plain follow, no look-ahead or zoom.'
              : 'Dynamic: leads your aim, zooms out in crowds, frames bosses.',
        }),
      },
    ],
  },
  {
    id: 'audio',
    label: 'Audio',
    description: 'Adjust game audio mix, individual volumes, and mute options.',
    fields: [
      {
        key: 'muteAll',
        type: 'toggle',
        label: 'Mute All',
        description: 'Immediately stop all sound output.',
        default: false,
      },
      {
        key: 'masterVolume',
        type: 'range',
        label: 'Master Volume',
        description: 'Controls global volume for all channels.',
        default: 0.7,
        min: 0,
        max: 1,
        step: 0.05,
      },
      {
        key: 'musicVolume',
        type: 'range',
        label: 'Music Volume',
        description: 'Sets intensity of ambient music and thematic tracks.',
        default: 0.6,
        min: 0,
        max: 1,
        step: 0.05,
      },
      {
        key: 'effectsVolume',
        type: 'range',
        label: 'SFX Volume',
        description:
          'Affects shots, explosions, XP collection, and instant effects.',
        default: 0.85,
        min: 0,
        max: 1,
        step: 0.05,
      },
      {
        key: 'voiceVolume',
        type: 'range',
        label: 'Voice Volume',
        description: 'The spoken transmissions. At zero the voices are off.',
        default: 1,
        min: 0,
        max: 1,
        step: 0.05,
      },
    ],
  },
  {
    id: 'accessibility',
    label: 'Accessibility',
    description: 'Options to reduce visual discomfort and reinforce game cues.',
    fields: [
      {
        key: 'reducedMotion',
        type: 'toggle',
        label: 'Reduce Motion',
        description: 'Attenuates effects like screen shake and rapid flashes.',
        default: false,
        derive: Boolean,
      },
      {
        key: 'reduceFlashing',
        type: 'toggle',
        label: 'Reduce Flashing',
        description:
          'Softens screen flashes, lens kicks and the shield break to under a third, and never strobes.',
        default: false,
      },
      {
        key: 'textScale',
        type: 'select',
        control: 'segmented',
        label: 'Text Size',
        description:
          'Scales HUD text and the level-up, pause and recap screens.',
        options: ['0.9', '1', '1.15', '1.3'],
        optionLabels: { 0.9: '90%', 1: '100%', 1.15: '115%', 1.3: '130%' },
        default: '1',
      },
      {
        key: 'highContrastHud',
        type: 'toggle',
        label: 'High Contrast HUD',
        description: 'Opaque HUD panels, thicker outlines and brighter labels.',
        default: false,
        derivedAs: 'contrast',
        derive: (on) => (on ? 'high' : 'normal'),
      },
      {
        key: 'largeSubtitles',
        type: 'toggle',
        label: 'Large Subtitles',
        description: 'Makes transmission lines bigger, on top of Text Size.',
        default: false,
      },
      {
        key: 'colorBlindPalette',
        type: 'toggle',
        label: 'Colorblind Mode',
        description:
          'Card rarities, upgrade families and threats in colors that stay apart with color blindness.',
        default: false,
        derivedAs: 'colorVision',
        derive: (on) => (on ? 'assist' : 'standard'),
      },
    ],
  },
];

/**
 * The derived preferences 'settings-visual-changed' carries: each field with
 * a `derive`, under `derivedAs` or its key, from `valuesByCategory`.
 */
export function deriveVisualPreferences(valuesByCategory = {}) {
  return Object.fromEntries(
    SETTINGS_SCHEMA.flatMap((category) =>
      category.fields
        .filter((field) => field.derive)
        .map((field) => [
          field.derivedAs ?? field.key,
          field.derive(valuesByCategory[category.id]?.[field.key]),
        ])
    )
  );
}

export function getSettingsSchema() {
  return SETTINGS_SCHEMA;
}

export default SETTINGS_SCHEMA;
