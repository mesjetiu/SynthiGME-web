// El teclado del motor en C++ (motor/keyboard.h) da lo mismo que su worklet, muestra a muestra.
// Las pasadas largas: SEMILLAS=50 ASAN=1 GASTO=1 node --test tests/motor/keyboard.test.js
import { before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { keyboardConfig } from '../../src/assets/js/configs/index.js';
import { alAzar, azar, comparar, compilar, exigir, exigirFicha, FRECUENCIAS, gasto, salta, testsDeHoy } from './modulo.comparar.mjs';

const { SEMILLAS = 3, ASAN, GASTO } = process.env;
const { pivotNote, spreadUnity, semitonesPerOctave, retriggerGapMs } = keyboardConfig.audio;
const opciones = { pivotNote, spreadUnity, semitonesPerOctave, retriggerGapMs };   // los dos teclados se crean igual (modules/keyboard.js)
const { pitchSpread, velocityLevel, gateLevel } = keyboardConfig.knobs;

// Los mensajes de modules/keyboard.js. Pocas teclas, para que se liguen, se repitan y se suelten las que hay
const nota = (a) => (a() < 0.9 ? 58 + Math.floor(a() * 6) : pivotNote + Math.floor(a() * 61)), fuerza = (a) => 1 + Math.floor(a() * 127);
const pon = (type, value, mas) => ({ type, value, ...mas }), girar = (type, { min, max }) => (a) => pon(type, min + (max - min) * a(), a() < 0.3 ? { deGolpe: true } : {});
const pulsar = (a) => ({ type: 'noteOn', note: nota(a), velocity: fuerza(a) }), soltar = (a) => ({ type: 'noteOff', note: nota(a) });
const dormir = (dormant, mas) => () => ({ type: 'setDormant', dormant, ...mas });
const memoria = (a) => {
  const teclas = Array.from({ length: a() < 0.5 ? 0 : Math.floor(a() * 5) }, () => nota(a)), sin = a() < 0.3;
  return { type: 'setMemoria', teclas, nota: sin ? null : teclas.length ? Math.max(...teclas) : nota(a), velocidad: sin ? 0 : fuerza(a), ...(a() < 0.3 ? { deGolpe: true } : {}) };
};
const mandos = [girar('setPitchSpread', pitchSpread), girar('setVelocityLevel', velocityLevel), girar('setGateLevel', gateLevel)];
const redisparo = (a) => pon('setRetrigger', a() < 0.7 ? 1 : 0);
const MODULO = {
  nombre: 'keyboard', fichero: 'src/assets/js/worklets/keyboard.worklet.js', entradas: 0, salidas: [3], variantes: [opciones, {}],
  mensajes: [pulsar, pulsar, pulsar, soltar, soltar, soltar, memoria, ...mandos, redisparo, dormir(true), dormir(false), dormir(false), dormir(false, { deGolpe: true })],
  final: { type: 'stop' }
};

/** Al azar, y encima alguien tocando deprisa: varias notas en el mismo bloque, y otras dentro de la caída y del pulso de la anterior */
function tocado(semilla, fs, segundos) {
  const caso = alAzar(MODULO, semilla, fs, segundos), a = azar(semilla + 1000);
  for (let b = 0; b < caso.bloques; b += Math.floor(a() ** 3 * 40)) caso.gestos.push({ b, mensaje: (a() < 0.5 ? pulsar : soltar)(a) });
  return caso;
}

const on = (b, note, velocity = 90) => ({ b, mensaje: { type: 'noteOn', note, velocity } }), off = (b, note) => ({ b, mensaje: { type: 'noteOff', note } });
const m = (b, type, value) => ({ b, mensaje: { type, value } });
const frase = [on(10, 60), on(40, 64, 127), on(41, 62, 3), off(60, 64), off(61, 62), off(80, 60), on(80, 60, 20), off(81, 60), on(120, 72), off(120, 72), on(122, 72), off(200, 72)];
const vueltas = (type, { min, max }) => Array.from({ length: 300 }, (_, b) => m(b, type, min + (max - min) * (b % 50) / 49));
const casos = (fs) => Object.entries({
  'sin tocar nada': [],
  'una frase, redisparando al soltar todas': frase,
  'la misma, redisparando con cada altura': [m(0, 'setRetrigger', 1), ...frase],
  'girando el Pitch': [on(5, 71), ...vueltas('setPitchSpread', pitchSpread)],
  'girando Key Velocity': [on(5, 71, 101), ...vueltas('setVelocityLevel', velocityLevel)],
  'girando Env. Control, con redisparos': [m(0, 'setRetrigger', 1), ...vueltas('setGateLevel', gateLevel), ...Array.from({ length: 40 }, (_, i) => [on(6 * i + 5, 50 + i % 7), off(6 * i + 9, 50 + i % 7)]).flat()],
  'dormir y despertar, también en plena caída': [m(0, 'setRetrigger', 1), ...frase, ...[41, 43, 82, 84, 121, 124, 150, 250].map((b, i) => ({ b, mensaje: dormir(i % 2 === 0)() }))],
  'la memoria: con teclas, sin ellas y sin nota': [
    { teclas: [60, 64], nota: 64, velocidad: 80 }, { teclas: [], nota: 90, velocidad: 12 }, { teclas: [], nota: null, velocidad: 0 }, { teclas: [40, 96, 36], nota: 96, velocidad: 127, deGolpe: true },
    { teclas: [60], nota: null, velocidad: 0 }].flatMap((x, i) => [{ b: 20 + 50 * i, mensaje: { type: 'setMemoria', ...x } }, on(40 + 50 * i, 65), off(50 + 50 * i, 65)]),
  'sin nota, pero con teclas, y redisparando': [m(0, 'setRetrigger', 1), { b: 5, mensaje: { type: 'setMemoria', teclas: [0, 60, 70, 127], nota: null, velocidad: 0 } }, off(9, 127), off(12, 70), on(20, 0), on(30, 80)],
  'todas las teclas': [m(0, 'setRetrigger', 1), ...Array.from({ length: 128 }, (_, n) => on(n, n, n)), ...Array.from({ length: 128 }, (_, n) => off(140 + n, 127 - n))],
  'stop': [on(5, 60), { b: 100, mensaje: { type: 'stop' } }, on(120, 70)]
}).map(([nombre, gestos]) => ({ nombre, fs, bloques: Math.ceil(fs / 128), opciones, gestos }));

describe('el teclado en C++, contra su worklet', { skip: salta }, () => {
  let programa;
  before(() => { programa = compilar({ asan: !!ASAN }); });

  it('los mismos parámetros: ninguno', () => exigirFicha(programa, MODULO));
  for (const fs of FRECUENCIAS) {
    for (const caso of casos(fs)) it(`${caso.nombre}, a ${fs}`, async () => { const { pico } = await exigir(programa, MODULO, caso); assert.ok(pico > 0.1 || !caso.gestos.length); });
    it(`todo al azar, a ${fs}`, async () => { for (let s = 1; s <= SEMILLAS; s++) await exigir(programa, MODULO, tocado(s, fs, SEMILLAS > 9 ? 10 : 2)); });
  }
  // El del montaje, solo en las largas: una vez falló él, no la comparación, y no se sabe por qué (motor/LEEME.md)
  for (const [fichero, cuantos] of [['worklets/keyboard.worklet', 50], ['modules/keyboardRetenida', 5], ...(SEMILLAS > 9 ? [['integration/sequencerMontajeTipico', 8]] : [])]) {
    it(`lo que prueba hoy ${fichero}, también aquí`, () => {
      const r = testsDeHoy(programa, MODULO, `${fichero}.test.js`);
      if (GASTO) console.log(fichero, JSON.stringify(r));
      assert.deepEqual(r.distintos, []);
      assert.ok(r.iguales >= cuantos, JSON.stringify(r));
    });
  }
  it('si se estropea, se nota', async () => {
    const [, , caso] = casos(48000);
    const roto = await comparar(compilar({ sabotaje: ['keyboard.h', '2 * velocidad / 127', '2.0002 * velocidad / 127'] }), MODULO, caso);
    const falta = await comparar(programa, MODULO, caso, { otro: { ...caso, gestos: caso.gestos.filter(g => g !== frase[2]) } });
    if (GASTO) console.log(JSON.stringify({ roto, falta }));
    assert.ok(roto.distintas > 0 && roto.donde.canal === 1 && roto.donde.bloque === 10);
    assert.ok(falta.distintas > 0);
  });
  it('no gasta más que el worklet', { skip: !GASTO }, async () => {
    const quieto = { ...alAzar(MODULO, 1, 48000), opciones, gestos: [on(5, 60)] };
    const deprisa = { ...quieto, gestos: Array.from({ length: 3750 }, (_, b) => [b % 3 ? on(b, 50 + b % 11) : off(b, 50 + (b - 3) % 11), m(b, 'setPitchSpread', b % 100 / 10), m(b, 'setGateLevel', b % 10 - 5)]).flat() };
    deprisa.gestos.unshift(m(0, 'setRetrigger', 1));
    for (const [nombre, caso] of Object.entries({ quieto, deprisa })) {
      const g = await gasto(programa, MODULO, caso);
      console.log(nombre, JSON.stringify(g));
      assert.ok(g.motor.mediana <= g.worklet.mediana, nombre);
    }
  });
});
