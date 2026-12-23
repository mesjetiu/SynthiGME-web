#!/usr/bin/env node
// Vista plana frente a vista de mueble: la misma batería en las dos, en Chromium y en Firefox.
//
// La condición para el mueble (estudio en module_research/mueble/) es que no vaya peor que la
// vista plana. Este script lo mide con los escenarios de window.__synthPerf (perfMonitor.js), que
// no dependen del navegador:
//
//   reposo        3 s sin tocar nada
//   general-pan   desplazar la vista general con la rueda
//   general-zoom  acercar la vista general con Ctrl+rueda
//   general-alejar  y volver a alejarla hasta el todo (en el modo zoom cruza el aplanado del mueble)
//   pip-<panel>   desplazar con la rueda el contenido de una PiP abierta (tres pasadas: la
//                 primera pinta la PiP por primera vez y sale más lenta; se da la mediana)
//
// Con la PiP de un panel del armario (panel-1) y de uno del pupitre (panel-5, matriz). Cada PiP se
// abre como la abriría la persona en esa vista: en la plana, a su tamaño de siempre; en la de
// mueble, desplegada delante.
//
// Uso:  node scripts/perf/comparar-vistas.mjs [chromium|firefox|ambos]
//       WEB=src para medir el código sin compilar (por defecto, docs/).
//       VISTAS=plana,mueble,zoom (por defecto, las tres): «plana» y «mueble» en el modo de
//       trabajo de ventanas (PiP), como se medían antes; «zoom», el mueble en el modo zoom
//       (design/zoom-general/ESTUDIO.md), donde la vista general sí se amplía.
// Sirve los ficheros él mismo; ventana de 1600×1000, sin service worker. Headless: en una máquina
// sin GPU los dos navegadores pintan por software, así que vale para comparar las dos vistas entre
// sí, no un navegador con otro ni con una tablet.

import { chromium, firefox } from 'playwright';
import { createServer } from 'node:http';
import { readFile, mkdir, writeFile } from 'node:fs/promises';
import { existsSync, readdirSync } from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { fileURLToPath } from 'node:url';

const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const WEB = path.join(RAIZ, process.env.WEB === 'src' ? 'src' : 'docs');
const QUE = process.argv[2] || 'ambos';
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml',
  '.png': 'image/png', '.webp': 'image/webp', '.json': 'application/json', '.woff2': 'font/woff2',
  '.woff': 'font/woff', '.ttf': 'font/ttf', '.webmanifest': 'application/manifest+json', '.wasm': 'application/wasm' };

function chromiumDeCache() {
  if (process.env.PW_EXE) return process.env.PW_EXE;
  const cache = path.join(os.homedir(), '.cache/ms-playwright');
  if (!existsSync(cache)) return undefined;
  for (const d of readdirSync(cache).filter(d => d.startsWith('chromium_headless_shell-')).sort().reverse()) {
    const exe = path.join(cache, d, 'chrome-headless-shell-linux64/chrome-headless-shell');
    if (existsSync(exe)) return exe;
  }
  return undefined;
}

const srv = createServer(async (req, res) => {
  const url = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  const fich = path.join(WEB, url === '/' ? 'index.html' : url);
  if (!fich.startsWith(WEB)) { res.writeHead(403).end(); return; }
  try {
    const cuerpo = await readFile(fich);
    res.writeHead(200, { 'Content-Type': MIME[path.extname(fich)] || 'application/octet-stream' });
    res.end(cuerpo);
  } catch { res.writeHead(404).end(); }
});
await new Promise(r => srv.listen(0, '127.0.0.1', r));
const base = `http://127.0.0.1:${srv.address().port}/index.html?perf=1`;

const mediana = (xs) => { const s = [...xs].sort((a, b) => a - b); return s[Math.floor(s.length / 2)]; };
const r1 = (x) => Math.round(x * 10) / 10;

const VISTAS = (process.env.VISTAS || 'plana,mueble,zoom').split(',').map(v => v.trim()).filter(Boolean);

async function medirVista(navegador, nombreVista) {
  const vista = nombreVista === 'zoom' ? 'mueble' : nombreVista;
  const modo = nombreVista === 'zoom' ? 'zoom' : 'pip';
  const ctx = await navegador.newContext({ viewport: { width: 1600, height: 1000 }, deviceScaleFactor: 1, serviceWorkers: 'block' });
  await ctx.addInitScript(([v, m]) => {
    try {
      localStorage.setItem('synthigme-telemetry-enabled', 'false'); localStorage.setItem('synthigme-invitacion-vista', 'true');
      localStorage.setItem('synthigme-vista-general', v);
      localStorage.setItem('synthigme-modo-trabajo', m);
    } catch {}
  }, [vista, modo]);
  const page = await ctx.newPage();
  page.on('pageerror', e => console.error(`  error en la página: ${e.message}`));
  await page.goto(base);
  await page.waitForFunction(() => !!window.__synthPerf && !document.getElementById('splash'), null, { timeout: 60000 });
  await page.waitForTimeout(2000);
  const fila = await page.evaluate(async () => {
    const P = window.__synthPerf;
    const fps = (x) => x?.fps ?? x?.app?.fps ?? NaN;
    const out = { nodos: document.getElementsByTagName('*').length };
    document.dispatchEvent(new Event('synth:zoomReset'));
    await P.wait(500);
    out.reposo = fps(await P.runIdleScenario({ durationMs: 3000 }));
    out['general-pan'] = fps(await P.runMainViewportWheelScenario({ mode: 'pan', steps: 120, deltaX: 0, deltaY: 120, intervalMs: 8 }));
    document.dispatchEvent(new Event('synth:zoomReset'));
    await P.wait(500);
    out['general-zoom'] = fps(await P.runMainViewportWheelScenario({ mode: 'zoom', steps: 80, deltaX: 0, deltaY: -120, intervalMs: 10 }));
    await P.wait(500);
    out['general-alejar'] = fps(await P.runMainViewportWheelScenario({ mode: 'zoom', steps: 80, deltaX: 0, deltaY: 120, intervalMs: 10 }));
    document.dispatchEvent(new Event('synth:zoomReset'));
    await P.wait(500);
    for (const id of ['panel-1', 'panel-5']) {
      window.__synthPipDebug.open(id);
      await P.wait(900);
      const st = window.__synthPipDebug.list().find(p => p.panelId === id);
      const pasadas = [];
      for (let i = 0; i < 3; i++) {
        pasadas.push(fps(await P.runPipViewportWheelScenario({ panelId: id, mode: 'pan', steps: 120, deltaX: 0, deltaY: 120, intervalMs: 8 })));
        await P.wait(300);
      }
      out[`pip-${id}`] = pasadas;
      out[`tam-${id}`] = Math.round(st.width);
      window.__synthPipDebug.closeAll();
      await P.wait(900);
    }
    return out;
  });
  await ctx.close();
  return fila;
}

const navegadores = { chromium: () => chromium.launch({ executablePath: chromiumDeCache() }), firefox: () => firefox.launch() };
const filas = [];
for (const nombre of Object.keys(navegadores)) {
  if (QUE !== 'ambos' && QUE !== nombre) continue;
  const nav = await navegadores[nombre]();
  for (const vista of VISTAS) {
    const f = await medirVista(nav, vista);
    const fila = {
      navegador: nombre, vista, nodos: f.nodos,
      reposo: r1(f.reposo), 'general-pan': r1(f['general-pan']), 'general-zoom': r1(f['general-zoom']), 'general-alejar': r1(f['general-alejar']),
      'pip-panel-1': r1(mediana(f['pip-panel-1'])), 'pip-panel-1 1ª': r1(f['pip-panel-1'][0]), 'tam-panel-1': f['tam-panel-1'],
      'pip-panel-5': r1(mediana(f['pip-panel-5'])), 'pip-panel-5 1ª': r1(f['pip-panel-5'][0]), 'tam-panel-5': f['tam-panel-5']
    };
    filas.push(fila);
    console.log(JSON.stringify(fila));
  }
  await nav.close();
}
srv.close();

console.table(filas);
const salida = path.join(RAIZ, 'test-results/perf');
await mkdir(salida, { recursive: true });
const csv = [Object.keys(filas[0]).join(','), ...filas.map(f => Object.values(f).join(','))].join('\n') + '\n';
const fich = path.join(salida, `vistas-${new Date().toISOString().slice(0, 16).replace(/[:T]/g, '-')}.csv`);
await writeFile(fich, csv);
console.log(`→ ${path.relative(RAIZ, fich)}`);
