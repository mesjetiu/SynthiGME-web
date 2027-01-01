// El secuenciador en el motor en C++ (motor/sequencer.h), primera parte: el reloj, el transporte y el contador, contra los planos D100-23 C1 y W1 y el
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
const [PARADO, ADELANTE, ATRAS] = [0, 1, 2];
const [RELOJ, RESET, FORWARD, REVERSE, STOP] = [0, 1, 2, 3, 4];   // las columnas 51 a 55

const opciones = { clockMinFreq: MIN, clockMaxFreq: MAX, extClockThreshold: SUBE, extClockLowThreshold: BAJA, extClockBlankingTime: REBOTE, analogVoltageRange: 7, adcNoise: 0, keyOnVoltage: ALTO, keyThreshold: 0.6, outputUnityDial: 9, clockRateKnobVoltage: MANDO };
const boton = (value) => ({ type: 'button', value }), mando = (value) => ({ type: 'setClockRate', value }), palanca = (value) => ({ type: 'setRunClock', value }), dormir = (value) => ({ type: 'setDormant', value });
const BOTONES = ['runForward', 'runForward', 'runForward', 'runReverse', 'stop', 'resetSequence', 'masterReset', 'stepForward', 'stepReverse'];
const MODULO = {
  nombre: 'sequencer', fichero: 'src/assets/js/worklets/sequencer.worklet.js', entradas: 8, salidas: [CANALES], mezcla: { canales: 1, explicita: true }, variantes: [opciones],
  admite: Object.fromEntries([0, 1, 2, 3, 4, 5, 7].map(k => [k, [-1, 2]])),
  mensajes: [(a) => boton(BOTONES[a() * BOTONES.length | 0]), (a) => boton(BOTONES[a() * BOTONES.length | 0]), (a) => mando(10 * a()), (a) => palanca(a() < 0.7), (a) => dormir(a() < 0.3)]
};
// Al azar del todo, entre Stop y los Reset casi no cuenta: aquí, sin quien lo pare
const CUENTA = { ...MODULO, admite: { 0: [-1, 2] }, mensajes: [() => boton('runForward'), () => boton('runReverse'), () => boton('stepForward'), (a) => mando(10 * a()), (a) => palanca(a() < 0.8), (a) => dormir(a() < 0.3)] };
// Lo que da el contador no sale todavía por ningún sitio (las pistas son de N12b): para verlo muestra a muestra, el programa de la prueba lo escribe en tres canales vacíos
const SONDA = ['sequencer.h', '/*sonda*/', 'for (int i = de; i < a; i++) { sale[0].c[2][i] = (float)contador; sale[0].c[3][i] = (float)marcha; sale[0].c[4][i] = desborde; }'];

const cerca = (x, y, margen, que) => assert.ok(Math.abs(x - y) <= margen, `${que}: ${x}, y no ${y} ± ${margen}`);
const canal = (sale, k) => { const x = new Float32Array(sale.length / CANALES); for (let b = 0; b * 128 < x.length; b++) x.set(sale.subarray((b * CANALES + k) * 128, (b * CANALES + k + 1) * 128), b * 128); return x; };
const ultimo = (x) => x[x.length - 1];
const subidas = (x) => { const d = []; for (let i = 1; i < x.length; i++) if (x[i] > 0.6 && x[i - 1] <= 0.6) d.push(i); return d; };
const cambios = (x) => { const d = []; for (let i = 1; i < x.length; i++) if (x[i] !== x[i - 1]) d.push(i); return d; };

describe('el reloj y el transporte del secuenciador en C++', { skip: salta }, () => {
  let programa, conSonda;
  before(() => { programa = compilar({ asan: !!ASAN }); conSonda = compilar({ asan: !!ASAN, sabotaje: SONDA }); });
  it('sin parámetros, como en la web', () => exigirFicha(programa, MODULO));
  it('lo que aún no está da error, y no se calla; lo que no cambia nada, pasa', () => {
    const di = (mensaje) => enC(programa, MODULO, { fs: 48000, bloques: 1, opciones, señales: [], gestos: [{ b: 0, mensaje }] });
    for (const m of [boton('testOP'), boton('otro'), { type: 'setSwitch', switch: 'b', value: true }, { type: 'setMemoria', paso: 0, datos: new Uint8Array([0, 0, 9, 0, 0, 0, 0, 0]), tanda: 1 }, { type: 'setPapel', papel: 'maestro' }, { type: 'setPapel', papel: 'solo', marcha: { paso: 3, transporte: 0, desborde: false, salida: 1, vista: 0 } }, { type: 'seguir' }, { type: 'nada' }])
      assert.throws(() => di(m), /no entiende el mensaje/, JSON.stringify(m));
    for (const m of [{ type: 'setSwitch', switch: 'b', value: false }, { type: 'setKnob', knob: 'voltageA', value: 3 }, { type: 'setMemoria', paso: 0, datos: new Uint8Array(8), tanda: 1 }, { type: 'setPapel', papel: 'solo' }, { type: 'setPapel', papel: 'solo', marcha: { paso: 0, transporte: 0, desborde: false, salida: 1, vista: 0 }, hora: undefined }]) di(m);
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
    it('sin la sonda, lo mismo: el reloj y su mando, y las doce salidas que faltan, a cero', () => {
      const caso = alAzar(MODULO, 2, fs, 2), a = enC(programa, MODULO, caso).sale, b = enC(conSonda, MODULO, caso).sale;
      for (let k = 0; k < CANALES; k++) if (k === CANAL.reloj || k === CANAL.mando) assert.deepEqual(canal(a, k), canal(b, k)); else assert.ok(canal(a, k).every(v => v === 0), `el canal ${k}`);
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
    for (const [que, gestos] of [['suelto', []], ['contando a 50 Hz', [{ b: 0, enchufa: [0, 0] }]], ['con las cinco entradas', [0, 1, 2, 3, 4].map(k => ({ b: 0, enchufa: [0, k] }))], ['dormido', [{ b: 0, mensaje: dormir(true) }]]]) {
      const caso = { fs, bloques: 3750, opciones, señales: [cuad], gestos: [{ b: 0, mensaje: mando(8) }, { b: 0, mensaje: boton('runForward') }, ...gestos] };
      const g = await gasto(normal, MODULO, caso), nada = (await gasto(banco, MODULO, caso)).motor.mediana;
      console.log(que, JSON.stringify(g), 'el banco', nada);
      if (que !== 'dormido') assert.ok(g.motor.mediana - nada <= g.worklet.mediana, que);
    }
  });
});
