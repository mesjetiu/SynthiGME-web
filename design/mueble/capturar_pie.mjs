#!/usr/bin/env node
// Capturas del pie del mueble para juzgarlo (module_research/mueble/estudio.md, «El pie, en la
// aplicación»). No es un test: lo que se puede fijar está en tests/ui/pieDelMueble.test.js.
// Para cada ventana (móvil, móvil de pie, tableta, escritorio) guarda la vista de abrir, la de bajar con la
// rueda hasta el suelo, la de alejar hasta la mínima y la del mueble aplanado y bajado; y dice
// dónde cae el pie en la pantalla y si casa con el reposabrazos.
//
// Uso:  node design/mueble/capturar_pie.mjs <carpetaSalida>
//       BUSQUEDA='?hibrida=0'  sin el lienzo WebGL · MODO=pip  el modo Ventanas · WEB=docs
import { chromium } from 'playwright';
import { createServer } from 'node:http';
import { readFile, mkdir } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const WEB = path.join(RAIZ, process.env.WEB === 'docs' ? 'docs' : 'src');
const SALIDA = path.resolve(process.argv[2] || path.join(RAIZ, 'test-results/pie'));
const BUSQUEDA = process.env.BUSQUEDA || '';
const MODO = process.env.MODO || 'zoom';
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.json': 'application/json', '.woff2': 'font/woff2',
  '.ttf': 'font/ttf', '.otf': 'font/otf', '.webmanifest': 'application/manifest+json', '.wasm': 'application/wasm' };
const srv = createServer(async (req, res) => {
  const url = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  const fich = path.join(WEB, url === '/' ? 'index.html' : url);
  if (!fich.startsWith(WEB)) { res.writeHead(403).end(); return; }
  try {
    const cuerpo = await readFile(fich);
    res.writeHead(200, { 'Content-Type': MIME[path.extname(fich)] || 'application/octet-stream' });
    res.end(cuerpo);
  } catch { res.writeHead(404).end(); }
});
await new Promise(r => srv.listen(0, '127.0.0.1', r));

const VENTANAS = [
  { nombre: 'movil', viewport: { width: 764, height: 324 }, deviceScaleFactor: 3, hasTouch: true, isMobile: true },
  { nombre: 'movil-carlos', viewport: { width: 764, height: 360 }, deviceScaleFactor: 3, hasTouch: true, isMobile: true },
  { nombre: 'movil-de-pie', viewport: { width: 360, height: 764 }, deviceScaleFactor: 3, hasTouch: true, isMobile: true },
  { nombre: 'tableta', viewport: { width: 1280, height: 800 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true },
  { nombre: 'escritorio', viewport: { width: 1900, height: 1010 }, deviceScaleFactor: 1 }
];
const navegador = await chromium.launch();
await mkdir(SALIDA, { recursive: true });
const sufijo = `${MODO === 'zoom' ? '' : `-${MODO}`}${BUSQUEDA ? '-' + BUSQUEDA.replace(/[^a-z0-9]+/gi, '') : ''}`;

for (const v of VENTANAS) {
  const { nombre, ...opciones } = v;
  const ctx = await navegador.newContext({ ...opciones, serviceWorkers: 'block' });
  await ctx.addInitScript((m) => {
    localStorage.clear();
    localStorage.setItem('synthigme-telemetry-enabled', 'false'); localStorage.setItem('synthigme-encender-al-abrir', 'true'); localStorage.setItem('synthigme-invitacion-vista', 'true');
    localStorage.setItem('synthigme-language', 'es');
    localStorage.setItem('synthigme-modo-trabajo', m);
  }, MODO);
  const page = await ctx.newPage();
  page.on('pageerror', e => console.error('  error en la página:', e.message));
  await page.goto(`http://127.0.0.1:${srv.address().port}/index.html${BUSQUEDA}`);
  await page.waitForFunction(() => document.querySelectorAll('.panel').length >= 7, null, { timeout: 30000 });
  await page.waitForTimeout(4000);
  await page.evaluate(() => document.querySelectorAll('.toast, .orientation-hint, .splash, #splash').forEach(e => e.remove()));

  const foto = async (que) => {
    const estado = await page.evaluate(() => {
      const caja = (s) => { const e = document.querySelector(s); if (!e) return null; const b = e.getBoundingClientRect(); return [b.left, b.top, b.right, b.bottom].map(n => Math.round(n * 10) / 10); };
      const n = window.__synthNavState;
      return { escala: +n.scale.toFixed(4), encaje: +n.escalaDeAjuste().toFixed(4), minima: +n.getMinScale().toFixed(4),
        pie: caja('.mueble-pie'), reposabrazos: caja('.mueble-reposabrazos'),
        pieVisible: getComputedStyle(document.querySelector('.mueble-pie')).visibility,
        lienzo: !!document.querySelector('canvas.vista-hibrida, .vista-hibrida canvas, canvas') };
    });
    await page.screenshot({ path: path.join(SALIDA, `${nombre}${sufijo}-${que}.png`) });
    console.log(`${nombre}${sufijo}-${que}.png  ${JSON.stringify(estado)}`);
  };
  const rueda = async (deltaY, veces) => {
    await page.evaluate(([d, n]) => {
      const o = document.getElementById('viewportOuter');
      for (let i = 0; i < n; i++) o.dispatchEvent(new WheelEvent('wheel', { deltaY: d, bubbles: true, cancelable: true }));
    }, [deltaY, veces]);
    await page.waitForTimeout(700);
  };
  const orden = async (tipo, veces = 1) => {
    await page.evaluate(([t, n]) => { for (let i = 0; i < n; i++) document.dispatchEvent(new CustomEvent(t)); }, [tipo, veces]);
    await page.waitForTimeout(1200);
  };

  await foto('1-abrir');
  await rueda(400, 30);
  await foto('2-bajar');
  await orden('synth:zoomReset');
  await orden('synth:zoomOut', 12);
  await foto('3-alejar');
  await orden('synth:zoomReset');
  await orden('synth:zoomIn', 2);
  await rueda(400, 40);
  await foto('4-aplanado-bajar');
  await ctx.close();
}
await navegador.close();
srv.close();
