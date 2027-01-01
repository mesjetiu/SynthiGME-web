// El limitador de pendiente en el motor en C++ (motor/slewLimiter.h): que haga lo que dicen los planos D100-06 C1 y W, a 48.000 y a 44.100.
// Las pasadas largas: SEMILLAS=50 ASAN=1 GASTO=1 node --test tests/motor/slewLimiter.test.js
import { before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { slewLimiterConfig } from '../../src/assets/js/configs/index.js';
import { alAzar, azar, comparar, compilar, enC, exigirFicha, FRECUENCIAS, gasto, llena, ruido, salta, seno } from './modulo.comparar.mjs';

const { SEMILLAS = 3, ASAN, GASTO } = process.env;
const conMando = (initialRate) => ({ ...slewLimiterConfig.audio, initialRate });
const poner = (b, value, deGolpe) => ({ b, mensaje: { type: 'setRate', value, ...(deGolpe && { deGolpe }) } });
const dormir = (b, dormant) => ({ b, mensaje: { type: 'setDormant', dormant } });
const MUEVE = [(a) => poner(0, 10 * a()).mensaje, (a) => poner(0, 10 * a(), true).mensaje, (a) => poner(0, a() < 0.5 ? 0 : 10).mensaje];
const MODULO = {
  nombre: 'slew-limiter', fichero: 'src/assets/js/worklets/slewLimiter.worklet.js', entradas: 1, salidas: [1],
  variantes: [0, 2, 5, 9].map(conMando), inicio: { slewCV: 0 }, gira: { slewCV: [-3, 2] }, admite: { 0: [-3, 3], slewCV: [-3, 1.5] }, mensajes: MUEVE
};
const DUERME = { ...MODULO, mensajes: [...MUEVE, () => dormir(0, true).mensaje, () => dormir(0, false).mensaje, () => dormir(0, false).mensaje] };

// Las cifras, escritas aquí y no leídas del código. De dónde sale cada una: module_research/slew_limiters/NOTAS.md
const V = 4;                                         // V por unidad
// C: la corriente del 3080 es (11,4 V − cursor − CV) / 1M2, y carga 0,1 µF. W: el cursor va de 0 a 12 V, lineal. A 0, 95 V/s; a 9,5, nada.
// IC5 no pasa de 10,5 V: con CV negativo, hasta 182,5 V/s
const PENDIENTE = (mando, cv = 0) => Math.max(0, Math.min(10.5, -(1.2 * mando + cv)) + 11.4) / 0.12;
const SUBE = 0.965, BAJA = 0.978;                    // C: lo que el 3080 da de esa corriente con IC2 topado arriba (10,5 V) y abajo (−11,9 V), entre R5 y R6
const MARGEN = 0.005;                                // las dos de arriba están redondeadas a tres cifras
const CORTE = 4823;                                  // Hz. C: 330p con 100K, en la entrada y en el control
const TOPE = 10.5;                                   // V. C: 3140 a ±12 V
const MANDO_S = 0.015;                               // decisión nuestra: lo que tarda el mando en llegar
const dB = (x) => 20 * Math.log10(x);
const cerca = (x, y, margen, que) => assert.ok(Math.abs(x - y) <= margen, `${que}: ${x}, y no ${y} ± ${margen}`);

describe('el limitador de pendiente en C++', { skip: salta }, () => {
  let programa;
  before(() => { programa = compilar({ asan: !!ASAN }); });
  it('los mismos parámetros que en la web', () => exigirFicha(programa, MODULO));

  for (const fs of FRECUENCIAS) describe(`a ${fs}`, () => {
    const fija = (v) => Float32Array.of(v), s = (hz, v, centro = 0) => seno(fs, hz, v, centro), B = (segundos) => Math.round(segundos * fs / 128);
    /** Lo que sale, en voltios, con `x` en la entrada y `cv` en el control, también en voltios y enchufadas desde el principio */
    const suena = ({ x, cv, mando = 0, segundos = 1, señales = [], gestos = [] }) => enC(programa, MODULO, {
      fs, bloques: Math.ceil(segundos * fs / 128), opciones: conMando(mando),
      señales: [x ?? fija(0), cv ?? fija(0), ...señales].map(y => [y.map(v => v / V)]),
      gestos: [...(x ? [{ b: 0, enchufa: [0, 0] }] : []), ...(cv ? [{ b: 0, enchufa: [1, 'slewCV'] }] : []), ...gestos]
    }).sale.map(v => v * V);
    /** La recta que mejor pasa por y, entre dos tiempos: su pendiente en V/s y lo más que se separa de ella */
    const recta = (y, de, a) => {
      const i0 = Math.round(de * fs), n = Math.round(a * fs) - i0; let sy = 0, sxy = 0, sxx = 0;
      for (let i = 0; i < n; i++) sy += y[i0 + i];
      for (let i = 0; i < n; i++) { const t = (i - (n - 1) / 2) / fs; sxy += t * y[i0 + i]; sxx += t * t; }
      const vs = sxy / sxx; let fuera = 0;
      for (let i = 0; i < n; i++) fuera = Math.max(fuera, Math.abs(y[i0 + i] - sy / n - vs * (i - (n - 1) / 2) / fs));
      return { vs, fuera };
    };
    const nota = (x, f, segundos = 1) => {
      const n = Math.round(segundos * fs), y = x.subarray(x.length - n), w = 2 * Math.PI * f / fs; let re = 0, im = 0;
      for (let i = 0; i < n; i++) { re += y[i] * Math.cos(w * i); im += y[i] * Math.sin(w * i); }
      return 2 * Math.hypot(re, im) / n;
    };
    const pico = (x) => x.reduce((m, v) => Math.max(m, Math.abs(v)), 0), media = (x) => x.reduce((m, v) => m + v, 0) / x.length;
    /** Entre una muestra y la siguiente no puede haber más que la pendiente: un salto es otra cosa. `salvo`, los bloques en que se duerme o despierta */
    const sinSaltos = (y, que, vs = PENDIENTE(0, -40), salvo = new Set()) => {
      const cabe = vs * BAJA * (1 + MARGEN) / fs + 2e-6;   // lo último, el redondeo a 32 bits
      for (let i = 1; i < y.length; i++) {
        if (i % 128 === 0 && salvo.has(i / 128)) continue;
        assert.ok(Math.abs(y[i] - y[i - 1]) <= cabe, `${que}: salta ${y[i] - y[i - 1]} V en la muestra ${i}, y caben ${cabe}`);
      }
    };

    it('sube y baja en línea recta, a 95 V/s con el mando a 0 y cada vez menos, y por encima de 9,5 se congela', (t) => {
      const da = [];
      for (const d of [0, 1, 2.5, 5, 7.5, 9, 9.4]) {
        const [sube, baja] = [8, -8].map(v => recta(suena({ x: fija(v), mando: d, segundos: 0.1 }), 0.005, 0.08));
        cerca(sube.vs / (PENDIENTE(d) * SUBE), 1, MARGEN, `sube, el mando a ${d}`);
        cerca(-baja.vs / (PENDIENTE(d) * BAJA), 1, MARGEN, `baja, el mando a ${d}`);
        for (const r of [sube, baja]) assert.ok(r.fuera < 2e-6, `el mando a ${d}: no es recta, ${r.fuera} V`);
        cerca(-baja.vs / sube.vs, 1.014, 0.0015, `bajar contra subir, el mando a ${d}`);
        da.push(`${d}: ${sube.vs.toFixed(2)} y ${baja.vs.toFixed(2)}`);
      }
      t.diagnostic(`V/s, ${da.join('; ')}`);
      for (const d of [9.5, 9.7, 10]) assert.ok(pico(suena({ x: fija(8), mando: d })) < 1e-9, `el mando a ${d}, y se mueve`);
    });
    it('la tensión de control suma al mando: positiva frena hasta parar, y negativa acelera hasta 182 V/s', () => {
      for (const [d, cv] of [[0, 2], [0, 6], [0, 11], [5, 2], [5, -3], [5, -6], [9, -8], [0, -3], [0, -9], [0, -10.5], [0, -14], [0, -40], [10, -2], [10, -12], [10, -30]]) {
        const [sube, baja] = [10, -10].map(v => recta(suena({ x: fija(v), cv: fija(cv), mando: d, segundos: 0.06 }), 0.005, 0.05));
        cerca(sube.vs / (PENDIENTE(d, cv) * SUBE), 1, MARGEN, `sube, el mando a ${d} y ${cv} V`);
        cerca(-baja.vs / (PENDIENTE(d, cv) * BAJA), 1, MARGEN, `baja, el mando a ${d} y ${cv} V`);
      }
      for (const [d, cv] of [[0, 11.5], [0, 40], [5, 5.5], [10, 3], [10, -0.5]]) {   // pasado lo que tarda en llegar el control, 33 µs
        const y = suena({ x: fija(8), cv: fija(cv), mando: d }).subarray(fs / 1000 | 0); assert.ok(y[0] < 0.01 && y.every(v => v === y[0]), `el mando a ${d} y ${cv} V, y se mueve`);
      }
    });
    it('al llegar se queda en la entrada, exacta y sin temblar: ganancia 1, sin invertir, y no pasa de 10,5 V', () => {
      for (const d of [0, 5, 9]) for (const v of [4, -4, 0.3, -0.001]) {
        const y = suena({ x: fija(v), mando: d, segundos: 0.05 + Math.abs(v) / (PENDIENTE(d) * SUBE) }), fin = y.subarray(y.length - B(0.03) * 128);
        for (let i = 1; i < y.length; i++) assert.ok((y[i] - y[i - 1]) * Math.sign(v) >= 0 && Math.abs(y[i]) <= Math.abs(Math.fround(v)), `a ${v} V, el mando a ${d}: se vuelve o se pasa en ${i}, ${y[i]} V`);
        for (const z of fin) assert.equal(z, fin[0]); cerca(fin[0], v, 1e-6, `a ${v} V, el mando a ${d}`);
      }
      for (const v of [30, -30, 4000]) cerca(suena({ x: fija(v), segundos: 0.3 }).at(-1), Math.sign(v) * TOPE, 1e-5, `con ${v} V`);
    });
    it('un seno que le cabe sale igual; los 330p de la entrada y del control, a 4.823 Hz', () => {
      for (const [f, v, d] of [[2, 4, 0], [20, 0.5, 0], [200, 0.05, 0], [1, 4, 5]]) {   // todos, por debajo de su pendiente
        const x = s(f, v), y = suena({ x, mando: d, segundos: 2 }), tarde = 2 * Math.PI * f * v / (2 * Math.PI * CORTE); let peor = 0;
        for (let i = y.length >> 1; i < y.length; i++) peor = Math.max(peor, Math.abs(y[i] - x[i % x.length]));
        assert.ok(peor <= tarde * 1.02 + 2e-6, `${f} Hz y ${v} V: se aparta ${peor} V, y con 33 µs de retraso serían ${tarde}`);
        cerca(dB(nota(y, f) / v), 0, 0.01, `${f} Hz (dB)`);
      }
      cerca(dB(nota(suena({ x: s(CORTE, 0.002), segundos: 2 }), CORTE) / 0.002), -3.01, 0.05, 'la entrada, a 4.823 Hz (dB)');
      // El control: lo que mueve la pendiente, mirado en la propia rampa
      const y = suena({ x: fija(10), cv: s(CORTE, 3), mando: 5, segundos: 0.2 }), vs = y.map((v, i) => (i ? (v - y[i - 1]) * fs : 0));
      cerca(dB(nota(vs.subarray(0, Math.round(0.15 * fs)), CORTE, 0.1) / (3 / 0.12 * SUBE)), -3.01, 0.06, 'el control, a 4.823 Hz (dB)');
    });
    it('un seno que no le cabe sale en triángulo, con la pendiente justa, y algo caído porque baja más deprisa', (t) => {
      const da = [];
      for (const [f, d] of [[50, 0], [200, 0], [1000, 0], [200, 5], [1000, 7.5]]) {
        const y = suena({ x: s(f, 4), mando: d, segundos: 4 }), u = PENDIENTE(d) * SUBE, b = PENDIENTE(d) * BAJA, alto = u * b / (u + b) / f / 2;   // de un triángulo que sube a u y baja a b
        const n = nota(y, f) / (alto * 8 / Math.PI ** 2);
        cerca(n, 1, MARGEN, `${f} Hz, el mando a ${d}`);
        cerca(nota(y, 3 * f) / nota(y, f), 1 / 9, 0.002, `${f} Hz, el mando a ${d}: el tercer armónico de un triángulo`);
        sinSaltos(y, `${f} Hz`, PENDIENTE(d));
        da.push(`${f} Hz a ${d}: ${dB(n).toFixed(3)} dB, media ${(1e3 * media(y.subarray(-fs))).toFixed(1)} mV`);
      }
      t.diagnostic(da.join('; '));
      // Para que suba lo mismo que baja, el triángulo se corre hasta que la entrada pasa más rato por encima: π/4 del 1,4 %, de lo que mide el seno
      const y = suena({ x: s(1000, 4), segundos: 4 }), corre = -Math.PI * (BAJA - SUBE) / (BAJA + SUBE) / 2 * 4 / Math.hypot(1, 1000 / CORTE);
      cerca(media(y.subarray(-2 * fs)) / corre, 1, 0.15, `lo que se corre un seno de 1.000 Hz, de ${corre} V`);
    });

    it('congelada no se va sola, entre lo que entre, y al soltarla sigue desde donde estaba', () => {
      const y = suena({ x: fija(3), señales: [ruido(fs, 10)], segundos: 12, gestos: [poner(B(0.5), 10, true), { b: B(1), suelta: [0, 0] }, { b: B(1), enchufa: [2, 0] }, { b: B(11), suelta: [2, 0] }, poner(B(11.5), 5)] });
      for (let i = B(0.6) * 128; i < B(11.5) * 128; i++) assert.equal(y[i], 3);
      sinSaltos(y, 'congelada', PENDIENTE(0)); cerca(y.at(-1), 0, 1e-9, 'al soltarla, a la entrada, que es nada');
    });
    it('mover el mando no chasquea: no se cuela en lo que ya ha llegado, y en la rampa cambia la pendiente en 15 ms', () => {
      const giros = Array.from({ length: B(1.5) }, (_, i) => poner(i, (i * 7 % 23) / 2.3));
      for (const v of suena({ x: fija(2), segundos: 2, gestos: giros.map(g => ({ ...g, b: g.b + B(0.2) })) }).subarray(B(0.2) * 128)) assert.equal(v, 2);
      const corto = suena({ x: s(3, 9), segundos: 2, gestos: giros }); sinSaltos(corto, 'girando', PENDIENTE(0));
      const y = suena({ x: fija(10), mando: 9, segundos: 0.15, gestos: [poner(B(0.05), 2)] }), b = B(0.05) * 128 / fs;
      for (const k of [0.5, 1, 2, 4]) {
        const t = b + k * MANDO_S, es = PENDIENTE(9 - 7 * (1 - Math.exp(-k))) * SUBE;
        cerca(recta(y, t - 0.0005, t + 0.0005).vs / es, 1, 0.015, `a ${k} veces los 15 ms`);
      }
      const g = suena({ x: fija(10), mando: 9, segundos: 0.1, gestos: [poner(B(0.05), 2, true)] });
      cerca(recta(g, b + 0.001, b + 0.02).vs / (PENDIENTE(2) * SUBE), 1, MARGEN, 'de golpe');
      // Fuera de su recorrido se queda en el extremo, y lo que no es un número no lo mueve
      for (const [v, d] of [[-5, 0], [50, 10], [NaN, 5], [Infinity, 5]]) cerca(recta(suena({ x: fija(10), mando: 5, segundos: 0.1, gestos: [poner(0, v, true)] }), 0.01, 0.05).vs, PENDIENTE(d) * SUBE, 0.3, `el mando a ${v}`);
    });
    it('cambiar lo que entra, o el control, no chasquea', () => {
      for (const d of [0, 5]) {
        const y = suena({ x: s(3, 9), mando: d, señales: [fija(-8), ruido(fs, 10)], segundos: 2, gestos: [{ b: B(0.3), suelta: [0, 0] }, { b: B(0.5), enchufa: [2, 0] }, { b: B(0.8), suelta: [2, 0] }, { b: B(0.8), enchufa: [3, 0] }, { b: B(1.2), suelta: [3, 0] }, { b: B(1.2), enchufa: [0, 0] }] });
        sinSaltos(y, `el mando a ${d}`, PENDIENTE(d)); cerca(y[B(0.5) * 128 - 1], 0, 1e-9, 'sin nada, a 0');
      }
      const y = suena({ x: fija(2), señales: [s(300, 20)], segundos: 1, gestos: [{ b: B(0.2), enchufa: [2, 'slewCV'] }, { b: B(0.5), suelta: [2, 'slewCV'] }, { b: B(0.6), valor: ['slewCV', -10] }] });
      for (const v of y.subarray(B(0.2) * 128)) assert.equal(v, 2);   // el control no se cuela
    });
    it('duerme callado, y al despertar está como si no hubiera dormido: a 0, o congelada donde se dejó', () => {
      // Duerme sin ningún pin, como en la aplicación. Despierta, el condensador iría a 0 con la pendiente del mando
      const sueño = (d, tras, hasta) => suena({ x: fija(4), segundos: 3, gestos: [poner(B(0.5), d, true), { b: B(1), suelta: [0, 0] }, dormir(B(1), true), ...tras, dormir(B(hasta), false)] });
      for (const [d, hasta] of [[0, 1.5], [5, 1.5], [9, 2.5]]) {
        const y = sueño(d, [], hasta);
        assert.equal(pico(y.subarray(B(1) * 128, B(hasta) * 128)), 0, 'dormido, callado');
        assert.ok(pico(y.subarray(B(hasta) * 128)) < 1e-9, `el mando a ${d}: al despertar suelta ${pico(y.subarray(B(hasta) * 128))} V de antes`);
      }
      const media = sueño(9, [], 1.3), falta = 4 - PENDIENTE(9) * BAJA * (B(1.3) - B(1)) * 128 / fs;
      cerca(media[B(1.3) * 128], falta, 0.02, 'a medio camino');
      assert.ok(Math.abs(sueño(10, [], 2.5).at(-1) - 4) < 1e-6, 'congelada, no se va');
      assert.ok(pico(sueño(10, [poner(B(1.2), 0)], 2).subarray(B(2) * 128)) < 1e-9, 'el mando movido mientras duerme cuenta');
      // Y con algo enchufado, desde 0 y por su rampa
      const y = suena({ x: fija(4), segundos: 2, gestos: [dormir(B(0.5), true), dormir(B(1), false)] });
      sinSaltos(y, 'al despertar', PENDIENTE(0), new Set([B(0.5)])); cerca(y.at(-1), 4, 1e-6, 'y llega');
    });

    /** Después de lo que sea, un seno lento con el mando a 0: ha de salir igual */
    const sigueVivo = (caso, que) => {
      const fin = caso.bloques, puestas = new Map(), gestos = caso.gestos.filter(g => g.b < fin);
      for (const g of [...gestos].sort((x, y) => x.b - y.b)) { if (g.enchufa) puestas.set(String(g.enchufa), g.enchufa); if (g.suelta) puestas.delete(String(g.suelta)); }
      const duermen = new Set(gestos.filter(g => g.mensaje?.type === 'setDormant').map(g => g.b)).add(fin), n = caso.señales.length;
      gestos.push(...[...puestas.values()].map(suelta => ({ b: fin, suelta })), dormir(fin, false), poner(fin, 0), { b: fin, valor: ['slewCV', 0] }, { b: fin, enchufa: [n, 0] });
      const x = enC(programa, MODULO, { ...caso, bloques: fin + B(1.5), señales: [...caso.señales, [s(2, 1)]], gestos }).sale.map(v => v * V);
      for (let i = 0; i < x.length; i++) assert.ok(Math.abs(x[i]) <= TOPE * (1 + 1e-6), `${que}: ${x[i]} V en la muestra ${i}`);   // un NaN tampoco pasa
      sinSaltos(x, que, undefined, duermen);
      cerca(dB(nota(x, 2) / 4), 0, 0.01, `${que}: después sigue a la entrada (dB)`);
    };
    it('a tope, a cero, con las entradas rotas y con todo al azar: ni NaN ni infinitos, no pasa del tope, no salta ni se queda mudo', () => {
      const dado = azar(3), roto = [NaN, Infinity, -Infinity, 3e38, -3e38, 1e-40];
      const caso = (x, cv, d = 0) => ({ fs, bloques: B(1), opciones: conMando(d), señales: [[x], [cv ?? fija(0)]], gestos: [{ b: 0, enchufa: [0, 0] }, ...(cv ? [{ b: 0, enchufa: [1, 'slewCV'] }] : [])] });
      const cuadrada = (hz, v) => llena(fs, fs, (_, t) => (t * hz % 1 < 0.5 ? v : -v)), rota = (n) => llena(n, fs, () => (dado() < 0.1 ? roto[dado() * 6 | 0] : 2 * dado() - 1));
      for (const d of [0, 10]) { sigueVivo(caso(cuadrada(20, 1e6), cuadrada(3, 1e6), d), `a tope, el mando a ${d}`); sigueVivo(caso(fija(0), fija(0), d), `a cero, el mando a ${d}`); }
      sigueVivo(caso(ruido(fs, 100), ruido(fs, 100, 9)), 'ruido muy pasado');
      for (const malo of roto) sigueVivo(caso(llena(1000, fs, i => (i === 500 ? malo : Math.sin(i / 9)))), `una muestra de ${malo}`);
      sigueVivo(caso(rota(5000), rota(7000)), 'las dos, rotas');
      for (let n = 1; n <= SEMILLAS; n++) sigueVivo(alAzar(DUERME, n, fs, SEMILLAS > 9 ? 10 : 2), `al azar ${n}`);
    });
    it('una muestra rota se toma por silencio: no suelta lo que tenía cargado', () => {
      for (const malo of [NaN, Infinity, -Infinity]) {
        const y = suena({ x: llena(128 * B(1), fs, i => (i === 128 * B(0.5) + 50 ? malo : 4)), segundos: 1 });
        assert.ok(Math.min(...y.subarray(B(0.4) * 128)) > 4 - 0.03, `con ${malo}, baja a ${Math.min(...y.subarray(B(0.4) * 128))} V`);
      }
    });
    it('contra la web, de aviso: con entradas lentas, el mando y el control como sean, si se aparta más de −60 dB hay que mirar por qué', async (t) => {
      // Con las rápidas se aparta mucho más, y es a propósito: la rampa da la vuelta dentro de la muestra y allí en la siguiente, y eso se acumula
      // (el test del triángulo mide cuál acierta). Y sin dormir: dormida, la web guarda la carga
      let suenan = 0;
      const { 0: _, ...admite } = MODULO.admite;
      for (let n = 1; n <= SEMILLAS; n++) {
        const caso = alAzar({ ...MODULO, admite }, n, fs, SEMILLAS > 9 ? 10 : 2), a = azar(n + 99), k = caso.señales.length, lentas = Array.from({ length: 6 }, () => [s(0.5 + 3 * a(), 1 + 1.5 * a(), a() - 0.5)]);
        const gestos = [{ b: 0, enchufa: [k, 0] }]; let va = k;
        for (let b = 0; b < caso.bloques; b += 20 + 200 * a() | 0) { gestos.push({ b, suelta: [va, 0] }); va = k + (6 * a() | 0); gestos.push({ b, enchufa: [va, 0] }); }
        const r = await comparar(programa, MODULO, { ...caso, señales: [...caso.señales, ...lentas], gestos: [...gestos, ...caso.gestos] });
        t.diagnostic(`semilla ${n}: ${r.dB} dB, ${r.distintas} muestras distintas, pico ${r.pico}`);
        assert.ok(r.dB <= -60 && !r.avisoMal, `semilla ${n}: ${JSON.stringify({ ...r, dB: String(r.dB) })}`);
        suenan += r.pico > 0.1;
      }
      assert.ok(suenan > SEMILLAS / 2, `solo suenan ${suenan}: no se ha comparado nada`);
    });
  });
  it('no gasta más que el worklet', { skip: !GASTO }, async () => {
    const fs = 48000, bloques = 3750, entra = { b: 0, enchufa: [0, 0] }, señales = [[seno(fs, 1000)], [seno(fs, 3, 1)]];
    const gira = Array.from({ length: bloques }, (_, b) => poner(b, b % 99 / 9.9)), control = { b: 0, enchufa: [1, 'slewCV'] };
    const casos = { dormido: [dormir(0, true)], 'sin nada': [], 'en triángulo': [entra], 'girando el mando': [entra, ...gira], 'y señal en el control': [entra, control, ...gira] };
    for (const [que, gestos] of Object.entries(casos)) {
      const caso = { fs, bloques, opciones: conMando(0), señales, gestos }, g = await gasto(programa, MODULO, caso);
      // Lo que tarda el banco de pruebas en repetir las señales no es del módulo: se mide con él dormido
      const banco = (await gasto(programa, MODULO, { ...caso, gestos: [...gestos, dormir(0, true)] })).motor.mediana, suyo = g.motor.mediana - banco;
      console.log(que, JSON.stringify({ ...g, banco, suyo }));
      assert.ok(suyo <= g.worklet.mediana, que);
    }
  });
});
