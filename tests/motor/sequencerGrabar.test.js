// Grabar con el secuenciador del motor en C++ (motor/sequencer.h), contra los planos D100-23 C1 y W1 y el Handbook, a 48.000 y a 44.100. El reloj, el
// transporte y las salidas, en sequencer.test.js. Las pasadas largas: SEMILLAS=50 ASAN=1 GASTO=1 node --test tests/motor/sequencerGrabar.test.js
import { before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { clasesDe } from '../mocks/motorDeAudio.js';
import { alAzar, azar, compilar, enC, enJs, FRECUENCIAS, gasto, llena, salta } from './modulo.comparar.mjs';

const { SEMILLAS = 3, ASAN, GASTO } = process.env;

// Las cifras, escritas aquí y no leídas del código. De dónde sale cada una: module_research/sequencer/comprobacion_2026-12.md
const V = 4, N = 128;                               // V por unidad; muestras por bloque
const PASOS = 1024, OCTETOS = 8;                    // MT, C1: 8K, a 8 octetos por paso: A a F, las cuatro llaves en el séptimo y uno sin usar
const TOPE = 7, ESCALONES = 256, ESCALON = TOPE / (ESCALONES - 1);   // V. HB 81, MT: de 0 a 7, sin negativos; C1: ocho bits. Lo que se pasa, al tope: decisión nuestra por arriba
const UMBRAL = 0.6;                                 // V. MT, para las entradas de mando. Que la de Key se mida con esto, y no con el voltio de HB 82, es decisión nuestra
const TIEMBLA = 0.2;                                // escalones, a cada lado. HB 83 dice que una nota sostenida puede bailar; cuánto no consta: decisión nuestra
const [RELOJ, RESET, FORWARD, REVERSE, STOP, ACE, BDF, KEY] = [0, 1, 2, 3, 4, 5, 6, 7];   // columnas 51 a 55, y 60, 61 y 62 (W1): A·C·E, B·D·F y Key
// Qué graba cada palanca: el rótulo del panel, W1 y C1. Que la primera grabe también B es C1 y el rótulo «A/B»; en W1 y en HB 83, solo A: decisión nuestra
const PALANCAS = { abKey1: ['A', 'B', 'K1'], b: ['B'], cdKey2: ['C', 'K2'], d: ['D'], efKey3: ['E', 'K3'], f: ['F'], key4: ['K4'] }, TODAS = Object.keys(PALANCAS);
const DE = { A: ACE, C: ACE, E: ACE, B: BDF, D: BDF, F: BDF };                            // HB 81, MT: dos entradas para las seis. Y las cuatro llaves, de la misma
const PISTA = { A: 2, B: 3, C: 5, D: 6, E: 8, F: 9 }, LLAVE = { K1: 4, K2: 7, K3: 10, K4: 11 };   // por dónde suena cada una

const opciones = { clockMinFreq: 0.1, clockMaxFreq: 50, extClockThreshold: 1, extClockLowThreshold: 0.5, extClockBlankingTime: 0.0005, analogVoltageRange: 7, adcNoise: 0, keyOnVoltage: 5, keyThreshold: 0.6, outputUnityDial: 9, clockRateKnobVoltage: -12 };
const boton = (value) => ({ type: 'button', value }), palanca = (cual, value = true) => ({ type: 'setSwitch', switch: cual, value }), dormir = (value) => ({ type: 'setDormant', value });
const colocar = (paso, transporte = 0, salida = 0) => ({ type: 'setPapel', papel: 'solo', marcha: { paso, transporte, desborde: false, salida, vista: 0 } });
const memoria = (octeto, pasos = PASOS, paso = 0) => ({ type: 'setMemoria', paso, datos: Uint8Array.from({ length: pasos * OCTETOS }, (_, i) => octeto((i >> 3) + paso, i & 7)), tanda: 1 });
/** Lo que había: cada octeto, distinto, y el que no se usa también */
const HABIA = (p, n) => (n < 6 ? (p * 37 + n * 61 + 9) & 255 : n === 6 ? (p * 5 + 2) & 15 : 0x5A);
const octeto = (v) => Math.min(255, Math.max(0, Math.round(v / ESCALON)));
/** Los ocho de un paso, grabado con esas palancas y esos voltios en las tres entradas */
const grabado = (antes, palancas, { [ACE]: ace = 0, [BDF]: bdf = 0, [KEY]: key = 0 }) => {
  const o = [...antes];
  for (const q of palancas.flatMap(p => PALANCAS[p])) {
    if (q[0] === 'K') { const bit = 1 << (q[1] - 1); o[6] = key > UMBRAL ? o[6] | bit : o[6] & ~bit; }
    else o['ABCDEF'.indexOf(q)] = octeto(DE[q] === ACE ? ace : bdf);
  }
  return o;
};
const habia = (p) => Array.from({ length: OCTETOS }, (_, n) => HABIA(p, n));

const CANALES = 13, MODULO = { nombre: 'sequencer', fichero: 'src/assets/js/worklets/sequencer.worklet.js', entradas: 8, salidas: [CANALES], mezcla: { canales: 1, explicita: true }, variantes: [opciones] };
const entero = (a, n) => Math.floor(a() * n);
const AZAR = { ...MODULO, admite: Object.fromEntries([ACE, BDF, KEY].map(k => [k, [-1.5, 2.5]])), mensajes: [
  ...[0, 1, 2, 3, 4].map(() => (a) => palanca(TODAS[entero(a, 7)], a() < 0.6)), ...['runForward', 'runForward', 'runReverse', 'stepForward', 'stepReverse', 'stepForward', 'resetSequence'].map(b => () => boton(b)),
  (a) => boton(['testOP', 'masterReset', 'masterReset', 'stop'][entero(a, 4)]), (a) => dormir(a() < 0.4), (a) => ({ type: 'setRunClock', value: a() < 0.8 }), (a) => colocar(entero(a, PASOS), entero(a, 3)),
  (a) => { const d = entero(a, 256); return memoria((p, n) => HABIA(p + d, n), 16, 16 * entero(a, 4)); }] };
// La memoria no sale por ningún sitio: la prueba la hace desfilar por el canal 1, que está vacío, ocho mil octetos cada 64 bloques; y el contador, por el 0
const FIN = 'for (Pulso& p : pulso) p.mira', DESFILA = `for (int i = 0; i < N; i++) sale[0].c[1][i] = memoria[(r.trama + i) % (PASOS * OCTETOS)]; ${FIN}`, VUELTA = PASOS * OCTETOS / N;
const SONDA = ['sequencer.h', FIN, DESFILA, 'sequencer.h', '/*sonda*/', 'for (int i = de; i < a; i++) sale[0].c[0][i] = (float)contador;'];
// Y el mismo motor, leyendo las entradas cuando las lee la web: un paso del reloj, lo último de su bloque; un botón, lo último del de antes
const COMO_LA_WEB = [...SONDA, 'sequencer.h', 'double entraEn(int k, int i) const {', 'double antes_[3] = {}; bool boton_ = false; double entraEn(int k, int i) const { if (boton_) return antes_[k - 5]; i = N - 1;',
  'sequencer.h', 'if (apuntados) grabarApuntados();', 'boton_ = true; if (apuntados) grabarApuntados(); boton_ = false; for (int k = 0; k < 3; k++) antes_[k] = entraEn(5 + k, 0);'];

const canal = (sale, k) => { const x = new Float32Array(sale.length / CANALES); for (let b = 0; b * N < x.length; b++) x.set(sale.subarray((b * CANALES + k) * N, (b * CANALES + k + 1) * N), b * N); return x; };
const cerca = (x, y, margen, que) => assert.ok(Math.abs(x - y) <= margen, `${que}: ${x}, y no ${y} ± ${margen}`);
/** El caso, y detrás todo suelto y parado, lo que tarda en desfilar la memoria */
const conFinal = (caso) => {
  const fin = caso.bloques, gestos = caso.gestos.filter(g => g.b < fin), puestas = new Map();
  for (const g of [...gestos].sort((x, y) => x.b - y.b)) { if (g.enchufa) puestas.set(String(g.enchufa), g.enchufa); if (g.suelta) puestas.delete(String(g.suelta)); }
  return { ...caso, bloques: fin + VUELTA, gestos: [...gestos, { b: fin, mensaje: boton('stop') }, ...[...puestas.values()].map(suelta => ({ b: fin, suelta }))] };
};
/** Lo grabado al final, octeto a octeto */
const queda = (sale) => { const x = canal(sale, 1), m = new Uint8Array(PASOS * OCTETOS); for (let i = x.length - m.length; i < x.length; i++) m[i % m.length] = x[i]; return m; };
/** La web, que enseñe también su memoria por el canal 1. Da cómo quitárselo, que cuesta cuatro veces lo que ella */
async function webEnsena() {
  const Clase = (await clasesDe(path.resolve(import.meta.dirname, '../..', MODULO.fichero))).sequencer, suyo = Clase.prototype.process;
  Clase.prototype.process = function (entran, salen, q) {
    const r = suyo.call(this, entran, salen, q);
    for (let i = 0; i < N; i++) salen[0][1][i] = this._eventMemory[(globalThis.currentFrame + i) % (PASOS * OCTETOS)];
    return r;
  };
  return () => { Clase.prototype.process = suyo; };
}

describe('grabar con el secuenciador en C++', { skip: salta }, () => {
  let normal, conSonda, comoLaWeb, sinEnsenar;
  before(async () => { normal = compilar({ asan: !!ASAN }); conSonda = compilar({ asan: !!ASAN, sabotaje: SONDA }); comoLaWeb = compilar({ asan: !!ASAN, sabotaje: COMO_LA_WEB }); sinEnsenar = await webEnsena(); });
  it('una palanca que no existe da error, y no se calla; las siete, puestas y quitadas, pasan', () => {
    const di = (mensaje) => enC(normal, MODULO, { fs: 48000, bloques: 1, opciones, señales: [], gestos: [{ b: 0, mensaje }] });
    for (const m of [palanca('a'), palanca('key1'), palanca('z', false), { type: 'setSwitch', value: true }]) assert.throws(() => di(m), /no entiende el mensaje/, JSON.stringify(m));
    for (const p of TODAS) { di(palanca(p)); di(palanca(p, false)); }
  });

  for (const fs of FRECUENCIAS) describe(`a ${fs}`, () => {
    /**
     * `pines`: { columna: señal en V }; `hace`: [[bloque, mensaje]…]. Antes de nada hay grabado HABIA. Da { m: la memoria al final, paso(p), sale, c(canal) en V }.
     */
    const graba = ({ pines = {}, hace = [], bloques = Math.ceil(Object.values(pines)[0]?.length / N) || 8, con = conSonda, gestos = [], opciones: mas, semilla }) => {
      const caso = conFinal({ fs, bloques, semilla, opciones: { ...opciones, ...mas }, señales: Object.values(pines).map(x => [Float32Array.from(x, v => v / V)]),
        gestos: [{ b: 0, mensaje: memoria(HABIA) }, ...Object.keys(pines).map((k, i) => ({ b: 0, enchufa: [i, +k] })), ...hace.map(([b, mensaje]) => ({ b, mensaje })), ...gestos] });
      const { sale } = enC(con, MODULO, caso), m = queda(sale);
      return { caso, sale, m, paso: (p) => [...m.subarray(p * OCTETOS, (p + 1) * OCTETOS)], c: (k) => canal(sale, k).map(x => x * V) };
    };
    const CADA = 200;   // muestras entre pulsos: cada uno cae en otro sitio del bloque
    const largo = (pulsos) => Math.ceil((pulsos + 1) * CADA / N) * N, señal = (pulsos, f) => llena(largo(pulsos), fs, f);
    /** El pulso n, de 1 a `pulsos`, sube en la muestra n·CADA */
    const reloj = (pulsos) => señal(pulsos, i => (i >= CADA && i < (pulsos + 1) * CADA && i % CADA < 60 ? 5 : 0));
    /** f(n) volts alrededor del pulso n */
    const escalera = (pulsos, f) => señal(pulsos, i => f(Math.floor((i + CADA / 2) / CADA)));
    const andando = [0, boton('runForward')], puestas = (cuales = TODAS) => cuales.map(p => [0, palanca(p)]);
    /** Todo lo grabado: lo que había, menos los pasos de `toca` */
    const quedan = (r, toca, que) => { for (let p = 0; p < PASOS; p++) assert.deepEqual(r.paso(p), toca[p] ?? habia(p), `${que}: el paso ${p}`); };

    it('cada palanca, sus pistas y sus llaves, y de su entrada; las demás, ni tocarlas, ni los otros pasos', () => {
      for (const cuales of [...TODAS.map(p => [p]), ['abKey1', 'f'], ['cdKey2', 'd', 'key4'], TODAS, []]) for (const key of [5, 0]) {
        const v = { [ACE]: 3, [BDF]: 4.5, [KEY]: key }, r = graba({ pines: { [RELOJ]: reloj(2), ...Object.fromEntries(Object.entries(v).map(([k, x]) => [k, señal(2, () => x)])) }, hace: [...puestas(cuales), andando] });
        quedan(r, { 1: grabado(habia(1), cuales, v), 2: grabado(habia(2), cuales, v) }, `${cuales.join('+') || 'ninguna'}, con Key a ${key} V`);
      }
      assert.deepEqual(grabado(habia(1), ['abKey1'], { [ACE]: 7, [BDF]: 3.5, [KEY]: 5 }), [255, 128, ...habia(1).slice(2, 6), habia(1)[6] | 1, 0x5A], 'la cuenta de la prueba');
    });
    it('quitar una palanca deja de grabar en ese momento, y ponerla, empieza', () => {
      const r = graba({ pines: { [RELOJ]: reloj(20), [ACE]: señal(20, () => 7), [BDF]: señal(20, () => 7) }, hace: [andando, [10, palanca('cdKey2')], [20, palanca('cdKey2', false)], [20, palanca('f')]] });
      quedan(r, Object.fromEntries(Array.from({ length: 20 }, (_, i) => i + 1).map(p => [p, grabado(habia(p), p * CADA < 10 * N ? [] : p * CADA < 20 * N ? ['cdKey2'] : ['f'], { [ACE]: 7, [BDF]: 7 })])), 'a medias');
    });
    it('de 0 a 7 V en 256 escalones de 27 mV: todos, al más cercano; por debajo de 0 es 0, y por encima de 7, el tope', () => {
      for (const se of [-0.49, 0, 0.49]) {
        const r = graba({ pines: { [RELOJ]: reloj(256), [ACE]: escalera(256, n => (n - 1 + se) * 7 / 255), [BDF]: escalera(256, n => (256 - n + se) * 7 / 255) }, hace: [...puestas(), andando] });
        for (let n = 1; n <= 256; n++) assert.deepEqual(r.paso(n).slice(0, 6), [n - 1, 256 - n, n - 1, 256 - n, n - 1, 256 - n], `el escalón ${n - 1}, ${se} de escalón más allá`);
      }
      const voltios = [-1e9, -12, -5, -0.001, 0, 7, 7.001, 8, 12, 1e9], r = graba({ pines: { [RELOJ]: reloj(10), [ACE]: escalera(10, n => voltios[n - 1] ?? 0) }, hace: [...puestas(), andando] });
      voltios.forEach((v, i) => assert.equal(r.paso(i + 1)[0], v <= 0 ? 0 : 255, `${v} V`));
    });
    it('una tecla es más de 0,6 V, y se graba sí o no, sin tamaño', () => {
      const voltios = [-5, 0, 0.3, 0.59, 0.61, 1, 5, 12], r = graba({ pines: { [RELOJ]: reloj(8), [KEY]: escalera(8, n => voltios[n - 1] ?? 0) }, hace: [...puestas(), andando] });
      voltios.forEach((v, i) => assert.equal(r.paso(i + 1)[6], v > 0.6 ? 15 : 0, `${v} V`));
    });
    it('se graba lo que hay en la muestra del pulso, caiga donde caiga en el bloque, y en el paso al que se llega; y desde esa muestra sale ya lo nuevo (HB 81 y 82)', () => {
      for (const a of [256, 257, 300, 383, 384]) for (const tarde of [0, 1]) {   // la tensión y la tecla saltan a la vez que el pulso, o una muestra después
        const x = (v0, v1, desde = a) => llena(5 * N, fs, i => (i >= desde ? v1 : v0)), v = tarde ? { [ACE]: 2, [BDF]: 6, [KEY]: 0 } : { [ACE]: 5, [BDF]: 1, [KEY]: 5 };
        const caso = { pines: { [RELOJ]: x(0, 5), [ACE]: x(2, 5, a + tarde), [BDF]: x(6, 1, a + tarde), [KEY]: x(0, 5, a + tarde) }, hace: [...puestas(), andando, ...[1, 2, 3, 4].map(n => [0, { type: 'setKnob', knob: `key${n}`, value: 5 }])] }, r = graba(caso), toca = grabado(habia(1), TODAS, v);
        quedan(r, { 1: toca }, `en la muestra ${a}, ${tarde} tarde`);
        const suena = graba({ ...caso, con: normal });   // sin la sonda
        for (const [q, k] of Object.entries({ ...PISTA, ...LLAVE })) {
          const c = suena.c(k), es = q[0] === 'K' ? (toca[6] >> (q[1] - 1) & 1) * 5 : toca['ABCDEF'.indexOf(q)] * ESCALON;
          assert.equal(c[a - 1], 0, `${q}, antes`); for (let i = a; i < 5 * N; i++) cerca(c[i], es, 1e-5, `${q}, en la muestra ${i}, con el pulso en la ${a} (V)`);
        }
      }
    });
    it('lo que se graba vuelve a sonar, a menos de medio escalón; y mientras, las otras pistas también suenan', () => {
      const dado = azar(8), nota = Array.from({ length: 41 }, () => 7 * dado()), pines = { [RELOJ]: reloj(80), [ACE]: escalera(80, n => nota[n] ?? 3) };
      const r = graba({ con: normal, pines, hace: [[0, palanca('cdKey2')], andando, [Math.ceil(40.5 * CADA / N), palanca('cdKey2', false)], [Math.ceil(40.5 * CADA / N), colocar(0, 1)]] }), c = r.c(PISTA.C), a = r.c(PISTA.A);
      for (let n = 1; n <= 39; n++) { const i = n * CADA + 90, otra = (n + 40) * CADA + 90; cerca(c[i], nota[n], ESCALON / 2 + 1e-5, `la nota ${n}, al grabarla (V)`); cerca(c[otra], nota[n], ESCALON / 2 + 1e-5, `la nota ${n}, al volver (V)`); cerca(a[i], HABIA(n, 0) * ESCALON, 1e-5, `la pista A en el paso ${n} (V)`); }
    });
    it('sin nada en la entrada se graba 0, o sea, borra; también recién quitado el pin (se deduce de HB 82)', () => {
      const r = graba({ pines: { [RELOJ]: reloj(20), [ACE]: señal(20, () => 5), [BDF]: señal(20, () => 5), [KEY]: señal(20, () => 5) }, hace: [...puestas(), andando], gestos: [1, 2, 3].map(n => ({ b: 15, suelta: [n, 4 + n] })) });
      for (let p = 1; p <= 20; p++) assert.deepEqual(r.paso(p), p * CADA < 15 * N ? [182, 182, 182, 182, 182, 182, 15, 0x5A] : [0, 0, 0, 0, 0, 0, 0, 0x5A], `el paso ${p}`);
      quedan(graba({ pines: { [RELOJ]: reloj(3) }, hace: [[0, palanca('d')], andando] }), Object.fromEntries([1, 2, 3].map(p => [p, habia(p).with(3, 0)])), 'solo D, sin pin');
    });
    it('con «ofof» no se regraba el último paso, ni por arriba ni por abajo, hasta cambiar de sentido o Reset (HB 82)', () => {
      const v = (n) => n * 0.5, es = (p, n) => grabado(habia(p), TODAS, { [ACE]: v(n) }), pines = { [RELOJ]: reloj(12), [ACE]: escalera(12, v) }, tras = (n) => Math.ceil((n * CADA + 1) / N);
      quedan(graba({ pines, hace: [...puestas(), [0, colocar(1020, 1)]] }), { 1021: es(1021, 1), 1022: es(1022, 2), 1023: es(1023, 3) }, 'hacia delante');
      quedan(graba({ pines, hace: [...puestas(), [0, colocar(3, 2)]] }), { 2: es(2, 1), 1: es(1, 2), 0: es(0, 3) }, 'hacia atrás, que sí llega a grabar el 0');
      quedan(graba({ pines, hace: [...puestas(), [0, colocar(1021, 1)], [tras(7), boton('runReverse')]] }), { 1022: es(1022, 8), 1023: es(1023, 2), ...Object.fromEntries([9, 10, 11, 12].map(n => [1030 - n, es(1030 - n, n)])) }, 'y de vuelta');
      quedan(graba({ pines, hace: [...puestas(), [0, colocar(1021, 1)], [tras(7), boton('resetSequence')]] }), { 1022: es(1022, 1), 1023: es(1023, 2), ...Object.fromEntries([8, 9, 10, 11, 12].map(n => [n - 7, es(n - 7, n)])) }, 'y Reset, sin pararse: el 0 no se graba');
      quedan(graba({ bloques: 12, pines: { [ACE]: llena(12 * N, fs, i => 0.5 * Math.floor(i / N)) }, hace: [...puestas(), [0, colocar(1022)], ...[2, 3, 4, 5].map(b => [b, boton('stepForward')]), ...[6].map(b => [b, boton('stepReverse')])] }), { 1023: es(1023, 2), 1022: es(1022, 6) }, 'a pasos, igual');
    });
    it('encima de lo grabado, hacia delante, hacia atrás y en marcha; ni Reset, ni parar, ni Test O/P, ni el reloj parado graban nada', () => {
      const pulsos = 30, v = (n) => n * 7 / 30, tras = (n) => Math.ceil((n * CADA + 1) / N), es = (p, n) => grabado(habia(p), TODAS, { [ACE]: v(n) });
      const r = graba({ pines: { [RELOJ]: reloj(pulsos), [ACE]: escalera(pulsos, v) }, hace: [...puestas(), [0, colocar(100, 1)], [tras(6), boton('runReverse')], [tras(10), boton('stop')], [tras(13), boton('runForward')], [tras(15), { type: 'setRunClock', value: false }], [tras(18), { type: 'setRunClock', value: true }], [tras(20), boton('testOP')], [tras(23), boton('masterReset')], [tras(25), colocar(300, 1)]] });
      const toca = {}; let p = 100;
      for (let n = 1; n <= 6; n++) toca[++p] = es(p, n);
      for (let n = 7; n <= 10; n++) toca[--p] = es(p, n);
      for (let n = 14; n <= 15; n++) toca[++p] = es(p, n);
      // Stop Clock deja la entrada a 12 V: si en ese momento está baja, da un último paso en la primera muestra del bloque
      toca[++p] = grabado(habia(p), TODAS, { [ACE]: escalera(pulsos, v)[tras(15) * N] });
      for (let n = 19; n <= 20; n++) toca[++p] = es(p, n);
      p = 300; for (let n = 26; n <= 30; n++) toca[++p] = es(p, n);
      quedan(r, toca, 'de un lado a otro');
    });
    it('a pasos, con el reloj parado: graba lo que hay al empezar el bloque en que llega el botón, no lo de antes; los que lleguen juntos, lo mismo', () => {
      const v = (b) => 0.4 * b, pines = { [ACE]: llena(16 * N, fs, i => v(Math.floor(i / N)) + (i % N ? 0.2 : 0)), [KEY]: llena(16 * N, fs, i => (Math.floor(i / N) % 2 ? 5 : 0)) }, es = (p, b, cuales = TODAS) => grabado(habia(p), cuales, { [ACE]: v(b), [KEY]: b % 2 ? 5 : 0 });
      const mas = boton('stepForward'), menos = boton('stepReverse'), caso = { pines, hace: [...puestas(), [2, mas], [5, mas], [5, mas], [8, mas], [11, menos], [12, menos]] }, r = graba(caso);
      quedan(r, { 1: es(1, 2), 2: es(2, 12), 3: es(3, 11), 4: es(4, 8) }, 'adelante y atrás');
      const c = graba({ ...caso, con: normal }).c(PISTA.A); for (const [b, es_] of [[2, 2], [5, 5], [8, 8], [11, 11], [12, 12]]) for (let i = b * N; i < (b + 1) * N; i++) cerca(c[i], octeto(v(es_)) * ESCALON, 1e-5, `suena desde la primera muestra del bloque ${b} (V)`);
      // La palanca que vale es la de cuando se pulsa, aunque todo llegue a la vez
      quedan(graba({ pines, hace: [[3, mas], [3, palanca('abKey1')], [3, mas], [3, palanca('abKey1', false)], [3, palanca('f')], [3, mas], [3, palanca('f', false)], [3, mas]] }), { 2: es(2, 3, ['abKey1']), 3: es(3, 3, ['f']) }, 'por orden');
      quedan(graba({ pines, hace: [...puestas(), ...Array.from({ length: 1100 }, () => [3, mas])] }), Object.fromEntries(Array.from({ length: 1023 }, (_, i) => [i + 1, es(i + 1, 3)])), 'mil de golpe');
    });
    it('a la vez que llega memoria de la ventana: manda lo último que pasa, y lo que no se pisa se queda', () => {
      const otra = (p, n) => HABIA(p + 77, n), suyo = (p) => Array.from({ length: 8 }, (_, n) => otra(p, n)), mas = boton('stepForward'), pines = { [ACE]: llena(8 * N, fs, () => 7) }, es = (antes) => grabado(antes, ['cdKey2'], { [ACE]: 7 }), c = [0, palanca('cdKey2')];
      quedan(graba({ pines, hace: [c, [3, mas], [3, mas], [3, memoria(otra, 1, 2)]] }), { 1: es(habia(1)), 2: suyo(2) }, 'se graba y luego llega');
      quedan(graba({ pines, hace: [c, [3, memoria(otra, 2, 1)], [3, mas]] }), { 1: es(suyo(1)), 2: suyo(2) }, 'llega y luego se graba');
      quedan(graba({ pines, hace: [c, [3, mas], [3, memoria(otra, 1, 1)], [3, boton('stepReverse')], [3, mas]] }), { 0: es(habia(0)), 1: es(suyo(1)) }, 'y otra vez encima');
      const r = graba({ pines: { [RELOJ]: reloj(40), [ACE]: señal(40, () => 7) }, hace: [c, andando, ...Array.from({ length: 60 }, (_, b) => [b, memoria(otra, 16, 16)])] }), toca = {};
      for (let p = 1; p < 41; p++) toca[p] = p >= 16 && p < 32 && p * CADA < 59 * N ? suyo(p) : es(p >= 16 && p < 32 ? suyo(p) : habia(p));
      quedan(r, toca, 'en marcha, llegando un trozo en cada bloque');
    });
    it('dormido graba igual que despierto', () => {
      const caso = { pines: { [RELOJ]: reloj(60), [ACE]: señal(60, i => 7 * ((i * 7) % 1000) / 1000), [KEY]: señal(60, i => (i % 700 < 350 ? 5 : 0)) }, hace: [...puestas(), andando, [60, boton('stepForward')]] }, a = graba(caso), b = graba({ ...caso, hace: [...caso.hace, [20, dormir(true)], [50, dormir(false)], [55, dormir(true)]] });
      assert.notDeepEqual(a.paso(30), habia(30)); assert.deepEqual(b.m, a.m);
    });

    it('el conversor tiembla 0,2 de escalón a cada lado, por igual: solo baila lo que cae cerca del borde (HB 83); A, C y E, la misma lectura', () => {
      const mil = 1000, opciones_ = { adcNoise: TIEMBLA }, suben = (se, semilla = 1, mas = opciones_) => {
        const r = graba({ semilla, opciones: mas, pines: { [RELOJ]: reloj(mil), [ACE]: señal(mil, () => (100 + se) * ESCALON), [BDF]: señal(mil, () => (50 + se) * ESCALON) }, hace: [...puestas(), andando] }), d = [[], []];
        for (let p = 1; p <= mil; p++) { const o = r.paso(p); assert.ok(o[0] === o[2] && o[0] === o[4] && o[1] === o[3] && o[1] === o[5], `el paso ${p}: ${o}`); d[0].push(o[0] - 100); d[1].push(o[1] - 50); }
        for (const x of d.flat()) assert.ok(x === 0 || x === 1, 'más de un escalón');
        return d;
      }, parte = (x) => x.reduce((a, b) => a + b) / mil;
      for (const se of [0, 0.25, 0.35, 0.4, 0.5, 0.6, 0.65, 0.75]) for (const x of suben(se)) cerca(parte(x), Math.min(1, Math.max(0, (se - 0.5 + TIEMBLA) / (2 * TIEMBLA))), 0.07, `a ${se} del escalón, los que suben`);   // mil tiradas: 0,07 son más de cuatro desviaciones
      const [a, b] = suben(0.5), juntos = a.filter((x, i) => x === b[i]).length / mil, seguidos = a.filter((x, i) => x === a[i + 1]).length / mil;
      cerca(juntos, 0.5, 0.07, 'las dos entradas, cada una por su lado'); cerca(seguidos, 0.5, 0.07, 'y cada paso, por el suyo');
      assert.deepEqual(suben(0.5)[0], a, 'con la misma semilla'); assert.notDeepEqual(suben(0.5, 2)[0], a, 'con otra');
      assert.equal(parte(suben(0.49, 1, { adcNoise: 0 })[0]), 0, 'sin temblor'); assert.equal(parte(suben(0.51, 1, { adcNoise: 0 })[0]), 1, 'sin temblor');
      const r = graba({ opciones: opciones_, pines: { [RELOJ]: reloj(mil), [ACE]: señal(mil, () => 0), [BDF]: señal(mil, () => 7) }, hace: [...puestas(), andando] });
      for (let p = 1; p <= mil; p++) assert.deepEqual(r.paso(p).slice(0, 2), [0, 255], 'en los extremos no se sale');
    });

    /** Un teclado: la altura y la pulsación saltan al empezar un bloque; el disparo, con ellas o, si había otra tecla, 20 ms después. Hasta 40 notas */
    const teclado = (semilla, ligado) => {
      const a = azar(semilla), largo_ = Math.ceil(7 * fs / N) * N, [altura, pulsacion, disparo] = [0, 1, 2].map(() => new Float32Array(largo_)), notas = [], hueco = Math.round(0.02 * fs);
      for (let b = 5, n = 0; n < 40; n++) {
        const dura = 16 + entero(a, 30), fin = Math.min(largo_, (b + dura) * N), nota = { altura: Math.round(60 * a()) / 12, pulsacion: 5 * a(), sube: b * N + (ligado && n ? hueco : 0) };
        altura.fill(nota.altura, b * N); pulsacion.fill(nota.pulsacion, b * N); disparo.fill(5, nota.sube, ligado ? fin : fin - 4 * N); notas.push(nota); b += dura;
      }
      return { altura, pulsacion, disparo, notas };
    };
    it('tocando un teclado que da él mismo los pulsos, cada nota cae en su paso, con su tecla; y en la web, en el mismo', async () => {
      for (const ligado of [false, true]) {
        const t = teclado(3, ligado), r = graba({ pines: { [RELOJ]: t.disparo, [ACE]: t.altura, [BDF]: t.pulsacion, [KEY]: t.disparo }, hace: [...puestas(), andando] });
        quedan(r, Object.fromEntries(t.notas.map((n, i) => [i + 1, grabado(habia(i + 1), TODAS, { [ACE]: n.altura, [BDF]: n.pulsacion, [KEY]: 5 })])), ligado ? 'ligado' : 'suelto');
        assert.deepEqual(queda((await enJs(MODULO, r.caso)).sale), r.m, 'la web');
      }
    });
    it('y con el reloj por su cuenta: cada paso, lo que había en su muestra, con las palancas de ese momento; en la web, con las teclas entre dos bloques, lo mismo', async (t) => {
      let otros = 0, pasos = 0;
      for (let n = 1; n <= SEMILLAS; n++) for (const ligado of [false, true]) {
        const a = azar(n * 97), T = teclado(n, ligado), x = new Float32Array(T.altura.length), cae = [], puesta = new Set(), hace = [andando];
        for (let i = 150; i < x.length - 100 && cae.length < 1000; i += 130 + entero(a, 2500)) { x.fill(5, i, i + 50); cae.push(i); }
        const cambios = Array.from({ length: 60 }, () => [entero(a, x.length / N), TODAS[entero(a, 7)], a() < 0.6]).sort((p, q) => p[0] - q[0]); for (const [b, p, v] of cambios) hace.push([b, palanca(p, v)]);
        const r = graba({ pines: { [RELOJ]: x, [ACE]: T.altura, [BDF]: T.pulsacion, [KEY]: T.disparo }, hace }), toca = {}; let va = 0;
        cae.forEach((i, k) => { for (; cambios[va]?.[0] <= Math.floor(i / N); va++) puesta[cambios[va][2] ? 'add' : 'delete'](cambios[va][1]); toca[k + 1] = grabado(habia(k + 1), [...puesta], { [ACE]: T.altura[i], [BDF]: T.pulsacion[i], [KEY]: T.disparo[i] }); });
        quedan(r, toca, `semilla ${n}`); pasos += cae.length;
        const web = queda((await enJs(MODULO, r.caso)).sale);
        // Ligado, el disparo sube a mitad de bloque: si el pulso cae un poco antes, en ese bloque, la web ya apunta la tecla; el motor, en el paso siguiente
        for (let p = 0; p < PASOS; p++) for (let o = 0; o < 8; o++) if (web[p * 8 + o] !== r.m[p * 8 + o]) { otros++; const i = cae[p - 1]; assert.ok(ligado && o === 6 && T.disparo[i] !== T.disparo[i | 127], `semilla ${n}, paso ${p}, octeto ${o}: la web ${web[p * 8 + o]}, y aquí ${r.m[p * 8 + o]}`); }
      }
      t.diagnostic(`${pasos} pasos; en ${otros}, la tecla cambiaba entre el pulso y el final de su bloque, y la web la apunta antes de tiempo`);
    });

    /** Todo al azar, con pulsos a destiempo; y al final, lo que quedó grabado */
    const casoAlAzar = (que, n, segundos) => {
      const caso = alAzar(que, n, fs, segundos), a = azar(n * 131), x = new Float32Array(caso.bloques * N);
      for (let i = 50; i < x.length; i += 80 + entero(a, 1500)) x.fill(1.25, i, i + 40);
      for (let b = 0; b < caso.bloques; b += entero(a, 12)) caso.gestos.push({ b, mensaje: que.mensajes[entero(a, que.mensajes.length)](a) });   // alAzar manda uno por segundo: aquí, treinta
      caso.señales.push([x]); caso.gestos.unshift({ b: 0, mensaje: memoria(HABIA) }, { b: 0, mensaje: boton('runForward') }, { b: 0, enchufa: [caso.señales.length - 1, RELOJ] });
      return conFinal(caso);
    };
    it('con las entradas rotas y todo al azar: nada se sale de su sitio, y después graba como nuevo', () => {
      const roto = [NaN, Infinity, -Infinity, 3e38, -3e38, 1e-40, 0, 1], dado = azar(3), rota = [llena(5000, fs, () => roto[dado() * 8 | 0])];
      for (let n = 1; n <= SEMILLAS; n++) {
        const caso = casoAlAzar(AZAR, n, SEMILLAS > 9 ? 10 : 2), fin = caso.bloques, k = caso.señales.length; caso.opciones = { ...opciones, adcNoise: TIEMBLA };
        const desde = Math.floor((fin - VUELTA) * 0.6), suelto = new Map(); for (const g of [...caso.gestos].filter(g => g.b <= desde).sort((x, y) => x.b - y.b)) { if (g.enchufa?.[1] >= ACE) suelto.set(g.enchufa[1], g.enchufa); if (g.suelta) suelto.delete(g.suelta[1]); }
        caso.gestos = caso.gestos.filter(g => g.b <= desde || g.b >= fin - VUELTA || g.mensaje).filter(g => !(g.b >= fin - VUELTA && g.suelta?.[1] >= ACE));
        caso.gestos.push(...[...suelto.values()].map(suelta => ({ b: desde + 1, suelta })), ...[ACE, BDF, KEY].flatMap(c => [{ b: desde + 1, enchufa: [k, c] }, { b: fin - VUELTA, suelta: [k, c] }]),
          ...[...TODAS.map(p => palanca(p)), dormir(false), boton('masterReset'), boton('stepForward')].map(mensaje => ({ b: fin, mensaje })), { b: fin, enchufa: [k + 1, ACE] }, { b: fin, enchufa: [k + 1, KEY] });
        const { sale } = enC(conSonda, MODULO, { ...caso, bloques: fin + VUELTA, señales: [...caso.señales, rota, [new Float32Array(1).fill(1)]] }), m = queda(sale);
        for (let p = 0; p < PASOS; p++) assert.ok(m[p * 8 + 6] < 16 && m[p * 8 + 7] === 0x5A, `semilla ${n}, paso ${p}: ${m.subarray(p * 8, p * 8 + 8)}`);
        for (let i = 0; i < sale.length; i++) if (!(Number.isFinite(sale[i]))) assert.fail(`semilla ${n}: ${sale[i]}`);
        assert.deepEqual([...m.subarray(8, 16)], [146, 0, 146, 0, 146, 0, 15, 0x5A], `semilla ${n}: y luego`);
      }
      const r = graba({ pines: { [RELOJ]: reloj(8), [ACE]: escalera(8, n => roto[n - 1] ?? 0), [KEY]: escalera(8, n => roto[n - 1] ?? 0) }, hace: [...puestas(), andando], opciones: { adcNoise: TIEMBLA } });
      roto.forEach((v, i) => assert.deepEqual(r.paso(i + 1), [v >= 7 ? 255 : v === 1 ? r.paso(i + 1)[0] : 0, 0, v >= 7 ? 255 : v === 1 ? r.paso(i + 1)[0] : 0, 0, v >= 7 ? 255 : v === 1 ? r.paso(i + 1)[0] : 0, 0, v >= 0.6 ? 15 : 0, 0x5A], `${v} V: lo que no es un número, 0`));
    });
    it('contra la web, de aviso: la memoria, octeto a octeto, en todo momento; lo que no coincide es cuándo mira cada una las entradas', async (t) => {
      for (let n = 1; n <= SEMILLAS; n++) {
        const caso = casoAlAzar(AZAR, n, SEMILLAS > 9 ? 10 : 4), js = (await enJs(MODULO, caso)).sale, [suyo, mio, igual] = [js, enC(conSonda, MODULO, caso).sale, enC(comoLaWeb, MODULO, caso).sale].map(s => canal(s, 1));
        let mal = 0; for (let i = 0; i < suyo.length; i++) mal += suyo[i] !== igual[i];
        const a = queda(js), b = new Uint8Array(mio.slice(-8192)), c = new Uint8Array(suyo.slice(-8192)); let distintos = 0, peor = 0, grabados = 0;
        for (let i = 0; i < 8192; i++) { grabados += a[i] !== HABIA(i >> 3, i & 7); if (b[i] !== c[i]) { distintos++; if (i % 8 < 6) peor = Math.max(peor, Math.abs(b[i] - c[i])); } }
        t.diagnostic(`semilla ${n}: ${grabados} octetos cambiados; distintos, ${distintos}, hasta ${(peor * ESCALON).toFixed(2)} V; mirando cuando mira la web, ${mal}`);
        assert.ok(grabados > 500, `semilla ${n}: no se ha grabado casi nada`); assert.equal(mal, 0, `semilla ${n}: queda algo que no es cuándo se mira`);
      }
    });
  });

  it('no gasta más que el worklet', { skip: !GASTO }, async () => {
    sinEnsenar();
    const limpio = compilar(), banco = compilar({ sabotaje: ['sequencer.h', 'if (parado) return;', 'return;'] }), fs = 48000, señales = [[llena(960, fs, i => (i < 480 ? 1.25 : 0))], [llena(7001, fs, i => i / 4000)]];
    for (const [que, cuales] of [['sin grabar', []], ['grabándolo todo', TODAS]]) {
      const caso = { fs, bloques: 3750, opciones: { ...opciones, adcNoise: TIEMBLA }, señales, gestos: [...cuales.map(p => palanca(p)), boton('runForward')].map(mensaje => ({ b: 0, mensaje })).concat([[0, RELOJ], [1, ACE], [1, BDF], [0, KEY]].map(enchufa => ({ b: 0, enchufa }))) };
      const g = await gasto(limpio, MODULO, caso), nada = (await gasto(banco, MODULO, caso)).motor;
      console.log(`${que}, a 50 Hz`, JSON.stringify(g), 'el banco', JSON.stringify(nada));
      assert.ok(g.motor.mediana - nada.mediana <= g.worklet.mediana, que); assert.ok(g.motor.peor - nada.mediana <= g.worklet.peor, `${que}, el bloque más caro`);
    }
  });
});
