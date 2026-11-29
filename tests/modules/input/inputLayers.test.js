import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { EventBus } from '../../../src/core/EventBus.js';
import { inputLayers } from '../../../src/modules/input/inputLayers.js';
import { sceneClock } from '../../../src/core/sceneClock.js';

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

describe('inputLayers: where a scene stops', () => {
  let bus;
  const settings = { name: 'settings', passes: [], staysOnTop: true };
  beforeEach(() => {
    vi.stubGlobal('window', {
      addEventListener() {},
      removeEventListener() {},
    });
    bus = new EventBus();
    inputLayers.install(bus);
  });
  afterEach(() => {
    inputLayers.install(null);
    vi.unstubAllGlobals();
  });

  it('Settings over a cinematic or the rolling credits pauses the scene clock until it closes; with no scene it runs', () => {
    inputLayers.push(settings);
    expect(sceneClock.paused).toBe(false);
    inputLayers.remove(settings);

    bus.emit('cinematic-started', { kind: 'arrival' });
    inputLayers.push(settings);
    expect(sceneClock.paused).toBe(true);
    inputLayers.remove(settings);
    expect(sceneClock.paused).toBe(false);
    bus.emit('cinematic-ended', { kind: 'arrival' });

    const credits = { name: 'end-credits', passes: ['pause'] };
    inputLayers.push(credits);
    inputLayers.push(settings);
    expect(sceneClock.paused).toBe(true);
    // Settings' own page, the HUD editor, keeps it stopped.
    const editor = { name: 'hud-editor', passes: [], noSettings: true };
    inputLayers.remove(settings);
    inputLayers.push(editor);
    expect(sceneClock.paused).toBe(true);
    inputLayers.remove(editor);
    expect(sceneClock.paused).toBe(false);
  });
});
