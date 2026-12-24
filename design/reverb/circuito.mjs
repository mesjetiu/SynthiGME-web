// La reverberación de muelle de 1982, resuelta desde las piezas de su plano (D100-16 C1), y al lado lo que
// hace el worklet. Lo de los muelles no está en el plano: sus tiempos son del Handbook (PDF 51) y el resto,
// estimado (module_research/spring_reverb/comprobacion_2026-12.md).
//
//   node design/reverb/circuito.mjs
import { reverberationConfig } from '../../src/assets/js/configs/index.js';
import { gananciaDeLaDirecta, gananciasDeMezcla, voltiosDeMix } from '../../src/assets/js/utils/reverbD100.js';
import { FS, nuevaReverb, seno, amplitudDe, eficaz, banda } from './banco.mjs';

const K = 1e3, uF = 1e-6, pF = 1e-12;
let fallos = 0;
function mira(que, papel, codigo, unidad = '', tolerancia = 0.01) {
  const bien = Math.abs(codigo - papel) <= Math.abs(papel) * tolerancia + 1e-12;
  if (!bien) fallos++;
  console.log(`${bien ? '  ' : '✗ '}${que.padEnd(56)} ${papel.toPrecision(4).padStart(9)} ${codigo.toPrecision(4).padStart(9)} ${unidad}`);
}
console.log(`${''.padEnd(58)} ${'papel'.padStart(9)} ${'código'.padStart(9)}`);

const c = reverberationConfig.circuito;

// ─── Las piezas ───
const PIN = 100 * K, R1 = 68 * K, C3 = 100 * uF, R31 = 33;
const R5 = 100 * K, R6 = 220;                          // delante de IC3
const R10 = 10 * K, R13 = 15 * K, R11 = 10 * K;        // la corriente de IC3
const R12 = 10 * K, R14 = 2.7 * K;                     // IC4
const R15 = 4.7 * K, R16 = 22 * K;                     // la corriente de IC5
const R23 = 39 * K, C8 = 330 * pF;                     // IC7
const C12 = 0.47 * uF, R25 = 82 * K, R26 = 100 * K, R27 = 330 * K;
const PATA5 = -11.4, DOS_VT = 0.0506;                  // la patilla 5 de un 3080 a −12 V

mira('Entrada, ganancia', R1 / PIN, c.excitacion.ganancia);
mira('Condensador de los muelles, tiempo', C3 * R31 * 1e3, c.excitacion.tau * 1e3, 'ms');
mira('Divisor de los 3080', (R5 + R6) / R6, c.ota.divisor);
mira('Condensador de IC7, tiempo', C8 * R23 * 1e6, c.suma.tau * 1e6, 'µs');
mira('Ganancia detrás del mando', 1 + R27 / R26, c.salida.ganancia);
mira('Condensador del mando, tiempo', C12 * R25 * 1e3, c.salida.tau * 1e3, 'ms');

// ─── La mezcla: las dos corrientes, para lo que suman el mando y la matriz ───
const entre = (x, a, b) => Math.max(a, Math.min(b, x));
function mezcla(voltios) {
  const ic2 = entre(-voltios, -11.9, 10.5);
  const ic4 = entre(-ic2 * R14 / R12, -11.9, 10.5);
  const maxima = (0.4 - PATA5) / R11;                    // el transistor, abierto del todo
  const iDirecta = entre((ic2 - 0.6) / R10 - PATA5 / R13, 0, maxima);
  const iMuelle = entre((ic4 - 0.6) / R15 - PATA5 / R16, 0, maxima);
  const ganancia = (i) => i / DOS_VT * R6 / (R5 + R6) * R23;
  return { directa: ganancia(iDirecta), muelle: ganancia(iMuelle) };
}
for (const dial of [0, 4, 5, 6, 10]) {
  const papel = mezcla(24 * dial / 10 - 12), codigo = gananciasDeMezcla(voltiosDeMix(dial));
  mira(`Mix ${dial}: la directa`, papel.directa, codigo.directa);
  mira('         los muelles', papel.muelle, codigo.muelle);
}
function dondeCruza(quien, ley) {
  let a = 0, b = 10;
  const abierto = (d) => ley(d)[quien] > 0;
  const enA = abierto(a);
  for (let n = 0; n < 40; n++) (abierto((a + b) / 2) === enA) ? a = (a + b) / 2 : b = (a + b) / 2;
  return a;
}
const papelDe = (d) => mezcla(24 * d / 10 - 12), codigoDe = (d) => gananciasDeMezcla(voltiosDeMix(d));
mira('Donde se abren los muelles', dondeCruza('muelle', papelDe), dondeCruza('muelle', codigoDe), 'del mando');
mira('Donde se cierra la directa', dondeCruza('directa', papelDe), dondeCruza('directa', codigoDe), 'del mando');

// ─── El worklet, tocado ───
const ultimo = (x) => x.slice(-FS / 2);
const directa = R1 / PIN * mezcla(-12).directa * (1 + R27 / R26);
mira('Ganancia de la directa, la del rótulo', directa, gananciaDeLaDirecta());
const x = ultimo(nuevaReverb().pasar(1, { senal: seno(0.1, 1000), mix: 0 }));
mira('0,1 V de 1000 Hz, solo directa', 0.1 * directa, amplitudDe(x, 1000), 'V', 0.02);

const golpe = nuevaReverb().pasar(0.2, { senal: (t) => (t < 0.0005 ? 4 : 0), mix: 10 });
const llega = golpe.findIndex((v) => Math.abs(v) > 0.5) / FS * 1e3;
mira('Lo que tarda en llegar el muelle corto', c.muelles.viajes[0] * 1e3, llega, 'ms', 0.02);

const ruido = banda(0.1, 150, 3000);
const suena = (mix) => { const m = nuevaReverb(); m.pasar(2.5, { senal: ruido, mix }); return eficaz(m.pasar(1, { senal: ruido, mix })); };
mira('Los muelles solos, tan fuertes como la directa sola', suena(0), suena(10), 'V', 0.06);

const m = nuevaReverb();
const grave = banda(0.1, 200, 600);
m.pasar(2.5, { senal: grave, mix: 10 });
const cola = m.pasar(2, { senal: 0, mix: 10 });
const db = (a) => 20 * Math.log10(eficaz(cola.slice(a * FS, (a + 0.4) * FS)));
mira('Lo que tarda la cola en bajar 60 dB', c.muelles.caida, 60 / ((db(0.2) - db(1.4)) / 1.2), 's', 0.06);

console.log(fallos ? `\n${fallos} cuentas no cuadran` : '\nTodo cuadra');
process.exitCode = fallos ? 1 : 0;
