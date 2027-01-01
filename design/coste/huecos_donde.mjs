#!/usr/bin/env node
// Lee las salidas de demo_entera.mjs con DONDE=1: a qué segundo de la demo cae cada hueco, y qué había entonces.
//   node design/coste/huecos_donde.mjs <salida.json>...
// Un hueco es una tanda que el hilo del sonido calcula 20 ms o más tarde que las puntuales de alrededor (salen tantas como huecos cuenta el navegador, que solo los dice una vez por segundo). Seguidos, son un sitio.
// De lo que va de la última tanda puntual al hueco, en ms: lo que el hilo que calcula el grafo ha calculado y lo que ha esperado turno de CPU, y lo mismo del principal de la página.
// «pide»: automatizaciones + conexiones + desconexiones + mensajes que da la página en los 300 ms de antes; «paso», el más largo de la reproducción en ese rato.
import { readFileSync } from 'node:fs';

const TARDE = 20, LADO = 60;
export function huecos({ tandas, cero }, tarde = TARDE) {
  const d = tandas.slice(1).map(([t, ya]) => [t, ya, ya - t]), salen = [];
  const retraso = d.map(([, , x], i) => x - d.slice(Math.max(0, i - LADO), i + LADO).reduce((m, y) => Math.min(m, y[2]), Infinity));
  for (let i = 1; i < d.length; i++) {
    if (retraso[i] < tarde) continue;
    const ultimo = salen.at(-1);
    if (ultimo && d[i][1] - ultimo.hora < 100) { ultimo.huecos++; ultimo.peor = Math.max(ultimo.peor, retraso[i]); ultimo.hora = d[i][1]; continue; }
    let k = i; while (k > 0 && retraso[k] > 8) k--;
    salen.push({ pos: d[i][0] - cero, antes: d[k][1], hora: d[i][1], huecos: 1, peor: retraso[i] });
  }
  return salen;
}

if (process.argv[1]?.endsWith('huecos_donde.mjs')) for (const f of process.argv.slice(2)) {
  const d = JSON.parse(readFileSync(f)), { hilos, muestras, carga } = d.hilos, graf = hilos.findIndex(h => h.startsWith('Realtime')), pag = hilos.findIndex(h => h.startsWith('chrome'));
  const fin = d.b.reloj, h = huecos({ ...d, tandas: d.tandas.filter(([t]) => t < fin && t > d.cero - 200) });
  const suma = (k, a, b) => muestras.filter(m => m[0] > a && m[0] <= b + 20).reduce((s, m) => [s[0] + (m[2 + k]?.[0] ?? 0), s[1] + (m[2 + k]?.[1] ?? 0)], [0, 0]).map(x => x.toFixed(1)).join('+');
  const todo = (k, j) => muestras.reduce((s, m) => s + (m[2 + k]?.[j] ?? 0), 0) / (muestras.at(-1)[0] - muestras[0][0]) * 100;
  const maq = muestras.map(m => m[1]).filter(x => x !== null), media = maq.reduce((a, b) => a + b, 0) / maq.length;
  const veces = Object.values(d.pide).reduce((s, v) => s.map((x, i) => x + v[i]), [0, 0, 0, 0]);
  console.log(`\n${f.split('/').pop()} · huecos según el navegador ${d.b.huecos - d.a.huecos}; tandas tarde ${h.reduce((s, x) => s + x.huecos, 0)}, en ${h.length} sitios · carga ${carga.map(c => c.split(' ').slice(0, 2).join(' ')).join(' → ')}, máquina ${media.toFixed(0)} %`);
  console.log(`  el hilo del grafo: calcula ${todo(graf, 0).toFixed(1)} %, espera turno ${todo(graf, 1).toFixed(2)} % · página: ${todo(pag, 0).toFixed(1)} % y ${todo(pag, 1).toFixed(1)} % · pide en total ${veces.join(' + ')}`);
  const { gasto } = d.hilos, de = (a, b) => { const g = [gasto.findLast(y => y[0] <= a) ?? gasto[0], gasto.find(y => y[0] >= b) ?? gasto.at(-1)], t = g[1][0] - g[0][0], v = [1, 2, 3, 4].map(i => (g[1][i] - g[0][i]) / t); return [v[0], v[1], v[2], v[3] - v[0] - v[1] - v[2]].map(y => y.toFixed(1)).join(' + '); };
  if (gasto) console.log(`  núcleos ocupados: página + dibujar + lo demás nuestro + lo ajeno = ${de(0, Infinity)}`);
  for (const x of h) {
    const p = [0, 0, 0, 0]; for (let q = Math.floor((x.antes - 300) / 100); q <= Math.floor(x.hora / 100); q++) (d.pide[q] ?? []).forEach((v, i) => { p[i] += v; });
    const paso = d.pasos.filter(([t, , ms]) => t > x.antes - 300 && t - ms < x.hora).sort((a, b) => b[2] - a[2])[0];
    const m = muestras.filter(m => m[0] > x.antes - 20 && m[0] <= x.hora + 20).map(m => m[1]).filter(v => v !== null);
    console.log(`  ${(x.pos / 1000).toFixed(2).padStart(7)} s · ${String(x.huecos).padStart(2)} · ${x.peor.toFixed(0)} tarde, en ${x.hora - x.antes} ms: grafo ${suma(graf, x.antes, x.hora)}, página ${suma(pag, x.antes, x.hora)}, máquina ${Math.max(...m, 0)} %${gasto ? ` (${de(x.antes, x.hora)})` : ''} · pide ${p.join('+')}${paso ? ` · paso ${paso[1]} ${paso[2]} ms, hace ${x.hora - paso[0]}` : ''}`);
  }
}
