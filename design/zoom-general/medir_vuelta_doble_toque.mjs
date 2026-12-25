#!/usr/bin/env node
// El atasco de la vuelta con doble toque (vista de abrir, 20-dic-2026): en el móvil de Carlos, la
// vuelta de un panel a la vista de abrir (×1,8 → ×0,6) se atascaba a veces 430 ms «sin script»,
// sobre todo si tras acercarse no tocaba ningún mando. Aquí, en un Chromium como su móvil apaisado
// (764×324, táctil), con el contador (?contador=1): doble toque en un panel, se espera a que esté
// nítido, doble toque para volver, y lo que dice el contador de esa vuelta. Varias veces, con y sin
// tocar un mando entre medias. Sin tarjeta gráfica aquí, los ms no son los del móvil: vale para
// comparar dos versiones en la misma máquina y para ver en la traza qué hace el fotograma largo.
// Uso:  node design/zoom-general/medir_vuelta_doble_toque.mjs [vueltas=4] [frenado=4]
//       WEB=/ruta/a/otro/src  …     otra versión (por ejemplo, la de main)
//       PANEL=panel-2  …            otro panel
//       TRAZA=fichero.json  …       guarda una traza de Chrome de todas las vueltas
import { chromium } from 'playwright';
import { createServer } from 'node:http';
import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const WEB = path.resolve(RAIZ, process.env.WEB || 'src');
const PANEL = process.env.PANEL || 'panel-1';
const VUELTAS = Number(process.argv[2] || 4);
const FRENO = Number(process.argv[3] || 4);
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.json': 'application/json', '.woff2': 'font/woff2',
  '.ttf': 'font/ttf', '.otf': 'font/otf', '.webmanifest': 'application/manifest+json', '.wasm': 'application/wasm' };
const srv = createServer(async (req, res) => {
  const url = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  const fich = path.join(WEB, url === '/' ? 'index.html' : url);
  let cuerpo;
  try { cuerpo = await readFile(fich); } catch { res.writeHead(404).end(); return; }
  res.writeHead(200, { 'Content-Type': MIME[path.extname(fich)] || 'application/octet-stream' });
  res.end(cuerpo);
});
await new Promise(r => srv.listen(0, '127.0.0.1', r));
const navegador = await chromium.launch();
const ctx = await navegador.newContext({
  viewport: { width: 764, height: 324 }, deviceScaleFactor: Number(process.env.DPR || 2.5), hasTouch: true, isMobile: true, serviceWorkers: 'block'
});
await ctx.addInitScript(() => {
  localStorage.setItem('synthigme-telemetry-enabled', 'false'); localStorage.setItem('synthigme-encender-al-abrir', 'true'); localStorage.setItem('synthigme-invitacion-vista', 'true');
  localStorage.setItem('synthigme-language', 'es');
  localStorage.setItem('synthigme-modo-trabajo', 'zoom');
});
const page = await ctx.newPage();
const errores = [];
page.on('pageerror', e => errores.push(e.message));

await page.goto(`http://127.0.0.1:${srv.address().port}/index.html?contador=1`);
await page.waitForFunction(() => window.__synthContador && document.querySelectorAll('.panel').length >= 7, null, { timeout: 60000 });
await page.evaluate(() => document.querySelectorAll('.toast, .orientation-hint, .splash, #splash').forEach(e => e.remove()));
await page.waitForFunction(() => { const e = window.__synthVistaHibrida?.estado(); return e?.fondosListos && e.alDia === 11 && !e.borradores; }, null, { timeout: 90000 });
const cdp = await ctx.newCDPSession(page);
await cdp.send('Emulation.setCPUThrottlingRate', { rate: FRENO });
await page.waitForTimeout(2000);

const veces = () => page.evaluate(() => {
  const n = window.__synthNavState;
  return n.scale / n.escalaDeEncaje();
});

/** Un punto del panel sin mando debajo, en px de la ventana. */
const puntoLibre = (id) => page.evaluate((id) => {
  const p = document.getElementById(id);
  const r = p.getBoundingClientRect();
  const fuera = '.knob, button, input, select, .pin-btn, [data-prevent-pan="true"], .toggle, .rotary-switch, .output-channel__slider-wrap';
  for (let fy = 0.03; fy < 0.97; fy += 0.04) {
    for (let fx = 0.03; fx < 0.97; fx += 0.04) {
      const x = r.left + r.width * fx;
      const y = r.top + r.height * fy;
      if (x < 2 || y < 2 || x > innerWidth - 2 || y > innerHeight - 2) continue;
      const el = document.elementFromPoint(x, y);
      if (el && p.contains(el) && !el.closest(fuera)) return { x, y };
    }
  }
  return null;
}, id);

/** Un mando del panel, a la vista. */
const unMando = (id) => page.evaluate((id) => {
  for (const m of document.getElementById(id).querySelectorAll('.knob')) {
    const r = m.getBoundingClientRect();
    const x = r.left + r.width / 2;
    const y = r.top + r.height / 2;
    if (x > 10 && y > 10 && x < innerWidth - 10 && y < innerHeight - 10) return { x, y };
  }
  return null;
}, id);

const toque = async ({ x, y }) => {
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y, id: 0 }] });
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
};
const dobleToque = async (p) => { await toque(p); await page.waitForTimeout(90); await toque(p); };

/** Gira un poco un mando: arrastre vertical corto. */
const moverMando = async ({ x, y }) => {
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y, id: 0 }] });
  for (let i = 1; i <= 6; i++) {
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x, y: y - i * 4, id: 0 }] });
    await page.waitForTimeout(30);
  }
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
};

/** Fotogramas de la página desde ya hasta `ms` (rAF): los intervalos. */
const grabar = (ms) => page.evaluate((ms) => new Promise((fin) => {
  const t = [];
  const paso = (ahora) => { t.push(ahora); if (ahora - t[0] < ms) requestAnimationFrame(paso); else fin(t.slice(1).map((x, i) => x - t[i])); };
  requestAnimationFrame(paso);
}), ms);

if (process.env.TRAZA) {
  await navegador.startTracing(page, { path: process.env.TRAZA, screenshots: false,
    categories: ['devtools.timeline', 'disabled-by-default-devtools.timeline', 'disabled-by-default-devtools.timeline.frame', 'gpu', 'cc', 'viz', 'blink', 'disabled-by-default-gpu.service'] });
}

const resultados = [];
for (let v = 0; v < VUELTAS; v++) {
  const conMando = v % 2 === 1;
  const ida = await puntoLibre(PANEL);
  if (!ida) throw new Error(`no hay sitio libre en ${PANEL}`);
  await dobleToque(ida);
  await page.waitForTimeout(1500);
  const cerca = await veces();
  // Que esté nítido (lo vivo pintado), como cuando Carlos mira el panel antes de volver
  await page.waitForTimeout(2500);
  if (conMando) {
    const m = await unMando(PANEL);
    if (m) { await moverMando(m); await page.waitForTimeout(2500); }
  }
  const vuelta = await puntoLibre(PANEL);
  if (!vuelta) throw new Error(`no hay sitio libre en ${PANEL} ampliado`);
  const fotos = grabar(1100);
  await dobleToque(vuelta);
  const intervalos = await fotos;
  await page.waitForTimeout(500);
  const lejos = await veces();
  const peor = Math.max(...intervalos);
  const largos = intervalos.filter(x => x > 50).length;
  resultados.push({ conMando, cerca, lejos, peor, largos, n: intervalos.length });
  console.log(`vuelta ${v + 1}${conMando ? ' (con mando)' : ''}: ×${cerca.toFixed(2)} → ×${lejos.toFixed(2)} · ${intervalos.length} fotogramas · peor ${Math.round(peor)} ms · ${largos} de más de 50 ms`);
  await page.waitForTimeout(3000);
}

if (process.env.TRAZA) await navegador.stopTracing();
console.log('\n--- contador ---\n' + await page.evaluate(() => window.__synthContador.texto()));
if (errores.length) console.log('errores:', errores);
await navegador.close();
srv.close();
