// El eco en el motor en C++ (motor/echoADL.h): que haga lo que dicen el plano D100-09 C1, el manual técnico (sección 14) y el Handbook, a 48.000 y a 44.100.
// Las pasadas largas: SEMILLAS=50 ASAN=1 GASTO=1 node --test tests/motor/echoADL.test.js
import { before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { echoConfig } from '../../src/assets/js/configs/index.js';
import { alAzar, azar, compilar, enC, enJs, exigirFicha, FRECUENCIAS, gasto, llena, ruido, salta, seno } from './modulo.comparar.mjs';

const { SEMILLAS = 3, ASAN, GASTO } = process.env;
const pon = (type, value, deGolpe) => ({ type, value, ...(deGolpe && { deGolpe }) });
const opciones = (delay = 5, mix = 0, feedback = 0) => ({ ...echoConfig.audio, initialDelay: delay, initialMix: mix, initialFeedback: feedback });
const mando = (type) => (a) => pon(type, a() < 0.2 ? 10 * Math.round(a()) : 10 * a(), a() < 0.2 ? (a() < 0.5 ? 'momento' : true) : undefined);
const MODULO = {
  nombre: 'echo-adl', fichero: 'src/assets/js/worklets/echoADL.worklet.js', entradas: 1, salidas: [1],
  variantes: [opciones(5, 7, 5), opciones(0, 10, 9), opciones(9, 10, 10), opciones(3, 0, 0)], inicio: { level: 0.5 },
  gira: { level: [0, 1], delayCV: [-2, 2], mixCV: [-1, 1] }, admite: { 0: [-2, 2], delayCV: [-2, 2], mixCV: [-1, 1], level: [0, 1] },
  mensajes: [mando('setDelay'), mando('setMix'), mando('setFeedback'), mando('setDelay'), () => ({ type: 'setDormant', dormant: true }), () => ({ type: 'setDormant', dormant: false }), () => ({ type: 'setDormant', dormant: false })],
  final: { type: 'stop' }
};

// Las cifras, escritas aquí y no leídas del código. De dónde sale cada una: module_research/echo/NOTAS.md, «El plano, componente a componente»,
// y comprobacion_2026-12.md. C: el circuito. M: el texto del manual. HB: el Handbook
const V = 4;                                               // V por unidad
const acota = (x, a, b) => Math.max(a, Math.min(b, x));
const log10K = (d) => (100 ** (d / 10) - 1) / 99;          // los 10K logarítmicos; la base 100 es decisión nuestra
/** C: 4046 con 1 nF (y 32 pF suyos), 270K y 12K a 12 V; IC10 invierte y topa en 11; D3 se queda 0,6. `cv`, en voltios por un pin de 100K */
const reloj = (d, cv = 0) => 1 / (270e3 * 1.032e-9) + 1 / (12e3 * 1.032e-9) * acota(Math.min(11, 12 * (1 - d / 10) - cv) - 0.6, 0, 12) / 12;
const bajo = (f, fc) => 1 / Math.hypot(1, f / fc), alto = (f, fc) => 1 / Math.hypot(1, fc / f), sinc = (x) => Math.sin(Math.PI * x) / (Math.PI * x);
const TRES = (f) => bajo(f, 3334) / Math.hypot(1 - (f / 4900) ** 2, f / 4900 / 1.633);   // C: IC3, y otro igual en IC4: 22K1 tres veces, 2700p, 14,4n y 120p
const ENTRA = 0.27, SUMA = 3.3, SALE = 11, IC2 = 15915, IC7 = 4823, TOPE = 10.5;          // C: R1, R26, R33; 100K con 100p y 330K con 100p
const ACOPLES = (f) => alto(f, 15.9) ** 2;                 // C: C8 y C14, 0,1 µF contra 100K
const DIRECTA = (f) => ENTRA * SUMA * SALE * bajo(f, IC7) * alto(f, 4.1);
/** C: el 3080, con la entrada entre 34, R22 devolviéndole 1/101, 50K2 de carga y la corriente de R28, de un diodo (11,4) a IC5 (de −11,9 a 10,5) */
const corriente = (mix, cv = 0) => Math.max(0, acota(-(12 - 24 * log10K(mix) + 3.3 * cv), -11.9, 10.5) + 11.4) / 820e3;
const OTA = (i) => { const a = i / (2 * 0.02585) * 50200; return a / 34 / (1 + a / 101); };
/** Lo que vuelve del eco contra la directa. La línea retiene cada muestra un ciclo de reloj: un sinc */
const ECO = (f, { mix = 10, mixCV = 0, hz = reloj(5) } = {}) => OTA(corriente(mix, mixCV)) * TRES(f) ** 2 * bajo(f, IC2) * ACOPLES(f) * sinc(f / hz);
/** C: R3 contra R4, 100/82, con RV4 antes y C4 (0,1 µF) en medio. Lo que queda de cada repetición en la siguiente */
const VUELTA = (f, fb, hz = reloj(5)) => log10K(fb) * 100 / 82 * TRES(f) ** 2 * bajo(f, IC2) * alto(f, 15.9) * alto(f, 19.4) * sinc(f / hz);
const RECORTE = 2.5;                                       // V. Decisión nuestra: el plano ajusta el recorte de la línea, no da su nivel
const dB = (x) => 20 * Math.log10(x);
const cerca = (x, y, margen, que) => assert.ok(Math.abs(x - y) <= margen, `${que}: ${x}, y no ${y} ± ${margen}`);
const dormir = (b, dormant) => ({ b, mensaje: { type: 'setDormant', dormant } });

describe('el eco en C++', { skip: salta }, () => {
  let programa;
  before(() => { programa = compilar({ asan: !!ASAN }); });
  it('los mismos parámetros que en la web', () => exigirFicha(programa, MODULO));
  it('las fórmulas de este test dan las cifras de las notas', () => {
    for (const [f, d] of [[3900, 0.55], [5000, -1], [5500, -3], [7000, -10], [10000, -20.6]]) cerca(dB(TRES(f)), d, 0.1, `un filtro, a ${f} Hz (dB)`);
    cerca(reloj(10), 3589, 1, 'el reloj más lento'); cerca(reloj(0), 73570, 50, 'el más rápido');
    cerca(2048 / reloj(10), 0.5706, 1e-4, 'el retardo más largo'); cerca(2048 / reloj(0), 0.0278, 1e-4, 'el más corto'); cerca(2048 / reloj(8), 0.130, 1e-3, 'con el mando a 8');
    cerca(dB(OTA(corriente(10))), -4.3, 0.1, 'el eco a tope'); cerca(dB(OTA(corriente(5))), -25.3, 0.1, 'a medio recorrido'); assert.equal(corriente(0), 0);
  });

  for (const fs of FRECUENCIAS) describe(`a ${fs}`, () => {
    /** Lo que sale, en voltios, con `x` (también en voltios) enchufada desde el principio, y las tensiones de control fijas */
    const suena = ({ x, delay = 5, mix = 10, fb = 0, level = 1, segundos = 2, bloques = Math.ceil(segundos * fs / 128), delayCV = 0, mixCV = 0, señales = [], gestos = [] }) =>
      enC(programa, MODULO, { fs, bloques, opciones: opciones(delay, mix, fb), señales: [[x ? x.map(v => v / V) : new Float32Array(1)], ...señales.map(y => [y])],
        gestos: [{ b: 0, valor: ['level', level] }, { b: 0, valor: ['delayCV', delayCV / V] }, { b: 0, valor: ['mixCV', mixCV / V] }, ...(x ? [{ b: 0, enchufa: [0, 0] }] : []), ...gestos] })
        .sale.map(v => v * V);
    /** Solo el eco: lo mismo con el Mix abierto y cerrado, restado */
    const eco = (caso) => { const d = suena({ ...caso, mix: 0, mixCV: 0 }); return suena(caso).map((v, i) => v - d[i]); };
    /** Los voltios que hay a f entre dos muestras, con una ventana de Hann */
    const nota = (x, f, de = x.length - fs, a = x.length) => {
      const n = a - de, w = 2 * Math.PI * f / fs; let re = 0, im = 0;
      for (let i = 0; i < n; i++) { const y = x[de + i] * (1 - Math.cos(2 * Math.PI * i / n)); re += y * Math.cos(w * i); im += y * Math.sin(w * i); }
      return 2 * Math.hypot(re, im) / n;
    };
    const pico = (x) => x.reduce((m, v) => Math.max(m, Math.abs(v)), 0), salto = (x) => x.reduce((m, v, i) => (i ? Math.max(m, Math.abs(v - x[i - 1])) : 0), 0);
    const s = (hz, v) => seno(fs, hz, v), nivel = (x) => Math.sqrt(x.reduce((m, v) => m + v * v, 0) / x.length);
    const ms = (t) => Math.round(t * fs / 1000), entre = (x, de, a) => x.subarray(ms(de), ms(a));
    /** Una sola nota corta, de campana, centrada en `en` ms; con hz a 0, un golpe */
    const golpe = ({ hz = 0, v = 0.4, en = 20, ancho = 0.4, largo = 65 }) => llena(fs * largo, fs, (_, t) => { const u = (t * 1000 - en) / ancho; return Math.abs(u) < 9 ? v * Math.exp(-u * u / 2) * Math.cos(2 * Math.PI * hz * (t - en / 1000)) : 0; });

    it('el retardo: de 28 a 571 ms por todo el mando, lineal en el reloj, y con tensión de control', (t) => {
      const x = golpe({}), directa = suena({ x, mix: 0, segundos: 0.8 });
      // Además de los 2.048 pasos de la línea, lo que atrasan a lo grave los dos filtros y el polo de IC2, y medio paso de retener
      const sobra = 2 * (1 / 3334 + 1 / (1.633 * 4900)) / (2 * Math.PI) + 1 / IC2 / (2 * Math.PI);
      const llega = (caso) => {
        const e = eco({ x, segundos: 0.8, ...caso }), de = ms(18), a = ms(22);
        let peor = 0, k = 0; const r = (d) => { let m = 0; for (let i = de; i < a; i++) m -= directa[i] * e[i + d]; return m; };   // el eco vuelve del revés
        for (let d = 0; d < e.length - a; d++) { const y = r(d); if (y > peor) { peor = y; k = d; } }
        const [p, q, z] = [r(k - 1), r(k), r(k + 1)];
        return (k + (p - z) / (2 * (p - 2 * q + z))) / fs;
      };
      let mal = 0;
      const mira = (d, cv = 0) => {
        const debe = 2048.5 / reloj(d, cv) + sobra, hay = llega({ delay: d, delayCV: cv }); mal = Math.max(mal, Math.abs(hay - debe) * 1e6);
        cerca(hay * 1000, debe * 1000, 0.15, `el mando a ${d} con ${cv} V (ms)`);
        return hay;
      };
      const mandos = [0, 0.5, 1, 2, 3, 4, 5, 6, 7, 8, 8.5, 9, 9.3, 9.5, 10].map(d => mira(d));
      cerca(mandos[0] * 1000, 28, 0.3, 'el más corto (ms)'); cerca(mandos.at(-1) * 1000, 571, 0.5, 'el más largo (ms)'); cerca(mandos.at(-2), mandos.at(-1), 1e-4, 'D3: de 9,5 a 10 no cambia');
      for (const [d, cv] of [[5, 3], [5, -3], [5, -20], [5, 20], [0, 6], [10, -6], [10, 6], [2, 1]]) mira(d, cv);
      assert.ok(mira(5, 1) > mira(5), 'un voltio positivo alarga, como girar hacia «+»');
      t.diagnostic(`lo peor que se aparta el retardo: ${mal.toFixed(0)} µs`);
    });
    it('los filtros: el pico de presencia, y 5,5 kHz de banda en cada uno', (t) => {
      const x = (f) => s(f, 0.4), mal = [];
      for (const f of [100, 500, 1000, 2000, 3000, 3900, 5000, 5500, 7000, 10000]) {
        const e = dB(nota(eco({ x: x(f), delay: 0 }), f) / nota(suena({ x: x(f), mix: 0 }), f)), debe = dB(ECO(f, { hz: reloj(0) }));
        mal.push(`${f}: ${(e - debe).toFixed(2)}`); cerca(e, debe, f > 9000 ? 0.5 : 0.25, `ida y vuelta a ${f} Hz (dB)`);
      }
      t.diagnostic(`el eco menos el plano, en dB: ${mal.join(', ')}`);
    });
    it('la directa: ×9,8 a tope, con el polo de IC7 y sin que el eco la toque', (t) => {
      const mal = [];
      for (const f of [4, 100, 1000, 4823, 10000, 15000]) {
        const d = dB(nota(suena({ x: s(f, 0.4), mix: 0, segundos: 3 }), f, fs) / 0.4 / DIRECTA(f)); mal.push(`${f}: ${d.toFixed(2)}`);
        cerca(d, 0, f > 12000 ? 0.5 : 0.25, `a ${f} Hz (dB)`);
      }
      t.diagnostic(`la directa menos el plano, en dB: ${mal.join(', ')}`);
      // Con el Mix a 0 da igual lo que haga el resto: muestra a muestra
      const x = ruido(fs, 1), una = suena({ x, mix: 0 });
      for (const caso of [{ delay: 0, fb: 10 }, { delay: 10, fb: 5, delayCV: -3 }]) assert.deepEqual(suena({ x, mix: 0, ...caso }), una);
      for (const d of [1, 5, 9]) cerca(nota(suena({ x: s(1000, 0.4), mix: 0, level: log10K(d) }), 1000) / (0.4 * DIRECTA(1000) * log10K(d)), 1, 0.005, `el nivel a ${d}`);
      assert.ok(pico(suena({ x, level: 0, fb: 10 })) < 1e-9, 'a 0, callado');
      const tope = suena({ x: s(1000, 8), mix: 0 }); cerca(pico(tope), TOPE, 0.05, 'topa (V)'); assert.ok(pico(tope) <= TOPE * (1 + 1e-6));
    });
    it('el Mix: a 10, el eco a −4,3 dB de la directa, del revés; y un voltio positivo lo cierra', () => {
      // Con 0,1 V, para que el 3080 no comprima
      const mide = (mix, mixCV = 0) => nota(eco({ x: s(500, 0.1), mix, mixCV }), 500) / (0.1 * DIRECTA(500));
      for (const [mix, cv] of [[10, 0], [9, 0], [7, 0], [5, 0], [3, 0], [5, -1], [5, 0.3], [0, -2], [8, 1], [8, -8]])
        cerca(dB(mide(mix, cv) / ECO(500, { mix, mixCV: cv })), 0, 0.15, `el Mix a ${mix} con ${cv} V (dB)`);
      for (const [mix, cv] of [[0, 0], [0, 5], [5, 1], [10, 8]]) assert.ok(mide(mix, cv) < 1e-6, `el Mix a ${mix} con ${cv} V: cerrado`);
      const x = golpe({}), d = suena({ x, mix: 0, segundos: 0.2 }), e = eco({ x, segundos: 0.2 });
      assert.ok(Math.max(...d) > -Math.min(...d) && -Math.min(...e) > Math.max(...e), 'el eco vuelve del revés');
    });
    it('la línea no pone notas suyas mientras el reloj sea rápido, y con el lento, las del reloj', (t) => {
      // 60 dB por debajo del eco, hasta 20.000 Hz: decisión nuestra, el plano no lo dice. Lo que se busca es lo que dejaría calcular la línea a saltos
      const peor = { dB: -Infinity };
      for (const delay of [0, 2, 4, 5]) for (const f of [1000, 2500]) {
        const e = eco({ x: s(f, 0.1), delay }), debe = nota(e, f), hz = reloj(delay);
        for (let m = 0; m < 3; m++) for (let k = -4; k <= 4; k++) for (const g of [f, -f]) {
          const ajena = Math.abs(m * fs + k * hz + g); if (ajena > 20000 || ajena < 40 || Math.abs(ajena - f) < 40) continue;
          const d = dB(nota(e, ajena) / debe); if (d > peor.dB) Object.assign(peor, { dB: d, delay, f, ajena: Math.round(ajena) });
        }
      }
      t.diagnostic(`la peor nota ajena: ${JSON.stringify(peor)}`);
      assert.ok(peor.dB < -60, JSON.stringify(peor));
      // A 571 ms el reloj va a 3.589 Hz: de una nota de 2.500 queda su espejo, 1.089, y más fuerte que ella
      const e = eco({ x: s(2500, 0.1), delay: 10, segundos: 3 }), espejo = reloj(10) - 2500;
      const debe = TRES(2500) * bajo(2500, IC2) * alto(2500, 15.9) * alto(espejo, 15.9) * sinc(espejo / reloj(10)) * TRES(espejo) * OTA(corriente(10)) * 0.1 * ENTRA * SUMA * SALE * bajo(espejo, IC7);
      cerca(dB(nota(e, espejo) / debe), 0, 0.25, 'el espejo de 2.500 Hz (dB)'); assert.ok(nota(e, espejo) > nota(e, 2500));
    });
    it('la realimentación: cada repetición baja lo que dice el mando, y vuelve del revés que la anterior', () => {
      const x = golpe({ hz: 1000, en: 25, ancho: 4 }), paso = (2048.5 / reloj(5) + 0.000145) * 1000;
      for (const fb of [3, 5, 7, 8, 9]) {
        const e = eco({ x, fb, segundos: 0.5 }), v = [1, 2, 3, 4].map(k => nota(e, 1000, ms(25 + k * paso - 24), ms(25 + k * paso + 24)));
        for (let k = 1; k < 4; k++) if (v[k] > 0.01) cerca(dB(v[k] / v[k - 1] / VUELTA(1000, fb)), 0, 0.3, `a ${fb}, de la ${k} a la ${k + 1} (dB)`);
      }
      const una = eco({ x, fb: 0, segundos: 0.5 }); assert.ok(pico(entre(una, 25 + 2 * paso - 20, 480)) < 0.01, 'a 0, una sola');
      // Un golpe grave, del revés a la primera, del derecho a la segunda
      const g = eco({ x: golpe({}), fb: 9, segundos: 0.2 }), signo = (k) => { const y = entre(g, 20 + k * paso - 1, 20 + k * paso + 1); return Math.sign(Math.max(...y) + Math.min(...y)); };
      assert.deepEqual([1, 2, 3].map(signo), [-1, 1, -1]);
    });
    it('cerca del tope se sostiene solo (HB), donde el lazo pasa de 1; y la línea lo sujeta 60 segundos', (t) => {
      let mejor = 0; for (let f = 50; f < 6000; f += 10) mejor = Math.max(mejor, VUELTA(f, 10));
      const justo = 5 * Math.log10(1 + 99 / mejor);
      cerca(justo, 9.4, 0.05, 'el punto del mando donde debe empezar');   // las notas, a ojo, «hacia 9,5»
      const crece = (fb) => { const e = suena({ x: golpe({ hz: 3900, ancho: 2, v: 0.2 }), fb, segundos: 6 }); return dB(nivel(entre(e, 5000, 6000)) / nivel(entre(e, 2000, 3000))); };
      // Entre uno que baja y otro que sube, donde ni lo uno ni lo otro
      const baja = crece(justo - 0.05), sube = crece(justo + 0.05), hay = justo - 0.05 - 0.1 * baja / (sube - baja);
      t.diagnostic(`a ${(justo - 0.05).toFixed(2)}, ${baja.toFixed(1)} dB en 3 s; a ${(justo + 0.05).toFixed(2)}, ${sube.toFixed(1)}; se sostiene desde ${hay.toFixed(3)}, y el plano da ${justo.toFixed(3)}`);
      assert.ok(baja < -3 && sube > 3, `${baja} y ${sube} dB en 3 s`); cerca(hay, justo, 0.02, 'el punto del mando donde empieza');
      for (const delay of [0, 5, 10]) {   // sin nada en la entrada: arranca del ruido de la línea
        const e = suena({ delay, fb: 10, level: 0.5, segundos: 60 });
        for (const v of e) if (!(Math.abs(v) <= TOPE * (1 + 1e-6))) assert.fail(`se dispara: ${v}`);
        const n = [1, 2, 3, 4, 5].map(k => nivel(e.subarray(k * 10 * fs, (k + 1) * 10 * fs)));
        t.diagnostic(`con el Delay a ${delay}, sostenido a ${n.map(v => v.toFixed(2))} V eficaces, pico ${pico(e).toFixed(2)}`);
        assert.ok(n[0] > 0.5, `no arranca: ${n}`); for (const v of n.slice(1)) cerca(dB(v / n[1]), 0, 1, `el Delay a ${delay}: se mantiene (dB)`);   // a 571 ms por vuelta tarda unos 20 s en asentarse
      }
    });
    it('la línea recorta hacia 2,5 V, igual por los dos lados', () => {
      // Una nota más corta que el retardo: el eco y la directa no se juntan en la suma, que topa antes
      const hz = 400, n = 2000, v1 = 6 * ENTRA * TRES(hz) * bajo(hz, IC2) * alto(hz, 15.9), i = corriente(10); let re = 0, hay = 0;
      for (let k = 0; k < n; k++) {
        const y = Math.sin(2 * Math.PI * k / n), e = RECORTE * Math.tanh(v1 * y / RECORTE) * TRES(hz);
        let o = 0; for (let j = 0; j < 60; j++) o = 50200 * i * Math.tanh((e / 34 - o / 101) / (2 * 0.02585)); re += 2 * o * y / n;
      }
      const x = llena(fs, fs, (_, t) => (t < 0.045 ? 6 * Math.sin(2 * Math.PI * hz * t) : 0)), y = suena({ x, delay: 8, level: 0.1, segundos: 0.5 }), de = ms(140), a = ms(170);
      hay = nota(y, hz, de, a) / (0.1 * SUMA * SALE * bajo(hz, IC7));
      cerca(dB(hay / (re * sinc(hz / reloj(8)))), 0, 0.25, 'un eco de 6 V (dB)');
      assert.ok(nota(y, 3 * hz, de, a) > 0.01 * nota(y, hz, de, a), 'recorta'); assert.ok(nota(y, 2 * hz, de, a) < 2e-3 * nota(y, hz, de, a), 'y no hace octavas: es simétrico');
    });
    it('barrer el retardo cambia la afinación de lo que hay dentro, sin chasquidos', () => {
      const x = s(400, 0.4), B = Math.round(0.8 * fs / 128), ahora = B * 128;
      const afina = (y, de, a, cree) => { let m = 0, f = 0; for (let g = cree * 0.9; g < cree * 1.1; g += cree / 2000) { const v = nota(y, g, ahora + ms(de), ahora + ms(a)); if (v > m) { m = v; f = g; } } return f; };
      for (const [de, a] of [[9, 8], [8, 9]]) {
        const y = eco({ x, delay: de, segundos: 2, gestos: [{ b: B, mensaje: pon('setDelay', a) }] }), razon = reloj(a) / reloj(de), dentro = 2048 / reloj(a) * 1000;
        // Con cuatro constantes del mando pasadas y hasta que se vacía
        cerca(afina(y, 70, dentro - 3, 400 * razon) / (400 * razon), 1, 0.01, `de ${de} a ${a}, mientras sale lo de antes`); cerca(afina(y, 700, 900, 400), 400, 1, 'y después, la nota de siempre');
      }
      // Cada salto, lo que pide la nota más aguda que llega a sonar
      const va = [0, 5, 2, 7, 1, 6], gestos = Array.from({ length: 60 }, (_, k) => ({ b: 200 + 12 * k, mensaje: pon('setDelay', va[k % 6]) })), y = eco({ x, delay: 5, bloques: 1000, gestos });
      const quieta = pico(entre(y, 300, 500)) * 2 * Math.PI * 400 / fs, razon = reloj(0) / reloj(7);
      assert.ok(salto(y.subarray(200 * 128)) < 1.1 * razon * quieta, `salta ${salto(y.subarray(200 * 128))}, y cabe ${razon * quieta}`);
      const cv = eco({ x, delay: 5, segundos: 3, señales: [s(3, 1)], gestos: [{ b: 0, enchufa: [1, 'delayCV'] }] });
      assert.ok(salto(cv.subarray(fs)) < 1.1 * reloj(5, -4) / reloj(5, 4) * quieta, `con 4 V a 3 Hz, salta ${salto(cv.subarray(fs))}`);
    });

    const A = llena(128, fs, i => 0.4 * Math.sin(2 * Math.PI * i / 128)), trozo = (x, de, a) => x.subarray(de * 128, a * 128);
    /** Lo que salta la directa más lo que salta el eco, quietos: juntos pueden estar tapándose */
    const quietasDe = (fb) => { const caso = { x: A, fb, bloques: 300 }; return salto(trozo(suena({ ...caso, mix: 0 }), 150, 299)) + salto(trozo(eco(caso), 150, 299)); };
    /** Lo más que cambia una ganancia entre dos muestras, de su máximo, con el mando yendo de punta a punta con su suavizado */
    const brinco = (g, tau) => { let m = 0; for (const [de, a] of [[0, 10], [10, 0]]) for (let i = 0, d = de; i < 8 * tau * fs; i++) { const n = d + (a - d) * (1 - Math.exp(-1 / (tau * fs))); m = Math.max(m, Math.abs(g(n) - g(d))); d = n; } return m / g(10); };
    it('mover el Mix, la realimentación o el nivel no chasquea', () => {
      const quietas = quietasDe(9);
      for (const type of ['setMix', 'setFeedback']) for (const golpe of [undefined, 'momento']) {
        const gestos = Array.from({ length: 40 }, (_, k) => ({ b: 200 + 20 * k, mensaje: pon(type, type === 'setMix' ? [0, 10, 4, 10][k % 4] : [0, 9, 4, 9][k % 4], golpe) }));
        const y = suena({ x: A, fb: 4, bloques: 1000, gestos }), cabe = quietas + pico(trozo(y, 200, 1000)) * brinco(type === 'setMix' ? (d) => OTA(corriente(d)) : log10K, golpe ? 0.0012 : 0.015);
        assert.ok(salto(trozo(y, 200, 1000)) <= cabe, `${type} ${golpe ?? ''}: salta ${salto(trozo(y, 200, 1000))}, y cabe ${cabe}`);
      }
      const giro = new Float32Array(1000 * 128); let g = 1;
      for (let i = 0; i < giro.length; i++) { if (i >= 200 * 128) g += ([0, 1, 0.1, 1][Math.floor(i / 128 / 50) % 4] - g) / (0.015 * fs); giro[i] = g; }
      const y = suena({ x: A, bloques: 1000, señales: [giro], gestos: [{ b: 0, enchufa: [1, 'level'] }] }), quieta = salto(trozo(y, 150, 199));
      assert.ok(salto(trozo(y, 200, 1000)) <= 1.01 * quieta + pico(trozo(y, 150, 199)) / (0.015 * fs), 'el nivel');
    });
    it('cambiar lo que entra no chasquea, y el eco de lo de antes sigue', () => {
      const C = llena(64, fs, i => 0.15 * Math.sin(2 * Math.PI * i / 64) / V);
      const y = suena({ x: A, fb: 5, bloques: 900, señales: [C], gestos: [{ b: 300, suelta: [0, 0] }, { b: 500, enchufa: [0, 0] }, { b: 700, suelta: [0, 0] }, { b: 700, enchufa: [1, 0] }] });
      const quieta = quietasDe(5);
      for (const b of [300, 500, 700]) assert.ok(salto(trozo(y, b - 2, b + 100)) <= 1.05 * quieta, `en el bloque ${b}: salta ${salto(trozo(y, b - 2, b + 100))}, y quieta ${quieta}`);
      assert.ok(nivel(trozo(y, 303, 315)) > 0.3, 'el eco sigue'); assert.ok(nivel(trozo(y, 480, 499)) < 0.01, 'y se acaba');
    });
    it('duerme sin cortar en seco, despierta con la línea vacía y los mandos donde se hayan dejado', () => {
      const y = suena({ x: A, fb: 8, bloques: 1000, gestos: [dormir(300, true), { b: 320, mensaje: pon('setMix', 0) }, { b: 320, mensaje: pon('setDelay', 2) }, dormir(400, false), dormir(600, true), { b: 620, mensaje: pon('setMix', 10) }, { b: 620, suelta: [0, 0] }, dormir(700, false)] });
      const quieta = salto(trozo(y, 200, 299)), alto = pico(trozo(y, 200, 299));
      assert.equal(pico(trozo(y, 301, 400)), 0); assert.equal(pico(trozo(y, 601, 700)), 0); assert.ok(pico(trozo(y, 700, 1000)) < 0.02, `suelta lo de antes: ${pico(trozo(y, 700, 1000))} V`);
      for (const b of [300, 400, 600]) assert.ok(salto(trozo(y, b - 1, b + 90)) <= 1.01 * quieta + alto / 128, `en el bloque ${b}: salta ${salto(trozo(y, b - 1, b + 90))}, y quieta ${quieta}`);
      const sola = suena({ x: A, mix: 0, bloques: 600 });
      cerca(dB(nivel(trozo(y, 450, 550)) / nivel(trozo(sola, 450, 550))), 0, 0.01, 'con el Mix cerrado dormido, al despertar solo la directa (dB)');
    });

    /** Después de lo que sea, una nota limpia y su eco: ha de sonar como nuevo */
    const sigueVivo = (caso, que) => {
      const fin = caso.bloques, puestas = new Map(), gestos = caso.gestos.filter(g => g.b < fin), calma = fin + Math.ceil(1.5 * fs / 128), seg = calma + Math.ceil(1.5 * fs / 128);
      for (const g of [...gestos].sort((x, y) => x.b - y.b)) { if (g.suelta) puestas.delete(String(g.suelta)); if (g.enchufa) puestas.set(String(g.enchufa), g.enchufa); }
      gestos.push(...[...puestas.values()].map(suelta => ({ b: fin, suelta })), dormir(fin, false), ...['level', 'delayCV', 'mixCV'].map(p => ({ b: fin, valor: [p, p === 'level' ? 1 : 0] })),
        { b: fin, mensaje: pon('setFeedback', 0) }, { b: fin, mensaje: pon('setDelay', 2) }, { b: fin, mensaje: pon('setMix', 10) }, { b: fin, enchufa: [caso.señales.length, 0] });
      const mide = (fuera) => {
        const x = enC(programa, MODULO, { ...caso, bloques: seg, señales: [...caso.señales, [s(500, 0.1)]], gestos: [...gestos, ...(fuera ? [{ b: fin, mensaje: pon('setMix', 0) }] : [])] }).sale.map(v => v * V);
        for (let i = 0; i < x.length; i++) if (!(Math.abs(x[i]) <= TOPE * (1 + 1e-6))) assert.fail(`${que}: ${x[i]} V en la muestra ${i}`);   // un NaN tampoco pasa
        return x;
      };
      const d = mide(true), x = mide(false);
      cerca(dB(nota(d, 500) / (0.4 * DIRECTA(500))), 0, 0.1, `${que}: después suena la directa (dB)`);
      cerca(dB(nota(x.map((v, i) => v - d[i]), 500) / (0.4 * DIRECTA(500) * ECO(500, { hz: reloj(2) }))), 0, 0.2, `${que}: y el eco (dB)`);
    };
    it('a tope, a cero, con las entradas rotas y con todo al azar: ni NaN ni infinitos, no pasa del tope ni se queda mudo', () => {
      const bloques = Math.ceil(fs / 128), dado = azar(3), roto = [NaN, Infinity, -Infinity, 3e38, -3e38, 1e-40];
      const caso = (señales, gestos = [], level = 1, o = opciones(5, 10, 10)) => ({ fs, bloques, opciones: o, señales: señales.map(x => [x]), gestos: [{ b: 0, valor: ['level', level] }, { b: 0, enchufa: [0, 0] }, ...gestos] });
      const rota = (largo) => llena(largo, fs, () => (dado() < 0.1 ? roto[dado() * 6 | 0] : 2 * dado() - 1));
      sigueVivo(caso([llena(fs, fs, (_, t) => (t * 1000 % 1 < 0.5 ? 1e6 : -1e6))]), 'a tope');
      sigueVivo(caso([ruido(fs, 100)]), 'ruido muy pasado');
      sigueVivo(caso([llena(1, fs, () => 1e6)]), 'una tensión fija enorme');
      sigueVivo(caso([new Float32Array(1)], [], 0, opciones(0, 0, 0)), 'a cero');
      for (const malo of roto) sigueVivo(caso([llena(fs, fs, i => (i === 30000 ? malo : Math.sin(i / 9)))]), `una muestra de ${malo}`);
      sigueVivo(caso([rota(5000), rota(7000), rota(3000), rota(900)], [{ b: 10, enchufa: [1, 'delayCV'] }, { b: 10, enchufa: [2, 'mixCV'] }, { b: 10, enchufa: [3, 'level'] }]), 'todo roto');
      for (const p of ['setDelay', 'setMix', 'setFeedback']) sigueVivo(caso([s(300, 1)], [{ b: 9, mensaje: pon(p, 1e9) }, { b: 20, mensaje: pon(p, -1e9) }]), `${p} muy pasado`);
      for (let n = 1; n <= SEMILLAS; n++) sigueVivo(alAzar({ ...MODULO, final: null }, n, fs, SEMILLAS > 9 ? 10 : 2), `al azar ${n}`);
    });
    const losDos = async (caso) => ({ js: (await enJs(MODULO, caso)).sale, c: enC(programa, MODULO, caso).sale });
    it('contra la web, de aviso: con notas graves, el nivel a cada rato es el mismo', async (t) => {
      // Muestra a muestra no se puede: los filtros y la línea son otros (motor/LEEME.md). Aquí, el nivel de cada 50 ms con todo al azar
      // Sin nada rápido en los controles ni el lazo al borde de sostenerse
      const manso = { ...MODULO, final: null, variantes: MODULO.variantes.slice(0, 1), admite: { 0: [-2, 2] }, mensajes: [mando('setDelay'), mando('setMix'), (a) => pon('setFeedback', 8 * a())] };
      const graves = (n) => { const c = alAzar(manso, n, fs, 4); for (let k = 0; k < 7; k++) c.señales[k] = [s([110, 220, 90, 330, 150, 60, 440][k], 0.25)]; return c; };
      for (let n = 1; n <= SEMILLAS; n++) {
        const { js, c } = await losDos(graves(n)), w = ms(50), techo = nivel(js); let peor = 0;
        for (let i = 0; i + w <= js.length; i += w) peor = Math.max(peor, Math.abs(nivel(js.subarray(i, i + w)) - nivel(c.subarray(i, i + w))));
        t.diagnostic(`semilla ${n}: ${dB(peor / techo).toFixed(1)} dB`); assert.ok(peor < 0.05 * techo, `semilla ${n}: ${dB(peor / techo)} dB`);
      }
    });
  });
  it('no gasta más que el worklet', { skip: !GASTO }, async () => {
    const quieto = { ...alAzar(MODULO, 1, 48000), opciones: opciones(5, 7, 5), señales: [[seno(48000, 1000)]], gestos: [{ b: 0, enchufa: [0, 0] }, { b: 0, valor: ['level', 1] }] };
    const girando = { ...quieto, gestos: [...quieto.gestos, ...Array.from({ length: 3750 }, (_, b) => ({ b, mensaje: pon(['setDelay', 'setMix', 'setFeedback'][b % 3], b % 97 / 10) }))] };
    for (const [que, caso] of Object.entries({ quieto, girando, corto: { ...quieto, opciones: opciones(0, 10, 9) } })) { const g = await gasto(programa, MODULO, caso); console.log(que, JSON.stringify(g)); assert.ok(g.motor.mediana <= g.worklet.mediana); }
  });
});
