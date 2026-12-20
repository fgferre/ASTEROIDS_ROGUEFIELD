// src/modules/ui/viewportScaling.js
//
// Fits the game canvas to the whole window, at any aspect: its CSS size is
// the window's, its backing store that × the device pixel ratio (capped);
// the HUD's text scale and the menu screens' size follow the window.

import {
  HUD_HEIGHT,
  HUD_WIDTH,
  applyCanvasResolution,
  resolveDevicePixelRatio,
} from '../../core/viewport.js';

// The window's fit stops here: 1.2 is the size the instruments are drawn at
// (--hud-u = 1, hudStyles.js), reached at a 960×720 window. Above the menu's
// 1440×900 the HUD grows on with the menu's scale (Felipe's pick A, 20/12):
// 1.44 at 1080p, 2.88 at 4K, the same share of the window as at 1440×900.
const HUD_FIT_MAX = 1.2;

// The menu screens were laid out and approved in a 1440×900 window (Felipe's
// pick C, 28/11): a bigger window shows them whole at the same proportions
// (--menu-scale, the CSS zoom in menu.css); a smaller one keeps their own
// size, where the short-window rules (menuTouch.css) take over under 501 px
// tall. Scaled, the box they lay out in is never under 1440×900.
const MENU_DESIGN_WIDTH = 1440;
const MENU_DESIGN_HEIGHT = 900;

/** The menu screens' scale in a window of `width` × `height` CSS px. */
export function menuScale(width, height) {
  return Math.max(
    1,
    Math.min(width / MENU_DESIGN_WIDTH, height / MENU_DESIGN_HEIGHT)
  );
}

export class ViewportScaling {
  /**
   * `refs.canvas`: the game canvas.
   * `hud()`: the AAA HUD layout (its panel corners are measured again).
   */
  constructor({ refs, hud }) {
    this.refs = refs;
    this.hud = hud;
    this.resizeRaf = null;
    this.currentHudBaseScale = 1;
    this.currentHudAutoScale = 1;
    this.currentCanvasWidth = 0;
    this.currentCanvasHeight = 0;
    this.currentCanvasDpr = 0;
    this.handleResize = this.handleResize.bind(this);
  }

  /** The Settings panel's HUD scale: the new base, applied at once. */
  setHudBaseScale(scale) {
    this.currentHudBaseScale = scale;
    this.updateHudScale();
    this.requestViewportScaleUpdate();
  }

  initializeViewportScaling() {
    if (typeof window === 'undefined') {
      return;
    }

    this.requestViewportScaleUpdate(true);
    window.addEventListener('resize', this.handleResize, { passive: true });
  }

  handleResize() {
    this.hud()?.invalidatePanelCorners();
    this.requestViewportScaleUpdate();
  }

  requestViewportScaleUpdate(force = false) {
    if (typeof window === 'undefined') {
      return;
    }

    if (force) {
      if (this.resizeRaf) {
        window.cancelAnimationFrame(this.resizeRaf);
        this.resizeRaf = null;
      }
      this.updateViewportScaling({ force: true });
      return;
    }

    if (this.resizeRaf) {
      return;
    }

    this.resizeRaf = window.requestAnimationFrame(() => {
      this.resizeRaf = null;
      this.updateViewportScaling();
    });
  }

  updateViewportScaling(options = {}) {
    if (typeof window === 'undefined') {
      return;
    }

    const { canvas } = this.refs;
    if (!canvas) {
      return;
    }

    const width =
      window.innerWidth || document.documentElement?.clientWidth || HUD_WIDTH;
    const height =
      window.innerHeight ||
      document.documentElement?.clientHeight ||
      HUD_HEIGHT;
    const dpr = resolveDevicePixelRatio();
    if (
      !options.force &&
      width === this.currentCanvasWidth &&
      height === this.currentCanvasHeight &&
      dpr === this.currentCanvasDpr
    ) {
      return;
    }

    this.currentCanvasWidth = width;
    this.currentCanvasHeight = height;
    this.currentCanvasDpr = dpr;

    applyCanvasResolution(canvas, width, height, dpr);
    canvas.style.width = `${width}px`;
    canvas.style.height = `${height}px`;
    document.documentElement?.style.setProperty(
      '--menu-scale',
      menuScale(width, height).toFixed(3)
    );

    // The HUD scales as it did with the 800×600 box fitted to the window,
    // capped, then with the menu above 1440×900.
    const fit = Math.min(width / HUD_WIDTH, height / HUD_HEIGHT);
    this.updateHudScale(
      Math.min(HUD_FIT_MAX, Math.max(0.82, fit)) * menuScale(width, height)
    );
  }

  updateHudScale(autoScale = null) {
    if (Number.isFinite(autoScale)) {
      this.currentHudAutoScale = autoScale;
    }

    const baseScale = Number.isFinite(this.currentHudBaseScale)
      ? this.currentHudBaseScale
      : 1;
    const auto = Number.isFinite(this.currentHudAutoScale)
      ? this.currentHudAutoScale
      : 1;
    // The window's share is capped, not the product: HUD Scale 130 % really
    // is 1.3× the HUD at any window size.
    const effective = Math.max(0.6, baseScale * auto);
    const root = document.documentElement;

    if (root) {
      root.style.setProperty('--hud-scale-effective', effective.toFixed(3));
    }
    this.hud()?.invalidatePanelCorners();
  }
}
