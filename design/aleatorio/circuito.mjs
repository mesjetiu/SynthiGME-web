// El generador aleatorio de 1982, resuelto desde las piezas de su plano (D100-21 C1), y al lado lo que
// hace el worklet. Lo que ponen los ajustes de la placa (PR1, PR2, PR4 y PR5) sale del Handbook, y dónde
// dispara la unijuntura, de su hoja de datos (module_research/random_voltage/comprobacion_2026-12.md).
//
//   node design/aleatorio/circuito.mjs
import { randomVoltageConfig } from '../../src/assets/js/configs/index.js';
import { hercios, tensionesDeKey } from '../../src/assets/js/utils/aleatorioD100.js';
import { FS, nuevoAleatorio, disparos } from './banco.mjs';

const K = 1e3, uF = 1e-6, nF = 1e-9;
let fallos = 0;
function mira(que, papel, codigo, unidad = '', tolerancia = 0.01) {
  const bien = Math.abs(codigo - papel) <= Math.abs(papel) * tolerancia + 1e-12;
  if (!bien) fallos++;
  console.log(`${bien ? '  ' : '✗ '}${que.padEnd(56)} ${papel.toPrecision(4).padStart(9)} ${codigo.toPrecision(4).padStart(9)} ${unidad}`);
}
console.log(`${''.padEnd(58)} ${'papel'.padStart(9)} ${'código'.padStart(9)}`);
const { reloj, tensiones, key } = randomVoltageConfig.circuito;

// ─── El reloj ───
const VT = 0.0253, VBE = 0.6;
const PICO = 0.65 * 12 + 0.5, VALLE = 1.4;             // 2N2646 entre 0 y −12 V
const maximo = (12 - VBE) / (22 * K) / (1 * uF * (PICO - VALLE));
mira('Toda la corriente de R22 en C4', maximo, reloj.maximo, 'Hz');
// El nudo de la base de Q11: R19, R20, R17 con el mando a tope y R18 con PR2 a la mitad
const R = 1 / (1 / 390 + 1 / (39 * K) + 1 / (10 * K) + 1 / (10 * K + 25 * K));
mira('De un voltio de Mean a la base', R / (39 * K) * 1e3, reloj.porMean * 1e3, 'mV');
mira('Variance a tope: ±2,2 V de la rampa', 2.2 * R / (10 * K) * 1e3, reloj.porVariance * 1e3, 'mV');
const centro = -VT * Math.log(maximo / Math.sqrt(0.2 * 20) - 1);
mira('PR2, para la media de 0,2 y 20 Hz a la mitad', centro * 1e3, reloj.centro * 1e3, 'mV');
const ritmo = (dial) => Math.max(0.2, maximo / (1 + Math.exp(-(centro + dial * 2.4 * R / (39 * K)) / VT)));
for (const dial of [-5, -2, 0, 2, 5]) mira(`Mean a ${dial}`, ritmo(dial), hercios(reloj, dial), 'Hz', 0.02);

// ─── Las salidas V1 y V2: por dónde se cargan C9 y C10 ───
mira('Sube por R45 y R44', 6.2 * K * 5 * uF * 1e3, tensiones.tauSube * 1e3, 'ms');
mira('Baja por R44', 4.7 * K * 5 * uF * 1e3, tensiones.tauBaja * 1e3, 'ms');

// ─── El pulso: C14 se carga por R25 y R73 hasta que R23 se queda con toda la corriente ───
const R25 = 2.7 * K, R73 = 10 * K, C14 = 22 * nF;
const alPrincipio = (24 - VBE) / (R25 + R73);
const tau = (R25 + R73) * C14;
mira('Lo que dura', tau * Math.log(alPrincipio / (VBE / (1.2 * K))) * 1e3, key.dura * 1e3, 'ms', 0.02);
mira('Con qué constante sube', tau * 1e3, key.tau * 1e3, 'ms');
mira('Hacia dónde: 12 V menos Q17 y D10', 12 - VBE - 0.7, key.alto, 'V');
mira('Lo que le falta al empezar', alPrincipio * R25, key.falta, 'V');

// ─── Key en reposo: la de 27K contra el mando y los 4K7 de la pata − de IC1 (la + está en el cursor) ───
for (const dial of [-5, -2, 2, 5]) {
  const x = (dial + 5) / 10;
  const pata26 = (-12 / (27 * K)) / (1 / (27 * K) + 1 / (10 * K) + (1 - x) / (4.7 * K));
  mira(`Key en reposo a ${dial}`, (2 * x - 1) * pata26, tensionesDeKey(key, dial).reposo, 'V');
}

// ─── El worklet, tocado ───
const quieto = nuevoAleatorio().pasar(10, { mean: 0 });
const golpes = disparos(quieto.key);
mira('Sin Variance, disparos por segundo', ritmo(0), (golpes.length - 1) * FS / (golpes.at(-1) - golpes[0]), 'Hz');
mira('Punta de Key a +5', tensionesDeKey(key, 5).pulso, quieto.key.reduce((a, b) => Math.max(a, b)), 'V', 0.03);
mira('Key a +5 entre pulsos', tensionesDeKey(key, 5).reposo, quieto.key.reduce((a, b) => Math.min(a, b)), 'V');

const largo = nuevoAleatorio().pasar(1500, { mean: 0, variance: 5 });
const d = disparos(largo.key);
const octavas = d.slice(1).map((x, i) => Math.log2(FS / (x - d[i])));
const media = octavas.reduce((a, b) => a + b) / octavas.length;
mira('Con Variance a tope, el ritmo de en medio', 2, 2 ** media, 'Hz', 0.25);
console.log(`   del más lento al más rápido: ${(2 ** (Math.max(...octavas) - Math.min(...octavas))).toFixed(0)} a 1`);

console.log(fallos ? `\n${fallos} cuentas no cuadran` : '\nTodo cuadra');
process.exitCode = fallos ? 1 : 0;
