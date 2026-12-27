#!/usr/bin/env node
// En qué se va el gasto, quitando partes: un sonido de ejemplo sonando y, por turnos, sin una cosa cada vez. No por la traza, que abulta lo que mide.
//   node design/coste/quitando.mjs <web> <sonido> [quitar,quitar…|todos]      VUELTAS=3 SEGUNDOS=5
// Cada quitar se mide entre dos de «entero», y lo que se da es la diferencia con ellos.
import { spawn } from 'node:child_process';
import { abrir } from '../tutoriales/servir.mjs';
import { APUNTAR, hilos } from './aplicacion.mjs';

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

/** Lo que se ejecuta en la página: apunta los cables con su salida y su entrada, y sabe quitar un nodo dejando pasar por derecho lo que le llega. */
const CABLES = () => {
  const cables = window.__cables = new Map(), P = AudioNode.prototype, { connect, disconnect } = P;   // los de aplicacion.mjs, que siguen contando
  const de = (n) => { if (!cables.has(n)) cables.set(n, []); return cables.get(n); };
  P.connect = function (a, o = 0, i = 0) { const l = de(this); if (!l.some(c => c[0] === a && c[1] === o && c[2] === i)) l.push([a, o, i]); return connect.call(this, a, ...a instanceof AudioParam ? [o] : [o, i]); };
  P.disconnect = function (a, o, i) {
    const l = de(this);
    if (typeof a === 'number') cables.set(this, l.filter(c => c[1] !== a));
    else cables.set(this, a === undefined ? [] : l.filter(c => c[0] !== a || (o !== undefined && c[1] !== o) || (i !== undefined && c[2] !== i)));
    return disconnect.call(this, ...(a instanceof AudioParam ? [a, o] : [a, o, i]).filter(x => x !== undefined));
  };
  const nombre = (n) => (n.__nombre ?? n.constructor.name.replace('Node', '')) + ` (${n.__origen})`;
  const deQuien = new WeakMap();
  /** Los nodos que tira la salida, por de dónde salen. */
  window.__grupos = () => {
    const entran = new Map();
    for (const n of cables.keys()) { if (n.parameters) for (const p of n.parameters.values()) deQuien.set(p, n); for (const k in n) if (n[k] instanceof AudioParam) deQuien.set(n[k], n); }
    for (const [n, l] of cables) for (const [a] of l) { const d = a instanceof AudioParam ? deQuien.get(a) ?? a : a; if (!entran.has(d)) entran.set(d, []); entran.get(d).push(n); }
    const suelto = (n) => (n instanceof AudioWorkletNode || n instanceof AnalyserNode) && !cables.get(n)?.length;
    const vivos = new Set(), cola = [...new Set([...entran.keys(), ...cables.keys()])].filter(n => n instanceof AudioDestinationNode || suelto(n));
    while (cola.length) { const n = cola.pop(); if (vivos.has(n)) continue; vivos.add(n); cola.push(...entran.get(n) ?? []); }
    const g = new Map();
    for (const n of vivos) if (n instanceof AudioNode && !(n instanceof AudioDestinationNode)) { const k = nombre(n); if (!g.has(k)) g.set(k, []); g.get(k).push(n); }
    return g;
  };
  /** Quita esos nodos: lo que entraba en cada uno va a donde iba él. Devuelve cómo ponerlos otra vez. */
  window.__quitar = (patron, corto) => {
    const nodos = [...window.__grupos()].filter(([k]) => new RegExp(patron).test(k)).flatMap(([, l]) => l), hecho = [];
    const quita = (n, c) => { try { n.disconnect(...c); } catch { return; } hecho.push(() => n.connect(...c)); }, pon = (n, c) => { if (cables.get(n)?.some(d => d.every((x, i) => x === c[i]))) return; n.connect(...c); hecho.push(() => n.disconnect(...c)); };
    for (const n of nodos) {
      const van = [...cables.get(n) ?? []], vienen = [...cables].flatMap(([m, l]) => l.filter(c => c[0] === n).map(c => [m, c]));
      if (!corto) for (const [m, [, o]] of vienen) for (const [a, , i] of van) pon(m, [a, o, i]);
      for (const [m, c] of vienen) quita(m, [...c]);
      if (n instanceof AudioWorkletNode || n instanceof AnalyserNode) pon(n, [window.__aparte ??= new GainNode(n.context), 0, 0]);   // sin ningún cable, el navegador lo seguiría ejecutando
      for (const c of van) quita(n, [...c]);
    }
    window.__volver = () => { while (hecho.length) hecho.pop()(); };
    return nodos.length;
  };
};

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
