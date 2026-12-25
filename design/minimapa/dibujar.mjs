#!/usr/bin/env node
// Hace src/assets/panels/minimapa.webp, el Synthi entero en pequeño que enseña el minimapa (ui/minimapa.js): el de verdad,
// encendido, con todo de frente, fotografiado una vez. Repetirlo si cambia el aspecto de los paneles.
// Uso:  node design/minimapa/dibujar.mjs
import { chromium } from 'playwright';
import { createServer } from 'node:http';
import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.json': 'application/json',
  '.webp': 'image/webp', '.png': 'image/png', '.jpg': 'image/jpeg', '.wasm': 'application/wasm', '.ttf': 'font/ttf', '.otf': 'font/otf', '.woff2': 'font/woff2' };
const srv = createServer(async (req, res) => {
  const url = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  try {
    const cuerpo = await readFile(path.join(RAIZ, 'src', url === '/' ? 'index.html' : url));
    res.writeHead(200, { 'Content-Type': MIME[path.extname(url)] || 'text/html' }).end(cuerpo);
  } catch { res.writeHead(404).end(); }
});
await new Promise(r => srv.listen(0, '127.0.0.1', r));
const nav = await chromium.launch();
const pagina = await nav.newPage({ viewport: { width: 1900, height: 1900 } });
await pagina.addInitScript(() => localStorage.setItem('synthigme-encender-al-abrir', 'true'));
await pagina.goto(`http://127.0.0.1:${srv.address().port}/?hibrida=0`);
await pagina.waitForFunction(() => window.__synthViewTransform && !document.querySelector('.splash:not(.hidden)'), null, { timeout: 60000 }).catch(() => {});
await pagina.waitForTimeout(6000);
// Todo de frente, aunque de tan lejos iría en perspectiva
const caja = await pagina.evaluate(async () => {
  const e = await import('/assets/js/utils/muebleState.js');
  const { cajaDelMueble } = await import('/assets/js/utils/minimapaGeometria.js');
  e.setAplanado(1);
  document.querySelectorAll('.mobile-quickbar, .toast, .resolution-toast').forEach(el => { el.style.display = 'none'; });
  await new Promise(r => setTimeout(r, 2500));
  const c = cajaDelMueble(e.geometriaVista({ aplanado: 1 }).g);
  const { scale: s, offsetX, offsetY } = window.__synthViewTransform;
  return { x: offsetX + c.x * s, y: offsetY + c.y * s, width: c.w * s, height: c.h * s };
});
const png = (await pagina.screenshot({ clip: caja })).toString('base64');
const webp = await pagina.evaluate(async ([b64]) => {
  const { IMAGEN } = await import('/assets/js/utils/minimapaGeometria.js');
  const img = new Image();
  img.src = `data:image/png;base64,${b64}`;
  await img.decode();
  const c = document.createElement('canvas');
  c.width = IMAGEN.ancho;
  c.height = Math.round((IMAGEN.ancho * img.height) / img.width);
  const x = c.getContext('2d');
  x.imageSmoothingQuality = 'high';
  x.drawImage(img, 0, 0, c.width, c.height);
  return c.toDataURL('image/webp', 0.82).split(',')[1];
}, [png]);
const destino = path.join(RAIZ, 'src/assets/panels/minimapa.webp');
await writeFile(destino, Buffer.from(webp, 'base64'));
console.log(destino, caja, Buffer.from(webp, 'base64').length, 'bytes');
await nav.close();
srv.close();
