import fs from 'fs/promises';
import path from 'path';
import { spawn } from 'child_process';
import { fileURLToPath } from 'url';
import { existsSync, readdirSync } from 'fs';
import os from 'os';
import { chromium, firefox } from 'playwright';
import { MINIMOS, comprobarMinimos } from './minimos.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '../..');
const outputDir = path.join(rootDir, 'test-results/perf');
const serverPort = 8767;
// WEB=src mide el código sin compilar (por defecto, docs/, lo que se publica)
const webDir = process.env.WEB === 'src' ? 'src' : 'docs';
const baseUrl = `http://127.0.0.1:${serverPort}/${webDir}/index.html?perf=1`;
const headless = process.env.PW_HEADLESS !== '0';
// VISTA=plana|mueble fuerza la vista general (sin ella, la de por defecto)
const vista = process.env.VISTA || null;
// Navegadores: chromium (por defecto), firefox o ambos. --comprobar: falla (código 1) si algún
// escenario queda por debajo del mínimo de ese navegador (scripts/perf/minimos.mjs).
const args = process.argv.slice(2);
const comprobar = args.includes('--comprobar');
const QUE = args.find(a => !a.startsWith('--')) || process.env.NAVEGADOR || 'chromium';
const NAVEGADORES = QUE === 'ambos' ? ['chromium', 'firefox'] : [QUE];

// Chromium de Playwright: si la versión instalada no casa con la de la librería, se busca el
// headless shell que haya en la caché (como tests/visual/capture.mjs), o se fuerza con PW_EXE.
function findChromium() {
  if (process.env.PW_EXE) return process.env.PW_EXE;
  const cache = path.join(os.homedir(), '.cache/ms-playwright');
  if (!existsSync(cache)) return undefined;
  const shells = readdirSync(cache).filter(d => d.startsWith('chromium_headless_shell-')).sort().reverse();
  for (const d of shells) {
    const exe = path.join(cache, d, 'chrome-headless-shell-linux64/chrome-headless-shell');
    if (existsSync(exe)) return exe;
  }
  return undefined;
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function waitForServer(url, timeoutMs = 15000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const res = await fetch(url, { method: 'GET' });
      if (res.ok) return;
    } catch {
      // keep waiting
    }
    await sleep(250);
  }
  throw new Error(`Timeout esperando servidor en ${url}`);
}

function startServer() {
  const child = spawn('npx', ['http-server', '-p', String(serverPort), '--cors', '-c-1'], {
    cwd: rootDir,
    stdio: ['ignore', 'pipe', 'pipe'],
    // Grupo de procesos propio: npx lanza http-server como hijo, y matar solo a npx lo dejaba
    // vivo (y a este script esperándolo hasta el final de los tiempos).
    detached: true
  });

  child.stdout.on('data', (chunk) => {
    process.stdout.write(`[perf-server] ${chunk}`);
  });
  child.stderr.on('data', (chunk) => {
    process.stderr.write(`[perf-server] ${chunk}`);
  });

  return child;
}

function killChild(child) {
  if (!child || child.killed) return;
  try {
    process.kill(-child.pid, 'SIGTERM');
  } catch {
    try { child.kill('SIGTERM'); } catch { /* ya no está */ }
  }
}

function metricsArrayToObject(metrics = []) {
  const out = {};
  for (const metric of metrics) {
    out[metric.name] = metric.value;
  }
  return out;
}

function pickNumeric(obj, keys) {
  const out = {};
  for (const key of keys) {
    const value = obj[key];
    if (typeof value === 'number' && Number.isFinite(value)) {
      out[key] = value;
    }
  }
  return out;
}

function diffMetricMaps(before, after, deltaKeys) {
  const delta = {};
  for (const key of deltaKeys) {
    const a = before[key];
    const b = after[key];
    if (typeof a === 'number' && typeof b === 'number') {
      delta[key] = +(b - a).toFixed(3);
    }
  }
  return delta;
}

async function getCdpMetrics(client) {
  const { metrics } = await client.send('Performance.getMetrics');
  return metricsArrayToObject(metrics);
}

async function resetMainViewport(page) {
  await page.evaluate(async () => {
    document.dispatchEvent(new Event('synth:zoomReset'));
    await window.__synthPerf.wait(500);
  });
}

async function closeAllPips(page) {
  await page.evaluate(async () => {
    window.__synthPipDebug?.closeAll?.();
    await window.__synthPerf.wait(300);
  });
}

const deltaMetricKeys = [
  'TaskDuration',
  'ScriptDuration',
  'LayoutDuration',
  'RecalcStyleDuration',
  'LayoutCount',
  'RecalcStyleCount',
  'Nodes',
  'JSEventListeners',
  'JSHeapUsedSize',
  'JSHeapTotalSize'
];

const scenarios = [
  {
    name: 'idle-3s',
    prepare: async (page) => {
      await closeAllPips(page);
      await resetMainViewport(page);
    },
    run: async (page) => page.evaluate(() => window.__synthPerf.runIdleScenario({ name: 'idle-3s', durationMs: 3000 }))
  },
  {
    name: 'main-pan-wheel',
    prepare: async (page) => {
      await closeAllPips(page);
      await resetMainViewport(page);
    },
    run: async (page) => page.evaluate(() => window.__synthPerf.runMainViewportWheelScenario({
      name: 'main-pan-wheel',
      mode: 'pan',
      steps: 120,
      deltaX: 0,
      deltaY: 120,
      intervalMs: 8
    }))
  },
  {
    name: 'main-zoom-wheel',
    prepare: async (page) => {
      await closeAllPips(page);
      await resetMainViewport(page);
    },
    run: async (page) => page.evaluate(() => window.__synthPerf.runMainViewportWheelScenario({
      name: 'main-zoom-wheel',
      mode: 'zoom',
      steps: 72,
      deltaX: 0,
      deltaY: -120,
      intervalMs: 10
    }))
  },
  {
    name: 'main-zoom-idle-sharp',
    prepare: async (page) => {
      await closeAllPips(page);
      await resetMainViewport(page);
      await page.evaluate(async () => {
        localStorage.setItem('synthigme-sharp-rasterize-enabled', 'true');
        document.dispatchEvent(new CustomEvent('synth:sharpRasterizeChange', { detail: { enabled: true } }));
        await window.__synthPerf.runMainViewportWheelScenario({
          name: 'prefocus-zoom',
          mode: 'zoom',
          steps: 40,
          deltaY: -120,
          intervalMs: 10
        });
      });
    },
    run: async (page) => page.evaluate(() => window.__synthPerf.runIdleScenario({ name: 'main-zoom-idle-sharp', durationMs: 1800 }))
  },
  {
    name: 'pip-pan-panel-1',
    prepare: async (page) => {
      await closeAllPips(page);
      await resetMainViewport(page);
      await page.evaluate(async () => {
        window.__synthPipDebug.open('panel-1');
        await window.__synthPerf.wait(500);
      });
    },
    run: async (page) => page.evaluate(() => window.__synthPerf.runPipViewportWheelScenario({
      panelId: 'panel-1',
      name: 'pip-pan-panel-1',
      mode: 'pan',
      steps: 120,
      deltaX: 0,
      deltaY: 120,
      intervalMs: 8
    }))
  },
  {
    name: 'pip-zoom-panel-1',
    prepare: async (page) => {
      await closeAllPips(page);
      await resetMainViewport(page);
      await page.evaluate(async () => {
        window.__synthPipDebug.open('panel-1');
        await window.__synthPerf.wait(500);
      });
    },
    run: async (page) => page.evaluate(() => window.__synthPerf.runPipViewportWheelScenario({
      panelId: 'panel-1',
      name: 'pip-zoom-panel-1',
      mode: 'zoom',
      steps: 80,
      deltaX: 0,
      deltaY: -120,
      intervalMs: 10
    }))
  },
  // La matriz (panel 5): la PiP que más pesaba en Firefox antes de la matriz ligera
  ...['pan', 'zoom'].map(mode => ({
    name: `pip-${mode}-panel-5`,
    prepare: async (page) => {
      await closeAllPips(page);
      await resetMainViewport(page);
      await page.evaluate(async () => {
        window.__synthPipDebug.open('panel-5');
        await window.__synthPerf.wait(500);
      });
    },
    run: async (page) => page.evaluate((m) => window.__synthPerf.runPipViewportWheelScenario({
      panelId: 'panel-5',
      name: `pip-${m}-panel-5`,
      mode: m,
      steps: m === 'pan' ? 120 : 80,
      deltaX: 0,
      deltaY: m === 'pan' ? 120 : -120,
      intervalMs: m === 'pan' ? 8 : 10
    }), mode)
  }))
];

async function lanzar(nombre) {
  if (nombre === 'firefox') return firefox.launch({ headless });
  if (nombre !== 'chromium') throw new Error(`Navegador desconocido: ${nombre} (chromium, firefox o ambos)`);
  return chromium.launch({
    headless,
    executablePath: headless ? findChromium() : undefined,
    args: [
      '--disable-features=AudioServiceOutOfProcess',
      '--autoplay-policy=no-user-gesture-required'
    ]
  });
}

async function medir(nombre) {
  let browser;
  try {
    browser = await lanzar(nombre);
    const context = await browser.newContext({
      viewport: { width: 1600, height: 1000 },
      deviceScaleFactor: 1
    });
    if (vista) {
      await context.addInitScript((v) => {
        try { localStorage.setItem('synthigme-vista-general', v); } catch {}
      }, vista);
    }
    const page = await context.newPage();
    // CDP solo existe en Chromium: en Firefox no hay tiempos de layout ni de estilo, solo fps
    const client = nombre === 'chromium' ? await context.newCDPSession(page) : null;
    if (client) await client.send('Performance.enable');
    const cdp = async () => (client ? getCdpMetrics(client) : {});

    await page.goto(baseUrl, { waitUntil: 'load' });
    await page.waitForFunction(() => !!window.__synthPerf, null, { timeout: 30000 });
    await page.waitForFunction(() => !document.getElementById('splash'), null, { timeout: 30000 });
    await page.evaluate(() => window.__synthPerf.wait(1200));

    const baselineSnapshot = await page.evaluate(() => window.__synthPerf.captureSnapshot('baseline-ready'));
    const scenarioResults = [];

    for (const scenario of scenarios) {
      if (scenario.prepare) {
        await scenario.prepare(page);
      }

      const cdpBefore = await cdp();
      const result = await scenario.run(page);
      const cdpAfter = await cdp();
      const perfSummary = await page.evaluate(() => window.__synthPerf.exportSummary({ label: 'post-scenario-export' }));

      scenarioResults.push({
        name: scenario.name,
        app: result,
        cdpDelta: client ? diffMetricMaps(cdpBefore, cdpAfter, deltaMetricKeys) : null,
        cdpAfter: client ? pickNumeric(cdpAfter, ['Nodes', 'JSEventListeners', 'JSHeapUsedSize', 'JSHeapTotalSize']) : null,
        perfTail: {
          counters: perfSummary.counters,
          durations: perfSummary.durations,
          longTasks: perfSummary.longTasks
        }
      });

      console.log(`\n[perf] ${nombre} · ${scenario.name}`);
      console.table([{
        scenario: scenario.name,
        fps: result?.fps ?? 0,
        durationMs: result?.durationMs ?? 0,
        frameAvgMs: result?.frameMs?.avg ?? 0,
        frameP95Ms: result?.frameMs?.p95 ?? 0,
        longTasks: perfSummary.longTasks?.count ?? 0,
        taskDuration: diffMetricMaps(cdpBefore, cdpAfter, ['TaskDuration']).TaskDuration ?? 0,
        layoutDuration: diffMetricMaps(cdpBefore, cdpAfter, ['LayoutDuration']).LayoutDuration ?? 0,
        recalcStyleDuration: diffMetricMaps(cdpBefore, cdpAfter, ['RecalcStyleDuration']).RecalcStyleDuration ?? 0
      }]);
    }

    const finalSummary = await page.evaluate(() => window.__synthPerf.exportSummary({ label: 'final' }));
    const report = {
      generatedAt: new Date().toISOString(),
      platform: process.platform,
      browser: nombre,
      browserVersion: browser.version(),
      headless,
      vista: vista || 'por defecto',
      url: baseUrl,
      baselineSnapshot,
      scenarios: scenarioResults,
      finalSummary
    };

    const fileName = `ui-perf-report-${nombre}-${new Date().toISOString().replace(/[:.]/g, '-')}.json`;
    const filePath = path.join(outputDir, fileName);
    await fs.writeFile(filePath, JSON.stringify(report, null, 2));
    console.log(`\n[perf] Report saved to ${filePath}`);

    return Object.fromEntries(scenarioResults.map(r => [r.name, r.app?.fps ?? 0]));
  } finally {
    if (browser) await browser.close();
  }
}

async function main() {
  await fs.mkdir(outputDir, { recursive: true });
  const server = startServer();
  const faltas = [];

  try {
    await waitForServer(baseUrl);
    for (const nombre of NAVEGADORES) {
      const fps = await medir(nombre);
      if (comprobar) {
        const f = comprobarMinimos(nombre, fps, MINIMOS);
        for (const x of f) {
          console.error(`[perf] ${nombre} · ${x.escenario}: ${x.fps} fps, por debajo del mínimo de ${x.minimo}`);
        }
        faltas.push(...f);
      }
    }
  } finally {
    killChild(server);
  }

  if (comprobar) {
    if (faltas.length) {
      process.exitCode = 1;
    } else {
      console.log(`[perf] Todo por encima del mínimo (${NAVEGADORES.join(', ')}).`);
    }
  }
}

main().catch((error) => {
  console.error('[perf] Error:', error);
  process.exitCode = 1;
});
