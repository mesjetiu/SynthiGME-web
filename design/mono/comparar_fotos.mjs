#!/usr/bin/env node
// Compara dos fotos de la memoria (.heapsnapshot) de la misma página: qué hay en la segunda que no estaba en la primera, por clase, y quién lo sujeta.
//   node design/mono/comparar_fotos.mjs <antes> <después> [cuántas=25]
// Una foto lleva el mismo número para el mismo objeto mientras no se cierre la página: lo nuevo es lo que trae un número que antes no estaba.
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

export function leer(foto) {
  const { snapshot: { meta }, nodes, edges, strings } = foto, C = meta.node_fields, A = meta.edge_fields;
  const [T, N, I, S, E] = ['type', 'name', 'id', 'self_size', 'edge_count'].map(k => C.indexOf(k)), [at, an, ad] = ['type', 'name_or_index', 'to_node'].map(k => A.indexOf(k));
  const tipos = meta.node_types[T], tiposA = meta.edge_types[at], n = nodes.length / C.length;
  return { C, A, T, N, I, S, E, at, an, ad, tipos, tiposA, n, nodes, edges, strings };
}

/** De cada objeto, el camino más corto desde la raíz, sin contar lo que solo lo mira de lejos (weak). */
function caminos(f) {
  const { C, A, nodes, edges, n, E, at, ad, tiposA } = f, primera = new Uint32Array(n + 1);
  for (let i = 0; i < n; i++) primera[i + 1] = primera[i] + nodes[i * C.length + E];
  const padre = new Int32Array(n).fill(-1), arista = new Int32Array(n).fill(-1), cola = new Int32Array(n); let fin = 1; padre[0] = 0;
  // (External strings) y las tablas débiles apuntan a todo y no sujetan nada: se dejan para el final
  const deLejos = new Set(['(External strings)', '(Weak roots)', '(Weak global handles)', '(String table)']);
  for (let c = 0; c < fin; c++) if (!deLejos.has(f.strings[nodes[cola[c] * C.length + f.N]])) for (let j = primera[cola[c]]; j < primera[cola[c] + 1]; j++) {
    if (tiposA[edges[j * A.length + at]] === 'weak') continue;
    const d = edges[j * A.length + ad] / C.length; if (padre[d] < 0) { padre[d] = cola[c]; arista[d] = j; cola[fin++] = d; }
  }
  return { padre, arista };
}

export function comparar(antes, despues) {
  const viejos = new Set(); for (let i = 0; i < antes.n; i++) viejos.add(antes.nodes[i * antes.C.length + antes.I]);
  const f = despues, { padre, arista } = caminos(f), clases = new Map(), porCamino = new Map(), nombre = (i) => {
    const t = f.tipos[f.nodes[i * f.C.length + f.T]], s = f.strings[f.nodes[i * f.C.length + f.N]];
    return /string/.test(t) ? '(texto)' : t === 'number' ? '(número)' : t === 'code' ? `(código) ${s.slice(0, 40)}` : `${t === 'closure' ? 'ƒ ' : ''}${s.slice(0, 60)}`;
  };
  const porDonde = (i) => {
    const r = [];
    for (let k = i, v = 0; k && v < 14; k = padre[k], v++) {
      if (padre[k] < 0) { r.push('(suelto)'); break; }
      const j = arista[k] * f.A.length, t = f.tiposA[f.edges[j + f.at]], x = f.edges[j + f.an];
      r.push(`${t === 'element' || t === 'hidden' ? '[#]' : `.${f.strings[x].replace(/\d+/g, '#').slice(0, 50)}`} ← ${nombre(padre[k]).replace(/\d+/g, '#')}`);
    }
    return r.join(' ');
  };
  let total = 0, bytes = 0; const arbol = { b: 0, n: 0, h: new Map() };
  const alArbol = (i, b) => {
    const pasos = []; let k = i, v = 0;
    for (; k && v < 400; k = padre[k], v++) {
      if (padre[k] < 0) { pasos.push('(suelto)'); break; }
      const j = arista[k] * f.A.length, t = f.tiposA[f.edges[j + f.at]], x = f.edges[j + f.an];
      pasos.push(`${t === 'element' || t === 'hidden' ? '[#]' : `.${f.strings[x].replace(/\d+/g, '#').slice(0, 40)}`} ${nombre(k).replace(/\d+/g, '#')}`);
    }
    let r = arbol; r.b += b; r.n++;
    for (const p of pasos.reverse().slice(0, 40)) { let h = r.h.get(p); if (!h) r.h.set(p, h = { b: 0, n: 0, h: new Map() }); h.b += b; h.n++; r = h; }
  };
  for (let i = 0; i < f.n; i++) {
    const o = i * f.C.length; if (viejos.has(f.nodes[o + f.I]) || !f.nodes[o + f.S]) continue;
    const b = f.nodes[o + f.S], k = nombre(i).replace(/\d+/g, '#'); total++; bytes += b;
    const c = clases.get(k) ?? { n: 0, bytes: 0 }; c.n++; c.bytes += b; clases.set(k, c);
    alArbol(i, b);
    const q = `${k}  ${porDonde(i)}`, d = porCamino.get(q) ?? { n: 0, bytes: 0 }; d.n++; d.bytes += b; porCamino.set(q, d);
  }
  const orden = (m) => [...m].map(([k, v]) => ({ k, ...v })).sort((a, b) => b.bytes - a.bytes);
  return { total, bytes, clases: orden(clases), caminos: orden(porCamino), arbol };
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [, , a, b, cuantas = 25] = process.argv, abre = (x) => leer(JSON.parse(readFileSync(x, 'utf8')));
  const pesa = (f) => { let s = 0; for (let i = 0; i < f.n; i++) s += f.nodes[i * f.C.length + f.S]; return s; }, MB = (x) => (x / 1048576).toFixed(2);
  const A = abre(a), B = abre(b), r = comparar(A, B);
  console.log(`antes ${MB(pesa(A))} MB, después ${MB(pesa(B))} · nuevos: ${r.total} objetos, ${MB(r.bytes)} MB\n\nPor clase`);
  for (const x of r.clases.slice(0, cuantas)) console.log(`${MB(x.bytes).padStart(7)} MB ${String(x.n).padStart(7)}  ${x.k}`);
  // De la raíz hacia abajo: por dónde cuelga lo nuevo. Los tramos sin bifurcar, en una línea
  console.log('\nDe dónde cuelga'); const minimo = r.bytes * 0.02;
  const di = (x, nivel) => { for (let [k, h] of [...x.h].sort((p, q) => q[1].b - p[1].b)) { if (h.b < minimo) break; let v = 0; for (let u; (u = [...h.h].filter(([, y]) => y.b >= minimo)).length === 1 && u[0][1].b > h.b * 0.9; v++) { k += ` › ${u[0][0]}`; h = u[0][1]; } console.log(`${MB(h.b).padStart(7)} MB ${String(h.n).padStart(6)} ${' '.repeat(nivel)}${k.length > 330 ? `${k.slice(0, 160)} … ${k.slice(-160)}` : k}`); di(h, nivel + 1); } };
  di(r.arbol, 0);
  console.log('\nQuién los sujeta');
  for (const x of r.caminos.slice(0, cuantas)) console.log(`${MB(x.bytes).padStart(7)} MB ${String(x.n).padStart(7)}  ${x.k.slice(0, 700)}`);
}
