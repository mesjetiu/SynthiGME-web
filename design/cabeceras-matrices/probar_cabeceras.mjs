#!/usr/bin/env node
// Prueba de las cabeceras fijas de las matrices (ui/cabecerasMatriz.js;
// ESTUDIO.md de esta carpeta). No es un test: sirve src/ (o docs/ con
// WEB=docs), abre la app en Chromium y, en los dos modos de trabajo:
//   - zoom: se acerca a la matriz 5 hasta ×4, en su parte de abajo a la
//     derecha, para que los rótulos se salgan de la pantalla;
//   - pip: abre la matriz 6 en una PiP a ×3, corrida para que su esquina de
//     arriba a la izquierda quede fuera de la ventana;
// y en cada uno comprueba que:
//   - las franjas de arriba y de la izquierda quedan pegadas al borde visible,
//   - la luz de la fila y de la columna cae sobre las del pin bajo el puntero,
//   - un clic sobre una franja no pone el pin que tapa,
//   - el botón de la esquina quita el modo y las franjas vuelven a su sitio.
// Escribe medidas.json y, a deviceScaleFactor 1, capturas en la carpeta dada.
//
// Uso:  node design/cabeceras-matrices/probar_cabeceras.mjs [carpetaCapturas]
//       MODOS=zoom o MODOS=pip para probar solo uno.

import { chromium } from 'playwright';
import { createServer } from 'node:http';
import { readFile, mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const AQUI = path.dirname(fileURLToPath(import.meta.url));
const RAIZ = path.resolve(AQUI, '../..');
const WEB = path.join(RAIZ, process.env.WEB === 'docs' ? 'docs' : 'src');
const SALIDA = path.resolve(process.argv[2] || path.join(AQUI, 'capturas'));
const VENTANA = { width: 1600, height: 1000 };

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

const srv = await servir();
const base = `http://127.0.0.1:${srv.address().port}/index.html`;
const navegador = await chromium.launch();
await mkdir(SALIDA, { recursive: true });
const informe = { ventana: VENTANA, modos: {} };
let fallos = 0;
const comprobar = (r, nombre, ok, detalle) => {
  r.comprobaciones.push({ nombre, ok, ...(detalle ? { detalle } : {}) });
  if (!ok) fallos++;
  console.log(`  ${ok ? '✓' : '✗'} ${nombre}${detalle ? ' — ' + JSON.stringify(detalle) : ''}`);
};

async function abrir(modo) {
  const ctx = await navegador.newContext({ viewport: VENTANA, deviceScaleFactor: 1, serviceWorkers: 'block' });
  await ctx.addInitScript((modo) => {
    try {
      localStorage.clear();
      localStorage.setItem('synthigme-telemetry-enabled', 'false'); localStorage.setItem('synthigme-encender-al-abrir', 'true'); localStorage.setItem('synthigme-invitacion-vista', 'true');
      localStorage.setItem('synthigme-language', 'es');
      localStorage.setItem('synthigme-vista-general', 'mueble');
      localStorage.setItem('synthigme-efectos-forzados', 'quality');
      localStorage.setItem('synthigme-sharp-rasterize-enabled', 'true');
      localStorage.setItem('synthigme-modo-trabajo', modo);
      localStorage.setItem('synthigme-cabeceras-fijas', 'true');
    } catch {}
  }, modo);
  const page = await ctx.newPage();
  const errores = [];
  page.on('pageerror', e => errores.push(e.message));
  await page.goto(base);
  await page.waitForFunction(() => window._synthApp?.largeMatrixAudio && document.querySelectorAll('.panel').length >= 7, null, { timeout: 60000 });
  await page.waitForTimeout(4000);
  await page.evaluate(() => document.querySelectorAll('.toast, .orientation-hint, .splash, #splash').forEach(e => e.remove()));
  return { ctx, page, errores };
}

/** Dónde quedan en pantalla las franjas de un panel, y el recorte visible. */
function medirFranjas(page, panelId) {
  return page.evaluate((panelId) => {
    const panel = document.getElementById(panelId);
    const host = panel.querySelector('.matriz-cabeceras');
    const caja = (sel) => {
      const r = host.querySelector(sel).getBoundingClientRect();
      return { left: r.left, top: r.top, right: r.right, bottom: r.bottom };
    };
    const pip = panel.closest('.pip-viewport');
    const marco = (pip || document.getElementById('viewportOuter')).getBoundingClientRect();
    return {
      fijas: host.classList.contains('is-fijas'),
      recorte: { left: Math.max(0, marco.left), top: Math.max(0, marco.top) },
      panel: (() => { const r = panel.getBoundingClientRect(); return { left: r.left, top: r.top, width: r.width }; })(),
      arriba: caja('.matriz-cabecera--arriba'),
      izquierda: caja('.matriz-cabecera--izquierda'),
      esquina: caja('.matriz-cabecera--esquina'),
      transformArriba: host.querySelector('.matriz-cabecera--arriba').style.transform,
      transformIzquierda: host.querySelector('.matriz-cabecera--izquierda').style.transform
    };
  }, panelId);
}

/** Centro en pantalla de la celda (r, c) de la matriz de un panel. */
function centroCelda(page, panelId, r, c) {
  return page.evaluate(({ panelId, r, c }) => {
    const app = window._synthApp;
    const m = panelId === 'panel-5' ? app.largeMatrixAudio : app.largeMatrixControl;
    const panel = document.getElementById(panelId);
    const caja = panel.getBoundingClientRect();
    const k = caja.width / panel.offsetWidth;
    const celda = m.celdaEnPanel(r, c);
    return { x: caja.left + (celda.x + celda.w / 2) * k, y: caja.top + (celda.y + celda.h / 2) * k };
  }, { panelId, r, c });
}

/** Un pin usable, visible y fuera de las franjas, y lo que muestra la luz al pasar por él. */
async function probarLuz(page, panelId, r, nombreCaptura) {
  const m = await medirFranjas(page, panelId);
  // Un pin visible: el primero, desde la esquina visible, que quede fuera de las franjas
  const pin = await page.evaluate(({ panelId, lim }) => {
    const app = window._synthApp;
    const mat = panelId === 'panel-5' ? app.largeMatrixAudio : app.largeMatrixControl;
    const panel = document.getElementById(panelId);
    const caja = panel.getBoundingClientRect();
    const k = caja.width / panel.offsetWidth;
    for (let r = 0; r < mat.rows; r++) {
      for (let c = 0; c < mat.cols; c++) {
        if (!mat._esUsable(r, c)) continue;
        const cel = mat.celdaEnPanel(r, c);
        const x = caja.left + (cel.x + cel.w / 2) * k;
        const y = caja.top + (cel.y + cel.h / 2) * k;
        if (x > lim.x + 40 && y > lim.y + 40 && x < innerWidth - 20 && y < innerHeight - 20) return { r, c, x, y };
      }
    }
    return null;
  }, { panelId, lim: { x: m.izquierda.right, y: m.arriba.bottom } });
  if (!pin) { comprobar(r, 'hay un pin visible fuera de las franjas', false); return; }
  await page.mouse.move(pin.x, pin.y);
  await page.waitForTimeout(200);
  const luz = await page.evaluate((panelId) => {
    const host = document.getElementById(panelId).querySelector('.matriz-cabeceras');
    const caja = (sel) => { const b = host.querySelector(sel).getBoundingClientRect(); return { left: b.left, right: b.right, top: b.top, bottom: b.bottom }; };
    return { iluminada: host.classList.contains('is-iluminada'), columna: caja('.matriz-cabecera__luz--columna.is-encendida'), fila: caja('.matriz-cabecera__luz--fila.is-encendida'),
      cruzColumna: caja('.matriz-cabeceras__cruz--columna'), cruzFila: caja('.matriz-cabeceras__cruz--fila') };
  }, panelId);
  r.luz = { pin, ...luz };
  comprobar(r, 'la luz se enciende sobre un pin', luz.iluminada);
  comprobar(r, 'la luz de la columna cae en la columna del pin',
    pin.x > luz.columna.left && pin.x < luz.columna.right, { pinX: pin.x, columna: [luz.columna.left, luz.columna.right] });
  comprobar(r, 'la luz de la fila cae en la fila del pin',
    pin.y > luz.fila.top && pin.y < luz.fila.bottom, { pinY: pin.y, fila: [luz.fila.top, luz.fila.bottom] });
  // En ángulo: la columna baja hasta el pin y la fila llega hasta él, sin pasarse
  // (hasta 1 px del panel: la luz sigue las líneas del dibujo, y los pines no están justo en medio)
  const px = m.panel.width / 760;
  // (el paso, de la rejilla: en las cabeceras la luz se abre por niveles)
  const paso = luz.cruzColumna.right - luz.cruzColumna.left;
  comprobar(r, 'la luz llega en ángulo de las cabeceras al pin, sin pasar de él',
    pin.x > luz.cruzColumna.left && pin.x < luz.cruzColumna.right && pin.y > luz.cruzFila.top && pin.y < luz.cruzFila.bottom
    && Math.abs(luz.cruzColumna.bottom - (pin.y + (luz.cruzFila.bottom - luz.cruzFila.top) / 2)) < 1 + px
    && Math.abs(luz.cruzFila.right - (pin.x - paso / 2)) < 1 + px,
    { cruzColumna: luz.cruzColumna, cruzFila: luz.cruzFila });
  await page.screenshot({ path: path.join(SALIDA, `${nombreCaptura}.jpg`), type: 'jpeg', quality: 80 });
  // Fuera de la rejilla, la luz se apaga
  await page.mouse.move(m.izquierda.left + 5, m.arriba.bottom + 200);
  await page.waitForTimeout(150);
  const apagada = await page.evaluate((panelId) => !document.getElementById(panelId).querySelector('.matriz-cabeceras').classList.contains('is-iluminada'), panelId);
  comprobar(r, 'la luz se apaga fuera de la rejilla', apagada);
}

/** Las franjas pegadas al borde visible. */
function comprobarPegadas(r, m, que) {
  comprobar(r, `${que}: la franja de arriba, en el borde de arriba`, Math.abs(m.arriba.top - m.recorte.top) < 1.5,
    { franja: m.arriba.top, borde: m.recorte.top });
  comprobar(r, `${que}: la franja izquierda, en el borde izquierdo`, Math.abs(m.izquierda.left - m.recorte.left) < 1.5,
    { franja: m.izquierda.left, borde: m.recorte.left });
  comprobar(r, `${que}: la esquina, en la esquina visible`,
    Math.abs(m.esquina.left - m.recorte.left) < 1.5 && Math.abs(m.esquina.top - m.recorte.top) < 1.5);
}

/** Un clic sobre la franja de arriba, encima de la rejilla, no pone ningún pin. */
async function probarTapa(page, panelId, r) {
  const m = await medirFranjas(page, panelId);
  const contar = () => page.evaluate((panelId) => {
    const app = window._synthApp;
    const mat = panelId === 'panel-5' ? app.largeMatrixAudio : app.largeMatrixControl;
    return mat.table.querySelectorAll('.pin-btn.active').length;
  }, panelId);
  const antes = await contar();
  const x = Math.min(VENTANA.width - 30, m.izquierda.right + 120);
  const y = (m.arriba.top + m.arriba.bottom) / 2;
  const debajo = await page.evaluate(({ x, y }) => document.elementFromPoint(x, y)?.className || '', { x, y });
  await page.mouse.click(x, y);
  await page.waitForTimeout(200);
  const despues = await contar();
  comprobar(r, 'un clic en la franja no pone el pin que tapa', antes === despues && /matriz-cabecera/.test(String(debajo)),
    { antes, despues, debajo: String(debajo) });
}

/** El botón de la esquina quita el modo y lo vuelve a poner. */
async function probarBoton(page, panelId, r, nombreCaptura) {
  const caja = await page.evaluate((panelId) => {
    const b = document.getElementById(panelId).querySelector('.matriz-cabeceras__boton').getBoundingClientRect();
    return { x: b.left + b.width / 2, y: b.top + b.height / 2, w: b.width };
  }, panelId);
  r.boton = caja;
  await page.mouse.click(caja.x, caja.y);
  await page.waitForTimeout(300);
  const sin = await medirFranjas(page, panelId);
  const guardado = await page.evaluate(() => localStorage.getItem('synthigme-cabeceras-fijas'));
  comprobar(r, 'el botón quita el modo (y se guarda)', !sin.fijas && guardado === 'false', { guardado });
  comprobar(r, 'sin el modo, las franjas vuelven a su sitio', !sin.transformArriba && !sin.transformIzquierda);
  await page.screenshot({ path: path.join(SALIDA, `${nombreCaptura}.jpg`), type: 'jpeg', quality: 80 });
  // Sin el modo, el botón sigue en la esquina visible (Carlos, 13-dic-2026):
  // con la matriz ampliada y desplazada se pone con un clic.
  const caja2 = await page.evaluate((panelId) => {
    const b = document.getElementById(panelId).querySelector('.matriz-cabeceras__boton').getBoundingClientRect();
    return { x: b.left + b.width / 2, y: b.top + b.height / 2, left: b.left, top: b.top };
  }, panelId);
  comprobar(r, 'sin el modo, el botón sigue en la esquina visible',
    Math.abs(caja2.left - caja.x + caja.w / 2) < 1.5 && caja2.left >= sin.recorte.left && caja2.top >= sin.recorte.top,
    { antes: caja, ahora: caja2 });
  await page.mouse.click(caja2.x, caja2.y);
  await page.waitForTimeout(300);
  const otraVez = await medirFranjas(page, panelId);
  comprobar(r, 'el botón lo vuelve a poner, ya ampliada y desplazada', otraVez.fijas);
  comprobarPegadas(r, otraVez, 'puesto con el botón');
  await page.mouse.click(caja2.x, caja2.y);
  await page.waitForTimeout(300);
  // También desde el menú contextual, con el botón derecho en un hueco de la
  // rejilla (en un pin saldría el menú de color).
  const hueco = await page.evaluate((panelId) => {
    const app = window._synthApp;
    const mat = panelId === 'panel-5' ? app.largeMatrixAudio : app.largeMatrixControl;
    const panel = document.getElementById(panelId);
    const caja = panel.getBoundingClientRect();
    const k = caja.width / panel.offsetWidth;
    for (let r = 0; r < mat.rows; r++) {
      for (let c = 0; c < mat.cols; c++) {
        const cel = mat.celdaEnPanel(r, c);
        const x = caja.left + (cel.x + 0.5) * k;
        const y = caja.top + (cel.y + 0.5) * k;
        if (x > 100 && y > 100 && x < innerWidth - 100 && y < innerHeight - 100) return { x, y };
      }
    }
    return null;
  }, panelId);
  await page.mouse.click(hueco.x, hueco.y, { button: 'right' });
  await page.waitForTimeout(300);
  const opcion = page.locator('.pip-context-menu', { hasText: 'Fijar cabeceras de la matriz' });
  const hayOpcion = await opcion.count() > 0;
  comprobar(r, 'el menú contextual ofrece fijar las cabeceras', hayOpcion);
  if (hayOpcion) {
    await page.getByText('Fijar cabeceras de la matriz').click();
    await page.waitForTimeout(300);
  }
  const con = await medirFranjas(page, panelId);
  comprobar(r, 'el menú contextual lo vuelve a poner', con.fijas);
  comprobarPegadas(r, con, 'otra vez con el modo');
}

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
  await page.waitForTimeout(1500);
}

const MODOS = (process.env.MODOS || 'zoom,pip').split(',');

if (MODOS.includes('zoom')) {
  console.log('Modo zoom, matriz 5');
  const r = { comprobaciones: [] };
  const { ctx, page, errores } = await abrir('zoom');
  await page.evaluate(() => window.__synthAnimateToPanel('panel-5', 300));
  await page.waitForTimeout(2000);
  const enSitio = await medirFranjas(page, 'panel-5');
  r.panelEntero = enSitio;
  comprobar(r, 'con el panel entero a la vista, las franjas no se mueven', !enSitio.transformArriba && !enSitio.transformIzquierda,
    { arriba: enSitio.transformArriba, izquierda: enSitio.transformIzquierda });
  const p = await page.evaluate(() => {
    const b = document.getElementById('panel-5').getBoundingClientRect();
    return { x: b.left + b.width * 0.7, y: b.top + b.height * 0.75 };
  });
  await zoomHasta(page, p, 4);
  r.escala = await page.evaluate(() => window.__synthNavState.scale);
  const m = await medirFranjas(page, 'panel-5');
  r.ampliado = m;
  comprobarPegadas(r, m, '×4');
  await page.screenshot({ path: path.join(SALIDA, 'zoom-1-matriz5-x4.jpg'), type: 'jpeg', quality: 80 });
  // Arrastrar la vista: las franjas la siguen
  await page.mouse.move(800, 600);
  await page.mouse.down();
  await page.mouse.move(700, 500, { steps: 8 });
  await page.mouse.up();
  await page.waitForTimeout(300);
  const tras = await medirFranjas(page, 'panel-5');
  r.trasArrastre = tras;
  comprobarPegadas(r, tras, 'tras arrastrar');
  await probarLuz(page, 'panel-5', r, 'zoom-2-luz');
  await probarTapa(page, 'panel-5', r);
  await probarBoton(page, 'panel-5', r, 'zoom-3-sin-modo');
  // De vuelta a la vista general: las franjas a su sitio
  await page.evaluate(() => window.__synthAnimateToPanel(null, 300));
  await page.waitForTimeout(1500);
  const general = await medirFranjas(page, 'panel-5');
  comprobar(r, 'en la vista general, las franjas en su sitio', !general.transformArriba && !general.transformIzquierda,
    { arriba: general.transformArriba });
  await page.screenshot({ path: path.join(SALIDA, 'zoom-4-general.jpg'), type: 'jpeg', quality: 80 });
  comprobar(r, 'sin errores en la página', errores.length === 0, errores.length ? errores : undefined);
  informe.modos.zoom = r;
  await ctx.close();
}

if (MODOS.includes('pip')) {
  console.log('Modo PiP, matriz 6');
  const r = { comprobaciones: [] };
  const { ctx, page, errores } = await abrir('pip');
  // Una PiP a ×3 (2280 px de panel), corrida a la izquierda y arriba
  await page.evaluate(async () => {
    const m = await import('./assets/js/ui/pipManager.js');
    m.openPip('panel-6', { x: -900, y: -700, width: 2300, height: 2330, scale: 3 });
  });
  await page.waitForTimeout(2500);
  r.pip = await page.evaluate(() => window.__synthPipDebug.list());
  const m = await medirFranjas(page, 'panel-6');
  r.ampliada = m;
  comprobarPegadas(r, m, 'PiP ×3');
  await page.screenshot({ path: path.join(SALIDA, 'pip-1-matriz6-x3.jpg'), type: 'jpeg', quality: 80 });
  // Mover la PiP con el teclado (flechas con la PiP enfocada)
  await page.evaluate(() => { window.__synthPipDebug.focus('panel-6'); window.__synthPanFocusedPip(-1, -1); });
  await page.waitForTimeout(300);
  const movida = await medirFranjas(page, 'panel-6');
  comprobar(r, 'la PiP ha quedado corrida, con su esquina fuera de la ventana', movida.panel.left < -100 && movida.panel.top < -100, movida.panel);
  r.movida = movida;
  comprobarPegadas(r, movida, 'tras mover la PiP');
  await probarLuz(page, 'panel-6', r, 'pip-2-luz');
  await probarTapa(page, 'panel-6', r);
  await probarBoton(page, 'panel-6', r, 'pip-3-sin-modo');
  comprobar(r, 'sin errores en la página', errores.length === 0, errores.length ? errores : undefined);
  informe.modos.pip = r;
  await ctx.close();
}

informe.fallos = fallos;
await writeFile(path.join(AQUI, 'medidas.json'), JSON.stringify(informe, null, 2) + '\n');
await navegador.close();
srv.close();
console.log(fallos ? `${fallos} comprobaciones fallidas` : 'Todo bien');
process.exitCode = fallos ? 1 : 0;
