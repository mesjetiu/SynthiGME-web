// El ruido de 1982, resuelto desde las piezas de su plano (D100-01 C1), y al lado lo que hace el worklet.
// El nivel no sale del plano: lo fija el FET del control de ganancia
// (module_research/noise/comprobacion_2026-12.md).
//
//   node design/ruido/circuito.mjs
import { noiseConfig } from '../../src/assets/js/configs/index.js';
import { filtro } from '../salidas/circuito.mjs';
import { FS, nuevoRuido, eficaz } from './banco.mjs';

const K = 1e3, uF = 1e-6;
let fallos = 0;
function mira(que, papel, codigo, unidad = '', tolerancia = 0.01, holgura = 0) {
  const bien = Math.abs(codigo - papel) <= Math.max(Math.abs(papel) * tolerancia, holgura);
  if (!bien) fallos++;
  console.log(`${bien ? '  ' : '✗ '}${que.padEnd(52)} ${papel.toPrecision(4).padStart(9)} ${codigo.toPrecision(4).padStart(9)} ${unidad}`);
}
console.log(`${''.padEnd(54)} ${'papel'.padStart(9)} ${'código'.padStart(9)}`);

const { acoplos, agc, salida } = noiseConfig.circuito;
mira('C3 con R3', 0.33 * uF * 100 * K * 1e3, acoplos.c3 * 1e3, 'ms');
mira('C7 con R10', 0.47 * uF * 100 * K * 1e3, acoplos.c7 * 1e3, 'ms');
mira('C2 con R9', 1 * uF * 10 * K * 1e3, agc.carga * 1e3, 'ms');
mira('Ganancia de A3', 1 + 330 / 100, salida.ganancia);

// ─── Colour: la red del plano, nudo a nudo (la misma que en los canales de salida, con su C4) ───
const paso = (f, tau) => { const w = 2 * Math.PI * f * tau; return w / Math.hypot(1, w); };
const dB = (x) => 20 * Math.log10(x);
for (const dial of [0, 2.5, 5, 7.5, 10]) {
  for (const f of [50, 700, 5000]) {
    const papel = filtro(f, dial - 5) / 2 * paso(f, acoplos.c3) * paso(f, acoplos.c7) * salida.ganancia;
    const x = nuevoRuido((t) => Math.sin(2 * Math.PI * f * t)).pasar(1.5, { colour: dial / 5 - 1 }).slice(-FS);
    mira(`Colour a ${dial}, ${f} Hz`, dB(papel), dB(eficaz(x) * Math.SQRT2), 'dB', 0, 1);
  }
}

// ─── Lo que sale de verdad ───
for (const dial of [0, 5, 10]) {
  const ruido = nuevoRuido();
  ruido.pasar(5, { colour: dial / 5 - 1 });
  const v = eficaz(ruido.pasar(8, { colour: dial / 5 - 1 }));
  mira(`Nivel con Colour a ${dial}`, 0.5 * salida.ganancia, v, 'V eficaces', 0.12);
}

console.log(fallos ? `\n${fallos} cuentas no cuadran` : '\nTodo cuadra');
process.exitCode = fallos ? 1 : 0;
