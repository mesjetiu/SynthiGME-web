#!/usr/bin/env node
// Girar una perilla y, en el acto, alejar con dos dedos (ESTUDIO.md, «Octava vuelta»): a mitad del
// zoom, con los dedos puestos, va vivo solo el trozo del mando. Saca esa vista y la misma ya parada
// y con todo al día: tienen que enseñar el mando igual, y sin costura.
// Uso:  node design/zoom-general/capturar_trozo.mjs <carpeta> [panel-3] [selector]
import { chromium } from 'playwright';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const WEB = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../src');
const [SALIDA, PANEL = 'panel-3', MANDO = '.knob:has(> .knob-inner)'] = process.argv.slice(2);
if (!SALIDA) throw new Error('falta la carpeta de las capturas');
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
const navegador = await chromium.launch();
const ctx = await navegador.newContext({ viewport: { width: 764, height: 324 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true, serviceWorkers: 'block' });
await ctx.addInitScript(() => {
  localStorage.setItem('synthigme-telemetry-enabled', 'false'); localStorage.setItem('synthigme-encender-al-abrir', 'true'); localStorage.setItem('synthigme-invitacion-vista', 'true');
  localStorage.setItem('synthigme-language', 'es');
  localStorage.setItem('synthigme-modo-trabajo', 'zoom');
});
const page = await ctx.newPage();
await page.goto(`http://127.0.0.1:${srv.address().port}/index.html`);
const espera = (ms) => new Promise(r => setTimeout(r, ms));
const parada = () => page.waitForFunction(() => {
  const e = window.__synthVistaHibrida?.estado();
  return e?.fondosListos && e.alDia === 11 && !e.borradores && !e.moviendo && !e.enseñando;
}, null, { timeout: 60000 });
await parada();
await page.evaluate(() => document.querySelectorAll('.toast, .orientation-hint, .splash, #splash').forEach(e => e.remove()));
const cdp = await ctx.newCDPSession(page);
const dedos = (type, pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map((p, id) => ({ ...p, id })) });
const dos = (m) => [{ x: 382 - m, y: 160 }, { x: 382 + m, y: 160 }];
const pellizco = async (a, b) => { await dedos('touchStart', dos(a)); for (let i = 1; i <= 25; i++) { await dedos('touchMove', dos(a + (b - a) * i / 25)); await espera(16); } };
await page.evaluate((p) => window.__synthAnimateToPanel(p, 200), PANEL);
await espera(900);
await parada();
await pellizco(90, 330);
await dedos('touchEnd', []);
await espera(2500);
await parada();
const p = await page.evaluate((sel) => [...document.querySelectorAll(`#viewportInner ${sel}`)]
  .map(e => ({ e, r: e.getBoundingClientRect() })).map(({ e, r }) => ({ e, x: r.left + r.width / 2, y: r.top + r.height / 2 }))
  .filter(q => q.y > 60 && q.y < 250 && q.x > 100 && q.x < 660 && q.e.contains(document.elementFromPoint(q.x, q.y)))
  .sort((a, b) => Math.abs(a.x - 382) - Math.abs(b.x - 382)).map(({ x, y }) => ({ x, y }))[0], MANDO);
if (!p) throw new Error(`no hay ningún ${MANDO} a la vista`);
await dedos('touchStart', [p]); await espera(60); await dedos('touchEnd', []); await espera(350);
await dedos('touchStart', [p]);
for (let i = 1; i <= 20; i++) { await dedos('touchMove', [{ x: p.x, y: p.y - 3 * i }]); await espera(16); }
await dedos('touchEnd', []);
await espera(200);
await pellizco(330, 170);
await espera(100);
const recorte = await page.evaluate((id) => document.getElementById(id).style.clipPath, PANEL);
await page.screenshot({ path: path.join(SALIDA, 'en-pleno-zoom.png') });
await dedos('touchEnd', []);
await espera(2500);
await parada();
await espera(800);
await page.screenshot({ path: path.join(SALIDA, 'parada.png') });
console.log(`recorte en pleno zoom: ${recorte || 'ninguno: el panel iba entero'}`);
console.log(`y parada: ${await page.evaluate((id) => document.getElementById(id).style.clipPath, PANEL) || 'ninguno'}`);
await navegador.close();
srv.close();
