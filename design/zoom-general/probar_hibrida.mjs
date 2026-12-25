#!/usr/bin/env node
// La vista híbrida (ui/vistaHibrida.js; ESTUDIO.md, «Estudio de la híbrida») en un
// Chromium como el móvil apaisado (764×268, dpr 3, táctil), con dedos de verdad:
//   - al arrancar: las siete texturas y los fondos en el lienzo, nada vivo;
//   - durante un pellizco y un arrastre: nada vivo, ninguna instantánea nueva y
//     ninguna textura subida (la regla);
//   - al parar de cerca: vivos solo los paneles que se ven, y las piezas;
//   - un mando movido y, en el acto, un gesto: su panel sigue vivo; después, su textura;
//   - al volver lejos: otra vez solo el lienzo;
//   - de cerca, el lienzo de debajo enseña lo mismo que lo vivo (cuánto difieren);
//   - con el contexto perdido, lo de antes; al recuperarlo, la híbrida;
//   - el modo Ventanas, sin lienzo WebGL a la vista; y ?hibrida=0, lo de antes.
// Guarda capturas en capturas/hibrida-*.jpg. No es un test; sirve src/ (WEB=docs, lo compilado).
// Uso:  node design/zoom-general/probar_hibrida.mjs
import { chromium } from 'playwright';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const WEB = path.join(RAIZ, process.env.WEB || 'src');
const CAPTURAS = path.join(RAIZ, 'design/zoom-general/capturas');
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
const navegador = await chromium.launch();
let fallos = 0;
const ok = (cond, msg) => { console.log(`${cond ? 'bien' : 'MAL '}  ${msg}`); if (!cond) fallos++; };

async function abrir({ modo = 'zoom', busqueda = '' } = {}) {
  const ctx = await navegador.newContext({
    viewport: { width: 764, height: 268 }, deviceScaleFactor: 3, hasTouch: true, isMobile: true, serviceWorkers: 'block'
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

const dedos = (cdp, tipo, pts) => cdp.send('Input.dispatchTouchEvent', { type: tipo, touchPoints: pts.map((p, id) => ({ ...p, id })) });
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

// ── Modo zoom, con WebGL ──
{
  const { ctx, page, errores, cdp } = await abrir();
  ok(await quieta(page), 'al arrancar: fondos y siete texturas al día');
  await espera(800);
  let e = await estado(page);
  ok(e.lienzo && !e.vivos.length && !e.piezas, `lejos: solo el lienzo (vivos: ${e.vivos.join(' ') || 'ninguno'})`);
  ok(e.perspectiva && !e.imagen, 'lejos: en perspectiva, y sin los lienzos 2D de antes');
  const lejosGL = await page.screenshot({ caret: 'initial', type: 'png' });
  await page.screenshot({ caret: 'initial', path: path.join(CAPTURAS, 'hibrida-1-lejos.jpg'), type: 'jpeg', quality: 85 });
  // Pellizco: cruza el aplanado, desde la vista de abrir (con todo a la vista) hasta unas tres veces la del encaje. Con los dedos puestos, solo el lienzo y nada gordo
  let t0 = await sinFotos(page);
  const centro = await page.evaluate(() => { const r = document.getElementById('panel-3').getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; });
  const en = await gesto(cdp, pellizco(centro.x, centro.y, 100), pellizco(centro.x, centro.y, 600), { pasos: 60, mirar: () => estado(page) });
  ok(en.v.moviendo && !en.vivos.length && !en.piezas, `a mitad del pellizco (×${en.veces.toFixed(2)}): solo el lienzo`);
  await page.screenshot({ caret: 'initial', path: path.join(CAPTURAS, 'hibrida-2-moviendo.jpg'), type: 'jpeg', quality: 85 });
  await espera(600);
  e = await estado(page);
  ok(e.v.moviendo && !e.vivos.length, 'con los dedos quietos pero puestos: sigue en el lienzo');
  let g = await gordo(page, t0);
  ok(!g.length, `durante el gesto, nada gordo (${g.join(', ') || 'ni instantáneas ni texturas'})`);
  await dedos(cdp, 'touchEnd', []);
  await espera(1200);
  e = await estado(page);
  ok(e.vivos.includes('panel-3') && e.vivos.length < 7 && e.piezas && !e.perspectiva, `parado de cerca (×${e.veces.toFixed(2)}): vivos ${e.vivos.join(' ')}, con sus piezas`);
  await page.screenshot({ caret: 'initial', path: path.join(CAPTURAS, 'hibrida-3-de-cerca.jpg'), type: 'jpeg', quality: 85 });
  // El lienzo de debajo enseña lo mismo que lo vivo: sin saltos al pasar de uno a otro
  const vivo = await page.screenshot({ caret: 'initial', type: 'png' });
  await page.evaluate(() => { document.getElementById('viewportInner').style.visibility = 'hidden'; });
  await espera(300);
  const debajo = await page.screenshot({ caret: 'initial', type: 'png' });
  await page.screenshot({ caret: 'initial', path: path.join(CAPTURAS, 'hibrida-3-debajo.jpg'), type: 'jpeg', quality: 85 });
  await page.evaluate(() => { document.getElementById('viewportInner').style.visibility = ''; });
  const d = await diferencia(page, vivo, debajo);
  ok(d > 0 && d < 8, `el lienzo de debajo, como lo vivo (diferencia media ${d.toFixed(1)} de 255)`);
  ok(await quieta(page), 'de cerca, todas las texturas al día');

  // Un arrastre: lo vivo, en pausa; y lo que se ve con el dedo quieto es lo mismo que al parar
  const antesDeArrastrar = (await estado(page)).vivos;
  const arr = await gesto(cdp, [{ x: 420, y: 12 }], [{ x: 360, y: 12 }], { pasos: 20, mirar: () => estado(page) });
  ok(arr.v.moviendo && !arr.vivos.length && arr.enPausa.join() === antesDeArrastrar.join() && !arr.piezas, `arrastrando: en pausa ${arr.enPausa.join(' ')}`);
  await espera(200);
  const conElDedo = await page.screenshot({ caret: 'initial', type: 'png' });
  await dedos(cdp, 'touchEnd', []);
  await espera(1200);
  e = await estado(page);
  ok(!e.v.moviendo && e.vivos.includes('panel-3') && e.piezas, `y al soltar vuelve: ${e.vivos.join(' ')}`);
  const dArrastre = await diferencia(page, conElDedo, await page.screenshot({ caret: 'initial', type: 'png' }));
  ok(dArrastre > 0 && dArrastre < 8, `lo mismo arrastrando que parado (diferencia media ${dArrastre.toFixed(1)} de 255)`);

  // Un dedo en un mando encendido no es un movimiento
  const mando = await page.evaluate(() => { const r = [...document.querySelectorAll('#panel-3 .knob')].map(k => k.getBoundingClientRect()).find(r => r.left > 60 && r.right < 700 && r.top > 40 && r.bottom < 200); return r && { x: r.left + r.width / 2, y: r.top + r.height / 2 }; });
  ok(!!mando, 'hay un mando a la vista');
  if (mando) {
    // Las capturas de antes esconden el cursor de texto de los deslizadores del panel 7, y eso lo ensucia
    await espera(1500);
    await quieta(page);
    t0 = await sinFotos(page);
    await dedos(cdp, 'touchStart', [mando]);
    await espera(60);
    await dedos(cdp, 'touchEnd', []);
    await espera(80);
    await gesto(cdp, [mando], [{ x: mando.x, y: mando.y - 60 }], { pasos: 15 });
    e = await estado(page);
    ok(!e.v.moviendo && e.vivos.includes('panel-3'), 'girando un mando: la vista no se mueve y sigue viva');
    await dedos(cdp, 'touchEnd', []);
    e = await estado(page);
    const sucio = e.v.alDia < 11;
    ok(sucio, `el mando ensucia la textura de su panel (${e.v.alDia} de 11 al día)`);
    // Y en el acto, un arrastre: el panel 3 no puede enseñar la textura vieja. Su trozo puede haber
    // empezado ya (TROZO_MS después de soltar); lo que no puede es seguir con los dedos puestos
    await page.evaluate(() => window.addEventListener('touchstart', () => { window.__toque = performance.now(); }, { capture: true, once: true }));
    const vacio = { x: 380, y: 8 };
    const otro = await gesto(cdp, pellizco(380, 130, 200), pellizco(380, 130, 260), { pasos: 20, mirar: () => estado(page) });
    // Con la máquina cargada, entre soltar y tocar pasan más de TROZO_MS y el trozo ya está rehecho:
    // entonces lo que toca es que se esconda, como los demás
    const alDia = otro.v.alDia === 11;
    ok(otro.v.moviendo && otro.vivos.join() === (alDia ? '' : 'panel-3'),
      `gesto en el acto: su panel ${alDia ? 'se esconde, con la textura ya rehecha' : 'sigue vivo'} (${otro.vivos.join(' ') || 'ninguno'})`);
    void vacio;
    g = await gordo(page, await page.evaluate(() => window.__toque));
    await dedos(cdp, 'touchEnd', []);
    ok(!g.length, `y sin rehacer nada mientras tanto (${g.join(', ') || 'nada'})`);
    ok(await quieta(page), 'al rato de parar, su textura nueva');
    g = await gordo(page, t0);
    ok(g.filter(x => x.startsWith('foto')).every(x => x === 'foto panel-3'), `solo se rehace la suya (${g.join(', ')})`);
  }

  // Alejar del todo
  await page.evaluate(() => window.__synthAnimateToPanel(null, 500));
  await espera(250);
  e = await estado(page);
  ok(e.v.moviendo && !e.vivos.length, 'alejando: solo el lienzo');
  await espera(1800);
  e = await estado(page);
  ok(!e.vivos.length && !e.piezas && e.perspectiva, `otra vez lejos (×${e.veces.toFixed(2)}): solo el lienzo, en perspectiva`);

  // Sin tocar nada, no se trabaja
  t0 = await sinFotos(page);
  await espera(3000);
  g = await gordo(page, t0);
  ok(!g.length, `tres segundos quieto: ni una instantánea (${g.join(', ') || 'nada'})`);

  // Contexto perdido y recuperado
  await page.evaluate(() => { const l = document.getElementById('vistaHibrida'); window.__ext = (l.getContext('webgl2') || l.getContext('webgl')).getExtension('WEBGL_lose_context'); window.__ext.loseContext(); });
  await espera(3000);
  e = await estado(page);
  ok(!e.lienzo && e.imagen && !e.v.activa, 'contexto perdido: lo de antes (lienzos 2D)');
  await page.evaluate(() => window.__ext.restoreContext());
  await espera(500);
  ok(await quieta(page), 'contexto recuperado: texturas nuevas');
  e = await estado(page);
  ok(e.lienzo && !e.imagen && !e.vivos.length, 'y otra vez la híbrida');
  const otraVez = await page.screenshot({ caret: 'initial', type: 'png' });
  ok(await diferencia(page, lejosGL, otraVez) < 1.5, 'que se ve como al principio');

  // Modo Ventanas sin recargar, y vuelta
  await page.evaluate(() => { localStorage.setItem('synthigme-modo-trabajo', 'pip'); document.dispatchEvent(new CustomEvent('synth:modoTrabajoChange', { detail: { modo: 'pip' } })); });
  await espera(4000);
  e = await estado(page);
  ok(!e.lienzo && e.piezas && e.vivos.join() === 'panel-1,panel-2,panel-3,panel-4', `modo Ventanas: sin WebGL a la vista, el armario vivo y el pupitre en su lienzo (${e.vivos.join(' ')})`);
  await page.evaluate(() => { localStorage.setItem('synthigme-modo-trabajo', 'zoom'); document.dispatchEvent(new CustomEvent('synth:modoTrabajoChange', { detail: { modo: 'zoom' } })); });
  ok(await quieta(page), 'y de vuelta al modo zoom');
  ok(!errores.length, `sin errores${errores.length ? `: ${errores.join(' | ')}` : ''}`);
  await ctx.close();
}

// ── Sin la híbrida ──
{
  const { ctx, page, errores } = await abrir({ busqueda: '?hibrida=0' });
  await page.waitForFunction(() => document.querySelectorAll('#viewportInner > .panel.en-lienzo').length === 7, null, { timeout: 30000 }).catch(() => {});
  const e = await estado(page);
  ok(!e.lienzo && e.imagen && !e.vivos.length, '?hibrida=0: lo de antes');
  ok(!errores.length, `sin errores${errores.length ? `: ${errores.join(' | ')}` : ''}`);
  await ctx.close();
}

await navegador.close();
srv.close();
console.log(fallos ? `\n${fallos} comprobaciones MAL` : '\nTodo bien');
process.exit(fallos ? 1 : 0);
