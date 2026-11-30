import { describe, expect, it, vi } from 'vitest';
import { QUALITY_PRESETS } from '../../../src/core/qualityPresets.js';
import {
  applyQualityToChain,
  applyQualityToLights,
  createRenderer,
  readGraphics,
} from '../../../src/modules/render3d/renderSetup.js';
import THREE from '../../../src/modules/render3d/three.js';

describe('the renderer', () => {
  it('lets three make its context, with the attributes the game asks for', () => {
    const canvas = { getContext: vi.fn() };
    // Called with `new`: a function, not an arrow (Vitest 4).
    const WebGLRenderer = vi.fn(function (parameters) {
      this.parameters = parameters;
      this.setClearColor = vi.fn();
      this.info = {};
    });
    const fake = Object.assign(Object.create(THREE), { WebGLRenderer });
    const renderer = createRenderer(fake, canvas);
    // three listens for a lost context before it makes one; a context
    // made here first would come before that listener
    expect(canvas.getContext).not.toHaveBeenCalled();
    expect(renderer.parameters).toEqual({
      canvas,
      antialias: false,
      alpha: false,
      powerPreference: 'high-performance',
    });
  });
});

describe('a preset and the Graphics settings on a post chain', () => {
  const chainOn = (preset, values) => {
    const chain = {
      bloomPass: { enabled: true, nMips: preset.bloomMips },
      smaaPass: { enabled: true },
      width: 800,
      height: 600,
    };
    applyQualityToChain(chain, preset, readGraphics(values));
    return chain;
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

  it("puts the preset's bloom and fill on a stage's lights, written on its next update", () => {
    const biomes = { targets: {}, applied: 'x' };
    applyQualityToLights(biomes, QUALITY_PRESETS.low, 1.4);
    expect(biomes.targets).toEqual({
      bloomBase: 0.9 * 1.4 * QUALITY_PRESETS.low.bloomScale,
      fillScale: QUALITY_PRESETS.low.fillScale,
      hemiScale: QUALITY_PRESETS.low.hemiScale,
    });
    expect(biomes.applied).toBeNull();
  });
});
