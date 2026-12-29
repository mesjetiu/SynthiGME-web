/** ¿Suena igual? Cada caso, 4 s por los dos: la diferencia en dB respecto a la señal, y donde oscila solo, nivel y altura. node igual.mjs [otro.wasm] */
import { readFileSync } from 'node:fs';
import { CASOS, FS, cargar, preparar, crear, salidas } from './banco.js';
import { filterConfig } from '../../src/assets/js/configs/index.js';
import { opcionesDelWorklet } from '../../src/assets/js/utils/filtroD100.js';
const lee = (f) => readFileSync(new URL(f, import.meta.url));
const wasm = lee(process.argv[2] ?? './motor.wasm');
const opciones = { bajo: opcionesDelWorklet(filterConfig.lowPass), alto: opcionesDelWorklet(filterConfig.highPass) };
const W = '../../src/assets/js/worklets/';
const BLOQUES = 1500;
const deVerdad = Math.random;
for (const [nombre, caso] of Object.entries(CASOS)) {
  // Los mismos dados: Math.random, el del módulo, con otra copia sembrada igual
  const dados = new WebAssembly.Instance(new WebAssembly.Module(wasm), {}).exports;
  dados.sembrar(0.3, 0.6);
  const clases = { ...cargar(lee(`${W}synthiFilter.worklet.js`)), ...cargar(lee(`${W}synthOscillator.worklet.js`)), ...cargar(lee('./envoltorio.js')) };
  const js = crear(clases, 'js', caso, { opciones }), cpp = crear(clases, 'wasm', caso, { opciones, wasm });
  cpp.w.sembrar(0.3, 0.6);
  const entradas = preparar(caso, BLOQUES), a = salidas(caso), b = salidas(caso);
  let resto = 0, señal = 0, peor = 0, distintas = 0;
  const cruces = [0, 0], suma = [0, 0], antes = [0, 0];
  entradas.forEach(({ inputs, parameters }, k) => {
    Math.random = () => dados.azar();
    js.process(inputs, a, parameters);
    Math.random = deVerdad;
    cpp.process(inputs, b, parameters);
    a.forEach(([x], s) => x.forEach((v, i) => {
      const w = b[s][0][i], d = w - v;
      resto += d * d; señal += v * v; peor = Math.max(peor, Math.abs(d)); distintas += d !== 0;
      if (k >= BLOQUES / 2) [v, w].forEach((z, q) => { suma[q] += z * z; if (antes[q] < 0 && z >= 0) cruces[q]++; antes[q] = z; });
    }));
  });
  if (!(señal > 1e-6)) throw new Error(`${nombre}: no ha sonado nada`);
  const dB = resto ? (10 * Math.log10(resto / señal)).toFixed(0) + ' dB' : 'idéntico';
  const s = BLOQUES / 2 * 128 / FS;
  console.log(`${nombre.padEnd(26)}${dB.padStart(9)}  peor ${peor.toExponential(1)}  distintas ${(100 * distintas / (BLOQUES * 128 * a.length)).toFixed(2)} %` +
    (caso.oscila ? `  nivel ${(10 * Math.log10(suma[1] / suma[0])).toFixed(4)} dB  altura ${(cruces[0] / s).toFixed(1)} y ${(cruces[1] / s).toFixed(1)} Hz` : ''));
}
