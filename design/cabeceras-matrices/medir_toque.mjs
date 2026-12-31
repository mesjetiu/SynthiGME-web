#!/usr/bin/env node
// Lo que cuestan la fila y la columna encendidas (ESTUDIO.md de esta carpeta, «Tocar una cabecera»):
// tandas alternas, sin ellas y con ellas, en el mismo Chromium. Quietas, los fotogramas que produce
// el navegador; moviendo la vista con el dedo, la mediana por fotograma, sin esperar a la pantalla
// (si no, todo saldría a múltiplos de 16,7 ms). Y si la primera luz hace rehacer la foto de la matriz.
//
// Uso:  node design/cabeceras-matrices/medir_toque.mjs [pasadas=8]
//   VISTA=zoom|pip  PANEL=5|6  MEDIDA=764x324  VECES=1.6  la escala del panel   CON_PANTALLA=1  a 60 Hz
//   FRENO=1  veces más lento el hilo de la página, y NITIDEZ=1  puntos por px: sin las luces ha de pasar
//     bien de los 17 ms de una pantalla de 60 Hz, o lo que quepa en ellos no se ve
//   (la mediana entre fotogramas se queda en 17 ms si caben: lo que sobra lo dice el trabajo por fotograma)
//   VISTA=pip  la ventana se mueve entera, con un dedo en la chapa: por dentro no se desplaza, es así a propósito
//   GRUPOS=1  dos grupos grandes: OSCILLATORS, de la columna 24 a la 35, y OUTPUT CHANNELS, de la fila 75 a la 82
//   SIN_MEZCLA=1  como antes de que la luz multiplicara los pines con las cabeceras fijas
//   SABOTAJE=1  hace latir la luz: la cuenta de fotogramas en reposo tiene que avisar
//   CSS='…'  BANDERAS='--…'  una regla o una bandera de Chromium de más, para descartar causas
//   PERFIL=1|2  una o dos parejas; en vez de medir: en qué se va el tiempo de un arrastre sin luces y de otro con ellas, hilo por hilo, y las capas que hay
//   SIN_ARREGLO=1  como antes de que instantaneasPaneles.js pasara por alto las luces nuevas
import { chromium } from 'playwright';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const SRC = path.join(process.env.RAIZ || path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..'), 'src');
const { VISTA = 'zoom', PANEL = '5', MEDIDA = '764x324', VECES = '1.6', CON_PANTALLA = '', SIN_ARREGLO = '', FRENO = '1', NITIDEZ = '1', SABOTAJE = '' } = process.env;
const [ANCHO, ALTO] = MEDIDA.split('x').map(Number);
const PASADAS = Number(process.argv[2] || 8);
const ID = `panel-${PANEL}`;
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png',
  '.jpg': 'image/jpeg', '.webp': 'image/webp', '.json': 'application/json', '.woff2': 'font/woff2', '.wasm': 'application/wasm' };
let quitado = false;
const srv = createServer(async (req, res) => {
  const url = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  try {
    let cuerpo = await readFile(path.join(SRC, url === '/' ? 'index.html' : url));
    if (process.env.SIN_MEZCLA && url.endsWith('/main.css')) cuerpo = cuerpo.toString().replace(/\.matriz-cabeceras\.is-fijas \{\s*z-index: auto;\s*\}/, '').replace(/\.matriz-cabeceras\.is-fijas > \* \{\s*z-index: 3;\s*\}/, '');
    if (SIN_ARREGLO && url.endsWith('/instantaneasPaneles.js')) {
      const sin = cuerpo.toString().replace(/^.*m\.type === 'childList'\) return.*matriz-cabeceras.*$/m, '');
      quitado = sin.length < cuerpo.toString().length;
      cuerpo = sin;
    }
    res.writeHead(200, { 'Content-Type': url === '/' ? 'text/html' : MIME[path.extname(url)] || 'application/octet-stream' });
    res.end(cuerpo);
  } catch { res.writeHead(404).end(); }
});
await new Promise((r) => srv.listen(Number(process.env.PUERTO || 9772), '127.0.0.1', r));
const espera = (ms) => new Promise((r) => setTimeout(r, ms));
const nav = await chromium.launch({ args: ['--ignore-gpu-blocklist', '--enable-gpu-rasterization', '--use-gl=angle', '--use-angle=swiftshader',
  '--enable-unsafe-swiftshader', '--mute-audio', ...(process.env.BANDERAS || '').split(' ').filter(Boolean), ...(CON_PANTALLA ? [] : ['--disable-frame-rate-limit', '--disable-gpu-vsync'])] });
const sistema = await nav.newBrowserCDPSession();
/** Lo que llevan trabajado todos los procesos del navegador, con los hilos que dibujan (ms de procesador). */
const trabajado = async () => (await sistema.send('SystemInfo.getProcessInfo')).processInfo.reduce((t, p) => t + p.cpuTime * 1000, 0);
const ctx = await nav.newContext({ viewport: { width: ANCHO, height: ALTO }, deviceScaleFactor: Number(NITIDEZ), hasTouch: true, isMobile: true, serviceWorkers: 'block', reducedMotion: VISTA === 'pip' ? 'reduce' : 'no-preference' });
await ctx.addInitScript(() => {
  for (const [k, v] of Object.entries({ 'telemetry-enabled': 'false', 'encender-al-abrir': 'true', 'invitacion-vista': 'true', language: 'es', 'efectos-forzados': 'quality' })) localStorage.setItem(`synthigme-${k}`, v);
});
const page = await ctx.newPage();
await page.goto(`http://127.0.0.1:${srv.address().port}/`);
await page.waitForFunction(() => window._synthApp?.largeMatrixAudio && document.querySelectorAll('.panel').length >= 7 && window.__synthVistaHibrida, null, { timeout: 90000 });
await page.evaluate(() => document.querySelectorAll('.toast, .orientation-hint, .splash, #splash').forEach((e) => e.remove()));
const cdp = await ctx.newCDPSession(page);
const quieta = () => page.waitForFunction(() => {
  const e = window.__synthVistaHibrida.estado();
  return !e.moviendo && !e.enseñando && e.fondosListos && !e.borradores && !e.haciendose.length;
}, null, { timeout: 90000 }).then(() => espera(700));
const dedos = (tipo, pts) => cdp.send('Input.dispatchTouchEvent', { type: tipo, touchPoints: pts.map((p, id) => ({ ...p, id })) });
const escala = () => page.evaluate((id) => document.getElementById(id).getBoundingClientRect().width / 760, ID);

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

await quieta();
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
  const falta = Math.max(1.05, Number(VECES) / await escala());
  const abre = (d) => [{ x: ANCHO / 2 - d, y: ALTO / 2 }, { x: ANCHO / 2 + d, y: ALTO / 2 }];
  await dedos('touchStart', abre(40));
  for (let i = 1; i <= 20; i++) { await dedos('touchMove', abre(40 * (1 + (falta - 1) * i / 20))); await espera(16); }
  await dedos('touchEnd', []);
}
await quieta();
console.log(`${VISTA}, panel ${PANEL}, ${MEDIDA}, a ×${(await escala()).toFixed(2)}, ${CON_PANTALLA ? 'a 60 Hz' : 'sin esperar a la pantalla'}, a ×${NITIDEZ} puntos y con freno ${FRENO}${process.env.GRUPOS ? ', con dos grupos' : ''}${process.env.SIN_MEZCLA ? ', SIN la mezcla' : ''}${SIN_ARREGLO ? (quitado ? ', SIN el arreglo de la foto' : ', ¡el arreglo no se ha encontrado!') : ''}`);

/** Enciende o apaga las dos, como lo hace el toque, y espera a que todo pare. */
const poner = async (si) => {
  await page.evaluate(async ({ id, si }) => {
    const m = await import('/assets/js/ui/cabecerasMatriz.js');
    window.__cab ??= (() => { let c; const f = m.CabecerasMatriz.prototype.fijar; m.CabecerasMatriz.prototype.fijar = function (q) { if (this.panel.id === id) c = this; }; m.apagarFilasYColumnas(); m.CabecerasMatriz.prototype.fijar = f; return c; })();
    window.__cab.fijar(si ?? { columnas: null, filas: null });
  }, { id: ID, si: si && (process.env.GRUPOS ? { columnas: [23, 35], filas: [8, 15] } : { columnas: 26, filas: 21 }) || null });
  await quieta();
};
async function traza(ms) {
  const eventos = [];
  const oir = (e) => eventos.push(...e.value);
  cdp.on('Tracing.dataCollected', oir);
  await cdp.send('Tracing.start', { transferMode: 'ReportEvents', categories: 'devtools.timeline,devtools.timeline.frame,cc,viz,disabled-by-default-devtools.timeline,disabled-by-default-devtools.timeline.frame' });
  await espera(ms);
  const fin = new Promise((r) => cdp.once('Tracing.tracingComplete', r));
  await cdp.send('Tracing.end');
  await fin;
  cdp.off('Tracing.dataCollected', oir);
  const cuantos = (n) => eventos.filter((e) => e.name === n).length;
  return { fotogramas: cuantos('DrawFrame'), entregas: cuantos('Commit'), pintadas: cuantos('Paint') };
}
/** En qué se va el tiempo mientras corre algo: por hilo, lo propio de cada suceso (sin lo de dentro), y las capas del compositor. */
async function perfil(hacer) {
  const eventos = [], capas = [];
  const oir = (e) => eventos.push(...e.value), oirCapas = (e) => { if (e.layers) capas.push(e.layers); };
  cdp.on('Tracing.dataCollected', oir); cdp.on('LayerTree.layerTreeDidChange', oirCapas);
  await cdp.send('LayerTree.enable');
  await cdp.send('Tracing.start', { transferMode: 'ReportEvents', categories: '__metadata,devtools.timeline,blink,cc,viz,gpu,skia,v8,disabled-by-default-devtools.timeline' });
  const a = await hacer();
  const fin = new Promise((r) => cdp.once('Tracing.tracingComplete', r));
  await cdp.send('Tracing.end'); await fin;
  await cdp.send('LayerTree.disable');
  cdp.off('Tracing.dataCollected', oir); cdp.off('LayerTree.layerTreeDidChange', oirCapas);
  const hilos = {}, nombres = {};
  for (const e of eventos) {
    const h = `${e.pid}/${e.tid}`;
    if (e.name === 'thread_name') nombres[h] = e.args.name;
    if (e.ph === 'X' && e.dur) (hilos[h] ??= []).push(e);
  }
  const filas = Object.entries(hilos).map(([h, l]) => {
    const propio = {}, pila = []; let total = 0;
    for (const e of l.sort((p, q) => p.ts - q.ts || q.dur - p.dur)) {
      while (pila.length && pila.at(-1).ts + pila.at(-1).dur <= e.ts) pila.pop();
      const de = e.args?.data?.functionName ? `${e.name}:${e.args.data.functionName}` : e.name;
      if (pila.length) propio[pila.at(-1).de][0] -= e.dur; else total += e.dur;
      (propio[de] ??= [0, 0])[0] += e.dur; propio[de][1]++;
      pila.push({ ts: e.ts, dur: e.dur, de });
    }
    return { h: nombres[h] || h, total, propio };
  }).sort((p, q) => q.total - p.total).slice(0, 6);
  for (const f of filas) console.log(`   ${f.h}: ${(f.total / 1000).toFixed(0)} ms ocupado · ${Object.entries(f.propio).sort((p, q) => q[1][0] - p[1][0]).slice(0, 9).map(([n, [t, c]]) => `${n} ${(t / 1000).toFixed(0)} (${c})`).join(' · ')}`);
  const u = (capas.at(-1) || []).filter((c) => c.drawsContent);
  console.log(`   capas que dibujan: ${u.length}, ${(u.reduce((t, c) => t + c.width * c.height, 0) / 1e6).toFixed(1)} Mpx; las mayores: ${u.sort((p, q) => q.width * q.height - p.width * p.height).slice(0, 6).map((c) => `${Math.round(c.width)}x${Math.round(c.height)} (${c.paintCount})`).join(' ')}; cambios de capas: ${capas.length}`);
  return a;
}
async function arrastre() {
  await page.evaluate((id) => {
    window.__f = []; window.__vivo = 0; window.__ido = 0; const el = document.getElementById(id); let p = null;
    const f = (t) => { if (!window.__f) return; window.__f.push(performance.now()); const r = el.getBoundingClientRect(); if (p) window.__ido += Math.hypot(r.x - p.x, r.y - p.y); p = r; const v = window.__synthVistaHibrida; if ((v.vivosEnMarcha?.() || v.estado().vivos || []).length) window.__vivo++; requestAnimationFrame(f); };
    requestAnimationFrame(f);
  }, ID);
  const { x, y } = VISTA === 'pip' ? await agarre() : { x: ANCHO / 2 + 40, y: ALTO / 2 + 30 };
  await dedos('touchStart', [{ x, y }]);
  const antes = await trabajado();
  const t0 = performance.now();
  while (performance.now() - t0 < 2500) {
    const a = (performance.now() - t0) / 2500 * Math.PI * 4;
    await dedos('touchMove', [{ x: x - 110 * Math.sin(a), y: y - 50 * Math.sin(a * 2) }]);
    await espera(6);
  }
  const trabajo = await trabajado() - antes;
  await dedos('touchEnd', []);
  const r = await page.evaluate(() => { const f = window.__f; window.__f = null; return { d: f.slice(1).map((t, i) => t - f[i]), vivo: window.__vivo, ido: window.__ido }; });
  return { ...r, trabajo: trabajo / r.d.length, mediana: mediana(r.d), media: r.d.reduce((t, x) => t + x, 0) / r.d.length };
}
const mediana = (l) => { const o = [...l].sort((a, b) => a - b); return o.length ? (o[(o.length - 1) >> 1] + o[o.length >> 1]) / 2 : NaN; };

// La primera luz: ¿se rehace la foto de la matriz?
const primera = async () => {
  await page.evaluate(() => { window.__e = []; const t0 = performance.now(); let u = t0; const f = () => { const n = performance.now(), e = window.__synthVistaHibrida.estado(); window.__e.push([n - t0, n - u, e.alDia, e.haciendose.length]); u = n; if (window.__e) requestAnimationFrame(f); }; requestAnimationFrame(f); });
  const antes = await page.evaluate(() => window.__synthVistaHibrida.estado().alDia);
  await poner(true);
  await espera(6000);
  const e = await page.evaluate(() => { const e = window.__e; window.__e = null; return e; });
  console.log(`La primera luz: fotos al día ${antes} → mínimo ${Math.min(...e.map((x) => x[2]))}; haciéndose, hasta ${Math.max(...e.map((x) => x[3]))}; fotograma peor ${Math.max(...e.map((x) => x[1])).toFixed(0)} ms, y ${e.filter((x) => x[1] > 50).length} de más de 50 ms`);
};
await primera();
if (SABOTAJE) await page.addStyleTag({ content: '@keyframes sabotaje { to { opacity: 0.5; } } .matriz-cabeceras__linea { animation: sabotaje 1s infinite alternate; }' });
if (FRENO !== '1') await cdp.send('Emulation.setCPUThrottlingRate', { rate: Number(FRENO) });
if (process.env.CSS) await page.addStyleTag({ content: process.env.CSS });
if (process.env.PERFIL) {
  for (const cual of ['sin', 'con', 'sin', 'con'].slice(0, 2 * Number(process.env.PERFIL))) {
    await poner(cual === 'con'); await espera(500);
    console.log(`PERFIL, ${cual}:`);
    const a = await perfil(arrastre);
    console.log(`   ${a.d.length} fotogramas, media ${a.media.toFixed(1)} ms, ${a.trabajo.toFixed(0)} ms de trabajo cada uno, ${a.ido.toFixed(0)} px`);
    await quieta();
  }
} else if (!process.env.SOLO_PRIMERA) {
  const quietas = { sin: [], con: [] }, medianas = { sin: [], con: [] }, medias = { sin: [], con: [] }, trabajos = { sin: [], con: [] }, todos = { sin: [], con: [] };
  await poner(false); await arrastre(); await quieta(); // la primera no cuenta
  for (let n = 0; n < PASADAS; n++) {
    for (const cual of n % 2 ? ['con', 'sin'] : ['sin', 'con']) {
      await poner(cual === 'con');
      await espera(500);
      if (n < 4) quietas[cual].push(await traza(3000));
      const a = await arrastre();
      medianas[cual].push(a.mediana); medias[cual].push(a.media); trabajos[cual].push(a.trabajo); todos[cual].push(...a.d);
      if (n === 0) console.log(`   ${cual}: ${a.d.length} fotogramas, panel vivo en ${a.vivo}`);
      if (a.ido < 300) console.log(`MAL : ${cual}, tanda ${n + 1}: la vista apenas se ha movido (${a.ido.toFixed(0)} px), no mide nada`);
      await quieta();
    }
  }
  for (const c of ['sin', 'con']) console.log(`Quieta, ${c}: ${quietas[c].map((q) => `${q.fotogramas}/${q.entregas}/${q.pintadas}`).join('  ')}  (fotogramas/entregas/pintadas en 3 s)`);
  const de = (c, que) => quietas[c].reduce((t, q) => t + q[que], 0);
  // Los sueltos de una tanda no cuentan: un quinto de más, y más de uno por segundo
  const demas = ['fotogramas', 'entregas', 'pintadas'].filter((q) => de('con', q) > de('sin', q) * 1.2 + 3 * quietas.con.length);
  console.log(demas.length ? `MAL : quieta, con las luces hay más ${demas.map((q) => `${q} (${de('sin', q)} → ${de('con', q)})`).join(' y ')}` : 'BIEN: quieta, ni fotogramas, ni entregas, ni pintadas de más con las luces');
  const cuarto = (l, q) => [...l].sort((a, b) => a - b)[Math.floor(l.length * q)].toFixed(1);
  const parejas = (l) => mediana(l.con.map((m, i) => m - l.sin[i])).toFixed(2);
  for (const c of ['sin', 'con']) console.log(`Moviendo, ${c}: mediana ${mediana(todos[c]).toFixed(2)} ms, de ${cuarto(todos[c], 0.1)} a ${cuarto(todos[c], 0.9)} (nueve de cada diez), ${todos[c].length} fotogramas; por tandas, medianas ${medianas[c].map((m) => m.toFixed(1)).join(' ')}; medias ${medias[c].map((m) => m.toFixed(1)).join(' ')}`);
  for (const c of ['sin', 'con']) console.log(`Trabajo por fotograma, ${c}: ${mediana(trabajos[c]).toFixed(2)} ms de procesador (${trabajos[c].map((m) => m.toFixed(1)).join(' ')})`);
  console.log(`TRABAJO: ${parejas(trabajos)} ms de más por fotograma, la mediana de las parejas`);
  console.log(`DIFERENCIA: ${(mediana(todos.con) - mediana(todos.sin)).toFixed(2)} ms de mediana; por parejas, ${parejas(medianas)} ms de mediana y ${parejas(medias)} ms de media`);
}
await nav.close();
srv.close();
