// ¿Cuánto tarda un mando en empezar a moverse? De lejos, desde que cambia su valor hasta el primer fotograma del lienzo en que
// su dibujo es otro; y de ahí a los dos cambios siguientes, que es si sigue vivo. El lienzo se lee nada más pintarse (como parpadeo.mjs).
// Empieza a moverse el que llevaba QUIETO ms sin cambiar. Vale con cualquier árbol: no le pregunta nada a la vista.
// BARATO=1: el mueble se dibuja solo en los trocitos que se miran. Aquí no hay tarjeta y pintarlo entero tarda 300 ms, que en un aparato
// de verdad son unos pocos: así se ve lo que tarda la web y no la tarjeta que falta.
//   CASO=uno|trece|tocata [VECES=4] [GUARDA=fichero.json] [BARATO=1] [PUERTO=] node design/coste/arranque.mjs [carpeta de la web=../../src]
import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { abrir } from '../tutoriales/servir.mjs';
import { ABRE, mediana, trozoDe } from './imagen_pagina.mjs';

const E = process.env, CASO = E.CASO ?? 'uno', VECES = +(E.VECES ?? 4), DEMO = 'tocata-en-re', ENTRADA = 2000, [DESDE, DURA] = [131000, 6000];
const trozo = CASO === 'tocata' && trozoDe(DEMO, JSON.parse(readFileSync(path.join(import.meta.dirname, `../../src/assets/demos/${DEMO}.sesion.json`))), DESDE, DURA, ENTRADA);

const mirilla = (trozo, barato) => {
  const QUIETO = 1500, NOTA = 6;      // de 0 a 255: menos que eso en todos sus puntos no es haberse movido
  const M = window.__arranca = { mandos: new Map(), hechos: [], pinturas: 0, gl: null, seguidos: false };
  if (trozo) {
    const pide = window.fetch;
    window.fetch = function (u, ...x) { return String(u?.url ?? u).includes(`/demos/${trozo.id}.sesion.json`) ? Promise.resolve(new Response(JSON.stringify(trozo.sesion), { headers: { 'content-type': 'application/json' } })) : pide.call(this, u, ...x); };
  }
  const leer = (gl, m) => {
    const d = new Uint8Array(m.w * m.h * 4);
    gl.readPixels(m.x, m.y, m.w, m.h, gl.RGBA, gl.UNSIGNED_BYTE, d);
    return d;
  };
  const otro = (a, b) => { for (let i = 0; i < a.length; i++) if (Math.abs(a[i] - b[i]) > NOTA) return true; return false; };
  let pendiente = false;
  const mirar = (gl) => {
    M.pinturas++;
    const t = performance.now();
    for (const m of M.mandos.values()) {
      if (!m.w) {
        m.sucio = true;
        const r = gl.canvas.getBoundingClientRect(), e = gl.canvas.width / r.width, c = m.caja;
        // Lo que había en este fotograma no estaba dibujado ahí
        if (barato) m.recien = true;
        Object.assign(m, { w: Math.round(c.width * e), h: Math.round(c.height * e), x: Math.round((c.left - r.left) * e), y: gl.canvas.height - Math.round((c.bottom - r.top) * e) });
      }
      if (m.recien) { m.recien = false; continue; }
      const era = m.visto;
      if (!m.espera && era && !m.sucio) continue;
      const es = leer(gl, m);
      const cambia = !!era && otro(es, era);
      if (m.espera && cambia) {
        m.espera.ve.push(t - m.espera.t);
        if (m.espera.ve.length === 3) m.espera = null;
      }
      // Contra lo último que se vio cambiar: de pasito en pasito, ninguno llegaría a la nota
      if (!m.espera || !era || cambia) m.visto = es;
      // Tras lo último, hasta que vuelva a la foto, hay que seguir mirando: de ahí sale el de antes
      m.sucio = t - m.ultimo < 6000;
    }
  };
  const P = WebGL2RenderingContext.prototype, limpiar = P.clear, ata = P.bindFramebuffer;
  P.bindFramebuffer = function (q, f) { this.__fuera = !!f; return ata.call(this, q, f); };
  if (barato) for (const n of ['drawArrays', 'drawElements', 'drawArraysInstanced', 'drawElementsInstanced']) {
    const era = P[n];
    P[n] = function (...a) {
      if (this.__fuera || this.canvas.width < innerWidth * 0.9) return era.apply(this, a);
      this.enable(this.SCISSOR_TEST);
      for (const m of M.mandos.values()) if (m.w && m.sucio) { this.scissor(m.x, m.y, m.w, m.h); era.apply(this, a); }
      this.disable(this.SCISSOR_TEST);
    };
  }
  P.clear = function (...a) {
    limpiar.apply(this, a);
    if (this.canvas.width < innerWidth * 0.9 || this.__fuera || pendiente) return;
    pendiente = true;
    queueMicrotask(() => { pendiente = false; mirar(this); });
  };
  M.vigila = (lista) => {
    for (const el of lista) {
      const gira = el.querySelector('.knob-inner, .vernier-rotor');
      if (!gira || M.mandos.has(el)) continue;
      const m = { nombre: `${el.closest('.panel').id} ${M.mandos.size}`, caja: el.getBoundingClientRect(), ultimo: -Infinity, espera: null, visto: null, sucio: true };
      M.mandos.set(el, m);
      new MutationObserver((c) => {
        if (c.every(x => x.oldValue === gira.getAttribute('style'))) return;
        const t = performance.now();
        if (t - m.ultimo > QUIETO) { m.espera = { mando: m.nombre, t, ve: [], pasos: 0 }; M.hechos.push(m.espera); }
        m.hecho = t - m.ultimo > QUIETO ? m.espera : m.hecho;
        m.hecho.pasos++; m.hecho.dura = t - m.hecho.t;
        m.ultimo = t; m.sucio = true;
      }).observe(gira, { attributes: true, attributeFilter: ['style'], attributeOldValue: true });
    }
    return M.mandos.size;
  };
};

const { page, cerrar, errores, parada, espera } = await abrir({ web: process.argv[2] ?? '../../src', ancho: 1480, alto: 924, dpr: 2, antes: { content: `(${mirilla})(${JSON.stringify(trozo || null)}, ${!!E.BARATO})` } });
const enReposo = async () => { await page.waitForFunction(() => !window.__synthVistaHibrida.girando?.cuantos().sueltos, null, { timeout: 60000 }); if (CASO !== 'tocata') await parada(); await espera(CASO === 'tocata' ? 5000 : 1700); };   // tras la tocata siempre hay algo moviéndose solo
try {
  await page.addStyleTag({ content: '.luces-escenario, .knob-tooltip, .toast, .ventana--sesion { visibility: hidden !important }' });
  // La lámina de los mandos, si la hay, tarda en hacerse: se mide con todo listo
  await page.waitForFunction(() => !('girando' in window.__synthVistaHibrida) || window.__synthVistaHibrida.girando?.cuantos().lamina, null, { timeout: 90000 });
  // Y las chapas de debajo, igual; con tope, que si no salen también hay que verlo
  await page.waitForFunction(() => { const c = window.__synthVistaHibrida.girando?.cuantos(); return !c || c.chapas === undefined || c.chapas === c.mandos; }, null, { timeout: 60000 }).catch(() => console.log('OJO: faltan chapas'));
  console.log('chapas:', await page.evaluate(() => JSON.stringify(window.__synthVistaHibrida.girando?.cuantos())));
  const pintar = () => page.evaluate(async () => { for (const id of ['panel-1', 'panel-2', 'panel-3', 'panel-4', 'panel-output']) { document.dispatchEvent(new CustomEvent('synth:luzDeMatriz', { detail: { panel: id } })); await new Promise(r => setTimeout(r, 80)); } });
  let pasada;
  if (CASO === 'tocata') {
    await page.waitForFunction(() => window._synthApp.engine.audioCtx?.state === 'running', null, { timeout: 30000 });
    // Una de prueba, para saber cuáles mueve
    await page.evaluate(() => { window.__mueve = new Set(); window.__o = new MutationObserver(c => c.forEach(m => window.__mueve.add(m.target.closest('.knob')))); document.querySelectorAll('.knob-inner, .vernier-rotor').forEach(e => window.__o.observe(e, { attributes: true, attributeFilter: ['style'] })); });
    await page.evaluate(`(${ABRE})('${DEMO}')`);
    console.log('mandos que mueve:', await page.evaluate(() => { window.__o.disconnect(); return window.__arranca.vigila([...window.__mueve].filter(Boolean)); }));
    pasada = () => page.evaluate(async (entrada) => {
      const r = window._synthApp.sesiones.reproductor, quieto = (ms) => new Promise(s => setTimeout(s, ms)), M = window.__arranca;
      await r.tocar();
      while (r.posicion < entrada) await quieto(10);
      const desde = performance.now(), n = M.pinturas;
      while (r.estado !== 'parado') await quieto(50);
      // Casi todos van en marcha sin parar desde el principio: el arranque que cuenta es el de la entrada
      M.hechos = M.hechos.filter(h => h.pasos > 3);
      return (M.pinturas - n) / (performance.now() - desde) * 1000;
    }, ENTRADA);
  } else {
    await page.evaluate((trece) => {
      const vistos = new Set(), lista = [];
      for (const el of document.querySelectorAll('#panel-1 .knob, #panel-2 .knob, #panel-3 .knob, #panel-4 .knob')) {
        const clase = `${el.closest('.panel').id} ${[...el.classList].filter(c => !/^(knob|is-|en-)$/.test(c)).join('.')} ${el.offsetWidth}`, c = el.getBoundingClientRect();
        if (vistos.has(clase) || !c.width || c.left < 0 || c.top < 0 || c.right > innerWidth || c.bottom > innerHeight) continue;
        vistos.add(clase); lista.push(el);
      }
      window.__prueba = lista; window.__arranca.vigila(lista); window.__trece = trece;
    }, CASO === 'trece');
    console.log('mandos:', await page.evaluate(() => window.__prueba.length));
    // Como un mando de verdad: su giro y lo que marca, cada 30 ms, 4 s
    pasada = (i) => page.evaluate(async (i) => {
      const cuales = window.__trece ? window.__prueba : [window.__prueba[(i * 3) % window.__prueba.length]], t0 = performance.now(), M = window.__arranca, n = M.pinturas;
      for (let k = 1; performance.now() - t0 < 4000; k++) {
        for (const el of cuales) { const g = -120 + 7 * i + 2.3 * k; el.querySelector('.knob-inner, .vernier-rotor').style.transform = `rotate(${g}deg)`; el.setAttribute('aria-valuenow', String(Math.round(g))); }
        await new Promise(r => setTimeout(r, 30));
      }
      return (M.pinturas - n) / (performance.now() - t0) * 1000;
    }, i);
  }
  const todos = [];
  for (let i = 0; i < VECES; i++) {
    await enReposo(); await pintar();
    await page.evaluate(() => { window.__arranca.hechos = []; });
    const porSegundo = await pasada(i);
    await espera(3000);
    const h = await page.evaluate(() => window.__arranca.hechos);
    todos.push(...h.map(x => ({ ...x, vez: i, porSegundo })));
  }
  const n0 = (v) => (v.length ? `${Math.round(mediana(v))} (${Math.round(Math.min(...v))}-${Math.round(Math.max(...v))})` : '-');
  const sinVerse = todos.filter(h => !h.ve.length);
  console.log(`${CASO}: ${todos.length} arranques, ${sinVerse.length} sin verse · hasta verse, ${n0(todos.filter(h => h.ve.length).map(h => h.ve[0]))} ms · del primero al segundo, ${n0(todos.filter(h => h.ve.length > 1).map(h => h.ve[1] - h.ve[0]))} ms · pinturas/s, ${mediana(todos.map(h => h.porSegundo)).toFixed(0)}`);
  for (const e of new Set(errores)) if (!/404|ServiceWorker/.test(e)) console.log('error:', e.slice(0, 200));
  if (E.GUARDA) writeFileSync(E.GUARDA, JSON.stringify(todos));
} finally { await cerrar(); }
