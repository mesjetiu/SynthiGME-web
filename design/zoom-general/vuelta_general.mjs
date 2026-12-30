#!/usr/bin/env node
// ¿Vuelve la vista general a su sitio después de acercarse a algo? Sin WebGL, de pie (390×780).
// Uso:  WEB=/ruta/src NAVEGADOR=chromium|/ruta/al/pw_run.sh node design/zoom-general/vuelta_general.mjs
import { chromium, webkit } from 'playwright';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
const { WEB = 'src', NAVEGADOR = 'chromium' } = process.env;
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.json': 'application/json', '.woff2': 'font/woff2', '.wasm': 'application/wasm' };
const srv = createServer(async (req, res) => {
  const url = decodeURIComponent(new URL(req.url, 'http://x').pathname).replace(/\/$/, '/index.html');
  try { const c = await readFile(path.join(WEB, url)); res.writeHead(200, { 'Content-Type': MIME[path.extname(url)] || 'application/octet-stream' }).end(c); } catch { res.writeHead(404).end(); }
});
await new Promise(r => srv.listen(0, '127.0.0.1', r));
const nav = NAVEGADOR === 'chromium' ? await chromium.launch() : await webkit.launch({ executablePath: NAVEGADOR });
const espera = (ms) => new Promise(r => setTimeout(r, ms));
const ctx = await nav.newContext({ viewport: { width: 390, height: 780 }, deviceScaleFactor: Number(process.env.DPR || 1), hasTouch: true, serviceWorkers: 'block' });
await ctx.addInitScript(() => {
  const p = (k, v) => localStorage.setItem(`synthigme-${k}`, v);
  p('telemetry-enabled', 'false'); p('encender-al-abrir', 'true'); p('invitacion-vista', 'true'); p('language', 'es'); p('modo-trabajo', 'zoom');
  const de = HTMLCanvasElement.prototype.getContext;
  HTMLCanvasElement.prototype.getContext = function (t, ...r) { return /webgl/.test(t) ? null : de.call(this, t, ...r); };
});
const page = await ctx.newPage();
page.on('pageerror', e => console.log('ERROR', e.message));
await page.goto(`http://127.0.0.1:${srv.address().port}/`);
await page.waitForFunction(() => window.__synthAnimateToPanel && document.querySelector('#tecladoEnMueble') && !document.querySelector('#splash, .splash'), null, { timeout: 180000 });
await espera(6000);
const mirar = () => page.evaluate(() => {
  const o = document.getElementById('viewportOuter'); const i = document.getElementById('viewportInner'); const c = (e) => { const r = e.getBoundingClientRect(); return [r.x, r.y, r.width, r.height].map(v => +v.toFixed(2)); };
  return { vista: window.__synthViewTransform, transform: i.style.transform, zoom: i.style.zoom, ventana: [innerWidth, innerHeight, visualViewport.height, o.clientHeight, scrollY], inner: c(i), panel3: c(document.getElementById('panel-3')), teclado: c(document.getElementById('tecladoEnMueble')), mueble: i.className };
});
console.log('al abrir  ', JSON.stringify(await mirar()));
for (const que of (process.env.QUE || 'panel-3,teclado').split(',')) {
  const id = que === 'teclado' ? await page.evaluate(async () => (await import('/assets/js/utils/paneles.js')).ID_TECLADO) : que;
  for (let v = 0; v < 2; v++) {
    await page.evaluate(i => window.__synthAnimateToPanel(i), id); await espera(7000);
    await page.evaluate(() => window.__synthAnimateToPanel(null)); await espera(1500);
    console.log(`${que}, a 1,5 s`, JSON.stringify((await mirar()).vista)); await espera(6000);
    console.log(`${que}, vuelta`, JSON.stringify(await mirar()));
  }
}
await nav.close(); srv.close();
