/**
 * Los tres moduladores de anillo, según el plano de 1982 (D100-05 C1).
 * Cada número, con sus piezas: design/anillo/circuito.mjs, que se ejecuta aquí entero.
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

import { FS, amplitudDe, nuevoAnillo, seno } from '../../design/anillo/banco.mjs';
import { ringModulatorConfig } from '../../src/assets/js/configs/index.js';

const pico = (x) => x.reduce((a, v) => Math.max(a, Math.abs(v)), 0);
/** El último medio segundo de dos: ya asentado, y con ciclos enteros. */
const suena = (mandos) => nuevoAnillo().pasar(2, mandos).slice(-FS / 2);

describe('modulador de anillo: lo que sale del worklet es lo que dan las piezas', () => {
  it('circuito.mjs cuadra: suma y resta, fuga, octava y techo', () => {
    const salida = execFileSync(process.execPath, [fileURLToPath(new URL('../../design/anillo/circuito.mjs', import.meta.url))], { encoding: 'utf8' });
    assert.match(salida, /Todo cuadra/);
  });

  it('una tensión fija en una entrada no abre la otra: hay condensadores', () => {
    assert.ok(pico(suena({ a: seno(4, 1000), b: 4 })) < 0.01);
  });

  it('con una sola entrada solo se cuelan 5 mV de 8 V, y con Level a 0, nada', () => {
    const x = suena({ a: seno(8, 1000) });
    assert.ok(Math.abs(amplitudDe(x, 1000) - 0.005) < 0.0005);
    assert.ok(pico(suena({ a: seno(4, 1000), b: seno(4, 300), level: 0 })) < 1e-9);
  });

  it('dos señales fuertes topan en su operacional de salida', () => {
    const techo = pico(suena({ a: seno(9, 1000), b: seno(9, 300) }));
    assert.ok(Math.abs(techo - ringModulatorConfig.circuito.salida.tope) < 0.3, `${techo} V`);
  });

  it('dos notas muy agudas dan su resta y ninguna nota falsa', () => {
    // La suma, 27 kHz, no cabe: doblada saldría en 21 kHz
    const x = suena({ a: seno(4, 14000), b: seno(4, 13000) });
    assert.ok(amplitudDe(x, 1000) > 3);
    assert.ok(amplitudDe(x, 21000) < 0.01);
  });

  it('dormido calla, y un valor roto no lo deja mudo', () => {
    const m = nuevoAnillo();
    m.pasar(0.1, { a: NaN, b: 1 });
    assert.ok(pico(m.pasar(0.5, { a: seno(4, 1000), b: seno(4, 300) }).slice(-4800)) > 3);
    m.procesador.port.onmessage({ data: { type: 'setDormant', dormant: true } });
    assert.equal(pico(m.pasar(0.1, { a: seno(4, 1000), b: seno(4, 300) })), 0);
    m.procesador.port.onmessage({ data: { type: 'stop' } });
    assert.equal(m.procesador.process([[], []], [[new Float32Array(128)]], { level: [1] }), false);
  });
});
