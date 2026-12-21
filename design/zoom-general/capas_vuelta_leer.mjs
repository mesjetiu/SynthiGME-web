#!/usr/bin/env node
// Lee la salida de capas_vuelta.mjs: por cada ida y cada vuelta, las teselas que se pintan (RasterTask,
// que lleva la capa) agrupadas por capa, con el elemento que la crea, su tamaño y su escala según
// LayerTree; y, de la vuelta, cómo van la escala y las clases de #viewportInner fotograma a fotograma.
// Uso:  node --max-old-space-size=8000 design/zoom-general/capas_vuelta_leer.mjs <salida.json> [ventana_ms=1500]
import { readFileSync } from 'node:fs';
const [SALIDA, VENTANA = '1500'] = process.argv.slice(2);
const s = JSON.parse(readFileSync(SALIDA, 'utf8'));
const ev = s.traza;
console.log(`${s.chrome} · ventana ${s.ventana}`);
const marcas = [];
const vistas = new Set();
for (const e of ev.filter(e => /^(ida|vuelta)-\d+(\.\d+)?$/.test(e.name || '')).sort((a, b) => a.ts - b.ts)) {
  if (!vistas.has(e.name)) { vistas.add(e.name); marcas.push(e); }
}
const tareas = ev.filter(e => e.name === 'RasterTask' && e.ph === 'X' && e.args?.tileData);
const flush = ev.filter(e => e.ph === 'X' && e.name === 'RasterDecoderImpl::DoEndRasterCHROMIUM');
for (const m of marcas) {
  const n = Number(m.name.split('-')[1]);
  const vuelta = s.vueltas.find(v => v.v === Math.floor(n));
  const capas = new Map();
  for (const c of [...(s.capasVistas || []), ...(vuelta?.antes || []), ...(vuelta?.despues || [])]) capas.set(String(c.id), c);
  const lo = m.ts, hi = m.ts + Number(VENTANA) * 1000;
  const porCapa = new Map();
  for (const t of tareas) {
    if (t.ts < lo || t.ts > hi) continue;
    const id = String(t.args.tileData.layerId);
    const r = porCapa.get(id) || { n: 0, ms: 0, baja: 0 };
    r.n++; r.ms += t.dur / 1000;
    if (t.args.tileData.tileResolution !== 'HIGH_RESOLUTION') r.baja++;
    porCapa.set(id, r);
  }
  const gpu = flush.filter(e => e.ts > lo && e.ts < hi).reduce((a, e) => a + e.dur, 0) / 1000;
  const total = [...porCapa.values()].reduce((a, r) => a + r.n, 0);
  console.log(`\n== ${m.name}: ${total} teselas, ${gpu.toFixed(0)} ms de pintar en la tarjeta`);
  for (const [id, r] of [...porCapa].sort((a, b) => b[1].n - a[1].n)) {
    const c = capas.get(id);
    const a = vuelta?.antes.find(x => String(x.id) === id), d = vuelta?.despues.find(x => String(x.id) === id);
    const desc = c ? `${c.w}×${c.h} ${c.nodo || '(sin nodo)'} · escala ${a ? a.escala.toFixed(3) : '-'}→${d ? d.escala.toFixed(3) : (c.escala?.toFixed(3) ?? '-')} · pintada ${a?.pintada ?? '-'}→${d?.pintada ?? '-'}` : '(capa que no sale en LayerTree)';
    console.log(`  ${String(r.n).padStart(4)} teselas${r.baja ? ` (${r.baja} baja)` : ''} · capa ${id} · ${desc}`);
  }
  const bins = new Array(Math.ceil(Number(VENTANA) / 100)).fill(0);
  for (const t of tareas) if (t.ts >= lo && t.ts < hi) bins[Math.floor((t.ts - lo) / 100000)]++;
  console.log(`    teselas cada 100 ms: ${bins.join(' ')}`);
  const fots = vuelta && (m.name === `vuelta-${vuelta.v}` ? vuelta.fotogramas : m.name === `ida-${vuelta.v}` ? vuelta.fotogramasIda : null);
  if (fots) {
    let antes = '';
    for (const f of fots) {
      const linea = `${f.clases || '(sin clases)'} · en-lienzo ${f.enLienzo} · ${f.estado || 'parada'}`;
      if (linea !== antes) console.log(`    ${String(f.t).padStart(5)} ms ×${f.x.toFixed(2)} escala ${f.tr} · ${linea}`);
      antes = linea;
    }
    const largos = fots.slice(1).map((f, i) => [f.t, f.t - fots[i].t, f.tr]).filter(x => x[1] > 25);
    const mueve = fots.findIndex((f, i) => i && f.tr !== fots[0].tr);
    console.log(`    la escala empieza a cambiar a los ${mueve > 0 ? fots[mueve].t : '—'} ms y acaba en ${fots.at(-1).tr}`);
    console.log(`    fotogramas largos: ${largos.map(([t, d, x]) => `${d} ms a los ${t} (escala ${x})`).join(', ') || 'ninguno'}`);
  }
}
