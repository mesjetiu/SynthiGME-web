#!/usr/bin/env node
// El mando encendido, muy ampliado, en calidad y en rendimiento: una perilla, un deslizador, un
// joystick y un pin, cada uno en lo alto de su latido. Para mirarlo.
// Uso:  node design/zoom-general/capturar_brillo.mjs <carpeta de salida>
import { chromium } from 'playwright';
import { createServer } from 'node:http';
import { readFile, mkdir } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const SAL = process.argv[2];
if (!SAL) throw new Error('falta la carpeta de salida');
await mkdir(SAL, { recursive: true });
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.woff2': 'font/woff2' };
const srv = createServer(async (req, res) => {
  const url = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  const fich = path.join(RAIZ, 'src', url === '/' ? 'index.html' : url);
  try { const c = await readFile(fich); res.writeHead(200, { 'Content-Type': MIME[path.extname(fich)] || 'application/octet-stream' }); res.end(c); } catch { res.writeHead(404).end(); }
});
await new Promise(r => srv.listen(0, '127.0.0.1', r));
const navegador = await chromium.launch();
for (const modo of ['quality', 'performance']) {
  const ctx = await navegador.newContext({ viewport: { width: 764, height: 324 }, hasTouch: true, isMobile: true, serviceWorkers: 'block' });
  await ctx.addInitScript((m) => {
    localStorage.setItem('synthigme-telemetry-enabled', 'false'); localStorage.setItem('synthigme-encender-al-abrir', 'true'); localStorage.setItem('synthigme-invitacion-vista', 'true');
    localStorage.setItem('synthigme-modo-trabajo', 'zoom');
    localStorage.setItem('synthigme-efectos-forzados', m);
  }, modo);
  const page = await ctx.newPage();
  await page.goto(`http://127.0.0.1:${srv.address().port}/index.html`);
  const parada = () => page.waitForFunction(() => { const e = window.__synthVistaHibrida?.estado(); return e?.fondosListos && e.alDia === 11 && !e.borradores && !e.moviendo && !e.enseñando; }, null, { timeout: 60000 });
  await parada();
  for (const [que, panel, sel] of [['perilla', 'panel-3', '.knob:has(> .knob-inner)'], ['deslizador', 'panel-output', '.output-channel__slider-wrap'], ['joystick', 'panel-output', '.panel7-joystick-pad'], ['pin', 'panel-5', null]]) {
    await page.evaluate((p) => window.__synthAnimateToPanel(p, 100), panel);
    await page.waitForTimeout(700);
    await parada();
    const p = await page.evaluate((s) => {
      if (!s) { const r = document.querySelector('#panel-5 .matrix-pines').getBoundingClientRect(); return { x: r.x + r.width * 0.3, y: r.y + r.height * 0.45 }; }
      const l = [...document.querySelectorAll(`#viewportInner ${s}`)].map(e => e.getBoundingClientRect()).filter(r => r.width && r.x > 150 && r.x < 600 && r.y > 20 && r.bottom < 310);
      return l[0] && { x: l[0].x + l[0].width / 2, y: l[0].y + l[0].height / 2 };
    }, sel);
    if (!p) { console.log(`${modo}: no hay ${que} a la vista`); continue; }
    await page.touchscreen.tap(p.x, p.y);
    await page.waitForTimeout(300);
    const n = await page.evaluate(() => { for (const a of document.getAnimations()) if (a.animationName === 'brillo-mando-late') { a.pause(); a.currentTime = 500; } return document.querySelectorAll('.brillo-mando').length; });
    await page.screenshot({ path: path.join(SAL, `${que}-${modo}.png`), clip: { x: Math.max(0, Math.min(564, p.x - 100)), y: Math.max(0, Math.min(164, p.y - 80)), width: 200, height: 160 }, scale: 'css' });
    console.log(`${modo} ${que}: ${n} brillo`);
    await page.touchscreen.tap(40, 300);
    await page.waitForTimeout(200);
  }
  await ctx.close();
}
await navegador.close();
srv.close();
