#!/usr/bin/env node
// En qué se va el gasto, quitando partes: un sonido de ejemplo sonando y, por turnos, sin una cosa cada vez. No por la traza, que abulta lo que mide.
//   node design/coste/quitando.mjs <web> <sonido> [quitar,quitar…|todos]      VUELTAS=3 SEGUNDOS=5
// Cada quitar se mide entre dos de «entero», y lo que se da es la diferencia con ellos.
import { spawn } from 'node:child_process';
import { abrir } from '../tutoriales/servir.mjs';
import { APUNTAR, hilos } from './aplicacion.mjs';
import { CABLES } from './cables.js';

const [web = '../../src', sonido = 'ritmo', cuales] = process.argv.slice(2);
const VUELTAS = Number(process.env.VUELTAS || 3), SEGUNDOS = Number(process.env.SEGUNDOS || 5);
const espera = (ms) => new Promise(r => setTimeout(r, ms));
const marcha = spawn(process.execPath, ['-e', 'for(;;);'], { stdio: 'ignore' });
process.on('exit', () => marcha.kill());

/** Medio segundo largo de lo que gasta el hilo del sonido, en tanto por ciento de un núcleo. */
async function gasto() {
  const suma = () => { const m = new Map(); for (const [k, h] of hilos()) if (/Realtime Audio|AudioWorklet/.test(h.nombre)) m.set(k, h.ns); return m; };
  const a = suma(), t = process.hrtime.bigint(); await espera(SEGUNDOS * 1000);
  const b = suma(), pasa = Number(process.hrtime.bigint() - t);
  return Math.max(...[...b].map(([k, ns]) => 100 * (ns - (a.get(k) ?? 0)) / pasa));
}

if (sonido === 'nada') await 0;
const { page, cerrar } = await abrir({ web, antes: `(${APUNTAR})();(${CABLES})();` });
await page.evaluate(async (id) => {
  const app = window._synthApp;
  await app.ensureAudio(); await app.engine.audioCtx.resume(); await app.engine.ensureWorkletReady();
  if (id !== 'nada') document.dispatchEvent(new CustomEvent('synth:sonidos', { detail: { id } }));
}, sonido);
await espera(6000);
const grupos = await page.evaluate(() => [...window.__grupos()].map(([k, l]) => [k, l.length]));
const total = grupos.reduce((s, [, n]) => s + n, 0);
const llano = (s) => `^${s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`;
const quitar = cuales && cuales !== 'todos' ? cuales.split(',').map(c => [c, c]) : [['todas las ganancias', '^Gain'], ...grupos.sort((a, b) => b[1] - a[1]).map(([k]) => [k, llano(k)])];
const media = (l) => l.reduce((s, x) => s + x, 0) / l.length;
const enteros = [await gasto()];
console.log(`${sonido}: ${total} nodos, entero ${enteros[0].toFixed(1)} %`);
const r = new Map(quitar.map(([k]) => [k, []]));
for (let v = 0; v < VUELTAS; v++) for (const [k, patron] of quitar) {
  const n = await page.evaluate(([p, c]) => window.__quitar(p, c), [patron, process.env.CORTADO]);
  await espera(300);
  const sin = await gasto();
  await page.evaluate(() => window.__volver());
  await espera(300);
  enteros.push(await gasto());
  r.get(k).push([n, media(enteros.slice(-2)) - sin]);
}
console.log(`entero, ${enteros.length} veces: ${media(enteros).toFixed(2)} (de ${Math.min(...enteros).toFixed(2)} a ${Math.max(...enteros).toFixed(2)})`);
for (const [k, l] of [...r].sort((a, b) => media(b[1].map(x => x[1])) - media(a[1].map(x => x[1])))) console.log(`${media(l.map(x => x[1])).toFixed(2).padStart(6)}  ${k} × ${l[0][0]}   (${l.map(x => x[1].toFixed(2)).join(' ')})`);
await cerrar();
process.exit(0);
