// Each kind of rule an option's schema field carries (src/data/settingsSchema.js):
// `derive` (the derived preferences SettingsSystem broadcasts and the panel
// applies), `inactive` (why a row is greyed) and `preview` (the line under
// it). The values are the ones the hand-written code gave before the rules
// moved into the schema (tenth audit, 28/11); settingsPanel.test.js covers
// the rest of the grey rules and the quality and Bloom previews.

import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { installDomStubs } from '../../__helpers__/domStubs.js';
import { createEventBusMock } from '../../__helpers__/mocks.js';
import SETTINGS_SCHEMA, {
  deriveVisualPreferences,
} from '../../../src/data/settingsSchema.js';
import SettingsSystem from '../../../src/modules/SettingsSystem.js';
import { SettingsPanel } from '../../../src/modules/ui/SettingsPanel.js';
import { settingPreview } from '../../../src/modules/ui/settingsPreview.js';
import { inactiveReason } from '../../../src/modules/ui/settings/settingsGroups.js';

const STORAGE_KEY = 'astro:settings:v1';

const DEFAULT_DERIVED = {
  contrast: 'normal',
  colorVision: 'standard',
  reducedMotion: false,
  hudScale: 1,
  screenShake: 1,
  damageFlash: true,
  postProcessing: true,
  bloom: true,
  chromaticAberration: true,
  antialiasing: 'SMAA',
  hitMarkers: true,
};

function settingsFrom(stored) {
  localStorage.removeItem(STORAGE_KEY);
  if (stored) localStorage.setItem(STORAGE_KEY, JSON.stringify(stored));
  return new SettingsSystem({ eventBus: createEventBusMock() });
}

// What the panel applies to the page from `values`.
function panelApplied(values) {
  const seen = {};
  const panel = Object.create(SettingsPanel.prototype);
  panel.applyAccessibilitySettings = (_values, derived) => {
    seen.contrast = derived.contrast;
    seen.reducedMotion = derived.reducedMotion;
    seen.colorVision = derived.colorVision;
  };
  panel.applyVideoSettings = (derived) => {
    seen.hudScale = derived.hudScale;
  };
  panel.applyVisualPreferences(values);
  return seen;
}

describe('Settings options read from their schema descriptor', () => {
  let restoreDom;
  beforeEach(() => {
    restoreDom = installDomStubs();
  });
  afterEach(() => {
    localStorage.removeItem(STORAGE_KEY);
    restoreDom();
  });

  it('derives the eleven preferences from the defaults and from a save', () => {
    expect(settingsFrom(null).getVisualPreferences().derived).toEqual(
      DEFAULT_DERIVED
    );
    const off = settingsFrom({
      accessibility: {
        highContrastHud: true,
        colorBlindPalette: true,
        reducedMotion: true,
      },
      video: { hudScale: 0.8, damageFlash: false },
      graphics: {
        postProcessing: false,
        bloom: false,
        chromaticAberration: false,
        antialiasing: 'None',
      },
      gameplay: { screenShake: 0, hitMarkers: false },
    });
    expect(off.getVisualPreferences().derived).toEqual({
      contrast: 'high',
      colorVision: 'assist',
      reducedMotion: true,
      hudScale: 0.8,
      screenShake: 0,
      damageFlash: false,
      postProcessing: false,
      bloom: false,
      chromaticAberration: false,
      antialiasing: 'None',
      hitMarkers: false,
    });
  });

  it('derives from values no save normalised: only false turns a flag off', () => {
    expect(deriveVisualPreferences({})).toEqual({
      ...DEFAULT_DERIVED,
      antialiasing: undefined,
    });
    expect(
      deriveVisualPreferences({
        accessibility: {
          highContrastHud: 'no',
          colorBlindPalette: 0,
          reducedMotion: 'x',
        },
        video: { hudScale: 'abc', damageFlash: null },
        graphics: { postProcessing: 0, chromaticAberration: 'false' },
        gameplay: { screenShake: '0.5', hitMarkers: false },
      })
    ).toEqual({
      ...DEFAULT_DERIVED,
      contrast: 'high',
      reducedMotion: true,
      screenShake: 0.5,
      antialiasing: undefined,
      hitMarkers: false,
    });
  });

  it('applies the same preferences at boot as from the broadcast', () => {
    const visual = settingsFrom({
      accessibility: { highContrastHud: true, colorBlindPalette: true },
      video: { hudScale: 1.3 },
    }).getVisualPreferences();
    const expected = {
      contrast: 'high',
      colorVision: 'assist',
      reducedMotion: false,
      hudScale: 1.3,
    };
    expect(panelApplied(visual)).toEqual(expected);
    expect(
      panelApplied({ accessibility: visual.accessibility, video: visual.video })
    ).toEqual(expected);
  });

  it('greys Bloom Intensity for Post-Processing first, then for Bloom', () => {
    const state = (graphics) => ({
      value: (categoryId, key) =>
        categoryId === 'graphics' ? graphics[key] : undefined,
    });
    const reason = (graphics) =>
      inactiveReason('graphics.bloomIntensity', state(graphics));
    expect(reason({ postProcessing: false, bloom: false })).toBe(
      'Needs Post-Processing.'
    );
    expect(reason({ postProcessing: true, bloom: false })).toBe(
      'Turn Bloom on to adjust it.'
    );
    expect(reason({ postProcessing: true, bloom: true })).toBeNull();
  });

  it('greys vibration, the aim toggle and a Pressure past the numerals', () => {
    const state = {
      value: (categoryId, key) =>
        categoryId === 'accessibility' && key === 'reducedMotion',
      pressureRung: 7,
      aimByNose: true,
    };
    expect(inactiveReason('controls.vibration', state)).toBe(
      'Off while Reduce Motion is on.'
    );
    expect(inactiveReason('controls.toggleAimMode', state)).toBe(
      'Works after the Auto Turret card.'
    );
    expect(inactiveReason('gameplay.difficulty', state)).toBe(
      'Pressure 7 is on, set in the Hangar. Turn it off there to use this.'
    );
    expect(inactiveReason('audio.masterVolume', state)).toBeNull();
  });

  it('previews the camera choices and what the screen declares', () => {
    expect(settingPreview('cameraMode', 'classic').text).toBe(
      'Classic: the plain follow, no look-ahead or zoom.'
    );
    expect(settingPreview('cameraMode', 'dynamic').text).toBe(
      'Dynamic: leads your aim, zooms out in crowds, frames bosses.'
    );
    expect(settingPreview('cameraLead', 'hull').text).toBe(
      'Hull: the camera looks ahead along the nose.'
    );
    expect(settingPreview('cameraLead', 'aim').text).toBe(
      'Aim: the camera looks ahead toward your target.'
    );
    expect(settingPreview('touchControls', 'auto').text).toMatch(
      /^This screen says: \w+ pointer · \w+ touch points · last press: \w+$/
    );
    const withPreview = SETTINGS_SCHEMA.flatMap((category) =>
      category.fields.filter((field) => field.preview).map((field) => field.key)
    );
    expect(withPreview.sort()).toEqual([
      'bloom',
      'cameraLead',
      'cameraMode',
      'quality',
      'touchControls',
    ]);
  });
});
