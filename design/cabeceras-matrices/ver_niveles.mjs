#!/usr/bin/env node
// Capturas de la luz de las cabeceras por niveles (ui/nivelesCabeceras.js; ESTUDIO.md de esta
// carpeta), y lo que cuesta pasar de un pin a otro. No es un test: abre la app, pone cada matriz en
// una PiP entera a ×2 y señala con el puntero, uno a uno, los pines de CASOS.
//
// Uso:  node design/cabeceras-matrices/ver_niveles.mjs carpetaDeSalida
//   NAVEGADOR=chromium|firefox|webkit   FIJAS=0 sin cabeceras fijas   RAIZ=otro árbol, para comparar
//   SOLO=capturas o SOLO=medir          CORRIDA=1 la PiP salida por arriba y por la izquierda
//   DEDO=1 con toques en vez de puntero  NITIDEZ=2 el deviceScaleFactor
//   URL=… una web ya servida, en vez de src/

import * as motores from 'playwright';
import { createServer } from 'node:http';
import { readFile, mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const AQUI = path.dirname(fileURLToPath(import.meta.url));
const WEB = path.join(path.resolve(process.env.RAIZ || path.join(AQUI, '../..')), 'src');
const SALIDA = path.resolve(process.argv[2] || path.join(AQUI, 'capturas'));
const { NAVEGADOR = 'chromium', SOLO = '' } = process.env;
const FIJAS = process.env.FIJAS !== '0';
const CORRIDA = process.env.CORRIDA === '1';
const DEDO = process.env.DEDO === '1';

// Panel, fila y columna, con los números de la serigrafía
const CASOS = process.env.CASOS ? JSON.parse(process.env.CASOS) : [
  [5, 91, 17], [5, 92, 20], [5, 90, 6], [5, 88, 53], [5, 124, 1], [5, 126, 65], [5, 116, 33], [5, 97, 57],
  [6, 117, 48], [6, 84, 43], [6, 102, 4], [6, 112, 2], [6, 125, 66], [6, 97, 61], [6, 96, 34], [6, 122, 27]
];
const fila = (n) => (n <= 96 ? n - 67 : n - 64);
const columna = (n) => (n <= 33 ? n - 1 : n);

const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png',
  '.jpg': 'image/jpeg', '.webp': 'image/webp', '.json': 'application/json', '.woff2': 'font/woff2', '.wasm': 'application/wasm' };
const srv = createServer(async (req, res) => {
  const url = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  try {
    const cuerpo = await readFile(path.join(WEB, url === '/' ? 'index.html' : url));
    res.writeHead(200, { 'Content-Type': MIME[path.extname(url)] || (url === '/' ? 'text/html' : 'application/octet-stream') });
    res.end(cuerpo);
  } catch { res.writeHead(404).end(); }
});
await new Promise((r) => srv.listen(Number(process.env.PUERTO || 9761), '127.0.0.1', r));
await mkdir(SALIDA, { recursive: true });

// WEBKIT: el ejecutable de WebKit, si no es el que busca este Playwright
const nav = await motores[NAVEGADOR].launch(NAVEGADOR === 'webkit' && process.env.WEBKIT ? { executablePath: process.env.WEBKIT } : {});
const ctx = await nav.newContext({ viewport: { width: 1700, height: 1720 }, deviceScaleFactor: Number(process.env.NITIDEZ || 1), serviceWorkers: 'block', hasTouch: DEDO });
await ctx.addInitScript((fijas) => {
  try {
    localStorage.clear();
    for (const [k, v] of Object.entries({ 'telemetry-enabled': 'false', 'encender-al-abrir': 'true', 'invitacion-vista': 'true', language: 'es',
      'vista-general': 'mueble', 'efectos-forzados': 'quality', 'modo-trabajo': 'pip', 'cabeceras-fijas': String(fijas) })) localStorage.setItem(`synthigme-${k}`, v);
  } catch { /* sin almacén */ }
}, FIJAS);
const page = await ctx.newPage();
const errores = [];
page.on('pageerror', (e) => errores.push(e.message));
await page.goto(process.env.URL || `http://127.0.0.1:${srv.address().port}/`);
await page.waitForFunction(() => window._synthApp?.largeMatrixAudio && document.querySelectorAll('.panel').length >= 7, null, { timeout: 90000 });
await page.waitForTimeout(4000);
await page.evaluate(() => document.querySelectorAll('.toast, .orientation-hint, .splash, #splash').forEach((e) => e.remove()));

const matriz = (n) => (n === 5 ? 'largeMatrixAudio' : 'largeMatrixControl');
const caja = (n) => page.evaluate((n) => { const r = document.getElementById(`panel-${n}`).getBoundingClientRect(); return { x: r.left, y: r.top, k: r.width / 760 }; }, n);
/** Cuántas luces se ven en las cabeceras, de fila y de columna. */
const lucesDe = (n) => page.evaluate((n) => Object.fromEntries(['fila', 'columna'].map((q) => [q,
  [...document.querySelectorAll(`#panel-${n} .matriz-cabecera__luz--${q}`)].filter((e) => getComputedStyle(e).display !== 'none').length])), n);
const recortes = [];
const medidas = {};
for (const n of [5, 6]) {
  await page.evaluate((n) => {
    window.__synthPipDebug.open(`panel-${n}`, { x: 60, y: 40, width: 1560, height: 1590, scale: 2 });
  }, n);
  await page.waitForTimeout(2500);
  // WebKit sin tarjeta gráfica tarda mucho más en acabar de abrirla: se espera a verla quieta a ×2
  for (let i = 0, antes = ''; i < 60; i++) {
    const ahora = await caja(n);
    if (Math.abs(ahora.k - 2) < 0.02 && JSON.stringify(ahora) === antes) break;
    antes = JSON.stringify(ahora);
    await page.waitForTimeout(700);
  }
  if (CORRIDA) {
    // openPip no la deja abrirse fuera de la ventana: se corre después, como con las flechas
    await page.evaluate((n) => {
      window.__synthPipDebug.focus(`panel-${n}`);
      const panel = document.getElementById(`panel-${n}`);
      for (let i = 0; i < 40; i++) {
        const { left, top } = panel.getBoundingClientRect();
        if (left <= -100 && top <= -100) break;
        window.__synthPanFocusedPip(left > -100 ? -1 : 0, top > -100 ? -1 : 0);
      }
    }, n);
    await page.waitForTimeout(600);
  }
  const p = await caja(n);
  console.log(`Panel ${n} en pantalla: x ${p.x.toFixed(0)}, y ${p.y.toFixed(0)}, a ×${p.k.toFixed(2)}`);
  if (CORRIDA && !(p.x <= -100 && p.y <= -100)) errores.push(`la PiP del panel ${n} no se ha corrido`);
  if (SOLO !== 'medir') {
    for (const [panel, f, c] of CASOS.filter((x) => x[0] === n)) {
      const celda = await page.evaluate(({ m, r, c }) => window._synthApp[m].celdaEnPanel(r, c), { m: matriz(n), r: fila(f), c: columna(c) });
      const [x, y] = [p.x + (celda.x + celda.w / 2) * p.k, p.y + (celda.y + celda.h / 2) * p.k];
      if (DEDO) await page.touchscreen.tap(x, y);
      else await page.mouse.move(x, y, { steps: 3 });
      await page.waitForTimeout(250);
      await page.evaluate(() => document.querySelectorAll('.matrix-tooltip, .pin-tooltip, .knob-tooltip').forEach((e) => { e.style.display = 'none'; }));
      const [px, py] = [Math.max(p.x, 0), Math.max(p.y, 0)];
      const ancho = 380, alto = 210;
      const clips = [
        { x: Math.min(Math.max(px, x - ancho / 2), px + 760 * p.k - ancho), y: py, width: ancho, height: alto },
        { x: px, y: Math.min(Math.max(py, y - alto / 2), p.y + 760 * p.k - alto), width: ancho, height: alto }
      ];
      for (const [i, clip] of clips.entries()) recortes.push({ de: `P${panel} fila ${f} · columna ${c}`, i, img: (await page.screenshot({ clip })).toString('base64') });
      await page.evaluate(() => document.querySelectorAll('.matrix-tooltip, .pin-tooltip, .knob-tooltip').forEach((e) => { e.style.display = ''; }));
      const luces = await lucesDe(n);
      if (luces.fila !== 1 || luces.columna !== 1) errores.push(`P${panel} ${f}·${c}: luces encendidas ${JSON.stringify(luces)}`);
    }
    if (!DEDO) {
      // Fuera de la rejilla se apaga: sobre la esquina de las cabeceras
      await page.mouse.move(Math.max(p.x, 0) + 60, Math.max(p.y, 0) + 60, { steps: 3 });
      await page.waitForTimeout(250);
      const luces = await lucesDe(n);
      console.log(`Panel ${n}, fuera de la rejilla: ${JSON.stringify(luces)}`);
      if (luces.fila || luces.columna) errores.push(`P${n}: la luz no se apaga`);
    }
  }
  if (SOLO !== 'capturas') medidas[`panel ${n}`] = await medir(n);
  await page.evaluate((n) => window.__synthPipDebug.close(`panel-${n}`), n);
  await page.waitForTimeout(800);
}

/** Recorre la matriz pin a pin: el coste de cada aviso y, con el puntero de verdad, el del fotograma entero. */
async function medir(n) {
  const js = await page.evaluate((m) => {
    const mat = window._synthApp[m];
    const pasar = () => {
      let pines = 0;
      const t = performance.now();
      for (let r = 0; r < mat.rows; r++) {
        for (let c = 0; c < mat.cols; c++) { if (mat._esUsable(r, c)) { mat.alCambiarSonda({ r, c }); pines++; } }
      }
      return (performance.now() - t) * 1000 / pines;
    };
    pasar();
    const vueltas = Array.from({ length: 9 }, pasar).sort((a, b) => a - b);
    mat.alCambiarSonda(null);
    return { usPorPin: +vueltas[4].toFixed(2) };
  }, matriz(n));
  if (NAVEGADOR !== 'chromium') return js;
  // En Chromium, además, lo que gasta la página en estilos, colocación y pintura con un pin nuevo por fotograma
  const cdp = await ctx.newCDPSession(page);
  const eventos = [];
  cdp.on('Tracing.dataCollected', (e) => eventos.push(...e.value));
  await cdp.send('Tracing.start', { transferMode: 'ReportEvents', categories: 'devtools.timeline,cc,viz' });
  const fotogramas = await page.evaluate((m) => new Promise((listo) => {
    const mat = window._synthApp[m];
    let i = 0;
    const t0 = performance.now();
    const paso = () => {
      if (i >= 600) { mat.alCambiarSonda(null); listo({ fotogramas: i, ms: performance.now() - t0 }); return; }
      const [r, c] = [(i * 7) % 60, (i * 5) % 64];
      mat.alCambiarSonda({ r: r < 30 ? r : r + 3, c: c < 33 ? c : c + 1 });
      i++;
      requestAnimationFrame(paso);
    };
    requestAnimationFrame(paso);
  }), matriz(n));
  const fin = new Promise((r) => cdp.once('Tracing.tracingComplete', r));
  await cdp.send('Tracing.end');
  await fin;
  await cdp.detach();
  // msPorPin, lo que tarda; cpu, lo que gasta su hilo, que se mueve menos si la máquina está ocupada
  const suma = {};
  let cpu = 0;
  for (const e of eventos) {
    if (e.ph === 'X' && ['UpdateLayoutTree', 'Layout', 'PrePaint', 'Paint', 'Layerize', 'Commit', 'RasterTask'].includes(e.name)) {
      suma[e.name] = (suma[e.name] || 0) + e.dur / 1000;
      cpu += (e.tdur || 0) / 1000;
    }
  }
  const porPin = Object.fromEntries(Object.entries(suma).map(([k, v]) => [k, +(v / fotogramas.fotogramas).toFixed(3)]));
  return { ...js, msPorPin: porPin, total: +Object.values(porPin).reduce((a, b) => a + b, 0).toFixed(3), cpu: +(cpu / fotogramas.fotogramas).toFixed(3), msPorFotograma: +(fotogramas.ms / fotogramas.fotogramas).toFixed(2) };
}

const nombre = `${NAVEGADOR}${FIJAS ? '' : '-sin-fijar'}${CORRIDA ? '-corrida' : ''}${DEDO ? '-dedo' : ''}`;
if (recortes.length) {
  const hoja = await ctx.newPage();
  await hoja.setViewportSize({ width: 1600, height: 900 });
  const casos = [...new Set(recortes.map((r) => r.de))];
  await hoja.setContent(`<body style="margin:8px;font:13px sans-serif;display:grid;grid-template-columns:1fr 1fr;gap:8px;background:#fff">${casos.map((de) => `<div>${de}<br>${
    recortes.filter((r) => r.de === de).map((r) => `<img src="data:image/png;base64,${r.img}" style="margin-right:6px">`).join('')}</div>`).join('')}</body>`);
  await hoja.screenshot({ path: path.join(SALIDA, `${nombre}.png`), fullPage: true });
}
if (Object.keys(medidas).length) {
  await writeFile(path.join(SALIDA, `medidas-${nombre}.json`), JSON.stringify(medidas, null, 1));
  console.log(JSON.stringify(medidas));
}
console.log(errores.length ? `Errores: ${errores.join(' | ')}` : 'Sin errores en la página');
await nav.close();
srv.close();
process.exit(errores.length ? 1 : 0);
