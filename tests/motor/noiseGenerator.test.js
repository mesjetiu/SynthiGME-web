// El generador de ruido del motor en C++ (motor/noiseGenerator.h) da lo mismo que su worklet, muestra a muestra.
// Las pasadas largas: SEMILLAS=50 ASAN=1 GASTO=1 node --test tests/motor/noiseGenerator.test.js
import { before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { noiseConfig } from '../../src/assets/js/configs/index.js';
import { alAzar, compilar, exigir, exigirFicha, FRECUENCIAS, gasto, llena, ruido, salta, seno, testsDeHoy } from './modulo.comparar.mjs';

const { SEMILLAS = 3, ASAN, GASTO } = process.env;
const opciones = { circuito: noiseConfig.circuito };   // los dos ruidos se crean igual (modules/noise.js)
const MODULO = {
  nombre: 'noise-generator', fichero: 'src/assets/js/worklets/noiseGenerator.worklet.js', entradas: 0, salidas: [1],
  variantes: [opciones], inicio: { colour: 0, level: 0.5 }, gira: { colour: [-1, 1], level: [0, 1] }, admite: { colour: [-1, 1], level: [0, 1] },
  mensajes: [() => ({ type: 'setDormant', dormant: true }), () => ({ type: 'setDormant', dormant: false }), () => ({ type: 'setDormant', dormant: false, deGolpe: true })],
  final: { type: 'stop' }
};

/** Cada caso, de un segundo; `gestos`, además de poner los mandos a medias */
const casos = (fs) => Object.entries({
  parado: {},
  'colour, por bloque': { gestos: Array.from({ length: 300 }, (_, i) => ({ b: i, valor: ['colour', Math.sin(i / 20)] })) },
  'level, por bloque': { gestos: Array.from({ length: 300 }, (_, i) => ({ b: i, valor: ['level', i % 100 / 100] })) },
  'colour, con señal': { señales: [[seno(fs, 3)]], gestos: [{ b: 20, enchufa: [0, 'colour'] }, { b: 200, suelta: [0, 'colour'] }] },
  'level, con señal': { señales: [[ruido(fs, 0.5)], [llena(700, fs, i => i / 700)]], gestos: [{ b: 20, enchufa: [0, 'level'] }, { b: 90, suelta: [0, 'level'] }, { b: 120, enchufa: [1, 'level'] }] },
  'dormir y despertar': { gestos: [50, 51, 120, 200, 260].map((b, i) => ({ b, mensaje: { type: 'setDormant', dormant: i % 2 === 0 } })) },
  'stop': { gestos: [{ b: 100, mensaje: { type: 'stop' } }, { b: 150, mensaje: { type: 'setDormant', dormant: false } }] }
}).map(([nombre, c], i) => ({ nombre, fs, bloques: Math.ceil(fs / 128), opciones, semilla: i + 1, ...c, gestos: [{ b: 0, valor: ['level', 0.8] }, ...(c.gestos ?? [])] }));

describe('el ruido en C++, contra su worklet', { skip: salta }, () => {
  let programa;
  before(() => { programa = compilar({ asan: !!ASAN }); });

  it('los mismos parámetros', () => exigirFicha(programa, MODULO));
  for (const fs of FRECUENCIAS) {
    for (const caso of casos(fs)) it(`${caso.nombre}, a ${fs}`, async () => { assert.ok((await exigir(programa, MODULO, caso)).pico > 0.1); });
    it(`todo al azar, a ${fs}`, async () => { for (let s = 1; s <= SEMILLAS; s++) await exigir(programa, MODULO, alAzar(MODULO, s, fs, SEMILLAS > 9 ? 10 : 2)); });
  }
  for (const fichero of ['noiseGenerator.worklet']) it(`lo que prueba hoy ${fichero}, también aquí`, () => {
    const r = testsDeHoy(programa, MODULO, `worklets/${fichero}.test.js`);
    assert.deepEqual(r.distintos, []);
    assert.ok(r.iguales > 3, JSON.stringify(r));
  });
  it('no gasta más que el worklet', { skip: !GASTO }, async () => {
    const g = await gasto(programa, MODULO, { ...alAzar(MODULO, 1, 48000), gestos: Array.from({ length: 3750 }, (_, b) => ({ b, valor: b % 2 ? ['colour', Math.sin(b / 50)] : ['level', b % 99 / 99] })) });
    console.log(JSON.stringify(g));
    assert.ok(g.motor.mediana <= g.worklet.mediana);
  });
});
