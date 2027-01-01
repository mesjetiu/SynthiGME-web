#!/usr/bin/env node
// Un pin que se pone o se quita, con el panel ampliado: qué se ve, y cuánto hay que pintar. Callado. Sin tocar src/: lo que se quita se quita desde aquí.
//   flock -o <cerrojo> env PUERTO=9771 node design/coste/pines.mjs [carpeta de la web=../../src]
//   PANEL=panel-5 o lejos   INTENSIDADES=standard,audience   VUELTAS=4   DURA=5000   CADA=200 (ms entre pines)   ANCHO, ALTO, DPR, TARJETA   como en imagen.mjs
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
const PINES = [[20, 20], [24, 30], [28, 24], [32, 36], [36, 22], [40, 32], [30, 42], [22, 44]];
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
    const d = await page.evaluate(async ({ PINES, DURA, CADA }) => {
      const m = window._synthApp.largeMatrixAudio, quieto = (ms) => new Promise(s => setTimeout(s, ms));
      performance.mark('imagen-'); const t0 = performance.now(); let i = 0, aros = 0, destellos = 0;
      while (performance.now() - t0 < DURA) {
        const [r, c] = PINES[i % PINES.length]; m.ponerPin(r, c, Math.floor(i / PINES.length) % 2 ? null : 'grey'); i++;
        await quieto(CADA);
        aros = Math.max(aros, document.querySelectorAll('.luz-escenario:not([hidden])').length); destellos = Math.max(destellos, document.querySelectorAll('.glow-flash-pin, .destello-pin').length);
      }
      performance.mark('imagen+'); const s = (performance.now() - t0) / 1000;
      for (const [r, c] of PINES) m.ponerPin(r, c, null);
      return { s, aros, destellos };
    }, { PINES, DURA, CADA });
    const fin = new Promise(ok => cdp.once('Tracing.tracingComplete', ok));
    await cdp.send('Tracing.end');
    const { stream: handle } = await fin; let t = '';
    for (;;) { const r = await cdp.send('IO.read', { handle, size: 1 << 21 }); t += r.base64Encoded ? Buffer.from(r.data, 'base64') : r.data; if (r.eof) break; }
    await cdp.send('IO.close', { handle });
    const tr = JSON.parse(t).traceEvents, a = tr.find(e => e.name === 'imagen-'), z = tr.find(e => e.name === 'imagen+');
    const dentro = tr.filter(e => e.pid === a.pid && e.ts > a.ts && e.ts < z.ts), n = (x) => dentro.filter(e => e.name === x).length / d.s;
    const r = reparto(tr), sale = dentro.filter(e => e.name === 'DrawFrame').map(e => e.ts).sort((p, q) => p - q);
    return { ...d, enseñados: sale.length / d.s, peor: Math.max(...sale.slice(1).map((x, i) => (x - sale[i]) / 1000)), pinta: n('Paint'), teselas: n('RasterTask'), hilos: r.trozos, página: r.página, pintar: r.pintar, estilo: r.estilo, tarjeta: r.tarjeta };
  };
  const COL = ['aros', 'destellos', 'enseñados', 'peor', 'pinta', 'teselas', 'hilos', 'página', 'pintar', 'estilo', 'tarjeta'];
  for (const id of INTENSIDADES) {
    await intensidad(id);
    const datos = [];
    for (let v = 0; v < VUELTAS; v++) { const esta = {}; for (const q of v % 2 ? Object.keys(QUITAR).reverse() : Object.keys(QUITAR)) esta[q] = await pasada(QUITAR[q]); datos.push(esta); }
    console.log(`\n${id}, ${VUELTAS} vueltas. Por segundo: fotogramas enseñados, veces que se pinta, teselas; ms de cada segundo: los hilos que pintan, la página y lo suyo, la tarjeta. «peor», ms entre dos fotogramas. Mediana (menor-mayor)`);
    console.log(['', ...COL].join(' | '));
    const n1 = (x) => x.toFixed(Math.abs(x) < 10 ? 1 : 0);
    for (const q of Object.keys(QUITAR)) console.log([q, ...COL.map(k => { const v = datos.map(d => d[q][k]); return `${n1(mediana(v))} (${n1(Math.min(...v))}-${n1(Math.max(...v))})`; })].join(' | '));
  }
}

/** Los mismos instantes, parados: lo que se ve tiene que ser lo mismo antes y después de tocar nada. */
async function fotos(carpeta) {
  mkdirSync(carpeta, { recursive: true });
  for (const id of INTENSIDADES) {
    await intensidad(id);
    for (const [que, color] of [['pone', 'grey'], ['quita', null]]) {
      if (!color) { await page.evaluate(([r, c]) => window._synthApp.largeMatrixAudio.ponerPin(r, c, 'grey'), PINES[1]); await page.waitForTimeout(3500); }
      const caja = await page.evaluate(async ({ r, c, color }) => {
        const b = window._synthApp.largeMatrixAudio.getPinElement(r, c).getBoundingClientRect();
        window._synthApp.largeMatrixAudio.ponerPin(r, c, color);
        await new Promise(f => requestAnimationFrame(() => requestAnimationFrame(f)));
        window.__paradas = document.getAnimations().filter(a => a.effect?.target?.closest?.('.pin-btn, .luz-escenario, .destello-pin'));
        // OJO: el reloj de glowManager quita la clase al acabar lo que dura (500 o 600 ms) aunque la animación esté parada: las fotos de 200 en adelante salen ya sin destello. Falta pararlo
        for (const a of window.__paradas) a.pause();
        return { x: b.x + b.width / 2, y: b.y + b.height / 2, hay: window.__paradas.map(a => a.animationName ?? a.effect.target.className) };
      }, { r: PINES[1][0], c: PINES[1][1], color });
      console.log(id, que, caja.hay.join(', ') || 'nada');
      const clip = { x: caja.x - 110, y: caja.y - 110, width: 220, height: 220 };
      for (const t of [0, 100, 200, 300, 400]) {
        await page.evaluate((t) => { for (const a of window.__paradas) a.currentTime = t; }, t);
        await page.screenshot({ path: path.join(carpeta, `${id}-${que}-${t}.png`), clip });
      }
      await page.evaluate(() => { for (const a of window.__paradas) a.play(); });
      await page.waitForTimeout(3500);
    }
    await page.evaluate(([r, c]) => window._synthApp.largeMatrixAudio.ponerPin(r, c, null), PINES[1]); await page.waitForTimeout(3500);
  }
}

try {
  console.log(await calentado(page));
  console.log(PANEL ?? 'el pupitre entero', JSON.stringify(await page.evaluate(ACERCARSE, PANEL)));
  if (E.FOTOS) { await page.screenshot({ path: path.join((mkdirSync(E.FOTOS, { recursive: true }), E.FOTOS), 'de-cerca.png') }); await fotos(E.FOTOS); } else await medir();
  if (errores.length) console.log(`errores de la página: ${errores.length} · ${errores[0].slice(0, 200)}`);
} finally { await cerrar(); }
