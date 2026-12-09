import { describe, expect, it, vi } from 'vitest';
import { emitAttack } from '../../../../src/modules/enemies/boss/attackCue.js';

const boss = (bossKind) => {
  const bus = { emit: vi.fn() };
  return { id: 'b1', bossKind, getEventBus: () => bus, bus };
};

describe('emitAttack', () => {
  it('announces a declared move with its name', () => {
    const prime = boss('prime');
    emitAttack(prime, 'boss-telegraph', 'charge-warn', { telegraph: {} });
    expect(prime.bus.emit).toHaveBeenCalledWith('boss-telegraph', {
      enemy: prime,
      enemyId: 'b1',
      telegraph: {},
      cue: 'charge-warn',
    });
  });

  it('fails loudly on a move its content file does not declare', () => {
    const prime = boss('prime');
    expect(() =>
      emitAttack(prime, 'boss-attack-started', 'new-beam', {})
    ).toThrow(/'prime' announces 'new-beam'/);
    expect(prime.bus.emit).not.toHaveBeenCalled();
  });
});
