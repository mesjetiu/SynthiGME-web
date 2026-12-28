// De qué está hecho el atasco al abrir: node design/coste/atasco.mjs <lo que deja CRONO>…     HASTA=1000 (ms desde que se pide) DESDE=0
// Por módulo, los ms que gasta en ese rato y los que gastaría ya puesto (la media de los dos últimos segundos, por los bloques del rato). «crear» son los
// constructores, y «entre módulos», lo que queda del bloque: el navegador (recorrer el grafo, conectar, juntar entradas) y lo que corra entre medias.
import { readFileSync } from 'node:fs';
const { HASTA = 1000, DESDE = 0 } = process.env;
for (const f of process.argv.slice(2)) {
  const { pedido, l } = JSON.parse(readFileSync(f)), bloques = new Map();
  for (const e of l) { if (!bloques.has(e.bloque)) bloques.set(e.bloque, []); bloques.get(e.bloque).push(e); }
  const b = [...bloques].sort((x, y) => x[0] - y[0]).map(([n, v]) => ({ n, v, a: Math.min(...v.map(e => e.a)), z: Math.max(...v.map(e => e.b)) }));
  const fin = b.at(-1).a, gasta = (q) => { const s = new Map(), mas = (k, x) => s.set(k, (s.get(k) ?? 0) + x); for (const x of q) { let d = 0; for (const e of x.v) { mas(e.vez ? e.que : 'crear', e.b - e.a); if (e.vez) d += e.b - e.a; else d += e.b - e.a; } mas('entre módulos', x.z - x.a - d); mas('TODO', x.z - x.a); } return s; };
  const rato = b.filter(x => x.a >= pedido + +DESDE && x.a < pedido + +HASTA), puesto = b.filter(x => x.a > fin - 2000), R = gasta(rato), P = gasta(puesto);
  const filas = [...R].map(([k, v]) => [k, v, (P.get(k) ?? 0) * rato.length / puesto.length]).sort((x, y) => (y[1] - y[2]) - (x[1] - x[2]));
  console.log(`\n${f.split('/').pop()} · ${rato.length} bloques`); for (const [k, v, p] of filas) if (Math.abs(v - p) > 2) console.log(`  ${k.padEnd(18)} ${v.toFixed(0).padStart(5)} ms, y puesto ${p.toFixed(0).padStart(4)}: ${(v - p >= 0 ? '+' : '') + (v - p).toFixed(0)}`);
}
