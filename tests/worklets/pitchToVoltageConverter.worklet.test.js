/**
 * El convertidor de altura a tensión, según el plano de 1982 (D100-25 C1).
 * Cada número, con sus piezas: design/altura-tension/circuito.mjs, que se ejecuta aquí entero.
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

import { FS, media, nuevoConvertidor, ondas } from '../../design/altura-tension/banco.mjs';
import { pitchToVoltageConverterConfig } from '../../src/assets/js/configs/index.js';

const cerca = (es, debe, holgura, que) => assert.ok(Math.abs(es - debe) < holgura, `${que}: ${es}, y no ${debe}`);
const octavas = (f) => Math.log2(f / pitchToVoltageConverterConfig.circuito.rampa.referencia);

describe('convertidor de altura a tensión: lo que sale del worklet es lo que dan las piezas', () => {
  it('circuito.mjs cuadra: un voltio por octava desde 320 Hz, con cualquier onda', () => {
    const salida = execFileSync(process.execPath, [fileURLToPath(new URL('../../design/altura-tension/circuito.mjs', import.meta.url))], { encoding: 'utf8' });
    assert.match(salida, /Todo cuadra/);
  });

  it('cuando la nota se apaga, se queda en ella', () => {
    const c = nuevoConvertidor();
    c.pasar(0.3, ondas.sierra(640));
    const nota = ondas.sierra(640);
    const apagada = c.pasar(2, (t) => nota(t) * Math.exp(-(t - 0.3) / 0.1));
    cerca(apagada.at(-1), 1, 0.002, 'lo que retiene');
    cerca(c.pasar(5).at(-1), apagada.at(-1), 1e-6, 'sin nada enchufado');
  });

  it('una octava de salto la hace en unos 50 ms', () => {
    const c = nuevoConvertidor();
    c.pasar(0.3, ondas.sierra(320));
    const sube = c.pasar(0.2, ondas.sierra(640));
    const mitad = sube.findIndex((v) => v > 0.5) / FS;
    const casi = sube.findIndex((v) => v > 0.99) / FS;
    assert.ok(mitad > 0.02 && casi < 0.08, `la mitad en ${mitad} s y casi toda en ${casi}`);
  });

  it('lo que no llega a unos 20 mV no lo oye', () => {
    assert.equal(nuevoConvertidor().pasar(0.3, ondas.seno(640, 0.01)).at(-1), 0);
    cerca(nuevoConvertidor().pasar(0.4, ondas.seno(640, 0.05)).at(-1), 1, 0.02, 'con 50 mV');
  });

  it('Pitch Spread reparte lo que sale, y a 0 no sale nada', () => {
    for (const spread of [0, 0.5]) {
      const sale = media(nuevoConvertidor().pasar(0.4, ondas.sierra(1280), spread).slice(-FS / 10));
      cerca(sale, spread * octavas(1280), 0.002, `con el mando a ${spread * 10}`);
    }
  });

  it('dormido calla, y al despertar tiene la misma nota', () => {
    const c = nuevoConvertidor();
    c.pasar(0.4, ondas.sierra(640));
    c.procesador.port.onmessage({ data: { type: 'setDormant', dormant: true } });
    assert.equal(c.pasar(0.1).at(-1), 0);
    c.procesador.port.onmessage({ data: { type: 'setDormant', dormant: false } });
    cerca(c.pasar(0.01)[0], 1, 0.02, 'al despertar');
  });
});
