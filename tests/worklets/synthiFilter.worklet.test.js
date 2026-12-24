/**
 * Los ocho filtros, según los planos de 1982 (D100-03, D100-04 y el CEM 3320).
 * Cada número, con sus piezas: design/filtros/circuito.mjs, que se ejecuta aquí entero.
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

import { FS, componente, frecuenciaDe, nuevoFiltro } from '../../design/filtros/banco.mjs';
import { filterConfig } from '../../src/assets/js/configs/index.js';
import { polo } from '../../src/assets/js/utils/filtroD100.js';

const cerca = (x, y, tolerancia, que = '') => assert.ok(Math.abs(x - y) <= Math.abs(y) * tolerancia, `${que}: ${x}, y ha de ser ${y}`);
const pico = (x) => x.reduce((a, v) => Math.max(a, Math.abs(v)), 0);
const seno = (hz, v = 0.1) => (t) => v * Math.sin(2 * Math.PI * hz * t);

/** La oscilación ya asentada, con el nivel bajo para que IC4 no tope. */
function oscilando(tipo, mandos) {
  const f = nuevoFiltro(tipo);
  f.pasar(2, { response: 10, level: 0.2, ...mandos });
  return f.pasar(0.5, { response: 10, level: 0.2, ...mandos });
}

describe('filtros: lo que sale del worklet es lo que dan las piezas', () => {
  it('circuito.mjs cuadra: polos, resonancia, respuesta de los dos tipos y banco de octavas', () => {
    const salida = execFileSync(process.execPath, [fileURLToPath(new URL('../../design/filtros/circuito.mjs', import.meta.url))], { encoding: 'utf8' });
    assert.match(salida, /Todo cuadra/);
  });

  for (const tipo of ['bajo', 'alto']) {
    it(`paso ${tipo}: oscila a 1 kHz con el mando a 5, y una octava por voltio`, () => {
      cerca(frecuenciaDe(oscilando(tipo)), 1000, 0.04, 'al 5');
      cerca(frecuenciaDe(oscilando(tipo, { cv: 1 })), 2000, 0.04, '+1 V');
      cerca(frecuenciaDe(oscilando(tipo, { dial: 4 })), 1000 / 2 ** 2.4, 0.05, 'una división, 2,4 octavas');
    });
  }

  it('el paso bajo empieza a oscilar con Response hacia 3; el alto, pasado el 6', () => {
    const sale = (tipo, response) => pico(oscilando(tipo, { response }));
    assert.ok(sale('bajo', 2.9) < 0.02 && sale('bajo', 3.4) > 0.2);
    assert.ok(sale('alto', 6.1) < 0.02 && sale('alto', 6.8) > 0.2);
  });

  it('la nota de una octava entera sale limpia: el 2.º armónico, por debajo de −25 dB', () => {
    for (const tipo of ['bajo', 'alto']) {
      const v = oscilando(tipo);
      const hz = frecuenciaDe(v);
      assert.ok(componente(v, 2 * hz).amplitud < componente(v, hz).amplitud * 0.056, tipo);
    }
  });

  it('oscilando muy agudo no aparecen notas falsas en lo que se oye', () => {
    const v = nuevoFiltro('bajo');
    v.pasar(1, { dial: 9, response: 10 });
    const x = v.pasar(0.25, { dial: 9, response: 10 });
    for (let hz = 200; hz < 16000; hz += 97) assert.ok(componente(x, hz).amplitud < 0.05, `${hz} Hz`);
  });

  it('da la vuelta a la señal, gana ×4,3 y topa en 10,5 V', () => {
    const v = nuevoFiltro('bajo').pasar(1, { dial: 7, senal: seno(200) });
    const c = componente(v, 200, FS / 2);
    cerca(c.amplitud, 0.43, 0.02);
    assert.ok(Math.abs(Math.abs(c.fase) - Math.PI) < 0.2, 'invertida');
    cerca(pico(nuevoFiltro('bajo').pasar(1, { dial: 7, senal: seno(200, 4) })), 10.5, 0.02);
  });

  it('el rótulo dice la frecuencia que suena, de los polos a la oscilación', () => {
    for (const [tipo, banco] of [['bajo', filterConfig.lowPass], ['alto', filterConfig.highPass]]) {
      for (const dial of [3, 6]) cerca(frecuenciaDe(oscilando(tipo, { dial })), polo(banco, dial) * banco.oscila, 0.06, `${tipo} al ${dial}`);
    }
  });

  it('no deja pasar la continua', () => {
    const v = nuevoFiltro('bajo').pasar(3, { senal: 3 });
    assert.ok(Math.abs(v.at(-1)) < 0.02);
  });

  it('una muestra rota no lo deja mudo', () => {
    const f = nuevoFiltro('bajo');
    f.pasar(0.01, { senal: NaN });
    assert.ok(pico(f.pasar(0.5, { senal: seno(200) })) > 0.3);
  });

  it('con stop, el procesador se retira', () => {
    const { procesador } = nuevoFiltro('alto');
    procesador.port.onmessage({ data: { type: 'stop' } });
    assert.equal(procesador.process([], [[new Float32Array(128)]], {}), false);
  });
});
