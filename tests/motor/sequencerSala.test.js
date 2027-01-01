// El secuenciador del motor en C++ (motor/sequencer.h) en una sala: uno lo lleva y cuenta su marcha; los demás dan los pasos que les dicen. Solo, contra lo que ha de
// hacer; con la sesión, el enlace y el módulo de la web de verdad en medio, sobre una red de mentira, buena y mala; y al azar contra la web, de aviso.
// Las pasadas largas: SEMILLAS=50 ASAN=1 node --test tests/motor/sequencerSala.test.js; y con GASTO=1 lo que gasta. Con SEMILLAS de 10 en adelante, la sala entera dura diez minutos
import { after, before, describe, it, mock } from 'node:test';
import assert from 'node:assert/strict';
import { azar, compilar, enC, enJs, FRECUENCIAS, gasto, llena, salta } from './modulo.comparar.mjs';

const { SEMILLAS = 3, ASAN, GASTO } = process.env, asan = !!ASAN, LARGO = SEMILLAS > 9;
const V = 4, N = 128, CANALES = 13, PASOS = 1024, CABEN = 256, [RELOJ, RESET, FORWARD, REVERSE, STOP, ACE, BDF, KEY] = [0, 1, 2, 3, 4, 5, 6, 7];
const [PARADO, ADELANTE, ATRAS, PROBANDO] = [0, 1, 2, 3], [EL_PASO, CERO, A_TOPE] = [0, 1, 2], [NUMERO, OFOF, CALL] = [0, 1, 2];   // transporte, salida y vista
const [A, B, LLAVE, FILA_88] = [2, 3, 4, 12];
const TODAS = ['abKey1', 'b', 'cdKey2', 'd', 'efKey3', 'f', 'key4'];
const opciones = { clockMinFreq: 0.1, clockMaxFreq: 50, extClockThreshold: 1, extClockLowThreshold: 0.5, extClockBlankingTime: 0.0005, analogVoltageRange: 7, adcNoise: 0, keyOnVoltage: 5, keyThreshold: 0.6, outputUnityDial: 9, clockRateKnobVoltage: -12 };
const MODULO = { nombre: 'sequencer', fichero: 'src/assets/js/worklets/sequencer.worklet.js', entradas: 8, salidas: [CANALES], mezcla: { canales: 1, explicita: true } };
const entero = (a, n) => Math.floor(a() * n);

const boton = (value) => ({ type: 'button', value }), mando = (knob, value) => ({ type: 'setKnob', knob, value });
const estado = (paso, transporte = PARADO, mas = {}) => ({ paso, transporte, desborde: false, salida: EL_PASO, vista: NUMERO, ...mas });
const papel = (papel, marcha) => ({ type: 'setPapel', papel, ...(marcha && { marcha }) });
/** Lo que manda la ventana de quien sigue (`sequencerModule.js`) */
const seguir = (pasos, ms = 0, mas = {}) => ({ type: 'seguir', pasos, ms, transporte: ADELANTE, desborde: false, salida: EL_PASO, vista: NUMERO, ...mas });
/** Una memoria que dice por dónde va: el paso, entre A y B; y la tecla 1, puesta en todos */
const PASO_A_LA_VISTA = { type: 'setMemoria', paso: 0, tanda: 1, datos: Uint8Array.from({ length: PASOS * 8 }, (_, i) => [(i >> 3) & 255, i >> 11, 0, 0, 0, 0, 1, 0][i & 7]) };
const DE_ENTRADA = [PASO_A_LA_VISTA, mando('key1', 5)];

const canal = (sale, k) => { const x = new Float32Array(sale.length / CANALES); for (let b = 0; b * N < x.length; b++) x.set(sale.subarray((b * CANALES + k) * N, (b * CANALES + k + 1) * N), b * N); return x; };
/** Lo que suena, paso a paso: [muestra, paso], con -1 si están a cero y 9999 con Test O/P */
function seOye(sale) {
  const [a, b, l] = [A, B, LLAVE].map(k => canal(sale, k)), r = [], octeto = (x) => { const o = x * V / 7 * 255; assert.ok(Math.abs(o - Math.round(o)) < 1e-3, `${o} no es de ningún paso`); return Math.round(o); };
  for (let i = 0; i < a.length; i++) {
    if (i && a[i] === a[i - 1] && b[i] === b[i - 1] && l[i] === l[i - 1]) continue;
    const x = octeto(a[i]), y = octeto(b[i]); r.push([i, l[i] === 0 ? -1 : y > 3 ? 9999 : x + 256 * y]);
  }
  return r;
}
/** Dónde saltaría una entrada del Synthi con esa señal: por encima de 1 V, y no vuelve a estar lista hasta bajar de 0,5, sin mirar en medio milisegundo tras cada cambio */
function saltos(x, fs) {
  const r = [], rebote = Math.round(0.0005 * fs); let lista = true, mira = 0;
  for (let i = 0; i < x.length; i++) if (i >= mira && (lista ? x[i] * V >= 1 : x[i] * V < 0.5)) { if (lista) r.push(i); lista = !lista; mira = i + 1 + rebote; }
  return r;
}
const sinB = (avisos, desde = 1) => avisos.filter(a => a.b >= desde).map(({ b, ...a }) => a);
const enOrden = (de, a) => Array.from({ length: a - de + 1 }, (_, i) => de + i);

// La web, calcada, para compararlos: reparte con una muestra de más entre paso y paso, sin tope de prisa; separa dos pulsos con 1 ms; un aviso sin pasos nuevos mete prisa; y lo que quede sin dar cuando llega otro
// aviso sale de la memoria, aunque no fuera así
const COMO_LA_WEB = ['cada = (int)fmax(2 * rebote + 2, reparte);', 'cada = (int)reparte + 1;', 'if (espera > cada) espera = cada;', 'if (espera > cada - 1) espera = cada - 1;', 'if (n == 1 && ultimo == antes) return;', '(void)antes;',
  'hueco = subido ? rebote + 1 : 0;', 'if (subido) hueco = (int)floor(medio / 10.0 + 0.5);', 'alto_ = quedan || conRitmo ? (cada + 1) / 2 : medio;', 'alto_ = cada > 1 ? cada / 2 : medio;', 'sacar(e >> 10); espera', 'sacar(quedan ? (int)EL_PASO : e >> 10); espera', 'COLA = 256', 'COLA = 4096']
  .flatMap((x, i) => (i % 2 ? [x] : ['sequencer.h', x]));
/** Con un aviso de más por cada paso que da quien sigue: en qué muestra, y cuál */
const CHIVATA = ['sequencer.h', '/*paso dado*/', 'di(QUIETA, (double)(hasta - N + i) * 1024 + contador);'];

describe('el secuenciador en C++, en una sala', { skip: salta }, () => {
  let normal;
  before(() => { normal = compilar({ asan }); });

  for (const fs of FRECUENCIAS) describe(`a ${fs}`, () => {
    const ms = (x) => x * fs / 1000, bloque = (x) => Math.ceil(ms(x) / N), rebote = Math.round(0.0005 * fs), RAPIDO = 2 * rebote + 2;
    const caso = (gestos, { bloques = 40, pines = {}, antes = DE_ENTRADA } = {}) => {
      const n = Object.keys(pines).map(Number);
      return { fs, bloques, opciones, señales: n.map(k => [pines[k]]), gestos: [...antes.map(mensaje => ({ b: 0, mensaje })), ...n.map((k, i) => ({ b: 0, enchufa: [i, k] })), ...gestos.map(([b, mensaje]) => ({ b, mensaje }))] };
    };
    const toca = (gestos, mas) => enC(normal, MODULO, caso(gestos, mas));
    /** n pulsos, uno cada 200 muestras desde la 200 */
    const pulsos = (n, bloques = 40, cada = 200) => llena(bloques * N, fs, i => (i >= cada && i < (n + 1) * cada && i % cada < 60 ? 5 / V : 0)), fijo = (v) => new Float32Array(1).fill(v / V);

    describe('quien lo lleva', () => {
      it('suena y cuenta como si estuviera solo, y al ponerse dice por dónde va; lo mismo que la web', async () => {
        const gestos = (quien) => [[0, papel(quien, estado(9, ADELANTE))], [20, papel(quien)], [30, boton('stop')]], pines = { [RELOJ]: pulsos(3) };
        const solo = toca(gestos('solo'), { pines }), lleva = toca(gestos('maestro'), { pines }), web = await enJs(MODULO, caso(gestos('maestro'), { pines }));
        assert.deepEqual(lleva.sale, solo.sale); assert.deepEqual(lleva.avisos, solo.avisos); assert.deepEqual(lleva.avisos, web.avisos);
        const marcha = (...x) => ({ type: 'marcha', ...estado(...x) });
        assert.deepEqual(sinB(lleva.avisos).filter(a => a.type === 'marcha'), [marcha(10, ADELANTE), marcha(11, ADELANTE), marcha(12, ADELANTE), marcha(12, ADELANTE), marcha(12)]);
      });
      it('a él no se le dice por dónde ir, ni a quien va solo', () => {
        for (const quien of ['solo', 'maestro']) {
          const r = toca([[0, papel(quien, estado(9))], [5, seguir([500, 501, 502], 10)]], { pines: { [RELOJ]: pulsos(1, 40, 2000) } });
          assert.deepEqual(seOye(r.sale), [[0, 9]]); assert.deepEqual(sinB(r.avisos), [{ type: 'tick' }], 'ni le echa a andar');
        }
      });
    });

    describe('quien sigue', () => {
      const SIGUE = (paso = 9, mas) => [0, papel('seguidor', estado(paso, ADELANTE, mas))];
      it('da el paso que le dicen en cuanto le llega, con su pulso de 10 ms; y no vuelve a moverse, ni cuenta nada', () => {
        const r = toca([SIGUE(), [5, seguir([10])]], { bloques: bloque(3000) });
        assert.deepEqual(seOye(r.sale), [[0, 9], [5 * N, 10]]); assert.deepEqual(sinB(r.avisos), []);
        const x = canal(r.sale, FILA_88), altas = x.filter(v => v > 0).length; assert.ok(Math.abs(altas - ms(10)) <= 1, `${altas} muestras`); assert.ok(x[5 * N] > 0);
      });
      it('varios, repartidos en lo que han tardado', () => {
        for (const [pasos, tarda] of [[[10, 11, 12, 13], 20], [[8, 7, 6], 25], [[10, 0, 1, 2, 3], 100], [enOrden(10, 31), 25]]) {
          const r = toca([SIGUE(), [5, seguir(pasos, tarda)]], { bloques: bloque(250) }), va = seOye(r.sale).slice(1);
          assert.deepEqual(va.map(x => x[1]), pasos); va.forEach(([i], k) => assert.ok(Math.abs(i - (5 * N + k * ms(tarda) / pasos.length)) <= 0.5 * k + 0.5, `el ${k}, en la muestra ${i}`));
          assert.deepEqual(saltos(canal(r.sale, FILA_88), fs), va.map(x => x[0]), 'y un pulso con cada uno');
        }
      });
      it('ni su reloj, ni sus cinco entradas, ni los botones, ni las palancas de grabar hacen nada', () => {
        const pines = { ...Object.fromEntries([RELOJ, RESET, FORWARD, REVERSE, STOP].map((k, i) => [k, pulsos(30 - i, 100, 200 + 30 * i)])), [ACE]: fijo(7), [BDF]: fijo(7), [KEY]: fijo(5) };
        const r = toca([SIGUE(), [0, { type: 'setClockRate', value: 10 }], ...TODAS.map(s => [0, { type: 'setSwitch', switch: s, value: true }]), ...['stepForward', 'stepReverse', 'resetSequence', 'runReverse', 'testOP', 'masterReset'].map((b, i) => [10 + i, boton(b)]), [50, seguir([10, 11], 10)], [90, seguir([9])]], { pines, bloques: 100 });
        assert.deepEqual(seOye(r.sale).map(x => x[1]), [9, 10, 11, 9]); assert.deepEqual(sinB(r.avisos), []); assert.equal(saltos(canal(r.sale, FILA_88), fs).length, 3);
      });
      it('lo que graba quien lo lleva entra en su memoria, y si está en ese paso, suena', () => {
        const nuevo = { type: 'setMemoria', paso: 0, tanda: 2, datos: PASO_A_LA_VISTA.datos.slice(0, 128).map((o, i) => (i % 8 ? o : o + 100)) };
        assert.deepEqual(seOye(toca([SIGUE(9), [5, nuevo], [9, seguir([10])], [12, seguir([20])]]).sale), [[0, 9], [5 * N, 109], [9 * N, 110], [12 * N, 20]]);
      });
      it('Master Reset, Test O/P y «ofof», como le digan', () => {
        const r = toca([SIGUE(), [5, seguir([0], 0, { transporte: PARADO, salida: CERO })], [10, seguir([0], 0, { transporte: PROBANDO, salida: A_TOPE, vista: CALL })], [15, seguir([0], 0, { transporte: PARADO, salida: CERO })], [20, seguir([1023])], [25, seguir([1023], 0, { desborde: true, vista: OFOF })]]);
        assert.deepEqual(seOye(r.sale), [[0, 9], [5 * N, -1], [10 * N, 9999], [15 * N, -1], [20 * N, 1023]]);
        assert.equal(saltos(canal(r.sale, FILA_88), fs).length, 2, 'sin moverse del paso no hay pulso');
      });
      it('dormido da los mismos pasos, y no dice que está quieto: se le apartaría', () => {
        const r = toca([SIGUE(), [3, { type: 'setDormant', value: true }], [3, { type: 'avisaQuieto', turno: 7 }], [5, seguir([10, 11, 12], 30)], [30, { type: 'setDormant', value: false }], [32, seguir([13])]]);
        assert.deepEqual(seOye(r.sale).map(x => x[1]), [9, 10, 11, 12, 13]); assert.deepEqual(sinB(r.avisos), []);
      });
    });

    describe('lo que pasa en una Wi-Fi', () => {
      const SIGUE = [0, papel('seguidor', estado(9, ADELANTE))];
      it('a ráfagas: todos, en orden, y con un pulso que se puede contar cada uno; lo más deprisa que admite una entrada, y ya', () => {
        const r = toca([SIGUE, [4, seguir([10])], ...enOrden(11, 30).map(p => [5, seguir([p])])]), va = seOye(r.sale);
        assert.deepEqual(va.map(x => x[1]), enOrden(9, 30)); assert.equal(saltos(canal(r.sale, FILA_88), fs).length, 21);
        assert.ok(va.at(-1)[0] - 5 * N <= 20 * RAPIDO); for (let k = 2; k < va.length; k++) assert.ok(va[k][0] - va[k - 1][0] >= (k > 2 ? RAPIDO : 1));
      });
      it('si llegan unos cuando aún quedan de los de antes, se dan todos en lo que dicen los nuevos: no se acumula retraso', () => {
        const r = toca([SIGUE, [5, seguir(enOrden(10, 19), 100)], [5 + bloque(25), seguir(enOrden(20, 24), 50)]], { bloques: bloque(200) }), va = seOye(r.sale);
        assert.deepEqual(va.map(x => x[1]), enOrden(9, 24)); assert.ok(va.at(-1)[0] - (5 + bloque(25)) * N <= ms(50), `${va.at(-1)[0]}`);
      });
      it('un aviso sin pasos nuevos —ha parado, por ejemplo— no mete prisa a los que quedan', () => {
        const va = (...mas) => seOye(toca([SIGUE, [5, seguir(enOrden(10, 17), 80)], ...mas]).sale);
        assert.deepEqual(va([8, seguir([17], 0, { transporte: PARADO })]), va());
      });
      it('lo que queda por dar sale como era, aunque después haya otra cosa: Master Reset a cero, y luego un paso', () => {
        assert.deepEqual(seOye(toca([SIGUE, [5, seguir([10, 11, 0], 30, { salida: CERO, transporte: PARADO })], [6, seguir([1], 5)]]).sale).map(x => x[1]), [9, 10, 11, -1, 1]);
      });
      it('si se han juntado más de los que caben, se saltan los más viejos, y se dice cuántos', () => {
        const van = enOrden(10, 1009), tandas = Array.from({ length: Math.ceil(van.length / 64) }, (_, i) => [5, seguir(van.slice(i * 64, i * 64 + 64), 25)]);
        const r = toca([SIGUE, ...tandas], { bloques: bloque(500) }), va = seOye(r.sale).map(x => x[1]);
        assert.deepEqual(va, [9, ...van.slice(-CABEN)]); assert.ok(r.avisos.every(a => !a.b || a.type === 'saltados')); assert.equal(sinB(r.avisos).reduce((x, a) => x + a.pasos, 0), van.length - CABEN);
      });
      it('ningún chasquido: las tensiones solo saltan al cambiar de paso, también girando los mandos', () => {
        const a = azar(5), gestos = [SIGUE]; for (let b = 1; b < 300; b += 3) { gestos.push([b, mando('voltageA', 10 * a())]); if (b % 9 === 1) gestos.push([b, seguir([entero(a, PASOS), entero(a, PASOS)], 10)]); }
        const r = toca(gestos, { bloques: 300 }), x = canal(r.sale, A), b = canal(r.sale, B), pulsos = canal(r.sale, FILA_88), dados = new Set(saltos(pulsos, fs)); let peor = 0;
        for (let i = 1; i < x.length; i++) if (!dados.has(i) && b[i] === b[i - 1]) peor = Math.max(peor, Math.abs(x[i] - x[i - 1]));
        assert.ok(dados.size > 50); assert.ok(peor < 1.95 / (0.015 * fs) * 1.02, `salta ${peor}`);
      });
    });

    describe('al dejar de seguir', () => {
      const SIGUE = [0, papel('seguidor', estado(9, ADELANTE))];
      it('continúa desde el último que le dijeron, aunque le quedaran por dar; y lo que estuviera alto en sus entradas no cuenta', () => {
        for (const quien of ['solo', 'maestro']) {
          const alta = fijo(5), cae = llena(200 * N, fs, i => (i < 60 * N || (i >= 70 * N && i < 71 * N) ? 1.25 : 0));
          const r = toca([SIGUE, [5, seguir(enOrden(10, 14), 1000)], [10, papel(quien)]], { bloques: 200, pines: { [RELOJ]: cae, [RESET]: alta, [STOP]: alta } });
          assert.deepEqual(seOye(r.sale), [[0, 9], [5 * N, 10], [10 * N, 14], [70 * N, 15]]);
          assert.deepEqual(r.avisos.filter(x => x.b).map(({ b, type, paso, transporte }) => [b, type, paso, transporte]).filter(x => x[1] === 'marcha'), [[10, 'marcha', 14, ADELANTE], [70, 'marcha', 15, ADELANTE]]);
        }
      });
      it('su reloj espera una vuelta entera antes de subir', () => {
        const x = canal(toca([SIGUE, [0, { type: 'setClockRate', value: 10 }], [20, papel('solo')]], { bloques: bloque(200) }).sale, FILA_88), sube = x.findIndex(v => v > 0);
        assert.ok(Math.abs(sube - 20 * N - fs / 50) <= 2, `sube en la ${sube}`);
      });
      it('en el sentido que llevara, o parado; y sus botones vuelven a ser suyos', () => {
        for (const [transporte, luego] of [[ADELANTE, 31], [ATRAS, 29], [PARADO, 30]]) assert.deepEqual(seOye(toca([SIGUE, [5, seguir([30], 0, { transporte })], [6, papel('solo')]], { pines: { [RELOJ]: pulsos(1, 40, 1000) } }).sale).map(x => x[1]), [...new Set([9, 30, luego])]);
        assert.deepEqual(seOye(toca([SIGUE, [5, seguir([30])], [6, papel('solo')], [8, boton('stepForward')], [9, boton('stepReverse')]]).sale).map(x => x[1]), [9, 30, 31, 30]);
      });
      it('decirle otra vez que siga no le quita los que le faltan', () => {
        assert.deepEqual(seOye(toca([SIGUE, [5, seguir(enOrden(10, 14), 20)], [6, papel('seguidor')]]).sale).map(x => x[1]), enOrden(9, 14));
      });
      it('y al ponerse a seguir, lo que estuviera por contar de antes se cuenta', () => {
        const r = toca([[0, papel('solo', estado(4))], [0, { type: 'setSwitch', switch: 'abKey1', value: true }], [3, boton('stepForward')], [3, papel('seguidor')], [6, seguir([8])]], { pines: { [ACE]: fijo(7) } });
        assert.deepEqual(sinB(r.avisos).map(a => [a.type, a.paso ?? a.value]), [['counter', 5], ['grabado', 5], ['marcha', 5]]);
      });
    });

    // --- Al azar, contra la web, de aviso: cambiando de papel, con pulsos en las cinco entradas, botones (a quien sigue su ventana no se los manda) y avisos que llegan de cualquier manera
    const alAzar = (n) => {
      const a = azar(n * 977), bloques = Math.ceil((LARGO ? 10 : 4) * fs / N), largo = bloques * N, señales = [], gestos = [...DE_ENTRADA, mando('voltageC', 7), { type: 'setClockRate', value: 10 * a() }].map(mensaje => ({ b: 0, mensaje }));
      for (const [k, cada] of [[RELOJ, 3000], [RESET, 90000], [FORWARD, 20000], [REVERSE, 30000], [STOP, 60000]]) {
        const x = new Float32Array(largo); for (let i = 50; i < largo; i += 100 + entero(a, cada)) x.fill(1.25, i, i + 40 + entero(a, 400)); señales.push([x]); gestos.push({ b: 0, enchufa: [k, k] });
      }
      let quien = 'solo', va = 0;
      for (let b = 1; b < bloques; b += 1 + entero(a, 12)) {
        const dado = a(), manda = (mensaje) => gestos.push({ b, mensaje });
        if (dado < 0.04) { const otro = ['solo', 'maestro', 'seguidor', 'seguidor'][entero(a, 4)]; if (otro !== quien) manda(papel(quien = otro)); }
        else if (dado < 0.06 && quien !== 'seguidor') manda(papel(quien, estado(entero(a, PASOS), entero(a, 4), { desborde: a() < 0.2, salida: entero(a, 3), vista: entero(a, 3) })));
        else if (dado < 0.1) { const d = entero(a, 256); manda({ type: 'setMemoria', paso: 16 * entero(a, 64), tanda: 2, datos: Uint8Array.from({ length: 128 }, (_, i) => (i * 7 + d) & 255) }); }
        else if (quien !== 'seguidor') { if (dado < 0.5) manda(boton(['runForward', 'runForward', 'runReverse', 'stepForward', 'stepReverse', 'stop', 'resetSequence', 'masterReset', 'testOP', 'masterReset'][entero(a, 10)])); }
        else {
          const cuantos = a() < 0.5 ? 1 : 1 + entero(a, a() < 0.2 ? 64 : 6), pasos = Array.from({ length: cuantos }, () => (va = a() < 0.05 ? entero(a, PASOS) : (va + 1) % PASOS));
          for (let k = a() < 0.1 ? 4 : 1; k--;) manda(seguir(pasos, cuantos > 1 || a() < 0.1 ? entero(a, 100) : 0, { transporte: entero(a, 4), desborde: a() < 0.1, salida: a() < 0.8 ? EL_PASO : entero(a, 3), vista: entero(a, 3) }));
        }
      }
      return { nombre: `al azar ${n}`, fs, bloques, opciones, semilla: n, señales, gestos };
    };
    it('contra la web, de aviso: repartiendo como ella, lo mismo muestra a muestra y los mismos avisos; y con lo nuestro, los mismos avisos', async (t) => {
      const calcado = compilar({ asan, sabotaje: COMO_LA_WEB }); let seguidos = 0;
      for (let n = 1; n <= SEMILLAS; n++) {
        const c = alAzar(n), web = await enJs(MODULO, c), igual = enC(calcado, MODULO, c), mio = enC(normal, MODULO, c), llano = (r) => r.avisos.map(x => JSON.stringify(x));
        seguidos += c.gestos.filter(g => g.mensaje?.type === 'seguir').length;
        const mal = igual.sale.findIndex((x, i) => x !== web.sale[i]), donde = (i) => ({ bloque: Math.floor(i / N / CANALES), canal: Math.floor(i / N) % CANALES, muestra: i % N, motor: igual.sale[i], web: web.sale[i] });
        assert.ok(mal < 0, `semilla ${n}: ${JSON.stringify(donde(mal))}`); assert.deepEqual(llano(igual), llano(web), `semilla ${n}`);
        const suyos = llano({ avisos: mio.avisos.filter(x => x.type !== 'saltados') }); assert.deepEqual(suyos, llano(web), `semilla ${n}, con lo nuestro`);
      }
      t.diagnostic(`${SEMILLAS} semillas, ${seguidos} avisos seguidos`); assert.ok(seguidos > 20 * SEMILLAS);
    });
  });

  it('lo que no se puede seguir no se entiende, y se dice', () => {
    const nan = Number.NaN, mal = [seguir([]), seguir([1024]), seguir([-1]), seguir([1.5]), seguir([nan]), seguir(enOrden(0, 64)), seguir([1], -1), seguir([1], 1001), seguir([1], nan), seguir([1], 0, { transporte: 4 }), seguir([1], 0, { salida: 3 }), seguir([1], 0, { vista: -1 }), seguir([1], 0, { transporte: 0.5 }), { type: 'seguir' }, papel('otro'), papel('seguidor', estado(1024))];
    for (const m of mal) assert.throws(() => enC(normal, MODULO, { fs: 48000, bloques: 3, opciones, gestos: [papel('seguidor'), m].map(mensaje => ({ b: 1, mensaje })) }), /no entiende el mensaje/, JSON.stringify(m));
    enC(normal, MODULO, { fs: 48000, bloques: 3, opciones, gestos: [papel('seguidor'), seguir(enOrden(0, 63), 1000)].map(mensaje => ({ b: 1, mensaje })) });
  });

  // --- La sala entera: el motor de quien lo lleva, su ventana, su enlace y su sesión, la red, y lo mismo al otro lado
  describe('con la ventana, el enlace y la sesión de la web en medio', () => {
    let piezas, chivato;
    before(async () => {
      chivato = compilar({ asan, sabotaje: CHIVATA });
      await import('../mocks/localStorage.mock.js'); globalThis.window ??= { addEventListener() {}, removeEventListener() {} }; globalThis.document ??= { dispatchEvent() {}, addEventListener() {}, removeEventListener() {} };
      const juntos = await Promise.all(['../../src/assets/js/modules/sequencerModule.js', '../../src/assets/js/sala/enlaceSynthi.js', '../../src/assets/js/sala/sesion.js', '../../src/assets/js/core/pulsados.js', '../../src/assets/js/state/undoRedoManager.js', '../mocks/salaEnMemoria.mock.js'].map(f => import(f)));
      piezas = Object.assign({}, ...juntos);
    });
    after(() => mock.timers.reset());

    /**
     * Uno lo lleva y otro sigue. `hz`, los pulsos por segundo; `tapon(t)`, hasta qué ms no pasa nada de lo que se mande en el ms `t`; `enFila`, que los mensajes no se adelantan, como en la de verdad.
     * Da lo que ha ido contando uno y lo que ha ido dando el otro: [ms, paso]
     */
    function sala({ fs, segundos, hz, red: como = {}, tapon = () => 0, enFila = true, semilla = 1 }) {
      const { SequencerModule, EnlaceSynthi, SesionSala, Pulsados, UndoRedoManager, RelojSimulado, RedEnMemoria, azarDe } = piezas, [suyo, mio] = fs, ENTRA = 4000;
      const a = azarDe(semilla), dura = ENTRA + segundos * 1000, bloques = Math.ceil(dura * suyo / 1000 / N), periodo = Math.round(suyo / hz), gestos = [papel('maestro'), boton('runForward')].map(mensaje => ({ b: 0, mensaje }));
      // Sin llegar al final, que sería quedarse en «ofof»: Reset cada mucho, y parar, y dar la vuelta
      for (let b = 0; b < bloques; b += Math.ceil(Math.min(700 / hz, 6) * suyo / N)) gestos.push({ b, mensaje: boton('resetSequence') }, { b: b + 300 + entero(a, 500), mensaje: boton(a() < 0.5 ? 'runReverse' : 'stop') }, { b: b + 900, mensaje: boton('runForward') });
      const lleva = enC(normal, MODULO, { fs: suyo, bloques, opciones, señales: [[llena(periodo, suyo, i => (i < periodo / 2 ? 1.25 : 0))]], gestos: [{ b: 0, enchufa: [0, RELOJ] }, ...gestos] }, { medir: true }).avisos;
      const reloj = new RelojSimulado(), red = new RedEnMemoria(reloj, { azar: a, retardo: [1, 5] });
      if (enFila) { const ultimo = {}; red._retardo = () => { const t = Math.max(tapon(reloj.t), ultimo.t ?? 0, reloj.t + red.retardo[0] + a() * (red.retardo[1] - red.retardo[0])); ultimo.t = t; return t - reloj.t; }; }
      mock.timers.reset(); mock.timers.enable({ apis: ['setInterval', 'setTimeout'] }); const ahora = mock.method(performance, 'now', () => reloj.t);
      const aparatos = [], aparato = (id, mandar) => {
        const sec = new SequencerModule({ audioCtx: null }, 'sequencer'); sec.workletNode = { port: { postMessage: mandar } };
        const enlace = new EnlaceSynthi({ engine: {}, _sequencerModule: sec, _sequencerSwitchUIs: {}, _sequencerKnobs: {} }, { historial: new UndoRedoManager(), pulsados: new Pulsados() });
        const sesion = new SesionSala({ id, nombre: id, reloj, transporte: red.transporte(id), estado: enlace.leer(), alCambiar: (c) => enlace.aplicar(c), alSustituir: () => enlace.sustituir(), alGesto: (...g) => enlace.gesto(...g), alMaestro: (soy) => enlace.maestro(soy), alMarcha: (d) => enlace.marcha(d) });
        enlace.iniciar(sesion); sesion.entrar(); const x = { sec, enlace, sesion }; aparatos.push(x); return x;
      };
      const oye = [];   // lo que le llega al motor de quien sigue
      const uno = aparato('a', () => {}); let va = 0;
      for (let t = 1; t <= dura; t++) {
        if (t === ENTRA / 2) aparato('b', (mensaje) => oye.push({ b: Math.ceil(reloj.t * mio / 1000 / N), mensaje: structuredClone(mensaje) }));
        if (t === ENTRA) Object.assign(red, como);
        reloj.avanzar(1); mock.timers.tick(1);
        for (; va < lleva.length && (lleva[va].b + 1) * N * 1000 / suyo <= t; va++) uno.sec._handleWorkletMessage(lleva[va]);
      }
      for (const x of aparatos) x.enlace.detener(); ahora.mock.restore(); mock.timers.reset();
      const hasta = Math.ceil(dura * mio / 1000 / N), r = enC(chivato, MODULO, { fs: mio, bloques: hasta, opciones, gestos: [...DE_ENTRADA.map(mensaje => ({ b: 0, mensaje })), ...oye.filter(g => g.b < hasta)].filter(g => g.mensaje.type !== 'setPapel' || g.mensaje.papel === 'seguidor') }, { medir: true }).avisos;
      const dados = r.filter(x => x.type === 'quieto').map(({ turno }) => [Math.floor(turno / 1024) * 1000 / mio, turno % 1024]), contados = [];
      for (const { b, type, paso } of lleva) if (type === 'marcha' && paso !== contados.at(-1)?.[1]) contados.push([b * N * 1000 / suyo, paso]);
      return { contados, dados: dados.filter(([t], i) => t >= ENTRA && (!i || dados[i][1] !== dados[i - 1][1])), saltados: r.filter(x => x.type === 'saltados').reduce((s, x) => s + x.pasos, 0), otros: r.filter(x => x.b && !['quieto', 'saltados'].includes(x.type)).length, avisos: oye.filter(g => g.mensaje.type === 'seguir').length };
    }
    /** Cada paso dado, con el que es: en orden y sin adelantarse. Da cuánto tarda cada uno, en ms, y cuántos no se han dado entre el primero y el último */
    function casar({ contados, dados }) {
      assert.ok(dados.length > 50, 'casi no ha dado pasos');
      for (let i = contados.findLastIndex(([t]) => t <= dados[0][0]); i >= 0; i--) if (contados[i][1] === dados[0][1]) {
        const tarda = []; let k = i - 1, faltan = 0;
        for (const [t, p] of dados) { const antes = k; do k++; while (k < contados.length && contados[k][1] !== p); assert.ok(k < contados.length, `el paso ${p}, a los ${t} ms, no es ninguno de los que quedaban: va hacia atrás o se lo inventa`); faltan += k - antes - 1; tarda.push(t - contados[k][0]); }
        return { tarda, faltan, colean: contados.length - 1 - k };
      }
      assert.fail('no empieza por un paso que le hayan dicho');
    }
    const cuenta = (t, que, r, { tarda, faltan, colean }) => {
      const o = [...tarda].sort((x, y) => x - y), q = (p) => o[Math.floor(p * (o.length - 1))].toFixed(1), fin = tarda.slice(-20).reduce((s, x) => s + x, 0) / 20;
      t.diagnostic(`${que}: ${r.contados.length} pasos contados y ${r.dados.length} dados, en ${r.avisos} avisos; faltan ${faltan}, dice que se ha saltado ${r.saltados}; va detrás ${q(0.5)} ms (de ${q(0)} a ${q(1)}; el 99 %, ${q(0.99)}), y acabando, ${fin.toFixed(1)}; por llegar, ${colean}`);
      return { max: o.at(-1), min: o[0], mediana: Number(q(0.5)), fin };
    };
    const SEG = LARGO ? 600 : 15;

    for (const fs of [[48000, 44100], [44100, 48000]]) for (const [que, hz] of [['a 2 por segundo', 2], ['a 8', 8], ['a 50, el tope del reloj de dentro', 50], ['con un oscilador de fuera, a 500', 500]]) {
      if (hz < 8 && !LARGO || hz === 500 && fs[0] < 48000) continue;
      it(`de ${fs[0]} a ${fs[1]}, ${que}: con la red buena, ni un paso de menos y siempre a la misma distancia`, (t) => {
        const r = sala({ fs, segundos: SEG, hz }), c = casar(r), d = cuenta(t, que, r, c);
        assert.equal(c.faltan, 0); assert.equal(r.saltados, 0); assert.equal(r.otros, 0); assert.ok(d.min > 0, 'se adelanta'); assert.ok(d.max < 75, `hasta ${d.max} ms`); assert.ok(Math.abs(d.fin - d.mediana) < 15, 'se va separando');
      });
      it(`de ${fs[0]} a ${fs[1]}, ${que}: con cortes de hasta medio segundo, llegan tarde y juntos, y no falta ninguno`, (t) => {
        // Cada cuatro segundos no pasa nada en un rato, y luego todo de golpe
        const r = sala({ fs, segundos: SEG, hz: Math.min(hz, 400), red: { retardo: [1, 40] }, tapon: (x) => (x > 4000 && x % 4000 < 500 ? x - x % 4000 + 500 : 0), semilla: 2 }), c = casar(r), d = cuenta(t, que, r, c);
        assert.equal(c.faltan, 0); assert.equal(r.saltados, 0); assert.ok(d.min > 0); assert.ok(d.max < 500 + 275 + 75, `hasta ${d.max} ms`); assert.ok(d.mediana < 100, `${d.mediana}`);
      });
    }
    it('repetidos, desordenados y perdiéndose tres de cada diez: falta alguno, pero ni uno hacia atrás ni inventado, y no se queda colgado', (t) => {
      for (let semilla = 1; semilla <= (LARGO ? 10 : 2); semilla++) {
        const r = sala({ fs: [48000, 44100], segundos: LARGO ? 60 : 15, hz: 20, red: { retardo: [1, 150], perdida: 0.3, repeticion: 0.3 }, enFila: false, semilla }), c = casar(r), d = cuenta(t, `semilla ${semilla}`, r, c);
        assert.ok(c.faltan > 0 && c.faltan < r.contados.length * 0.75); assert.ok(d.max < 3300, `hasta ${d.max} ms`);
      }
    });
    it('si dejan de llegar, se queda donde está; y cuando vuelven, sigue', (t) => {
      const r = sala({ fs: [48000, 48000], segundos: 15, hz: 8, tapon: (x) => (x > 8000 && x < 11000 ? 11000 : 0) }), c = casar(r), d = cuenta(t, 'tres segundos sin red', r, c);
      assert.equal(c.faltan, 0); assert.equal(r.dados.filter(([x]) => x > 8100 && x < 11000).length, 0); assert.ok(d.fin < 60);
    });
  });

  it('no gasta más que el worklet', { skip: !GASTO }, async () => {
    const limpio = compilar(), banco = compilar({ sabotaje: ['sequencer.h', 'if (parado) return;', 'return;'] }), fs = 48000;
    for (const [que, cada, cuantos] of [['parado', 1e6, 1], ['a 8 pasos por segundo', 47, 1], ['a 50', 15, 2], ['a 900', 9, 22]]) {
      let va = 0; const gestos = [...DE_ENTRADA, ...'BCDEF'.split('').map(x => mando(`voltage${x}`, 8)), papel('seguidor', estado(0, ADELANTE))].map(mensaje => ({ b: 0, mensaje }));
      for (let b = 5; b < 3750; b += cada) gestos.push({ b, mensaje: seguir(Array.from({ length: cuantos }, () => (va = (va + 1) % PASOS)), cuantos > 1 ? 24 : 0) });
      const c = { fs, bloques: 3750, opciones, gestos }, g = await gasto(limpio, MODULO, c), nada = (await gasto(banco, MODULO, c)).motor;
      console.log(que, JSON.stringify(g), 'el banco', JSON.stringify(nada));
      assert.ok(g.motor.mediana - nada.mediana <= g.worklet.mediana, que); assert.ok(g.motor.peor - nada.mediana <= g.worklet.peor, `${que}, el bloque más caro`);
    }
  });
});
