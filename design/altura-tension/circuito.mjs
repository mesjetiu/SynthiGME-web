// El convertidor de altura a tensión de 1982, sacado de las piezas de su plano (D100-25 C1), y al lado lo que
// hace el worklet. PR2 y PR4 no están escritos en ningún sitio («set for widest range of tracking»): salen
// de barrer el circuito (module_research/pitch_to_voltage_converter/comprobacion_2026-12.md).
//
//   node design/altura-tension/circuito.mjs
import { pitchToVoltageConverterConfig } from '../../src/assets/js/configs/index.js';
import { nuevoConvertidor, ondas, media } from './banco.mjs';

const K = 1e3, uF = 1e-6, nF = 1e-9;
let fallos = 0;
function mira(que, papel, codigo, unidad = '', holgura = Math.abs(papel) * 0.01) {
  const bien = Math.abs(codigo - papel) <= holgura + 1e-12;
  if (!bien) fallos++;
  console.log(`${bien ? '  ' : '✗ '}${que.padEnd(56)} ${papel.toPrecision(4).padStart(9)} ${codigo.toPrecision(4).padStart(9)} ${unidad}`);
}
console.log(`${''.padEnd(58)} ${'papel'.padStart(9)} ${'código'.padStart(9)}`);
const { entrada, filtro, lazo, rampa, diodo, a10, tauC16, tauSalida } = pitchToVoltageConverterConfig.circuito;

// ─── La entrada ───
mira('C1 con R6 y el pin de 100K', 2.5 * uF * 110 * K * 1e3, entrada.acoplo * 1e3, 'ms');
mira('A3: R15 entre R11 y R13', 220 / 7.8, entrada.ganancia, 'veces');
mira('C3 con R11 y R12', 0.47 * uF * 7.8 * K * 1e3, entrada.tauC3 * 1e3, 'ms');
mira('C4 con R15', 47 * nF * 220 * K * 1e3, entrada.tauC4 * 1e3, 'ms');
mira('Umbral del Schmitt', 10.5 * 3.3 / 103.3, entrada.schmitt, 'V');

// ─── La escalera de diodos y su lazo ───
const nVt = diodo.n * diodo.vt;
const corte = (i) => i / (4 * nVt * 100 * nF) / (2 * Math.PI);
mira('El corte más bajo, por R39', corte(11.4 / 1e6), corte(filtro.minima), 'Hz');
mira('El corte más alto, por R19', corte(11.4 / (2.7 * K)) / K, corte(filtro.maxima) / K, 'kHz');
mira('R24 y R44, a la base 12', 390 / 5990, filtro.divisor);
mira('Q2 y Q3 en R23: a cada lado', 2.05 * 12 / 2, filtro.amplitud, 'V');
mira('R40 y R20', 470 / 22470, filtro.vuelta);
mira('C12 con R20 y R40', 22470 * 16 * uF * 1e3, filtro.tauMedia * 1e3, 'ms');
mira('C13 con R27', 0.22 * uF * 10 * K * 1e3, filtro.acoplo * 1e3, 'ms');
mira('A7: R36 entre R32 y R34', 220 / 7.8, lazo.ganancia, 'veces');
mira('PR4 a 5,3 V, por R46', 5.3 * 220 / 100, lazo.ajuste, 'V');
mira('R42 y C17', 56 * K * 0.22 * uF * 1e3, lazo.r * lazo.c17 * 1e3, 'ms');

// ─── De los disparos a la tensión ───
const C15 = 150, C21 = 220;                              // nF; A10 da ×2
mira('A10: su frecuencia', 1 / (27 * K * Math.sqrt(C15 * C21) * nF), a10.w, 'rad/s');
mira('A10: su Q', Math.sqrt(C15 * C21) / (2 * C21 - C15), a10.q);
mira('R2 y C16', 270 * 10 * uF * 1e3, tauC16 * 1e3, 'ms');
mira('R64 y C22', 18 * K * 0.22 * uF * 1e3, tauSalida * 1e3, 'ms');
const porOctava = (grados) => 2 * (10 + 0.39) / 0.39 * 8.617e-5 * (273.15 + grados) * Math.LN2;
console.log(`   Voltios por octava, con R56 y R57: ${porOctava(25).toFixed(2)} a 25 °C y ${porOctava(40).toFixed(2)} a 40`);

// ─── El worklet, tocado ───
const nota = (onda) => media(nuevoConvertidor().pasar(0.4, onda).slice(-9600));
for (const [nombre, onda] of [['Seno', ondas.seno], ['Sierra', ondas.sierra], ['Cuadrada', ondas.cuadrada]]) {
  for (const f of [150, 440, 2000, 8000]) mira(`${nombre} de ${f} Hz`, Math.log2(f / rampa.referencia), nota(onda(f)), 'V', 0.002);
}
mira('Fundamental con el 40 % de la energía, 440 Hz', Math.log2(440 / 320), nota(ondas.floja(440, 0.4)), 'V', 0.005);
mira('Con el 5 %: se va, casi siempre, a la octava', Math.log2(880 / 320), nota(ondas.floja(440, 0.05)), 'V', 0.05);

console.log(fallos ? `\n${fallos} cuentas no cuadran` : '\nTodo cuadra');
process.exitCode = fallos ? 1 : 0;
