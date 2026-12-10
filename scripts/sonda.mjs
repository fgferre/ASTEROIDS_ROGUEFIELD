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
 * --so     one stage only: carregamento, menu, partida, horda, jornada or
 *          contexto.
 * --saida  also write the results as JSON to this file.
 *
 * Stages (each with its own time limit: one that runs out is reported as
 * such, the rest go on):
 *  carregamento  navigation to the opening's "Press any key" being ready.
 *  menu          10 s on the menu after the gate: frame interval (mean,
 *                worst), the renderer's info on the menu's stage, the
 *                preparer's longest step.
 *  partida       Enter through the gate, pilot and Quick Launch into a run,
 *                then 20 s of it: worst frame, long tasks, the game
 *                renderer's info, JS heap, sim/draw per frame, the
 *                preparer's longest step.
 *  horda         mite, drone and tether at N = 1, 30, 100, 300
 *                (?content=enemies/<id>&count=N, ship not shooting so the N stay alive): calls, triangles,
 *                sim and draw per frame, 5 s each after a 3 s settle.
 *  jornada       the moments where the game may hitch loading a scene, each
 *                with its worst frame, its long tasks and the renderer's
 *                counts (programs, textures, geometries) before and after:
 *                  historia  Quick Launch pressed to the story's end. A new
 *                            pilot's Quick Launch is the Campaign's first
 *                            open sector, and every campaign launch tells
 *                            the story, then flies the journey (no dev flag).
 *                  viagem    the story's end to the journey's (travelScene).
 *                  chegada   the journey's end (the sector's place shown)
 *                            through the intro and 5 s of the sector's run.
 *                  chefe     ?content=bosses/prime (the first Warden): its
 *                            spawn to its 'boss-arrived' (it closed up).
 *                            That page spawns it under the run's intro, so
 *                            its own entrance plays but not the letterbox
 *                            and camera shot of a layer's boss (a warning
 *                            says so).
 *                The moments are cut at the game's own events
 *                ('game-started', 'cinematic-started'/'-ended' with their
 *                kind, 'boss-spawned', 'boss-arrived'): the probe serves the
 *                page an EventBus.js with a few lines appended that hand
 *                each emit to the probe (the game's files are untouched; dev
 *                server only). A moment never reached is reported with why.
 *                The counts before/after are the canvas's last published
 *                renderer info (written every 0.5 s) at those events: work
 *                done right after an event (a scene built on the cut) lands
 *                in the moment it opens. Frames and long tasks are those
 *                that overlap the moment (from rAF and a PerformanceObserver).
 *                Here the counts are the point: programs compiled, textures
 *                and geometries added during the moment are what loading on
 *                demand changes, and they are the same on any machine.
 *  contexto     the graphics context lost and restored in a fight
 *                (?content=enemies/drone&count=60, as a phone's screen lock
 *                or a laptop's sleep does): once the programs stop growing
 *                (the warm-up's queue done), WEBGL_lose_context loses it,
 *                restores it a second later, and the stage reads the
 *                programs before, just after and once back (or at its
 *                limit), the first frame after the restore, the worst
 *                frame after that one up to 5 s past the programs' return,
 *                and the page's console errors from the loss on. A warning
 *                flags any error, programs not back to CONTEXT_BACK_SHARE of
 *                their count before the loss (what the world no longer holds
 *                is not made again: the loading compiled the ship's other
 *                hulls, gone since; about a tenth of the count on 8/12, not
 *                traced one by one), or a long frame after the first (that
 *                first one draws everything on screen anew).
 *
 * Where the numbers come from (dev builds only; the published game exposes
 * none of it): the frame interval, worst frame and the 'simulation' and
 * 'render' phases from the game's PerformanceMonitor (window.performanceMonitor
 * in dev, src/app.js); renderer info from the canvas's data-renderer-info
 * (publishRendererInfo in src/utils/PerformanceMonitor.js); the preparer's
 * longest step, its job and phase ('preparador'), from the canvas's
 * data-prepare-worst (publishPrepareStep, the same file: a held one, finished
 * at once under a transition, is marked so); long tasks from a
 * PerformanceObserver and heap from performance.memory, both the browser's.
 *
 * Meaningful only on a real GPU (the owner's Mac, a phone): every time —
 * loading, frame intervals, worst frame, long tasks, sim and draw ms. A
 * software-rendered machine (a cloud box) only proves the tool runs (the
 * jornada's worst frames and long tasks too: there the CPU draws every
 * pixel); there read the counts: calls, triangles, textures, geometries,
 * programs, enemies, and the heap. 'draw' is the CPU time of
 * Renderer3D.render (the GPU works on after it returns: that wait shows in
 * the frame interval, not in 'draw').
 *
 * Playwright is found by scripts/playwright.mjs. Node built-ins only otherwise.
 */

import { writeFileSync } from 'node:fs';
import { parseArgs } from 'node:util';
import { loadChromium } from './playwright.mjs';

const STAGES = [
  'carregamento',
  'menu',
  'partida',
  'horda',
  'jornada',
  'contexto',
];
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
// The jornada: Enter pressed until a run starts; the story (25 s), the
// journey (7 to 16 s) and the intro (3 s) then play on their own.
const JOURNEY_START_LIMIT_MS = 120000;
const JOURNEY_SCENES_LIMIT_MS = 150000;
const ARRIVAL_TAIL_MS = 5000;
const BOSS_ID = 'prime';
const BOSS_SPAWN_LIMIT_MS = 60000;
const BOSS_ARRIVAL_LIMIT_MS = 60000;
// The contexto stage: programs steady this long before the loss, the
// restore a second after it, programs back within the limit, and the frame
// past the first one after the restore that counts as long.
const CONTEXT_COUNT = 60;
const CONTEXT_STEADY_MS = 3000;
const CONTEXT_STEADY_LIMIT_MS = 90000;
const CONTEXT_LOST_MS = 1000;
const CONTEXT_BACK_LIMIT_MS = 30000;
const CONTEXT_LONG_FRAME_MS = 50;
const CONTEXT_BACK_SHARE = 0.85;
const CONTEXT_TAIL_MS = 5000;
const JOURNEY_EVENTS = [
  'game-started',
  'cinematic-started',
  'cinematic-ended',
  'boss-spawned',
  'boss-arrived',
];
// Appended to the served src/core/EventBus.js on jornada pages: every emit
// (emit calls emitSilently) is handed to the probe first; `tapped` says the
// game loaded it.
const EVENT_TAP = `
;{const emit = EventBus.prototype.emitSilently;
if (window.__jornada) window.__jornada.tapped = true;
EventBus.prototype.emitSilently = function (name, data) {
  window.__sondaEvento?.(name, data);
  return emit.call(this, name, data);
};}
`;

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

// In a jornada page from its first script: the watched events (with the
// canvas's renderer info at each), every frame's start and every long task.
function journeyProbe(watched) {
  const log = { tapped: false, events: [], frames: [], tasks: [] };
  window.__jornada = log;
  const info = () => {
    const raw = document.getElementById('game-canvas')?.dataset.rendererInfo;
    return raw ? JSON.parse(raw) : null;
  };
  window.__sondaEvento = (name, data) => {
    if (!watched.includes(name)) return;
    log.events.push({
      name,
      t: performance.now(),
      kind: data?.kind ?? null,
      source: data?.source ?? null,
      sector: data?.sector?.id ?? data?.sector ?? null,
      renderer: info(),
    });
  };
  const frame = (t) => {
    log.frames.push(t);
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
  new PerformanceObserver((list) => {
    for (const entry of list.getEntries()) {
      log.tasks.push([entry.startTime, entry.duration]);
    }
  }).observe({ type: 'longtask', buffered: true });
}

async function openPage(browser, { journey = false } = {}) {
  const context = await browser.newContext({
    viewport: { width: 1280, height: 800 },
  });
  // The dev server's live reload never connects: an edit saved mid-probe
  // would reload the page under the sample.
  await context.routeWebSocket(/.*/, () => {});
  if (journey) {
    await context.route(/\/core\/EventBus\.js(\?.*)?$/, async (route) => {
      const response = await route.fetch();
      const body = `${await response.text()}${EVENT_TAP}`;
      await route.fulfill({ response, body });
    });
  }
  const page = await context.newPage();
  page.on('pageerror', (error) => console.error('pageerror:', error.message));
  await page.addInitScript(pageProbe);
  if (journey) await page.addInitScript(journeyProbe, JOURNEY_EVENTS);
  return { context, page };
}

// Starts a sample: the monitor's counters and the long tasks from zero, the
// canvas's renderer info and the preparer's longest step cleared so the ones
// read at the end are the sample's.
function startSample(page, canvasId) {
  return page.evaluate((id) => {
    window.performanceMonitor.reset();
    window.__sonda.longTasks.length = 0;
    const { dataset } = document.getElementById(id);
    delete dataset.rendererInfo;
    delete dataset.prepareWorst;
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
    const { rendererInfo: info, prepareWorst } =
      document.getElementById(id).dataset;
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
      // none: the preparer had nothing to do
      prepareWorst: prepareWorst ? JSON.parse(prepareWorst) : null,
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

// The page up to the opening's "Press any key"; its moment, ms.
async function openToGate(page) {
  await page.goto(address(), { waitUntil: 'load' });
  await page.waitForFunction(() => window.__sonda.gateAt !== null, null, {
    timeout: 0,
    polling: 250,
  });
  return page.evaluate(() => window.__sonda.gateAt);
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
          const gateMs = await withLimit(LOAD_LIMIT_MS, () => openToGate(page));
          if (wanted('carregamento')) {
            results.push({ stage: 'carregamento', gateMs });
          }
        } else if (step === 'menu') {
          const sample = await withLimit(MENU_LIMIT_MS, async () => {
            await startSample(page, 'game-canvas');
            await page.waitForTimeout(MENU_MS);
            return readSample(page, 'game-canvas');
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

// Waits for a watched event matching `match` ({ name, kind }) until `ms`;
// false when it did not come.
function untilEvent(page, match, ms) {
  return page
    .waitForFunction(
      ({ name, kind }) =>
        window.__jornada.events.some(
          (event) => event.name === name && (!kind || event.kind === kind)
        ),
      match,
      { timeout: ms, polling: 250 }
    )
    .then(
      () => true,
      () => false
    );
}

const readJourney = (page) => page.evaluate(() => window.__jornada);
const tapped = (page) => page.evaluate(() => window.__jornada.tapped);
const UNTAPPED =
  'os eventos do jogo nao chegaram a sonda (o EventBus.js nao passou pela rota da sonda)';

const findEvent = (log, name, kind) =>
  log.events.find(
    (event) => event.name === name && (!kind || event.kind === kind)
  );

// One moment from `from` to `to` (each { t, renderer }): its worst frame
// and long tasks among those overlapping it, and the counts at both ends.
function moment(stage, log, from, to, extra = {}) {
  let worst = null;
  for (let i = 1; i < log.frames.length; i++) {
    const [a, b] = [log.frames[i - 1], log.frames[i]];
    if (b >= from.t && a <= to.t) worst = Math.max(worst ?? 0, b - a);
  }
  const tasks = log.tasks
    .filter(([start, duration]) => start + duration >= from.t && start <= to.t)
    .map(([, duration]) => duration);
  return {
    stage,
    ...extra,
    durationMs: to.t - from.t,
    frameWorstMs: worst,
    longTasks: tasks.length,
    longTaskWorstMs: tasks.length ? Math.max(...tasks) : null,
    before: from.renderer,
    after: to.renderer,
  };
}

// The campaign launch's story, journey and arrival, on one page of a new
// pilot; each moment that never came is reported with why.
async function journey(browser, results) {
  const { context, page } = await openPage(browser, { journey: true });
  let log = null;
  let tail = null;
  let why = null;
  try {
    await withLimit(LOAD_LIMIT_MS, () => openToGate(page));
    if (!(await tapped(page))) throw new Error(UNTAPPED);
    const started = await withLimit(JOURNEY_START_LIMIT_MS + 5000, async () => {
      const until = Date.now() + JOURNEY_START_LIMIT_MS;
      while (Date.now() < until) {
        if (await untilEvent(page, { name: 'game-started' }, 2500)) {
          return true;
        }
        await page.keyboard.press('Enter');
      }
      return false;
    });
    if (started) {
      const ended = await untilEvent(
        page,
        { name: 'cinematic-ended', kind: 'intro' },
        JOURNEY_SCENES_LIMIT_MS
      );
      if (ended) {
        await page.waitForTimeout(ARRIVAL_TAIL_MS);
        tail = await page.evaluate(() => {
          const raw =
            document.getElementById('game-canvas').dataset.rendererInfo;
          return {
            t: performance.now(),
            renderer: raw ? JSON.parse(raw) : null,
          };
        });
      }
    } else {
      why = `nenhuma partida comecou em ${JOURNEY_START_LIMIT_MS / 1000} s de Enter`;
    }
    log = await readJourney(page);
  } catch (error) {
    why = failure(error);
  } finally {
    await context.close();
  }

  const missing = (stage, reason) =>
    results.push({ stage, unreached: why ?? reason });
  if (!log) {
    ['historia', 'viagem', 'chegada'].forEach((stage) => missing(stage));
    return;
  }
  const run = findEvent(log, 'game-started');
  const what = run
    ? `partida de fonte ${run.source ?? '?'}, setor ${run.sector ?? 'nenhum'}`
    : '';
  const storyEnd = findEvent(log, 'cinematic-ended', 'story');
  const travelEnd = findEvent(log, 'cinematic-ended', 'travel');
  const introEnd = findEvent(log, 'cinematic-ended', 'intro');
  const played = (kind) => findEvent(log, 'cinematic-started', kind);
  const limit = `${JOURNEY_SCENES_LIMIT_MS / 1000} s`;

  if (storyEnd)
    results.push(moment('historia', log, run, storyEnd, { run: what }));
  else if (played('story'))
    missing('historia', `a historia nao acabou em ${limit}`);
  else missing('historia', `a historia nao tocou (${what})`);

  if (travelEnd) {
    results.push(moment('viagem', log, storyEnd ?? run, travelEnd));
  } else if (played('travel')) {
    missing('viagem', `a viagem nao acabou em ${limit}`);
  } else missing('viagem', `a viagem nao tocou (${what})`);

  if (travelEnd && introEnd && tail) {
    results.push(moment('chegada', log, travelEnd, tail));
  } else if (!travelEnd) {
    missing('chegada', 'sem viagem, nao ha chegada a um setor');
  } else missing('chegada', `a intro nao acabou em ${limit}`);
}

// The first Warden's entrance, alone on its content page.
async function bossEntrance(browser, results) {
  const stage = 'chefe';
  const { context, page } = await openPage(browser, { journey: true });
  try {
    const found = await withLimit(
      LOAD_LIMIT_MS + BOSS_SPAWN_LIMIT_MS + BOSS_ARRIVAL_LIMIT_MS,
      async () => {
        await page.goto(address({ content: `bosses/${BOSS_ID}` }), {
          waitUntil: 'load',
        });
        if (
          !(await untilEvent(
            page,
            { name: 'boss-spawned' },
            LOAD_LIMIT_MS + BOSS_SPAWN_LIMIT_MS
          ))
        ) {
          return (await tapped(page))
            ? `o chefe nao apareceu (?content=bosses/${BOSS_ID})`
            : UNTAPPED;
        }
        if (
          !(await untilEvent(
            page,
            { name: 'boss-arrived' },
            BOSS_ARRIVAL_LIMIT_MS
          ))
        ) {
          return `o chefe nao terminou a entrada em ${BOSS_ARRIVAL_LIMIT_MS / 1000} s`;
        }
        return readJourney(page);
      }
    );
    if (typeof found === 'string') {
      results.push({ stage, unreached: found });
      return;
    }
    results.push(
      moment(
        stage,
        found,
        findEvent(found, 'boss-spawned'),
        findEvent(found, 'boss-arrived'),
        {
          letterbox: Boolean(findEvent(found, 'cinematic-started', 'arrival')),
          cinematics: found.events
            .filter((event) => event.name.startsWith('cinematic-'))
            .map(
              (event) => `${event.name} ${event.kind} ${event.t.toFixed(0)}`
            ),
          spawnAt: findEvent(found, 'boss-spawned').t,
        }
      )
    );
  } catch (error) {
    results.push({ stage, unreached: failure(error) });
  } finally {
    await context.close();
  }
}

// The page's programs count (publishRendererInfo), null before the first.
const programsOf = (page) =>
  page.evaluate(() => {
    const raw = document.getElementById('game-canvas').dataset.rendererInfo;
    return raw ? JSON.parse(raw).programs : null;
  });

// The worst frame among `frames` that start after `from`, but the first.
function worstAfterFirst(frames, from) {
  const after = frames.filter((t) => t >= from);
  let worst = null;
  for (let i = 2; i < after.length; i++) {
    worst = Math.max(worst ?? 0, after[i] - after[i - 1]);
  }
  return worst;
}

// A fight's context lost and restored (see the header).
async function contextLoss(browser, results) {
  const stage = 'contexto';
  const { context, page } = await openPage(browser);
  const errors = [];
  let watching = false;
  page.on('console', (message) => {
    if (watching && message.type() === 'error') {
      errors.push(message.text().split('\n')[0]);
    }
  });
  try {
    const sample = await withLimit(
      LOAD_LIMIT_MS + CONTEXT_STEADY_LIMIT_MS + CONTEXT_BACK_LIMIT_MS,
      async () => {
        await page.addInitScript(() => {
          window.__frames = [];
          const frame = (t) => {
            window.__frames.push(t);
            requestAnimationFrame(frame);
          };
          requestAnimationFrame(frame);
        });
        await page.goto(
          address({
            content: 'enemies/drone',
            count: String(CONTEXT_COUNT),
          }),
          { waitUntil: 'load' }
        );
        await page.waitForFunction(
          () =>
            (window.performanceMonitor?.phaseTiming.simulation?.count ?? 0) > 0,
          null,
          { timeout: 0, polling: 250 }
        );
        // the warm-up's queue goes on in play: its programs stop growing
        let before = null;
        let steadySince = Date.now();
        const until = Date.now() + CONTEXT_STEADY_LIMIT_MS;
        while (Date.now() - steadySince < CONTEXT_STEADY_MS) {
          if (Date.now() > until) break;
          await page.waitForTimeout(500);
          const programs = await programsOf(page);
          if (programs !== before) {
            before = programs;
            steadySince = Date.now();
          }
        }
        watching = true;
        const restoredAt = await page.evaluate(async (lostMs) => {
          const gl = document
            .getElementById('game-canvas')
            .getContext('webgl2');
          const loss = gl.getExtension('WEBGL_lose_context');
          loss.loseContext();
          await new Promise((resolve) => setTimeout(resolve, lostMs));
          const at = performance.now();
          loss.restoreContext();
          return at;
        }, CONTEXT_LOST_MS);
        await page.waitForTimeout(600);
        const just = await programsOf(page);
        const backBy = Date.now() + CONTEXT_BACK_LIMIT_MS;
        let after = just;
        const back = () => after >= before * CONTEXT_BACK_SHARE;
        while (Date.now() < backBy && !back()) {
          await page.waitForTimeout(500);
          after = await programsOf(page);
        }
        const backAt = await page.evaluate(() => performance.now());
        // the rest of the re-warm (textures, uploads) goes on after
        await page.waitForTimeout(CONTEXT_TAIL_MS);
        const frames = await page.evaluate(() => window.__frames);
        const first = frames.findIndex((t) => t >= restoredAt);
        return {
          programsBefore: before,
          programsJust: just,
          programsAfter: after,
          backMs: back() ? backAt - restoredAt : null,
          firstFrameMs:
            first > 0 && frames[first + 1]
              ? frames[first + 1] - frames[first]
              : null,
          laterWorstMs: worstAfterFirst(frames, restoredAt),
        };
      }
    );
    results.push({ stage, ...sample, errors });
  } catch (error) {
    results.push({ stage, failed: failure(error) });
  } finally {
    await context.close();
  }
}

function contextTable(r) {
  if (r.failed) return `contexto: FALHOU: ${r.failed}`;
  return [
    `contexto: programas ${count(r.programsBefore)} antes, ${count(r.programsJust)} logo apos, ${count(r.programsAfter)} depois`,
    `(de volta em ${r.backMs == null ? 'nao voltou' : `${(r.backMs / 1000).toFixed(1)} s`});`,
    `primeiro quadro ${ms(r.firstFrameMs)} ms, pior depois dele ${ms(r.laterWorstMs)} ms;`,
    `erros no console ${r.errors.length}`,
  ].join(' ');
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
    ['preparador (pior passo)', (r) => prepareStep(r.prepareWorst)],
  ];
  const rows = results.map((r) => {
    if (r.failed) return [r.stage, `FALHOU: ${r.failed}`];
    if (r.stage === 'carregamento') return [r.stage, ms(r.gateMs)];
    return columns.map(([, cell]) => cell(r));
  });
  return grid(
    columns.map(([name]) => name),
    rows
  );
}

// The preparer's longest step: 'ms job/phase', '(segurado)' when finished at
// once under a held frame; '-' when it had nothing to do.
function prepareStep(step) {
  if (step === undefined) return '';
  if (step === null) return '-';
  const held = step.held ? ' (segurado)' : '';
  return `${ms(step.ms)} ${step.job}/${step.phase}${held}`;
}

function grid(header, rows) {
  const widths = header.map((name, i) =>
    Math.max(name.length, ...rows.map((row) => (row[i] ?? '').length))
  );
  const line = (row) =>
    row.map((cell, i) => (cell ?? '').padEnd(widths[i])).join('  ');
  return [line(header), ...rows.map(line)].join('\n');
}

// 'antes->depois (+n)' of one renderer count.
function change(r, key) {
  const [a, b] = [r.before?.[key], r.after?.[key]];
  if (a == null || b == null) return `${count(a)}->${count(b)}`;
  return `${a}->${b} (${b - a >= 0 ? '+' : ''}${b - a})`;
}

function journeyTable(rows) {
  const columns = [
    ['momento', (r) => r.stage],
    ['duracao s', (r) => (r.durationMs / 1000).toFixed(1)],
    ['pior quadro ms', (r) => ms(r.frameWorstMs)],
    [
      'long tasks (n/pior ms)',
      (r) => `${r.longTasks}/${ms(r.longTaskWorstMs)}`,
    ],
    ['programas', (r) => change(r, 'programs')],
    ['texturas', (r) => change(r, 'textures')],
    ['geometrias', (r) => change(r, 'geometries')],
  ];
  return grid(
    columns.map(([name]) => name),
    rows.map((r) =>
      r.unreached
        ? [r.stage, `NAO ALCANCADO: ${r.unreached}`]
        : columns.map(([, cell]) => cell(r))
    )
  );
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
const moments = [];
const restores = [];
try {
  await flow(browser, results);
  if (wanted('horda')) await horde(browser, results);
  if (wanted('jornada')) {
    await journey(browser, moments);
    await bossEntrance(browser, moments);
  }
  if (wanted('contexto')) await contextLoss(browser, restores);
} finally {
  await browser.close();
}

if (results.length) console.log(table(results));
if (moments.length) {
  console.log(`\n${journeyTable(moments)}`);
  const boss = moments.find((r) => r.stage === 'chefe' && !r.unreached);
  if (boss && !boss.letterbox) {
    console.log(
      'AVISO: chefe: a entrada tocou sem as barras (a camera nao a filmou).'
    );
  }
}
for (const r of restores) {
  console.log(`\n${contextTable(r)}`);
  if (r.failed) continue;
  if (r.errors.length) {
    console.log(
      `AVISO: contexto: ${r.errors.length} erro(s) no console desde a perda, o primeiro: ${r.errors[0]}`
    );
  }
  if (!(r.programsAfter >= r.programsBefore * CONTEXT_BACK_SHARE)) {
    console.log(
      `AVISO: contexto: os programas nao voltaram (${count(r.programsAfter)} de ${count(r.programsBefore)}): o que o aquecimento preparou compila no meio do jogo.`
    );
  }
  if (r.laterWorstMs > CONTEXT_LONG_FRAME_MS) {
    console.log(
      `AVISO: contexto: um quadro de ${ms(r.laterWorstMs)} ms depois do primeiro apos a volta (limite ${CONTEXT_LONG_FRAME_MS} ms).`
    );
  }
}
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
    `${JSON.stringify({ url: opts.url, at: new Date().toISOString(), results, moments, restores }, null, 2)}\n`
  );
}
if (
  results.some((r) => r.failed) ||
  moments.some((r) => r.unreached) ||
  restores.some((r) => r.failed)
) {
  process.exitCode = 1;
}
