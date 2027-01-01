// Lo que el secuenciador del motor en C++ (motor/sequencer.h) le cuenta a la ventana: qué, en qué orden y con qué forma. La tabla de abajo la cumplen la web y el
// motor. Y que la ventana lo entienda, que no se pierda nada grabado si la cola se llena, y todo al azar contra la web.
// Las pasadas largas: SEMILLAS=50 ASAN=1 GASTO=1 node --test tests/motor/sequencerAvisos.test.js
import { after, before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { alAzar, azar, compilar, enC, enJs, FRECUENCIAS, gasto, llena, salta } from './modulo.comparar.mjs';

const { SEMILLAS = 3, ASAN, GASTO } = process.env;
const V = 4, N = 128, PASOS = 1024, OCTETOS = 8, [RELOJ, RESET, FORWARD, REVERSE, STOP, ACE, BDF, KEY] = [0, 1, 2, 3, 4, 5, 6, 7];
const [PARADO, ADELANTE, ATRAS, PROBANDO] = [0, 1, 2, 3], [EL_PASO, CERO, A_TOPE] = [0, 1, 2], [NUMERO, OFOF, CALL] = [0, 1, 2];   // transporte, salida y vista
const TODAS = ['abKey1', 'b', 'cdKey2', 'd', 'efKey3', 'f', 'key4'];
const opciones = { clockMinFreq: 0.1, clockMaxFreq: 50, extClockThreshold: 1, extClockLowThreshold: 0.5, extClockBlankingTime: 0.0005, analogVoltageRange: 7, adcNoise: 0, keyOnVoltage: 5, keyThreshold: 0.6, outputUnityDial: 9, clockRateKnobVoltage: -12 };
const MODULO = { nombre: 'sequencer', fichero: 'src/assets/js/worklets/sequencer.worklet.js', entradas: 8, salidas: [13], mezcla: { canales: 1, explicita: true }, variantes: [opciones] };
const entero = (a, n) => Math.floor(a() * n);

// --- Lo que se le manda
const boton = (value) => ({ type: 'button', value }), palanca = (cual, value = true) => ({ type: 'setSwitch', switch: cual, value }), dormir = (value) => ({ type: 'setDormant', value });
const estado = (paso, transporte = PARADO, mas = {}) => ({ paso, transporte, desborde: false, salida: EL_PASO, vista: NUMERO, ...mas });
const colocar = (marcha) => ({ type: 'setPapel', papel: 'solo', marcha });
const HABIA = (p, n) => (n < 6 ? (p * 37 + n * 61 + 9) & 255 : n === 6 ? (p * 5 + 2) & 15 : 0x5A), habia = (p) => Array.from({ length: OCTETOS }, (_, n) => HABIA(p, n));
const memoria = (tanda = 1, pasos = PASOS, paso = 0, octeto = HABIA) => ({ type: 'setMemoria', paso, datos: Uint8Array.from({ length: pasos * OCTETOS }, (_, i) => octeto((i >> 3) + paso, i & 7)), tanda });

// --- Lo que cuenta
const tick = { type: 'tick' }, ofof = { type: 'overflow', value: true }, aCero = { type: 'reset', value: 0, text: '0000' }, probando = { type: 'testMode', value: true };
const contador = (value, text) => ({ type: 'counter', value, text }), marcha = (...x) => ({ type: 'marcha', ...estado(...x) });
const grabado = (paso, bytes, tanda = 1) => ({ type: 'grabado', paso, bytes, tanda });

/** n pulsos, uno cada 200 muestras desde la 200, y 0 hasta el final */
const pulsos = (n, bloques = 40) => llena(bloques * N, 48000, i => (i >= 200 && i < (n + 1) * 200 && i % 200 < 60 ? 5 / V : 0)), fijo = (v) => new Float32Array(1).fill(v / V);
const ENTRAN = { [ACE]: fijo(7), [BDF]: fijo(3.5), [KEY]: fijo(5) };   // 255, 128 y las llaves
const YA = [255, 128, 255, 128, 255, 128, 15, 0x5A], yaEs = (p, n) => YA[n];

/** [qué, desde qué marcha, { pines, hace: [[bloque, mensaje]…], salen, al abrir: lo que se manda antes de nada }]. Lo de antes del bloque 1 no se mira */
const CASOS = [
  ['un paso con el botón', estado(0), { hace: [[2, boton('stepForward')]], salen: [contador(1, '0001'), marcha(1)] }],
  ['y hacia atrás', estado(5), { hace: [[2, boton('stepReverse')]], salen: [contador(4, '0004'), marcha(4)] }],
  ['el visor, en hexadecimal y con cuatro cifras', estado(1021), { hace: [[2, boton('stepForward')], [3, boton('stepForward')]], salen: [contador(1022, '03fe'), marcha(1022), contador(1023, '03ff'), marcha(1023)] }],
  ['un pulso, en marcha', estado(9, ADELANTE), { pines: { [RELOJ]: pulsos(2) }, salen: [tick, contador(10, '000a'), marcha(10, ADELANTE), tick, contador(11, '000b'), marcha(11, ADELANTE)] }],
  ['un pulso, hacia atrás', estado(9, ATRAS), { pines: { [RELOJ]: pulsos(1) }, salen: [tick, contador(8, '0008'), marcha(8, ATRAS)] }],
  ['un pulso, parado: llega, y nada más', estado(9), { pines: { [RELOJ]: pulsos(2) }, salen: [tick, tick] }],
  ['echar a andar y parar, con los botones; otra vez lo mismo no se cuenta', estado(3), { hace: [[2, boton('runForward')], [3, boton('runForward')], [4, boton('runReverse')], [5, boton('stop')]], salen: [marcha(3, ADELANTE), marcha(3, ATRAS), marcha(3)] }],
  ['y por las entradas', estado(3), { pines: { [FORWARD]: pulsos(1) }, salen: [marcha(3, ADELANTE)] }], ['atrás', estado(3), { pines: { [REVERSE]: pulsos(1) }, salen: [marcha(3, ATRAS)] }], ['quieto', estado(3, ATRAS), { pines: { [STOP]: pulsos(1) }, salen: [marcha(3)] }],
  ['«ofof» por arriba: cada pulso lo dice, y la marcha, una vez; se sale hacia atrás', estado(1023, ADELANTE), { pines: { [RELOJ]: pulsos(2) }, hace: [[6, boton('stepReverse')]],
    salen: [tick, ofof, marcha(1023, ADELANTE, { desborde: true, vista: OFOF }), tick, ofof, contador(1022, '03fe'), marcha(1022, ADELANTE)] }],
  ['«ofof» por abajo, y se sale hacia delante', estado(0, ATRAS), { pines: { [RELOJ]: pulsos(1) }, hace: [[6, boton('stepForward')]], salen: [tick, ofof, marcha(0, ATRAS, { desborde: true, vista: OFOF }), contador(1, '0001'), marcha(1, ATRAS)] }],
  ['parar en «ofof» no lo quita', estado(1023), { hace: [[2, boton('stepForward')], [3, boton('runForward')]], salen: [ofof, marcha(1023, PARADO, { desborde: true, vista: OFOF }), marcha(1023, ADELANTE, { desborde: true, vista: OFOF })] }],
  ['Reset Sequence, que no para', estado(300, ADELANTE), { hace: [[2, boton('resetSequence')]], salen: [aCero, marcha(0, ADELANTE)] }],
  ['Reset, por su entrada, desde «ofof»', estado(1023, ATRAS, { desborde: true, vista: OFOF }), { pines: { [RESET]: pulsos(1) }, salen: [aCero, marcha(0, ATRAS)] }],
  ['Reset en el 0: el visor, sí; la marcha es la misma', estado(0), { hace: [[2, boton('resetSequence')]], salen: [aCero] }],
  ['Master Reset: parado y sin salidas', estado(300, ADELANTE), { hace: [[2, boton('masterReset')]], salen: [aCero, marcha(0, PARADO, { salida: CERO })] }],
  ['Test O/P: ni los botones ni las entradas; los pulsos llegan, y se sale con Master Reset', estado(7, ADELANTE), { pines: { [RELOJ]: pulsos(2), [RESET]: pulsos(1) }, hace: [[1, boton('testOP')], [5, boton('stepForward')], [5, boton('resetSequence')], [6, boton('masterReset')]],
    salen: [probando, marcha(7, PROBANDO, { salida: A_TOPE, vista: CALL }), tick, tick, aCero, marcha(0, PARADO, { salida: CERO })] }],
  ['grabar algo nuevo, andando: antes que la marcha de ese paso', estado(0, ADELANTE), { pines: { [RELOJ]: pulsos(2), ...ENTRAN }, hace: [[0, palanca('abKey1')]],
    salen: [1, 2].flatMap(p => [tick, contador(p, `000${p}`), grabado(p, [255, 128, ...habia(p).slice(2, 6), habia(p)[6] | 1, 0x5A]), marcha(p, ADELANTE)]) }],
  ['grabar lo mismo no es noticia', estado(0, ADELANTE), { antes: [memoria(1, PASOS, 0, yaEs)], pines: { [RELOJ]: pulsos(1), ...ENTRAN }, hace: TODAS.map(p => [0, palanca(p)]), salen: [tick, contador(1, '0001'), marcha(1, ADELANTE)] }],
  ['en «ofof» no se graba', estado(1023, ADELANTE), { pines: { [RELOJ]: pulsos(1), ...ENTRAN }, hace: TODAS.map(p => [0, palanca(p)]), salen: [tick, ofof, marcha(1023, ADELANTE, { desborde: true, vista: OFOF })] }],
  ['grabar con el botón, varios pasos a la vez y otras cosas en medio: cada uno, antes que su marcha', estado(4), { pines: ENTRAN, hace: [...TODAS.map(p => [0, palanca(p)]), ...['stepForward', 'stepForward', 'runForward', 'stepForward', 'stepReverse', 'resetSequence'].map(b => [3, boton(b)])],
    salen: [contador(5, '0005'), grabado(5, YA), marcha(5), contador(6, '0006'), grabado(6, YA), marcha(6), marcha(6, ADELANTE), contador(7, '0007'), grabado(7, YA), marcha(7, ADELANTE), contador(6, '0006'), marcha(6, ADELANTE), aCero, marcha(0, ADELANTE)] }],
  ['y hasta «ofof»', estado(1022), { pines: ENTRAN, hace: [...TODAS.map(p => [0, palanca(p)]), ...Array.from({ length: 3 }, () => [3, boton('stepForward')])],
    salen: [contador(1023, '03ff'), grabado(1023, YA), marcha(1023), ofof, marcha(1023, PARADO, { desborde: true, vista: OFOF }), ofof] }],
  ['la tanda, la última que ha escrito la ventana en esos 16 pasos', estado(14, ADELANTE), { antes: [memoria(7), memoria(8, 16, 16), memoria(9, 16, 32)], pines: { [RELOJ]: pulsos(3), ...ENTRAN }, hace: [...TODAS.map(p => [0, palanca(p)]), [4, memoria(12, 16, 16)]],
    salen: [tick, contador(15, '000f'), grabado(15, YA, 7), marcha(15, ADELANTE), tick, contador(16, '0010'), grabado(16, YA, 8), marcha(16, ADELANTE), tick, contador(17, '0011'), grabado(17, YA, 12), marcha(17, ADELANTE)] }],
  ['abrir un patch: por dónde va, una vez, con lo que enseña el visor', estado(0), { hace: [[2, memoria(2)], [2, colocar(estado(1023, ATRAS, { desborde: true, salida: CERO, vista: OFOF }))]], salen: [marcha(1023, ATRAS, { desborde: true, salida: CERO, vista: OFOF })] }],
  ['y en Test O/P', estado(0), { hace: [[2, colocar(estado(40, PROBANDO, { salida: A_TOPE, vista: CALL }))]], salen: [marcha(40, PROBANDO, { salida: A_TOPE, vista: CALL })] }],
  ['y aunque ya estuviera ahí; y sin decir dónde', estado(5), { hace: [[2, colocar(estado(5))], [3, { type: 'setPapel', papel: 'solo' }]], salen: [marcha(5), marcha(5)] }],
  ['los mandos y las palancas no se cuentan', estado(5), { hace: [[2, { type: 'setKnob', knob: 'voltageA', value: 3 }], [2, palanca('b')], [2, { type: 'setClockRate', value: 9 }], [2, { type: 'setRunClock', value: true }]], salen: [] }],
  ['dormido, igual; y cuando dice que está quieto, ya lo ha contado todo', estado(0, ADELANTE), { pines: { [RELOJ]: pulsos(1), ...ENTRAN }, hace: [...TODAS.map(p => [0, palanca(p)]), [1, dormir(true)], [1, { type: 'avisaQuieto', turno: 3 }], [9, boton('stepForward')]],
    sueltaEn: 8, salen: [tick, contador(1, '0001'), grabado(1, YA), marcha(1, ADELANTE), { type: 'quieto', turno: 3 }, contador(2, '0002'), grabado(2, [0, 0, 0, 0, 0, 0, 0, 0x5A]), marcha(2, ADELANTE)] }]
];
/** El caso, y lo que cuenta cada uno, sin el bloque en que lo dice */
function caso([nombre, desde, { pines = {}, hace = [], antes = [memoria()], sueltaEn }], fs) {
  const n = Object.keys(pines).map(Number);
  return { nombre, fs, bloques: 40, opciones, señales: n.map(k => [pines[k]]), gestos: [...[...antes, colocar(desde)].map(mensaje => ({ b: 0, mensaje })), ...n.map((k, i) => ({ b: 0, enchufa: [i, k] })),
    ...hace.map(([b, mensaje]) => ({ b, mensaje })), ...(sueltaEn ? n.map((k, i) => ({ b: sueltaEn, suelta: [i, k] })) : [])] };
}
const cuenta = (r) => r.avisos.filter(a => a.b > 0).map(({ b, ...a }) => (a.bytes ? { ...a, bytes: [...a.bytes] } : a));

describe('lo que cuenta el secuenciador en C++', { skip: salta }, () => {
  let normal;
  before(() => { normal = compilar({ asan: !!ASAN }); });

  for (const fs of FRECUENCIAS) describe(`a ${fs}`, () => {
    for (const c of CASOS) it(c[0], async () => {
      assert.deepEqual(cuenta(await enJs(MODULO, caso(c, fs))), c[2].salen, 'la web');
      assert.deepEqual(cuenta(enC(normal, MODULO, caso(c, fs))), c[2].salen, 'el motor');
    });
    it('lo primero que pase, sea lo que sea, cuenta por dónde va', async () => {
      for (const m of [{ type: 'setKnob', knob: 'key1', value: 0 }, boton('stop')]) {
        const r = { fs, bloques: 2, opciones, gestos: [{ b: 1, mensaje: m }] }, sale = [marcha(0, PARADO, { salida: CERO })];
        assert.deepEqual(cuenta(await enJs(MODULO, r)), sale, 'la web'); assert.deepEqual(cuenta(enC(normal, MODULO, r)), sale, 'el motor');
      }
    });
  });
});
