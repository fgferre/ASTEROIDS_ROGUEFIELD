// The menu's opening and the game draw with one render setup
// (src/modules/render3d/renderSetup.js, PLAN.md §1, 30/11): one renderer
// factory, one post chain, one set of scene lights, one sky builder. The
// menu kept copies of each (its own composer, output shader and vignette,
// its lights, its hull sky dimmed for a missing tone curve) that drifted
// from the game's; none comes back. Nor does its own quality controller
// (menu/adaptiveQuality.js: fps thresholds, a level of its own, its pixel
// ratio set once): the menu follows the game's preset and Graphics settings
// through the same code (renderSetup.js applyQualityToLights; the chain's
// passes and size are the renderer's). And one WebGL context (PLAN.md §5,
// 30/11): the menu drew with a second renderer on a canvas of its own, its
// own chain and skies; now the game's renderer draws the menu's stage, so
// one place in src/ makes a renderer.

import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const files = (dir) =>
  readdirSync(dir, { withFileTypes: true }).flatMap((entry) =>
    entry.isDirectory()
      ? entry.name === 'exported-assets'
        ? []
        : files(join(dir, entry.name))
      : entry.name.endsWith('.js')
        ? [join(dir, entry.name).replaceAll('\\', '/')]
        : []
  );

const SETUP = 'src/modules/render3d/renderSetup.js';
// The impact pass is a pass of the chain, built by it (createImpactPass).
const IMPACT = 'src/modules/render3d/impactPass.js';
const MENU = [
  ...files('src/modules/menu'),
  'src/modules/MenuBackgroundSystem.js',
  'src/modules/MenuHullPreview.js',
];

// Every line of `list` that matches, as "file:line: text".
const offenders = (list, pattern) =>
  list.flatMap((f) =>
    readFileSync(f, 'utf8')
      .split('\n')
      .flatMap((text, i) =>
        pattern.test(text) ? [`${f}:${i + 1}: ${text.trim()}`] : []
      )
  );

describe('one render setup for the menu and the game', () => {
  it('builds renderers, composers, their passes and skies only in renderSetup.js', () => {
    const others = files('src').filter((f) => f !== SETUP);
    expect(
      offenders(
        others,
        /new THREE\.(EffectComposer|RenderPass|UnrealBloomPass|SMAAPass|WebGLRenderer|PMREMGenerator)\b/
      )
    ).toEqual([]);
    expect(
      offenders(
        others.filter((f) => f !== IMPACT),
        /new THREE\.ShaderPass\b/
      )
    ).toEqual([]);
  });

  it('gives the menu and the game no scene lights or tone settings of their own', () => {
    const users = [...MENU, 'src/modules/render3d/sceneSetup.js'];
    expect(
      offenders(
        users,
        /new THREE\.(DirectionalLight|HemisphereLight|AmbientLight|SpotLight|RectAreaLight)\b|\.toneMapping\s*=[^=]/
      )
    ).toEqual([]);
  });

  it("has the menu draw through the shared builders, on the game's renderer", () => {
    const menu = MENU.map((f) => readFileSync(f, 'utf8')).join('\n');
    [
      'buildSceneLights',
      'wearSkies',
      'applyQualityToLights',
      'readGraphics',
      'renderStage',
    ].forEach((name) => expect(menu).toContain(`${name}(`));
    // no renderer, chain, skies, size or frame loop of its own (the pads'
    // polls in the loading screen and the pilots are not frames)
    expect(
      offenders(
        MENU,
        /\b(createRenderer|buildPostChain|buildSkies|sizeChain|applyQualityToChain)\(|getContext\(['"]webgl/
      )
    ).toEqual([]);
    expect(
      offenders(['src/modules/MenuBackgroundSystem.js'], /AnimationFrame\(/)
    ).toEqual([]);
  });

  it('makes a renderer in one place only: one WebGL context for menu and game', () => {
    const calls = offenders(
      files('src').filter((f) => f !== SETUP),
      /\bcreateRenderer\(/
    );
    expect(calls).toEqual([
      expect.stringMatching(/^src\/modules\/render3d\/sceneSetup\.js:\d+:/),
    ]);
    expect(offenders(files('src'), /new THREE\.WebGLRenderer\(/)).toEqual([
      expect.stringMatching(/^src\/modules\/render3d\/renderSetup\.js:/),
    ]);
  });

  it('gives the menu no quality rule, pass switch or size of its own', () => {
    expect(
      offenders(
        MENU,
        /\bfps\b|frameTimes|targetFps|currentLevel|qualityLevel|setQuality\b|new AutoQuality\b/i
      )
    ).toEqual([]);
    expect(
      offenders(
        MENU,
        /setPixelRatio\(|\b(composer|renderer)\.setSize\(|\.(bloomPass|smaaPass)\.enabled\s*=[^=]|\b(bloomPass|smaaPass)\.enabled\s*=[^=]|setBloomMips\(/
      )
    ).toEqual([]);
  });
});
