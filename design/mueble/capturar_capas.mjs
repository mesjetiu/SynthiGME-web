#!/usr/bin/env node
// Dos capas de la web para componer maquetas entre medias (maqueta_genelec.py): la sala sola y el
// mueble solo, con el fondo transparente, en la misma vista. Van con ?hibrida=0, que pinta en HTML.
//
// Uso:  node design/mueble/capturar_capas.mjs <carpetaSalida>
import { chromium } from 'playwright';
import { createServer } from 'node:http';
import { readFile, mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const WEB = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../src');
const SALIDA = path.resolve(process.argv[2]);
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.json': 'application/json', '.wasm': 'application/wasm' };
const srv = createServer(async (req, res) => {
  const url = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  const fich = path.join(WEB, url === '/' ? 'index.html' : url);
  if (!fich.startsWith(WEB)) { res.writeHead(403).end(); return; }
  try {
    const cuerpo = await readFile(fich);
    res.writeHead(200, { 'Content-Type': MIME[path.extname(fich)] || 'application/octet-stream' }).end(cuerpo);
  } catch { res.writeHead(404).end(); }
});
await new Promise(r => srv.listen(0, '127.0.0.1', r));
await mkdir(SALIDA, { recursive: true });

const VENTANAS = [
  { nombre: 'movil', viewport: { width: 764, height: 324 }, deviceScaleFactor: 3, hasTouch: true, isMobile: true },
  { nombre: 'escritorio', viewport: { width: 1900, height: 1010 }, deviceScaleFactor: 2 }
];
const navegador = await chromium.launch();
const vistas = {};
for (const { nombre, ...opciones } of VENTANAS) {
  const ctx = await navegador.newContext({ ...opciones, serviceWorkers: 'block' });
  await ctx.addInitScript(() => {
    localStorage.clear();
    localStorage.setItem('synthigme-telemetry-enabled', 'false'); localStorage.setItem('synthigme-encender-al-abrir', 'true'); localStorage.setItem('synthigme-invitacion-vista', 'true');
    localStorage.setItem('synthigme-language', 'es');
  });
  const page = await ctx.newPage();
  await page.goto(`http://127.0.0.1:${srv.address().port}/index.html?hibrida=0`);
  await page.waitForFunction(() => document.querySelectorAll('.panel').length >= 7, null, { timeout: 30000 });
  await page.waitForTimeout(4000);
  await page.evaluate(() => document.querySelectorAll('.toast, .orientation-hint, .splash, #splash').forEach(e => e.remove()));
  for (const que of ['abrir', 'alejar']) {
    if (que === 'alejar') {
      await page.evaluate(() => { for (let i = 0; i < 12; i++) document.dispatchEvent(new CustomEvent('synth:zoomOut')); });
      await page.waitForTimeout(1500);
    }
    const capa = async (cual, css) => {
      const hoja = await page.addStyleTag({ content: css });
      await page.waitForTimeout(300);
      await page.screenshot({ path: path.join(SALIDA, `${nombre}-${que}-${cual}.png`), omitBackground: true, caret: 'initial' });
      await hoja.evaluate(e => e.remove());
    };
    await capa('sala', '#viewportInner > :not(.mueble-sala), body > :not(#viewportOuter):not(:has(#viewportOuter)) { visibility: hidden !important; } #viewportInner > :not(.mueble-sala) * { visibility: hidden !important; }');
    await capa('mueble', '#viewportInner > .mueble-sala, #canvasBgLayer { display: none !important; } html, body, #viewportOuter, #viewportInner { background: transparent !important; }');
    vistas[`${nombre}-${que}`] = await page.evaluate(async () => {
      const { geometriaVista } = await import('./assets/js/utils/muebleState.js');
      const { g } = geometriaVista();
      const n = window.__synthNavState;
      const b = document.getElementById('viewportInner').getBoundingClientRect();
      return { s: n.scale, x: b.left, y: b.top, dpr: devicePixelRatio, ox: g.origen.x, oy: g.origen.y, suelo: g.suelo, P: g.perspectiva };
    });
  }
  await ctx.close();
}
await writeFile(path.join(SALIDA, 'vistas.json'), JSON.stringify(vistas, null, 1));
await navegador.close();
srv.close();
