import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { GamePools } from '../../src/core/GamePools.js';
import { createHeadlessGame } from '../__helpers__/headlessGame.js';
import { installDomStubs } from '../__helpers__/domStubs.js';

// A Retry went on with the layer's draws from the run's first one: the root
// stream and the enemies', waves' and rewards' scopes were sent back to their
// seeds (outside audit 8, verdict A9). They now go on from where they stood at
// the death; a rock's or a boss's own stream is not part of this.
describe("a Retry goes on with the layer's draws", () => {
  beforeEach(() => {
    const restoreDom = installDomStubs();
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    for (const m of ['log', 'info', 'warn', 'error', 'debug']) {
      vi.spyOn(console, m).mockImplementation(() => {});
    }
    vi.spyOn(performance, 'now').mockReturnValue(0);
    vi.spyOn(Date, 'now').mockReturnValue(0);
    return restoreDom;
  });
  afterEach(() => {
    vi.useRealTimers();
    GamePools.releaseAll();
    vi.restoreAllMocks();
  });

  // A run played 20 s, its ship invulnerable, then killed; `prepare(game)`
  // runs just before the death.
  const playToDeath = (prepare = () => {}) => {
    const game = createHeadlessGame();
    game.session.startNewRun({ source: 'test' });
    game.services.player.setInvulnerableTimer(1e9);
    game.services.progression.experienceToNext = 1e9;
    for (let i = 0; i < 1200; i += 1) game.step();
    prepare(game);
    game.services.player.setInvulnerableTimer(0);
    game.services.world.handlePlayerDeath();
    return game;
  };
  const retry = (game) => {
    for (let i = 0; i < 180; i += 1) game.step();
    vi.advanceTimersByTime(3000);
    const flow = game.session.retry;
    flow.retryCountdownElement = {
      textContent: '',
      isConnected: true,
      classList: { add() {}, remove() {} },
    };
    expect(flow.requestRetry({ source: 'test' })).toBe(true);
    vi.advanceTimersByTime(3000);
    expect(game.session.getScreen()).toBe('playing');
  };
  const positions = (scopes) =>
    Object.fromEntries(
      Object.entries(scopes).map(([name, stream]) => [
        name,
        stream.serialize().state,
      ])
    );
  // The layer's streams: the run's root, the enemies' scopes (spawn,
  // variants, fragments, rewards, movement, the wave manager's) and the
  // wave manager's own.
  const layerStreams = (game) => {
    const scopes = game.services.enemies.enemyRandom;
    return {
      root: game.services.random.serialize().state,
      enemies: positions(scopes.randomScopes),
      waves: positions(scopes.waveManager.waveRandom.randomScopes),
    };
  };

  it('puts every one back where it stood at the death', () => {
    const game = playToDeath();
    const atDeath = layerStreams(game);
    retry(game);
    expect(layerStreams(game)).toEqual(atDeath);
  });

  it('gives the same Retry for the same death', () => {
    const field = (game) => ({
      streams: layerStreams(game),
      enemies: game.services.enemies.asteroids
        .filter((e) => e && !e.destroyed)
        .map((e) => [e.type, e.x.toFixed(6), e.y.toFixed(6), e.health]),
      ship: [game.services.player.position.x, game.services.player.position.y],
    });
    const play = () => {
      const game = playToDeath();
      retry(game);
      game.services.player.setInvulnerableTimer(1e9);
      for (let i = 0; i < 600; i += 1) game.step();
      return field(game);
    };
    const first = play();
    GamePools.releaseAll();
    expect(play()).toEqual(first);
  });

  // The field plays on after the death until the game-over screen: a field
  // event may end meanwhile. The Retry brings back the layer's modifier and
  // events as they stood at the death, without starting any again.
  it("puts the layer's modifier and field events back as at the death", () => {
    let events;
    const game = playToDeath((game) => {
      events = game.services.enemies.waveManager.layerEvents;
      events.startLayerModifier('magnetic-storm');
      events.startFieldEvent({ kind: 'sensor-jam', label: 'Sensor Jam' });
      events.startFieldEvent({ kind: 'gravity-well', label: 'Gravity Well' });
      events.activeFieldEvents[0].remaining = 1; // it ends before the Retry
    });
    const atDeath = events.captureState();
    const heard = [];
    for (const event of [
      'field-event-started',
      'field-event-ended',
      'layer-modifier-started',
      'layer-modifier-ended',
    ]) {
      game.eventBus.on(event, (payload) => heard.push({ event, ...payload }));
    }

    retry(game);

    expect(heard[0]).toEqual({
      event: 'field-event-ended',
      kind: 'sensor-jam',
    });
    expect(events.captureState()).toEqual(atDeath);
    expect(events.layerModifier).toBe('magnetic-storm');
    expect(events.activeFieldEvents.map(({ kind }) => kind)).toEqual([
      'sensor-jam',
      'gravity-well',
    ]);
    // Only the one that ended is announced again, quietly (no banner).
    expect(heard.slice(1)).toEqual([
      {
        event: 'field-event-started',
        layer: game.services.enemies.waveManager.currentWave,
        kind: 'sensor-jam',
        restored: true,
      },
    ]);
  });

  // A Gravity Well keeps its point, length and time left in its entry; the
  // orbs' own snapshot brings their pull back, so the Retry starts nothing.
  it('puts a Gravity Well back where and as it was, pulling once', () => {
    let events;
    const game = playToDeath((game) => {
      events = game.services.enemies.waveManager.layerEvents;
      events.pickGravityWellPoint = () => ({ x: 500, y: 250 });
      events.startFieldEvent({ kind: 'gravity-well', label: 'Gravity Well' });
      for (let i = 0; i < 60; i += 1) game.step();
    });
    const [atDeath] = events.captureState().fieldEvents;
    const heard = [];
    game.eventBus.on('field-event-started', (payload) => heard.push(payload));

    retry(game);

    expect(events.activeFieldEvents).toEqual([atDeath]);
    expect(atDeath).toMatchObject({ kind: 'gravity-well', x: 500, y: 250 });
    expect(heard).toEqual([]);
    const pulls = game.services['xp-orbs'].globalPulls.filter(
      ({ target }) => target
    );
    expect(pulls).toHaveLength(1);
    expect(pulls[0].target).toEqual({ x: 500, y: 250 });
  });
});
