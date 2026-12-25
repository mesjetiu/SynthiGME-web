#!/usr/bin/env node
// Tras un zoom a un panel, se toca un mando en seguida: ¿cuánto tarda en verse que se ha tocado?
// Apunta, fotograma a fotograma, cómo está el panel 3: escondido (en-pausa, lo que se ve es la
// textura, que no lleva el resaltado), con el telón o vivo. Es una medida, no una prueba: no falla.
// Sin tarjeta gráfica solo vale el orden y las esperas; lo que tarda en pintar, en un móvil.
// Uso:  node design/zoom-general/medir_toque_tras_zoom.mjs [esperaTrasParar=0] [arrastra=0|1]
import { chromium } from 'playwright';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const WEB = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../src');
const [ESPERA = '0', ARRASTRA = '0'] = process.argv.slice(2);
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.json': 'application/json', '.woff2': 'font/woff2', '.wasm': 'application/wasm' };
const srv = createServer(async (req, res) => {
  const url = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  const fich = path.join(WEB, url === '/' ? 'index.html' : url);
  try { const c = await readFile(fich); res.writeHead(200, { 'Content-Type': MIME[path.extname(fich)] || 'application/octet-stream' }); res.end(c); } catch { res.writeHead(404).end(); }
});
await new Promise(r => srv.listen(0, '127.0.0.1', r));
const nav = await chromium.launch();
const ctx = await nav.newContext({ viewport: { width: 764, height: 324 }, deviceScaleFactor: 1, hasTouch: true, isMobile: true, serviceWorkers: 'block' });
await ctx.addInitScript(() => {
  localStorage.setItem('synthigme-efectos-forzados', 'quality');
  localStorage.setItem('synthigme-telemetry-enabled', 'false'); localStorage.setItem('synthigme-encender-al-abrir', 'true'); localStorage.setItem('synthigme-invitacion-vista', 'true');
  localStorage.setItem('synthigme-language', 'es');
  localStorage.setItem('synthigme-modo-trabajo', 'zoom');
});
const page = await ctx.newPage();
page.on('pageerror', e => console.log('ERROR', e.message));
await page.goto(`http://127.0.0.1:${srv.address().port}/index.html`);
const espera = (ms) => new Promise(r => setTimeout(r, ms));
const parada = () => page.waitForFunction(() => { const e = window.__synthVistaHibrida?.estado(); return e?.fondosListos && e.alDia === 11 && !e.borradores && !e.moviendo && !e.enseñando; }, null, { timeout: 60000 });
await parada();
await page.evaluate(() => document.querySelectorAll('.toast, .orientation-hint, .splash, #splash').forEach(e => e.remove()));
await espera(1500);
const cdp = await ctx.newCDPSession(page);
const dedos = (type, pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map((p, id) => ({ ...p, id })) });
// El diario: en cada fotograma, cómo está el panel 3
await page.evaluate(() => {
  window.__diario = [];
  const p = document.getElementById('panel-3');
  let antes = '';
  const apuntar = (que) => window.__diario.push(`${Math.round(performance.now() - (window.__t0 || 0))} ms  ${que}`);
  window.__apuntar = apuntar;
  (function mirar() {
    const e = window.__synthVistaHibrida.estado();
    const ahora = `${e.moviendo ? 'moviendo' : 'parada'} · panel 3 ${p.classList.contains('en-pausa') ? 'escondido (en-pausa)' : p.classList.contains('en-lienzo') ? 'en el lienzo' : 'VIVO'}${p.style.clipPath ? ' recortado' : ''} · telón ${e.telon} · por pintar ${e.porPintar.length} · resaltados ${document.querySelectorAll('.is-tooltip-target, .is-tooltip-active').length} · tooltips ${document.querySelectorAll('.knob-tooltip, .tooltip, [class*=tooltip]:not(.is-tooltip-target):not(.is-tooltip-active)').length}`;
    if (ahora !== antes) { apuntar(ahora); antes = ahora; }
    requestAnimationFrame(mirar);
  })();
  for (const t of ['pointerdown', 'pointerup']) window.addEventListener(t, () => apuntar(t), true);
});
await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
await page.evaluate(() => { window.__t0 = performance.now(); window.__synthAnimateToPanel('panel-3', 400); });
await page.waitForFunction(() => window.__synthVistaHibrida.estado().moviendo, null, { timeout: 5000 });
await page.waitForFunction(() => !window.__synthVistaHibrida.estado().moviendo, null, { timeout: 15000 });
await espera(Number(ESPERA));
const q = await page.evaluate(() => [...document.querySelectorAll('#panel-3 .knob:has(> .knob-inner)')].map(e => e.getBoundingClientRect()).map(r => ({ x: r.left + r.width / 2, y: r.top + r.height / 2 })).filter(q => q.y > 80 && q.y < 240 && q.x > 100 && q.x < 660)[3]);
await dedos('touchStart', [q]);
if (ARRASTRA === '1') for (let i = 1; i <= 12; i++) { await dedos('touchMove', [{ x: q.x, y: q.y - 3 * i }]); await espera(16); }
else await espera(60);
await dedos('touchEnd', []);
await espera(3500);
console.log((await page.evaluate(() => window.__diario)).join('\n'));
await nav.close(); srv.close();
