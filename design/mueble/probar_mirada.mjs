#!/usr/bin/env node
// La perspectiva del pupitre, desde donde se mira (module_research/mueble/estudio.md, «Desde donde se
// mira»), en un Chromium como el móvil apaisado (764×324, dpr 3, táctil), con dedos de verdad:
//   - en el centro, el punto de fuga está en el centro;
//   - al arrastrar, lo pintado fuga hacia el centro de la ventana en cada fotograma, sin nada gordo;
//   - al parar, las cajas que reciben los toques están donde se ven los paneles;
//   - un panel del pupitre que va vivo mientras tanto casa con el lienzo, también al aplanarse;
//   - lo que cuesta en la página: el fotograma y la parada.
// Con CAPTURAS=<carpeta> guarda las imágenes. No es un test; sirve src/ (WEB=docs, lo compilado).
// Uso:  node design/mueble/probar_mirada.mjs
import { chromium } from 'playwright';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const WEB = path.join(RAIZ, process.env.WEB || 'src');
const CAPTURAS = process.env.CAPTURAS || '';
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.json': 'application/json', '.woff2': 'font/woff2',
  '.ttf': 'font/ttf', '.otf': 'font/otf', '.webmanifest': 'application/manifest+json', '.wasm': 'application/wasm' };
const srv = createServer(async (req, res) => {
  const url = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  const fich = path.join(WEB, url === '/' ? 'index.html' : url);
  let cuerpo;
  try { cuerpo = await readFile(fich); } catch { res.writeHead(404).end(); return; }
  res.writeHead(200, { 'Content-Type': MIME[path.extname(fich)] || 'application/octet-stream' });
  res.end(cuerpo);
});
await new Promise(r => srv.listen(0, '127.0.0.1', r));
const INCLINACION = JSON.parse(await readFile(path.join(RAIZ, 'design/mueble/proporciones.json'), 'utf8')).inclinacion.porDefecto;
const navegador = await chromium.launch();
let fallos = 0;
const ok = (cond, msg) => { console.log(`${cond ? 'bien' : 'MAL '}  ${msg}`); if (!cond) fallos++; };

async function abrir({ modo = 'zoom', busqueda = '' } = {}) {
  const ctx = await navegador.newContext({
    viewport: { width: 764, height: 324 }, deviceScaleFactor: 3, hasTouch: true, isMobile: true, serviceWorkers: 'block'
  });
  await ctx.addInitScript((m) => {
    // Chromium tiene aquí un ratón parado en la esquina, que un móvil no tiene: el mando que le
    // pase por debajo sacaría su cartelito y apagaría el que se acaba de encender
    for (const t of ['pointerover', 'pointerenter', 'pointermove', 'mouseover', 'mouseenter', 'mousemove']) {
      window.addEventListener(t, e => { if (e.pointerType !== 'touch' && !e.clientX && !e.clientY) e.stopImmediatePropagation(); }, true);
    }
    localStorage.clear();
    localStorage.setItem('synthigme-telemetry-enabled', 'false'); localStorage.setItem('synthigme-encender-al-abrir', 'true'); localStorage.setItem('synthigme-invitacion-vista', 'true');
    localStorage.setItem('synthigme-language', 'es');
    localStorage.setItem('synthigme-modo-trabajo', m);
    // Lo gordo, apuntado con su momento: instantáneas (se serializa un panel) y texturas
    window.__gordo = [];
    const orig = XMLSerializer.prototype.serializeToString;
    XMLSerializer.prototype.serializeToString = function (n) {
      const p = n.querySelector?.('.panel');
      if (p) window.__gordo.push({ que: `foto ${p.id}`, t: performance.now() });
      return orig.call(this, n);
    };
    for (const C of [WebGLRenderingContext, WebGL2RenderingContext]) {
      const sube = C.prototype.texImage2D;
      C.prototype.texImage2D = function (...a) { window.__gordo.push({ que: 'textura', t: performance.now() }); return sube.apply(this, a); };
    }
  }, modo);
  const page = await ctx.newPage();
  const errores = [];
  page.on('pageerror', e => errores.push(e.message));
  // Ruido de este navegador: sin service worker, sin MIDI y algún recurso opcional
  page.on('console', m => { if (m.type() === 'error' && !/ServiceWorker|MIDIAccess|Failed to load resource/.test(m.text())) errores.push(m.text()); });
  await page.goto(`http://127.0.0.1:${srv.address().port}/index.html${busqueda}`);
  await page.waitForFunction(() => document.querySelectorAll('.panel').length >= 7, null, { timeout: 30000 });
  await page.evaluate(() => document.querySelectorAll('.toast, .orientation-hint, .splash, #splash').forEach(e => e.remove()));
  return { ctx, page, errores, cdp: await ctx.newCDPSession(page) };
}
const IDS = ['panel-1', 'panel-2', 'panel-3', 'panel-4', 'panel-5', 'panel-6', 'panel-output'];
const estado = (page) => page.evaluate((ids) => {
  const inner = document.getElementById('viewportInner');
  const l = document.getElementById('vistaHibrida');
  return {
    lienzo: !!l && getComputedStyle(l).display !== 'none',
    vivos: ids.filter(id => document.getElementById(id).parentElement === inner && !document.getElementById(id).matches('.en-lienzo, .en-pausa')),
    enPausa: ids.filter(id => document.getElementById(id).classList.contains('en-pausa')),
    piezas: !inner.classList.contains('solo-lienzo'),
    perspectiva: document.body.classList.contains('mueble-en-perspectiva'),
    imagen: document.body.classList.contains('mueble-en-imagen'),
    veces: window.__synthNavState.scale / window.__synthNavState.escalaDeAjuste(),
    v: window.__synthVistaHibrida?.estado()
  };
}, IDS);
const quieta = (page) => page.waitForFunction(() => {
  const e = window.__synthVistaHibrida?.estado();
  return e && !e.moviendo && !e.enseñando && e.fondosListos && e.alDia === 11 && !e.borradores;
}, null, { timeout: 40000 }).then(() => true, () => false);
/** El reloj, cuando no hay ninguna foto a medias: la de las agujas se hace sola cada 10 s y, si
 *  cae justo antes del gesto, no es suya. */
const sinFotos = (page) => page.waitForFunction(() => !window.__synthVistaHibrida.estado().haciendose.length && performance.now(), null, { timeout: 40000 }).then(h => h.jsonValue());
const gordo = (page, desde) => page.evaluate((d) => window.__gordo.filter(g => g.t >= d).map(g => g.que), desde);
const ahora = (page) => page.evaluate(() => performance.now());
const espera = (ms) => new Promise(r => setTimeout(r, ms));

/** Con `cuando` (ms de Date.now()), el toque lleva esa hora, la del dedo: sin ella, la pone el
 *  navegador al recibirlo, y cada envío espera a que la página haya atendido el anterior. */
const dedos = (cdp, tipo, pts, cuando) => cdp.send('Input.dispatchTouchEvent', {
  type: tipo, touchPoints: pts.map((p, id) => ({ ...p, id })), ...(cuando ? { timestamp: cuando / 1000 } : {})
});
/** Un pellizco (o un arrastre, con un dedo) dejando los dedos puestos; `mirar` se llama a mitad. */
async function gesto(cdp, de, a, { pasos = 40, mirar = null } = {}) {
  await dedos(cdp, 'touchStart', de);
  let visto = null;
  for (let i = 1; i <= pasos; i++) {
    await dedos(cdp, 'touchMove', de.map((p, j) => ({ x: p.x + (a[j].x - p.x) * i / pasos, y: p.y + (a[j].y - p.y) * i / pasos })));
    if (mirar && i === Math.round(pasos / 2)) visto = await mirar();
    await espera(16);
  }
  return visto;
}
const pellizco = (x, y, d) => [{ x: x - d / 2, y }, { x: x + d / 2, y }];
/** Cuánto difieren dos capturas (media por canal, de 0 a 255), descodificadas en la página. */
const diferencia = (page, a, b) => page.evaluate(async ([x, y]) => {
  const datos = async (b64) => {
    const img = new Image(); img.src = `data:image/png;base64,${b64}`; await img.decode();
    const c = document.createElement('canvas'); c.width = img.width; c.height = img.height;
    const cx = c.getContext('2d'); cx.drawImage(img, 0, 0); return cx.getImageData(0, 0, c.width, c.height).data;
  };
  const [p, q] = [await datos(x), await datos(y)];
  let s = 0;
  for (let i = 0; i < p.length; i += 4) s += Math.abs(p[i] - q[i]) + Math.abs(p[i + 1] - q[i + 1]) + Math.abs(p[i + 2] - q[i + 2]);
  return s / (p.length / 4) / 3;
}, [a.toString('base64'), b.toString('base64')]);

const captura = async (page, nombre) => { if (CAPTURAS) await page.screenshot({ caret: 'initial', path: path.join(CAPTURAS, `${nombre}.jpg`), type: 'jpeg', quality: 88 }); };
/** Cada panel del pupitre: su caja en la página y la que debe tener según la geometría, mirado desde el centro de la ventana. */
const cajas = (page) => page.evaluate(async () => {
  const { geometriaVista } = await import('./assets/js/utils/muebleState.js');
  const { cajaProyectada } = await import('./assets/js/utils/muebleGeometry.js');
  const { scale: s, offsetX: x, offsetY: y } = window.__synthViewTransform;
  const ancho = document.getElementById('viewportOuter').clientWidth;
  const { g } = geometriaVista({ mira: (ancho / 2 - x) / s });
  const fuera = [];
  for (const id of ['panel-5', 'panel-6', 'panel-output']) {
    const r = document.getElementById(id).getBoundingClientRect();
    const c = cajaProyectada(g, g.huecos[id]);
    fuera.push(Math.max(Math.abs(r.left - (x + c.x * s)), Math.abs(r.right - (x + (c.x + c.ancho) * s)), Math.abs(r.bottom - (y + (c.y + c.alto) * s))));
  }
  return { peor: Math.max(...fuera), mira: geometriaVista().g.origen.x, debe: (ancho / 2 - x) / s, incl: geometriaVista().g.inclinacion, centro: g.margenX + g.ancho / 2, s };
});

{
  const { ctx, page, errores, cdp } = await abrir();
  ok(await quieta(page), 'al arrancar, quieta y con sus texturas');
  await espera(500);
  let c = await cajas(page);
  ok(Math.abs(c.mira - c.centro) < 5 && c.peor < 0.6, `en el centro: fuga al centro (${c.mira.toFixed(0)} de ${c.centro.toFixed(0)}), cajas a ${c.peor.toFixed(2)} px`);
  await captura(page, '1-centro');
  // Se abre con todo a la vista; los gestos de aquí están pensados para la del encaje, más cerca
  await page.evaluate(() => { const n = window.__synthNavState; while (n.scale < n.escalaDeAjuste()) document.dispatchEvent(new CustomEvent('synth:zoomIn')); });
  await espera(800); await quieta(page);

  for (const [nombre, dx] of [['izquierda', 260], ['derecha', -420]]) {
    const t0 = await sinFotos(page);
    const x = dx > 0 ? 200 : 600;
    const mitad = await gesto(cdp, [{ x, y: 20 }], [{ x: x + dx, y: 20 }], { pasos: 30, mirar: () => cajas(page) });
    ok(Math.abs(mitad.mira - mitad.debe) < 1, `a mitad del arrastre, se mira desde el centro de la ventana (${mitad.mira.toFixed(0)} y ${mitad.debe.toFixed(0)})`);
    const g = await gordo(page, t0);
    ok(!g.length, `y sin nada gordo (${g.join(', ') || 'nada'})`);
    await dedos(cdp, 'touchEnd', []);
    await espera(900);
    c = await cajas(page);
    ok((c.mira < c.centro) === (dx > 0) && Math.abs(c.mira - c.centro) > 400, `${nombre}: el punto de vista se ha ido ${(c.mira - c.centro).toFixed(0)} px`);
    ok(c.peor < 0.6, `${nombre}: las cajas que reciben los toques, donde se ven los paneles (a ${c.peor.toFixed(2)} px)`);
    await captura(page, `2-${nombre}`);
  }

  // De cerca, un cambio que no se sabe dónde ha sido (algo que se quita) y, en el acto, alejar: el
  // panel 5 va vivo y entero por todo el paso a la perspectiva, y tiene que casar con el lienzo
  await page.evaluate(() => window.__synthAnimateToPanel('panel-5', 300));
  await espera(1500);
  await page.evaluate(() => {
    const d = document.createElement('div'); d.id = 'prueba-mirada'; d.style.cssText = 'position:absolute;width:1px;height:1px';
    document.querySelector('#panel-5 .matrix, #panel-5 > *').appendChild(d);
  });
  await espera(2000); await quieta(page);
  await page.evaluate(() => document.getElementById('prueba-mirada').remove());
  // Hasta poco menos que la vista de abrir: más lejos (ya se puede, hasta ver el pie) el margen
  // para moverlo se cierra y el mueble acaba centrado, que aquí no es lo que se mira
  const cerca = (await estado(page)).veces;
  await gesto(cdp, pellizco(300, 160, 560), pellizco(560, 160, 560 * 0.92 / cerca), { pasos: 40 });
  await espera(700);
  const e = await estado(page);
  c = await cajas(page);
  ok(e.vivos.includes('panel-5') && e.v.moviendo && c.incl === INCLINACION && Math.abs(c.mira - c.centro) > 200,
    `alejando con el panel 5 vivo (×${e.veces.toFixed(2)}, ${c.incl}°, a ${(c.mira - c.centro).toFixed(0)} px del centro)`);
  const suya = await page.evaluate(async () => {
    const { geometriaVista } = await import('./assets/js/utils/muebleState.js');
    const { cajaProyectada } = await import('./assets/js/utils/muebleGeometry.js');
    const { scale: s, offsetX: x, offsetY: y } = window.__synthViewTransform;
    const { g } = geometriaVista();
    const r = document.getElementById('panel-5').getBoundingClientRect();
    const k = cajaProyectada(g, g.huecos['panel-5']);
    return Math.max(Math.abs(r.left - (x + k.x * s)), Math.abs(r.right - (x + (k.x + k.ancho) * s)), Math.abs(r.bottom - (y + (k.y + k.alto) * s)));
  });
  ok(suya < 0.6, `y está donde lo pinta el lienzo (a ${suya.toFixed(2)} px)`);
  const conEl = await page.screenshot({ type: 'png', caret: 'initial' });
  await captura(page, '3-vivo');
  await page.evaluate(() => { document.getElementById('viewportInner').style.visibility = 'hidden'; });
  await espera(200);
  const d = await diferencia(page, conEl, await page.screenshot({ type: 'png', caret: 'initial' }));
  await captura(page, '3-lienzo');
  await page.evaluate(() => { document.getElementById('viewportInner').style.visibility = ''; });
  ok(d > 0 && d < 4, `y se ve igual (diferencia media ${d.toFixed(2)} de 255)`);
  await dedos(cdp, 'touchEnd', []);
  await espera(1500); await quieta(page);
  c = await cajas(page);
  const sueltos = await page.evaluate(() => ['panel-5', 'panel-6', 'panel-output'].filter(id => document.getElementById(id).style.transform));
  ok(!sueltos.length && c.peor < 0.6, `al parar, la postura la lleva la hoja (${sueltos.join(' ') || 'ninguno suelto'}; cajas a ${c.peor.toFixed(2)} px)`);

  // La vista óptima: la de abrir, y a la que se vuelve con el doble toque estando ampliado, se haya
  // ampliado con otro doble toque o con un pellizco
  const transformada = () => page.evaluate(() => ({ ...window.__synthViewTransform }));
  // Un dedo que toca dos veces en 150 ms. Aquí la tarjeta es la CPU (SwiftShader) y, tras cada
  // toque, la página tarda ~250 ms en pintar: sin la hora del dedo, el segundo toque salía a más
  // de 300 ms del primero y no era doble toque (en el móvil, con tarjeta, no pasa). Y, tras el
  // primero, la página se queda ocupada 350 ms, como un móvil lento: el segundo toque se atiende
  // tarde, y el doble toque tiene que contar por la hora del dedo, no por la de atenderlo
  const dobleToque = async (p) => {
    const t = Date.now();
    for (const [tipo, ms] of [['touchStart', 0], ['touchEnd', 30], ['touchStart', 120], ['touchEnd', 150]]) {
      await espera(Math.max(0, t + ms - Date.now()));
      await dedos(cdp, tipo, tipo === 'touchStart' ? [p] : [], t + ms);
      if (ms === 30) await page.evaluate(() => setTimeout(() => { const fin = performance.now() + 350; while (performance.now() < fin); }));
    }
    await espera(1500); await quieta(page);
  };
  /** Un punto de la ventana sobre el fondo de un panel, sin mandos debajo ni al lado: un dedo no es
   *  un punto, y Chrome da el toque al mando que caiga cerca (el botón de las cabeceras de las
   *  matrices, de 14 px, se llevaba así el doble toque tras el pellizco, y lo encendía y apagaba).
   *  Y nada de matrices: el primer toque pone un pin, y el segundo cae en el pin. */
  const fondo = () => page.evaluate(() => {
    const NO = '.matrix, .matriz-cabeceras, .knob, .knob-wrap, button, input, select, textarea, a, .synth-toggle, .slider, .switch, .toggle, .fader, .output-channel__slider, .output-channel__switch, .output-fader, .pin-btn, .matrix-cell, [role="button"], [role="slider"], [draggable="true"], [data-prevent-pan="true"], .joystick-pad, .joystick-handle, .panel7-joystick-pad';
    const R = 24;
    const libre = (x, y) => {
      for (let dy = -R; dy <= R; dy += 4) for (let dx = -R; dx <= R; dx += 4) {
        const e = document.elementFromPoint(x + dx, y + dy);
        if (!e?.closest('.panel') || e.closest(NO)) return false;
      }
      return true;
    };
    for (let y = 60; y < innerHeight - 20; y += 6) for (let x = 120; x < innerWidth - 120; x += 6) if (libre(x, y)) return { x, y };
    return null;
  });
  await page.evaluate(() => document.dispatchEvent(new CustomEvent('synth:zoomReset')));
  await espera(800); await quieta(page);
  const alAbrir = await transformada();
  const misma = (v) => Math.max(Math.abs(v.scale - alAbrir.scale) * 4000, Math.abs(v.offsetX - alAbrir.offsetX), Math.abs(v.offsetY - alAbrir.offsetY));
  for (const como of ['doble toque', 'pellizco']) {
    if (como === 'pellizco') {
      await gesto(cdp, pellizco(380, 160, 100), pellizco(300, 160, 300), { pasos: 20 });
      await dedos(cdp, 'touchEnd', []); await espera(1200); await quieta(page);
    } else await dobleToque(await fondo());
    const cerca = (await estado(page)).veces;
    await dobleToque(await fondo());
    const v = await transformada(), f = await cajas(page);
    ok(cerca > 1.3 && misma(v) < 0.5 && f.incl === INCLINACION,
      `ampliado con ${como} (×${cerca.toFixed(2)}), el doble toque vuelve a la vista de abrir (a ${misma(v).toFixed(2)} px, ${f.incl.toFixed(0)}°)`);
  }

  // Lo que cuesta en la página, con la CPU frenada (la tarjeta, aquí, la imita la CPU: no cuenta)
  await page.evaluate(() => window.__synthAnimateToPanel(null, 300));
  await espera(1500); await quieta(page);
  await cdp.send('Performance.enable');
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
  const cuentas = async () => Object.fromEntries((await cdp.send('Performance.getMetrics')).metrics.map(m => [m.name, m.value]));
  const QUE = ['ScriptDuration', 'RecalcStyleDuration', 'LayoutDuration'];
  const gastado = (x, y) => QUE.map(q => `${q.replace('Duration', '')} ${((y[q] - x[q]) * 1000).toFixed(1)}`).join(', ');
  for (const dx of [150, -150, 150, -150, 150]) {
    const m0 = await cuentas();
    await gesto(cdp, [{ x: 380, y: 20 }], [{ x: 380 + dx, y: 20 }], { pasos: 30 });
    const m1 = await cuentas();
    await dedos(cdp, 'touchEnd', []);
    await espera(900);
    const m2 = await cuentas();
    console.log(`      CPU ×4, ms en la página: el arrastre entero: ${gastado(m0, m1)} · la parada: ${gastado(m1, m2)}`);
  }
  ok(!errores.length, `sin errores${errores.length ? `: ${errores.join(' | ')}` : ''}`);
  await ctx.close();
}
await navegador.close();
srv.close();
console.log(fallos ? `\n${fallos} comprobaciones MAL` : '\nTodo bien');
process.exit(fallos ? 1 : 0);
