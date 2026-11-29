// src/modules/ui/settingsPreview.js

// The live line under a setting: what its current value does on screen. Each
// line is its schema field's `preview`; this file gives it what it reads, the
// quality presets from the same data the renderer uses (qualityPresets.js:
// every key of the preset is listed, so new toggles show up on their own).
// The Settings panel renders it under the field and redraws it on every change.

import { QUALITY_PRESETS, SLOW_FRAME_MS } from '../../core/qualityPresets.js';
import { screenReport } from '../../bootstrap/mobileGuard.js';
import SETTINGS_SCHEMA from '../../data/settingsSchema.js';

// Names for the preset keys that read badly as words; any other key is
// its camelCase split ("surfaceMaps" → "surface maps").
const PRESET_LABELS = {
  smaa: 'SMAA',
  impactPass: 'impact flash',
  surfaceMaps: 'surface detail',
};

const words = (key) =>
  PRESET_LABELS[key] ?? key.replace(/[A-Z]/g, (c) => ` ${c.toLowerCase()}`);

/** One preset's settings: "Bloom 85% · SMAA off · … · 1.25× resolution". */
export function qualityPresetSummary(preset) {
  return Object.entries(QUALITY_PRESETS[preset])
    .map(([key, value]) => {
      if (key === 'bloomScale') return `Bloom ${Math.round(value * 100)}%`;
      if (key === 'debrisCap') return `${value} debris`;
      if (key === 'bloomMips') return `${value} bloom levels`;
      if (key === 'pixelRatio') return `${value}× resolution`;
      return `${words(key)} ${value ? 'on' : 'off'}`;
    })
    .join(' · ');
}

const FIELDS_BY_KEY = new Map(
  SETTINGS_SCHEMA.flatMap((category) =>
    category.fields.map((field) => [field.key, field])
  )
);

/**
 * The preview for `key` at `value` (its schema field's `preview`), or null
 * for fields without one. `context.livePreset` is the preset Auto is running
 * now (null before a run).
 */
export function settingPreview(key, value, context = {}) {
  return (
    FIELDS_BY_KEY.get(key)?.preview?.(value, {
      ...context,
      presetSummary: qualityPresetSummary,
      slowFps: Math.round(1000 / SLOW_FRAME_MS),
      screenReport,
    }) ?? null
  );
}
