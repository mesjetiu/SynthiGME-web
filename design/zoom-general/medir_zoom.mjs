#!/usr/bin/env node
// Estudio del «modo general con zoom» (ESTUDIO.md de esta carpeta): qué pasa
// hoy si se desbloquea el zoom de la vista general y se amplía como una imagen.
// No es un test. Sirve src/ (o docs/ con WEB=docs), abre la app en Chromium,
// quita los bloqueos de la vista general (window.__synthNavLocks, que el
// arranque pone a true desde el modelo PiP-first de marzo de 2026) y, para
// cada vista (mueble a 40°, mueble a 0°, plana):
//   - captura la vista general,
//   - se acerca a un panel del armario (1) y a una matriz (5) con
//     __synthAnimateToPanel, y luego más (Ctrl+rueda) sobre mandos y pines,
//   - apunta la escala, si el «sharp mode» (CSS zoom) llegó a aplicarse y la
//     resolución real del lienzo del pupitre frente a lo que ocupa en pantalla.
//
// Con la vista «zoom» (el modo de trabajo nuevo, 13-dic-2026) no se quita
// ningún bloqueo: tiene que llegar suelto.
//
// Uso:  node design/zoom-general/medir_zoom.mjs [carpetaSalida]
//       VISTAS=zoom para medir solo alguna (mueble40, mueble0, plana, zoom).
//       DPR=2 para medir como en una tablet o un móvil (no guarda capturas).

import { chromium } from 'playwright';
import { createServer } from 'node:http';
import { readFile, mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const AQUI = path.dirname(fileURLToPath(import.meta.url));
const RAIZ = path.resolve(AQUI, '../..');
const WEB = path.join(RAIZ, process.env.WEB === 'docs' ? 'docs' : 'src');
const SALIDA = path.resolve(process.argv[2] || path.join(AQUI, 'capturas'));
const DPR = Number(process.env.DPR || 1);
const CAPTURAR = DPR === 1;

const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.json': 'application/json',
  '.woff2': 'font/woff2', '.woff': 'font/woff', '.ttf': 'font/ttf', '.otf': 'font/otf',
  '.webmanifest': 'application/manifest+json', '.wasm': 'application/wasm' };

function servir() {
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
  return new Promise(r => srv.listen(0, '127.0.0.1', () => r(srv)));
}

const VISTAS = [
  { nombre: 'mueble40', vista: 'mueble', inclinacion: 40 },
  { nombre: 'mueble0', vista: 'mueble', inclinacion: 0 },
  { nombre: 'plana', vista: 'plana', inclinacion: 40 },
  // El modo de trabajo nuevo: no se quitan los bloqueos a mano, los quita el modo
  { nombre: 'zoom', vista: 'mueble', inclinacion: 40, modo: 'zoom' }
].filter(v => !process.env.VISTAS || process.env.VISTAS.split(',').includes(v.nombre));

const srv = await servir();
const base = `http://127.0.0.1:${srv.address().port}/index.html`;
const navegador = await chromium.launch();
if (CAPTURAR) await mkdir(SALIDA, { recursive: true });
const informe = { dpr: DPR, ventana: { width: 1600, height: 1000 }, vistas: {} };

async function abrir(v) {
  const ctx = await navegador.newContext({ viewport: { width: 1600, height: 1000 }, deviceScaleFactor: DPR,
    serviceWorkers: 'block' });
  await ctx.addInitScript(({ vista, inclinacion, modo }) => {
    try {
      localStorage.clear();
      localStorage.setItem('synthigme-telemetry-enabled', 'false'); localStorage.setItem('synthigme-encender-al-abrir', 'true'); localStorage.setItem('synthigme-invitacion-vista', 'true');
      localStorage.setItem('synthigme-language', 'es');
      localStorage.setItem('synthigme-vista-general', vista);
      localStorage.setItem('synthigme-inclinacion-pupitre', String(inclinacion));
      // Sin GPU la web se pone sola en modo rendimiento (sin sharp mode): forzar el normal
      localStorage.setItem('synthigme-efectos-forzados', 'quality');
      localStorage.setItem('synthigme-sharp-rasterize-enabled', 'true');
      if (modo) localStorage.setItem('synthigme-modo-trabajo', modo);
    } catch {}
  }, { vista: v.vista, inclinacion: v.inclinacion, modo: v.modo || null });
  const page = await ctx.newPage();
  page.on('pageerror', e => console.error('  error en la página:', e.message));
  await page.goto(base);
  await page.waitForFunction(() => document.querySelectorAll('.panel').length >= 7, null, { timeout: 30000 });
  await page.waitForTimeout(4000);
  await page.evaluate(() => document.querySelectorAll('.toast, .orientation-hint, .splash, #splash').forEach(e => e.remove()));
  return { ctx, page };
}

/** Estado del zoom y del lienzo del pupitre en este momento. */
function estado(page) {
  return page.evaluate(() => {
    const inner = document.getElementById('viewportInner');
    const lienzo = document.querySelector('canvas.mueble-pupitre:not(.mueble-halo)');
    const out = {
      scale: Math.round((window.__synthNavState?.scale || 0) * 1000) / 1000,
      sharp: window.__synthSharpMode ? { activo: window.__synthSharpMode.active, zoom: window.__synthSharpMode.zoom } : null,
      cssZoom: inner.style.zoom || '',
      bloqueos: { ...window.__synthNavLocks },
      lowZoom: inner.classList.contains('is-low-zoom'),
      modoRendimiento: document.documentElement.classList.contains('performance-mode') || document.body.classList.contains('performance-mode')
    };
    if (lienzo && getComputedStyle(lienzo).display !== 'none') {
      const r = lienzo.getBoundingClientRect();
      // px del lienzo por px físico de pantalla (1 = nítido; 0,25 = cada px del lienzo ocupa 4×4)
      out.pupitre = {
        lienzoPx: [lienzo.width, lienzo.height],
        enPantallaCss: [Math.round(r.width), Math.round(r.height)],
        pxDeLienzoPorPxFisico: Math.round((lienzo.width / (r.width * devicePixelRatio)) * 1000) / 1000
      };
    }
    return out;
  });
}

async function captura(page, nombre, clip) {
  if (!CAPTURAR) return;
  await page.screenshot({ path: path.join(SALIDA, `${nombre}.jpg`), type: 'jpeg', quality: 80, ...(clip ? { clip } : {}) });
}

/** Centro en pantalla de un selector (o de un punto relativo de su caja). */
function punto(page, sel, fx = 0.5, fy = 0.5) {
  return page.evaluate(({ sel, fx, fy }) => {
    const b = document.querySelector(sel).getBoundingClientRect();
    return { x: b.left + b.width * fx, y: b.top + b.height * fy };
  }, { sel, fx, fy });
}

/** Ctrl+rueda en un punto hasta llegar (más o menos) a la escala pedida. */
async function zoomHasta(page, p, escala) {
  await page.mouse.move(p.x, p.y);
  for (let i = 0; i < 60; i++) {
    const s = await page.evaluate(() => window.__synthNavState.scale);
    if (s >= escala) break;
    await page.keyboard.down('Control');
    await page.mouse.wheel(0, -120);
    await page.keyboard.up('Control');
    await page.waitForTimeout(60);
  }
  await page.waitForTimeout(1500); // que el sharp mode tenga tiempo de aplicarse
}

const CENTRO = { x: 400, y: 250, width: 800, height: 500 };

for (const v of VISTAS) {
  const { ctx, page } = await abrir(v);
  const r = { };
  r.general = await estado(page);
  await captura(page, `${v.nombre}-1-general`);

  if (!v.modo) await page.evaluate(() => { window.__synthNavLocks.zoomLocked = false; window.__synthNavLocks.panLocked = false; });

  // Un panel del armario a pantalla
  await page.evaluate(() => window.__synthAnimateToPanel('panel-1', 300));
  await page.waitForTimeout(2000);
  r.panel1 = await estado(page);
  await captura(page, `${v.nombre}-2-panel1`);
  // Más cerca: los mandos de los filtros
  await zoomHasta(page, await punto(page, '#panel-1', 0.15, 0.2), 4);
  r.panel1x4 = await estado(page);
  await captura(page, `${v.nombre}-3-panel1-x4`, CENTRO);

  // La matriz de audio a pantalla
  await page.evaluate(() => window.__synthAnimateToPanel('panel-5', 300));
  await page.waitForTimeout(2000);
  r.panel5 = await estado(page);
  await captura(page, `${v.nombre}-4-panel5`);
  await zoomHasta(page, await punto(page, '#panel-5', 0.5, 0.5), 4);
  r.panel5x4 = await estado(page);
  await captura(page, `${v.nombre}-5-panel5-x4`, CENTRO);

  // La regleta, bajo el panel 3 (solo existe en el mueble)
  if (v.vista === 'mueble') {
    await page.evaluate(() => window.__synthAnimateToPanel(null, 300));
    await page.waitForTimeout(1500);
    const p3 = await punto(page, '#panel-3', 0.5, 1.12);
    await zoomHasta(page, p3, 3);
    r.regleta = await estado(page);
    await captura(page, `${v.nombre}-6-regleta-x3`, CENTRO);
  }

  informe.vistas[v.nombre] = r;
  console.log(v.nombre, JSON.stringify(r));
  await ctx.close();
}

if (!process.env.VISTAS) await writeFile(path.join(AQUI, `medidas-dpr${DPR}.json`), JSON.stringify(informe, null, 2) + '\n');
await navegador.close();
srv.close();
