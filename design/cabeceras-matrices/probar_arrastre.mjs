#!/usr/bin/env node
// Las cabeceras fijas con la vista en movimiento (modo zoom; ESTUDIO.md de esta carpeta). Al
// arrastrar no se ve el panel sino su textura (ui/vistaHibrida.js). Comprueba, en las dos matrices
// y en pantalla táctil, que con el dedo puesto se ve lo mismo que al soltar:
//   1. con el modo puesto, las cabeceras pegadas al borde;
//   2. después de cambiar el panel estando ampliado (su textura se rehace entonces), ni una
//      franja de más;
//   3. con el modo quitado, ninguna.
// Sale con 1 si algo falla.  Uso:  node design/cabeceras-matrices/probar_arrastre.mjs [carpeta]
//   RAIZ_WEB=… otra versión de la web | VECES=3 ampliación | con carpeta, deja ahí las capturas
import { chromium } from 'playwright';
import { createServer } from 'node:http';
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const WEB = process.env.RAIZ_WEB || path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../src');
const VECES = Number(process.env.VECES || 5);
const SALIDA = process.argv[2];
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.json': 'application/json', '.woff2': 'font/woff2', '.wasm': 'application/wasm' };
const srv = createServer(async (req, res) => {
  const url = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  const fich = path.join(WEB, url === '/' ? 'index.html' : url);
  try {
    const cuerpo = await readFile(fich);
    res.writeHead(200, { 'Content-Type': MIME[path.extname(fich)] || 'application/octet-stream' });
    res.end(cuerpo);
  } catch { res.writeHead(404).end(); }
});
await new Promise(r => srv.listen(0, '127.0.0.1', r));
if (SALIDA) await mkdir(SALIDA, { recursive: true });
const espera = (ms) => new Promise(r => setTimeout(r, ms));
let mal = 0;
const ok = (bien, que) => { if (!bien) mal++; console.log(`${bien ? 'bien ' : 'MAL  '} ${que}`); };

const navegador = await chromium.launch();
const [ANCHO, ALTO] = [1280, 800];
const ctx = await navegador.newContext({ viewport: { width: ANCHO, height: ALTO }, deviceScaleFactor: 1, hasTouch: true, isMobile: true, serviceWorkers: 'block' });
await ctx.addInitScript(() => {
  localStorage.setItem('synthigme-efectos-forzados', 'quality');
  localStorage.setItem('synthigme-telemetry-enabled', 'false'); localStorage.setItem('synthigme-encender-al-abrir', 'true'); localStorage.setItem('synthigme-invitacion-vista', 'true');
  localStorage.setItem('synthigme-language', 'es');
  localStorage.setItem('synthigme-modo-trabajo', 'zoom');
  localStorage.setItem('synthigme-cabeceras-fijas', 'true');
});
const page = await ctx.newPage();
const errores = [];
page.on('pageerror', e => errores.push(e.message));
await page.goto(`http://127.0.0.1:${srv.address().port}/index.html`);
await page.waitForFunction(() => document.querySelectorAll('.panel').length >= 7 && window.__synthVistaHibrida, null, { timeout: 60000 });
await page.evaluate(() => document.querySelectorAll('.toast, .orientation-hint, .splash, #splash').forEach(e => e.remove()));
const cdp = await ctx.newCDPSession(page);
const quieta = () => page.waitForFunction(() => {
  const e = window.__synthVistaHibrida.estado();
  return !e.moviendo && !e.enseñando && e.fondosListos && e.alDia === 11 && !e.borradores && !e.haciendose.length;
}, null, { timeout: 60000 });
const dedos = (tipo, pts) => cdp.send('Input.dispatchTouchEvent', { type: tipo, touchPoints: pts.map((p, id) => ({ ...p, id })) });
/** Arrastra y se queda con el dedo puesto. */
async function arrastrar(de, a, pasos = 15) {
  await dedos('touchStart', de);
  for (let i = 1; i <= pasos; i++) {
    await dedos('touchMove', de.map((p, j) => ({ x: p.x + (a[j].x - p.x) * i / pasos, y: p.y + (a[j].y - p.y) * i / pasos })));
    await espera(16);
  }
  await espera(150);
}
/** Cuántos píxeles cambian mucho entre dos capturas, por zona: franjas, y el resto. */
const comparar = (a, b, zona) => page.evaluate(async ([x, y, z]) => {
  const datos = async (b64) => {
    const img = new Image(); img.src = `data:image/png;base64,${b64}`; await img.decode();
    const c = document.createElement('canvas'); c.width = img.width; c.height = img.height;
    const cx = c.getContext('2d'); cx.drawImage(img, 0, 0); return cx.getImageData(z.x, z.y, z.w, z.h).data;
  };
  const [p, q] = [await datos(x), await datos(y)];
  // De cada casilla de 8×8 px, su media: la textura es algo más blanda que lo vivo, y eso no cuenta
  const L = 8;
  const media = (d, x0, y0) => { let s = 0; for (let j = 0; j < L; j++) for (let i = 0; i < L; i++) { const k = ((y0 + j) * z.w + x0 + i) * 4; s += d[k] + d[k + 1] + d[k + 2]; } return s / (L * L * 3); };
  let distintas = 0, todas = 0;
  for (let j = 0; j + L <= z.h; j += L) for (let i = 0; i + L <= z.w; i += L) { todas++; if (Math.abs(media(p, i, j) - media(q, i, j)) > 25) distintas++; }
  return 100 * distintas / todas;
}, [a.toString('base64'), b.toString('base64'), zona]);

// Por debajo de los botones de arriba a la derecha, que no son de la vista
const VENTANA = { x: 0, y: 0, w: ANCHO - 120, h: ALTO };
async function prueba(id, que) {
  await quieta();
  await arrastrar([{ x: 700, y: 560 }], [{ x: 560, y: 440 }]);
  const moviendo = await page.screenshot();
  const enMarcha = await page.evaluate((p) => window.__synthVistaHibrida.estado().moviendo && !window.__synthVistaHibrida.estado().vivos.includes(p), id);
  await dedos('touchEnd', []);
  await quieta();
  await espera(300);
  const parada = await page.screenshot();
  const d = await comparar(moviendo, parada, VENTANA);
  ok(enMarcha && d < 1, `${id}, ${que}: con el dedo puesto, lo mismo que al soltar (${d.toFixed(1)} % distinto)`);
  if (SALIDA) {
    const n = `${id}-${que.replace(/[^a-zñáéíóú]+/gi, '-')}`;
    await writeFile(path.join(SALIDA, `${n}-moviendo.png`), moviendo);
    await writeFile(path.join(SALIDA, `${n}-parada.png`), parada);
  }
  // Y de vuelta, que la siguiente empiece en el mismo sitio
  await arrastrar([{ x: 560, y: 440 }], [{ x: 700, y: 560 }]);
  await dedos('touchEnd', []);
}
async function pulsarBoton(id) {
  await quieta();
  const b = await page.evaluate((p) => { const r = document.querySelector(`#${p} .matriz-cabeceras__boton`).getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; }, id);
  const puestas = () => page.evaluate((p) => document.querySelector(`#${p} .matriz-cabeceras`).classList.contains('is-fijas'), id);
  const antes = await puestas();
  await dedos('touchStart', [b]);
  await espera(60);
  await dedos('touchEnd', []);
  await espera(300);
  ok(await puestas() !== antes, `${id}: el botón ${antes ? 'quita' : 'pone'} el modo`);
}
for (const id of ['panel-5', 'panel-6']) {
  await page.evaluate(() => window.__synthAnimateToPanel(null, 0));
  await espera(800);
  await quieta();
  await page.evaluate((p) => window.__synthAnimateToPanel(p, 0), id);
  await espera(800);
  // Desde el panel entero, un pellizco; y se corre para que su esquina quede fuera
  const abre = (d) => [{ x: 640 - d, y: 400 }, { x: 640 + d, y: 400 }];
  const antes = await page.evaluate(() => window.__synthNavState.scale / window.__synthNavState.escalaDeAjuste());
  await arrastrar(abre(100), abre(100 * Math.max(1.1, VECES / antes)), 25);
  await dedos('touchEnd', []);
  await quieta();
  const caja = await page.evaluate((p) => { const r = document.getElementById(p).getBoundingClientRect(); return { x: r.left, y: r.top, w: r.width }; }, id);
  console.log(`${id}: de ${caja.w.toFixed(0)} px, con la esquina en ${caja.x.toFixed(0)},${caja.y.toFixed(0)}`);
  await prueba(id, 'con cabeceras');
  // Un cambio en el panel, como poner un pin: la textura se rehace estando ampliado
  await page.evaluate((p) => { const b = document.querySelector(`#${p} .matrix-pines, #${p} svg, #${p} canvas`) || document.getElementById(p).firstElementChild; b.setAttribute('data-prueba', String(Math.random())); }, id);
  await espera(300);
  await prueba(id, 'tras cambiar algo ampliado');
  await pulsarBoton(id);
  await espera(300);
  await prueba(id, 'quitadas');
  await pulsarBoton(id);
  await espera(300);
}
ok(!errores.length, `sin errores (${errores.join(' | ') || 'ninguno'})`);
console.log(mal ? `\n${mal} MAL` : '\nTodo bien');
await navegador.close();
srv.close();
process.exit(mal ? 1 : 0);
