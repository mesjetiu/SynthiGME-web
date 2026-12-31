// Los filtros del motor en C++ (motor/synthiFilter.h), el paso bajo y el paso alto, dan lo mismo que su worklet, muestra a muestra.
// Las pasadas largas: SEMILLAS=50 GASTO=1 node --test tests/motor/synthiFilter.test.js, y otra vez con ASAN=1 en vez de GASTO.
import { before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { filterConfig } from '../../src/assets/js/configs/index.js';
import { opcionesDelWorklet } from '../../src/assets/js/utils/filtroD100.js';
import { alAzar, azar, comparar, compilar, exigir, exigirFicha, FRECUENCIAS, gasto, llena, ruido, salta, seno, testsDeHoy } from './modulo.comparar.mjs';

const { SEMILLAS = 3, ASAN, GASTO } = process.env;
const BANCOS = { 'paso bajo': opcionesDelWorklet(filterConfig.lowPass), 'paso alto': opcionesDelWorklet(filterConfig.highPass) };   // los cuatro de cada uno nacen iguales
const duerme = (dormant) => ({ type: 'setDormant', dormant });
const dial = (d) => (d - 5) * filterConfig.circuito.mandoDeFrecuencia / 10 / 4;
const RECORRIDO = { cutoffControl: [dial(0), dial(10)], response: [0, 10], level: [0, 1] };
const MODULO = {
  nombre: 'synthi-filter', fichero: 'src/assets/js/worklets/synthiFilter.worklet.js', entradas: 1, salidas: [1],
  gira: RECORRIDO, admite: { 0: [-3, 3], cutoffControl: [-2.5, 2.5], level: [-0.6, 0.6] },
  mensajes: [() => duerme(true), () => duerme(false), () => duerme(false), () => ({ ...duerme(false), deGolpe: true })], final: { type: 'stop' }
};

/** Al azar, con los mandos donde caigan, despertándolo a menudo, y la mitad de las veces resonando de sobra */
function tocado(opciones, semilla, fs, segundos) {
  const caso = alAzar({ ...MODULO, variantes: [opciones] }, semilla, fs, segundos), a = azar(semilla + 1000);
  caso.gestos.unshift(...Object.entries(RECORRIDO).map(([p, [min, max]]) => ({ b: 0, valor: [p, min + (max - min) * a()] })));
  const fin = caso.gestos.find(g => g.mensaje?.type === 'stop')?.b ?? caso.bloques;
  for (let b = 0; b < fin; b += 1 + a() * fs / 300 | 0) caso.gestos.push({ b, mensaje: duerme(false) }, ...(a() < 0.5 ? [{ b, valor: ['response', 7 + 3 * a()] }] : []));
  return caso;
}

const pon = (b, p, v) => ({ b, valor: [p, v] }), di = (b, mensaje) => ({ b, mensaje });
const enchufa = (b, s, donde = 0) => ({ b, enchufa: [s, donde] }), suelta = (b, s, donde = 0) => ({ b, suelta: [s, donde] });
const gira = (p, v) => Array.from({ length: 300 }, (_, b) => pon(b + 20, p, v(b)));
const casos = (fs) => {
  const tono = [seno(fs, 330, 0.5)], fuerte = [seno(fs, 440, 3)], enorme = [llena(97, fs, i => (i % 2 ? 60 : -45))];
  const golpe = [llena(fs, fs, i => (i < 24 ? 1 : 0))], malo = [llena(20000, fs, i => (i === 700 ? NaN : i === 2900 ? Infinity : i === 9000 ? -Infinity : Math.sin(i / 20)))];
  const lento = [seno(fs, 3, 2.5)], rapido = [seno(fs, 700, 0.6, -0.2)], desmedido = [ruido(fs, 12)], escalones = [llena(3000, fs, i => ((i / 300 | 0) % 5 - 2) / 2)];
  const barrido = [llena(fs, fs, i => dial(10 * i / fs))];
  const corto = Math.ceil(fs / 128), suena = [enchufa(0, 0)], cv = 'cutoffControl', r = 'response';
  return Object.entries({
    'recién creado, sin nada y sin resonancia': { gestos: [pon(0, r, 0)], callada: true },
    parado: { gestos: suena },
    'sin resonancia, con el corte girando': { gestos: [...suena, pon(0, r, 0), ...gira(cv, b => dial(10 * (b % 60) / 59))] },
    'girando la respuesta': { gestos: [...suena, ...gira(r, b => 10 * (b % 60) / 59)] },
    'girando el nivel': { gestos: [...suena, ...gira('level', b => (b % 40) / 39)] },
    'los tres a la vez, a saltos': { gestos: [...suena, ...gira(cv, b => dial(b * 7 % 11)), ...gira(r, b => b * 3 % 11), ...gira('level', b => b * 3 % 5 / 4)] },
    'oscilando solo, del ruido': { bloques: 2 * corto, gestos: [pon(0, r, 10)] },
    'oscilando solo, con el corte barrido muestra a muestra': { gestos: [pon(0, r, 10), pon(0, cv, 0), enchufa(0, 0, cv)], señales: [barrido] },
    'respuesta al tope y corte arriba del todo': { gestos: [...suena, pon(0, r, 10), pon(0, cv, dial(8)), pon(100, cv, dial(9)), pon(200, cv, dial(10)), pon(280, cv, 8)], señales: [[seno(fs, 9000, 0.7)]] },
    'respuesta al tope y corte abajo del todo': { bloques: 2 * corto, gestos: [...suena, pon(0, r, 10), pon(0, cv, dial(3)), pon(300, cv, dial(0)), pon(500, cv, -8)] },
    'respuesta al tope, con señal fuerte y enorme': { gestos: [...suena, pon(0, r, 10), suelta(200, 0), enchufa(200, 1), suelta(300, 1)], señales: [fuerte, enorme] },
    'los topes, sin resonancia': { gestos: [...suena, pon(0, r, 0), pon(0, cv, dial(7)), suelta(200, 0), enchufa(201, 1)], señales: [fuerte, enorme] },
    'el corte, muestra a muestra: lento, de audio, desmedido y a escalones': { gestos: [...suena, enchufa(20, 1, cv), suelta(90, 1, cv), enchufa(100, 2, cv), suelta(180, 2, cv), enchufa(181, 3, cv), suelta(260, 3, cv), enchufa(270, 4, cv)], señales: [tono, lento, rapido, desmedido, escalones] },
    'el nivel, muestra a muestra, y señal en la respuesta': { gestos: [...suena, enchufa(20, 1, 'level'), suelta(200, 1, 'level'), enchufa(210, 2, r)], señales: [tono, rapido, lento] },
    'conectando y soltando': { gestos: [pon(0, r, 6), enchufa(30, 0), suelta(100, 0), enchufa(200, 1), suelta(201, 1), enchufa(277, 0)], señales: [tono, fuerte] },
    'en estéreo, que solo coge la izquierda': { gestos: suena, señales: [[tono[0], seno(fs, 330, 0.9, 0.1)]] },
    'lo que no son números': { gestos: [...suena, enchufa(200, 0, cv)], señales: [malo] },
    'dormir y despertar resonando, a golpes, y con los mandos cambiados': {
      bloques: 3 * corto, gestos: [...suena, pon(0, r, 10), di(101, duerme(true)), di(102, duerme(false)), di(303, duerme(true)), pon(350, cv, dial(7)), pon(350, r, 8), di(400, { ...duerme(false), deGolpe: true }), suelta(500, 0), di(607, duerme(true)), di(609, duerme(true)), di(700, duerme(false)), enchufa(730, 0), di(731, duerme(false)), di(900, duerme(true)), di(900, duerme(false))], señales: [golpe]
    },
    stop: { gestos: [...suena, di(100, { type: 'stop' }), di(150, duerme(false))] }
  }).map(([nombre, c]) => ({ nombre, fs, bloques: corto, señales: [tono], ...c, gestos: [pon(0, cv, 0), pon(0, r, 5), pon(0, 'level', 1), ...c.gestos] }));
};

describe('los filtros en C++, contra su worklet', { skip: salta }, () => {
  let programa;
  before(() => { programa = compilar({ asan: !!ASAN }); });

  it('los mismos parámetros', () => exigirFicha(programa, MODULO));
  for (const [banco, opciones] of Object.entries(BANCOS)) for (const fs of FRECUENCIAS) {
    for (const caso of casos(fs)) it(`${banco}: ${caso.nombre}, a ${fs}`, async () => {
      const { pico } = await exigir(programa, MODULO, { ...caso, opciones });
      assert.ok(caso.callada ? pico < 1e-3 : pico > 0.05, String(pico));
    });
    it(`${banco}: todo al azar, a ${fs}`, async () => {
      for (let s = 1; s <= SEMILLAS; s++) assert.ok((await exigir(programa, MODULO, tocado(opciones, s, fs, SEMILLAS > 9 ? 10 : 2))).pico > 0.1);
    });
  }
  // synthiFilterAliasing no se puede: pone su propio azar. Lo que mide, oscilar muy agudo y topando, está arriba
  for (const [fichero, minimo] of [['worklets/synthiFilter.worklet.test.js', 1], ...(SEMILLAS < 10 ? [] : [['worklets/dormirYDespertar.test.js', 1], ['worklets/batalla.test.js', 1]])]) {
    it(`lo que prueba hoy ${fichero}, también aquí`, () => {
      const r = testsDeHoy(programa, MODULO, fichero);
      if (GASTO || SEMILLAS > 9) console.log(fichero, JSON.stringify(r));
      assert.ok(!r.distintos.length && r.iguales >= minimo, JSON.stringify(r));
    });
  }
  it('si se estropea, se nota', async () => {
    const caso = { ...casos(48000).find(c => c.nombre.startsWith('dormir y despertar')), opciones: BANCOS['paso bajo'] };
    const roto = (que, por) => comparar(compilar({ sabotaje: ['synthiFilter.h', que, por] }), MODULO, caso);
    const corte = await roto('polo = 1 / (1 + g)', 'g *= 1.0001; polo = 1 / (1 + g)'), vuelta = await roto('vuelta = ic * resistencia', 'vuelta = 1.0001 * ic * resistencia');
    const sin = (b) => comparar(programa, MODULO, caso, { otro: { ...caso, gestos: caso.gestos.filter(g => !(g.b === b && g.mensaje)) } });
    const sinDormir = await sin(101), sinDespertar = await sin(700);
    if (GASTO) console.log(JSON.stringify({ corte, vuelta, sinDormir, sinDespertar }));
    assert.ok(corte.distintas > 0 && vuelta.distintas > 0);
    assert.ok(sinDormir.donde?.bloque === 101 && sinDespertar.donde?.bloque === 700);
  });
  it('no gasta más que el worklet', { skip: !GASTO }, async () => {
    const fs = 48000, bloques = 3750, señales = [[seno(fs, 330, 0.5)], [seno(fs, 700, 0.6)], [seno(fs, 330, 3)], [seno(fs, 90, 0.4)]];
    const puesto = [pon(0, 'cutoffControl', 0), pon(0, 'response', 5), pon(0, 'level', 1)], solo = [...puesto, pon(0, 'response', 10)];
    const todos = Array.from({ length: bloques }, (_, b) => [pon(b, 'cutoffControl', 2 * Math.sin(b / 7)), pon(b, 'response', 5 + 5 * Math.sin(b / 11)), pon(b, 'level', b % 9 / 8)]).flat();
    for (const [banco, opciones] of Object.entries(BANCOS)) for (const [nombre, gestos] of Object.entries({
      dormido: [di(0, duerme(true))], 'sin nada': [...puesto, pon(0, 'response', 0)], 'quieto, sonando': [...puesto, enchufa(0, 0)], oscilando: solo,
      'girando los tres': [enchufa(0, 0), ...todos], 'girando los tres, con señal en ellos y topando': [enchufa(0, 2), enchufa(0, 1, 'cutoffControl'), enchufa(0, 3, 'level'), ...todos]
    })) {
      const g = await gasto(programa, MODULO, { nombre: 'gasto', fs, bloques, opciones, señales, gestos });
      console.log(banco, nombre, JSON.stringify(g));
      assert.ok(g.motor.mediana <= g.worklet.mediana, `${banco}, ${nombre}`);
    }
  });
});
