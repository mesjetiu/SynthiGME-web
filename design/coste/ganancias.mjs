#!/usr/bin/env node
// Qué hay entre worklet y worklet: cada nodo despierto que no es un worklet, de qué línea sale, lo que vale, si alguien lo mueve, lo que lleva,
// y los cables que entran en un worklet sin llevar nada.
//   node design/coste/ganancias.mjs <web> <sonido|nada> [sonido…]
// «Nivel» es el pico en tres segundos, con un analizador puesto un momento. Los canales, contados siguiendo los cables: el navegador no los dice.
import { abrir } from '../tutoriales/servir.mjs';
import { APUNTAR } from './aplicacion.mjs';
import { CABLES } from './cables.js';

const [web = '../../src', ...sonidos] = process.argv.slice(2);
const espera = (ms) => new Promise(r => setTimeout(r, ms));

/** Apunta cuántas veces se ha tocado cada parámetro, y con cuántos canales se hizo cada worklet. */
const TOQUES = () => {
  const toques = window.__toques = new WeakMap(), P = AudioParam.prototype, mas = (p) => toques.set(p, (toques.get(p) ?? 0) + 1);
  for (const k of ['setValueAtTime', 'linearRampToValueAtTime', 'exponentialRampToValueAtTime', 'setTargetAtTime', 'setValueCurveAtTime', 'cancelScheduledValues', 'cancelAndHoldAtTime']) {
    const f = P[k]; if (f) P[k] = function (...a) { mas(this); return f.apply(this, a); };
  }
  const Real = window.AudioWorkletNode;
  window.AudioWorkletNode = class AudioWorkletNode extends Real { constructor(c, n, o) { super(c, n, o); this.__salidas = o?.outputChannelCount; } };
};

const MIRAR = async () => {
  const ctx = window._synthApp.engine.audioCtx, cables = window.__cables, vivos = [...window.__grupos().values()].flat().filter(n => n.context === ctx);
  const dueño = new Map();
  for (const n of vivos) { if (n.parameters) for (const [k, p] of n.parameters) dueño.set(p, [n, k]); else for (const k in n) if (n[k] instanceof AudioParam) dueño.set(n[k], [n, k]); }
  const entran = new Map(vivos.map(n => [n, []]));
  for (const n of vivos) for (const [a, o, i] of cables.get(n) ?? []) {
    const [d, k] = a instanceof AudioParam ? dueño.get(a) ?? [] : [a, i];
    if (entran.has(d)) entran.get(d).push([n, o, k]);
  }
  const canales = new Map(), salen = (n, o = 0) => {
    if (n instanceof AudioWorkletNode) return n.__salidas?.[o] ?? 1;
    if (n instanceof ChannelSplitterNode) return 1;
    if (n instanceof ChannelMergerNode) return n.numberOfInputs;
    if (canales.has(n)) return canales.get(n);
    canales.set(n, 1);
    const c = Math.max(1, ...(entran.get(n) ?? []).filter(([, , k]) => typeof k === 'number').map(([m, s]) => salen(m, s)));
    canales.set(n, n.channelCountMode === 'explicit' ? n.channelCount : c);
    return canales.get(n);
  };
  // El pico de cada salida viva
  const picos = new Map(), clave = (n, o) => { if (!picos.has(n)) picos.set(n, {}); return picos.get(n)[o] ??= { pico: 0 }; };
  const nada = new GainNode(ctx, { gain: 0 }), puestos = [];
  nada.connect(ctx.destination);
  for (const n of vivos) for (const o of new Set((cables.get(n) ?? []).map(c => c[1]))) {
    const e = clave(n, o), a = new AnalyserNode(ctx, { fftSize: 8192, smoothingTimeConstant: 0 });
    n.connect(a, o); a.connect(nada); puestos.push([n, a, o, e]);
  }
  const b = new Float32Array(8192);
  for (const fin = performance.now() + 3000; performance.now() < fin;) { for (const [, a, , e] of puestos) { a.getFloatTimeDomainData(b); for (const x of b) if (Math.abs(x) > e.pico) e.pico = Math.abs(x); } await new Promise(r => setTimeout(r, 100)); }
  for (const [n, a, o] of puestos) { n.disconnect(a, o); a.disconnect(); }
  nada.disconnect();
  const id = new Map(vivos.map((n, i) => [n, i])), nombre = (n) => `${n.__nombre ?? n.constructor.name.replace('Node', '')}#${id.get(n) ?? '·'}`;
  const nivel = (n, o) => { const p = picos.get(n)?.[o]?.pico; return p === undefined ? '' : p === 0 ? '0' : p.toPrecision(2); };
  const sueltos = [], worklets = [];
  for (const n of vivos) {
    const de = entran.get(n), van = (cables.get(n) ?? []).filter(([a]) => entran.has(a) || dueño.has(a) || a instanceof AudioDestinationNode);
    const vaA = van.map(([a, o, i]) => a instanceof AudioParam ? `${nombre(dueño.get(a)[0])}.${dueño.get(a)[1]}` : `${nombre(a)}${o || i ? `[${o}→${i}]` : ''}`).join(' ');
    if (n instanceof AudioWorkletNode) worklets.push({ quien: nombre(n), origen: n.__origen, entra: de.map(([m, o, k]) => `${k}:${nombre(m)}(${nivel(m, o)})`).join(' '), params: n.parameters.size, conCable: de.filter(([, , k]) => typeof k === 'string').length, sinSenal: de.filter(([m, o]) => nivel(m, o) === '0').length });
    else sueltos.push({ quien: nombre(n), origen: n.__origen, vale: n.gain ? +n.gain.value.toPrecision(3) : '', toques: n.gain ? window.__toques.get(n.gain) ?? 0 : '', mueve: de.filter(([, , k]) => typeof k === 'string').length, canales: salen(n), nivel: nivel(n, 0), deQuien: de.filter(([, , k]) => typeof k === 'number').map(([m, o]) => nombre(m) + (o ? `[${o}]` : '')).join(' '), vaA });
  }
  return { sueltos, worklets, total: vivos.length };
};

for (const sonido of sonidos.length ? sonidos : ['ritmo']) {
  const { page, cerrar } = await abrir({ web, antes: `(${APUNTAR})();(${CABLES})();(${TOQUES})();` });
  await page.evaluate(async (id) => {
    const app = window._synthApp;
    await app.ensureAudio(); await app.engine.audioCtx.resume(); await app.engine.ensureWorkletReady();
    if (id !== 'nada') document.dispatchEvent(new CustomEvent('synth:sonidos', { detail: { id } }));
  }, sonido);
  await espera(6000);
  const { sueltos, worklets, total } = await page.evaluate(MIRAR);
  const g = sueltos.filter(n => n.vale !== '');
  console.log(`\n## ${sonido}: ${total} nodos despiertos, ${worklets.length} worklets y ${g.length} ganancias; valen 1 y nada las mueve por cable, ${g.filter(n => n.vale === 1 && !n.mueve).length}; mudas, ${g.filter(n => n.nivel === '0').length}`);
  for (const n of sueltos.sort((a, b) => a.origen < b.origen ? -1 : 1)) console.log(`${n.quien.padEnd(12)} ${String(n.origen).padEnd(44)} vale ${String(n.vale).padEnd(7)} toques ${String(n.toques).padEnd(3)} cable ${n.mueve} ch ${n.canales} nivel ${n.nivel.padEnd(8)} ${n.deQuien} → ${n.vaA}`);
  for (const w of worklets) console.log(`W ${w.quien.padEnd(28)} ${w.origen} · ${w.params} parámetros, ${w.conCable} con cable · cables sin señal ${w.sinSenal} · ${w.entra}`);
  await cerrar();
}
process.exit(0);
