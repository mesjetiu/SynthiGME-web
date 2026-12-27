// Qué código ha corrido mientras se calentaba: node design/coste/corrido.mjs <lo que deja CRONO, el -antes.json>…
// Por módulo: cuántos ha habido, cuántas veces se ha entrado en su process() y cuánto ha sumado; y los que han nacido entonces, aparte.
import { readFileSync } from 'node:fs';
for (const f of process.argv.slice(2)) {
  const { l } = JSON.parse(readFileSync(f)), nace = new Map(l.filter(e => !e.vez).map(e => [e.id, e])), de = {}; console.log('\n' + f);
  for (const e of l) { const k = `${e.que}${nace.has(e.id) ? ', nacidos entonces' : ''}`, x = de[k] ??= { ids: new Set(), n: 0, ms: 0, crear: 0 }; x.ids.add(e.id); if (e.vez) { x.n++; x.ms += e.b - e.a; } else x.crear += e.b - e.a; }
  for (const [k, x] of Object.entries(de)) console.log(`${k.padEnd(38)} ${x.ids.size} · ${String(x.n).padStart(6)} entradas, ${x.ms.toFixed(0)} ms${x.crear ? ` · crearlos, ${x.crear.toFixed(1)} ms` : ''}`);
}
