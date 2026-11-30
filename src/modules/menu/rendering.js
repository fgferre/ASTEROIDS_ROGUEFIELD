// src/modules/menu/rendering.js
//
// The menu's WebGL2 renderer: the game's (render3d/renderSetup.js
// createRenderer). Its size and the post chain's follow the game's quality
// preset through the game's code too (openingScene.js resize, renderSetup.js
// sizeChain). A builder only: MenuBackgroundSystem stores it.

import { debugLog } from '../../core/debugLogging.js';
import { createRenderer } from '../render3d/renderSetup.js';

export function createMenuRenderer(THREE, canvas) {
  const renderer = createRenderer(THREE, canvas);

  // Log WebGL version for debugging
  const glVersion = renderer.capabilities.isWebGL2 ? 'WebGL2' : 'WebGL1';
  debugLog(`[MenuBackgroundSystem] Renderer: ${glVersion}`);
  return renderer;
}
