import { afterEach, describe, expect, it } from 'vitest';
import { setField } from '../../../src/core/field.js';
import {
  MovementComponent,
  wrapScreenEdges,
} from '../../../src/modules/enemies/components/MovementComponent.js';

// The enemies' edge in a walled field: a rock reflects, a machine is held;
// one born outside drifts in untouched. Today's field still wraps them.
const DT = 1 / 60;
const WALLS = { width: 1600, height: 1200, edges: 'walls' };

const rock = (x, y, vx, vy) => ({
  type: 'asteroid',
  radius: 20,
  x,
  y,
  vx,
  vy,
  rotation: 0,
});

describe('MovementComponent at the field edge', () => {
  afterEach(() => setField());

  it('a rock reflects off a wall, back inside', () => {
    setField(WALLS);
    const enemy = rock(1579, 600, 120, 30);
    const movement = new MovementComponent({ strategy: 'linear' });

    movement.update({ enemy, deltaTime: DT });

    expect(enemy.x).toBe(1600 - 20);
    expect(enemy.vx).toBe(-120);
    expect(enemy.vy).toBe(30);
    expect(enemy.velocity).toEqual({ vx: -120, vy: 30 });
  });

  it('a machine is held at the wall and slides along it', () => {
    setField(WALLS);
    const enemy = {
      type: 'drone',
      radius: 12,
      x: 600,
      y: 10,
      vx: 40,
      vy: -90,
      velocity: { vx: 40, vy: -90 },
    };

    wrapScreenEdges(enemy);

    expect(enemy.y).toBe(12);
    expect(enemy.vy).toBe(0);
    expect(enemy.vx).toBe(40);
    expect(enemy.velocity).toEqual({ vx: 40, vy: 0 });
  });

  it('one born outside a wall drifts in untouched', () => {
    setField(WALLS);
    const enemy = rock(-80, 600, 50, 0);

    wrapScreenEdges(enemy);

    expect(enemy.x).toBe(-80);
    expect(enemy.vx).toBe(50);
  });

  it("today's field still wraps a rock to the other side", () => {
    const enemy = rock(-101, 300, -50, 0);

    wrapScreenEdges(enemy);

    expect(enemy.x).toBeGreaterThan(800);
    expect(enemy.vx).toBe(-50);
  });
});
