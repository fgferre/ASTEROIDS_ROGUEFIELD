import { describe, expect, it } from 'vitest';
import { FIELD_EVENTS } from '../../../src/data/layerParts.js';
import { mirrorGravityWells } from '../../../src/modules/render3d/vortex.js';
import THREE from '../../../src/modules/render3d/three.js';

const RADIUS = FIELD_EVENTS['gravity-well'].radius;

// What the vortex pushes: each streak's head and gain, the core, the glow.
function record() {
  const drawn = { streaks: [], smoke: [], glow: [] };
  const batches = {
    ribbons: {
      streak: (tx, ty, hx, hy, h, rgb, width, gain) =>
        drawn.streaks.push({ tx, ty, hx, hy, h, gain }),
    },
    smoke: { push: (x, h, y, rgb, size) => drawn.smoke.push({ x, y, size }) },
    glow: { push: (x, h, y, rgb, size) => drawn.glow.push({ x, y, size }) },
  };
  return { drawn, batches };
}

const wellAt = (remaining) => ({
  activeFieldEvents: [
    { kind: 'sensor-jam', remaining: 3 },
    { kind: 'gravity-well', remaining, duration: 8, x: 400, y: 300 },
  ],
});
const reach = ({ hx, hy }) => Math.hypot(hx - 400, hy - 300);

describe('Gravity Well vortex', () => {
  it('draws spirals falling into a dark core at its point, within its reach', () => {
    const { drawn, batches } = record();
    mirrorGravityWells(THREE, wellAt(4), batches);

    expect(drawn.streaks.length).toBeGreaterThan(40);
    expect(drawn.smoke).toEqual([expect.objectContaining({ x: 400, y: 300 })]);
    expect(drawn.glow).toHaveLength(1);
    for (const streak of drawn.streaks) {
      expect(reach(streak)).toBeLessThanOrEqual(RADIUS);
      expect(streak.h).toBeLessThan(2); // under the ships and shots
    }
    // nothing falls into its dark eye; a rim turns round it
    expect(Math.min(...drawn.streaks.map(reach))).toBeGreaterThan(18);
    // faint at its rim, brighter falling in
    const sorted = [...drawn.streaks].sort((a, b) => reach(a) - reach(b));
    expect(sorted[0].gain).toBeGreaterThan(sorted.at(-1).gain);
  });

  it('opens smaller and fainter, and draws nothing once over', () => {
    const open = record();
    const full = record();
    const over = record();
    mirrorGravityWells(THREE, wellAt(7.7), open.batches);
    mirrorGravityWells(THREE, wellAt(4), full.batches);
    mirrorGravityWells(THREE, { activeFieldEvents: [] }, over.batches);

    const most = (d) => Math.max(...d.streaks.map(reach));
    expect(most(open.drawn)).toBeLessThan(most(full.drawn));
    expect(open.drawn.smoke[0].size).toBeLessThan(full.drawn.smoke[0].size);
    expect(over.drawn.streaks).toHaveLength(0);
  });

  it('rings its eye with unevenly spaced arcs, not an even dashed circle', () => {
    const { drawn, batches } = record();
    mirrorGravityWells(THREE, wellAt(4), batches);

    const rim = drawn.streaks.slice(-18); // pushed after the arms
    for (const arc of rim) expect(reach(arc)).toBeLessThan(30);
    const starts = rim
      .map(({ tx, ty }) => Math.atan2(ty - 300, tx - 400))
      .sort((a, b) => a - b);
    const gaps = starts.map(
      (a, i) => (starts[i + 1] ?? starts[0] + 2 * Math.PI) - a
    );
    expect(Math.max(...gaps) / Math.min(...gaps)).toBeGreaterThan(2);
  });

  it('draws the same frame from the same state (a pause holds it)', () => {
    const [a, b] = [record(), record()];
    mirrorGravityWells(THREE, wellAt(5.5), a.batches);
    mirrorGravityWells(THREE, wellAt(5.5), b.batches);
    expect(a.drawn).toEqual(b.drawn);
  });
});
