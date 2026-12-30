// La reverberación de muelle del motor en C++ (motor/springReverb.h) da lo mismo que su worklet, muestra a muestra.
// Las pasadas largas: SEMILLAS=50 GASTO=1 node --test tests/motor/springReverb.test.js, y otra vez con ASAN=1 en vez de GASTO.
import { before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { reverberationConfig } from '../../src/assets/js/configs/index.js';
import { voltiosDeMix } from '../../src/assets/js/utils/reverbD100.js';
import { alAzar, azar, comparar, compilar, exigir, exigirFicha, FRECUENCIAS, gasto, llena, ruido, salta, seno, testsDeHoy } from './modulo.comparar.mjs';

const { SEMILLAS = 3, ASAN, GASTO } = process.env;
const opciones = { circuito: reverberationConfig.circuito };   // como la crea modules/springReverb.js; no hay más que una
const mix = (dial) => voltiosDeMix(dial) / 4;
const duerme = (dormant) => ({ type: 'setDormant', dormant });
const RECORRIDO = { mixControl: [mix(0), mix(10)], level: [0, 1] };
const MODULO = {
  nombre: 'spring-reverb', fichero: 'src/assets/js/worklets/springReverb.worklet.js', entradas: 1, salidas: [1],
  variantes: [opciones], gira: RECORRIDO, admite: { 0: [-3, 3], mixControl: [-2.5, 2.5], level: [-0.6, 0.6] },
  mensajes: [() => duerme(true), () => duerme(false), () => duerme(false), () => ({ ...duerme(false), deGolpe: true })], final: { type: 'stop' }
};
const MATRIZ = 0;   // su entrada

/** Al azar, con los mandos donde caigan, y despertándola a menudo: si no, se pasa el rato callada */
function tocado(semilla, fs, segundos) {
  const caso = alAzar(MODULO, semilla, fs, segundos), a = azar(semilla + 1000);
  caso.gestos.unshift(...Object.entries(RECORRIDO).map(([p, [min, max]]) => ({ b: 0, valor: [p, min + (max - min) * a()] })));
  const fin = caso.gestos.find(g => g.mensaje?.type === 'stop')?.b ?? caso.bloques;
  for (let b = 0; b < fin; b += 1 + a() * fs / 300 | 0) caso.gestos.push({ b, mensaje: duerme(false) });
  return caso;
}

const pon = (b, p, v) => ({ b, valor: [p, v] }), di = (b, mensaje) => ({ b, mensaje });
const enchufa = (b, s, donde = MATRIZ) => ({ b, enchufa: [s, donde] }), suelta = (b, s, donde = MATRIZ) => ({ b, suelta: [s, donde] });
const gira = (p, v) => Array.from({ length: 300 }, (_, b) => pon(b + 20, p, v(b)));
const casos = (fs) => {
  const tono = [seno(fs, 330, 0.5)], fuerte = [seno(fs, 440, 3)], golpes = [llena(fs / 4 | 0, fs, i => (i < 24 ? 1 : 0))], enorme = [llena(97, fs, i => (i % 2 ? 60 : -45))];
  const malo = [llena(20000, fs, i => (i === 700 ? NaN : i === 2900 ? Infinity : i === 9000 ? -Infinity : Math.sin(i / 20)))];
  const lento = [seno(fs, 3, 2.5)], rapido = [seno(fs, 700, 0.6, -0.5)], desmedido = [ruido(fs, 12)], escalones = [llena(3000, fs, i => ((i / 300 | 0) % 5 - 2) / 2)];
  const corto = Math.ceil(fs / 128), suena = [enchufa(0, 0)], cv = 'mixControl';
  return Object.entries({
    'recién creada, sin nada': { gestos: [], callada: true },
    parada: { gestos: suena },
    'solo la directa': { gestos: [pon(0, cv, mix(0)), ...suena], señales: [golpes] },
    'solo los muelles, a golpes': { bloques: 3 * corto, gestos: [pon(0, cv, mix(10)), ...suena], señales: [golpes] },
    'girando la mezcla': { gestos: [...suena, ...gira(cv, b => mix(10 * (b % 60) / 59))] },
    'girando el nivel': { gestos: [...suena, ...gira('level', b => (b % 40) / 39)] },
    'los dos a la vez, a saltos': { gestos: [...suena, ...gira(cv, b => mix(b * 7 % 11)), ...gira('level', b => b * 3 % 5 / 4)] },
    'la mezcla, muestra a muestra: lenta, de audio, desmedida y a escalones': { gestos: [...suena, enchufa(20, 1, cv), suelta(90, 1, cv), enchufa(100, 2, cv), suelta(180, 2, cv), enchufa(181, 3, cv), suelta(260, 3, cv), pon(260, cv, mix(8)), enchufa(270, 4, cv)], señales: [tono, lento, rapido, desmedido, escalones] },
    'el nivel, muestra a muestra': { gestos: [...suena, enchufa(20, 1, 'level'), suelta(200, 1, 'level')], señales: [tono, rapido] },
    'los topes: a tope y pasándose': { gestos: [...suena, pon(120, cv, mix(3)), pon(200, cv, mix(10)), suelta(250, 0), enchufa(251, 1)], señales: [fuerte, enorme] },
    'conectando y soltando, que la cola sigue': { bloques: 3 * corto, gestos: [enchufa(30, 0), suelta(200, 0), enchufa(500, 1), suelta(501, 1), enchufa(777, 0)], señales: [tono, fuerte] },
    'en estéreo, que solo coge la izquierda': { gestos: suena, señales: [[seno(fs, 100, 0.7), seno(fs, 200, 0.7)].map((c, _, l) => c.slice(0, Math.min(...l.map(x => x.length))))] },
    'lo que no son números': { gestos: [...suena, enchufa(200, 0, cv)], señales: [malo] },
    'dormir y despertar, con cola y sin ella, y los mandos cambiados': {
      bloques: 4 * corto, gestos: [...suena, di(101, duerme(true)), di(102, duerme(false)), di(303, duerme(true)), pon(350, cv, mix(9)), pon(350, 'level', 0.4), di(400, { ...duerme(false), deGolpe: true }), suelta(600, 0), di(607, duerme(true)), di(609, duerme(true)), di(700, duerme(false)), enchufa(730, 0), di(731, duerme(false)), di(1000, duerme(true)), di(1000, duerme(false))]
    },
    'un silencio largo, y otra vez': { bloques: 12 * corto, gestos: [...suena, suelta(corto, 0), enchufa(11 * corto, 0)] },
    stop: { gestos: [...suena, di(100, { type: 'stop' }), di(150, duerme(false))] }
  }).map(([nombre, c]) => ({ nombre, fs, bloques: corto, opciones, señales: [tono], ...c, gestos: [pon(0, cv, mix(5)), pon(0, 'level', 1), ...c.gestos] }));
};

describe('la reverberación de muelle en C++, contra su worklet', { skip: salta }, () => {
  let programa;
  before(() => { programa = compilar({ asan: !!ASAN }); });

  it('los mismos parámetros', () => exigirFicha(programa, MODULO));
  for (const fs of FRECUENCIAS) {
    for (const caso of casos(fs)) it(`${caso.nombre}, a ${fs}`, async () => {
      const { pico } = await exigir(programa, MODULO, caso);
      assert.ok(caso.callada ? pico < 1e-9 : pico > 0.1, String(pico));
    });
    it(`todo al azar, a ${fs}`, async () => {
      for (let s = 1; s <= SEMILLAS; s++) assert.ok((await exigir(programa, MODULO, tocado(s, fs, SEMILLAS > 9 ? 10 : 3))).pico > 0.1);
    });
  }
  it('lo que prueba hoy springReverb.worklet, también aquí', () => {
    const r = testsDeHoy(programa, MODULO, 'worklets/springReverb.worklet.test.js');
    if (GASTO) console.log('springReverb.worklet', JSON.stringify(r));
    // Uno de ellos le corta la cola por dentro al segundo y medio: hasta ahí, lo mismo
    assert.ok(r.distintos.length === 1 && r.distintos[0].de > 11000 && r.distintos[0].bloque >= 563, JSON.stringify(r));
    assert.ok(r.iguales >= 14 && !Object.keys(r.sinPasar).length, JSON.stringify(r));
  });
  it('lo que prueba hoy batalla, también aquí', { skip: SEMILLAS < 10 }, () => {
    const r = testsDeHoy(programa, MODULO, 'worklets/batalla.test.js');
    console.log('batalla', JSON.stringify(r));
    assert.ok(!r.distintos.length && r.iguales > 0, JSON.stringify(r));
  });
  it('si se estropea, se nota', async () => {
    const caso = casos(48000).find(c => c.nombre.startsWith('dormir y despertar'));
    const roto = (que, por) => comparar(compilar({ sabotaje: ['springReverb.h', que, por] }), MODULO, caso);
    const muelles = await roto('m.pierde = ', 'm.pierde = 1.0001 * '), mezcla = await roto('delMuelle.reposo, 0', '1.0001 * delMuelle.reposo, 0');
    const sin = (b) => comparar(programa, MODULO, caso, { otro: { ...caso, gestos: caso.gestos.filter(g => !(g.b === b && g.mensaje)) } });
    const sinDormir = await sin(101), sinDespertar = await sin(700);
    if (GASTO) console.log(JSON.stringify({ muelles, mezcla, sinDormir, sinDespertar }));
    assert.ok(muelles.distintas > 0 && mezcla.distintas > 0);
    assert.ok(sinDormir.donde?.bloque === 101 && sinDespertar.donde?.bloque >= 700 && sinDespertar.dB > -40);
  });
  it('no gasta más que el worklet', { skip: !GASTO }, async () => {
    const fs = 48000, bloques = 3750, base = { nombre: 'gasto', fs, bloques, opciones, señales: [[seno(fs, 330, 0.5)], [seno(fs, 700, 0.6, -0.5)], [seno(fs, 330, 3)], [seno(fs, 90, 0.4)]] };
    const todos = Array.from({ length: bloques }, (_, b) => [pon(b, 'mixControl', 3 * Math.sin(b / 7)), pon(b, 'level', b % 9 / 8)]).flat(), puesta = [pon(0, 'mixControl', 0), pon(0, 'level', 1)];
    for (const [nombre, gestos] of Object.entries({
      dormida: [di(0, duerme(true))], 'sin nada': puesta, 'quieta, sonando': [...puesta, enchufa(0, 0)], 'girando los dos': [enchufa(0, 0), ...todos],
      'girando los dos, con señal en ellos y topando': [enchufa(0, 2), enchufa(0, 1, 'mixControl'), enchufa(0, 3, 'level'), ...todos]
    })) {
      const g = await gasto(programa, MODULO, { ...base, gestos });
      console.log(nombre, JSON.stringify(g));
      assert.ok(g.motor.mediana <= g.worklet.mediana, nombre);
    }
  });
});
