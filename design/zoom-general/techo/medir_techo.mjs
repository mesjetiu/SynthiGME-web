#!/usr/bin/env node
// Las dos páginas de prueba de techo (src/pruebas/techo/), en Chromium como un
// móvil apaisado (800×360, dpr 3, táctil): que montan sin errores, que el
// encuadre de partida es el de la aplicación, que el pellizco amplía hasta ×6
// y no más, que al soltar se afina (imágenes del tamaño que toca) y que la
// prueba automática acaba y deja sus números. Guarda capturas en capturas/.
//
// Ojo: esta máquina no tiene tarjeta gráfica (Chromium pinta por software, y
// WebGL también): los fps de aquí no dicen nada del móvil. Sirve para saber
// que las páginas hacen lo que dicen; el veredicto lo da el móvil.
//
// Uso:  node design/zoom-general/techo/medir_techo.mjs
//       WEB=docs …   las páginas ya compiladas
//       URL=https://…/pruebas/techo/ …   las publicadas
//       CDP=http://127.0.0.1:9222 …   en un navegador de verdad (el Chrome del
//         móvil por adb forward): no emula nada y usa su pantalla
import { chromium } from 'playwright';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..');
const WEB = path.join(RAIZ, process.env.WEB || 'src');
const CAPTURAS = path.join(RAIZ, 'design/zoom-general/capturas');
const PAGINAS = (process.env.PAGINAS || 'html.html,webgl.html').split(',');
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webp': 'image/webp' };

let base = process.env.URL;
let srv = null;
if (!base) {
  srv = createServer(async (req, res) => {
    const url = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    let cuerpo;
    try { cuerpo = await readFile(path.join(WEB, url)); } catch { res.writeHead(404).end(); return; }
    res.writeHead(200, { 'Content-Type': MIME[path.extname(url)] || 'application/octet-stream' });
    res.end(cuerpo);
  });
  await new Promise(r => srv.listen(0, '127.0.0.1', r));
  base = `http://127.0.0.1:${srv.address().port}/pruebas/techo/`;
}

const remoto = process.env.CDP;
const navegador = remoto ? await chromium.connectOverCDP(remoto) : await chromium.launch();
let fallos = 0;
const ok = (cond, msg) => { console.log(`${cond ? 'bien' : 'MAL '}  ${msg}`); if (!cond) fallos++; };

for (const pagina of PAGINAS) {
  const nombre = pagina.replace(/\.html.*$/, '');
  console.log(`\n── ${pagina} ──`);
  const ctx = remoto ? navegador.contexts()[0] : await navegador.newContext({
    viewport: { width: 800, height: 360 }, deviceScaleFactor: 3, hasTouch: true, isMobile: true, serviceWorkers: 'block'
  });
  const page = await ctx.newPage();
  const errores = [];
  page.on('pageerror', e => errores.push(e.message));
  page.on('console', m => { if (m.type() === 'error') errores.push(m.text()); });
  await page.goto(new URL(pagina, base).href);
  await page.waitForFunction(() => document.body.classList.contains('listo'), null, { timeout: 30000 });
  await page.waitForFunction(() => !window.__techo.ocupado && window.__techo.estado.periodo > 0, null, { timeout: 15000 });
  const estado = () => page.evaluate(() => ({ ...window.__techo.estado, niveles: window.__techo.niveles }));
  const cdp = await ctx.newCDPSession(page);
  // Dos dedos de verdad (touchStart / touchMove / touchEnd), a 60 por segundo: se separan o se
  // juntan en horizontal alrededor del punto, hasta multiplicar su distancia por `factor`
  const pellizco = async (x, y, factor, ms = 700) => {
    const d0 = factor >= 1 ? 120 : Math.min(600, 120 / factor);
    const d1 = d0 * factor;
    const dedos = (d) => [{ x: x - d / 2, y, id: 0 }, { x: x + d / 2, y, id: 1 }];
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: dedos(d0) });
    const pasos = Math.round(ms / 16.7);
    const t0 = Date.now();
    for (let i = 1; i <= pasos; i++) {
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: dedos(d0 * Math.pow(d1 / d0, i / pasos)) });
      const espera = t0 + i * 16.7 - Date.now();
      if (espera > 0) await new Promise(r => setTimeout(r, espera));
    }
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  };
  const reposo = () => page.waitForFunction(() => !window.__techo.ocupado, null, { timeout: 15000 }).then(() => page.waitForTimeout(400));

  let e = await estado();
  const { w, h } = e.vista;
  const escena = await page.evaluate(() => ({ ancho: window.__techo.escena.ancho, alto: window.__techo.escena.alto }));
  const encaje = Math.min(w * 0.95 / escena.ancho, h * 0.95 / escena.alto);
  ok(Math.abs(e.s - encaje) < 1e-6 && Math.abs(e.relativa - 1) < 1e-6, `arranca con todo a la vista (escala ${e.s.toFixed(4)}, como la aplicación: 95 % de ${w}×${h})`);
  ok(Math.abs(e.x - (w - escena.ancho * e.s) / 2) < 0.01 && Math.abs(e.y - (h - escena.alto * e.s) / 2) < 0.01, 'y centrado');
  ok(Object.values(e.niveles).every(n => n === 0), 'con todo a la vista, las imágenes pequeñas');
  await page.screenshot({ path: path.join(CAPTURAS, `techo-${nombre}-1-encaje.jpg`), type: 'jpeg', quality: 88 });

  // Pellizco de verdad sobre el panel 3 (arriba, a la derecha del centro)
  await pellizco(w * 0.5, h * 0.3, 3);
  await reposo();
  e = await estado();
  ok(e.relativa > 2.5 && e.relativa <= 6.0001, `un pellizco amplía (×${e.relativa.toFixed(2)})`);
  ok(Object.values(e.niveles).some(n => n > 0), `al soltar se afina (niveles ${JSON.stringify(e.niveles)})`);
  const gesto = await page.evaluate(() => window.__techo.ultimo);
  ok(gesto && gesto.tipo === 'dedos' && gesto.n > 5, `el gesto deja su resumen (${gesto ? `${Math.round(gesto.fps)} fps, peor ${Math.round(gesto.peor)} ms, ${gesto.n} fotogramas` : 'nada'})`);
  await pellizco(w * 0.5, h * 0.3, 4);
  await reposo();
  e = await estado();
  ok(Math.abs(e.relativa - 6) < 1e-6, `el tope es ×6 (×${e.relativa.toFixed(2)})`);
  await page.screenshot({ path: path.join(CAPTURAS, `techo-${nombre}-2-x6.jpg`), type: 'jpeg', quality: 88 });

  // Arrastre con un dedo
  const antes = e;
  await cdp.send('Input.synthesizeScrollGesture', { x: w / 2, y: h / 2, xDistance: -150, yDistance: -60, speed: 600, gestureSourceType: 'touch' });
  await reposo();
  e = await estado();
  ok(Math.abs(e.x - antes.x) > 100 && Math.abs(e.s - antes.s) < 1e-9, `un dedo arrastra (${Math.round(e.x - antes.x)}, ${Math.round(e.y - antes.y)} px)`);

  // Alejar del todo: vuelve al encuadre de partida y a las imágenes pequeñas
  for (let i = 0; i < 5; i++) {
    await pellizco(w / 2, h / 2, 0.2);
    await reposo();
    e = await estado();
    if (e.relativa < 1.0001) break;
  }
  ok(Math.abs(e.relativa - 1) < 1e-6 && Object.values(e.niveles).every(n => n === 0),
    `al alejar del todo, el encuadre de partida y las imágenes pequeñas (×${e.relativa.toFixed(3)}, niveles ${Object.values(e.niveles).join('')})`);

  // La prueba automática
  await page.evaluate(() => window.__techo.auto());
  await reposo();
  const auto = await page.evaluate(() => window.__techo.historia[0]);
  ok(auto && auto.tipo === 'auto' && auto.tramos.length === 6, 'la prueba automática hace sus seis tramos');
  // En el pupitre, de cerca (para ver la perspectiva y la nitidez)
  await pellizco(w * 0.3, h * 0.75, 4);
  await reposo();
  await page.screenshot({ path: path.join(CAPTURAS, `techo-${nombre}-3-pupitre.jpg`), type: 'jpeg', quality: 88 });
  console.log(await page.evaluate(() => window.__techo.texto()));
  ok(errores.length === 0, `sin errores de la página${errores.length ? `: ${errores.join(' | ')}` : ''}`);
  await page.close();
  if (!remoto) await ctx.close();
}

if (remoto) await navegador.close(); else await navegador.close();
srv?.close();
console.log(fallos ? `\n${fallos} fallo(s)` : '\ntodo bien');
process.exit(fallos ? 1 : 0);
