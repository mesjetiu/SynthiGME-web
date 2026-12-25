#!/usr/bin/env node
// Las capturas que necesita maqueta_pie_y_fondo.py: el mueble con todo a la vista, sin botones, en
// grande; y los botones solos, con el fondo transparente, en el móvil y en una tableta. En
// vista.json, dónde está el mueble en la primera y a qué escala se abre en el móvil.
// Uso:  node design/mueble/capturar_para_maqueta.mjs <carpeta>
import { chromium } from 'playwright';
import { createServer } from 'node:http';
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const WEB = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../src');
const SALIDA = process.argv[2];
if (!SALIDA) { console.error('Falta la carpeta de salida'); process.exit(1); }
await mkdir(SALIDA, { recursive: true });
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.json': 'application/json', '.woff2': 'font/woff2', '.ttf': 'font/ttf' };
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

async function abrir(width, height, deviceScaleFactor, movil) {
  const ctx = await navegador.newContext({ viewport: { width, height }, deviceScaleFactor, hasTouch: movil, isMobile: movil, serviceWorkers: 'block' });
  await ctx.addInitScript(() => {
    localStorage.clear();
    localStorage.setItem('synthigme-telemetry-enabled', 'false'); localStorage.setItem('synthigme-encender-al-abrir', 'true'); localStorage.setItem('synthigme-invitacion-vista', 'true');
    localStorage.setItem('synthigme-language', 'es');
  });
  const page = await ctx.newPage();
  await page.goto(`http://127.0.0.1:${srv.address().port}/index.html`);
  await page.waitForFunction(() => {
    const e = window.__synthVistaHibrida?.estado();
    return !document.getElementById('splash') && e && !e.moviendo && !e.enseñando && e.fondosListos && e.alDia === 11 && !e.borradores;
  }, null, { timeout: 60000 });
  await page.waitForTimeout(1500);
  await page.evaluate(() => document.querySelectorAll('.toast, .orientation-hint').forEach(e => e.remove()));
  return { ctx, page, vista: await page.evaluate(() => ({ ...window.__synthViewTransform })) };
}
/** Deja a la vista solo el mueble (`mueble`) o solo lo demás. */
const dejar = (page, mueble) => page.addStyleTag({ content: mueble
  ? 'body > *:not(#viewportOuter):not(#vistaHibrida) { visibility: hidden !important; }'
  : '#viewportOuter, #viewportOuter *, #vistaHibrida { visibility: hidden !important; } html, body { background: transparent !important; }' });

const grande = await abrir(1900, 1010, 2, false);
await dejar(grande.page, true);
await grande.page.screenshot({ path: path.join(SALIDA, 'grande.png') });
await grande.ctx.close();
const movil = await abrir(764, 324, 3, true);
await movil.page.screenshot({ path: path.join(SALIDA, 'movil.png') });
await dejar(movil.page, false);
await movil.page.screenshot({ path: path.join(SALIDA, 'movil-ui.png'), omitBackground: true });
await movil.ctx.close();
const tableta = await abrir(1280, 800, 2, true);
await dejar(tableta.page, false);
await tableta.page.screenshot({ path: path.join(SALIDA, 'tableta-ui.png'), omitBackground: true });
await navegador.close();
srv.close();
await writeFile(path.join(SALIDA, 'vista.json'), JSON.stringify({ ...grande.vista, movil: movil.vista.scale }));
console.log(grande.vista, movil.vista);
