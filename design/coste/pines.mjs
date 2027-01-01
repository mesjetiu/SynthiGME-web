#!/usr/bin/env node
// Un pin que se pone o se quita, con el panel ampliado: qué se ve, y cuánto hay que pintar. Callado. Sin tocar src/: lo que se quita se quita desde aquí.
//   flock -o <cerrojo> env PUERTO=9771 node design/coste/pines.mjs [carpeta de la web=../../src]
//   PANEL=panel-5 o lejos   INTENSIDADES=standard,audience   VUELTAS=4   DURA=5000   CADA=200 (ms entre pines)   A_LA_VEZ=1 (cuántos en cada vez: un patch)   QUE='las dos' (solo esa medida)   ANCHO, ALTO, DPR, TARJETA   como en imagen.mjs
//   FOTOS=<carpeta>   en vez de medir: la luz de un pin que se pone y de otro que se quita, parada en varios instantes
import { existsSync, mkdirSync, readdirSync } from 'node:fs';
import { homedir } from 'node:os';
import path from 'node:path';
import { chromium } from 'playwright';
import { abrir } from '../tutoriales/servir.mjs';
import { calentado, VIGIA } from './calor.mjs';
import { ACERCARSE, mediana, reparto } from './imagen_pagina.mjs';

const E = process.env, PANEL = E.PANEL === 'lejos' ? null : E.PANEL ?? 'panel-5', DURA = +(E.DURA ?? 5000), CADA = +(E.CADA ?? 200), VUELTAS = +(E.VUELTAS ?? 4);
const INTENSIDADES = (E.INTENSIDADES ?? 'standard,audience').split(',');
const QUITAR = { 'las dos': '', 'sin destello': '.pin-btn.glow-flash-pin { animation: none !important; } .destello-pin { display: none !important; }', 'sin aro': '.luces-escenario { display: none !important; }',
  'sin ninguna': '.pin-btn.glow-flash-pin { animation: none !important; } .destello-pin, .luces-escenario { display: none !important; }' };
const A_LA_VEZ = +(E.A_LA_VEZ ?? 1);
const PINES = A_LA_VEZ > 1 ? Array.from({ length: A_LA_VEZ }, (_, i) => [18 + (i % 8) * 3, 18 + Math.floor(i / 8) * 4]) : [[20, 20], [24, 30], [28, 24], [32, 36], [36, 22], [40, 32], [30, 42], [22, 44]];
if (E.QUE) for (const q of Object.keys(QUITAR)) if (q !== E.QUE) delete QUITAR[q];
const CATEGORIAS = ['devtools.timeline', 'blink.user_timing', 'disabled-by-default-devtools.timeline', 'devtools.timeline.frame', 'disabled-by-default-devtools.timeline.frame'];

const cache = `${homedir()}/.cache/ms-playwright`, executablePath = E.CHROMIUM ?? readdirSync(cache).filter(d => /^chromium-\d+$/.test(d)).sort((a, b) => b.split('-')[1] - a.split('-')[1]).map(d => `${cache}/${d}/chrome-linux64/chrome`).find(existsSync);
const lanzar = chromium.launch.bind(chromium); let navegador;
const tarjeta = E.TARJETA ? ['--ignore-gpu-blocklist', '--enable-gpu-rasterization', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--disable-software-compositing-fallback'] : [];
chromium.launch = async (o = {}) => (navegador = await lanzar({ ...o, executablePath, args: [...(o.args ?? []), '--headless=new', ...tarjeta] }));

const { page, cerrar, errores } = await abrir({ web: process.argv[2] ?? '../../src', ancho: +(E.ANCHO ?? 1480), alto: +(E.ALTO ?? 924), dpr: +(E.DPR ?? 2), antes: { content: VIGIA } });
const intensidad = (id) => page.evaluate(async (id) => { (await import(new URL('assets/js/ui/glowManager.js', document.baseURI).href)).setGlowPreset(id); }, id);

async function medir() {
  const cdp = await navegador.newBrowserCDPSession();
  const pasada = async (quita) => {
    await page.evaluate((css) => { (document.getElementById('quita') ?? document.head.appendChild(Object.assign(document.createElement('style'), { id: 'quita' }))).textContent = css; }, quita);
    await page.waitForTimeout(2500);
    await cdp.send('Tracing.start', { transferMode: 'ReturnAsStream', traceConfig: { includedCategories: CATEGORIAS, excludedCategories: ['*'] } });
    const d = await page.evaluate(async ({ PINES, DURA, CADA, A_LA_VEZ }) => {
      const m = window._synthApp.largeMatrixAudio, quieto = (ms) => new Promise(s => setTimeout(s, ms));
      performance.mark('imagen-'); const t0 = performance.now(); let i = 0, aros = 0, destellos = 0;
      while (performance.now() - t0 < DURA) {
        for (let k = 0; k < A_LA_VEZ; k++, i++) { const [r, c] = PINES[i % PINES.length]; m.ponerPin(r, c, Math.floor(i / PINES.length) % 2 ? null : 'grey'); }
        await quieto(CADA);
        aros = Math.max(aros, document.querySelectorAll('.luz-escenario:not([hidden])').length); destellos = Math.max(destellos, document.querySelectorAll('.glow-flash-pin, .destello-pin').length);
      }
      performance.mark('imagen+'); const s = (performance.now() - t0) / 1000;
      for (const [r, c] of PINES) m.ponerPin(r, c, null);
      return { s, aros, destellos };
    }, { PINES, DURA, CADA, A_LA_VEZ });
    const fin = new Promise(ok => cdp.once('Tracing.tracingComplete', ok));
    await cdp.send('Tracing.end');
    const { stream: handle } = await fin; let t = '';
    for (;;) { const r = await cdp.send('IO.read', { handle, size: 1 << 21 }); t += r.base64Encoded ? Buffer.from(r.data, 'base64') : r.data; if (r.eof) break; }
    await cdp.send('IO.close', { handle });
    const tr = JSON.parse(t).traceEvents, a = tr.find(e => e.name === 'imagen-'), z = tr.find(e => e.name === 'imagen+');
    const dentro = tr.filter(e => e.pid === a.pid && e.ts > a.ts && e.ts < z.ts), n = (x) => dentro.filter(e => e.name === x).length / d.s;
    const r = reparto(tr), sale = dentro.filter(e => e.name === 'DrawFrame').map(e => e.ts).sort((p, q) => p - q);
    const tareas = dentro.filter(e => e.name === 'RunTask' && e.tid === a.tid).map(e => e.dur / 1000);
    return { ...d, tarea: Math.max(0, ...tareas), enseñados: sale.length / d.s, peor: Math.max(...sale.slice(1).map((x, i) => (x - sale[i]) / 1000)), pinta: n('Paint'), teselas: n('RasterTask'), hilos: r.trozos, página: r.página, pintar: r.pintar, estilo: r.estilo, tarjeta: r.tarjeta };
  };
  const COL = ['aros', 'destellos', 'enseñados', 'peor', 'pinta', 'teselas', 'hilos', 'página', 'pintar', 'estilo', 'tarjeta', 'tarea'];
  for (const id of INTENSIDADES) {
    await intensidad(id);
    const datos = [];
    for (let v = 0; v < VUELTAS; v++) { const esta = {}; for (const q of v % 2 ? Object.keys(QUITAR).reverse() : Object.keys(QUITAR)) esta[q] = await pasada(QUITAR[q]); datos.push(esta); }
    console.log(`\n${id}, ${VUELTAS} vueltas. Por segundo: fotogramas enseñados, veces que se pinta, teselas; ms de cada segundo: los hilos que pintan, la página y lo suyo, la tarjeta. «peor», ms entre dos fotogramas; «tarea», la más larga de la página, ms. Mediana (menor-mayor)`);
    console.log(['', ...COL].join(' | '));
    const n1 = (x) => x.toFixed(Math.abs(x) < 10 ? 1 : 0);
    for (const q of Object.keys(QUITAR)) console.log([q, ...COL.map(k => { const v = datos.map(d => d[q][k]); return `${n1(mediana(v))} (${n1(Math.min(...v))}-${n1(Math.max(...v))})`; })].join(' | '));
  }
}

/**
 * Los mismos instantes, parados: al empezar, a la mitad y casi al acabar. Un pin solo, otro con pines alrededor (unos van pintados
 * antes que él y otros detrás) y otro en la esquina de la matriz. El reloj de glowManager, que quita la clase aunque la animación
 * esté parada, se deja sin efecto mientras tanto.
 */
const ESCENAS = { solo: { pin: [24, 30], otros: [] }, rodeado: { pin: [24, 30], otros: [[24, 29, 'white'], [23, 30, 'red'], [22, 28, 'green'], [24, 31, 'green'], [25, 30, 'white'], [25, 31, 'red'], [26, 29, 'blue'], [27, 32, 'yellow'], [21, 32, 'purple']] }, borde: { pin: [0, 0], otros: [] } };
const PARTES = [0, 0.5, 0.9];
async function fotos(carpeta) {
  mkdirSync(carpeta, { recursive: true });
  for (const id of INTENSIDADES) {
    await intensidad(id);
    for (const [escena, { pin, otros }] of Object.entries(ESCENAS)) for (const que of ['pone', 'quita']) {
      // Los cuatro primeros, antes que el pin; los demás, después: así unos quedan debajo de su luz y otros encima
      await page.evaluate(({ pin, otros, que }) => {
        const m = window._synthApp.largeMatrixAudio, [r, c] = pin;
        for (const o of otros.slice(0, 4)) m.ponerPin(...o);
        m.ponerPin(r, c, 'grey');
        for (const o of otros.slice(4)) m.ponerPin(...o);
        if (que === 'pone') { const b = m.getPinElement(r, c); b.classList.add('se-queda'); m.ponerPin(r, c, null); }
      }, { pin, otros, que });
      await page.waitForTimeout(3500);
      const caja = await page.evaluate(async ({ pin: [r, c], que }) => {
        const m = window._synthApp.largeMatrixAudio, b = m.getPinElement(r, c), de = window.setTimeout;
        window.__sinHacer = []; window.setTimeout = (f, ms, ...x) => (ms >= 400 && ms <= 600 ? window.__sinHacer.push(f) : de(f, ms, ...x));
        m.ponerPin(r, c, que === 'pone' ? 'grey' : null);
        window.setTimeout = de;
        await new Promise(f => requestAnimationFrame(() => requestAnimationFrame(f)));
        window.__paradas = document.getAnimations().filter(a => a.effect?.target?.closest?.('.pin-btn, .luz-escenario, .destello-pin'));
        for (const a of window.__paradas) a.pause();
        const g = b.getBoundingClientRect();
        return { x: g.x + g.width / 2, y: g.y + g.height / 2, hay: window.__paradas.map(a => a.animationName ?? a.effect.target.className) };
      }, { pin, que });
      console.log(id, escena, que, caja.hay.join(', ') || 'nada');
      const clip = { x: Math.max(0, caja.x - 70), y: Math.max(0, caja.y - 70), width: 140, height: 140 };
      for (const p of PARTES) {
        // Cada una en la misma parte de lo suyo: el destello dura menos que la luz de lejos
        await page.evaluate((p) => { const d = window.__paradas.find(a => a.animationName || a.effect.target.closest('.destello-pin')), t = p * d.effect.getComputedTiming().duration; for (const a of window.__paradas) a.currentTime = t; }, p);
        await page.screenshot({ path: path.join(carpeta, `${id}-${escena}-${que}-${p * 100}.png`), clip });
      }
      await page.evaluate(({ pin: [r, c], otros }) => {
        for (const a of window.__paradas) a.play(); for (const f of window.__sinHacer) f();
        const m = window._synthApp.largeMatrixAudio; m.getPinElement(r, c).classList.remove('se-queda'); m.ponerPin(r, c, null); for (const [f, k] of otros) m.ponerPin(f, k, null);
      }, { pin, otros });
      await page.waitForTimeout(3500);
    }
  }
}

try {
  console.log(await calentado(page));
  console.log(PANEL ?? 'el pupitre entero', JSON.stringify(await page.evaluate(ACERCARSE, PANEL)));
  if (E.FOTOS) { await page.screenshot({ path: path.join((mkdirSync(E.FOTOS, { recursive: true }), E.FOTOS), 'de-cerca.png') }); await fotos(E.FOTOS); } else await medir();
  if (errores.length) console.log(`errores de la página: ${errores.length} · ${errores[0].slice(0, 200)}`);
} finally { await cerrar(); }
