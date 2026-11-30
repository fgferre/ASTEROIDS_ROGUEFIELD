/**
 * The probe (PLAN.md front 0): drives the running dev server in headless
 * Chromium and prints the numbers the structural fronts are judged by, as a
 * table, and the same as JSON with --saida.
 *
 *   npm run sonda -- [--url <address>] [--so <stage>] [--saida <file.json>]
 *
 * --url    page address of a running dev server, default
 *          http://localhost:5500/ASTEROIDS_ROGUEFIELD/; desktop=force,
 *          debugLogging=0 and quality=high are added (high pinned, so the
 *          automatic preset does not move mid-sample and counts compare).
 * --so     one stage only: carregamento, menu, partida or horda.
 * --saida  also write the results as JSON to this file.
 *
 * Stages (each with its own time limit: one that runs out is reported as
 * such, the rest go on):
 *  carregamento  navigation to the opening's "Press any key" being ready.
 *  menu          10 s on the menu after the gate: frame interval (mean,
 *                worst), the menu renderer's info.
 *  partida       Enter through the gate, pilot and Quick Launch into a run,
 *                then 20 s of it: worst frame, long tasks, the game
 *                renderer's info, JS heap, sim/draw per frame.
 *  horda         mite, drone and tether at N = 1, 30, 100, 300
 *                (?content=enemies/<id>&count=N, ship not shooting so the N stay alive): calls, triangles,
 *                sim and draw per frame, 5 s each after a 3 s settle.
 *
 * Where the numbers come from (dev builds only; the published game exposes
 * none of it): the frame interval, worst frame and the 'simulation' and
 * 'render' phases from the game's PerformanceMonitor (window.performanceMonitor
 * in dev, src/app.js); renderer info from the canvas's data-renderer-info
 * (publishRendererInfo in src/utils/PerformanceMonitor.js); long tasks from a
 * PerformanceObserver and heap from performance.memory, both the browser's.
 *
 * Meaningful only on a real GPU (the owner's Mac, a phone): every time —
 * loading, frame intervals, worst frame, long tasks, sim and draw ms. A
 * software-rendered machine (a cloud box) only proves the tool runs; there
 * read the counts: calls, triangles, textures, geometries, programs, enemies,
 * and the heap. 'draw' is the CPU time of Renderer3D.render (the GPU works on
 * after it returns: that wait shows in the frame interval, not in 'draw').
 *
 * Playwright is found by scripts/playwright.mjs. Node built-ins only otherwise.
 */

import { writeFileSync } from 'node:fs';
import { parseArgs } from 'node:util';
import { loadChromium } from './playwright.mjs';

const STAGES = ['carregamento', 'menu', 'partida', 'horda'];
const HELP = `Uso: npm run sonda -- [--url <endereco>] [--so ${STAGES.join('|')}] [--saida <arquivo.json>]`;

const { values: opts } = parseArgs({
  options: {
    url: {
      type: 'string',
      default: 'http://localhost:5500/ASTEROIDS_ROGUEFIELD/',
    },
    so: { type: 'string' },
    saida: { type: 'string' },
  },
});
if (opts.so && !STAGES.includes(opts.so)) {
  console.error(HELP);
  process.exit(1);
}
const wanted = (stage) => !opts.so || opts.so === stage;

const MENU_MS = 10000;
const RUN_MS = 20000;
const HORDE_SETTLE_MS = 3000;
const HORDE_MS = 5000;
// The tether is the content file `mine` (displayName 'Tether'): there is no
// `enemies/tether`, an unknown id leaves a normal run behind.
const HORDE_KINDS = [
  { label: 'mite', id: 'mite' },
  { label: 'drone', id: 'drone' },
  { label: 'tether', id: 'mine' },
];
const HORDE_COUNTS = [1, 30, 100, 300];
// Time limits: a stage past its own is reported as timed out, not waited on.
const LOAD_LIMIT_MS = 240000;
const MENU_LIMIT_MS = MENU_MS + 60000;
const RUN_LIMIT_MS = RUN_MS + 120000;
const HORDE_LIMIT_MS = 180000;

function address(query = {}) {
  const url = new URL(opts.url);
  const defaults = { desktop: 'force', debugLogging: '0', quality: 'high' };
  for (const [key, value] of Object.entries({ ...defaults, ...query })) {
    if (!url.searchParams.has(key)) url.searchParams.set(key, value);
  }
  return url.href;
}

class TimedOut extends Error {}

const failure = (error) =>
  error instanceof TimedOut
    ? `tempo esgotado (${error.message})`
    : error.message.split('\n')[0];

async function withLimit(ms, work) {
  let timer;
  const limit = new Promise((_, reject) => {
    timer = setTimeout(
      () => reject(new TimedOut(`passou de ${ms / 1000} s`)),
      ms
    );
  });
  // Past the limit the work is left to fail when its page closes.
  const job = work();
  job.catch(() => {});
  try {
    return await Promise.race([job, limit]);
  } finally {
    clearTimeout(timer);
  }
}

// In the page from its first script: the gate's moment and the long tasks.
function pageProbe() {
  window.__sonda = { gateAt: null, longTasks: [] };
  const watch = new MutationObserver(() => {
    const gate = document.getElementById('loading-screen');
    if (gate?.classList.contains('loading-screen--ready')) {
      window.__sonda.gateAt = performance.now();
      watch.disconnect();
    }
  });
  watch.observe(document, {
    subtree: true,
    attributes: true,
    attributeFilter: ['class'],
  });
  new PerformanceObserver((list) => {
    for (const entry of list.getEntries()) {
      window.__sonda.longTasks.push(entry.duration);
    }
  }).observe({ type: 'longtask', buffered: true });
}

async function openPage(browser) {
  const context = await browser.newContext({
    viewport: { width: 1280, height: 800 },
  });
  // The dev server's live reload never connects: an edit saved mid-probe
  // would reload the page under the sample.
  await context.routeWebSocket(/.*/, () => {});
  const page = await context.newPage();
  page.on('pageerror', (error) => console.error('pageerror:', error.message));
  await page.addInitScript(pageProbe);
  return { context, page };
}

// Starts a sample: the monitor's counters and the long tasks from zero, the
// canvas's renderer info cleared so the one read at the end is fresh.
function startSample(page, canvasId) {
  return page.evaluate((id) => {
    window.performanceMonitor.reset();
    window.__sonda.longTasks.length = 0;
    delete document.getElementById(id).dataset.rendererInfo;
  }, canvasId);
}

// Ends a sample: every reading, null where the page has none.
async function readSample(page, canvasId) {
  await page
    .waitForFunction(
      (id) => document.getElementById(id).dataset.rendererInfo,
      canvasId,
      { timeout: 3000 }
    )
    .catch(() => {});
  return page.evaluate((id) => {
    const monitor = window.performanceMonitor;
    const elapsed = performance.now() - monitor.sessionStartTime;
    const phases = monitor.getPhaseReport();
    const info = document.getElementById(id).dataset.rendererInfo;
    const longTasks = window.__sonda.longTasks;
    return {
      frames: monitor.totalFrames,
      intervalMeanMs: monitor.totalFrames
        ? elapsed / monitor.totalFrames
        : null,
      intervalWorstMs: Number.isFinite(monitor.minFPS)
        ? 1000 / monitor.minFPS
        : null,
      simMeanMs: phases.simulation?.mean ?? null,
      simMaxMs: phases.simulation?.max ?? null,
      drawMeanMs: phases.render?.mean ?? null,
      drawMaxMs: phases.render?.max ?? null,
      longTasks: longTasks.length,
      longTaskWorstMs: longTasks.length ? Math.max(...longTasks) : null,
      heapMB: performance.memory
        ? performance.memory.usedJSHeapSize / 1048576
        : null,
      enemies: monitor.metrics.enemies,
      renderer: info ? JSON.parse(info) : null,
    };
  }, canvasId);
}

// The menu's own flow into a run: Enter leaves the opening, starts at the
// gate, keeps the pilot, presses Quick Launch and skips any story; until the
// simulation steps.
async function enterRun(page) {
  const running = () =>
    page.evaluate(
      () =>
        (window.performanceMonitor.phaseTiming.simulation?.count ?? 0) > 0 &&
        !document.getElementById('game-ui').classList.contains('hidden')
    );
  await page.evaluate(() => window.performanceMonitor.reset());
  while (!(await running())) {
    await page.keyboard.press('Enter');
    await page.waitForTimeout(2500);
  }
}

async function flow(browser, results) {
  const steps = [];
  if (wanted('carregamento') || wanted('menu') || wanted('partida')) {
    steps.push('carregamento');
  }
  if (wanted('menu')) steps.push('menu');
  if (wanted('partida')) steps.push('partida');
  if (steps.length === 0) return;

  const { context, page } = await openPage(browser);
  try {
    for (const step of steps) {
      try {
        if (step === 'carregamento') {
          const gateMs = await withLimit(LOAD_LIMIT_MS, async () => {
            await page.goto(address(), { waitUntil: 'load' });
            await page.waitForFunction(
              () => window.__sonda.gateAt !== null,
              null,
              { timeout: 0, polling: 250 }
            );
            return page.evaluate(() => window.__sonda.gateAt);
          });
          if (wanted('carregamento')) {
            results.push({ stage: 'carregamento', gateMs });
          }
        } else if (step === 'menu') {
          const sample = await withLimit(MENU_LIMIT_MS, async () => {
            await startSample(page, 'menu-background-canvas');
            await page.waitForTimeout(MENU_MS);
            return readSample(page, 'menu-background-canvas');
          });
          results.push({ stage: 'menu', ...sample });
        } else {
          const sample = await withLimit(RUN_LIMIT_MS, async () => {
            await enterRun(page);
            await startSample(page, 'game-canvas');
            await page.waitForTimeout(RUN_MS);
            return readSample(page, 'game-canvas');
          });
          results.push({ stage: 'partida', ...sample });
        }
      } catch (error) {
        // A step that failed leaves the page where the next cannot start.
        const why = failure(error);
        for (const rest of steps.slice(steps.indexOf(step))) {
          if (wanted(rest)) {
            results.push({
              stage: rest,
              failed: rest === step ? why : `${step} falhou: ${why}`,
            });
          }
        }
        break;
      }
    }
  } finally {
    await context.close();
  }
}

async function horde(browser, results) {
  for (const { label, id } of HORDE_KINDS) {
    for (const count of HORDE_COUNTS) {
      const stage = `horda ${label} x${count}`;
      const { context, page } = await openPage(browser);
      try {
        const sample = await withLimit(HORDE_LIMIT_MS, async () => {
          await page.goto(
            address({
              content: `enemies/${id}`,
              count: String(count),
            }),
            { waitUntil: 'load' }
          );
          await page.waitForFunction(
            () =>
              (window.performanceMonitor?.phaseTiming.simulation?.count ?? 0) >
              0,
            null,
            { timeout: 0, polling: 250 }
          );
          await page.waitForTimeout(HORDE_SETTLE_MS);
          await startSample(page, 'game-canvas');
          await page.waitForTimeout(HORDE_MS);
          return readSample(page, 'game-canvas');
        });
        results.push({ stage, asked: count, ...sample });
      } catch (error) {
        results.push({ stage, failed: failure(error) });
      } finally {
        await context.close();
      }
    }
  }
}

const NOT_READ = 'n/d';
const ms = (value) => (value == null ? NOT_READ : value.toFixed(1));
const count = (value) => (value == null ? NOT_READ : String(value));

function table(results) {
  const columns = [
    ['etapa', (r) => r.stage],
    ['gate ms', (r) => (r.gateMs === undefined ? '' : ms(r.gateMs))],
    ['intervalo medio ms', (r) => ms(r.intervalMeanMs)],
    ['pior quadro ms', (r) => ms(r.intervalWorstMs)],
    ['sim ms (medio/max)', (r) => `${ms(r.simMeanMs)}/${ms(r.simMaxMs)}`],
    ['draw ms (medio/max)', (r) => `${ms(r.drawMeanMs)}/${ms(r.drawMaxMs)}`],
    [
      'long tasks (n/pior ms)',
      (r) => `${r.longTasks}/${ms(r.longTaskWorstMs)}`,
    ],
    ['calls', (r) => count(r.renderer?.calls)],
    ['triangulos', (r) => count(r.renderer?.triangles)],
    ['texturas', (r) => count(r.renderer?.textures)],
    ['geometrias', (r) => count(r.renderer?.geometries)],
    ['programas', (r) => count(r.renderer?.programs)],
    ['heap MB', (r) => ms(r.heapMB)],
    ['inimigos', (r) => count(r.enemies)],
  ];
  const rows = results.map((r) => {
    if (r.failed) return [r.stage, `FALHOU: ${r.failed}`];
    if (r.stage === 'carregamento') return [r.stage, ms(r.gateMs)];
    return columns.map(([, cell]) => cell(r));
  });
  const header = columns.map(([name]) => name);
  const widths = header.map((name, i) =>
    Math.max(name.length, ...rows.map((row) => (row[i] ?? '').length))
  );
  const line = (row) =>
    row.map((cell, i) => (cell ?? '').padEnd(widths[i])).join('  ');
  return [line(header), ...rows.map(line)].join('\n');
}

const chromium = loadChromium();
const browser = await chromium.launch({
  args: [
    ...(process.platform === 'darwin' ? ['--use-angle=metal'] : []),
    '--enable-gpu',
    '--ignore-gpu-blocklist',
    '--enable-precise-memory-info',
    '--mute-audio',
  ],
});
const results = [];
try {
  await flow(browser, results);
  if (wanted('horda')) await horde(browser, results);
} finally {
  await browser.close();
}

console.log(table(results));
for (const r of results) {
  if (r.asked !== undefined && r.enemies !== r.asked) {
    console.log(
      `AVISO: ${r.stage}: pedidos ${r.asked}, vivos ${count(r.enemies)} (limite do jogo ou cena que nao montou): a linha nao mede ${r.asked}.`
    );
  }
}
console.log(
  `\nTempos so valem numa GPU real; numa maquina sem GPU leia so as contagens e o heap. "${NOT_READ}": a pagina nao publica esse numero (ex.: o menu ainda nao chama publishRendererInfo).`
);
if (opts.saida) {
  writeFileSync(
    opts.saida,
    `${JSON.stringify({ url: opts.url, at: new Date().toISOString(), results }, null, 2)}\n`
  );
}
if (results.some((r) => r.failed)) process.exitCode = 1;
