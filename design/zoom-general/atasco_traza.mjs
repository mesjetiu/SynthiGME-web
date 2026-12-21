#!/usr/bin/env node
// Lee la traza de trazar_movil.mjs con MANUAL (gestos hechos con los dedos) y dice, de cada vuelta
// (alejarse), cuánto se esperó acercado antes, su peor fotograma, cuántas imágenes nuevas creó la
// tarjeta (SharedImage: teselas de pintar) y, en el hueco mayor entre dos pintados, qué la ocupó.
// Uso:  node --max-old-space-size=8000 design/zoom-general/atasco_traza.mjs <traza.json>
//       (lee también <traza>.vueltas.json, que deja el mismo guion)
import { readFileSync } from 'node:fs';
const [TRAZA] = process.argv.slice(2);
const ev = JSON.parse(readFileSync(TRAZA, 'utf8')).traceEvents;
const gestos = JSON.parse(readFileSync(TRAZA.replace(/\.json$/, '.vueltas.json'), 'utf8'));
const hilos = new Map();
for (const e of ev) if (e.name === 'thread_name') hilos.set(`${e.pid}:${e.tid}`, e.args.name);
const marcas = ev.filter(e => e.name?.startsWith('gesto-')).sort((a, b) => a.ts - b.ts);
const pintados = ev.filter(e => e.name === 'Graphics.Pipeline.DrawAndSwap').sort((a, b) => a.ts - b.ts);
const entre = (lo, hi, nombre) => ev.filter(e => e.name === nombre && e.ts > lo && e.ts < hi);
for (let i = 1; i < marcas.length; i++) {
  const g = gestos[i];
  if (g.a > g.de) continue;                                  // solo las vueltas
  // La marca llega hasta 150 ms tarde: el principio y la espera son aproximados
  const fin = marcas[i].ts, inicio = fin - g.dur * 1000, espera = (inicio - marcas[i - 1].ts) / 1e6;
  const nuevas = entre(inicio - 1e5, fin, 'SharedImageStub::OnCreateSharedImage');
  console.log(`gesto ${i + 1} · ×${g.de.toFixed(1)}→×${g.a.toFixed(1)} · espera acercado ≈ ${espera.toFixed(1)} s · peor ${Math.round(g.peor)} ms · imágenes nuevas en la tarjeta ${nuevas.length}${nuevas[0] ? ` (${nuevas[0].args.width}×${nuevas[0].args.height})` : ''}`);
  if (g.peor < 100) continue;
  const p = pintados.filter(e => e.ts > inicio - 3e5 && e.ts < fin);
  let h = null;
  for (let k = 1; k < p.length; k++) if (!h || p[k].ts - p[k - 1].ts > h.b - h.a) h = { a: p[k - 1].ts, b: p[k].ts };
  if (!h) continue;
  console.log(`   hueco mayor entre pintados: ${((h.b - h.a) / 1000).toFixed(0)} ms; lo que más ocupa en él:`);
  const suma = new Map();
  for (const e of ev) {
    if (e.ph !== 'X' || e.ts < h.a || e.ts > h.b) continue;
    const k = `${hilos.get(`${e.pid}:${e.tid}`)} · ${e.name}`;
    const o = suma.get(k) || { n: 0, ms: 0 };
    o.n++; o.ms += e.dur / 1000; suma.set(k, o);
  }
  for (const [k, o] of [...suma].filter(([k]) => !/RunTask|Scheduler::|ExecuteDeferred|CommandBuffer|AudioWorklet/.test(k)).sort((a, b) => b[1].ms - a[1].ms).slice(0, 5)) {
    console.log(`     ${o.ms.toFixed(0).padStart(5)} ms en ${String(o.n).padStart(3)}×  ${k}`);
  }
}
