// src/modules/ui/settings/settingsGroups.js
//
// How Settings presents the schema: six sections, each a list of groups
// (a small-caps title over rows) and folds (a <details> of rows). Only the
// layout lives here: every field keeps the category it is stored under.
// A field is 'category.key'. `bindings: true` marks the Controls group whose
// rows follow the Keyboard | Gamepad switch. Touch Controls shows only on a
// screen that does not declare touch (a phone or tablet always plays by it).
// Why a row is greyed is its schema field's own rule (`inactive`).

import SETTINGS_SCHEMA from '../../../data/settingsSchema.js';
import { declaresTouch } from '../../../bootstrap/mobileGuard.js';

export const SETTINGS_SECTIONS = [
  {
    id: 'game',
    title: 'Game & camera',
    sub: 'Run and viewpoint',
    intro: 'Prepare the next run and choose how the camera follows you.',
    groups: [
      {
        title: 'Next run',
        fields: ['gameplay.difficulty', 'gameplay.onboardingTips'],
      },
      {
        title: 'Camera',
        fields: ['graphics.cameraMode', 'controls.cameraLead'],
      },
    ],
  },
  {
    id: 'controls',
    title: 'Controls',
    sub: 'Movement and bindings',
    intro: 'Assign keyboard or gamepad inputs.',
    groups: [
      {
        title: 'Handling',
        fields: [
          ...(declaresTouch() ? [] : ['controls.touchControls']),
          'controls.vibration',
          'controls.stickSensitivity',
        ],
      },
      {
        title: 'Bindings',
        bindings: true,
        folds: [
          {
            title: 'Movement',
            open: true,
            fields: [
              'controls.moveUp',
              'controls.moveDown',
              'controls.moveLeft',
              'controls.moveRight',
              'controls.strafeLeft',
              'controls.strafeRight',
              'controls.strafeHold',
            ],
          },
          {
            title: 'Combat',
            fields: [
              'controls.activateShield',
              'controls.dash',
              'controls.toggleSpreadMode',
              'controls.toggleAimMode',
            ],
          },
          {
            title: 'Menus',
            fields: [
              'controls.pause',
              'controls.openSettings',
              'controls.toggleFullscreen',
              'controls.confirm',
            ],
          },
        ],
      },
    ],
  },
  {
    id: 'hud',
    title: 'HUD & text',
    sub: 'Readability and layout',
    intro:
      'Size the instruments and text separately. Keep the information you need.',
    groups: [
      {
        title: 'Size & layout',
        fields: [
          'video.hudScale',
          'accessibility.textScale',
          'video.hudLayout',
          'video.hudPresets',
        ],
      },
      {
        title: 'Combat information',
        fields: ['gameplay.hitMarkers'],
      },
    ],
  },
  {
    id: 'graphics',
    title: 'Graphics',
    sub: 'Display and effects',
    intro: 'Choose overall quality first. Individual effects are below.',
    groups: [
      {
        title: 'Display',
        fields: ['video.fullscreen', 'graphics.quality'],
        folds: [
          {
            title: 'Individual effects',
            fields: [
              'graphics.postProcessing',
              'graphics.bloom',
              'graphics.bloomIntensity',
              'graphics.chromaticAberration',
              'graphics.antialiasing',
            ],
          },
        ],
      },
    ],
  },
  {
    id: 'audio',
    title: 'Audio',
    sub: 'Music, effects and voices',
    intro:
      'Master changes every channel. Use the other sliders to balance the mix.',
    groups: [
      {
        title: 'Output',
        fields: ['audio.muteAll', 'audio.masterVolume'],
      },
      {
        title: 'Mix',
        fields: [
          'audio.musicVolume',
          'audio.effectsVolume',
          'audio.voiceVolume',
        ],
      },
    ],
  },
  {
    id: 'accessibility',
    title: 'Accessibility',
    sub: 'Comfort and visual cues',
    intro: 'Adjust movement, flashes and the visibility of game cues.',
    groups: [
      {
        title: 'Motion & flashes',
        fields: [
          'accessibility.reducedMotion',
          'gameplay.screenShake',
          'accessibility.reduceFlashing',
          'video.damageFlash',
        ],
      },
      {
        title: 'Visual cues',
        fields: [
          'accessibility.highContrastHud',
          'accessibility.largeSubtitles',
          'accessibility.colorBlindPalette',
        ],
      },
    ],
  },
];

/** Every 'category.key' a section shows, in order. */
export function sectionFieldRefs(section) {
  return section.groups.flatMap((group) => [
    ...(group.fields ?? []),
    ...(group.folds ?? []).flatMap((fold) => fold.fields),
  ]);
}

export function splitFieldRef(ref) {
  const dot = ref.indexOf('.');
  return { categoryId: ref.slice(0, dot), key: ref.slice(dot + 1) };
}

const FIELDS_BY_REF = new Map(
  SETTINGS_SCHEMA.flatMap((category) =>
    category.fields.map((field) => [`${category.id}.${field.key}`, field])
  )
);

/**
 * Why a field is greyed, or null: its schema field's `inactive` rule.
 * `state`: { value(category, key), pressureRung, aimByNose }.
 */
export function inactiveReason(ref, state) {
  return FIELDS_BY_REF.get(ref)?.inactive?.(state) ?? null;
}
