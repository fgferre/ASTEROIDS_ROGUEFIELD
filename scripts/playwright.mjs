// The one place the tools (capture.mjs, sonda.mjs) find Playwright. It is
// not a project dependency (the owner decided against one): the owner's Mac
// has it from Homebrew's @playwright/cli, a cloud machine at /opt/node-tools.
// A Homebrew upgrade moves Playwright to a browser build it has not
// downloaded; the tools then open the machine's own Chrome and say so.

import { createRequire } from 'node:module';

const PLAYWRIGHT_PATHS = [
  '/opt/homebrew/lib/node_modules/@playwright/cli/node_modules/playwright',
  '/opt/node-tools/node_modules/playwright',
];

// Playwright's own browser, or the installed Chrome when that build is not
// on disk (any other launch failure is the caller's to see).
function withInstalledChrome(chromium) {
  return {
    async launch(options) {
      try {
        return await chromium.launch(options);
      } catch (error) {
        if (!/Executable doesn't exist/.test(error.message)) throw error;
        console.error(
          'Playwright nao tem o seu navegador baixado; usando o Chrome instalado.'
        );
        return chromium.launch({ ...options, channel: 'chrome' });
      }
    },
  };
}

/** Playwright's chromium; prints the same message and exits when none is found. */
export function loadChromium() {
  const require = createRequire(import.meta.url);
  for (const path of PLAYWRIGHT_PATHS) {
    try {
      return withInstalledChrome(require(path).chromium);
    } catch {
      // the next place
    }
  }
  console.error(
    `Playwright nao encontrado. As ferramentas procuram em ${PLAYWRIGHT_PATHS.join(' e em ')} (no Mac: brew install playwright-cli). Nenhuma outra copia e usada.`
  );
  process.exit(1);
}
