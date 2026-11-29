import { describe, expect, it } from 'vitest';
import { EventBus } from '../../src/core/EventBus.js';

// Listeners that come and go while an event is being sent.
describe('EventBus during an emit', () => {
  const run = (bus, ran, name) => () => ran.push(name);

  it('a listener that removes itself does not skip the next one', () => {
    const bus = new EventBus();
    const ran = [];
    const a = () => {
      ran.push('A');
      bus.off('hit', a);
    };
    bus.on('hit', a);
    bus.on('hit', run(bus, ran, 'B'));
    bus.on('hit', run(bus, ran, 'C'));

    bus.emit('hit');
    bus.emitSilently('hit');
    expect(ran).toEqual(['A', 'B', 'C', 'B', 'C']);
  });

  it('a listener removed by an earlier one is not called in that emit', () => {
    const bus = new EventBus();
    const ran = [];
    const c = run(bus, ran, 'C');
    bus.on('hit', () => {
      ran.push('A');
      bus.off('hit', c);
    });
    bus.on('hit', run(bus, ran, 'B'));
    bus.on('hit', c);

    bus.emit('hit');
    expect(ran).toEqual(['A', 'B']);
  });

  it('a listener cleared by an earlier one is not called in that emit', () => {
    const bus = new EventBus();
    const ran = [];
    bus.on('hit', () => {
      ran.push('A');
      bus.clear('hit');
    });
    bus.on('hit', run(bus, ran, 'B'));

    bus.emit('hit');
    bus.emit('hit');
    expect(ran).toEqual(['A']);
  });

  it('a listener added during an emit waits for the next one', () => {
    const bus = new EventBus();
    const ran = [];
    let added = false;
    bus.on('hit', () => {
      ran.push('A');
      if (added) return;
      added = true;
      bus.on('hit', run(bus, ran, 'late'));
    });

    bus.emit('hit');
    expect(ran).toEqual(['A']);
    bus.emit('hit');
    expect(ran).toEqual(['A', 'A', 'late']);
  });

  it('sends on the same listener list when nobody removes one', () => {
    const bus = new EventBus();
    bus.on('hit', () => {});
    const listeners = bus.events.get('hit');
    bus.emit('hit');
    bus.emitSilently('hit');
    expect(bus.events.get('hit')).toBe(listeners);
  });
});
