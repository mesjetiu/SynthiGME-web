// El secuenciador en el motor en C++ (motor/sequencer.h): el reloj, el transporte, el contador y las salidas, contra los planos D100-23 C1 y W1 y el
// Handbook, a 48.000 y a 44.100. Las pasadas largas: SEMILLAS=50 ASAN=1 GASTO=1 node --test tests/motor/sequencer.test.js
import { before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { alAzar, azar, compilar, enC, enJs, exigirFicha, FRECUENCIAS, gasto, llena, salta, seno } from './modulo.comparar.mjs';

const { SEMILLAS = 3, ASAN, GASTO } = process.env;

// Las cifras, escritas aquí y no leídas del código. De dónde sale cada una: module_research/sequencer/comprobacion_2026-12.md
const V = 4;                                        // V por unidad
const ALTO = 5;                                     // V. C1: la salida de un 4046, cuadrada, de 0 a 5
const MIN = 0.1, MAX = 50;                          // Hz. Decisión nuestra: el tope del de verdad no consta (de 25 a 45, según el integrado)
const ritmo = (dial) => MIN * (MAX / MIN) ** (dial / 10);   // exponencial, también nuestra; a 8, 14 por segundo: «fairly rapidly» (HB 83)
const SUBE = 1, BAJA = 0.5;                         // V. HB 82: más de 1 V activa; volver por debajo de 0,5 es decisión nuestra
const REBOTE = 0.5e3 / 1e6;                         // s que no mira tras cada cambio. Decisión nuestra
const PASOS = 1024;                                 // MT, C1: 8K, a 8 octetos por paso
const MANDO = -12;                                  // V. C1: lo que da Clock Rate a tope, por la fila 110
const SUAVE = 0.015;                                // s: lo que se suaviza esa tensión, como los demás mandos. Decisión nuestra
const CANAL = { mando: 0, paso: 2, marcha: 3, ofof: 4, reloj: 12 }, CANALES = 13;
// Las salidas
const TOPE = 7, ESCALONES = 256;                    // V. HB 81, MT: de 0 a 7, sin negativos; C1: ocho bits, o sea, escalones de 27 mV
const JUSTO = 9;                                    // HB 83: los niveles, «alrededor de 9» para afinar. Que a 9 salga lo grabado justo, y que sea recto hasta 0, es decisión nuestra
const TECLA = 5;                                    // V. MT: 5, con tamaño y signo en su mando: de −5 a +5. El centro, 0 V, y es como nace: decisión nuestra
const PISTA = [2, 3, 5, 6, 8, 9], LLAVE = [4, 7, 10, 11];   // W1 y el panel, filas 100 a 109: A, B, K1, C, D, K2, E, F, K3, K4. Con la 0, el mando del reloj, y la 1, vacía
const [PARADO, ADELANTE, ATRAS] = [0, 1, 2];
const [RELOJ, RESET, FORWARD, REVERSE, STOP] = [0, 1, 2, 3, 4];   // las columnas 51 a 55

const opciones = { clockMinFreq: MIN, clockMaxFreq: MAX, extClockThreshold: SUBE, extClockLowThreshold: BAJA, extClockBlankingTime: REBOTE, analogVoltageRange: 7, adcNoise: 0, keyOnVoltage: ALTO, keyThreshold: 0.6, outputUnityDial: 9, clockRateKnobVoltage: MANDO };
const boton = (value) => ({ type: 'button', value }), mando = (value) => ({ type: 'setClockRate', value }), palanca = (value) => ({ type: 'setRunClock', value }), dormir = (value) => ({ type: 'setDormant', value });
const nivel = (n, value) => ({ type: 'setKnob', knob: `voltage${'ABCDEF'[n]}`, value }), tecla = (n, value) => ({ type: 'setKnob', knob: `key${n + 1}`, value });
/** La ventana, al abrir un patch o volver al principio: dónde se coloca y, con `hora`, cuándo echa a andar el reloj de dentro */
const solo = (marcha, hora) => ({ type: 'setPapel', papel: 'solo', marcha, hora });
/** Lo grabado, ocho octetos por paso: A a F, las llaves en los cuatro bits bajos del séptimo, y uno que no se usa (C1) */
const memoria = (octeto, pasos = PASOS, paso = 0) => ({ type: 'setMemoria', paso, datos: Uint8Array.from({ length: pasos * 8 }, (_, i) => octeto((i >> 3) + paso, i & 7)), tanda: 1 });
/** Una en la que cada paso es distinto, en cada pista y en cada llave */
const VARIADA = (p, n) => (n < 6 ? (p * 37 + n * 61 + (p >> 8) * 11) & 255 : n === 6 ? (p * 5 + 3) & 15 : 0);
/** Lo que han de dar las doce en el paso `p`, en V */
const tocaria = (octeto, p, niveles = Array(6).fill(JUSTO), teclas = Array(4).fill(0)) => {
  const v = Array(12).fill(0);
  PISTA.forEach((k, n) => { v[k] = octeto(p, n) * TOPE / (ESCALONES - 1) * niveles[n] / JUSTO; }); LLAVE.forEach((k, n) => { v[k] = octeto(p, 6) >> n & 1 ? teclas[n] : 0; });
  return v;
};
const BOTONES = ['runForward', 'runForward', 'runForward', 'runReverse', 'stop', 'resetSequence', 'masterReset', 'stepForward', 'stepReverse'];
const MODULO = {
  nombre: 'sequencer', fichero: 'src/assets/js/worklets/sequencer.worklet.js', entradas: 8, salidas: [CANALES], mezcla: { canales: 1, explicita: true }, variantes: [opciones],
  admite: Object.fromEntries([0, 1, 2, 3, 4, 5, 7].map(k => [k, [-1, 2]])),
  mensajes: [(a) => boton(BOTONES[a() * BOTONES.length | 0]), (a) => boton(BOTONES[a() * BOTONES.length | 0]), (a) => mando(10 * a()), (a) => palanca(a() < 0.7), (a) => dormir(a() < 0.3)]
};
// Al azar del todo, entre Stop y los Reset casi no cuenta: aquí, sin quien lo pare
const CUENTA = { ...MODULO, admite: { 0: [-1, 2] }, mensajes: [() => boton('runForward'), () => boton('runReverse'), () => boton('stepForward'), (a) => mando(10 * a()), (a) => palanca(a() < 0.8), (a) => dormir(a() < 0.3)] };
const entero = (a, n) => Math.floor(a() * n);
// Con las salidas: los mandos, Test O/P de vez en cuando y trozos de memoria nuevos
const SALIDAS = { ...MODULO, mensajes: [...CUENTA.mensajes, ...[0, 1, 2].map(() => (a) => nivel(entero(a, 6), 10 * a())), ...[0, 1, 2].map(() => (a) => tecla(entero(a, 4), 10 * a() - 5)), () => boton('resetSequence'), () => boton('masterReset'), (a) => boton(a() < 0.3 ? 'testOP' : 'masterReset'),
  (a) => solo({ paso: entero(a, PASOS), transporte: entero(a, 3), desborde: a() < 0.1, salida: entero(a, 2), vista: 0 }, a() < 0.5 ? 20 * a() : undefined),
  (a) => { const d = entero(a, 256); return memoria((p, n) => VARIADA(p + d, n), 16, 16 * entero(a, 4)); }] };
// El contador no sale tal cual por ningún sitio: para verlo muestra a muestra, el programa de la prueba lo escribe encima de tres canales
const SONDA = ['sequencer.h', '/*sonda*/', 'for (int i = de; i < a; i++) { sale[0].c[2][i] = (float)contador; sale[0].c[3][i] = (float)marcha; sale[0].c[4][i] = desborde; }'];

const cerca = (x, y, margen, que) => assert.ok(Math.abs(x - y) <= margen, `${que}: ${x}, y no ${y} ± ${margen}`);
const canal = (sale, k) => { const x = new Float32Array(sale.length / CANALES); for (let b = 0; b * 128 < x.length; b++) x.set(sale.subarray((b * CANALES + k) * 128, (b * CANALES + k + 1) * 128), b * 128); return x; };
const ultimo = (x) => x[x.length - 1];
const subidas = (x) => { const d = []; for (let i = 1; i < x.length; i++) if (x[i] > 0.6 && x[i - 1] <= 0.6) d.push(i); return d; };
const cambios = (x) => { const d = []; for (let i = 1; i < x.length; i++) if (x[i] !== x[i - 1]) d.push(i); return d; };

describe('el reloj y el transporte del secuenciador en C++', { skip: salta }, () => {
  let programa, conSonda, deGolpe;
  before(() => { programa = compilar({ asan: !!ASAN }); conSonda = compilar({ asan: !!ASAN, sabotaje: SONDA }); deGolpe = compilar({ asan: !!ASAN, sabotaje: ['sequencer.h', 'mates::exp(-1 / (SUAVE * g.fs))', '0'] }); });
  it('sin parámetros, como en la web', () => exigirFicha(programa, MODULO));
  it('lo que aún no está da error, y no se calla; lo que no cambia nada, pasa', () => {
    const di = (mensaje) => enC(programa, MODULO, { fs: 48000, bloques: 1, opciones, señales: [], gestos: [{ b: 0, mensaje }] });
    for (const m of [boton('otro'), { type: 'setSwitch', switch: 'b', value: true }, { type: 'setMemoria', paso: 0 }, { type: 'setMemoria', paso: 1023, datos: new Uint8Array(16) }, { type: 'setMemoria', paso: -1, datos: new Uint8Array(8) }, { type: 'setMemoria', paso: 0.5, datos: new Uint8Array(8) }, { type: 'setMemoria', paso: NaN, datos: new Uint8Array(8) }, { type: 'setMemoria', paso: 0, datos: new Uint8Array(12) },
      { type: 'setKnob', knob: 'voltageG', value: 3 }, { type: 'setKnob', knob: 'key5', value: 3 }, { type: 'setKnob', value: 3 }, ...[{ paso: 1024 }, { paso: -1 }, { paso: 1.5 }, { transporte: 4 }, { salida: 3 }, { paso: NaN }].map(x => solo({ paso: 0, transporte: 0, desborde: false, salida: 1, vista: 0, ...x })), { type: 'setPapel', papel: 'maestro' }, { type: 'seguir' }, { type: 'nada' }])
      assert.throws(() => di(m), /no entiende el mensaje/, JSON.stringify(m));
    for (const m of [{ type: 'setSwitch', switch: 'b', value: false }, boton('testOP'), nivel(0, 3), tecla(3, -2), memoria(VARIADA), memoria(VARIADA, 1, 1023), { type: 'setPapel', papel: 'solo' }, { type: 'setPapel', papel: 'solo', marcha: { paso: 0, transporte: 0, desborde: false, salida: 1, vista: 0 }, hora: undefined }, solo({ paso: 3, transporte: 1, desborde: false, salida: 0, vista: 0 }, 2)]) di(m);
  });

  for (const fs of FRECUENCIAS) describe(`a ${fs}`, () => {
    /** `pines`: { columna: señal en V }; `hace`: [[segundo, mensaje]…]. Lo que pasa en `hace` cae al empezar el bloque de ese segundo. */
    const suena = ({ dial = 10, segundos = 1, pines = {}, bloques = Object.values(pines)[0]?.length / 128 || Math.ceil(segundos * fs / 128), hace = [], gestos = [], con = conSonda }) => {
      const r = enC(con, MODULO, { fs, bloques, opciones, señales: Object.values(pines).map(x => [x.map(v => v / V)]), gestos: [{ b: 0, mensaje: mando(dial) }, ...Object.keys(pines).map((k, i) => ({ b: 0, enchufa: [i, +k] })), ...hace.map(([s, mensaje]) => ({ b: Math.round(s * fs / 128), mensaje })), ...gestos] });
      return { ...Object.fromEntries(Object.entries(CANAL).map(([k, n]) => [k, canal(r.sale, n)])), avisos: r.avisos, sale: r.sale };
    };
    const señal = (segundos, f) => llena(Math.ceil(segundos * fs / 128) * 128, fs, (_, t) => f(t));
    /** Cuadrada, que empieza baja: la primera subida, a media vuelta */
    const cuadrada = (hz, segundos, alto = 5, bajo = 0) => señal(segundos, t => ((t * hz) % 1 >= 0.5 ? alto : bajo));
    /** Alta en cada uno de esos segundos, 5 ms */
    const golpes = (segundos, cuando) => señal(segundos, t => (cuando.some(c => t >= c && t < c + 0.005) ? 5 : 0));
    const andando = [[0, boton('runForward')]];

    it('el reloj: de 0 a 5 V, mitad y mitad, y el mando, de 0,1 a 50 Hz, exponencial; a 8, 14 por segundo', () => {
      cerca(ritmo(8), 14, 0.5, 'la cifra de la nota'); cerca(ritmo(10), 50, 1e-9, 'la cifra de la nota');
      for (const dial of [0, 1.5, 3, 5, 7, 8, 9, 10]) {
        const x = suena({ dial, segundos: Math.max(2, 2.6 / ritmo(dial)) }).reloj, s = subidas(x), c = cambios(x), vuelta = fs / ritmo(dial);
        assert.deepEqual([...new Set(x)].sort(), [0, ALTO / V], `a ${dial}, otros niveles`);
        assert.ok(s.length >= 2, `a ${dial}, no anda`);
        cerca(ultimo(s) - s[0], (s.length - 1) * vuelta, 1.01, `a ${dial}, ${s.length - 1} vueltas (muestras)`);
        for (let i = 1; i < c.length; i++) cerca(c[i] - c[i - 1], vuelta / 2, 1.01, `a ${dial}, media vuelta (muestras)`);
      }
    });
    it('mover el mando no corta la vuelta ni inventa pulsos; pasado de sus topes o roto, no se sale', () => {
      const van = [9, 10, 7, 0, 10, 8, 9.5], cada = 150, x = suena({ dial: 9, bloques: 42 * cada, gestos: Array.from({ length: 41 }, (_, i) => ({ b: (i + 1) * cada, mensaje: mando(van[(i + 1) % 7]) })) }).reloj, s = subidas(x);
      const andado = (i) => { const t = (i + 1) / 128 / cada, n = Math.floor(t); let y = 0; for (let k = 0; k <= n; k++) y += ritmo(van[k % 7]) * (k < n ? 1 : t - n) * cada * 128 / fs; return y; };
      assert.ok(s.length > 100); s.forEach((i, n) => cerca(andado(i), n + 1, 1.01 * MAX / fs, `la subida ${n} (vueltas)`));
      for (const [malo, vale] of [[NaN, 10], [Infinity, 10], [1e9, 10], [-Infinity, 10], [-5, 0]]) {   // lo que no es un número finito no mueve el mando
        const y = subidas(suena({ dial: 10, segundos: 12, hace: [[0, mando(malo)]] }).reloj);
        cerca(y.length, Math.floor(12 * ritmo(vale)), 1, `con el mando en ${malo}`);
      }
    });
    it('el reloj no tiene entrada de tensión: nada de lo que entre ni se pulse lo mueve, y no cuenta si no se lleva a su entrada', () => {
      const quieto = suena({ dial: 9, segundos: 2, hace: andando }), r = azar(4), pines = Object.fromEntries([0, 1, 2, 3, 4, 5, 6, 7].map(k => [k, señal(2, () => 10 * r() - 5)]));
      assert.equal(ultimo(quieto.paso), 0);
      const otro = suena({ dial: 9, segundos: 2, pines, hace: [[0.3, boton('runReverse')], [0.5, palanca(false)], [0.9, boton('masterReset')], [1.2, palanca(true)], [1.4, boton('stepForward')]] });
      assert.deepEqual(otro.reloj, quieto.reloj);
      assert.ok(cambios(otro.paso).length > 20, 'no le ha llegado nada');
    });
    it('la tensión de Clock Rate: de 0 a −12 V, recta, sin escalones', () => {
      for (const dial of [0, 2.5, 5, 10]) for (const x of suena({ dial, bloques: 3 }).mando) cerca(x * V, MANDO * dial / 10, 1e-5, `a ${dial} (V)`);
      const x = suena({ dial: 0, segundos: 1, hace: [[0.1, mando(10)], [0.4, mando(3)], [0.42, mando(8)]] }).mando;
      cerca(ultimo(x) * V, MANDO * 0.8, 1e-5, 'al final (V)');
      for (let i = 1; i < x.length; i++) assert.ok(Math.abs(x[i] - x[i - 1]) * V <= 12 / (SUAVE * fs) + 1e-5, `salta en la muestra ${i}`);
    });

    it('cuenta en la muestra en que la entrada pasa de 1 V; y otra vez, solo si ha bajado de 0,5', () => {
      const pasos = (x) => cambios(suena({ pines: { 0: x }, hace: andando }).paso);
      for (const [alto, cuantos] of [[0.6, 0], [0.99, 0], [1.01, 4], [5, 4], [12, 4]]) for (const bajo of [0, -5]) {
        const x = cuadrada(10, 0.4, alto, bajo), c = pasos(x);
        assert.equal(c.length, cuantos, `de ${bajo} a ${alto} V`);
        for (const i of c) assert.ok(x[i] >= SUBE && x[i - 1] < SUBE, `de ${bajo} a ${alto}, cuenta en la muestra ${i}`);
      }
      assert.equal(pasos(cuadrada(10, 0.4, 5, 0.51)).length, 1, 'sin bajar de 0,5');
      assert.equal(pasos(cuadrada(10, 0.4, 5, 0.49)).length, 4, 'bajando de 0,5');
      assert.equal(pasos(señal(1, () => 5)).length, 0, 'alta desde el principio: se ve desde la primera muestra, sin cambio');
      assert.equal(ultimo(suena({ pines: { 0: señal(1, () => 5) }, hace: andando }).paso), 1, 'fija en alto, un paso y ya');
    });
    it('uno de fuera, contado uno a uno, sea lo que sea: 0,5, 50, 180 y 500 Hz; un rebote no cuenta, y la velocidad del mando no le toca', () => {
      for (const hz of [0.5, 50, 180, 500]) for (const [forma, x] of [['cuadrada', cuadrada(hz, hz < 1 ? 5 : 2)], ['seno', señal(hz < 1 ? 5 : 2, t => -5 * Math.sin(2 * Math.PI * hz * t))]]) {
        const van = [0, 10].map(dial => suena({ dial, pines: { 0: x }, hace: andando }).paso), van_ = x.reduce((n, v, i) => n + (i > 0 && v >= 1 && x[i - 1] < 1), 0);
        assert.equal(ultimo(van[0]), van_, `${forma} de ${hz} Hz`); assert.ok(van_ >= 2); assert.deepEqual(van[1], van[0]);
      }
      const rebota = señal(0.5, t => { const u = t % 0.1; return u < 0.05 ? 0 : u < 0.0504 ? (Math.floor((u - 0.05) * 2e4) % 2 ? 0 : 5) : 5; });
      assert.equal(ultimo(suena({ segundos: 0.5, pines: { 0: rebota }, hace: andando }).paso), 5, 'con rebotes de 0,4 ms');
    });
    it('el de dentro, llevado a su entrada con un pin: un paso por vuelta', () => {
      const x = suena({ dial: 8, segundos: 3 }).reloj, tarde = new Float32Array(x.length); tarde.set(x.subarray(0, x.length - 128).map(v => v * V), 128);   // el lazo pasa un bloque tarde
      const c = cambios(suena({ dial: 8, segundos: 3, pines: { 0: tarde }, hace: andando }).paso), s = subidas(tarde);
      assert.ok(s.length >= 42); for (const i of s.slice(1)) assert.ok(c.includes(i));
    });
    it('Stop Clock: no cuenta ni el de dentro ni uno de fuera; con la entrada baja da un último paso; y al volver sigue', () => {
      const x = cuadrada(10, 4), r = suena({ segundos: 4, pines: { 0: x }, hace: [...andando, [1.02, palanca(false)], [1.3, boton('stepForward')], [2, palanca(true)]] }), en = (s) => r.paso[Math.round(s * fs)];
      assert.equal(en(1.01), 10); assert.equal(en(1.04), 11, 'el último, al parar en bajo'); assert.equal(en(1.25), 11); assert.equal(en(1.95), 12, 'el botón de paso sí va');
      assert.equal(en(3.99), 32, 'sigue por donde iba');
      const alta = suena({ segundos: 1, pines: { 0: x }, hace: [...andando, [0.08, palanca(false)]] });
      assert.equal(ultimo(alta.paso), 1, 'al parar en alto, ninguno');
      assert.equal(ultimo(suena({ hace: [[0, palanca(false)]] }).paso), 0, 'parado el transporte, ese paso no cuenta');
    });
    it('los botones: adelante, atrás, parar, un paso, volver a 0000 sin pararse, y Master Reset, que para', () => {
      const r = suena({ segundos: 8, pines: { 0: cuadrada(10, 8) }, hace: [[1, boton('runForward')], [2, boton('stop')], [3, boton('runForward')], [4, boton('runReverse')], [4.5, boton('stepForward')], [4.52, boton('stepReverse')], [5, boton('runForward')], [5.5, boton('resetSequence')], [6.5, boton('masterReset')], [7.5, boton('stepForward')]] });
      const mira = (s, paso, marcha) => { const i = Math.round(s * fs); assert.deepEqual([r.paso[i], r.marcha[i]], [paso, marcha], `a los ${s} s`); };
      mira(0.99, 0, PARADO); mira(1.99, 10, ADELANTE); mira(2.99, 10, PARADO); mira(3.99, 20, ADELANTE); mira(4.49, 15, ATRAS); mira(4.51, 16, ATRAS); mira(4.54, 15, ATRAS);
      mira(4.99, 10, ATRAS); mira(5.49, 15, ADELANTE); mira(5.52, 0, ADELANTE); mira(6.49, 10, ADELANTE); mira(6.52, 0, PARADO); mira(7.49, 0, PARADO); mira(7.99, 1, PARADO);
      assert.equal(r.paso[Math.round(1 * fs / 128) * 128 - 1], 0); assert.equal(r.paso[Math.round(5.5 * fs / 128) * 128], 0, 'en la primera muestra de su bloque');
    });
    it('las entradas hacen lo que los botones, en su muestra, por flanco: una que se queda alta no lo traba', () => {
      const pines = { [RELOJ]: cuadrada(10, 7), [FORWARD]: golpes(7, [0.51, 3.01]), [REVERSE]: señal(7, t => (t >= 2.01 ? 5 : 0)), [STOP]: golpes(7, [1.51, 5.01]), [RESET]: golpes(7, [3.61, 6.01]) };
      const r = suena({ segundos: 7, pines }), mira = (s, paso, marcha) => { const i = Math.round(s * fs); assert.deepEqual([r.paso[i], r.marcha[i]], [paso, marcha], `a los ${s} s`); };
      mira(0.5, 0, PARADO); mira(1.5, 10, ADELANTE); mira(2, 10, PARADO); mira(2.99, 0, ATRAS); mira(3.6, 6, ADELANTE); mira(3.62, 0, ADELANTE); mira(5, 14, ADELANTE); mira(6, 14, PARADO); mira(6.02, 0, PARADO);
      for (const [k, cuando] of [[FORWARD, 0.51], [STOP, 1.51], [REVERSE, 2.01]]) { const i = pines[k].findIndex((v, j) => v >= 1 && j / fs > cuando - 0.01); assert.ok(r.marcha[i] !== r.marcha[i - 1], `la columna ${51 + k}, en su muestra`); }
      for (const [alto, hace] of [[0.99, 0], [1.01, 1]]) assert.equal(ultimo(suena({ pines: { [FORWARD]: golpes(1, [0.1]).map(v => v * alto / 5) } }).marcha), hace, `Forward con ${alto} V`);
    });
    it('Reset cada nueve pasos hace un bucle de nueve, y a la vez que el reloj gana Reset', () => {
      const x = cuadrada(20, 5), sube = x.map((v, i) => +(i > 0 && v > 1 && x[i - 1] < 1)); let n = 0, queda = 0;
      const rst = x.map((_, i) => { if (sube[i] && ++n % 9 === 0) queda = 200; return queda-- > 0 ? 5 : 0; }), p = suena({ segundos: 5, pines: { 0: x, 1: rst }, hace: andando }).paso;
      let va = 0; for (let i = 0; i < x.length; i++) if (sube[i]) assert.equal(p[i], ++va % 9, `el pulso ${va}`);
      assert.ok(va >= 99); assert.ok(p.every(v => v < 9));
    });
    it('al llegar al final se queda en el 1023 y sale «ofof», hasta un Reset o cambiar de sentido; y por abajo, igual en el 0', () => {
      const s = 7, x = cuadrada(180, s + 4), r = suena({ segundos: s + 4, pines: { 0: x }, hace: [...andando, [s, boton('runReverse')], [s + 1, boton('runForward')], [s + 2.5, boton('resetSequence')], [s + 3, boton('masterReset')], [s + 3.2, boton('stepReverse')], [s + 3.4, boton('stepForward')]] });
      const mira = (t, paso, ofof) => { const i = Math.round(t * fs); assert.deepEqual([r.paso[i], r.ofof[i]], [paso, ofof], `a los ${t} s`); };
      const sube = subidas(x.map(v => v / 5)), llega = r.paso.indexOf(PASOS - 1);
      assert.equal(llega, sube[PASOS - 2], 'el paso 1023, con el pulso 1023'); assert.equal(r.ofof.indexOf(1), sube[PASOS - 1], '«ofof», con el siguiente');
      mira(s - 0.01, PASOS - 1, 1); mira(s + 0.99, PASOS - 1 - 178, 0); mira(s + 2.49, PASOS - 1, 1); mira(s + 2.99, 88, 0); mira(s + 3.19, 0, 0); mira(s + 3.3, 0, 1); mira(s + 3.9, 1, 0);
      assert.ok(Math.max(...r.paso.subarray(0, 100)) === 0 && r.paso.every(v => v >= 0 && v < PASOS));
      const abajo = suena({ pines: { 0: cuadrada(50, 1) }, hace: [[0, boton('runReverse')], [0.6, boton('runForward')]] });
      assert.equal(abajo.paso[Math.round(0.59 * fs)], 0); assert.equal(abajo.ofof[Math.round(0.59 * fs)], 1); assert.equal(ultimo(abajo.paso), 20); assert.equal(ultimo(abajo.ofof), 0);
    });

    it('dormido no pierde la cuenta ni la vuelta: todo sale igual que despierto; y solo dice que calla si no le entra nada', () => {
      const caso = { dial: 9, segundos: 3, pines: { 0: cuadrada(30, 3), 1: golpes(3, [1.2]) } }, quieto = suena({ ...caso, hace: andando });
      const r = suena({ ...caso, hace: [...andando, [0.5, dormir(true)], [1.5, dormir(false)], [2, dormir(true)]] });
      assert.deepEqual(r.sale, quieto.sale);
      const avisa = (turno) => ({ type: 'avisaQuieto', turno }), dice = (hace, pines = {}) => suena({ pines, hace }).avisos.map(a => [a.type, a.turno]);
      assert.deepEqual(dice([[0.1, avisa(7)], [0.5, dormir(true)]]), [['quieto', 7]]);
      assert.deepEqual(dice([[0.1, avisa(7)]]), [], 'despierto');
      assert.deepEqual(dice([[0.1, avisa(7)], [0.5, dormir(true)]], { 0: cuadrada(30, 1, 5, 0.1) }), [], 'con algo entrando');
    });
    it('sin la sonda, lo mismo: el reloj y su mando; y sin nada grabado, las demás salidas, a cero', () => {
      const caso = alAzar(MODULO, 2, fs, 2), a = enC(programa, MODULO, caso).sale, b = enC(conSonda, MODULO, caso).sale;
      for (let k = 0; k < CANALES; k++) if (k === CANAL.reloj || k === CANAL.mando) assert.deepEqual(canal(a, k), canal(b, k)); else assert.ok(canal(a, k).every(v => v === 0), `el canal ${k}`);
    });

    // --- Las salidas
    /** Las trece en voltios, y qué dan en un instante. Con la memoria VARIADA y las teclas en `teclas`, si no se dice otra cosa */
    const TECLAS = [5, -5, 2, -1.5], ponTeclas = TECLAS.map((v, n) => [0, tecla(n, v)]);
    const da = ({ hace = [], grabado = VARIADA, ...caso }) => {
      const r = suena({ con: programa, ...caso, hace: [[0, memoria(grabado)], ...ponTeclas, ...hace] }), c = Array.from({ length: CANALES }, (_, k) => canal(r.sale, k));
      return { c, largo: c[0].length, v: (i) => c.slice(0, 12).map(x => x[i] * V), en: (s) => c.slice(0, 12).map(x => x[Math.round(s * fs)] * V) };
    };
    const iguales = (hay, toca, que, margen = 2e-5) => { for (let k = 1; k < 12; k++) cerca(hay[k], toca[k], margen, `${que}, el canal ${k} (V)`); };   // el 0 es el mando del reloj
    const NADA = Array(12).fill(0), en = (p, niveles, teclas = TECLAS) => tocaria(VARIADA, p, niveles, teclas);

    it('las seis pistas, de 0 a 7 V en 256 escalones de 27 mV, todos; con el nivel a 9 sale lo grabado', () => {
      const x = cuadrada(100, 2.7), sube = subidas(x.map(v => v / 5)), grabado = (p, n) => (n < 6 ? (p - 1 + 43 * n) & 255 : 0), r = da({ pines: { 0: x }, hace: andando, grabado });
      assert.ok(sube.length >= 256);
      const visto = PISTA.map(() => new Set());
      for (let p = 1; p <= 256; p++) PISTA.forEach((k, n) => { const v = r.c[k][sube[p - 1]] * V; cerca(v, grabado(p, n) * 7 / 255, 1e-5, `el escalón ${grabado(p, n)} de la pista ${n} (V)`); visto[n].add(Math.round(v * 1e4)); });
      for (const s of visto) { assert.equal(s.size, 256); assert.deepEqual([Math.min(...s), Math.max(...s)], [0, 70000]); const o = [...s].sort((a, b) => a - b); for (let i = 1; i < 256; i++) cerca((o[i] - o[i - 1]) / 1e4, 0.02745, 2e-4, 'el escalón (V)'); }
      assert.ok(r.c[1].every(v => v === 0), 'el canal vacío');
    });
    it('el nivel de cada pista: a 0 nada, a 9 lo grabado, a 10 un 11 % más, recto, y solo toca la suya', () => {
      for (const dial of [0, 1, 4.5, 8.89, 9, 9.11, 10]) for (let n = 0; n < 6; n++) {
        const niveles = Array(6).fill(JUSTO); niveles[n] = dial;
        iguales(da({ segundos: 0.3, hace: [[0, nivel(n, dial)], [0, boton('resetSequence')]] }).en(0.29), en(0, niveles), `la pista ${n} a ${dial}`);
      }
      cerca(da({ segundos: 0.1, grabado: (p, n) => (n < 6 ? 255 : 0), hace: [[0, nivel(0, 10)], [0, boton('resetSequence')]] }).en(0.05)[PISTA[0]], 7.778, 1e-3, 'a tope (V)');
      for (const [malo, vale] of [[-3, 0], [1e9, 10], [NaN, JUSTO], [Infinity, JUSTO]]) iguales(da({ segundos: 0.3, hace: [[0, nivel(2, malo)], [0, boton('resetSequence')]] }).en(0.29), en(0, [9, 9, vale, 9, 9, 9]), `el nivel en ${malo}`);
    });
    it('las cuatro teclas: puestas, lo que diga su mando, de −5 a +5 V; quitadas, 0; cada una con su bit, y al nacer el mando da 0', () => {
      for (let bits = 0; bits < 16; bits++) for (const teclas of [[5, 5, 5, 5], [-5, -2.5, 0, 1.25]]) {
        const grabado = (p, n) => (n === 6 ? bits | 0xF0 : 0), r = da({ segundos: 0.3, grabado, hace: [...teclas.map((v, n) => [0, tecla(n, v)]), [0, boton('resetSequence')]] });   // los bits altos no son de nadie
        iguales(r.en(0.29), tocaria(grabado, 0, undefined, teclas), `las llaves ${bits.toString(2)}`);
      }
      const todas = [[0, memoria(() => 255)], [0, boton('resetSequence')]], nace = suena({ con: programa, segundos: 0.1, hace: todas });
      for (const k of LLAVE) assert.ok(canal(nace.sale, k).every(v => v === 0), 'al nacer');
      for (const k of PISTA) cerca(ultimo(canal(nace.sale, k)) * V, TOPE, 1e-5, 'al nacer, el nivel a 9 (V)');
      for (const [malo, vale] of [[-30, -TECLA], [1e9, TECLA], [NaN, 5]]) iguales(da({ segundos: 0.3, grabado: () => 255, hace: [[0, tecla(0, malo)], [0, boton('resetSequence')]] }).en(0.29), tocaria(() => 255, 0, undefined, [vale, ...TECLAS.slice(1)]), `la tecla en ${malo}`);
    });
    it('cambian todas a la vez, en la muestra del paso, también con varios por bloque y en los dos sentidos', () => {
      for (const hz of [7, 180, 900]) {
        const caso = { segundos: 1, pines: { 0: cuadrada(hz, 1) }, hace: [...andando, [0.6, boton('runReverse')]] }, r = da(caso), { paso } = suena(caso), primero = paso.findIndex(v => v > 0), salen = new Map();
        assert.ok(cambios(paso).length >= hz * 0.95 - 2);
        for (let i = 0; i < r.largo; i++) { const p = paso[i], toca = i < primero ? NADA : salen.get(p) ?? salen.set(p, en(p)).get(p); for (let k = 1; k < 12; k++) if (!(Math.abs(r.c[k][i] * V - toca[k]) < 2e-5)) assert.fail(`a ${hz} Hz, muestra ${i}, paso ${p}, canal ${k}: ${r.c[k][i] * V}, y no ${toca[k]}`); }
      }
    });
    it('al nacer, 0 V, hasta el primer paso o un Reset (decisión nuestra); Run no las cambia hasta el pulso, y al parar se queda lo último (HB 82)', () => {
      const r = da({ segundos: 3, pines: { 0: cuadrada(10, 3) }, hace: [[0.5, boton('runForward')], [1.02, boton('stop')], [2.02, boton('runReverse')]] });
      iguales(r.en(0), NADA, 'al nacer'); iguales(r.en(0.52), NADA, 'en marcha, sin pulso'); iguales(r.en(0.56), en(1), 'el primero'); iguales(r.en(1.01), en(5), 'andando');
      for (const s of [1.04, 1.5, 2.04]) iguales(r.en(s), en(5), `parado, a los ${s} s`);
      iguales(r.en(2.06), en(4), 'hacia atrás');
      const b = da({ segundos: 1, hace: [[0.2, boton('stepForward')], [0.4, boton('stepForward')], [0.6, boton('stepReverse')]] });
      iguales(b.en(0.3), en(1), 'un paso'); iguales(b.en(0.5), en(2), 'otro'); iguales(b.en(0.7), en(1), 'y uno atrás');
    });
    it('Reset saca lo del paso 0, sin pararse; Master Reset, 0 V en todas, aunque se muevan los mandos o cambie lo grabado, hasta el siguiente paso (HB 81)', () => {
      const r = da({ segundos: 3, pines: { 0: cuadrada(10, 3) }, hace: [...andando, [1.02, boton('resetSequence')], [1.52, boton('masterReset')], [1.7, nivel(0, 3)], [1.7, tecla(0, 4)], [1.8, memoria(VARIADA)], [2.02, boton('runForward')]] }), bloque = (s) => Math.round(s * fs / 128) * 128;
      iguales(r.en(1), en(10), 'andando'); iguales(r.v(bloque(1.02) - 1), en(10), 'antes del Reset'); iguales(r.v(bloque(1.02)), en(0), 'en la muestra del Reset'); iguales(r.en(1.06), en(1), 'y sigue');
      for (let i = bloque(1.52); i < 2.049 * fs; i++) for (let k = 1; k < 12; k++) if (r.c[k][i] !== 0) assert.fail(`tras Master Reset, el canal ${k} da ${r.c[k][i] * V} V en la muestra ${i}`);
      iguales(r.en(2.06), en(1, [3, 9, 9, 9, 9, 9], [4, ...TECLAS.slice(1)]), 'al andar otra vez, con los mandos donde están');
      const e = da({ segundos: 1, pines: { 1: golpes(1, [0.5]) }, hace: [[0, boton('stepForward')]] }); iguales(e.en(0.49), en(1), 'antes'); iguales(e.en(0.51), en(0), 'por su entrada, igual');
    });
    it('con «ofof» se queda lo último, por los dos extremos: no consta, es decisión nuestra', () => {
      const s = 6, r = da({ segundos: s + 2, pines: { 0: cuadrada(180, s + 2) }, hace: [...andando, [s + 0.5, boton('runReverse')], [s + 1, boton('resetSequence')]] });
      for (const t of [s - 0.2, s, s + 0.49]) iguales(r.en(t), en(PASOS - 1), `a los ${t} s`);
      iguales(r.en(s + 0.5 + 10.3 / 180), en(PASOS - 1 - 10), 'al volver'); iguales(r.en(s + 1.5), en(0), 'por abajo');
      iguales(da({ segundos: 0.3, hace: [[0, boton('masterReset')], [0.1, boton('stepReverse')]] }).en(0.2), NADA, 'recién puesto a cero, ni «ofof» saca nada');
    });
    it('Test O/P: todas a tope, por sus mandos, y nada lo quita ni mueve el contador hasta Master Reset, que deja todo a cero y parado (HB 81)', () => {
      const tope = (...a) => tocaria((p, n) => 255, 0, ...a), todo = { 0: cuadrada(10, 3), 1: golpes(3, [0.8]), 2: golpes(3, [0.9]), 3: golpes(3, [1]), 4: golpes(3, [1.1]) };
      const r = da({ segundos: 3, pines: todo, hace: [...andando, [0.42, boton('testOP')], ...['runForward', 'runReverse', 'stop', 'resetSequence', 'stepForward', 'stepReverse', 'testOP'].map((b, i) => [1.2 + i / 50, boton(b)]), [1.4, memoria(() => 0)], [1.5, nivel(1, 10)], [1.5, tecla(1, 3)], [2, memoria(VARIADA)], [2.02, boton('masterReset')], [2.52, boton('stepForward')]] });
      iguales(r.en(0.41), en(4), 'antes');
      for (const s of [0.43, 0.81, 0.91, 1.01, 1.11, 1.19, 1.33, 1.49]) iguales(r.en(s), tope(undefined, TECLAS), `a los ${s} s`);
      iguales(r.en(1.99), tope([9, 10, 9, 9, 9, 9], [5, 3, 2, -1.5]), 'los mandos sí');
      for (const s of [2.03, 2.4, 2.51]) iguales(r.en(s), NADA, `a los ${s} s`);
      iguales(r.en(2.54), en(1, [9, 10, 9, 9, 9, 9], [5, 3, 2, -1.5]), 'el contador, desde 0 y parado'); iguales(r.en(2.95), en(1, [9, 10, 9, 9, 9, 9], [5, 3, 2, -1.5]), 'y no anda');
    });
    it('un patch que se abre ya grabado: la memoria entera o un trozo, en su sitio; y si es la del paso que suena, sale ya', () => {
      const otra = (p, n) => VARIADA(p + 77, n), r = da({ segundos: 1, hace: [[0, boton('stepForward')], [0.2, memoria(otra, 1, 2)], [0.4, memoria(otra, 1, 1)], [0.6, boton('stepForward')], [0.8, boton('stepForward')]] }), es = (p) => tocaria(otra, p, undefined, TECLAS);
      iguales(r.en(0.1), en(1), 'lo primero'); iguales(r.en(0.3), en(1), 'cambiado el de al lado'); iguales(r.en(0.5), es(1), 'cambiado este'); iguales(r.en(0.7), es(2), 'el de al lado'); iguales(r.en(0.9), en(3), 'el resto, como estaba');
      const fin = da({ segundos: 8, pines: { 0: cuadrada(180, 8) }, hace: [[0, memoria(otra, 1, PASOS - 1)], ...andando] }); iguales(ultimo(fin.c[2]) === 0 ? NADA : fin.v(fin.largo - 1), es(PASOS - 1), 'el último');
      iguales(da({ segundos: 0.5, hace: [[0, boton('stepForward')], [0.2, memoria(() => 0)]] }).en(0.4), NADA, 'vaciarla');
    });
    it('abrir un patch lo coloca: el paso, si anda y hacia dónde, el «ofof» y de dónde salen las salidas', () => {
      const caso = (marcha) => ({ segundos: 1, pines: { 0: cuadrada(10, 1) }, hace: [[0, boton('runForward')], [0.5, solo({ paso: 200, transporte: PARADO, desborde: false, salida: 0, vista: 0, ...marcha })]] }), es = (marcha, toca, luego, paso) => {
        const r = da(caso(marcha)), m = suena(caso(marcha)), i = Math.round(0.5 * fs / 128) * 128; iguales(r.v(i), toca, `${JSON.stringify(marcha)}, al momento`); iguales(r.en(0.99), luego, `${JSON.stringify(marcha)}, y luego`); assert.equal(ultimo(m.paso), paso); return m.ofof[i];
      };
      es({}, en(200), en(200), 200); es({ transporte: ADELANTE }, en(200), en(205), 205); es({ transporte: ATRAS }, en(200), en(195), 195);
      es({ salida: 1 }, NADA, NADA, 200); es({ salida: 2, transporte: 3 }, tocaria(() => 255, 0, undefined, TECLAS), tocaria(() => 255, 0, undefined, TECLAS), 200);
      assert.equal(es({ paso: PASOS - 1, transporte: ADELANTE, desborde: true }, en(PASOS - 1), en(PASOS - 1), PASOS - 1), 1);
    });
    it('y con hora, el reloj de dentro no sube hasta entonces, y como mucho un segundo; lo que venga aún por el cable no cuenta', () => {
      const marcha = { paso: 0, transporte: ADELANTE, desborde: false, salida: 0, vista: 0 }, sube = (hora, mas = []) => { const x = suena({ dial: 9, segundos: 3, hace: [[0.5, solo(marcha, hora)], ...mas] }).reloj, i = Math.round(0.5 * fs / 128) * 128; return [(subidas(x).find(j => j >= i)) / fs, x, i]; };
      for (const [hora, toca] of [[0.9, 0.9], [1.3, 1.3], [5, 1.5]]) { const [t, x, i] = sube(hora); cerca(t, toca, 0.0005 + 128 / fs, `con hora ${hora} (s)`); assert.ok(x.subarray(i, Math.floor((toca - 0.01) * fs)).every(v => v === 0)); cerca(subidas(x.subarray(i)).length, (3 - toca) * ritmo(9), 1.01, 'y luego anda'); }
      { const [, x, i] = sube(0.2); cerca(x.subarray(i).indexOf(0), fs / ritmo(9) / 2, 1.01, 'una hora pasada: la vuelta empieza ya (muestras)'); }
      const cable = señal(1, t => (t > 0.505 && t < 0.51 ? 5 : t > 0.7 ? 5 : 0)), va = suena({ pines: { 0: cable }, hace: [[0.5, solo(marcha, 0.6)]] });
      assert.equal(va.paso[Math.round(0.69 * fs)], 0, 'lo del cable'); assert.equal(ultimo(va.paso), 1, 'el siguiente, sí');
    });
    it('girar un mando no hace escalones; y un paso a medio giro no se retrasa', () => {
      const gira = { segundos: 1, grabado: (p, n) => (p === 2 ? 128 : 255), hace: [[0, boton('stepForward')], [0.2, nivel(0, 0)], [0.4, nivel(0, 10)], [0.2, tecla(0, -5)], [0.22, tecla(0, 5)]] }, r = da(gira);
      for (const [k, ancho] of [[PISTA[0], TOPE * 10 / 9], [LLAVE[0], 2 * TECLA]]) { const x = r.c[k]; assert.ok(cambios(x).length > 1000, 'no se mueve'); for (let i = 200; i < x.length; i++) assert.ok(Math.abs(x[i] - x[i - 1]) * V <= ancho / (SUAVE * fs) + 1e-5, `el canal ${k} salta ${(x[i] - x[i - 1]) * V} V en la muestra ${i}`); }
      iguales(r.en(0.39), tocaria(gira.grabado, 1, [0, 9, 9, 9, 9, 9], TECLAS), 'llega abajo', 2e-4); iguales(r.en(0.99), tocaria(gira.grabado, 1, [10, 9, 9, 9, 9, 9], TECLAS), 'y arriba');
      const p = da({ ...gira, hace: [...gira.hace, [0.41, boton('stepForward')]] }), i = Math.round(0.41 * fs / 128) * 128, x = p.c[PISTA[0]];
      cerca(x[i] / x[i - 1], 128 / 255, 0.01, 'el paso, entero en su muestra');
    });
    it('dormido, las salidas siguen igual; y con «stop», todas callan', () => {
      const caso = { segundos: 2, pines: { 0: cuadrada(30, 2) }, hace: [...andando, [0.7, nivel(3, 4)]] }, a = da(caso), b = da({ ...caso, hace: [...caso.hace, [0.5, dormir(true)], [1.2, dormir(false)], [1.5, dormir(true)]] });
      assert.deepEqual(b.c, a.c);
      const c = da({ ...caso, hace: [...caso.hace, [1, { type: 'stop' }]] }); iguales(c.en(0.99), en(30, [9, 9, 9, 4, 9, 9]), 'antes'); for (const x of c.c) assert.ok(x.subarray(Math.round(1.01 * fs)).every(v => v === 0));
    });
    it('todo al azar, con los mandos rotos y a tope: dentro de sus topes, y al acabar hace lo que tiene que hacer', () => {
      const malos = [NaN, Infinity, -Infinity, 1e300, -1e300, 0, 10, -5], rompe = { ...SALIDAS, mensajes: [...SALIDAS.mensajes, (a) => nivel(entero(a, 6), malos[entero(a, 8)]), (a) => tecla(entero(a, 4), malos[entero(a, 8)]), (a) => mando(malos[entero(a, 8)])] };
      for (let n = 1; n <= SEMILLAS; n++) {
        const caso = alAzar(rompe, n, fs, SEMILLAS > 9 ? 10 : 3), fin = caso.bloques, tras = Math.ceil(0.4 * fs / 128), a = [memoria(VARIADA), palanca(true), ...Array.from({ length: 6 }, (_, k) => nivel(k, 9)), ...TECLAS.map((v, k) => tecla(k, v)), boton('masterReset')];
        const puestas = new Map(); for (const g of [...caso.gestos].filter(g => g.b < fin).sort((x, y) => x.b - y.b)) { if (g.enchufa) puestas.set(String(g.enchufa), g.enchufa); if (g.suelta) puestas.delete(String(g.suelta)); }
        const gestos = [{ b: 0, mensaje: memoria(VARIADA) }, ...caso.gestos.filter(g => g.b < fin), ...[...puestas.values()].map(suelta => ({ b: fin, suelta })), ...a.map(mensaje => ({ b: fin + 10, mensaje })), { b: fin + tras, mensaje: boton('stepForward') }];
        const { sale } = enC(programa, MODULO, { ...caso, bloques: fin + tras + 4, gestos }), c = Array.from({ length: 12 }, (_, k) => canal(sale, k));
        const topes = Object.fromEntries([...PISTA.map(k => [k, [0, TOPE * 10 / 9]]), ...LLAVE.map(k => [k, [-TECLA, TECLA]]), [1, [0, 0]]]);
        for (const [k, [min, max]] of Object.entries(topes)) for (let i = 0; i < c[k].length; i++) if (!(c[k][i] * V >= min - 1e-5 && c[k][i] * V <= max + 1e-5)) assert.fail(`semilla ${n}, canal ${k}, muestra ${i}: ${c[k][i] * V} V`);
        iguales(c.map(x => x[(fin + 11) * 128] * V), NADA, `semilla ${n}: Master Reset`); iguales(c.map(x => x[(fin + tras + 1) * 128] * V), en(1), `semilla ${n}: y un paso`);
      }
    });
    it('contra la web, de aviso: las salidas, con la memoria al azar; lo que se aparta es lo que tarda en llegar un mando', async (t) => {
      let pasos = 0;
      for (let n = 1; n <= SEMILLAS; n++) {
        const caso = alAzar(SALIDAS, n, fs, SEMILLAS > 9 ? 10 : 4), dado = azar(n * 31), datos = Uint8Array.from({ length: PASOS * 8 }, () => dado() * 256);
        caso.gestos.unshift(...[{ type: 'setMemoria', paso: 0, datos, tanda: 1 }, mando(9), boton('runForward')].map(mensaje => ({ b: 0, mensaje })));
        const js = (await enJs(MODULO, caso)).sale, c = enC(programa, MODULO, caso).sale, g = enC(deGolpe, MODULO, caso).sale, duerme = new Uint8Array(caso.bloques);
        for (const x of caso.gestos.filter(x => x.mensaje?.type === 'setDormant').sort((x, y) => x.b - y.b)) duerme.fill(+x.mensaje.value, x.b);   // dormida, la web calla; aquí sigue saliendo
        let pico = 0, peor = 0, golpe = 0, mal = 0, cuantas = 0;
        for (let i = 0; i < js.length; i++) { const b = Math.floor(i / 128 / CANALES); if (duerme[b]) continue; cuantas++; pico = Math.max(pico, Math.abs(js[i])); const d = Math.abs(js[i] - c[i]); peor = Math.max(peor, d); mal += d > pico / 1000; golpe = Math.max(golpe, Math.abs(js[i] - g[i])); }
        const dB = (x) => 20 * Math.log10(x / pico); pasos += cambios(canal(c, PISTA[0])).length;
        t.diagnostic(`semilla ${n}: a ${dB(peor).toFixed(1)} dB, con ${(100 * mal / cuantas).toFixed(1)} % de las muestras a más de −60; con los mandos de golpe, a ${dB(golpe).toFixed(1)}`);
        assert.ok(cuantas > 1e5); assert.ok(dB(golpe) < -120, `semilla ${n}: queda algo que no son los mandos, a ${dB(golpe)} dB`);
      }
      assert.ok(pasos > 50 * SEMILLAS, `solo ${pasos} pasos: no se ha comparado nada`);
    });

    /** Después de lo que sea: el contador no se ha salido, y Master Reset, Run Forward y un reloj de fuera lo llevan como nuevo */
    const sigueVivo = (caso, que) => {
      const fin = caso.bloques, n = Math.ceil(fs / 128), puestas = new Map(), gestos = caso.gestos.filter(g => g.b < fin), señales = [...caso.señales, [cuadrada(50, 1).map(v => v / V)]];
      for (const g of [...gestos].sort((x, y) => x.b - y.b)) { if (g.enchufa) puestas.set(String(g.enchufa), g.enchufa); if (g.suelta) puestas.delete(String(g.suelta)); }
      gestos.push(...[...puestas.values()].map(suelta => ({ b: fin, suelta })), ...[palanca(true), dormir(false), mando(10)].map(mensaje => ({ b: fin, mensaje })), ...[boton('masterReset'), boton('runForward')].map(mensaje => ({ b: fin + 10, mensaje })), { b: fin + 12, enchufa: [señales.length - 1, 0] });   // dos bloques después: si en ese momento va por su mitad alta, enchufarlo ya es un paso
      const { sale } = enC(conSonda, MODULO, { ...caso, señales, bloques: fin + 12 + n, gestos }), p = canal(sale, CANAL.paso), ck = canal(sale, CANAL.reloj), m = canal(sale, CANAL.mando);
      for (let i = 0; i < p.length; i++) if (!(p[i] >= 0 && p[i] < PASOS && Number.isInteger(p[i]) && (ck[i] === 0 || ck[i] === ALTO / V) && m[i] <= 0 && m[i] >= MANDO / V)) assert.fail(`${que}: paso ${p[i]}, reloj ${ck[i]}, mando ${m[i]} en la muestra ${i}`);
      const luego = p.subarray((fin + 10) * 128); assert.equal(luego[0], 0, `${que}: Master Reset`); cerca(cambios(luego).length, 50, 1, `${que}: después cuenta`);
      cerca(ultimo(luego), cambios(luego).length, 0, `${que}: de uno en uno`); cerca(subidas(ck.subarray(fin * 128)).length, 51, 2, `${que}: y el reloj anda`);
    };
    it('con las entradas rotas, a tope, a cero y todo al azar: ni NaN ni infinitos, no se sale de la memoria ni se queda mudo', () => {
      const dado = azar(3), bloques = Math.ceil(fs / 128), hace = [boton('runForward'), mando(10)].map(mensaje => ({ b: 0, mensaje })), roto = [NaN, Infinity, -Infinity, 3e38, -3e38, 1e-40, 0, 1];
      const caso = (x) => ({ fs, bloques, opciones, señales: [[x]], gestos: [...hace, ...Array.from({ length: 8 }, (_, k) => ({ b: 3, enchufa: [0, k] }))] });
      for (const malo of roto) { sigueVivo(caso(new Float32Array(128).fill(malo)), `fijo en ${malo}`); sigueVivo(caso(llena(1000, fs, i => (i % 100 < 50 ? 0 : malo))), `a ratos ${malo}`); }
      sigueVivo(caso(llena(5000, fs, () => roto[dado() * 8 | 0])), 'roto al azar'); sigueVivo(caso(seno(fs, 9000, 1e6)), 'muy pasada');
      for (let n = 1; n <= SEMILLAS; n++) sigueVivo(alAzar(MODULO, n, fs, SEMILLAS > 9 ? 10 : 2), `al azar ${n}`);
    });
    it('contra la web, de aviso: los pasos y el reloj, en la misma muestra', async (t) => {
      // La web dice por dónde va con lo que tiene grabado: en la pista A, los ocho bits bajos del paso, y en la B, los otros dos
      const datos = Uint8Array.from({ length: PASOS * 8 }, (_, i) => (i % 8 === 0 ? i >> 3 & 255 : i % 8 === 1 ? i >> 11 : 0)); let dados = 0;
      for (let n = 1; n <= SEMILLAS; n++) for (const que of [MODULO, CUENTA]) {
        const caso = alAzar(que, n, fs, SEMILLAS > 9 ? 10 : 4); caso.gestos.unshift({ b: 0, mensaje: boton('runForward') }, { b: 0, mensaje: mando(9) });
        const js = (await enJs(MODULO, { ...caso, gestos: [{ b: 0, mensaje: { type: 'setMemoria', paso: 0, datos, tanda: 0 } }, ...caso.gestos] })).sale, c = enC(conSonda, MODULO, caso).sale;
        const octeto = (x) => Math.round(x * V * 255 / 7), [a, b] = [canal(js, 2), canal(js, 3)], paso = canal(c, CANAL.paso), ck = [canal(js, CANAL.reloj), canal(c, CANAL.reloj)];
        // Dormida, la web calla; aquí sigue saliendo
        const duerme = new Uint8Array(caso.bloques); let d = 0, va = 0; const g = caso.gestos.filter(x => x.mensaje?.type === 'setDormant').sort((x, y) => x.b - y.b);
        for (let k = 0; k < duerme.length; k++) { for (; g[va]?.b === k; va++) d = +g[va].mensaje.value; duerme[k] = d; }
        let pasos = 0, reloj = 0, vistas = 0;
        for (let i = 0; i < paso.length; i++) if (!duerme[i >> 7]) { vistas++; pasos += octeto(a[i]) + 256 * octeto(b[i]) !== paso[i]; reloj += ck[0][i] !== ck[1][i]; }
        dados += cambios(paso).length;
        t.diagnostic(`semilla ${n}: de ${vistas} muestras, distinto el paso en ${pasos} y el reloj en ${reloj}; ${cambios(paso).length} pasos`);
        assert.equal(pasos, 0, `semilla ${n}: los pasos`); assert.equal(reloj, 0, `semilla ${n}: el reloj`);
      }
      assert.ok(dados > 200 * SEMILLAS, `solo ${dados} pasos: no se ha comparado nada`);
    });
  });
  it('no gasta más que el worklet', { skip: !GASTO }, async () => {
    const banco = compilar({ sabotaje: ['sequencer.h', 'if (parado) return;', 'return;'] }), normal = compilar(), fs = 48000;   // el banco: lo mismo, sin hacer nada
    const cuad = [llena(960, fs, i => (i < 480 ? 1.25 : 0))];
    const grabado = [memoria(VARIADA), ...[0, 1, 2, 3].map(n => tecla(n, 5))].map(mensaje => ({ b: 0, mensaje })), cuenta = { b: 0, enchufa: [0, 0] };
    const giran = Array.from({ length: 3750 }, (_, b) => (b % 10 < 6 ? nivel(b % 10, b % 97 / 10) : tecla(b % 10 - 6, b % 89 / 10 - 4))).map((mensaje, b) => ({ b, mensaje }));
    for (const [que, gestos] of [['suelto', []], ['las diez sonando, a 50 Hz', [...grabado, cuenta]], ['y sus diez mandos girando sin parar', [...grabado, cuenta, ...giran]], ['contando a 50 Hz', [{ b: 0, enchufa: [0, 0] }]], ['con las cinco entradas', [0, 1, 2, 3, 4].map(k => ({ b: 0, enchufa: [0, k] }))], ['dormido', [{ b: 0, mensaje: dormir(true) }]]]) {
      const caso = { fs, bloques: 3750, opciones, señales: [cuad], gestos: [{ b: 0, mensaje: mando(8) }, { b: 0, mensaje: boton('runForward') }, ...gestos] };
      const g = await gasto(normal, MODULO, caso), nada = (await gasto(banco, MODULO, caso)).motor.mediana;
      console.log(que, JSON.stringify(g), 'el banco', nada);
      if (que !== 'dormido') assert.ok(g.motor.mediana - nada <= g.worklet.mediana, que);
    }
  });
});
