// The menu's opening is a stage of the game's own world (PLAN.md §5, step
// 2, 30/11): one space (nebula and stars), one broken Ring, one set of rock
// views with their baked maps and instances, one biome look and one pool of
// flash lights, built once before the opening (render3d/sceneSetup.js
// setupWorldSteps) and drawn by both the menu and a run. The opening used to
// build each of them for itself, a second copy of every map and program;
// none comes back. Its only lights are the hull's, in the menu's own scene
// over the world (MenuBackgroundSystem.js, the shared builder).

import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const files = (dir) =>
  readdirSync(dir, { withFileTypes: true }).flatMap((entry) =>
    entry.isDirectory()
      ? files(join(dir, entry.name))
      : entry.name.endsWith('.js')
        ? [join(dir, entry.name).replaceAll('\\', '/')]
        : []
  );

const SYSTEM = 'src/modules/MenuBackgroundSystem.js';
const MENU = [...files('src/modules/menu'), SYSTEM];

// Every line of `list` that matches, as "file:line: text".
const offenders = (list, pattern) =>
  list.flatMap((f) =>
    readFileSync(f, 'utf8')
      .split('\n')
      .flatMap((text, i) =>
        pattern.test(text) ? [`${f}:${i + 1}: ${text.trim()}`] : []
      )
  );

describe('one world for the menu and a run', () => {
  it('has the menu build no world object of its own', () => {
    expect(
      offenders(
        MENU,
        /new (SpaceField|FieldBackdrop|BiomeController|RockInstances|FlashLights|VeinLights|PlaceSets|BrokenRing)\b|\b(createRockViews|bakeRockMaps|setupWorldSteps|setupThreeSteps|createFieldVeil)\(/
      )
    ).toEqual([]);
  });

  it('gives the menu no lights but the hull’s, and no scene but the hull’s', () => {
    expect(offenders(MENU, /new THREE\.\w*Light\(/)).toEqual([]);
    expect(offenders(MENU, /\bbuildSceneLights\(/)).toEqual([
      expect.stringMatching(/^src\/modules\/MenuBackgroundSystem\.js:\d+:/),
    ]);
    expect(offenders(MENU, /new THREE\.Scene\(/)).toEqual([
      expect.stringMatching(/^src\/modules\/MenuBackgroundSystem\.js:\d+:/),
    ]);
  });

  it('draws the opening in the world the renderer built', () => {
    const system = readFileSync(SYSTEM, 'utf8');
    expect(system).toContain('worldSteps()');
    expect(system).toMatch(/scene: world\.scene/);
  });
});
