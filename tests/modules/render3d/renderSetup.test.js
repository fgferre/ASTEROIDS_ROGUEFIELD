import { describe, expect, it } from 'vitest';
import { QUALITY_PRESETS } from '../../../src/core/qualityPresets.js';
import {
  applyQualityToChain,
  readGraphics,
} from '../../../src/modules/render3d/renderSetup.js';

describe('a preset and the Graphics settings on a post chain', () => {
  const chainOn = (preset, values) => {
    const view = {
      bloomPass: { enabled: true, nMips: preset.bloomMips },
      smaaPass: { enabled: true },
      biomes: { targets: {}, applied: 'x' },
      width: 800,
      height: 600,
    };
    applyQualityToChain(view, preset, readGraphics(values));
    return view;
  };

  it('runs SMAA and the grain only where the preset has them', () => {
    const high = chainOn(QUALITY_PRESETS.high, {});
    expect([high.smaaPass.enabled, high.grain, high.kicks]).toEqual([
      true,
      true,
      true,
    ]);
    const low = chainOn(QUALITY_PRESETS.low, {});
    expect([low.smaaPass.enabled, low.grain, low.kicks]).toEqual([
      false,
      false,
      false,
    ]);
    expect(low.bloomPass.enabled).toBe(true);
    expect(low.biomes.applied).toBeNull();
  });

  it('drops every effect with Post-Processing off, the bloom with Bloom off', () => {
    const off = chainOn(QUALITY_PRESETS.ultra, { postProcessing: false });
    expect([off.bloomPass.enabled, off.smaaPass.enabled, off.grain]).toEqual([
      false,
      false,
      false,
    ]);
    const noBloom = chainOn(QUALITY_PRESETS.ultra, { bloom: false });
    expect(noBloom.bloomPass.enabled).toBe(false);
    expect(noBloom.smaaPass.enabled).toBe(true);
  });
});
