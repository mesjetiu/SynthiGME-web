#!/usr/bin/env node
// El contador de la aplicación (?contador=1; ui/contadorVista.js) en un Chromium como
// el móvil apaisado (764×268, dpr 3, táctil): se monta, un pellizco de dos dedos da su
// línea, un toque en sus botones no mueve la vista, y la prueba automática da la suya.
// Imprime lo mismo que el botón «Copiar». Sin tarjeta gráfica aquí: los fps no valen
// como veredicto, solo que se miden. Guarda capturas/contador.jpg.
// Uso:  node design/zoom-general/probar_contador.mjs [frenado=1]
//       WEB=docs  …        lo compilado
//       HIBRIDA=0  …       sin la vista híbrida, lo de antes (para comparar)
import { chromium } from 'playwright';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const WEB = path.join(RAIZ, process.env.WEB || 'src');
const HIBRIDA = process.env.HIBRIDA !== '0';
const FRENO = Number(process.argv[2] || 1);
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.json': 'application/json', '.woff2': 'font/woff2',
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
  viewport: { width: 764, height: 268 }, deviceScaleFactor: 3, hasTouch: true, isMobile: true, serviceWorkers: 'block'
});
await ctx.addInitScript(() => {
  localStorage.setItem('synthigme-telemetry-enabled', 'false'); localStorage.setItem('synthigme-encender-al-abrir', 'true'); localStorage.setItem('synthigme-invitacion-vista', 'true');
  localStorage.setItem('synthigme-language', 'es');
  localStorage.setItem('synthigme-modo-trabajo', 'zoom');
});
const page = await ctx.newPage();
const errores = [];
page.on('pageerror', e => errores.push(e.message));
let fallos = 0;
const ok = (cond, msg) => { console.log(`${cond ? 'bien' : 'MAL '}  ${msg}`); if (!cond) fallos++; };

await page.goto(`http://127.0.0.1:${srv.address().port}/index.html?contador=1${HIBRIDA ? '' : '&hibrida=0'}`);
await page.waitForFunction(() => window.__synthContador && document.querySelectorAll('.panel').length >= 7, null, { timeout: 30000 });
await page.evaluate(() => document.querySelectorAll('.toast, .orientation-hint, .splash, #splash').forEach(e => e.remove()));
if (HIBRIDA) {
  await page.waitForFunction(() => { const e = window.__synthVistaHibrida?.estado(); return e?.fondosListos && e.alDia === 11 && !e.borradores; }, null, { timeout: 40000 });
} else await page.waitForTimeout(8000);
const cdp = await ctx.newCDPSession(page);
await cdp.send('Emulation.setCPUThrottlingRate', { rate: FRENO });
await page.waitForTimeout(1500);

const dedos = (d) => [{ x: 382 - d / 2, y: 190, id: 0 }, { x: 382 + d / 2, y: 190, id: 1 }];
await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: dedos(120) });
for (let i = 1; i <= 60; i++) {
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: dedos(120 * Math.pow(3, i / 60)) });
  await new Promise(r => setTimeout(r, 16));
}
await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
await page.waitForTimeout(2500);
const h = await page.evaluate(() => window.__synthContador.historia);
ok(h.length === 1 && h[0].tipo === 'dedos' && h[0].de < 1.05 && h[0].a > 1.5, `el pellizco da una línea (${h.length}: ${h[0]?.tipo} ×${h[0]?.de.toFixed(2)}→×${h[0]?.a.toFixed(2)})`);

const antes = await page.evaluate(() => JSON.stringify(window.__synthViewTransform));
for (const b of ['Menos', 'Más']) await page.getByRole('button', { name: b, exact: true }).tap();
await page.waitForTimeout(500);
ok(antes === await page.evaluate(() => JSON.stringify(window.__synthViewTransform)), 'tocar sus botones no mueve la vista');

await page.getByRole('button', { name: 'Auto', exact: true }).tap();
await page.waitForFunction(() => window.__synthContador.enMarcha, null, { timeout: 5000 });
await page.waitForFunction(() => !window.__synthContador.enMarcha, null, { timeout: 90000 });
const a = (await page.evaluate(() => window.__synthContador.historia))[0];
ok(a.tipo === 'auto' && a.tramos.length === 6, `la prueba automática da sus seis tramos (${a.tramos?.length})`);
await page.screenshot({ path: path.join(RAIZ, 'design/zoom-general/capturas/contador.jpg'), type: 'jpeg', quality: 80 });
ok(!errores.length, `sin errores${errores.length ? `: ${errores.join(' | ')}` : ''}`);
console.log(`\n${await page.evaluate(() => window.__synthContador.texto())}`);
await navegador.close();
srv.close();
process.exit(fallos ? 1 : 0);
