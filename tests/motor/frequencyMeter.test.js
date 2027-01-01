// El frecuencímetro del motor en C++ (motor/frequencyMeter.h): el contador del panel 2 y su convertidor lineal/TTL, contra sus notas
// (module_research/frequency_meter/NOTAS.md, de los planos D100-18 C1 y D100-23 W1 y de la hoja de datos del ICM7216). Lo que ellas dan por decidido, no lo
// dicen los planos: es decisión nuestra, y aquí se dice. Las señales, en voltios de la matriz.
//   WEB=1 node --test tests/motor/frequencyMeter.test.js                la misma vara, para el worklet de hoy: las que no pasa están en motor/LEEME.md
//   SEMILLAS=50 [ASAN=1 | GASTO=1 | MIRA=1] node --test tests/motor/frequencyMeter.test.js
import { before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { alAzar, azar, compilar, enC, enJs, exigirFicha, FRECUENCIAS, gasto, llena, ruido, salta, seno } from './modulo.comparar.mjs';
import { frequencyMeterConfig as CONFIG } from '../../src/assets/js/configs/index.js';

const { WEB, ASAN, GASTO, MIRA } = process.env, SEMILLAS = +(process.env.SEMILLAS ?? 2);
const N = 128, V = 4, { audio } = CONFIG, RELOJ = audio.clockHz, PUERTAS = CONFIG.ranges.map(r => r.gateSeconds), CICLOS = CONFIG.ranges.map(r => r.cycles);
const [FRECUENCIA, PERIODO, RAZON, INTERVALO, UNIDADES, OSCILADOR] = CONFIG.functions.keys();
const opciones = (funcion, rango) => ({ ...audio, initialFunction: funcion, initialRange: rango });
const di = (type, value) => ({ type, value }), dormir = (dormant) => ({ type: 'setDormant', dormant });
const MODULO = {
  nombre: 'frequency-meter', fichero: 'src/assets/js/worklets/frequencyMeter.worklet.js', entradas: 1, salidas: [1],
  variantes: CONFIG.functions.flatMap((_, f) => PUERTAS.slice(0, 3).map((_, r) => opciones(f, r))), admite: { 0: [-1.5, 1.5] }, final: { type: 'stop' },
  mensajes: [a => di('setFunction', a() * 6 | 0), a => di('setRange', a() * 3 | 0), a => di('setRange', a() * 4 | 0), a => dormir(a() < 0.4)]
};
/** Umbrales: 0,6 V del 1N4148, R3 10K y R4 100K a +5 V. Cuenta al subir de 1,16 V, y se rearma al bajar de 0,66 */
const CUENTA = 1.16, REARMA = 0.66, CORTE = 4823;
/** El pico que hace falta a cada frecuencia, con el polo de C1 */
const hace = (hz) => CUENTA * Math.sqrt(1 + (hz / CORTE) ** 2);
const cerca = (a, b, t, que = '') => assert.ok(Math.abs(a - b) <= t, `${que}: ${a}, y no ${b} ± ${t}`);

describe('el frecuencímetro en C++', { skip: salta }, () => {
  let programa;
  before(() => { programa = compilar({ asan: !!ASAN }); });
  /** Las lecturas: [{ s, count, overflow }]. `onda`, una señal que se repite, o lo que vale en cada segundo; `gestos`, [segundos, mensaje]… */
  const leer = async (fs, [funcion, rango], segundos, onda, gestos = []) => {
    const bloques = Math.ceil(segundos * fs / N), x = typeof onda === 'function' ? llena(bloques * N, fs, (_, t) => onda(t) / V) : onda?.map(v => v / V);
    const caso = { fs, bloques, opciones: opciones(funcion, rango), señales: x ? [[x]] : [], gestos: [...(x ? [{ b: 0, enchufa: [0, 0] }] : []), ...gestos.map(([s, mensaje]) => ({ b: Math.round(s * fs / N), mensaje }))] };
    return (WEB ? await enJs(MODULO, caso) : enC(programa, MODULO, caso)).avisos.map(a => { assert.equal(a.type, 'reading'); return { s: a.b * N / fs, count: a.count, overflow: a.overflow }; });
  };

  it('la ficha', () => exigirFicha(programa, MODULO));

  for (const fs of FRECUENCIAS) describe(`a ${fs}`, () => {
    it('FREQUENCY, de 20 Hz a 16 kHz, en las cuatro puertas: ±1 en la última cifra, que es lo que promete un contador', async () => {
      for (const hz of [20, 55, 440, 1000, 4186, 6789, 9973, 12345, 14001, 16000]) for (const [r, puerta] of PUERTAS.entries()) {
        const l = await leer(fs, [FRECUENCIA, r], puerta * (puerta < 1 ? 4 : 1) + 1, seno(fs, hz, 1.3 * hace(hz)));
        assert.ok(l.length, `${hz} Hz, ${puerta} s`); for (const { count, overflow } of l) { cerca(count, hz * puerta, 1, `${hz} Hz, ${puerta} s`); assert.equal(overflow, false); }
      }
    });
    it('PERIOD, en los cuatro rangos: un pulso de reloj, y 20 ns de lo que se aparta el cruce entre muestras', async () => {
      for (const hz of [20, 55, 440, 750, 1000, 2500, 5000]) for (const [r, ciclos] of CICLOS.entries()) {
        if (ciclos / hz > 10) continue;
        const l = await leer(fs, [RAZON, r], 2.2 * ciclos / hz + 0.6, seno(fs, hz, 5), [[0.05, di('setFunction', PERIODO)]]); assert.ok(l.length);   // al enchufar, C1 se está cargando: no cuenta
        for (const { count } of l) cerca(count, ciclos / hz * RELOJ, 1 + 20e-9 * RELOJ, `${hz} Hz, ${ciclos} ciclos`);
      }
    });
    it('hace falta llegar a 1,16 V, y más cuanto más agudo, por C1: con un 5 % de más se lee y con un 5 % de menos, no (a 15 kHz, un 10)', async () => {
      for (const hz of [30, 440, 2000, 4823, 8000, 11111, 15000]) {
        const justo = hz > 12000 ? 0.1 : 0.05;
        cerca((await leer(fs, [FRECUENCIA, 1], 0.5, seno(fs, hz, (1 + justo) * hace(hz)))).at(-1).count, hz / 10, 1, `${hz} Hz`);
        const poco = (await leer(fs, [FRECUENCIA, 1], 0.5, seno(fs, hz, (1 - justo) * hace(hz)))).map(a => a.count); cerca(poco[0], 0, 1, 'el golpe de enchufarla'); assert.equal(poco.at(-1), 0, `${hz} Hz`);
      }
    });
    it('la histéresis, de 0,5 V: cuenta al subir de 1,16 y no vuelve a contar si no baja de 0,66. Lo de abajo de cero no cuenta', async () => {
      const total = async (f) => (await leer(fs, [UNIDADES, 0], 1.1, (t) => (t < 1 ? f(t) : 0))).at(-1).count;
      const entre = (arriba, abajo) => (t) => abajo + (arriba - abajo) * (1 - Math.abs(1 - t * 100 % 2)), escalones = (arriba, abajo) => (t) => (t % 0.02 < 0.01 ? arriba : abajo);
      // Despacio, al 1 %; de golpe, al 5 % del salto: uno sin espacio entre dos muestras lleva su rizo
      for (const [forma, justo] of [[entre, 0.012], [escalones, 0.11]]) {
        assert.equal(await total(forma(CUENTA + justo, 0)), 50); assert.equal(await total(forma(CUENTA - justo, 0)), 0);
        assert.equal(await total(forma(3, REARMA - justo)), 50); assert.equal(await total(forma(3, REARMA + justo)), 1);
      }
      assert.equal(await total(escalones(-0.5, -8)), 0);
    });
    it('cuenta pasos, no la fundamental: una onda que sube dos veces por ciclo lee el doble (Handbook, 78)', async () => {
      const l = await leer(fs, [FRECUENCIA, 2], 1.3, (t) => 4 * Math.sin(2 * Math.PI * 200 * t) + 4 * Math.sin(2 * Math.PI * 400 * t + 1)); cerca(l[0].count, 400, 1);
      for (const [que, f] of [['cuadrada', t => (t * 330 % 1 < 0.5 ? 4 : -4)], ['sierra', t => 8 * (t * 330 % 1) - 4], ['pulso estrecho', t => (t * 330 % 1 < 0.1 ? 4 : -1)]]) cerca((await leer(fs, [FRECUENCIA, 2], 1.3, f))[0].count, 330, 1, que);
    });
    it('sin señal: FREQUENCY, cero; PERIOD, FREQUENCY RATIO y TIME INTERVAL no acaban, tampoco con señal los dos últimos, que les falta la entrada B', async () => {
      for (const x of [null, new Float32Array(1), Float32Array.of(5)]) for (const r of [0, 1, 2]) {
        const l = (await leer(fs, [FRECUENCIA, r], 1.5, x)).map(a => a.count); cerca(l[0], 0, x?.[0] ? 1 : 0, 'al enchufar una continua, un paso'); if (r < 2) assert.equal(l.at(-1), 0); assert.deepEqual(await leer(fs, [PERIODO, r], 1.5, x), []);
      }
      for (const f of [RAZON, INTERVALO]) for (const r of [0, 1, 2, 3]) for (const x of [null, seno(fs, 440, 4)]) assert.deepEqual(await leer(fs, [f, r], 1, x), []);
    });
    it('OSC FREQUENCY, su propio reloj, sin señal o con ella; con la puerta de 10 s no cabe, y lo dice', async () => {
      for (const [r, puerta] of PUERTAS.entries()) for (const x of r < 3 ? [null, seno(fs, 440, 4)] : [null]) {
        const l = await leer(fs, [OSCILADOR, r], puerta + 0.1, x); assert.deepEqual(l.map(a => [a.count, a.overflow]), [r < 3 ? [RELOJ * puerta, false] : [0, true]]); cerca(l[0].s, puerta, 2 * N / fs);
      }
    });
    it('con ruido: lee siempre parecido, y si no llega al umbral, cero', async () => {
      const l = (await leer(fs, [FRECUENCIA, 1], 6, ruido(fs, 6))).map(a => a.count), media = l.reduce((a, b) => a + b) / l.length; assert.ok(l.length > 5);
      assert.ok(media > 200 && media < 1000, `${media}`); for (const x of l) cerca(x, media, 0.15 * media);
      assert.deepEqual((await leer(fs, [FRECUENCIA, 1], 2, ruido(fs, 1))).map(a => a.count), [0]);
      const a = azar(7), sucia = await leer(fs, [FRECUENCIA, 2], 1.3, (t) => 4 * Math.sin(2 * Math.PI * 440 * t) + 0.3 * (2 * a() - 1)); cerca(sucia[0].count, 440, 1, 'un tono con ruido por debajo de la histéresis');
    });
    it('si cambia la frecuencia, la primera medida entera ya es la nueva; y 0,2 s entre medidas', async () => {
      let f = 0; const l = await leer(fs, [FRECUENCIA, 1], 2, (t) => { f += (t < 1 ? 440 : 1000) / fs; return 4 * Math.sin(2 * Math.PI * f); });
      for (const { s, count } of l) if (s < 1) cerca(count, 44, 1); else if (s > 1.4) cerca(count, 100, 1);
      assert.ok(l.some(a => a.s < 1.42 && Math.abs(a.count - 100) <= 1));
      let c = 0; const sube = (await leer(fs, [FRECUENCIA, 0], 2.2, (t) => { c += (500 + 3000 * t) / fs; return 6 * Math.sin(2 * Math.PI * c); }));   // cada medida, distinta
      for (let i = 1; i < sube.length; i++) cerca(sube[i].s - sube[i - 1].s, 0.21, 2.1 * N / fs);
      assert.ok(sube.length >= 9);
    });
    it('UNIT COUNTER: cuenta sin parar y lo enseña 20 veces por segundo (decisión nuestra); RANGE no le hace nada, y entrar en la función lo pone a cero', async () => {
      const rafaga = (t) => (t > 0.1 && t < 1.1 ? 4 * Math.sin(2 * Math.PI * 440 * (t - 0.1)) : 0);
      const l = await leer(fs, [UNIDADES, 0], 2, rafaga, [[0.4, di('setRange', 2)], [0.6, di('setRange', 0)]]); assert.equal(l.at(-1).count, 440); assert.ok(l.length > 19 && l.length < 23, `${l.length}`);
      for (let i = 1; i < l.length; i++) assert.ok(l[i].count > l[i - 1].count);
      const otra = await leer(fs, [UNIDADES, 0], 2, rafaga, [[1.2, di('setFunction', RAZON)], [1.4, di('setFunction', UNIDADES)]]); assert.equal(otra.at(-1).count, 0); assert.equal(otra.at(-2).count, 440);
    });
    it('FUNCTION y RANGE cortan la medida y empiezan otra, sin tocar lo que se lee; repetir el que ya está, no', async () => {
      const la = seno(fs, 440, 4);
      let l = await leer(fs, [FRECUENCIA, 2], 2.1, la, [[0.9, di('setRange', 1)]]); cerca(l[0].s, 1, 3 * N / fs); cerca(l[0].count, 44, 1);
      l = await leer(fs, [FRECUENCIA, 2], 1.1, la, [[0.9, di('setRange', 2)], [0.5, di('setFunction', FRECUENCIA)]]); cerca(l[0].s, 1, 3 * N / fs); cerca(l[0].count, 440, 1);
      l = await leer(fs, [FRECUENCIA, 1], 1, la, [[0.35, di('setFunction', PERIODO)]]); cerca(l.at(-1).count, 10 / 440 * RELOJ, 1.2); assert.ok(l.every(a => a.s < 0.35 || a.count > 1e5));
    });
    it('dormido no lee nada; al despertar, medida nueva y se dice aunque sea la de antes, y las unidades siguen donde iban (decisión nuestra)', async () => {
      const la = seno(fs, 440, 4), l = await leer(fs, [FRECUENCIA, 1], 3, la, [[1, dormir(true)], [2, dormir(false)]]);
      assert.ok(!l.some(a => a.s > 1.01 && a.s < 2.09)); const primera = l.find(a => a.s > 2); cerca(primera.s, 2.1, 3 * N / fs); cerca(primera.count, 44, 1);
      const u = await leer(fs, [UNIDADES, 1], 3, la, [[1, dormir(true)], [2, dormir(false)]]); cerca(u.at(-1).count, 880, 25); assert.ok(!u.some(a => a.s > 1.01 && a.s < 1.99));
    });
    it('parado, nada más', async () => { assert.ok((await leer(fs, [UNIDADES, 1], 1, seno(fs, 440, 4), [[0.5, { type: 'stop' }]])).every(a => a.s < 0.51)); });
  });

  // --- Que no se rompa
  const sana = (a) => a.type === 'reading' && Number.isInteger(a.count) && a.count >= 0 && a.count < audio.maxCount && typeof a.overflow === 'boolean';
  for (const fs of FRECUENCIAS) it(`un mono, ${SEMILLAS} veces, a ${fs}: cifras siempre posibles, y al acabar sigue midiendo`, async () => {
    for (let n = 1; n <= SEMILLAS; n++) {
      const c = { ...alAzar({ ...MODULO, final: null }, n, fs, SEMILLAS > 9 ? 10 : 4) }, b = c.bloques; c.señales.push([seno(fs, 1000, 1)]); c.bloques += Math.ceil(fs / N);
      const puestas = new Set(); for (const g of c.gestos) { if (g.enchufa) puestas.add(g.enchufa[0]); if (g.suelta) puestas.delete(g.suelta[0]); }
      for (const s of puestas) c.gestos.push({ b, suelta: [s, 0] });
      c.gestos.push({ b, enchufa: [c.señales.length - 1, 0] }, ...[dormir(false), di('setFunction', UNIDADES), di('setFunction', FRECUENCIA), di('setRange', 1)].map(mensaje => ({ b, mensaje })));
      const r = enC(programa, MODULO, c); assert.ok(r.avisos.every(sana), `semilla ${n}`); cerca(r.avisos.at(-1).count, 100, 1, `semilla ${n}`);
    }
  });
  it('a tope, a frecuencias raras, con muestras rotas y con opciones y mandos imposibles', async () => {
    for (const fs of [3000, 44100, 48000, 192000]) for (const [f] of CONFIG.functions.entries()) for (const x of [ruido(fs, 100), seno(fs, fs / 2.1, 1e6), Float32Array.of(1e30, -1e30), Float32Array.of(3, -3)])
      assert.ok(enC(programa, MODULO, { fs, bloques: fs / N | 0, opciones: opciones(f, 0), señales: [[x]], gestos: [{ b: 0, enchufa: [0, 0] }] }).avisos.every(sana));
    for (const mal of [NaN, Infinity, -Infinity, 1e30]) {
      const fs = 48000, x = Float32Array.from({ length: fs }, (_, i) => (i === 3000 ? mal : Math.sin(2 * Math.PI * 1000 * i / fs))), { avisos } = enC(programa, MODULO, { fs, bloques: 700, opciones: opciones(FRECUENCIA, 1), señales: [[x]], gestos: [{ b: 0, enchufa: [0, 0] }] });
      assert.ok(avisos.length && avisos.every(a => sana(a) && Math.abs(a.count - 100) <= (mal > 0 ? 2 : 1)), `${mal}`);
    }
    for (const roto of [{ initialFunction: NaN }, { initialFunction: 99, initialRange: -7 }, { pauseSeconds: 0 }, { pauseSeconds: -1 }, { pauseSeconds: NaN }, { liveRefreshSeconds: 0 }, { maxCount: 0 }, { maxCount: NaN }, { clockHz: 1e300 }, { clockHz: NaN }, { feedbackF: 0 }, { r4Ohm: 0 }]) for (const f of [0, 1, 4, 5])
      assert.ok(enC(programa, MODULO, { fs: 48000, bloques: 200, opciones: { ...opciones(f, 0), ...roto }, señales: [[seno(48000, 1000, 1)]], gestos: [{ b: 0, enchufa: [0, 0] }, { b: 99, mensaje: di('setFunction', NaN) }, { b: 120, mensaje: di('setRange', 1e9) }] }).avisos.every(sana), JSON.stringify(roto));
  });

  // --- Contra la web, de aviso: MIRA=1, todo; MIRA=2, sin las señales de ruido, que es donde se apartan: la web cuenta de más lo muy agudo (su C1 corta
  // menos de lo que dice el plano) y se salta los picos que caen entre dos muestras
  it('contra la web', { skip: !MIRA }, async () => {
    for (const fs of FRECUENCIAS) {
      const r = { lecturas: 0, otras: 0, iguales: 0, 'a una': 0, lejos: 0 }, peores = [];
      for (let n = 1; n <= SEMILLAS; n++) {
        const c = alAzar(MODULO, n, fs, 10); if (MIRA === '2') for (const i of [2, 3, 6]) c.señales[i] = [seno(fs, 300 * i, 1.2)]; const [js, m] = [(await enJs(MODULO, c)).avisos, enC(programa, MODULO, c).avisos], por = new Map(m.map(a => [a.b, a]));
        for (const a of js) {
          r.lecturas++; const b = por.get(a.b) ?? por.get(a.b + 1) ?? por.get(a.b - 1); if (!b) { r.otras++; continue; }
          const d = Math.abs(a.count - b.count); if (!d) r.iguales++; else if (d <= 1 || d < 1e-3 * a.count) r['a una']++; else { r.lejos++; peores.push(`${n}@${a.b} ${a.count}/${b.count}`); }
        }
        r.otras += Math.max(0, m.length - js.length);
      }
      console.log(fs, r, peores.slice(0, 20).join(' | '));
    }
  });
  it('lo que gasta', { skip: !GASTO }, async () => {
    const fs = 48000;
    for (const [que, f, x, mas] of [['dormido', 0, seno(fs, 440, 1), [{ b: 1, mensaje: dormir(true) }]], ['sin señal', 0, null], ['440 Hz', 0, seno(fs, 440, 1)], ['5 kHz', 0, seno(fs, 5000, 1)], ['unidades, sierra', 4, llena(109, fs, i => i / 54 - 1)], ['ruido', 0, ruido(fs, 1.5)]])
      console.log(que, JSON.stringify(await gasto(programa, MODULO, { fs, bloques: 1500, opciones: opciones(f, 1), señales: x ? [[x]] : [], gestos: [...(x ? [{ b: 0, enchufa: [0, 0] }] : []), ...(mas ?? [])] })));
  });
});
