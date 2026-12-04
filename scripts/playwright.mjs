// The one place the tools (capture.mjs, sonda.mjs) find Playwright. It is
// not a project dependency (the owner decided against one): the owner's Mac
// has it from Homebrew's @playwright/cli, a cloud machine at /opt/node-tools.

import { createRequire } from 'node:module';

const PLAYWRIGHT_PATHS = [
  '/opt/homebrew/lib/node_modules/@playwright/cli/node_modules/playwright',
  '/opt/node-tools/node_modules/playwright',
];

/** Playwright's chromium; prints the same message and exits when none is found. */
export function loadChromium() {
  const require = createRequire(import.meta.url);
  for (const path of PLAYWRIGHT_PATHS) {
    try {
      return require(path).chromium;
    } catch {
      // the next place
    }
  }
  console.error(
    `Playwright nao encontrado. As ferramentas procuram em ${PLAYWRIGHT_PATHS.join(' e em ')} (no Mac: brew install playwright-cli). Nenhuma outra copia e usada.`
  );
  process.exit(1);
}
