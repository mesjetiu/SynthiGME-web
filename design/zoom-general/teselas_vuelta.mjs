#!/usr/bin/env node
// Lee la traza de trazar_movil.mjs con toques sintéticos (sin MANUAL) y dice, de cada ida y cada
// vuelta, cuánto pinta la tarjeta: imágenes nuevas (SharedImage: teselas) y pasadas de pintar
// teselas (RasterDecoderImpl::DoEndRasterCHROMIUM), con su tiempo. Aunque el fotograma no se atasque
// (el atasco, con sus dedos, solo salía en las primeras vueltas de la pestaña), el trabajo se ve aquí.
// Uso:  node --max-old-space-size=8000 design/zoom-general/teselas_vuelta.mjs <traza.json> [ventana_ms=1500]
import { readFileSync } from 'node:fs';
const [TRAZA, VENTANA = '1500'] = process.argv.slice(2);
const ev = JSON.parse(readFileSync(TRAZA, 'utf8')).traceEvents;
const marcas = ev.filter(e => /^(ida|vuelta)-\d+(\.\d+)?$/.test(e.name || '')).sort((a, b) => a.ts - b.ts);
const vistas = new Set();
const cuenta = (lo, hi) => {
  const nuevas = ev.filter(e => e.name === 'SharedImageStub::OnCreateSharedImage' && e.ts > lo && e.ts < hi);
  const pinta = ev.filter(e => e.ph === 'X' && e.name === 'RasterDecoderImpl::DoEndRasterCHROMIUM' && e.ts > lo && e.ts < hi);
  const tam = new Map();
  for (const n of nuevas) { const k = `${n.args?.width}×${n.args?.height}`; tam.set(k, (tam.get(k) || 0) + 1); }
  return { nuevas: nuevas.length, tam: [...tam].map(([k, n]) => `${n}×${k}`).join(' '), pinta: pinta.length, ms: pinta.reduce((s, e) => s + e.dur, 0) / 1000 };
};
for (const m of marcas) {
  if (vistas.has(m.name)) continue;                      // la marca sale en más de un hilo
  vistas.add(m.name);
  const c = cuenta(m.ts, m.ts + Number(VENTANA) * 1000);
  console.log(`${m.name.padEnd(10)} · imágenes nuevas ${String(c.nuevas).padStart(3)}${c.tam ? ` (${c.tam})` : ''} · pintar teselas ${String(c.pinta).padStart(3)}× ${c.ms.toFixed(0).padStart(5)} ms`);
}
