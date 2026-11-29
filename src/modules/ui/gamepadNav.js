// src/modules/ui/gamepadNav.js

// Gamepad focus navigation for menus and overlays (R6.1; console-style
// highlight, Felipe's card controle-1, 20/11): the d-pad or left stick moves
// the focus to the nearest control in that direction, A presses it, B goes
// back, LB/RB switch tabs, the right stick scrolls, and a strip of hints names
// the buttons that work on the screen. Driven by UISystem's 'gamepad-ui-nav'
// and 'gamepad-ui-scroll' (InputSystem). The screen is the top layer of the
// input layer stack (input/inputLayers.js), or the menu under none; what B,
// LB/RB and the hints are on each screen is its row in the one table of
// screens (services/session/runHolds.js).

import { inputLayers } from '../input/inputLayers.js';
import { SCREENS, screenRow } from '../../services/session/runHolds.js';

export const GAMEPAD_FOCUSABLE_SELECTOR =
  'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), summary, [tabindex]:not([tabindex="-1"])';

// The menu step's forward control (Quick Launch, Next, the mode's Launch):
// where the highlight starts.
const MENU_HOME_SELECTOR = '[data-menu-primary]:not([disabled])';
// In a list, controls this close below the nearest one share its row (px).
const ROW_BAND = 12;
// Right stick: pixels scrolled per polled frame at full tilt.
const SCROLL_STEP = 14;
const STEP_ACTIONS = new Set(['up', 'down', 'left', 'right']);

const DIRECTIONS = {
  up: { x: 0, y: -1 },
  down: { x: 0, y: 1 },
  left: { x: -1, y: 0 },
  right: { x: 1, y: 0 },
};

const box = (rect) => ({
  left: rect.left,
  top: rect.top,
  right: rect.left + rect.width,
  bottom: rect.top + rect.height,
  x: rect.left + rect.width / 2,
  y: rect.top + rect.height / 2,
});

// The gap between two spans on one axis; 0 when they overlap.
const spanGap = (a0, a1, b0, b1) => Math.max(0, b0 - a1, a0 - b1);

/**
 * Index of the candidate rect to focus from `from` going `direction`
 * ('up' | 'down' | 'left' | 'right'), or -1 when nothing lies that way.
 * Without a current rect the first candidate is picked. Edges, not centres:
 * a wide row under a small tab is straight below it, and the gap off the
 * axis weighs double, so a grid moves along its rows and columns. `rows`:
 * a scrolling list, where up and down step row by row.
 */
export function pickFocusTarget(from, candidates, direction, rows = false) {
  if (!from) {
    return candidates.length > 0 ? 0 : -1;
  }
  const axis = DIRECTIONS[direction];
  if (!axis) {
    return -1;
  }
  const a = box(from);
  const ahead = [];
  candidates.forEach((rect, index) => {
    const b = box(rect);
    if ((b.x - a.x) * axis.x + (b.y - a.y) * axis.y <= 1) {
      return;
    }
    // Side by side on this axis (mostly overlapping along it): not ahead.
    const [a0, a1, b0, b1] = axis.x
      ? [a.left, a.right, b.left, b.right]
      : [a.top, a.bottom, b.top, b.bottom];
    const overlap = Math.min(a1, b1) - Math.max(a0, b0);
    if (overlap > Math.min(a1 - a0, b1 - b0) / 2) {
      return;
    }
    const along = Math.max(
      0,
      axis.x > 0
        ? b.left - a.right
        : axis.x < 0
          ? a.left - b.right
          : axis.y > 0
            ? b.top - a.bottom
            : a.top - b.bottom
    );
    const across = axis.x
      ? spanGap(a.top, a.bottom, b.top, b.bottom)
      : spanGap(a.left, a.right, b.left, b.right);
    // Ties between overlapping rows: the one lined up (by its start or its
    // centre) with the current control.
    const offset = axis.x
      ? Math.min(Math.abs(b.y - a.y), Math.abs(b.top - a.top))
      : Math.min(Math.abs(b.x - a.x), Math.abs(b.left - a.left));
    ahead.push({ index, along, across, offset });
  });
  // In a list (`rows`), up and down go to the next row, then to the control
  // in it nearest across: a small box at a row's end is not skipped.
  const nearest = Math.min(...ahead.map((entry) => entry.along));
  let best = -1;
  let bestScore = Infinity;
  ahead.forEach(({ index, along, across, offset }) => {
    const score =
      rows && axis.y
        ? along > nearest + ROW_BAND
          ? Infinity
          : across * 2 + offset * 0.01
        : along + across * 2 + offset * 0.01;
    if (score < bestScore) {
      bestScore = score;
      best = index;
    }
  });
  return best;
}

// Laid out and shown: not in a closed <details> nor under visibility:hidden,
// nor inert (the menu's Flight deck under its Seal sheet).
const visible = (element) =>
  element.getClientRects().length > 0 &&
  (element.checkVisibility?.({ visibilityProperty: true }) ?? true) &&
  !element.closest?.('[inert]');

/** The menu step's forward control, when it can be pressed. */
export function menuHome(menuScreen) {
  return (
    [...(menuScreen?.querySelectorAll(MENU_HOME_SELECTOR) ?? [])].find(
      visible
    ) ?? null
  );
}

function scrollable(element) {
  if (element.scrollHeight <= element.clientHeight + 1) return false;
  return /(auto|scroll)/.test(getComputedStyle(element).overflowY);
}

/** The nearest scrolling box around `element`, inside `root`, or null. */
function scrollerOf(element, root) {
  for (
    let node = element.parentElement;
    node && node !== root;
    node = node.parentElement
  ) {
    if (scrollable(node)) return node;
  }
  return null;
}

// The screen under no layer (the menu).
const BASE = Object.keys(SCREENS).find((name) => SCREENS[name].base);

const hintMarkup = ([glyphs, label]) =>
  `<span class="pad-hints__item">${glyphs
    .split(' ')
    .map(
      (key) =>
        `<i class="pad-hints__glyph${key.length > 1 ? ' pad-hints__glyph--wide' : ''}">${key}</i>`
    )
    .join('')}${label}</span>`;

/**
 * The pad's side of every menu and overlay. `ui` is the UISystem, handed to
 * the screens' rows (runHolds.js SCREENS) and read for Settings' binding
 * capture.
 */
export class GamepadMenuNav {
  constructor(ui) {
    this.ui = ui;
    // A <select> whose value the d-pad changes, entered and left with A.
    this.editing = null;
    this.hints = null;
  }

  /** The screen a pad navigates: the input layer stack's top when it is
   * shown, else the menu when it is (not in flight, not while the PRESS
   * START gate still keeps it gated, not while the remote link covers it,
   * inert: the run is starting); or null. */
  screen() {
    const shown = (element) =>
      element &&
      !element.inert &&
      !element.classList.contains('hidden') &&
      !element.classList.contains('menu-screen--gated');
    const layer = inputLayers.top();
    if (layer) {
      return shown(layer.element)
        ? { id: layer.name, element: layer.element }
        : null;
    }
    const base = document.getElementById(`${BASE}-screen`);
    return shown(base) ? { id: BASE, element: base } : null;
  }

  /** One pad press (InputSystem 'gamepad-ui-nav'): d-pad/stick move the
   * focus, A presses, B goes back, LB/RB switch tabs; a top layer with its
   * own pad map takes the press instead (the level-up's X/Y reroll and
   * banish, its cards following the move and confirm bindings; the HUD
   * editor's instruments). */
  handle(action) {
    const { ui } = this;
    const top = inputLayers.top();
    if (top?.onPad) {
      top.onPad(action);
      return;
    }
    const screen = this.screen();
    if (!screen) return;
    if (ui.settingsPanel.capturing) {
      // Waiting for a key: B gives up (a pad binding takes any button).
      if (action === 'back' && ui.settingsPanel.captureDevice === 'keyboard') {
        ui.settingsPanel.cancelBindingCapture();
        this.refreshHints();
      }
      return;
    }
    const { id, element } = screen;
    if (this.editing && !this.editing.isConnected) this.editing = null;
    if (this.editing) {
      this.edit(action);
      return;
    }

    switch (action) {
      case 'up':
      case 'down':
      case 'left':
      case 'right':
      case 'confirm':
        this.press(element, action);
        break;
      case 'back':
        this.back(id);
        break;
      case 'tabPrev':
      case 'tabNext':
        this.cycleTab(id, element, action === 'tabPrev' ? -1 : 1);
        break;
      default:
        break;
    }
    this.refreshHints();
  }

  /** B: what the screen's row says (nothing without one). */
  back(id) {
    screenRow(id, this.ui)?.back?.[1](this.ui);
  }

  /** LB/RB: the screen's previous or next tab; the menu step's forward
   * control takes the focus, else the tab its row returns, if any. */
  cycleTab(id, element, step) {
    const tabs = screenRow(id, this.ui)?.tabs;
    if (!tabs) return;
    const tab = tabs[1](this.ui, step);
    (menuHome(element) ?? tab)?.focus();
  }

  /** A d-pad move or A in `root`: the focus moves, or the focused control
   * is pressed (a list is entered, for the d-pad to change it). */
  press(root, action) {
    if (action !== 'confirm') {
      this.move(root, action);
      return;
    }
    const active = document.activeElement;
    if (!active || !root.contains(active) || active === root) {
      this.move(root, null);
    } else if (active.tagName === 'SELECT') {
      this.editing = active;
      active.classList.add('is-pad-editing');
    } else {
      active.click();
    }
  }

  /** The d-pad steps the list being edited; A or B leaves it. */
  edit(action) {
    const select = this.editing;
    if (action === 'confirm' || action === 'back') {
      select.classList.remove('is-pad-editing');
      this.editing = null;
      this.refreshHints();
      return;
    }
    if (!STEP_ACTIONS.has(action)) return;
    const step = action === 'left' || action === 'up' ? -1 : 1;
    const count = select.options.length;
    select.selectedIndex = (select.selectedIndex + step + count) % count;
    select.dispatchEvent(new Event('change', { bubbles: true }));
    // The menu rebuilds its list on a change: keep editing the new one.
    const rebuilt = select.id && document.getElementById(select.id);
    if (rebuilt && rebuilt !== select) {
      this.editing = rebuilt;
      rebuilt.classList.add('is-pad-editing');
      rebuilt.focus();
    }
  }

  /** Focus the nearest control `direction` of the focused one (null: the
   * menu step's forward control, else the screen's first). Sliders take
   * left/right. */
  move(root, direction) {
    const active = document.activeElement;
    const current = active && root.contains(active) ? active : null;
    if (
      current?.type === 'range' &&
      (direction === 'left' || direction === 'right')
    ) {
      if (direction === 'left') current.stepDown();
      else current.stepUp();
      current.dispatchEvent(new Event('input', { bubbles: true }));
      current.dispatchEvent(new Event('change', { bubbles: true }));
      return;
    }
    const home = current ? null : menuHome(root);
    if (home) {
      home.focus();
      return;
    }
    // A scrolling panel that holds controls is not a stop of its own.
    const all = [...root.querySelectorAll(GAMEPAD_FOCUSABLE_SELECTOR)];
    const candidates = all.filter(
      (candidate) =>
        candidate !== current &&
        visible(candidate) &&
        !all.some((other) => other !== candidate && candidate.contains(other))
    );
    // Inside a scrolling list, its own controls first (rows scrolled out of
    // sight), before a footer laid over it.
    const scroller = current && scrollerOf(current, root);
    const pools = scroller
      ? [
          candidates.filter((candidate) => scroller.contains(candidate)),
          candidates,
        ]
      : [candidates];
    for (const pool of pools) {
      const index = pickFocusTarget(
        current?.getBoundingClientRect() ?? null,
        pool.map((candidate) => candidate.getBoundingClientRect()),
        direction,
        pool !== candidates
      );
      if (index >= 0) {
        pool[index].focus();
        pool[index].scrollIntoView?.({ block: 'nearest' });
        return;
      }
    }
  }

  /** Right stick (InputSystem 'gamepad-ui-scroll'): the list or text under
   * the focus scrolls, else the screen's longest one. */
  scroll(dy) {
    const screen = this.screen();
    if (!screen || !dy) return;
    const active = document.activeElement;
    let target =
      active && screen.element.contains(active)
        ? scrollerOf(active, screen.element.parentElement)
        : null;
    if (!target) {
      let most = 0;
      screen.element.querySelectorAll('*').forEach((node) => {
        const overflow = node.scrollHeight - node.clientHeight;
        if (overflow > most && visible(node) && scrollable(node)) {
          most = overflow;
          target = node;
        }
      });
    }
    target?.scrollBy?.(0, dy * SCROLL_STEP);
  }

  /** The strip naming the buttons that work here, while the pad is used. */
  refreshHints() {
    if (typeof document === 'undefined' || !document.body) return;
    if (!this.hints) {
      this.hints = document.createElement('div');
      this.hints.id = 'pad-hints';
      this.hints.className = 'pad-hints';
      document.body.appendChild(this.hints);
    }
    const screen = this.screen();
    const row = screen && screenRow(screen.id, this.ui);
    const hints = row?.hints;
    const shown =
      document.body.dataset.inputDevice === 'gamepad' &&
      Boolean(screen) &&
      (typeof hints === 'function' ? hints(this.ui) : hints !== false);
    this.hints.hidden = !shown;
    if (!shown) return;
    const { settingsPanel } = this.ui;
    const active = document.activeElement;
    let items;
    if (settingsPanel.capturing) {
      items =
        settingsPanel.captureDevice === 'keyboard' ? [['B', 'Cancel']] : [];
    } else if (this.editing) {
      items = [
        ['◀ ▶', 'Change'],
        ['A', 'Done'],
      ];
    } else {
      const press =
        active?.tagName === 'SELECT' ? 'Change' : row?.press ?? 'Select';
      // The pad's pointer (padPointer.js) works on every screen but the
      // credits that roll (`sticks: false`).
      const sticks =
        row?.sticks === false
          ? []
          : [
              ['L-Stick', 'Point'],
              ['R-Stick', 'Scroll'],
            ];
      items = [
        ['A', press],
        ...(row?.back ? [['B', row.back[0]]] : []),
        ...(row?.tabs ? [['LB RB', row.tabs[0]]] : []),
        ...sticks,
      ];
      if (active?.type === 'range') items.unshift(['◀ ▶', 'Adjust']);
    }
    this.hints.dataset.screen = screen.id;
    this.hints.innerHTML = items.map(hintMarkup).join('');
  }

  /** Hints follow the screens opening and closing, whatever opened them;
   * a list being edited is left when the focus goes elsewhere. */
  watchScreens() {
    if (typeof MutationObserver === 'undefined') return;
    const observer = new MutationObserver(() => this.refreshHints());
    document.querySelectorAll('.screen').forEach((element) =>
      observer.observe(element, {
        attributes: true,
        attributeFilter: ['class'],
      })
    );
    document.addEventListener('focusin', () => {
      if (this.editing && document.activeElement !== this.editing) {
        this.editing.classList.remove('is-pad-editing');
        this.editing = null;
      }
      if (document.body.dataset.inputDevice === 'gamepad') this.refreshHints();
    });
  }
}
