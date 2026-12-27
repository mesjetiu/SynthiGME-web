#!/usr/bin/env node
// Lo que cuesta girar la llave: cuánto tarda en poder sonar, lo que se para la pantalla, la memoria y lo que gasta después, sin tocar nada.
//   node design/coste/encendiendo.mjs <web> [frenar la pantalla=1] [segundos=60]     una página nueva, abierta apagada
// Con y sin utils/calentar.js, alternando páginas, dice lo que añaden las copias. La memoria, la del proceso de la página (PSS); el gasto,
// en milésimas de un núcleo: el hilo del sonido, y todos los del navegador.
import { readFileSync } from 'node:fs';
import { abrir } from '../tutoriales/servir.mjs';
import { hilos } from './aplicacion.mjs';

const [web = '../../src', pantalla = '1', dura = '60'] = process.argv.slice(2), espera = (t) => new Promise(r => setTimeout(r, t));
const antes = () => {
  const De = window.AudioWorkletNode; window.__copias = 0; window.__largas = [];
  window.AudioWorkletNode = class AudioWorkletNode extends De { constructor(...a) { super(...a); if (/utils\/calentar\.js/.test(new Error().stack)) window.__copias++; } };
  new PerformanceObserver((l) => { for (const e of l.getEntries()) window.__largas.push([e.startTime, e.duration]); }).observe({ type: 'longtask' });
};
const { page, cerrar, errores } = await abrir({ web, antes, almacen: { 'synthigme-latency-mode': '0.1', 'synthigme-encender-al-abrir': 'false' } });
const suena = ([, h]) => /Realtime Audio/.test(h.nombre), suma = (l) => l.reduce((s, [, h]) => s + h.ns, 0) / 1e6;
const gasto = () => { const l = [...hilos()]; return { t: performance.now(), sonido: suma(l.filter(suena)), todo: suma(l) }; };
let proceso;
const mega = () => (proceso ? Number(readFileSync(`/proc/${proceso}/smaps_rollup`, 'utf8').match(/^Pss: +(\d+)/m)[1]) / 1024 : NaN);
const entre = (a, b) => `${(1000 * (b.sonido - a.sonido) / (b.t - a.t)).toFixed(1)} y ${(1000 * (b.todo - a.todo) / (b.t - a.t)).toFixed(0)}`;
try {
  await espera(4000);
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('HeapProfiler.collectGarbage');
  // El de la página es, de los del navegador, el que más memoria tiene en la suya: el que lleva los hilos de los worklets
  const de = [...hilos()].map(([k, h]) => [k.split('/')[0], h.nombre]).filter(([, n]) => /AudioWorklet|Compositor$/.test(n)).map(([p]) => p);
  proceso = [...new Set(de)].map(p => [p, Number(readFileSync(`/proc/${p}/smaps_rollup`, 'utf8').match(/^Pss: +(\d+)/m)[1])]).sort((a, b) => b[1] - a[1])[0]?.[0];
  const m = [mega()], g0 = gasto();
  if (+pantalla > 1) await cdp.send('Emulation.setCPUThrottlingRate', { rate: +pantalla });
  const llave = await page.evaluate(async () => {
    const app = window._synthApp, c0 = app.engine.audioCtx?.currentTime ?? 0, t = performance.now();
    document.dispatchEvent(new CustomEvent('synth:alternarEncendido', { detail: { encendido: true } }));
    const bloqueo = performance.now() - t, pasa = () => new Promise(r => { const k = new MessageChannel(); k.port1.onmessage = r; k.port2.postMessage(0); });
    while (!(app.engine.audioCtx?.state === 'running' && app.engine.workletReady && app.engine.audioCtx.currentTime > c0)) await pasa();
    const listo = performance.now() - t; await new Promise(r => setTimeout(r, 3000));
    const l = window.__largas.filter(([a]) => a >= t - 1);
    return { bloqueo, listo, larga: Math.max(0, ...l.map(([, d]) => d)), larguras: l.reduce((s, [, d]) => s + Math.max(0, d - 50), 0), copias: window.__copias };
  });
  if (+pantalla > 1) await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
  const g1 = gasto(); m.push(mega());
  await espera(2000); const a = gasto(); await espera(10000); const b = gasto(); m.push(mega());
  await espera(Math.max(0, +dura * 1000 - 25000)); const c = gasto(); await espera(10000); const d = gasto(); m.push(mega());
  await cdp.send('HeapProfiler.collectGarbage'); await espera(500); m.push(mega());
  console.log(JSON.stringify({ copias: llave.copias, listo: +llave.listo.toFixed(0), larga: +llave.larga.toFixed(0), paradas: +llave.larguras.toFixed(0), calentando: +(g1.sonido - g0.sonido).toFixed(0), memoria: m.map(x => +x.toFixed(1)), reposo: entre(a, b), luego: entre(c, d), errores: errores.map(e => e.slice(0, 80)) }));
} finally { await cerrar(); }
process.exit(0);
