#!/usr/bin/env node
// Repite una grabación de órdenes en Chromium sin tarjeta y sin la web: las piezas del navegador y los worklets de hoy. Es contra lo que se compara el motor en C++.
//   node motor/apunta/repetir.mjs <organo|dos-voces|fichero.txt[.gz]> <salida.f32>      un canal detrás de otro, en float32
import { chromium } from 'playwright';
import { createServer } from 'node:http';
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { AZAR } from './azar.js';
import { grabacion } from './grabacion.js';

const AQUI = path.dirname(fileURLToPath(import.meta.url)), WORKLETS = path.join(AQUI, '../../src/assets/js/worklets');

/** Dentro de la página: las órdenes, al navegador, cada tanda al empezar su bloque. */
async function DENTRO({ texto, ficheros, azar, mudos, cada }) {
  const { leer } = await import('/motor/apunta/formato.js'), g = leer(texto), tasa = g.sampleRate;
  const ctx = new OfflineAudioContext(2, g.bloques * 128, tasa), nodos = new Map([[0, ctx.destination]]), fallos = [];
  await ctx.audioWorklet.addModule(URL.createObjectURL(new Blob([azar], { type: 'text/javascript' })));
  for (const f of ficheros) await ctx.audioWorklet.addModule(`/src/assets/js/worklets/${f}`);
  if (mudos.length) await ctx.audioWorklet.addModule(URL.createObjectURL(new Blob([`for (const n of ${JSON.stringify(mudos)}) registerProcessor(n, class extends AudioWorkletProcessor { process() { return true; } });`], { type: 'text/javascript' })));
  const vigia = new AudioWorkletNode(ctx, 'vigia', { numberOfInputs: 0 });
  const entregado = async () => { await new Promise(r => { vigia.port.onmessage = r; vigia.port.postMessage(0); }); await new Promise(r => setTimeout(r, 4)); };
  const param = ({ id, param: k }) => { const n = nodos.get(id); return n.parameters?.get(k) ?? n[k]; };
  const HACE = {
    n(o) {
      if (o.pieza !== 'worklet') { nodos.set(o.id, new window[o.pieza](ctx, o.opciones)); return; }
      const n = new AudioWorkletNode(ctx, o.nombre, { numberOfInputs: o.entradas, numberOfOutputs: o.salidas, ...o.canales && { outputChannelCount: o.canales }, processorOptions: o.opciones });
      n.onprocessorerror = (e) => fallos.push(`${o.nombre}: ${e.message}`); nodos.set(o.id, n);
    },
    v(o) { nodos.get(o.id)[o.propiedad] = o.valor; },
    p(o) { param(o).value = o.valor; },
    e(o) { param(o)[o.cita](...o.args); },
    '+'(o) { if (o.a.param) nodos.get(o.de).connect(param(o.a), o.salida); else nodos.get(o.de).connect(nodos.get(o.a.id), o.salida, o.a.entrada); },
    '-'(o) { if (o.a.param) nodos.get(o.de).disconnect(param(o.a), o.salida); else nodos.get(o.de).disconnect(nodos.get(o.a.id), o.salida, o.a.entrada); },
    s(o) { nodos.get(o.id)[o.cuando](o.t); },
    m(o) { nodos.get(o.id).port.postMessage(o.mensaje); },
    k() {}
  };
  const porBloque = Map.groupBy(g.tandas, t => t.bloque);
  const entra = async (b) => { for (const t of porBloque.get(b) ?? []) for (const o of t.ordenes) HACE[o.que](o); await entregado(); };
  const cortes = new Set(); if (cada) for (let b = cada; b < g.bloques; b += cada) cortes.add(b);
  for (const b of new Set([...porBloque.keys(), ...cortes])) if (b > 0 && b < g.bloques) ctx.suspend(b * 128 / tasa).then(async () => {
    if (Math.round(ctx.currentTime * tasa / 128) !== b) fallos.push(`parado fuera del bloque ${b}`);
    if (cortes.has(b)) await window.__marca(b);
    await entra(b).catch(e => fallos.push(`bloque ${b}: ${e.stack}`)); ctx.resume();
  });
  await entra(0);
  await window.__marca?.('empieza');
  const s = await ctx.startRendering();
  await window.__marca?.('acaba');
  const canal = (c) => { const x = s.getChannelData(c), b = new Uint8Array(x.buffer, x.byteOffset, x.byteLength); let t = ''; for (let i = 0; i < b.length; i += 8190) t += btoa(String.fromCharCode(...b.subarray(i, i + 8190))); return t; };
  return { canales: [canal(0), canal(1)], fallos };
}

export const deBase64 = (s) => { const b = Buffer.from(s, 'base64'); return new Float32Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.length)); };

/** `mudos`: los worklets que se cambian por uno que no hace nada. `marca`: a quién se avisa al empezar y al acabar de tocar (gasto.mjs); con `cada`, también cada tantos bloques, con el número del bloque y el sonido parado.
 * @returns {Promise<Float32Array[]>} los dos canales */
export async function repetir(texto, { navegador, mudos = [], marca, cada = 0 } = {}) {
  const n = navegador ?? await chromium.launch(), raiz = path.join(AQUI, '../..');
  // Con servidor: a lo que pide un worklet, `page.route` no llega
  const srv = createServer((q, r) => {
    const u = new URL(q.url, 'http://x').pathname; if (u === '/') { r.writeHead(200, { 'Content-Type': 'text/html' }).end('<!doctype html>'); return; }
    try { const b = readFileSync(path.join(raiz, u)); r.writeHead(200, { 'Content-Type': 'text/javascript' }).end(b); } catch { r.writeHead(404).end(); }
  });
  await new Promise(r => srv.listen(0, '127.0.0.1', r));
  try {
    const page = await n.newPage();
    await page.goto(`http://127.0.0.1:${srv.address().port}/`);
    if (marca) await page.exposeFunction('__marca', marca);
    const usa = new Set([...texto.matchAll(/^n \d+ worklet (\S+)/gm)].map(m => m[1]).filter(m => !mudos.includes(m)));
    const ficheros = readdirSync(WORKLETS).filter(f => f.endsWith('.js') && [...readFileSync(path.join(WORKLETS, f), 'utf8').matchAll(/registerProcessor\(\s*'([^']+)'/g)].some(m => usa.has(m[1])));
    const { canales, fallos } = await page.evaluate(DENTRO, { texto, ficheros, azar: AZAR, mudos, cada: marca ? cada : 0 });
    await page.close();
    if (fallos.length) throw new Error(`la repetición falla: ${fallos.slice(0, 5).join(' | ')}`);
    return canales.map(deBase64);
  } finally { srv.close(); srv.closeAllConnections(); if (!navegador) await n.close(); }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const [, , cual, salida] = process.argv;
  if (!cual || !salida) { console.error('node motor/apunta/repetir.mjs <grabación> <salida.f32>'); process.exit(2); }
  const canales = await repetir(grabacion(cual));
  writeFileSync(salida, Buffer.concat(canales.map(c => Buffer.from(c.buffer))));
  console.log(`${canales.length} canales de ${canales[0].length} muestras`);
}
