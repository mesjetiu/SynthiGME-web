// Graba en Chromium, sin tarjeta, los casos con los que se compara el grafo en C++, y dice cuánto se separan.
//   node tests/motor/grafo.grabar.mjs            graba los de grafo.casos.mjs en grafo.referencias.br
//   node tests/motor/grafo.grabar.mjs azar 300   compara 300 grafos al azar, sin guardar nada
//   node tests/motor/grafo.grabar.mjs vivo 100   lo mismo, con 100 que cambian sonando (vivo 40 1: solo la semilla 40)
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { alAzar, casos, vivo, vivosGrabados } from './grafo.casos.mjs';
import { abrirChromium } from './grafo.chromium.mjs';
import { compilar, diferencia, FRECUENCIAS, guardar, LISTON, otroOrden, tocar } from './grafo.comparar.mjs';

const [que, cuantos, desde] = process.argv.slice(2), alAire = { azar: alAzar, vivo }[que], azar = alAire ? Number(cuantos ?? 100) : 0;
const carpeta = mkdtempSync(join(tmpdir(), 'synthi-grafo-'));
const chromium = await abrirChromium();
try {
  compilar(carpeta);
  console.log(`Chromium ${chromium.version}`);
  let fallan = 0, sinRazon = 0;
  const todos = [], grabado = [], cifras = [];
  for (const fs of FRECUENCIAS) {
    const lista = azar ? Array.from({ length: azar }, (_, i) => alAire(i + Number(desde ?? 1), fs)) : [...casos(fs), ...vivosGrabados(fs)];
    const deEl = [];
    for (const caso of lista) {
      deEl.push(await chromium.tocar(caso, fs).catch(e => { console.error(`${caso.nombre}: ${e.message}`); fallan++; return new Float32Array(); }));
    }
    tocar(carpeta, lista, fs).forEach((m, i) => { const d = diferencia(m, deEl[i]); cifras.push(d.dB);
      if (!(d.dB > LISTON)) return;
      const o = otroOrden(carpeta, lista[i], fs, deEl[i]);
      if (!(o.mueve >= d.dB)) sinRazon++;
      console.log(`${fs} · ${lista[i].nombre}: ${d.dB.toFixed(1)} dB; ${d.en}; con los cables en otro orden se mueve ${o.mueve.toFixed(1)} dB, y el que más se acerca a Chromium queda a ${o.cerca.toFixed(1)}`);
    });
    todos.push(...lista); grabado.push(...deEl);
  }
  if (fallan) throw new Error(`${fallan} casos no se han podido grabar`);
  if (!azar) guardar(todos, grabado);
  console.log(`${cifras.length} casos: ${cifras.filter(x => x === -Infinity).length} idénticos, ${cifras.filter(x => x > LISTON).length} por encima de ${LISTON} dB, ${sinRazon} de ellos sin que lo explique el orden de los cables; el peor, ${Math.max(...cifras).toFixed(1)} dB`);
} finally {
  await chromium.cerrar();
  rmSync(carpeta, { recursive: true });
}
