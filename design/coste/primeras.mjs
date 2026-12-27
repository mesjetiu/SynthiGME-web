// Lo que cuestan de más las primeras llamadas de cada módulo, sobre su mediana ya puesto: node design/coste/primeras.mjs <lo que deja CRONO>…
import { readFileSync } from 'node:fs';
for (const f of process.argv.slice(2)) {
  const { pedido, l } = JSON.parse(readFileSync(f)); console.log('\n' + f);
  const de = new Map(); for (const e of l) if (e.vez && e.a > pedido + 40) { if (!de.has(e.id)) de.set(e.id, []); de.get(e.id).push(e); }
  let tot = [0, 0, 0, 0]; const filas = [];
  for (const [id, v] of de) { const d = v.map(e => (e.b - e.a) * 1000), u = d.slice(-900).sort((a, b) => a - b), m = u[u.length >> 1];
    const t = (i, j) => d.slice(i, j).reduce((s, x) => s + (x - m > 1500 && i ? 0 : x - m), 0) / 1000; const r = [t(0, 5), t(5, 40), t(40, 150), t(150, 400)]; r.forEach((x, i) => tot[i] += x);
    if (d.length > 40) filas.push([r[0] + r[1] + r[2] + r[3], `${v[0].que.padEnd(16)}#${String(id).padEnd(3)} normal ${m.toFixed(0).padStart(3)} · de más, ms, llamadas 1-5: ${r[0].toFixed(1)} · 6-40: ${r[1].toFixed(1)} · 41-150: ${r[2].toFixed(1)} · 151-400: ${r[3].toFixed(1)} · primeras: ${d.slice(0, 5).map(x => x.toFixed(0)).join(' ')}`]); }
  for (const x of filas.sort((a, b) => b[0] - a[0]).slice(0, 8)) console.log(x[1]);
  console.log('TODOS', tot.map(x => x.toFixed(1)).join(' · '));
}
