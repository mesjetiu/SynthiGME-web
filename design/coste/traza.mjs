#!/usr/bin/env node
// En qué se va el tiempo del hilo de audio, función a función, con la aplicación entera (traza de Chromium).
//   node design/coste/traza.mjs <montaje> [web=../../src] [cuántas filas=30]
import { readFileSync } from 'node:fs';
import { abrir } from '../tutoriales/servir.mjs';
import { montar } from './aplicacion.mjs';
import { MONTAJES } from './montajes.mjs';

const [nombre = 'normal', web = '../../src', filas = 30] = process.argv.slice(2);
const DURA = 4000;
/** La de aquí o, con TRAZA=<fichero>, la que se haya cogido en un móvil (capacitor/pruebas/sonidos.mjs). */
const traceEvents = process.env.TRAZA ? JSON.parse(readFileSync(process.env.TRAZA)).traceEvents : await trazar();
async function trazar() {
  const { page, ctx, cerrar } = await abrir({ web });
  await montar(page, MONTAJES[nombre]);
  await new Promise(r => setTimeout(r, 3000));
  const nav = ctx.browser();
  await nav.startTracing(page, { categories: ['disabled-by-default-v8.cpu_profiler', 'disabled-by-default-webaudio.audionode'] });
  await new Promise(r => setTimeout(r, DURA));
  const { traceEvents } = JSON.parse((await nav.stopTracing()).toString());
  await cerrar();
  return traceEvents;
}

const hilo = traceEvents.find(e => e.name === 'thread_name' && /AudioWorklet/.test(e.args.name))?.tid;
const nodos = new Map(), gasta = new Map(), ficheros = new Map(), perfiles = new Map();
let total = 0;
const suma = (m, k, v) => m.set(k, (m.get(k) ?? 0) + v);
for (const e of traceEvents) {
  if (e.name === 'Profile' && e.tid === hilo) perfiles.set(e.id, new Map());
  if (e.name === 'ProfileChunk' && perfiles.has(e.id)) {
    const arbol = perfiles.get(e.id), { cpuProfile = {}, timeDeltas = [] } = e.args.data;
    for (const n of cpuProfile.nodes ?? []) arbol.set(n.id, n.callFrame);
    (cpuProfile.samples ?? []).forEach((id, i) => {
      const f = arbol.get(id); if (!f) return;
      total += timeDeltas[i];
      if (f.functionName === '(idle)') return;
      const de = (f.url ?? '').split('/').pop().replace('.worklet.js', '');
      suma(gasta, `${f.functionName || '(sin nombre)'} ${de}${f.lineNumber > 0 ? ':' + (f.lineNumber + 1) : ''}`, timeDeltas[i]);
      suma(ficheros, de || f.functionName, timeDeltas[i]);
    });
  }
}
// Lo que gasta el navegador de su cuenta: el tiempo de cada suceso, sin lo que lleva dentro
const NAVEGADOR = { 'RealtimeAudioDestinationHandler::Render': 'recorrer el grafo', 'AudioHandler::ProcessIfNecessary': 'juntar entradas y parámetros', 'AudioWorkletHandler::Process': 'entrar en los worklets' };
const pila = [];
const cerrarHasta = (ts) => { while (pila.length && pila.at(-1).fin <= ts) { const x = pila.pop(); suma(nodos, NAVEGADOR[x.name] ?? x.name, x.propio); veces.set(NAVEGADOR[x.name] ?? x.name, (veces.get(NAVEGADOR[x.name] ?? x.name) ?? 0) + 1); } };
const veces = new Map();
for (const e of traceEvents.filter(e => e.tid === hilo && e.ph === 'X' && e.dur !== undefined).sort((a, b) => a.ts - b.ts || b.dur - a.dur)) {
  cerrarHasta(e.ts);
  if (pila.length) pila.at(-1).propio -= e.dur;
  pila.push({ name: e.name, fin: e.ts + e.dur, propio: e.dur });
}
cerrarHasta(Infinity);
// Con la traza puesta todo va algo más lento: valen las proporciones; el total, el de aplicacion.mjs
const lista = (titulo, m, n, entre) => console.log(`${titulo}\n` + [...m].sort((a, b) => b[1] - a[1]).slice(0, n).map(([k, v]) => `  ${(100 * v / entre).toFixed(2).padStart(6)} %  ${k}`).join('\n'));
console.log(`${nombre}, en % del hilo de audio`);
lista('por fichero', ficheros, 24, total);
lista('por función', gasta, Number(filas), total);
lista('tiempo propio de cada suceso', nodos, 9, DURA * 1000);
console.log('  veces por bloque:', [...veces].filter(([k]) => /Handler|worklet|entradas/.test(k)).map(([k, v]) => `${k} ${(v / veces.get('recorrer el grafo')).toFixed(0)}`).join(', '));
process.exit(0);
