#!/usr/bin/env node
// Capturas de la vista de mueble para juzgarla (no es un test: para eso,
// tests/visual/). Sirve src/ (o docs/ con WEB=docs), abre la app en Chromium
// y guarda, para cada tamaño de ventana, la vista general y un panel de cada
// tipo desplegado (uno del armario y uno del pupitre).
//
// Uso:  node design/mueble/capturar_vista.mjs <carpetaSalida> [inclinación]
//       INCLINACIONES=30,40,55 para sacar la vista general con varias.

import { chromium } from 'playwright';
import { createServer } from 'node:http';
import { readFile, mkdir } from 'node:fs/promises';
import { existsSync, readdirSync } from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { fileURLToPath } from 'node:url';

const AQUI = path.dirname(fileURLToPath(import.meta.url));
const RAIZ = path.resolve(AQUI, '../..');
const WEB = path.join(RAIZ, process.env.WEB === 'docs' ? 'docs' : 'src');
const SALIDA = path.resolve(process.argv[2] || path.join(RAIZ, 'test-results/mueble'));
const INCLINACION = process.argv[3] ? Number(process.argv[3]) : null;
const INCLINACIONES = (process.env.INCLINACIONES || '').split(',').filter(Boolean).map(Number);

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

function chromiumDeCache() {
  if (process.env.PW_EXE) return process.env.PW_EXE;
  const cache = path.join(os.homedir(), '.cache/ms-playwright');
  if (!existsSync(cache)) return undefined;
  for (const d of readdirSync(cache).filter(d => d.startsWith('chromium_headless_shell-')).sort().reverse()) {
    const exe = path.join(cache, d, 'chrome-headless-shell-linux64/chrome-headless-shell');
    if (existsSync(exe)) return exe;
  }
  return undefined;
}

const VENTANAS = [
  { nombre: 'escritorio', viewport: { width: 1600, height: 1000 }, deviceScaleFactor: 1 },
  { nombre: 'movil', viewport: { width: 915, height: 412 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true }
];

const srv = await servir();
const base = `http://127.0.0.1:${srv.address().port}/index.html`;
const navegador = await chromium.launch({ executablePath: chromiumDeCache() });
await mkdir(SALIDA, { recursive: true });

async function abrir(v, inclinacion) {
  const ctx = await navegador.newContext({ viewport: v.viewport, deviceScaleFactor: v.deviceScaleFactor,
    hasTouch: !!v.hasTouch, isMobile: !!v.isMobile, serviceWorkers: 'block' });
  await ctx.addInitScript((inc) => {
    try {
      localStorage.clear();
      localStorage.setItem('synthigme-telemetry-enabled', 'false'); localStorage.setItem('synthigme-encender-al-abrir', 'true'); localStorage.setItem('synthigme-invitacion-vista', 'true');
      localStorage.setItem('synthigme-language', 'es');
      if (inc !== null) localStorage.setItem('synthigme-inclinacion-pupitre', String(inc));
    } catch {}
  }, inclinacion);
  const page = await ctx.newPage();
  page.on('pageerror', e => console.error('  error en la página:', e.message));
  await page.goto(base);
  await page.waitForFunction(() => document.querySelectorAll('.panel').length >= 7, null, { timeout: 30000 });
  await page.waitForTimeout(3500);
  // Fuera diálogos y avisos de arranque
  await page.evaluate(() => document.querySelectorAll('.toast, .orientation-hint, .splash, #splash').forEach(e => e.remove()));
  return { ctx, page };
}

async function tocar(page, sel, v) {
  const r = await page.evaluate((s) => {
    const el = document.querySelector(s);
    const b = el.getBoundingClientRect();
    return { x: b.left + b.width / 2, y: b.top + b.height * 0.25 };
  }, sel);
  if (v.hasTouch) await page.touchscreen.tap(r.x, r.y);
  else await page.mouse.click(r.x, r.y);
}

for (const v of VENTANAS) {
  const { ctx, page } = await abrir(v, INCLINACION);
  await page.screenshot({ path: path.join(SALIDA, `${v.nombre}-mueble.png`) });
  console.log(`${v.nombre}-mueble.png`);
  for (const id of ['panel-5', 'panel-3']) {
    await tocar(page, `#${id}`, v);
    await page.waitForTimeout(160);
    await page.screenshot({ path: path.join(SALIDA, `${v.nombre}-${id}-levantandose.png`) });
    await page.waitForTimeout(700);
    await page.screenshot({ path: path.join(SALIDA, `${v.nombre}-${id}-desplegado.png`) });
    console.log(`${v.nombre}-${id}-desplegado.png`);
    // Un toque en el fondo del panel (esquina de arriba a la izquierda, sin mandos) lo guarda
    // Busca en el panel un punto de fondo: sin mandos, pines ni tiradores
    const r = await page.evaluate((pid) => {
      const NO = '.knob,.pin-btn,.matrix-large,.joystick-pad,.panel7-joystick-pad,.output-fader,'
        + '.output-channel__slider-wrap,.synth-toggle,.rotary-switch,.pip-resize-edge,.pip-resize-handle,'
        + '.pip-marco,button,[role="slider"],[data-prevent-pan="true"]';
      const b = document.querySelector(`.pip-container[data-panel-id="${pid}"] .pip-content`).getBoundingClientRect();
      for (let fy = 0.06; fy < 0.95; fy += 0.04) {
        for (let fx = 0.06; fx < 0.95; fx += 0.04) {
          const x = b.left + b.width * fx, y = b.top + b.height * fy;
          const el = document.elementFromPoint(x, y);
          if (el && el.closest('.pip-content') && !el.closest(NO)) return { x, y };
        }
      }
      return null;
    }, id);
    if (!r) { console.log('  sin punto de fondo donde tocar'); continue; }
    if (v.hasTouch) await page.touchscreen.tap(r.x, r.y); else await page.mouse.click(r.x, r.y);
    await page.waitForTimeout(900);
    const sigue = await page.evaluate((pid) => !!document.querySelector(`.pip-container[data-panel-id="${pid}"]`), id);
    console.log(`  toque en el fondo: ${sigue ? 'NO se ha guardado' : 'guardado'}`);
  }
  await ctx.close();
}

for (const inc of INCLINACIONES) {
  const v = VENTANAS[0];
  const { ctx, page } = await abrir(v, inc);
  await page.screenshot({ path: path.join(SALIDA, `inclinacion-${inc}.png`) });
  console.log(`inclinacion-${inc}.png`);
  await ctx.close();
}

await navegador.close();
srv.close();
