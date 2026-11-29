// The production manifest: the simulation (simulationManifest.js) with the
// systems that show, sound and draw it in their slots.

import UISystem from '../modules/UISystem.js';
import AudioSystem from '../modules/AudioSystem.js';
import Renderer3D from '../modules/render3d/Renderer3D.js';
import MenuBackgroundSystem from '../modules/MenuBackgroundSystem.js';
import { createServiceResolver } from '../core/serviceUtils.js';
import { createSeededStream } from '../core/seededMathRandom.js';
import { createSimulationManifest } from './simulationManifest.js';

export { DEFAULT_POOL_CONFIG } from './simulationManifest.js';

export function createServiceManifest(context = {}) {
  const manifest = createSimulationManifest(context, {
    audio: {
      name: 'audio',
      singleton: true,
      lazy: true,
      dependencies: ['event-bus', 'settings', 'random'],
      factory: ({ resolved }) =>
        new AudioSystem({
          eventBus: resolved['event-bus'],
          settings: resolved['settings'],
          random: resolved['random'],
        }),
    },
    ui: {
      name: 'ui',
      singleton: true,
      lazy: false,
      // 'input' first: it installs the input layer stack the screens use.
      dependencies: ['event-bus', 'settings', 'hangar', 'difficulty', 'input'],
      factory: ({ resolved, container }) => {
        const serviceResolver = createServiceResolver(container);
        return new UISystem({
          eventBus: resolved['event-bus'],
          settings: resolved['settings'],
          serviceResolver,
        });
      },
    },
    'menu-background': {
      name: 'menu-background',
      singleton: true,
      lazy: false,
      dependencies: ['event-bus', 'settings', 'random', 'three-stream'],
      factory: ({ resolved, container }) => {
        const serviceResolver = createServiceResolver(container);
        return new MenuBackgroundSystem({
          eventBus: resolved['event-bus'],
          settings: resolved['settings'],
          random: resolved['random'],
          'three-stream': resolved['three-stream'],
          serviceResolver,
        });
      },
    },
    renderer: {
      name: 'renderer',
      singleton: true,
      lazy: false,
      dependencies: [
        'event-bus',
        'player',
        'progression',
        'xp-orbs',
        'healthHearts',
        'pickups',
        'effects',
        'combat',
        'enemies',
        'random',
        'three-stream',
        'settings',
      ],
      factory: ({ resolved }) => {
        return new Renderer3D({
          eventBus: resolved['event-bus'],
          player: resolved['player'],
          progression: resolved['progression'],
          'xp-orbs': resolved['xp-orbs'],
          healthHearts: resolved['healthHearts'],
          pickups: resolved['pickups'],
          effects: resolved['effects'],
          combat: resolved['combat'],
          enemies: resolved['enemies'],
          random: resolved['random'],
          'three-stream': resolved['three-stream'],
          settings: resolved['settings'],
        });
      },
    },
  });
  // The seeded stream Three's names and builds draw from: the menu feeds
  // it, the renderer borrows it (core/seededMathRandom.js). Registered just
  // before the menu, its first user.
  const menu = manifest.findIndex(({ name }) => name === 'menu-background');
  manifest.splice(menu, 0, {
    name: 'three-stream',
    singleton: true,
    lazy: true,
    dependencies: [],
    factory: () => createSeededStream(),
  });
  return manifest;
}
