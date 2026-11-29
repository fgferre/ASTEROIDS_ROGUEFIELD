import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { START_FAILED_LINE } from '../../../src/modules/menu/loadingScreen.js';

const SOURCE = readFileSync(
  new URL('../../../src/public/loadFailure.js', import.meta.url),
  'utf8'
);

function classList(...initial) {
  const set = new Set(initial);
  return {
    add: (name) => set.add(name),
    remove: (name) => set.delete(name),
    contains: (name) => set.has(name),
  };
}

// The classic script, run against a page that has only what it touches.
function page({ loadingHidden = false } = {}) {
  const line = {
    textContent: 'Loading the game',
    classList: classList('is-real'),
  };
  const screen = {
    classList: classList(...(loadingHidden ? ['hidden'] : [])),
    querySelector: () => line,
  };
  const menu = { classList: classList() };
  const document = {
    getElementById: (id) => (id === 'loading-screen' ? screen : menu),
  };
  let heard;
  const window = {
    addEventListener: (type, listener, capture) => {
      heard = { type, listener, capture };
    },
  };
  new Function('window', 'document', SOURCE)(window, document);
  return { line, screen, menu, heard };
}

describe('a game file that does not download', () => {
  it('puts the start-failed line on the loading screen and keeps the menu shut', () => {
    const { line, screen, menu, heard } = page();
    expect(heard.type).toBe('error');
    expect(heard.capture).toBe(true);

    heard.listener({ target: { tagName: 'SCRIPT', type: 'module' } });

    expect(line.textContent).toBe(START_FAILED_LINE);
    expect(line.classList.contains('is-real')).toBe(false);
    expect(screen.classList.contains('loading-screen--failed')).toBe(true);
    expect(menu.classList.contains('hidden')).toBe(true);
  });

  it('leaves the page alone for anything but the module of the game, or once the game is up', () => {
    const picture = page();
    picture.heard.listener({ target: { tagName: 'IMG' } });
    picture.heard.listener({ target: { tagName: 'SCRIPT', type: '' } });
    expect(picture.line.textContent).toBe('Loading the game');

    const playing = page({ loadingHidden: true });
    playing.heard.listener({ target: { tagName: 'SCRIPT', type: 'module' } });
    expect(playing.line.textContent).toBe('Loading the game');
    expect(playing.menu.classList.contains('hidden')).toBe(false);
  });
});
