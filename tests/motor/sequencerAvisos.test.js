// Lo que el secuenciador del motor en C++ (motor/sequencer.h) le cuenta a la ventana: qué, en qué orden y con qué forma. La tabla de abajo la cumplen la web y el
// motor. Y que la ventana lo entienda, que no se pierda nada grabado si la cola se llena, y todo al azar contra la web.
// Las pasadas largas: SEMILLAS=50 ASAN=1 GASTO=1 node --test tests/motor/sequencerAvisos.test.js
import { after, before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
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
  ['grabar con el botón, y la ventana escribe ahí en el mismo bloque: lo grabado ya no vale; en otros pasos, sí', estado(14), { pines: ENTRAN, hace: [...TODAS.map(p => [0, palanca(p)]), [3, boton('stepForward')], [3, boton('stepForward')], [3, memoria(2, 16, 16)]],
    salen: [contador(15, '000f'), grabado(15, YA), marcha(15), contador(16, '0010'), marcha(16)], tira: 1 }],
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
/** La tanda de cada 16 pasos al acabar cada bloque. Lo grabado con otra, la ventana lo tira (`sequencerModule.js`, «grabado»): la web lo manda, si en el mismo bloque se graba con un botón y detrás la ventana escribe ahí; el motor, no */
const viejo = (c) => {
  const escribe = c.gestos.filter(g => g.mensaje?.type === 'setMemoria').sort((x, y) => x.b - y.b);   // en la lista no van en orden; los de un bloque, sí
  return (a) => a.type === 'grabado' && a.tanda !== escribe.findLast(({ b, mensaje: m }) => b <= a.b && m.paso <= a.paso && a.paso < m.paso + m.datos.length / OCTETOS)?.mensaje.tanda;
};
const cuenta = (r) => r.avisos.filter(a => a.b > 0).map(({ b, ...a }) => (a.bytes ? { ...a, bytes: [...a.bytes] } : a));

// Todo al azar: lo que se le puede mandar
const AZAR = { ...MODULO, admite: Object.fromEntries([ACE, BDF, KEY].map(k => [k, [-1.5, 2.5]])), mensajes: [
  ...[0, 1, 2, 3, 4].map(() => (a) => palanca(TODAS[entero(a, 7)], a() < 0.6)), ...['runForward', 'runForward', 'runReverse', 'stepForward', 'stepReverse', 'stepForward', 'resetSequence'].map(b => () => boton(b)),
  (a) => boton(['testOP', 'masterReset', 'masterReset', 'stop'][entero(a, 4)]), (a) => dormir(a() < 0.4), (a) => ({ type: 'setRunClock', value: a() < 0.8 }), (a) => ({ type: 'setKnob', knob: 'voltageA', value: 10 * a() }),
  (a) => { const p = entero(a, 5), paso = [0, 3, 1020, 1023][p] ?? entero(a, PASOS); return colocar(estado(paso, entero(a, 4), { desborde: a() < 0.3, salida: entero(a, 3), vista: entero(a, 3) })); },
  (a) => { const d = entero(a, 256); return memoria(entero(a, 1e6), 16, 16 * entero(a, 4), (p, n) => HABIA(p + d, n)); }, () => ({ type: 'setPapel', papel: 'solo' }), (a) => ({ type: 'avisaQuieto', turno: entero(a, 1e6) })] };
// El mismo motor, leyendo las entradas cuando las lee la web: un paso del reloj, lo último de su bloque; un botón, lo último del de antes
const COMO_LA_WEB = ['sequencer.h', 'double entraEn(int k, int i) const {', 'double antes_[3] = {}; bool boton_ = false; double entraEn(int k, int i) const { if (boton_) return antes_[k - 5]; i = N - 1;',
  'sequencer.h', 'if (apuntados) grabarApuntados();', 'boton_ = true; if (apuntados) grabarApuntados(); boton_ = false; for (int k = 0; k < 3; k++) antes_[k] = entraEn(5 + k, 0);'];
// Una cola donde casi nada cabe; y que el programa de la prueba, que se para si se pierde algo, siga, para ver qué queda
const CABEN = 4096, ESTRECHA = ['grafo.h', `CABEN = ${CABEN};`, 'CABEN = 64;'], CALLADA = ['grafo.h', 'void perder() { dejar(perdidos, perdidos + 1); }', 'void perder() {}'];
const UNA_VEZ = ['grafo.h', CALLADA[1], 'void perder() { static int van = 0; if (++van > 1) __builtin_trap(); }'];   // y la que se para a la segunda

describe('lo que cuenta el secuenciador en C++', { skip: salta }, () => {
  let normal, comoLaWeb, estrecha, estrechaYCallada;
  before(() => { const asan = !!ASAN; normal = compilar({ asan }); comoLaWeb = compilar({ asan, sabotaje: COMO_LA_WEB }); estrecha = compilar({ asan, sabotaje: ESTRECHA }); estrechaYCallada = compilar({ asan, sabotaje: [...ESTRECHA, ...CALLADA] }); });

  for (const fs of FRECUENCIAS) describe(`a ${fs}`, () => {
    for (const c of CASOS) it(c[0], async () => {
      const k = caso(c, fs), web = await enJs(MODULO, k), tira = web.avisos.filter(viejo(k)); assert.equal(tira.length, c[2].tira ?? 0, 'lo que la ventana tira');
      assert.deepEqual(cuenta({ avisos: web.avisos.filter(a => !tira.includes(a)) }), c[2].salen, 'la web');
      assert.deepEqual(cuenta(enC(normal, MODULO, caso(c, fs))), c[2].salen, 'el motor');
    });
    it('lo primero que pase, sea lo que sea, cuenta por dónde va', async () => {
      for (const m of [{ type: 'setKnob', knob: 'key1', value: 0 }, boton('stop')]) {
        const r = { fs, bloques: 2, opciones, gestos: [{ b: 1, mensaje: m }] }, sale = [marcha(0, PARADO, { salida: CERO })];
        assert.deepEqual(cuenta(await enJs(MODULO, r)), sale, 'la web'); assert.deepEqual(cuenta(enC(normal, MODULO, r)), sale, 'el motor');
      }
    });

    /** Todo al azar, con pulsos a destiempo por las cinco entradas que van por flanco */
    const alAzarDelTodo = (n) => {
      const c = alAzar(AZAR, n, fs, SEMILLAS > 9 ? 10 : 4), a = azar(n * 131), largo = c.bloques * N, k = c.señales.length;
      for (const [entrada, cada] of [[RELOJ, 1500], [RESET, 90000], [FORWARD, 20000], [REVERSE, 30000], [STOP, 60000]]) {
        const x = new Float32Array(largo); for (let i = 50; i < largo; i += 80 + entero(a, cada)) x.fill(1.25, i, i + 40);
        c.señales.push([x]); c.gestos.unshift({ b: 0, enchufa: [k + entrada, entrada] });
      }
      for (let b = 0; b < c.bloques; b += entero(a, 12)) c.gestos.push({ b, mensaje: AZAR.mensajes[entero(a, AZAR.mensajes.length)](a) });
      c.gestos.unshift({ b: 0, mensaje: memoria() }, { b: 0, mensaje: boton('runForward') });
      return c;
    };
    it('contra la web, de aviso: todo al azar, lo mismo, en el mismo bloque y en el mismo orden; lo grabado, mirando las entradas cuando las mira ella', async (t) => {
      const llano = (a) => (a.bytes ? { ...a, bytes: [...a.bytes] } : a), sin = (l) => l.filter(a => a.type !== 'grabado');
      let tirados = 0, grabados = 0;
      for (let n = 1; n <= SEMILLAS; n++) {
        const c = alAzarDelTodo(n), todo = (await enJs(MODULO, c)).avisos.map(llano), tira = todo.filter(viejo(c)), web = todo.filter(a => !tira.includes(a)), mio = enC(normal, MODULO, c).avisos, igual = enC(comoLaWeb, MODULO, c).avisos, hay = {};
        for (const a of web) hay[a.type] = (hay[a.type] ?? 0) + 1;
        for (const { b, paso } of tira) assert.ok(c.gestos.some(g => g.b === b && g.mensaje?.type === 'button') && c.gestos.some(g => g.b === b && g.mensaje?.type === 'setMemoria' && g.mensaje.paso === paso - paso % 16), `semilla ${n}: en el bloque ${b} no se ha escrito ahí tras un botón`);
        tirados += tira.length; grabados += hay.grabado ?? 0;
        t.diagnostic(`semilla ${n}: ${JSON.stringify(hay)}; que la ventana tira, ${tira.length}; grabados, mirando en la muestra, ${mio.length - sin(mio).length}`);
        for (const [x, y, que] of [[sin(mio), sin(web), 'sin lo grabado'], [igual, web, 'y con ello']]) {
          for (let i = 0; i < Math.max(x.length, y.length); i++) assert.deepEqual(x[i], y[i], `semilla ${n}, ${que}, el aviso ${i}`);
        }
        for (const q of ['tick', 'counter', 'overflow', 'reset', 'testMode', 'grabado', 'marcha', 'quieto']) assert.ok(n > 1 || SEMILLAS < 9 && q === 'quieto' || hay[q], `no ha salido ningún ${q}`);
      }
      t.diagnostic(`de la web, ${grabados} grabados que valen y ${tirados} que la ventana tira`); assert.ok(tirados * 20 < grabados, 'demasiados para ser casualidad');
    });

    // --- La cola
    const a_tope = (bloques) => {   // los pulsos más seguidos que admite: lo que tarda en volver a estar lista, arriba y abajo
      const medio = Math.round(0.0005 * fs) + 1, x = llena(medio * 2, fs, i => (i < medio ? 1.25 : 0));
      return { fs, bloques, opciones, señales: [[x], ...[ACE, BDF, KEY].map(k => [ENTRAN[k]])], gestos: [memoria(), ...TODAS.map(p => palanca(p)), boton('runForward')].map(mensaje => ({ b: 0, mensaje }))
        .concat([[0, RELOJ], [0, RESET], [0, FORWARD], [0, REVERSE], [0, STOP], [1, ACE], [2, BDF], [3, KEY]].map(enchufa => ({ b: 0, enchufa }))) };
    };
    const MUCHOS = (n) => ({ fs, bloques: 80, opciones, señales: [ACE, BDF, KEY].map(k => [ENTRAN[k]]), gestos: [memoria(), ...TODAS.map(p => palanca(p))].map(mensaje => ({ b: 0, mensaje }))
      .concat([[0, ACE], [1, BDF], [2, KEY]].map(enchufa => ({ b: 0, enchufa })), Array.from({ length: n }, () => ({ b: 3, mensaje: boton('stepForward') }))) });
    it('caben, en el peor caso: grabando con las cinco entradas a tope de pulsos, y mil pasos de botón en un bloque', async (t) => {
      const solo = a_tope(400), por = new Map(); solo.gestos = solo.gestos.filter(g => !g.enchufa || g.enchufa[1] === RELOJ || g.enchufa[1] >= ACE);
      for (const c of [a_tope(400), solo]) { const van = new Map(); for (const { b } of enC(normal, MODULO, c).avisos) if (b) van.set(b, (van.get(b) ?? 0) + 1); por.set(c, Math.max(...van.values())); }
      const [todas, reloj] = por.values(), mil = enC(normal, MODULO, MUCHOS(1000)).avisos.filter(a => a.b === 3), web = (await enJs(MODULO, MUCHOS(1000))).avisos.filter(a => a.b === 3);
      t.diagnostic(`por bloque: con el reloj a tope, ${reloj}; con las cinco, ${todas}; mil pasos de botón, ${mil.length}. Caben ${CABEN}`);
      assert.ok(todas * 100 < CABEN, 'cien bloques sin que nadie los lea'); assert.equal(mil.length, 3000); assert.ok(mil.length < CABEN); assert.deepEqual(mil, web.map(a => (a.bytes ? { ...a, bytes: [...a.bytes] } : a)));
    });
    /** Lo que sabe la ventana tras cada aviso: su copia de la memoria, el visor y por dónde va. Falla si va por un paso que no le han contado */
    const ventana = (avisos, bytes) => {
      const v = { m: new Map(), visor: null, marcha: null };
      for (const a of avisos) {
        if (a.type === 'grabado') { assert.deepEqual(a.bytes, bytes(a.paso)); v.m.set(a.paso, a.bytes); } else if (a.type === 'counter' || a.type === 'reset') v.visor = a.text;
        else if (a.type === 'overflow') v.visor = 'ofof'; else if (a.type === 'marcha') { v.marcha = a; assert.ok(a.paso === 0 || v.m.has(a.paso), `va por el ${a.paso}, y no sabe qué se ha grabado en él`); }
      }
      return v;
    };
    it('si la cola se llena, se dice; lo grabado llega igual, en cuanto cabe, y el visor y la marcha quedan como están', () => {
      for (const [n, visor] of [[1000, '03e8'], [1023, '03ff'], [1500, 'ofof'], [3000, 'ofof']]) {
        assert.throws(() => enC(estrecha, MODULO, MUCHOS(n)), /avisos perdidos/, 'se calla');
        const r = enC(estrechaYCallada, MODULO, MUCHOS(n)).avisos, v = ventana(r, () => YA), ultimo = Math.min(n, 1023);
        assert.equal(v.m.size, ultimo); assert.equal(v.visor, visor); const { b, type, ...m } = v.marcha; assert.deepEqual(m, estado(ultimo, PARADO, n > 1023 ? { desborde: true, vista: OFOF } : {}));
        assert.equal(r.filter(a => a.type === 'grabado').length, ultimo, 'cada paso, una vez');
      }
      assert.throws(() => enC(normal, MODULO, MUCHOS(2500)), /avisos perdidos/, 'más botones en un bloque de los que puede apuntar');
      const r = ventana(enC(compilar({ asan: !!ASAN, sabotaje: CALLADA }), MODULO, MUCHOS(2500)).avisos, () => YA); assert.equal(r.m.size, 1023); assert.equal(r.visor, 'ofof');
    });
    it('y se dice una vez: ponerse al día no cuenta como perdido lo que aún no cabe', () => {
      const r = enC(compilar({ asan: !!ASAN, sabotaje: [...ESTRECHA, ...UNA_VEZ] }), MODULO, MUCHOS(1000)).avisos; assert.equal(ventana(r, () => YA).m.size, 1000);
    });
    it('lo que la ventana pisa antes de que quepa contarlo no se cuenta: ya no está', () => {
      const c = MUCHOS(1000); c.gestos.push({ b: 5, mensaje: memoria(2, 160, 800) });
      const r = enC(estrechaYCallada, MODULO, c).avisos, v = ventana(r, () => YA), pisado = (p) => p >= 800 && p < 960;
      assert.ok(r.filter(a => a.type === 'grabado' && a.b < 5).every(a => a.paso < 800), 'cuando se pisa, aún no se ha contado');
      for (let p = 1; p <= 1000; p++) assert.equal(v.m.has(p), !pisado(p), `el paso ${p}`);
      assert.equal(v.marcha.paso, 1000); assert.equal(v.visor, '03e8');
    });
    it('y si nadie la lee en un rato, igual; dormido, no dice que está quieto hasta que lo ha contado todo', () => {
      const c = MUCHOS(700); c.gestos.push({ b: 3, mensaje: dormir(true) }, { b: 3, mensaje: { type: 'avisaQuieto', turno: 5 } });
      const r = enC(estrechaYCallada, MODULO, c).avisos, i = r.findIndex(a => a.type === 'quieto');
      assert.equal(r[i].turno, 5); assert.equal(i, r.length - 1); assert.equal(r.filter(a => a.type === 'grabado').length, 700); assert.equal(r[i - 1].paso, 700);
    });
  });

  it('un número que no lo es, null: la línea sigue siendo JSON', () => {
    for (const turno of [NaN, Infinity]) assert.deepEqual(enC(normal, MODULO, { fs: 48000, bloques: 3, opciones, gestos: [dormir(true), { type: 'avisaQuieto', turno }].map(mensaje => ({ b: 1, mensaje })) }).avisos, [{ b: 1, type: 'quieto', turno: null }]);
  });

  // --- La ventana: el módulo de la web con el contexto de mentira, y el motor detrás
  describe('y la ventana lo entiende', () => {
    let carpeta, SequencerModule, CONTEXTO, antes;
    before(async () => {
      antes = { nodo: globalThis.AudioWorkletNode, registrar: globalThis.registerProcessor }; globalThis.registerProcessor = undefined;   // el de las comparaciones no sirve aquí
      await import('../mocks/localStorage.mock.js'); globalThis.window ??= { addEventListener() {}, removeEventListener() {} };
      ({ SequencerModule } = await import('../../src/assets/js/modules/sequencerModule.js')); ({ CONTEXTO } = await import('../../motor/contexto.js'));
      carpeta = mkdtempSync(path.join(tmpdir(), 'synthi-avisos-'));
      const r = spawnSync('bash', [path.join(import.meta.dirname, '../../motor/compilar.sh'), 'vivo', carpeta], { encoding: 'utf8' }); assert.equal(r.status, 0, r.stderr); assert.equal(r.stderr, '', 'sin quejas del compilador');
    });
    after(() => { globalThis.AudioWorkletNode = antes.nodo; globalThis.registerProcessor = antes.registrar; rmSync(carpeta, { recursive: true, force: true }); });
    /** Un Synthi con su secuenciador y cuatro tensiones en sus entradas. `suena(n)`: n bloques, y da los avisos; `llegan`, a la ventana; `anda(n)`, las dos. El motor repite cada vez desde el principio */
    const abrir = async () => {
      const s = { b: 0, lineas: [], visor: [], guardar: 0, avisos: [] };
      const c = CONTEXTO({ hora: () => s.b * N / 48000, mandar: (l) => s.lineas.push(...l), modulos: (f) => import(new URL(`../../src/assets/js/worklets/${f}?ventana`, import.meta.url)) });
      globalThis.AudioWorkletNode = c.clases.AudioWorkletNode; const ctx = new c.clases.AudioContext(); await ctx.audioWorklet.addModule('sequencer.worklet.js');
      const sec = s.sec = new SequencerModule({ audioCtx: ctx }, 'sequencer'); sec.start(); sec.workletNode.connect(ctx.destination);
      s.pon = Object.fromEntries([RELOJ, ACE, BDF, KEY].map(k => { const q = ctx.createConstantSource(); q.offset.value = 0; q.connect(sec.workletNode, 0, k); q.start(); return [k, (v) => { q.offset.value = v / V; }]; }));
      sec.onCounterChange = sec.onReset = (v, texto) => { assert.equal(parseInt(texto, 16), v); s.visor.push(texto); }; sec.onOverflow = (si) => { assert.equal(si, true); s.visor.push('ofof'); }; sec.onTestMode = (si) => { assert.equal(si, true); s.visor.push('CAll'); };
      sec.onGrabado = () => s.guardar++;
      s.suena = (n = 2) => {
        c.vaciar(); s.lineas.push(`! ${s.b += n}`);
        const r = spawnSync(path.join(carpeta, 'vivo'), ['48000', String(s.b), path.join(carpeta, 'sale')], { input: `${s.lineas.join('\n')}\n`, encoding: 'utf8', maxBuffer: 1 << 28 }); assert.equal(r.status, 0, r.stderr);
        return r.stdout.split('.\n').at(-2).split('\n').filter(Boolean).map(l => JSON.parse(l));
      };
      s.llegan = (avisos) => { for (const { id, ...d } of avisos) { s.avisos.push(d); c.aviso(id, d); } return s; };
      s.anda = (n) => s.llegan(s.suena(n));
      s.pulso = () => { s.pon[RELOJ](5); s.anda(); s.pon[RELOJ](0); return s.anda(); };
      return s.anda();
    };
    it('pone el contador, enciende «ofof» y «CAll», guarda lo grabado y sabe por dónde va; y los octetos, en lista, le valen', async () => {
      const s = await abrir(); for (const [k, v] of [[ACE, 7], [BDF, 3.5], [KEY, 5]]) s.pon[k](v);
      s.sec.setSwitch('abKey1', true); s.sec.setSwitch('d', true); s.sec.pressButton('runForward'); s.anda(); s.visor.length = 0;
      s.pulso().pulso(); s.sec.pressButton('stepForward'); s.anda();
      assert.deepEqual(s.visor, ['0001', '0002', '0003']); assert.equal(s.guardar, 3); assert.deepEqual(s.sec.marcha, estado(3, ADELANTE));
      const bueno = [255, 128, 0, 128, 0, 0, 1, 0], esta = s.sec._memoria.datos;
      assert.ok(Array.isArray(s.avisos.find(a => a.type === 'grabado').bytes)); assert.ok(esta instanceof Uint8Array);
      for (let p = 0; p < 5; p++) assert.deepEqual([...esta.subarray(p * 8, p * 8 + 8)], p >= 1 && p <= 3 ? bueno : Array(8).fill(0), `el paso ${p}`);
      // Lo que se guarda en el patch, lo mismo que si los octetos llegaran como los manda la web
      const otro = new SequencerModule({ audioCtx: null }, 'otro'); for (let p = 1; p <= 3; p++) otro._handleWorkletMessage({ type: 'grabado', paso: p, bytes: Uint8Array.from(bueno), tanda: 0 });
      assert.equal(s.sec.getMemoria(), otro.getMemoria()); assert.notEqual(s.sec.getMemoria(), '');
      s.sec.pressButton('resetSequence'); s.sec.pressButton('stepReverse'); s.sec.pressButton('testOP'); s.anda(); assert.deepEqual(s.visor.slice(3), ['0000', 'ofof', 'CAll']);
      s.sec.pressButton('masterReset'); s.anda(); assert.equal(s.visor.at(-1), '0000'); assert.deepEqual(s.sec.marcha, estado(0, PARADO, { salida: CERO }));
    });
    it('en una sala: sigue a otro, con 64 pasos en un aviso, sin contar nada suyo; al soltarlo, desde ahí; y si lo lleva, cuenta su marcha', async () => {
      const s = await abrir(), van = []; s.sec.onMarcha = (m) => van.push(m.paso); s.sec.setPapel('seguidor'); s.avisos.length = 0;
      s.sec.seguir({ pasos: Array.from({ length: 64 }, (_, i) => i + 1), ms: 20, ...estado(0, ADELANTE) }); s.anda(30); s.pulso(); assert.deepEqual(s.avisos, []);
      s.sec.setPapel('maestro'); s.anda(); assert.equal(s.avisos.at(-1).paso, 64); s.pulso(); assert.deepEqual(van, [64, 65]); assert.deepEqual(s.sec.marcha, estado(65, ADELANTE));
    });
    it('un patch que se abre mientras se graba: lo grabado antes, con la tanda vieja, no lo pisa', async () => {
      const s = await abrir(), otro = new SequencerModule({ audioCtx: null }, 'otro'); otro._handleWorkletMessage({ type: 'grabado', paso: 1, bytes: [1, 2, 3, 4, 5, 6, 7, 0], tanda: 0 }); const texto = otro.getMemoria();
      s.pon[ACE](7); s.sec.setSwitch('abKey1', true); s.sec.pressButton('stepForward');
      const vienen = s.suena(); assert.equal(vienen.filter(a => a.type === 'grabado').length, 1);
      s.sec.setMemoria(texto); s.llegan(vienen); assert.equal(s.sec.getMemoria(), texto); assert.equal(s.guardar, 0);   // el patch se ha abierto con el aviso de camino
      s.sec.pressButton('stepForward'); s.anda(); assert.equal(s.guardar, 1);
      assert.deepEqual([...s.sec._memoria.datos.subarray(8, 24)], [1, 2, 3, 4, 5, 6, 7, 0, 255, 0, 0, 0, 0, 0, 0, 0], 'y lo de después, sí');
    });
  });

  it('no gasta más que el worklet', { skip: !GASTO }, async () => {
    const limpio = compilar(), banco = compilar({ sabotaje: ['sequencer.h', 'if (parado) return;', 'return;'] }), fs = 48000;
    for (const [que, hz, cuales] of [['sin grabar, a 50 pulsos por segundo', 50, []], ['grabándolo todo, a 50', 50, TODAS], ['grabándolo todo, a 900', 900, TODAS]]) {
      const c = { fs, bloques: 3750, opciones: { ...opciones, adcNoise: 0.2 }, señales: [[llena(Math.round(fs / hz), fs, i => (i < fs / hz / 2 ? 1.25 : 0))], [llena(7001, fs, i => i / 4000)]],
        gestos: [...cuales.map(p => palanca(p)), boton('runForward')].map(mensaje => ({ b: 0, mensaje })).concat([[0, RELOJ], [1, ACE], [1, BDF], [0, KEY]].map(enchufa => ({ b: 0, enchufa })), Array.from({ length: 30 }, (_, i) => ({ b: i * 125 + 100, mensaje: boton('resetSequence') }))) };
      const g = await gasto(limpio, MODULO, c), nada = (await gasto(banco, MODULO, c)).motor;
      console.log(que, JSON.stringify(g), 'el banco', JSON.stringify(nada));
      assert.ok(g.motor.mediana - nada.mediana <= g.worklet.mediana, que); assert.ok(g.motor.peor - nada.mediana <= g.worklet.peor, `${que}, el bloque más caro`);
    }
  });
});
