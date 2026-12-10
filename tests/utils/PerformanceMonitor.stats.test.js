import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  PerformanceMonitor,
  publishRendererInfo,
  statsRequestedByUrl,
} from '../../src/utils/PerformanceMonitor.js';

describe('statsRequestedByUrl', () => {
  it('is true only for ?stats=1', () => {
    expect(statsRequestedByUrl('?stats=1')).toBe(true);
    expect(statsRequestedByUrl('?desktop=force&stats=1')).toBe(true);
    expect(statsRequestedByUrl('?stats=0')).toBe(false);
    expect(statsRequestedByUrl('')).toBe(false);
  });
});

describe('phase report', () => {
  afterEach(() => vi.restoreAllMocks());

  it('keeps mean, max and count since reset()', () => {
    const monitor = new PerformanceMonitor();
    let now = 0;
    vi.spyOn(performance, 'now').mockImplementation(() => now);
    const measure = (ms) => {
      monitor.startMeasure('simulation');
      now += ms;
      monitor.endMeasure('simulation');
    };
    [2, 6, 4].forEach(measure);
    expect(monitor.getPhaseReport().simulation).toMatchObject({
      mean: 4,
      max: 6,
      count: 3,
    });

    monitor.reset();
    measure(1);
    expect(monitor.getPhaseReport().simulation).toMatchObject({
      mean: 1,
      max: 1,
      count: 1,
    });
  });
});

describe('publishRendererInfo', () => {
  const renderer = {
    info: {
      render: { calls: 3, triangles: 90 },
      memory: { textures: 2, geometries: 5 },
      programs: [{}, {}],
    },
  };
  afterEach(() => {
    vi.restoreAllMocks();
    vi.doUnmock('../../src/core/env.js');
  });

  it('writes data-renderer-info at most every half second', () => {
    let now = 1000;
    vi.spyOn(performance, 'now').mockImplementation(() => now);
    const canvas = { dataset: {} };
    publishRendererInfo(canvas, renderer);
    expect(JSON.parse(canvas.dataset.rendererInfo)).toEqual({
      calls: 3,
      triangles: 90,
      textures: 2,
      geometries: 5,
      programs: 2,
    });

    renderer.info.render.calls = 4;
    now += 400;
    publishRendererInfo(canvas, renderer);
    expect(JSON.parse(canvas.dataset.rendererInfo).calls).toBe(3);

    now += 200;
    publishRendererInfo(canvas, renderer);
    expect(JSON.parse(canvas.dataset.rendererInfo).calls).toBe(4);
  });

  it('writes nothing outside dev', async () => {
    vi.resetModules();
    vi.doMock('../../src/core/env.js', () => ({ IS_DEV: false }));
    const { publishRendererInfo: publish } = await import(
      '../../src/utils/PerformanceMonitor.js'
    );
    const canvas = { dataset: {} };
    publish(canvas, renderer);
    expect(canvas.dataset.rendererInfo).toBeUndefined();
  });
});
