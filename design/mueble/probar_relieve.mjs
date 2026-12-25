#!/usr/bin/env node
// Los mandos del panel 7 en relieve (module_research/mueble/estudio.md, «El panel 7 en relieve»), con un
// navegador de verdad, como el móvil apaisado y como un ordenador:
//   - cada mando en relieve está donde la web pone el suyo, y son tantos como hay;
//   - en perspectiva salen, y enseñan su valor;
//   - justo antes de quedar plano la imagen ya es la del panel plano: no hay salto;
//   - un deslizador recién movido y, en el acto, alejar: el panel nunca va vivo con el pupitre inclinado;
//   - con el panel en su ventana no se pintan, y al volver, sí;
//   - se pierde el contexto WebGL y, al recuperarlo, vuelven igual;
//   - lo que cuesta un fotograma, con ellos y sin ellos (aquí, por software).
// Con CAPTURAS=<carpeta> guarda las imágenes. No es un test; sirve src/ (WEB=docs, lo compilado; ahí
// lo de los sitios se salta).
// Uso:  node design/mueble/probar_relieve.mjs
import { chromium } from 'playwright';
import { createServer } from 'node:http';
import { mkdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const WEB = path.join(RAIZ, process.env.WEB || 'src');
const DE_SRC = !process.env.WEB || process.env.WEB === 'src';
const CAPTURAS = process.env.CAPTURAS || '';
if (CAPTURAS) await mkdir(CAPTURAS, { recursive: true });
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.json': 'application/json', '.woff2': 'font/woff2', '.wasm': 'application/wasm' };
const srv = createServer(async (req, res) => {
  const url = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  const fich = path.join(WEB, url === '/' ? 'index.html' : url);
  let cuerpo;
  try { cuerpo = await readFile(fich); } catch { res.writeHead(404).end(); return; }
  res.writeHead(200, { 'Content-Type': MIME[path.extname(fich)] || 'application/octet-stream' }).end(cuerpo);
});
await new Promise(r => srv.listen(0, '127.0.0.1', r));

let fallos = 0;
const ok = (cond, msg) => { console.log(`${cond ? 'bien' : 'MAL '}  ${msg}`); if (!cond) fallos++; };
const espera = (ms) => new Promise(r => setTimeout(r, ms));
const navegador = await chromium.launch();
const VENTANAS = [
  { nombre: 'movil', viewport: { width: 764, height: 324 }, deviceScaleFactor: 3, hasTouch: true, isMobile: true },
  { nombre: 'ordenador', viewport: { width: 1900, height: 1010 }, deviceScaleFactor: 2 }
];

/** Cuántos píxeles de dos capturas se diferencian en más de 10 (de 255), y en cuánto el que más. */
const diferencia = (page, a, b) => page.evaluate(async ([x, y]) => {
  const leer = async (b64) => {
    const img = new Image();
    img.src = `data:image/png;base64,${b64}`;
    await img.decode();
    const c = document.createElement('canvas');
    c.width = img.naturalWidth; c.height = img.naturalHeight;
    const cx = c.getContext('2d');
    cx.drawImage(img, 0, 0);
    return cx.getImageData(0, 0, c.width, c.height).data;
  };
  const [p, q] = [await leer(x), await leer(y)];
  let n = 0;
  let mayor = 0;
  for (let i = 0; i < p.length; i += 4) {
    const d = Math.max(Math.abs(p[i] - q[i]), Math.abs(p[i + 1] - q[i + 1]), Math.abs(p[i + 2] - q[i + 2]));
    if (d > 10) n++;
    mayor = Math.max(mayor, d);
  }
  return { n, mayor };
}, [a.toString('base64'), b.toString('base64')]);

for (const { nombre, ...opciones } of VENTANAS) {
  console.log(`\n── ${nombre}`);
  const ctx = await navegador.newContext({ ...opciones, serviceWorkers: 'block' });
  await ctx.addInitScript(() => {
    localStorage.clear();
    localStorage.setItem('synthigme-telemetry-enabled', 'false'); localStorage.setItem('synthigme-encender-al-abrir', 'true'); localStorage.setItem('synthigme-invitacion-vista', 'true');
    localStorage.setItem('synthigme-language', 'es');
    // Solo los mandos en relieve y el teclado (que tiene su uForma) se dibujan con triángulos sueltos: los
    // mandos se cuentan, y se pueden quitar
    window.__relieve = { veces: 0, vertices: 0, quitado: false };
    const dibuja = WebGL2RenderingContext.prototype.drawArrays;
    WebGL2RenderingContext.prototype.drawArrays = function (modo, de, cuantos) {
      if (modo === this.TRIANGLES && !this.getUniformLocation(this.getParameter(this.CURRENT_PROGRAM), 'uForma')) {
        window.__relieve.veces++;
        window.__relieve.vertices = cuantos;
        if (window.__relieve.quitado) return;
      }
      dibuja.call(this, modo, de, cuantos);
    };
  });
  const page = await ctx.newPage();
  const errores = [];
  page.on('pageerror', e => errores.push(e.message));
  page.on('console', m => { if (m.type() === 'error' && !/ServiceWorker|MIDIAccess|Failed to load resource/.test(m.text())) errores.push(m.text()); });
  await page.goto(`http://127.0.0.1:${srv.address().port}/index.html`);
  await page.waitForFunction(() => document.querySelectorAll('.panel').length >= 7, null, { timeout: 30000 });
  const quieta = () => page.waitForFunction(() => {
    const e = window.__synthVistaHibrida?.estado();
    return e && e.activa && !e.moviendo && !e.enseñando && e.fondosListos && e.alDia === 11 && !e.borradores && !e.haciendose.length;
  }, null, { timeout: 60000 });
  await quieta();
  await page.evaluate(() => {
    document.querySelectorAll('.toast, .orientation-hint, .splash, #splash').forEach(e => e.remove());
    document.head.insertAdjacentHTML('beforeend', '<style>.toast { display: none !important }</style>');
    window._synthApp._outputChannelsPanel.deserialize({
      channels: [0, 9.5, 9.6, 7, 9.8, 9.7, 5, 3].map((level, i) => ({ level, power: i % 3 === 0, filter: [0, -3, 2, 0, 4, -2, 1, 0][i], pan: [0, 1, -2, 3, 0, -4, 2, 0][i] }))
    });
    document.querySelectorAll('#panel-output .joystick-handle').forEach((a, i) => { a.style.left = ['50%', '78%'][i]; a.style.top = ['50%', '30%'][i]; });
  });
  await espera(400);
  await quieta();
  await espera(1500);
  await quieta();
  const captura = async (que, clip) => {
    await espera(300);
    return page.screenshot({ caret: 'initial', ...(clip && { clip }), ...(CAPTURAS && { path: path.join(CAPTURAS, `${nombre}-${que}.png`) }) });
  };
  const repintar = (o = {}) => page.evaluate((q) => { Object.assign(window.__relieve, q, { veces: 0 }); window.__synthVistaHibrida.repintar(); return { ...window.__relieve }; }, o);

  // ── En perspectiva
  let r = await repintar();
  ok(r.veces === 1 && r.vertices === 5802 * 3, `en perspectiva, un dibujo más, de ${r.vertices / 3} triángulos`);
  const con = await captura('perspectiva');
  await repintar({ quitado: true });
  const sin = await captura('perspectiva-sin');
  await repintar({ quitado: false });
  const d = await diferencia(page, con, sin);
  ok(d.n > 2000, `y se notan (${d.n} píxeles)`);

  // ── Los sitios
  if (DE_SRC) {
    const mal = await page.evaluate(async () => {
      const { sitiosDeLosMandos, leerMandos } = await import('./assets/js/utils/relievePanel7.js');
      const panel = document.getElementById('panel-output');
      // Una copia fuera del mueble, sin perspectiva, para medirla
      const copia = panel.cloneNode(true);
      copia.classList.remove('en-lienzo', 'en-pausa');
      copia.style.cssText = 'position:fixed;left:0;top:0;width:760px;height:760px;transform:none;visibility:hidden';
      document.body.appendChild(copia);
      const o = copia.getBoundingClientRect();
      const centros = (sel) => [...copia.querySelectorAll(sel)].map(e => { const c = e.getBoundingClientRect(); return [c.x + c.width / 2 - o.x, c.y + c.height / 2 - o.y]; });
      const sitios = sitiosDeLosMandos();
      const enLaWeb = {
        perilla: centros('.panel7-joystick .knob, .output-channel__knob-wrap .knob'),
        reloj: centros('.panel7-seq-clock-knob'),
        tecla: centros('.panel7-seq-button'),
        interruptor: centros('.panel7-seq-switch, .output-channel__switch-wrap .toggle-svg-container'),
        joystick: centros('.panel7-joystick-pad'),
        // El del deslizador es el canto de arriba del asa a cero: de su caja, a lo ancho
        asa: centros('.output-channel__slider').map(([x], i) => [x, sitios.asa[i][1]])
      };
      const leidos = leerMandos(panel);
      copia.remove();
      const quejas = [];
      for (const [tipo, lista] of Object.entries(enLaWeb)) {
        if (lista.length !== sitios[tipo].length) quejas.push(`${tipo}: ${lista.length} en la web y ${sitios[tipo].length} en relieve`);
        if (leidos[tipo] && leidos[tipo].length !== sitios[tipo].length) quejas.push(`${tipo}: se leen ${leidos[tipo].length}`);
        lista.forEach(([x, y]) => {
          const lejos = Math.min(...sitios[tipo].map(([a, b]) => Math.hypot(a - x, b - y)));
          if (lejos > 0.1) quejas.push(`${tipo} en ${x.toFixed(1)}, ${y.toFixed(1)}: a ${lejos.toFixed(2)} px`);
        });
      }
      return quejas;
    });
    ok(!mal.length, `cada mando, en su sitio de la web${mal.length ? `: ${mal.slice(0, 5).join(' · ')}` : ''}`);
  }

  // ── El final del aplanado, solo en el lienzo
  if (DE_SRC) {
    const aplanar = (t) => page.evaluate(async (v) => {
      document.getElementById('viewportInner').style.visibility = 'hidden';
      const { setAplanado } = await import('./assets/js/utils/muebleState.js');
      setAplanado(v);
      window.__relieve.veces = 0;
      window.__synthVistaHibrida.repintar();
      return window.__relieve.veces;
    }, t);
    for (const t of [0.35, 0.7, 0.9]) { await aplanar(t); await captura(`aplanado-${t}`); }
    const t = 0.9999;
    const pintados = await aplanar(t);
    const casi = await captura('casi-plano');
    await repintar({ quitado: true });
    const sinEllos = await captura('casi-plano-sin');
    const salto = await diferencia(page, casi, sinEllos);
    ok(pintados === 1 && salto.n === 0, `a una diezmilésima de quedar plano, la imagen es la del panel (${salto.n} píxeles distintos, el que más ${salto.mayor} de 255)`);
    await repintar({ quitado: false });
    ok(await aplanar(1) === 0, 'plano, no se pintan');
    await aplanar(0);
    await page.evaluate(() => { document.getElementById('viewportInner').style.visibility = ''; });
    await espera(300);
    await quieta();
  }

  // ── Un deslizador recién movido y, en el acto, alejar
  await page.evaluate(() => window.__synthAnimateToPanel('panel-output', 300));
  await espera(2500);
  await quieta();
  const visto = await page.evaluate(async () => {
    const p = document.getElementById('panel-output');
    const vivo = () => !p.matches('.en-lienzo, .en-pausa');
    const antes = vivo();
    window._synthApp._outputChannelsPanel.deserialize({ channels: [5, 1, 2, 3, 4, 5, 6, 7].map(level => ({ level })) });
    const cuentas = { antes, plano: 0, inclinado: 0, vivoInclinado: 0, conRelieve: 0 };
    let seguir = true;
    const mirar = () => {
      const inclinado = document.body.classList.contains('mueble-en-perspectiva') || window.__relieve.veces > 0;
      if (inclinado) { cuentas.inclinado++; if (vivo()) cuentas.vivoInclinado++; if (window.__relieve.veces) cuentas.conRelieve++; } else cuentas.plano++;
      window.__relieve.veces = 0;
      if (seguir) requestAnimationFrame(mirar);
    };
    window.__relieve.veces = 0;
    requestAnimationFrame(mirar);
    window.__synthAnimateToPanel(null, 500);
    await new Promise(s => setTimeout(s, 2500));
    seguir = false;
    return cuentas;
  });
  ok(visto.antes && visto.inclinado > 3 && visto.conRelieve > 0 && visto.vivoInclinado === 0,
    `alejando con un deslizador recién movido, el panel no va vivo con el pupitre inclinado (${JSON.stringify(visto)})`);
  await quieta();
  await captura('tras-alejar');

  // ── En su ventana
  const conVentana = await page.evaluate(async () => {
    const p = document.getElementById('panel-output');
    const sitio = p.nextSibling;
    const padre = p.parentElement;
    // Como la ventana flotante: el panel sale del mueble y avisa
    window.dispatchEvent(new CustomEvent('pip:opening', { detail: { panelId: 'panel-output' } }));
    document.body.appendChild(p);
    await new Promise(s => setTimeout(s, 400));
    window.__relieve.veces = 0;
    window.__synthVistaHibrida.repintar();
    const fuera = window.__relieve.veces;
    padre.insertBefore(p, sitio);
    window.dispatchEvent(new CustomEvent('pip:close', { detail: { panelId: 'panel-output' } }));
    return fuera;
  });
  ok(conVentana === 0, 'con el panel en su ventana, no se pintan');
  await espera(500);
  await quieta();
  r = await repintar();
  ok(r.veces === 1, 'al volver, sí');

  // ── El contexto WebGL
  // Solo su panel: en los demás hay cifras y agujas que cambian solas
  const suSitio = await page.evaluate(() => {
    const { left, top, right, bottom } = document.getElementById('panel-output').getBoundingClientRect();
    const [x, y] = [Math.max(0, left), Math.max(0, top)];
    return { x, y, width: Math.min(innerWidth, right) - x, height: Math.min(innerHeight, bottom) - y };
  });
  // Desde el mismo sitio las dos veces: al perderse, el punto de vista vuelve al centro hasta que la vista se mueve
  const mirar = async () => {
    await page.evaluate(() => {
      const { scale: s, offsetX: x, offsetY: y } = window.__synthViewTransform;
      const { width: w, height: h } = document.getElementById('viewportOuter').getBoundingClientRect();
      window.__synthVistaHibrida.pintada({ s, x: x + 1, y, w, h });
      window.__synthVistaHibrida.pintada({ s, x, y, w, h });
    });
    await espera(500);
    await quieta();
  };
  // Antes, los mandos que mueve otro (MIDI, OSC) con el pupitre inclinado: van por trozos, y tienen
  // que quedar como cuando, al recuperar el contexto, se rehace todo entero
  const movidos = await page.evaluate(() => {
    window._synthApp._outputChannelsPanel.channels.forEach((c, i) => { if (i === 1 || i === 6) c.deserialize({ ...c.serialize(), level: 9 - i, power: i === 1 }); });
    const palos = [...document.querySelectorAll('#panel-output .panel7-joystick-pad')];
    palos[0]._joystickUpdateHandle(0.8, -0.6);
    return palos.length;
  });
  ok(movidos === 2, 'con el pupitre inclinado, dos deslizadores, una palanca y un joystick movidos desde fuera');
  await espera(1500);
  await quieta();
  await mirar();
  const antesDePerder = await captura('antes-de-perder', suSitio);
  await page.evaluate(() => { window.__lo = document.getElementById('vistaHibrida').getContext('webgl2').getExtension('WEBGL_lose_context'); window.__lo.loseContext(); });
  await espera(600);
  ok(await page.evaluate(() => !window.__synthVistaHibrida.activa()), 'se pierde el contexto WebGL: la vista sigue en HTML');
  await page.evaluate(() => window.__lo.restoreContext());
  await espera(600);
  await quieta();
  await mirar();
  r = await repintar();
  const recuperado = await diferencia(page, antesDePerder, await captura('recuperado', suSitio));
  ok(r.veces === 1 && recuperado.n === 0, `al recuperarlo, vuelven iguales, también lo movido por trozos (${recuperado.n} píxeles distintos)`);

  // ── Lo que cuesta
  const coste = await page.evaluate(() => {
    const gl = document.getElementById('vistaHibrida').getContext('webgl2');
    const px = new Uint8Array(4);
    const medir = (quitado) => {
      window.__relieve.quitado = quitado;
      const t = performance.now();
      for (let i = 0; i < 60; i++) { window.__synthVistaHibrida.repintar(); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); }
      return +((performance.now() - t) / 60).toFixed(2);
    };
    medir(false);
    return { con: medir(false), sin: medir(true), conOtraVez: medir(false), sinOtraVez: medir(true) };
  });
  console.log('      un fotograma, en ms:', JSON.stringify(coste));
  ok(!errores.length, `sin errores${errores.length ? `: ${errores.slice(0, 3).join(' · ')}` : ''}`);
  await ctx.close();
}
await navegador.close();
srv.close();
console.log(fallos ? `\n${fallos} mal` : '\nTodo bien');
process.exit(fallos ? 1 : 0);
