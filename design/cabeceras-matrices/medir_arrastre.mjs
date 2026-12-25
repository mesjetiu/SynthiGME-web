#!/usr/bin/env node
// Lo que cuesta arrastrar por una matriz con las cabeceras fijas, como en un móvil (ESTUDIO.md de
// esta carpeta, «Con la vista en movimiento»): sin ellas, con ellas, recién puestas y recién
// puesto un pin. Dice si el panel iba vivo (en HTML) o en su textura.
// Uso:  node design/cabeceras-matrices/medir_arrastre.mjs [frenado=4] [pasadas=2]
//   RAIZ_WEB=… otra versión | VECES=3.5 ampliación
import { chromium } from 'playwright';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const WEB = process.env.RAIZ_WEB || path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../src');
const VECES = Number(process.env.VECES || 3.5);
const FRENO = Number(process.argv[2] || 4);
const PASADAS = Number(process.argv[3] || 2);
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.json': 'application/json', '.woff2': 'font/woff2', '.wasm': 'application/wasm' };
const srv = createServer(async (req, res) => {
  const url = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  const fich = path.join(WEB, url === '/' ? 'index.html' : url);
  try {
    const cuerpo = await readFile(fich);
    res.writeHead(200, { 'Content-Type': MIME[path.extname(fich)] || 'application/octet-stream' });
    res.end(cuerpo);
  } catch { res.writeHead(404).end(); }
});
await new Promise(r => srv.listen(0, '127.0.0.1', r));
const espera = (ms) => new Promise(r => setTimeout(r, ms));
// Con la tarjeta de verdad del navegador, aunque aquí la imite la CPU
const navegador = await chromium.launch({ args: ['--ignore-gpu-blocklist', '--enable-gpu-rasterization',
  '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--disable-software-compositing-fallback'] });
const ctx = await navegador.newContext({ viewport: { width: 764, height: 324 }, deviceScaleFactor: 1, hasTouch: true, isMobile: true, serviceWorkers: 'block' });
await ctx.addInitScript(() => {
  localStorage.setItem('synthigme-efectos-forzados', 'quality');
  localStorage.setItem('synthigme-telemetry-enabled', 'false'); localStorage.setItem('synthigme-encender-al-abrir', 'true'); localStorage.setItem('synthigme-invitacion-vista', 'true');
  localStorage.setItem('synthigme-language', 'es');
  localStorage.setItem('synthigme-modo-trabajo', 'zoom');
});
const page = await ctx.newPage();
await page.goto(`http://127.0.0.1:${srv.address().port}/index.html`);
await page.waitForFunction(() => document.querySelectorAll('.panel').length >= 7 && window.__synthVistaHibrida, null, { timeout: 60000 });
await page.evaluate(() => document.querySelectorAll('.toast, .orientation-hint, .splash, #splash').forEach(e => e.remove()));
const cdp = await ctx.newCDPSession(page);
const quieta = () => page.waitForFunction(() => {
  const e = window.__synthVistaHibrida.estado();
  return !e.moviendo && !e.enseñando && e.fondosListos && e.alDia === 11 && !e.borradores && !e.haciendose.length;
}, null, { timeout: 60000 }).then(() => espera(500));
const dedos = (tipo, pts) => cdp.send('Input.dispatchTouchEvent', { type: tipo, touchPoints: pts.map((p, id) => ({ ...p, id })) });
const toque = async (p) => { await dedos('touchStart', [p]); await espera(60); await dedos('touchEnd', []); };
const centro = (sel) => page.evaluate((s) => { const r = document.querySelector(s).getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; }, sel);
const puestas = () => page.evaluate(() => document.querySelector('#panel-5 .matriz-cabeceras').classList.contains('is-fijas'));
async function poner(si) {
  for (let i = 0; i < 5 && await puestas() !== si; i++) { await quieta(); await toque(await centro('#panel-5 .matriz-cabeceras__boton')); await espera(100); }
  if (await puestas() !== si) throw new Error('el botón de las cabeceras no responde');
}

await quieta();
await page.evaluate(() => window.__synthAnimateToPanel('panel-5', 0));
await espera(800);
const veces = await page.evaluate(() => window.__synthNavState.scale / window.__synthNavState.escalaDeAjuste());
const abre = (d) => [{ x: 382 - d, y: 162 }, { x: 382 + d, y: 162 }];
await dedos('touchStart', abre(60));
for (let i = 1; i <= 20; i++) { await dedos('touchMove', abre(60 * (1 + (Math.max(1.05, VECES / veces) - 1) * i / 20))); await espera(16); }
await dedos('touchEnd', []);
await quieta();
await cdp.send('Emulation.setCPUThrottlingRate', { rate: FRENO });

async function arrastre(que) {
  await page.evaluate(() => {
    window.__f = []; window.__vivo = 0;
    const f = (t) => { if (!window.__f) return; __f.push(t); const v = window.__synthVistaHibrida; const e = v.estado(); if (e.moviendo && (v.vivosEnMarcha?.() || e.vivos).length) __vivo++; requestAnimationFrame(f); };
    requestAnimationFrame(f);
  });
  await dedos('touchStart', [{ x: 420, y: 200 }]);
  const t0 = performance.now();
  for (let i = 1; performance.now() - t0 < 1500; i++) {
    const a = (performance.now() - t0) / 1500 * Math.PI * 2;
    await dedos('touchMove', [{ x: 420 - 130 * Math.sin(a), y: 200 - 50 * Math.sin(a * 2) }]);
    await espera(14);
  }
  await dedos('touchEnd', []);
  const r = await page.evaluate(() => { const f = window.__f; window.__f = null; const d = f.slice(1).map((t, i) => t - f[i]); return { fps: d.length * 1000 / (f.at(-1) - f[0]), peor: Math.max(...d), largos: d.filter(x => x > 25).length, n: d.length, vivo: window.__vivo }; });
  console.log(`${que.padEnd(28)} ${r.fps.toFixed(0).padStart(3)} fps · peor ${r.peor.toFixed(0)} ms · largos ${r.largos}/${r.n} · ${r.vivo ? `panel VIVO en ${r.vivo}` : 'en su textura'}`);
}
/** El primer toque elige el pin y el segundo lo pone (o lo quita). No todos los puntos tienen pin. */
async function pin() {
  const puestos = () => page.evaluate(() => document.querySelectorAll('#panel-5 .pin-btn.active').length);
  const antes = await puestos();
  for (let i = 0; i < 12; i++) {
    const p = { x: 300 + 23 * i, y: 150 + 9 * i };
    await toque(p); await espera(450);
    if (!await page.evaluate(() => !!document.querySelector('#panel-5 .pin-btn.is-tooltip-target'))) continue;
    await toque(p); await espera(80);
    if (await puestos() !== antes) return;
  }
  throw new Error('ningún toque ha puesto un pin');
}
for (let n = 0; n < PASADAS; n++) {
  await poner(false);
  await quieta(); await arrastre('sin cabeceras');
  await quieta(); await poner(true); await espera(300); await arrastre('recién puestas');
  await quieta(); await arrastre('con cabeceras');
  await quieta(); await pin(); await arrastre('en el acto tras un pin');
  await quieta(); await pin(); await espera(450); await arrastre('0,5 s después de un pin');
}
await navegador.close();
srv.close();
