// El modulador de anillo de 1982, resuelto desde las piezas de su plano (D100-05 C1), y al lado lo que
// hace el worklet.
//
//   node design/anillo/circuito.mjs
import { ringModulatorConfig } from '../../src/assets/js/configs/index.js';
import { FS, nuevoAnillo, seno, amplitudDe } from './banco.mjs';

const K = 1e3, uF = 1e-6;
let fallos = 0;
function mira(que, papel, codigo, unidad = '', tolerancia = 0.01) {
  const bien = Math.abs(codigo - papel) <= Math.abs(papel) * tolerancia + 1e-12;
  if (!bien) fallos++;
  console.log(`${bien ? '  ' : '✗ '}${que.padEnd(52)} ${papel.toPrecision(4).padStart(9)} ${codigo.toPrecision(4).padStart(9)} ${unidad}`);
}
console.log(`${''.padEnd(54)} ${'papel'.padStart(9)} ${'código'.padStart(9)}`);

const { entrada, salida } = ringModulatorConfig.circuito;

// ─── Las piezas ───
const R1 = 100 * K, PIN = 100 * K;                // la entrada de la matriz e IC1
const R2 = 120, R3 = 2200, C2 = 47 * uF, C3 = 47 * uF;
const C7 = 0.47 * uF, R10 = 82 * K, R11 = 330 * K, R12 = 100 * K;

const serie = C2 * C3 / (C2 + C3);
const tau = serie * (R2 + R3);
const divisor = R1 / PIN * R3 / (R2 + R3);
const ganancia = 1 + R11 / R12;
mira('Condensadores de entrada, tiempo', tau * 1e3, entrada.tau * 1e3, 'ms');
mira('Divisor de la entrada', divisor, entrada.divisor);
mira('Ganancia detrás del mando', ganancia, salida.ganancia);
mira('Condensador del mando, tiempo', C7 * R10 * 1e3, salida.tau * 1e3, 'ms');

// ─── El worklet, tocado ───
const ultimo = (x) => x.slice(-FS / 2);
const producto = (va, vb) => (va * divisor) * (vb * divisor) / 10 * ganancia / 2;   // cada una de las dos notas
{
  const x = ultimo(nuevoAnillo().pasar(2, { a: seno(4, 1000), b: seno(4, 300) }));
  mira('4 V de 1000 y 300 Hz: la suma, 1300 Hz', producto(4, 4), amplitudDe(x, 1300), 'V');
  mira('… y la resta, 700 Hz', producto(4, 4), amplitudDe(x, 700), 'V');
  // Lo que se cuela de cada una
  mira('… y lo que se cuela, 1000 Hz', 4 * 5e-3 / 8, amplitudDe(x, 1000), 'V', 0.03);
}
{
  const x = ultimo(nuevoAnillo().pasar(2, { a: seno(4, 500), b: seno(4, 500) }));
  mira('La misma nota en las dos: su octava, 1000 Hz', producto(4, 4), amplitudDe(x, 1000), 'V');
}
{
  const m = nuevoAnillo();
  m.pasar(1, { a: seno(4, 1000), b: 4 });
  const x = ultimo(m.pasar(1, { a: seno(4, 1000), b: 4 }));
  mira('Una tensión fija en B: solo queda la fuga', 4 * 5e-3 / 8, amplitudDe(x, 1000), 'V', 0.03);
}
{
  const x = ultimo(nuevoAnillo().pasar(2, { a: seno(9.5, 1000), b: seno(9.5, 300) }));
  mira('Las dos fuertes: el techo', 10.5, x.reduce((m, v) => Math.max(m, Math.abs(v)), 0), 'V', 0.03);
}

console.log(fallos ? `\n${fallos} cuentas no cuadran` : '\nTodo cuadra');
process.exitCode = fallos ? 1 : 0;
