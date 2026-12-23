// Cuánto se nota la tolerancia de los pines: node design/matrices/tolerancia.mjs
// Un teclado llevado con tres pines a tres osciladores, afinados en el do grave.
import { applyResistanceTolerance, semillaDePin } from '../../src/assets/js/utils/voltageConstants.js';

const filas = [111, 113];                       // panel 6: los dos teclados
const columnas = [30, 31, 32, 33, 35, 36, 37, 38, 39, 40, 41, 42];
for (const [color, tol] of [['WHITE', 0.1], ['GREY', 0.005]]) {
  for (const fila of filas) {
    const g = columnas.map((c) => 1e5 / applyResistanceTolerance(1e5, tol, semillaDePin('control', fila, c, color)));
    const cents = g.map((x) => (x - 1) * 1200);  // por octava
    console.log(color, 'fila', fila, 'cents por octava en cada oscilador:', cents.map((x) => x.toFixed(1)).join('  '),
      '| entre el que más y el que menos:', (Math.max(...cents) - Math.min(...cents)).toFixed(1));
  }
}
