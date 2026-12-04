import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { GamePools } from '../../src/core/GamePools.js';
import { field, setField } from '../../src/core/field.js';
import { createHeadlessGame } from '../__helpers__/headlessGame.js';
import { installDomStubs, keyEvent } from '../__helpers__/domStubs.js';

// A run's field reaches the simulation through its mode
// (GameSessionService.startNewRun): started in a large walled field, the
// ship stays inside the walls, and an enemy that came in never leaves; a
// run started with none is back on today's field.
const WALLS = { width: 1600, height: 1200, edges: 'walls' };

describe('a run in a walled field', () => {
  beforeEach(() => {
    const restoreDom = installDomStubs();
    for (const method of ['log', 'info', 'warn', 'error', 'debug']) {
      vi.spyOn(console, method).mockImplementation(() => {});
    }
    return () => {
      GamePools.releaseAll();
      restoreDom();
    };
  });
  afterEach(() => setField());

  it('keeps the ship and the enemies that came in inside the walls', () => {
    const game = createHeadlessGame();
    const { player, enemies, input } = game.services;
    game.session.startNewRun({ source: 'test', field: WALLS });
    expect(game.session.mode.field).toEqual(WALLS);
    expect(field).toMatchObject(WALLS);
    player.setInvulnerableTimer(1e9);

    const inside = (x, y, r) =>
      x >= r && x <= WALLS.width - r && y >= r && y <= WALLS.height - r;
    const cameIn = new Set();
    let wallsMet = 0;
    // Full thrust, turning now and then: the ship meets the walls.
    input.onKeyDown(keyEvent('KeyW'));
    for (let frame = 0; frame < 60 * 30; frame += 1) {
      const turn = frame % 180 === 0;
      if (turn) input.onKeyDown(keyEvent('KeyA'));
      if (frame % 180 === 20) input.onKeyUp(keyEvent('KeyA'));
      game.step();
      const r = player.getHullBoundingRadius();
      const { x, y } = player.position;
      expect(inside(x, y, r)).toBe(true);
      if (!inside(x, y, r + 1)) wallsMet += 1;
      for (const enemy of enemies.getAllEnemies()) {
        if (!enemy.alive) continue;
        const held = inside(enemy.x, enemy.y, enemy.radius ?? 0);
        if (held) cameIn.add(enemy.id);
        else expect(cameIn.has(enemy.id)).toBe(false);
      }
    }
    expect(wallsMet).toBeGreaterThan(0);
    expect(cameIn.size).toBeGreaterThan(0);

    game.session.startNewRun({ source: 'test' });
    expect(field).toMatchObject({ width: 800, height: 600, edges: 'wrap' });
  });
});
