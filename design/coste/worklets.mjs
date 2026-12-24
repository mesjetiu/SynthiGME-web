#!/usr/bin/env node
// Lo que gasta cada worklet, sin navegador: cuánto de un núcleo se lleva, montaje a montaje.
//   node design/coste/worklets.mjs [montaje,…]
// Y si un cambio suena igual que antes, muestra a muestra y con todo lo que sale por los altavoces y por los pines:
//   git show <commit>:… a una carpeta, y   node design/coste/worklets.mjs --comparar <carpeta de worklets de antes> [montaje,…]
import path from 'node:path';
import { readdir } from 'node:fs/promises';
import { synthiQueSuena, azarFijo, clasesDe } from '../../tests/mocks/motorDeAudio.js';
import { MONTAJES, PARA_COMPARAR } from './montajes.mjs';

const args = process.argv.slice(2);
const antes = args[0] === '--comparar' ? path.resolve(args.splice(0, 2)[1]) : null;
const lista = antes ? PARA_COMPARAR : MONTAJES;
const cuales = args[0] ? args[0].split(',') : Object.keys(lista).filter(k => k !== 'vacio');

const gemelas = {};
if (antes) for (const f of await readdir(new URL('../../src/assets/js/worklets/', import.meta.url))) {
  if (f.endsWith('.worklet.js')) Object.assign(gemelas, await clasesDe(path.resolve(import.meta.dirname, '../../src/assets/js/worklets', f)));
}

/** Un montaje, ya sonando; el azar empieza igual cada vez. */
async function hacer(nombre, opciones) {
  const s = await synthiQueSuena(opciones);
  azarFijo(7);
  await s.montar(lista[nombre]);
  s.reposo.flushPendingUpdate();
  return s;
}
const enReposo = (w) => w.procesador.dormant || w.procesador._dormant || w.procesador.dormido;

for (const nombre of cuales) {
  if (antes) {
    // Cada worklet de antes con uno de ahora al lado, que recibe lo mismo: lo que cambia él, sin lo que agranda el resto
    const g = await hacer(nombre, { worklets: antes, gemelas });
    g.ctx.pasar(1.5);
    for (const w of g.ctx.worklets) w.resto = w.señal = w.peor = 0;
    g.ctx.pasar(Number(process.env.SEGUNDOS || 3));
    const solos = new Map();
    for (const w of g.ctx.worklets) if (w.señal) {
      const x = solos.get(w.nombre) ?? { dB: -Infinity, peor: 0 };
      solos.set(w.nombre, { dB: Math.max(x.dB, w.resto ? 10 * Math.log10(w.resto / w.señal) : -Infinity), peor: Math.max(x.peor, w.peor) });
    }
    console.log(`${nombre}: cada worklet, con las mismas entradas que el de antes`);
    for (const [k, x] of solos) console.log(`  ${k.padEnd(32)}${x.dB === -Infinity ? 'idéntico' : `${x.dB.toFixed(0)} dB   lo más, ${x.peor.toExponential(1)}`}`);
    // La vara: la versión de antes contra ella misma, moviendo el último bit de una muestra de cada 64 en los osciladores
    const tomas = [];
    for (const o of [{ worklets: antes }, { worklets: antes, temblor: 64 }, {}]) {
      const s = await hacer(nombre, o);
      const oir = Object.fromEntries(s.ctx.worklets.flatMap((w, i) => w.salidas.map((_, k) => [`${w.nombre}#${i}.${k}`, [w, k]])));
      azarFijo(7);
      s.ctx.pasar(1.5);        // el golpe de encenderse no cuenta
      tomas.push(s.ctx.pasar(Number(process.env.SEGUNDOS || 3), oir));
    }
    const resta = (a, b) => {
      const peor = new Map();
      for (const k of Object.keys(a)) {
        let resto = 0, señal = 0;
        a[k].forEach((v, i) => { const d = b[k][i] - v; resto += d * d; señal += v * v; });
        const clase = k.replace(/#\d+/, '');
        peor.set(clase, Math.max(peor.get(clase) ?? -Infinity, resto === 0 ? -Infinity : 10 * Math.log10(resto / (señal || 1))));
      }
      return peor;
    };
    const cambio = resta(tomas[0], tomas[2]), propio = resta(tomas[0], tomas[1]);
    const dB = (x) => (x === -Infinity ? 'idéntico' : `${x.toFixed(0)} dB`);
    console.log(`${nombre}: cuánto cambia lo que sale, respecto a lo que suena\n${' '.repeat(34)}de antes a ahora   antes, moviendo un bit`);
    for (const [k, x] of [...cambio].sort((p, q) => q[1] - p[1])) console.log(`  ${k.padEnd(32)}${dB(x).padEnd(19)}${dB(propio.get(k))}`);
    continue;
  }
  const s = await hacer(nombre);
  s.ctx.pasar(2);
  s.ctx.medir = true;
  const segundos = Number(process.env.SEGUNDOS || 4);
  for (const w of s.ctx.worklets) w.ns = 0;
  s.ctx.pasar(segundos);
  const suma = new Map();
  for (const w of s.ctx.worklets) {
    if (!w.ns) continue;
    const k = `${w.nombre}${enReposo(w) ? ' (dormido)' : ''}`, x = suma.get(k) ?? { n: 0, pct: 0 };
    x.n++; x.pct += w.ns / 1e9 / segundos * 100; suma.set(k, x);
  }
  const total = [...suma.values()].reduce((t, x) => t + x.pct, 0);
  console.log(`${nombre}: ${total.toFixed(1)} % de un núcleo`);
  for (const [k, { n, pct }] of [...suma].sort((a, b) => b[1].pct - a[1].pct)) console.log(`  ${k.padEnd(34)} ${String(n).padStart(2)} × ${(pct / n).toFixed(2).padStart(5)} = ${pct.toFixed(2).padStart(6)} %`);
}
process.exit(0);
