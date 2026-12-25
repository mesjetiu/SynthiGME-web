#!/usr/bin/env node
// ¿Cae el círculo de los tutoriales sobre el mando que señala, sea como sea la pantalla? Para cada tamaño, señala varios
// mandos de tres paneles, con la vista parada y tras cambiar la ventana, y compara su centro con el del mando de verdad.
// Uso:  [NAVEGADOR=…] [WEBKIT=…/pw_run.sh] [WEB=docs] node design/tutoriales/aro_en_su_sitio.mjs [ancho×alto@densidad …]
import * as pw from 'playwright';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const WEB = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..', process.env.WEB || 'src');
const CUAL = process.env.NAVEGADOR || 'chromium';
const DE_SERIE = ['1280x800@1', '1280x752@2', '1205x753@2.125', '1138x712@2.25', '960x600@2', '800x1280@2', '1024x768@2', '764x324@3', '390x780@3', '1920x1080@1'];
const TAMANOS = (process.argv.length > 2 ? process.argv.slice(2) : DE_SERIE).map(t => t.split(/[x×@]/).map(Number));
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.json': 'application/json', '.webp': 'image/webp',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.wasm': 'application/wasm', '.ttf': 'font/ttf', '.otf': 'font/otf', '.woff2': 'font/woff2' };
const srv = createServer(async (req, res) => {
  const url = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  try {
    const cuerpo = await readFile(path.join(WEB, url === '/' ? 'index.html' : url));
    res.writeHead(200, { 'Content-Type': MIME[path.extname(url)] || 'text/html' }).end(cuerpo);
  } catch { res.writeHead(404).end(); }
});
await new Promise(r => srv.listen(0, '127.0.0.1', r));
const nav = await pw[CUAL].launch(CUAL === 'webkit' && process.env.WEBKIT ? { executablePath: process.env.WEBKIT } : {});
let mal = 0;
for (const [width, height, deviceScaleFactor] of TAMANOS) {
  const ctx = await nav.newContext({ viewport: { width, height }, deviceScaleFactor, hasTouch: CUAL !== 'firefox', serviceWorkers: 'block' });
  const p = await ctx.newPage();
  await p.addInitScript(() => localStorage.setItem('synthigme-encender-al-abrir', 'true'));
  await p.goto(`http://127.0.0.1:${srv.address().port}/?tutorial=primer-sonido`);
  await p.waitForFunction(() => document.querySelector('.tutorial-tarjeta') && !document.elementFromPoint(innerWidth / 2, 20)?.closest('[class*="splash"]'), null, { timeout: 90000 });
  await p.waitForTimeout(1500);
  const comprobar = (cuando) => p.evaluate(async (cuando) => {
    const { Aro } = await import('/assets/js/tutoriales/aro.js');
    const espera = ms => new Promise(r => setTimeout(r, ms));
    const salida = [];
    for (const [panel, cual] of [['panel-3', '.knob'], ['panel-1', '.knob'], ['panel-output', '.knob']]) {
      const mandos = [...document.querySelectorAll(`#${panel} ${cual}`)];
      const el = mandos[Math.min(6, mandos.length - 1)];
      const aro = new Aro();
      aro.senalar({ panel, el });
      window.__synthAnimateToPanel(panel, 500);
      await espera(1500);
      const dibujo = aro.el.querySelector('.tutorial-luz__aro').getBoundingClientRect();
      // Con la vista parada, el panel de verdad está donde se pinta
      const r = el.getBoundingClientRect();
      const [dx, dy] = [dibujo.x + dibujo.width / 2 - r.x - r.width / 2, dibujo.y + dibujo.height / 2 - r.y - r.height / 2].map(v => Math.round(v * 10) / 10);
      const de = (e) => { const c = e?.getBoundingClientRect(); return c && [c.x, c.y, c.width, c.height].map(Math.round).join(','); };
      salida.push({ cuando, panel, dx, dy, mando: Math.round(r.width), fuera: de(document.getElementById('viewportOuter')), lienzo: de(document.querySelector('#viewportOuter canvas')),
        pagina: [scrollX, scrollY, document.getElementById('viewportOuter').scrollLeft, document.getElementById('viewportOuter').scrollTop].join(), zoom: document.getElementById('viewportInner').style.zoom });
      aro.quitar();
    }
    return salida;
  }, cuando);
  const todo = await comprobar('parada');
  // Las barras del sistema que salen y se van, y girar el aparato
  await p.setViewportSize({ width, height: height - 48 });
  await p.waitForTimeout(700);
  todo.push(...await comprobar('más baja'));
  await p.setViewportSize({ width: height, height: width });
  await p.waitForTimeout(700);
  todo.push(...await comprobar('girada'));
  for (const c of todo) {
    const bien = Math.hypot(c.dx, c.dy) < 2;
    if (!bien) mal++;
    if (!bien || process.env.TODO) console.log(bien ? 'bien' : 'MAL ', `${width}×${height}@${deviceScaleFactor}`, JSON.stringify(c));
  }
  console.log(`${CUAL} ${width}×${height}@${deviceScaleFactor}: ${todo.length} mirados`);
  await ctx.close();
}
await nav.close();
srv.close();
process.exit(mal ? 1 : 0);
