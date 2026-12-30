// La exponencial, el logaritmo, la potencia y las tangentes del motor (../../motor/mates.h) dan lo mismo que los de JavaScript, hasta la última cifra.
// El oscilador usa la tangente hiperbólica de C, y basta con que coincida donde la pide: los puntos de su tabla.
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { azar, compilar, salta } from './modulo.comparar.mjs';

describe('las cuentas del motor, como las de JavaScript', { skip: salta }, () => {
  const enC = (parejas) => {
    const { stdout, status } = spawnSync(compilar(), ['mates'], { input: Buffer.from(Float64Array.from(parejas.flat()).buffer), maxBuffer: 1 << 28 });
    assert.equal(status, 0);
    const r = new Float64Array(stdout.buffer.slice(stdout.byteOffset, stdout.byteOffset + stdout.length));
    return parejas.map((_, i) => r.subarray(6 * i, 6 * i + 6));
  };
  const a = azar(7), entre = (x, y) => x + (y - x) * a();
  const exigir = (parejas, cual, f) => { const r = enC(parejas); parejas.forEach((p, i) => { if (!Object.is(r[i][cual], f(...p))) assert.fail(`${p}: ${r[i][cual]}, y en JavaScript ${f(...p)}`); }); };

  it('exp', () => {
    exigir(Array.from({ length: 100000 }, (_, i) => [i % 3 ? entre(-20, 20) : -(10 ** entre(-12, 0)), 0]), 0, Math.exp);
    exigir([0, 1, -1, 709.7, 710, -745, -746, -720, 1e-300, Infinity, -Infinity, NaN].map(x => [x, 0]), 0, Math.exp);
  });
  it('log', () => {
    exigir(Array.from({ length: 100000 }, (_, i) => [i % 3 ? 1 + 10 ** entre(-9, 1) : i % 2 ? 10 ** entre(-300, 300) : entre(0, 2), 0]), 3, Math.log);
    exigir([0, -0, -1, 1, 2, 0.5, 1 + 2 ** -52, 1 - 2 ** -53, 1 + 2 ** -21, 2 + 2 ** -20, 1e-310, 5e-324, Number.MAX_VALUE, Infinity, NaN].map(x => [x, 0]), 3, Math.log);
  });
  it('pow', () => {
    exigir(Array.from({ length: 100000 }, (_, i) => (i % 2 ? [2, entre(-20, 20)] : [2 ** entre(-20, 20), i % 4 ? 1 / Math.round(entre(200, 6000)) : entre(-8, 8)])), 1, Math.pow);
    exigir([[2, 0], [2, 1], [2, -1], [2, 0.5], [3, 2], [1, 5], [0, 3], [2, 1023], [2, -1000], [2, 5000], [2, -5000], [-2, 3], [NaN, 2], [2, NaN], [1e-310, 0.1]], 1, Math.pow);
  });
  it('tanh', () => {
    exigir(Array.from({ length: 100000 }, (_, i) => [(i % 2 ? 1 : -1) * (i % 3 ? entre(0, 3) : 10 ** entre(-12, 1.5)), 0]), 4, Math.tanh);
    exigir([0, -0, 1, -1, 2 ** -28, 2 ** -29, 21.99, 22, 40, 1e300, 1e-310, Infinity, -Infinity, NaN].map(x => [x, 0]), 4, Math.tanh);
  });
  it('tan, hasta π/4', () => {
    exigir(Array.from({ length: 100000 }, (_, i) => [(i % 2 ? 1 : -1) * (i % 3 ? entre(0, Math.PI / 4) : 10 ** entre(-12, -0.11)), 0]), 5, Math.tan);
    exigir([0, -0, Math.PI / 4, -Math.PI / 4, 0.6744, 0.67434, 2 ** -28, 1e-310, Infinity, NaN].map(x => [x, 0]), 5, Math.tan);
  });
  it('tanh, en la tabla del oscilador', () => exigir([...Array.from({ length: 644 }, (_, i) => [(i - 1) / 64, 0]), [1.4, 0]], 2, Math.tanh));
});
