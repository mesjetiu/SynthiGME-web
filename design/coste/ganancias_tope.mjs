#!/usr/bin/env node
// Cuánto se ganaría como mucho quitando ganancias, sin tocar el Synthi: por turnos, sin unas y con todas. El origen de cada una, en ganancias.mjs.
//   node design/coste/ganancias_tope.mjs <web> [sonido…]      VUELTAS=6 SEGUNDOS=5
import { spawn } from 'node:child_process';
import { abrir } from '../tutoriales/servir.mjs';
import { APUNTAR, hilos } from './aplicacion.mjs';
import { CABLES } from './cables.js';

const [web = '../../src', ...sonidos] = process.argv.slice(2);
const VUELTAS = Number(process.env.VUELTAS || 6), SEGUNDOS = Number(process.env.SEGUNDOS || 5);
const espera = (ms) => new Promise(r => setTimeout(r, ms));
const marcha = spawn(process.execPath, ['-e', 'for(;;);'], { stdio: 'ignore' });
process.on('exit', () => marcha.kill());
async function gasto() {
  const suma = () => { const m = new Map(); for (const [k, h] of hilos()) if (/Realtime Audio|AudioWorklet/.test(h.nombre)) m.set(k, h.ns); return m; };
  const a = suma(), t = process.hrtime.bigint(); await espera(SEGUNDOS * 1000);
  const b = suma(), pasa = Number(process.hrtime.bigint() - t);
  return Math.max(...[...b].map(([k, ns]) => 100 * (ns - (a.get(k) ?? 0)) / pasa));
}
/** Los montones: a cero (el cable no lleva nada), los latidos, y las que valen 1 y dejan pasar. Los sumadores que guardan una curva, aparte. */
const QUITAR = (cual) => {
  const todos = [...window.__grupos().values()].flat().filter(n => n instanceof GainNode), vale = (n) => n.gain.value, es = (n, re) => re.test(n.__origen);
  const con = new Set([...window.__cables].flatMap(([, l]) => l.map(c => c[0])));
  const montones = {
    ceros: (n) => es(n, /^core\/(engine|reparto)/) && (vale(n) === 0 || !con.has(n)),
    latidos: (n) => es(n, /^utils\/latido/),
    unos: (n) => vale(n) === 1 && !es(n, /^core\/engine\.js:(192|47[24])\b/) && !(es(n, /^core\/(engine|reparto)/) && !con.has(n)),
  };
  const elige = cual === 'todas' ? () => true : (n) => cual.split('+').some(c => montones[c](n));
  return window.__quitarNodos(todos.filter(elige), (n) => vale(n) === 0 || es(n, /^utils\/latido/));
};
const media = (l) => l.reduce((s, x) => s + x, 0) / l.length;
for (const sonido of sonidos.length ? sonidos : ['ritmo']) {
  const { page, cerrar } = await abrir({ web, antes: `(${APUNTAR})();(${CABLES})();` });
  await page.evaluate(async (id) => {
    const app = window._synthApp;
    await app.ensureAudio(); await app.engine.audioCtx.resume(); await app.engine.ensureWorkletReady();
    if (id !== 'nada') document.dispatchEvent(new CustomEvent('synth:sonidos', { detail: { id } }));
  }, sonido);
  await espera(6000);
  const cuales = (process.env.CUALES || 'ceros,latidos,unos,ceros+latidos+unos,todas').split(','), r = new Map(cuales.map(c => [c, []])), n = {};
  const enteros = [await gasto()];
  for (let v = 0; v < VUELTAS; v++) for (const c of cuales) {
    n[c] = await page.evaluate(`(${QUITAR})(${JSON.stringify(c)})`);
    await espera(300);
    const sin = await gasto();
    await page.evaluate(() => window.__volver());
    await espera(300);
    enteros.push(await gasto());
    r.get(c).push(media(enteros.slice(-2)) - sin);
  }
  console.log(`${sonido}: entero, ${enteros.length} veces: ${media(enteros).toFixed(2)} (de ${Math.min(...enteros).toFixed(2)} a ${Math.max(...enteros).toFixed(2)})`);
  for (const [c, l] of r) console.log(`  sin ${c} (${n[c]}): baja ${media(l).toFixed(2)}   (${l.map(x => x.toFixed(2)).join(' ')})`);
  await cerrar();
}
process.exit(0);
