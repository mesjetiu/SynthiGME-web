#!/usr/bin/env node
// La luz de la fila y la columna encendidas ha de multiplicar los pines, no velarlos: que ningún punto
// se aclare (el negro, negro) y que se vea igual quieta (el panel), en marcha (el lienzo) y al soltar.
// La vista se mueve con el dedo y vuelve al mismo sitio sin levantarlo: las capturas casan punto a punto.
//
// Uso:  node design/cabeceras-matrices/color_luz.mjs carpetaDeCapturas
//   VISTA=zoom|pip  PANEL=5|6  FIJAS=0  MEDIDA=1000x700  VECES=1.6  NITIDEZ=2  PUERTO=9773
//   SIN_MEZCLA=1  como antes de que la luz llegara a los pines con las cabeceras fijas: tiene que fallar
import { chromium } from 'playwright';
import { createServer } from 'node:http';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const SRC = path.join(process.env.RAIZ || path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..'), 'src');
const { VISTA = 'zoom', PANEL = '5', FIJAS = '1', MEDIDA = '1000x700', VECES = '1.6', NITIDEZ = '2' } = process.env;
const [ANCHO, ALTO] = MEDIDA.split('x').map(Number);
const SALIDA = path.resolve(process.argv[2] || 'capturas');
const ID = `panel-${PANEL}`, NOMBRE = [VISTA, `P${PANEL}`, FIJAS === '1' ? 'fijas' : 'sueltas', ...(process.env.SIN_MEZCLA ? ['antes'] : [])].join('-');
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png',
  '.jpg': 'image/jpeg', '.webp': 'image/webp', '.json': 'application/json', '.woff2': 'font/woff2', '.wasm': 'application/wasm' };
const srv = createServer(async (req, res) => {
  const url = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  try {
    let cuerpo = await readFile(path.join(SRC, url === '/' ? 'index.html' : url));
    if (process.env.SIN_MEZCLA && url.endsWith('/main.css')) cuerpo = cuerpo.toString().replace(/\.matriz-cabeceras\.is-fijas \{\s*z-index: auto;\s*\}/, '').replace(/\.matriz-cabeceras\.is-fijas > \* \{\s*z-index: 3;\s*\}/, '');
    res.writeHead(200, { 'Content-Type': url === '/' ? 'text/html' : MIME[path.extname(url)] || 'application/octet-stream' });
    res.end(cuerpo);
  } catch { res.writeHead(404).end(); }
});
await new Promise((r) => srv.listen(Number(process.env.PUERTO || 9773), '127.0.0.1', r));
await mkdir(SALIDA, { recursive: true });
const espera = (ms) => new Promise((r) => setTimeout(r, ms));
const nav = await chromium.launch({ args: ['--ignore-gpu-blocklist', '--enable-gpu-rasterization', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--mute-audio'] });
const ctx = await nav.newContext({ viewport: { width: ANCHO, height: ALTO }, deviceScaleFactor: Number(NITIDEZ), hasTouch: true, isMobile: true, serviceWorkers: 'block', reducedMotion: VISTA === 'pip' ? 'reduce' : 'no-preference' });
await ctx.addInitScript((fijas) => {
  for (const [k, v] of Object.entries({ 'telemetry-enabled': 'false', 'encender-al-abrir': 'true', 'invitacion-vista': 'true', language: 'es', 'efectos-forzados': 'quality' })) localStorage.setItem(`synthigme-${k}`, v);
  window.__fijas = fijas;
}, FIJAS === '1');
const page = await ctx.newPage();
await page.goto(`http://127.0.0.1:${srv.address().port}/`);
await page.waitForFunction(() => window._synthApp?.largeMatrixAudio && document.querySelectorAll('.panel').length >= 7 && window.__synthVistaHibrida, null, { timeout: 90000 });
const cdp = await ctx.newCDPSession(page);
const dedos = (type, pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map((p, id) => ({ ...p, id })) });
const estado = () => page.evaluate(() => { const e = window.__synthVistaHibrida.estado(); return { moviendo: e.moviendo, quieta: !e.moviendo && !e.enseñando && e.fondosListos && !e.borradores && !e.haciendose.length }; });
const sinMenu = () => page.evaluate(() => document.querySelectorAll('.pip-context-menu, .context-menu').forEach((e) => e.remove()));
const quieta = async () => { for (let i = 0; i < 360 && !(await estado()).quieta; i++) await espera(250); await espera(900); };
/** Un sitio de la chapa de la PiP por donde cogerla: donde hay un pin o un mando, manda él; y junto al borde, se estira. */
const agarre = () => page.evaluate((id) => {
  const panel = document.getElementById(id), v = panel.closest('.pip-content').getBoundingClientRect();
  let mejor = null;
  for (let y = 40; y < innerHeight - 40; y += 6) for (let x = 40; x < innerWidth - 40; x += 6) {
    if (x < v.x + 40 || x > v.right - 40 || y < v.y + 40 || y > v.bottom - 40) continue;
    const el = document.elementFromPoint(x, y);
    if (!el || !panel.contains(el) || el.closest('.pin-btn, button, .knob, input, .panel-note, .voltmeter, [data-prevent-pan="true"]')) continue;
    const lejos = Math.hypot(x - innerWidth / 2, y - innerHeight / 2);
    if (!mejor || lejos < mejor.lejos) mejor = { x, y, lejos };
  }
  if (!mejor) throw new Error('no hay chapa por donde coger la PiP');
  return mejor;
}, ID);
/** La PiP como la deja quien la agranda: del tamaño de su panel, y se mueve entera; por dentro no se desplaza (pipManager.js). */
const abrirPip = () => page.evaluate(({ id, s }) => {
  const p = document.getElementById(id), [w, h] = [p.offsetWidth * s, p.offsetHeight * s];
  window.__synthPipDebug.open(id, { x: innerWidth / 2 - w / 2, y: innerHeight / 2 - h / 2, width: w, height: h, scale: s });
}, { id: ID, s: Number(VECES) });
const sitio = () => page.evaluate((id) => { const r = document.getElementById(id).getBoundingClientRect(); return { x: r.x, y: r.y, k: r.width / 760 }; }, ID);

await quieta();
await page.evaluate(() => document.querySelectorAll('.toast, .orientation-hint, .splash, #splash').forEach((e) => e.remove()));
// Quién lleva la luz de este panel, y unos pines de colores en la fila y la columna que se encienden
const [COL, FILA] = [26, 21];
await page.evaluate(async ({ id, panel, COL, FILA }) => {
  const m = await import('/assets/js/ui/cabecerasMatriz.js');
  m.setCabecerasFijas(window.__fijas);
  const f = m.CabecerasMatriz.prototype.fijar;
  m.CabecerasMatriz.prototype.fijar = function () { if (this.panel.id === id) window.__cab = this; };
  m.apagarFilasYColumnas();
  m.CabecerasMatriz.prototype.fijar = f;
  window.__mat = window._synthApp[panel === '5' ? 'largeMatrixAudio' : 'largeMatrixControl'];
  ['WHITE', 'GREEN', 'RED', 'BLUE', 'YELLOW', 'GREY'].forEach((c, i) => { window.__mat.ponerPin(FILA, COL - 9 + i * 3, c); window.__mat.ponerPin(FILA - 9 + i * 3, COL, c); });
}, { id: ID, panel: PANEL, COL, FILA });
if (VISTA === 'pip') {
  await abrirPip();
  await espera(2500);
} else {
  // Recién abierta puede estar moviéndose sola: hasta que el panel esté centrado y quieto
  for (let i = 0, bien = false; !bien; i++) {
    if (i > 6) throw new Error('no se llega al panel');
    await page.evaluate((id) => window.__synthAnimateToPanel(id, 0), ID);
    await espera(1500);
    await quieta();
    const mira = () => page.evaluate((id) => { const r = document.getElementById(id).getBoundingClientRect(); return [r.x + r.width / 2 - innerWidth / 2, r.width]; }, ID);
    const a = await mira();
    await espera(400);
    const b = await mira();
    bien = Math.abs(b[0]) < 60 && Math.abs(a[1] - b[1]) < 0.5;
  }
  const falta = Math.max(1.05, Number(VECES) / (await sitio()).k);
  const abre = (d) => [{ x: ANCHO / 2 - d, y: ALTO / 2 }, { x: ANCHO / 2 + d, y: ALTO / 2 }];
  await dedos('touchStart', abre(40));
  for (let i = 1; i <= 20; i++) { await dedos('touchMove', abre(40 * (1 + (falta - 1) * i / 20))); await espera(16); }
  await dedos('touchEnd', []);
}
await quieta();

const fotos = {};
const foto = async (n) => { fotos[n] = await page.screenshot(); await writeFile(path.join(SALIDA, `${NOMBRE}-${n}.png`), fotos[n]); };
const fallos = [];
const bien = (que, ok, detalle) => { if (!ok) fallos.push(que); console.log(`${ok ? 'BIEN' : 'MAL '} ${NOMBRE}: ${que}  (${detalle})`); };
let s;
for (const luz of ['sin', 'con']) {
  await page.evaluate(({ si, COL, FILA }) => window.__cab.fijar(si ? { columnas: COL, filas: FILA } : { columnas: null, filas: null }), { si: luz === 'con', COL, FILA });
  await quieta();
  await sinMenu();
  s = await sitio();
  await foto(`${luz}-quieta`);
  const { x, y } = VISTA === 'pip' ? await agarre() : { x: ANCHO * 0.7, y: ALTO * 0.75 };
  const pasos = [...Array(12).keys()].map((i) => i + 1);
  // Lejos enseguida, o con la máquina cargada parece un dedo apoyado y sale el menú
  dedos('touchStart', [{ x, y }]);
  dedos('touchMove', [{ x: x - 40, y: y - 30 }]);
  let lejos = 0;
  for (const i of [...pasos, ...pasos.slice(0, -1).reverse(), 0]) { await dedos('touchMove', [{ x: x - i * 5, y: y - i * 4 }]); await espera(20); if (i === 12) { const a = await sitio(); lejos = Math.hypot(a.x - s.x, a.y - s.y); } }
  bien(`${luz} luz, la vista se mueve`, lejos > 30, `${lejos.toFixed(0)} px`);
  // El umbral del arrastre puede comerse unos px: se corrigen con el dedo puesto
  for (let v = 0, dx = 0, dy = 0; v < 4; v++) {
    await espera(150);
    const a = await sitio();
    if (Math.hypot(a.x - s.x, a.y - s.y) < 0.05) break;
    dx += s.x - a.x; dy += s.y - a.y;
    await dedos('touchMove', [{ x: x + dx, y: y + dy }]);
  }
  await espera(300);
  await sinMenu();
  const a = await sitio();
  bien(`${luz} luz, en marcha y en el mismo sitio`, (VISTA === 'pip' || (await estado()).moviendo) && Math.hypot(a.x - s.x, a.y - s.y) < 0.6, `a ${(a.x - s.x).toFixed(2)}, ${(a.y - s.y).toFixed(2)} px; moviendo: ${(await estado()).moviendo}`);
  await foto(`${luz}-marcha`);
  await dedos('touchEnd', []);
  await quieta();
  const b = await sitio();
  if (Math.hypot(b.x - s.x, b.y - s.y) > 0.6) console.log(`   ojo: al soltar se ha ido a ${(b.x - s.x).toFixed(1)}, ${(b.y - s.y).toFixed(1)}`);
  await foto(`${luz}-soltar`);
}
// Las celdas de la fila y la columna que se ven, fuera de las franjas (px de la captura)
const celdas = await page.evaluate(({ s, n, COL, FILA, ANCHO, ALTO }) => {
  const r = [], g = window.__cab, { esquina } = g.geo;
  const tope = { x: esquina.w + g.tx + 6, y: esquina.h + g.ty + 6 };
  const mira = (f, c) => {
    const q = window.__mat.celdaEnPanel(f, c);
    if (!q || q.x < tope.x || q.y < tope.y) return;
    const [x, y, w, h] = [s.x + q.x * s.k, s.y + q.y * s.k, q.w * s.k, q.h * s.k];
    if (x < 40 || y < 40 || x + w > ANCHO - 70 || y + h > ALTO - 60) return;
    r.push({ f, c, x: x * n, y: y * n, w: w * n, h: h * n, pin: window.__mat.getPinElement(f, c)?.classList.contains('active') || false });
  };
  for (let c = 0; c < 67; c++) if (c !== COL) mira(FILA, c);
  for (let f = 0; f < 63; f++) if (f !== FILA) mira(f, COL);
  return r;
}, { s, n: Number(NITIDEZ), COL, FILA, ANCHO, ALTO });
// De cada celda, el color medio del centro, y cuánto se aclara el punto que más
const medidas = await page.evaluate(async ({ fotos, celdas }) => {
  const datos = {};
  for (const [n, b64] of Object.entries(fotos)) {
    const im = await createImageBitmap(await (await fetch(`data:image/png;base64,${b64}`)).blob());
    const l = new OffscreenCanvas(im.width, im.height).getContext('2d');
    l.drawImage(im, 0, 0);
    datos[n] = l.getImageData(0, 0, im.width, im.height);
  }
  const punto = (d, x, y) => { const i = (Math.round(y) * d.width + Math.round(x)) * 4; return [d.data[i], d.data[i + 1], d.data[i + 2]]; };
  const centro = (d, q) => { const t = [0, 0, 0]; let n = 0; for (let y = -2; y <= 2; y++) for (let x = -2; x <= 2; x++) { punto(d, q.x + q.w / 2 + x, q.y + q.h / 2 + y).forEach((v, i) => { t[i] += v; }); n++; } return t.map((v) => v / n); };
  // Solo donde es liso: al encenderse, el navegador vuelve a dibujar el panel y los bordes caen en otro punto
  const liso = (d, x, y) => { for (let i = 0, a = punto(d, x, y); i < 9; i++) if (Math.abs(punto(d, x + i % 3 - 1, y + Math.floor(i / 3) - 1)[1] - a[1]) > 4) return false; return true; };
  return celdas.map((q) => {
    const aclara = {};
    for (const m of ['quieta', 'marcha', 'soltar']) {
      let peor = -255;
      for (let y = 2; y < q.h - 2; y++) for (let x = 2; x < q.w - 2; x++) { if (!liso(datos[`sin-${m}`], q.x + x, q.y + y)) continue; const a = punto(datos[`sin-${m}`], q.x + x, q.y + y), b = punto(datos[`con-${m}`], q.x + x, q.y + y); for (let i = 0; i < 3; i++) peor = Math.max(peor, b[i] - a[i]); }
      aclara[m] = peor;
    }
    return { ...q, aclara, color: Object.fromEntries(Object.entries(datos).map(([n, d]) => [n, centro(d, q)])) };
  });
}, { fotos: Object.fromEntries(Object.entries(fotos).map(([n, b]) => [n, b.toString('base64')])), celdas });

const lejos = (a, b) => Math.max(...a.map((v, i) => Math.abs(v - b[i])));
const rgb = (c) => c.map((v) => Math.round(v)).join(',');
console.log(`${NOMBRE}: a ×${s.k.toFixed(2)}, ${medidas.length} celdas a la vista, ${medidas.filter((m) => m.pin).length} con pin`);
bien('hay celdas que mirar', medidas.length > 10, medidas.length);
const oscura = medidas.filter((m) => !m.pin).sort((a, b) => a.color['sin-quieta'][0] - b.color['sin-quieta'][0])[0];
if (oscura) console.log(`   un negro: sin luz ${rgb(oscura.color['sin-quieta'])}; con luz, quieta ${rgb(oscura.color['con-quieta'])}, en marcha ${rgb(oscura.color['con-marcha'])}, al soltar ${rgb(oscura.color['con-soltar'])}`);
for (const m of medidas.filter((q) => q.pin)) console.log(`   pin ${m.f},${m.c}: sin luz ${rgb(m.color['sin-quieta'])}; con luz, quieta ${rgb(m.color['con-quieta'])}, en marcha ${rgb(m.color['con-marcha'])}`);
for (const m of ['quieta', 'marcha', 'soltar']) { const p = Math.max(...medidas.map((q) => q.aclara[m])); bien(`${m}: la luz no aclara ningún punto`, p <= 6, `el que más, ${p} de 255`); }
for (const [a, b] of [['quieta', 'marcha'], ['marcha', 'soltar']]) {
  // Lo que ya cambia sin luz (la textura y el panel no se dibujan igual) no es de la luz
  const d = medidas.map((q) => lejos(q.color[`con-${a}`], q.color[`con-${b}`]) - lejos(q.color[`sin-${a}`], q.color[`sin-${b}`]));
  bien(`de ${a} a ${b}, el mismo color`, Math.max(...d) <= 6, `la que más, ${Math.max(...d).toFixed(1)} de 255 sobre lo que cambia sin luz`);
}
console.log(fallos.length ? `FALLOS (${fallos.length}): ${fallos.join(' | ')}` : `TODO BIEN ${NOMBRE}`);
await nav.close();
srv.close();
process.exit(fallos.length ? 1 : 0);
