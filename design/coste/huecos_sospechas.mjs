#!/usr/bin/env node
// Con las salidas de demo_entera.mjs (DONDE=1): ¿le cuesta al hilo del sonido lo que le pide la página? Cada décima de la demo, por lo que se le pidió en ella.
//   node design/coste/huecos_sospechas.mjs <salida.json>...
// De cada grupo: cuántas décimas, y de media en los 200 ms que siguen: ms que el hilo del grafo ha calculado, ms que ha esperado turno de CPU y huecos por cada 100 décimas.
import { readFileSync } from 'node:fs';
import { huecos } from './huecos_donde.mjs';

for (const f of process.argv.slice(2)) {
  const d = JSON.parse(readFileSync(f)), g = d.hilos.hilos.findIndex(h => h.startsWith('Realtime')), fin = d.b.reloj;
  const tandas = d.tandas.filter(([t]) => t < fin && t > d.cero - 200), ini = tandas.find(([t]) => t > d.cero + 1000)[1], acaba = tandas.at(-1)[1] - 300;
  const malas = huecos({ ...d, tandas }), D = new Map();
  const de = (ms) => { const k = Math.floor(ms / 100); if (!D.has(k)) D.set(k, { calcula: 0, espera: 0, huecos: 0, aut: 0, pin: 0, entrega: 0 }); return D.get(k); };
  for (const m of d.hilos.muestras) { de(m[0]).calcula += m[2 + g][0]; de(m[0]).espera += m[2 + g][1]; }
  for (const h of malas) de(h.hora).huecos += h.huecos;
  for (const [k, [aut, con, des]] of Object.entries(d.pide)) { const x = de(k * 100); x.aut = aut; x.pin = con + des; }
  for (const [t, que, , n] of d.pasos) if (que === '_entregar' && n > 0) de(t).entrega += n;
  const filas = [];
  for (let k = Math.ceil(ini / 100); k < acaba / 100; k++) { const a = D.get(k), b = D.get(k + 1); if (a && b) filas.push({ ...a, calcula: a.calcula + b.calcula, espera: a.espera + b.espera, huecos: a.huecos + b.huecos }); }
  const dice = (nombre, v) => { const m = (q) => v.reduce((s, x) => s + x[q], 0) / v.length; return v.length ? `${nombre} (${v.length}): ${m('calcula').toFixed(1)} · ${m('espera').toFixed(1)} · ${(100 * m('huecos')).toFixed(1)}` : `${nombre}: no hay`; };
  const grupo = (q, mucho) => `  ${q.padEnd(8)} ${[dice('nada', filas.filter(x => !x[q])), dice(`hasta ${mucho}`, filas.filter(x => x[q] && x[q] <= mucho)), dice('más', filas.filter(x => x[q] > mucho))].join('   ')}`;
  console.log(`${f.split('/').pop()} · calcula · espera · huecos\n${['aut 20', 'pin 4', 'entrega 10'].map(x => grupo(...x.split(' ').map((y, i) => (i ? +y : y)))).join('\n')}`);
}
