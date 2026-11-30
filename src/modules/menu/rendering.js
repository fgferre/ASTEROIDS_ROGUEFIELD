// src/modules/menu/rendering.js
//
// The menu's WebGL2 renderer: the game's (render3d/renderSetup.js
// createRenderer), at the device's pixel ratio and the window's size. The
// opening scene builds the lights and the post chain with the game's code
// too (openingScene.js). A builder only: MenuBackgroundSystem stores it.

import { debugLog } from '../../core/debugLogging.js';
import { resolveDevicePixelRatio } from '../../core/viewport.js';
import { createRenderer } from '../render3d/renderSetup.js';

export function createMenuRenderer(THREE, canvas) {
  const renderer = createRenderer(THREE, canvas);

  // Log WebGL version for debugging
  const glVersion = renderer.capabilities.isWebGL2 ? 'WebGL2' : 'WebGL1';
  debugLog(`[MenuBackgroundSystem] Renderer: ${glVersion}`);
  renderer.setPixelRatio(resolveDevicePixelRatio());
  renderer.setSize(window.innerWidth, window.innerHeight);
  return renderer;
}
