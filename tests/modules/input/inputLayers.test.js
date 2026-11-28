import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { EventBus } from '../../../src/core/EventBus.js';
import { inputLayers } from '../../../src/modules/input/inputLayers.js';

describe('inputLayers: where Settings opens', () => {
  let bus;
  beforeEach(() => {
    vi.stubGlobal('window', {
      addEventListener() {},
      removeEventListener() {},
    });
    bus = new EventBus();
    inputLayers.install(bus);
  });
  afterEach(() => vi.unstubAllGlobals());

  it("over every cinematic, the ending's two acts included, but never over a screen that refuses it", () => {
    const skip = { name: 'skip-hold', passes: ['pause'] };
    ['story', 'revelation', 'ending'].forEach((kind) => {
      bus.emit('cinematic-started', { kind });
      inputLayers.push(skip);
      expect(inputLayers.passes('openSettings')).toBe(true);
      inputLayers.remove(skip);
      bus.emit('cinematic-ended', { kind });
    });
    bus.emit('cinematic-started', { kind: 'revelation' });
    inputLayers.push({ name: 'link', passes: [], noSettings: true });
    expect(inputLayers.passes('openSettings')).toBe(false);
  });
});
