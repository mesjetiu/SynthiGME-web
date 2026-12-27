/**
 * El filtro y el secuenciador gastan menos que antes, y suenan IGUAL: la misma entrada pasa por el worklet de ahora y por
 * el congelado (referencia/), y lo que sale ha de ser lo mismo, muestra a muestra y sin tolerancia. También los avisos del
 * secuenciador (de ellos viven el visor, los pilotos y la memoria), en el mismo bloque y en el mismo orden.
 *
 * Si algún día se cambia el sonido a propósito, este test ha de fallar: se copia entonces el worklet nuevo a referencia/.
 */
import { describe, it, before, beforeEach, after } from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';

import { clasesDe } from '../mocks/motorDeAudio.js';
import { filterConfig } from '../../src/assets/js/configs/index.js';
import { opcionesDelWorklet } from '../../src/assets/js/utils/filtroD100.js';

const BLOQUE = 128;
const FS = 48000;
const aqui = (f) => fileURLToPath(new URL(f, import.meta.url));

/** Un azar con el estado a la vista, para que los dos tiren los mismos dados. */
const azar = (semilla) => {
  const f = () => { f.s = (f.s + 0x6D2B79F5) >>> 0; let t = f.s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  f.s = semilla >>> 0;
  return f;
};

let deAntes, deAhora;
const deVerdad = { azar: Math.random, frame: Object.getOwnPropertyDescriptor(globalThis, 'currentFrame'), sr: globalThis.sampleRate };
before(async () => {
  globalThis.sampleRate = FS;
  globalThis.AudioWorkletProcessor = class { constructor() { this.port = { sent: [], postMessage(m) { this.sent.push(structuredClone(m)); } }; } };
  const de = async (carpeta) => ({ ...await clasesDe(aqui(`${carpeta}/synthiFilter.worklet.js`)), ...await clasesDe(aqui(`${carpeta}/sequencer.worklet.js`)) });
  deAntes = await de('referencia');
  deAhora = await de('../../src/assets/js/worklets');
});
beforeEach(() => { globalThis.sampleRate = FS; });
after(() => {
  Math.random = deVerdad.azar;
  globalThis.sampleRate = deVerdad.sr;
  if (deVerdad.frame) Object.defineProperty(globalThis, 'currentFrame', deVerdad.frame); else delete globalThis.currentFrame;
});

/** Los dos a la vez. `bloque(b)` da `{ inputs, parameters, mensajes, salta }`; devuelve lo que ha sonado y lo avisado. */
function comparar(nombre, opciones, canales, bloques, bloque) {
  const gemelos = [deAntes, deAhora].map(c => new c[nombre]({ processorOptions: opciones }));
  const dados = azar(77);
  let frame = 0, pico = 0;
  const avisos = [], sonado = Array.from({ length: canales }, () => new Set());
  Object.defineProperty(globalThis, 'currentFrame', { configurable: true, get: () => frame });
  for (let b = 0; b < bloques; b++) {
    const { inputs = [[]], parameters = {}, mensajes = [], salta = 0 } = bloque(b);
    const desde = dados.s;
    const [antes, ahora] = gemelos.map((p) => {
      dados.s = desde;
      Math.random = dados;
      const sale = [Array.from({ length: canales }, () => new Float32Array(BLOQUE).fill(9))];   // 9: lo que no se escriba, canta
      if (p.port.sent) p.port.sent.length = 0;
      for (const m of mensajes) p.port.onmessage({ data: structuredClone(m) });
      if (salta) p.port.sent?.push('salta');
      const vive = p.process(inputs, sale, parameters);
      return { sale, vive, tirados: dados.s, avisos: p.port.sent ? [...p.port.sent] : [] };
    });
    Math.random = deVerdad.azar;
    for (let c = 0; c < canales; c++) {
      const x = antes.sale[0][c], y = ahora.sale[0][c];
      for (let i = 0; i < BLOQUE; i++) {
        if (!(x[i] === y[i] || (x[i] !== x[i] && y[i] !== y[i]))) assert.fail(`bloque ${b}, canal ${c}, muestra ${i}: antes ${x[i]}, ahora ${y[i]}`);
        pico = Math.max(pico, Math.abs(x[i]) || 0);
        if (sonado[c].size < 9) sonado[c].add(x[i]);
      }
    }
    assert.equal(ahora.vive, antes.vive);
    assert.equal(ahora.tirados, antes.tirados, `bloque ${b}: no han tirado los mismos dados`);
    assert.deepEqual(ahora.avisos, antes.avisos, `bloque ${b}`);
    avisos.push(...antes.avisos);
    frame += BLOQUE * (1 + salta);
  }
  return { pico, avisos, sonado };
}

const llena = (f) => Float32Array.from({ length: BLOQUE }, (_, i) => f(i));

describe('el filtro suena igual que antes, muestra a muestra', () => {
  const seno = (hz, v) => (n) => v * Math.sin(2 * Math.PI * hz * n / FS);
  const ruido = (v, semilla = 5) => { const r = azar(semilla); return () => v * (r() * 2 - 1); };
  /** Cada caso: entrada, corte (unidades de 4 V), respuesta (0 a 10) y nivel (0 a 1), por muestra; un número es un valor quieto. */
  const CASOS = {
    'sin nada enchufado': { cv: 0, response: 5, level: 1 },
    'enchufado y callado': { entra: () => 0, cv: 0, response: 5, level: 1 },
    'ruido, sin resonancia': { entra: ruido(0.5), cv: 0, response: 0, level: 1 },
    'ruido, con resonancia y fuerte': { entra: ruido(1.5), cv: 0.6, response: 6, level: 1 },
    'un seno que choca con todos los topes': { entra: seno(220, 4), cv: 1, response: 8, level: 1 },
    'oscila solo, grave': { cv: -1, response: 10, level: 0.4 },
    'oscila solo, a 1 kHz y al tope': { cv: 0, response: 10, level: 1 },
    'oscila solo, donde se recoge la resonancia (8 a 12 kHz)': { cv: 0.8, response: 10, level: 1 },
    'oscila solo, por encima de lo que se oye': { cv: 3, response: 10, level: 1 },
    'el corte, movido a ritmo de audio': { entra: ruido(0.5), cv: seno(440, 1.2), response: 7, level: 1 },
    'el corte, movido a ritmo de audio, oscilando': { cv: seno(97, 2), response: 10, level: 1 },
    'el corte, a saltos y hasta los extremos': { entra: seno(110, 0.8), cv: (n) => [0, 1.5, -8, 8, 0.7][Math.floor(n / 301) % 5], response: 7.5, level: 1 },
    'el mando de corte, girando': { entra: ruido(0.5), cv: (n) => -2 + n / 24000, response: 4, level: 1 },
    'el mando de respuesta, girando': { entra: seno(330, 0.5), cv: 0.3, response: (n) => (n / 4800) % 10, level: 1 },
    'el mando de nivel, girando hasta cero': { entra: seno(330, 0.5), cv: 0.3, response: 6, level: (n) => Math.max(0, 1 - n / 30000) },
    'nivel a cero': { entra: ruido(1), cv: 0, response: 6, level: 0 },
    'una entrada en estéreo: solo cuenta la primera': { entra: ruido(0.5), segundo: ruido(1, 9), cv: 0, response: 5, level: 1 },
    'una muestra rota, y se recupera': { entra: (n) => (n === 5000 ? NaN : n === 20000 ? Infinity : 0.3 * Math.sin(n / 20)), cv: (n) => (n === 9000 ? NaN : 0.1), response: 7, level: 1 },
  };
  const bloqueDe = ({ entra, segundo, cv, response, level }) => (b) => {
    const de = (f, k) => (typeof f === 'function' ? (k ? new Float32Array([f(b * BLOQUE)]) : llena(i => f(b * BLOQUE + i))) : new Float32Array([f]));
    return {
      inputs: [entra ? [de(entra), ...(segundo ? [de(segundo)] : [])] : []],
      parameters: { cutoffControl: de(cv), response: de(response, true), level: de(level) }
    };
  };

  for (const [tipo, banco] of Object.entries({ bajo: filterConfig.lowPass, alto: filterConfig.highPass })) {
    for (const [caso, que] of Object.entries(CASOS)) {
      it(`paso ${tipo}: ${caso}`, () => {
        const { pico } = comparar('synthi-filter', opcionesDelWorklet(banco), 1, 300, bloqueDe(que));
        if (que.level === 0) assert.equal(pico, 0); else assert.ok(pico > 1e-7, 'no ha sonado nada: así no se comprueba nada');
      });
    }

    it(`paso ${tipo}: todo a la vez y a lo loco, a 44,1 kHz, durmiéndose y despertando`, () => {
      globalThis.sampleRate = 44100;
      const r = azar(31);
      let caso = CASOS['sin nada enchufado'];
      const claves = Object.values(CASOS);
      comparar('synthi-filter', opcionesDelWorklet(banco), 1, 900, (b) => {
        if (b % 15 === 0) caso = { ...claves[Math.floor(r() * claves.length)], cv: claves[Math.floor(r() * claves.length)].cv, response: r() * 10 };
        const mensajes = b % 100 === 60 ? [{ type: 'setDormant', dormant: true }] : b % 100 === 70 ? [{ type: 'setDormant', dormant: false }] : [];
        return { ...bloqueDe(caso)(b), mensajes: b === 899 ? [{ type: 'stop' }] : mensajes };
      });
    });
  }
});

describe('el secuenciador hace lo mismo que antes, muestra a muestra y aviso a aviso', () => {
  const RELOJ = 0, RESET = 1, ADELANTE = 2, ATRAS = 3, PARA = 4, ACE = 5, BDF = 6, LLAVE = 7;
  const boton = (value) => ({ type: 'button', value });
  const rueda = (value) => ({ type: 'setClockRate', value });
  const GRABAR = ['abKey1', 'b', 'cdKey2', 'd', 'efKey3', 'f', 'key4'];
  const graba = (si) => GRABAR.map(s => ({ type: 'setSwitch', switch: s, value: si }));
  const MANDOS = ['voltageA', 'voltageB', 'voltageC', 'voltageD', 'voltageE', 'voltageF', 'key1', 'key2', 'key3', 'key4'].map((knob, i) => ({ type: 'setKnob', knob, value: i < 6 ? 9 - i : 2 + i / 2 }));
  const cuadrada = (hz) => (n) => ((n * hz / FS) % 1 < 0.5 ? 1.25 : 0);

  /** `tomas`: por entrada, una función de la muestra. `mensajes`: por bloque. */
  const correr = (bloques, tomas = {}, mensajes = {}) => comparar('sequencer', undefined, 13, bloques, (b) => ({
    inputs: Array.from({ length: 8 }, (_, k) => (tomas[k] ? [llena(i => tomas[k](b * BLOQUE + i))] : [])),
    mensajes: typeof mensajes === 'function' ? mensajes(b) : mensajes[b] ?? []
  }));
  const cuenta = (avisos, tipo) => avisos.filter(m => m.type === tipo).length;

  it('parado y sin pines: corre el reloj de dentro, con el mando quieto y girando', () => {
    const { sonado } = correr(900, {}, (b) => (b % 40 === 0 ? [rueda((b / 40) % 11)] : []));
    assert.deepEqual([...sonado[12]].sort(), [0, 1.25]);
  });

  it('con el reloj de fuera, grabando, borrando y tocando lo grabado, y con saltos', () => {
    const tomas = { [RELOJ]: cuadrada(180), [ACE]: (n) => 0.8 + 0.8 * Math.sin(n / 3000), [BDF]: (n) => (n % 9000) / 6000, [LLAVE]: (n) => (n % 5000 < 2500 ? 1.25 : 0) };
    const { avisos, sonado } = correr(1500, tomas, {
      0: [...MANDOS, rueda(9), ...graba(true), boton('runForward')],
      400: [...graba(false), boton('resetSequence')],
      700: [boton('runReverse')],
      800: [boton('masterReset')], 820: [boton('runForward')],
      900: [...graba(true)], 950: [...graba(false), boton('runReverse')],
      1100: [{ type: 'setMemoria', paso: 16, tanda: 3, datos: Uint8Array.from({ length: 256 }, (_, i) => i) }, boton('resetSequence'), boton('runForward')],
      1300: [boton('stop')], 1310: [boton('stepForward')], 1320: [boton('stepReverse')], 1340: [boton('testOP')], 1400: [boton('masterReset')]
    });
    assert.ok(cuenta(avisos, 'grabado') > 100 && cuenta(avisos, 'counter') > 400 && sonado[2].size > 5);
  });

  it('con su propio reloj de vuelta por el pin 88 → 51, a todas las velocidades, y con Stop Clock', () => {
    // La realimentación llega un bloque tarde: la hace aquí un reloj igual que el de dentro
    let fase = 0;
    const { avisos } = correr(3000, { [RELOJ]: () => { fase = (fase + 47 / FS) % 1; return fase < 0.5 ? 1.25 : 0; } },
      (b) => [...(b === 0 ? [...MANDOS, boton('runForward')] : []), ...(b % 300 === 100 ? [{ type: 'setRunClock', value: false }] : []), ...(b % 300 === 200 ? [{ type: 'setRunClock', value: true }] : [])]);
    assert.ok(cuenta(avisos, 'tick') > 200);
  });

  it('las cuatro entradas de transporte a la vez, con pulsos de una muestra, en el borde del bloque y repicando', () => {
    const pulso = (cada, en, ancho) => (n) => (n % cada >= en && n % cada < en + ancho ? 1.25 : 0);
    const repica = (cada) => (n) => (n % cada < 200 ? (n % 2 ? 1.25 : 0) : 0);
    const { avisos } = correr(2500, {
      [RELOJ]: repica(1111), [RESET]: pulso(12800, 127, 1), [ADELANTE]: pulso(4001, 0, 30), [ATRAS]: pulso(9001, 50, 400), [PARA]: repica(17001)
    }, { 0: MANDOS });
    assert.ok(cuenta(avisos, 'reset') > 10 && cuenta(avisos, 'counter') > 100);
  });

  it('sonido corriente, ruido y muestras rotas por las entradas de pulsos', () => {
    const r = azar(3);
    const { avisos } = correr(1500, {
      [RELOJ]: (n) => 0.6 * Math.sin(n / 7), [RESET]: () => r() * 0.2505, [ADELANTE]: () => r() * 2 - 1, [ATRAS]: (n) => (n % 700 === 3 ? NaN : 0.25), [PARA]: (n) => 0.125 + (n % 3000 === 0 ? 1 : 0)
    }, { 0: [...MANDOS, ...graba(true)] });
    assert.ok(cuenta(avisos, 'tick') > 1000);
  });

  it('llega al último paso y pone «ofof», y de vuelta por debajo de cero', () => {
    const { avisos } = correr(3400, { [RELOJ]: cuadrada(900) }, {
      0: [...MANDOS, { type: 'setMemoria', paso: 0, tanda: 1, datos: Uint8Array.from({ length: 8192 }, (_, i) => (i * 37) % 256) }, boton('runForward')], 1000: [boton('runReverse')]
    });
    assert.ok(cuenta(avisos, 'overflow') > 1);
  });

  it('siguiendo a otro, y al dejar de seguirlo', () => {
    const { avisos } = correr(1200, { [RELOJ]: cuadrada(60), [RESET]: cuadrada(1) }, (b) => {
      if (b === 0) return [...MANDOS, { type: 'setPapel', papel: 'seguidor' }];
      if (b === 800) return [{ type: 'setPapel', papel: 'maestro' }];
      return b < 800 && b % 20 === 0 ? [{ type: 'seguir', pasos: [b, b + 1, b + 2].map(x => x % 1024), ms: 40, transporte: 1, desborde: false, vista: 0, salida: b % 60 ? 0 : 1 }] : [];
    });
    assert.ok(cuenta(avisos, 'tick') > 10);
  });

  it('dormido, apartado del sonido un rato y al volver', () => {
    correr(1200, { [RELOJ]: (n) => (n < 60000 ? 0 : cuadrada(30)(n)) }, {
      0: [...MANDOS, boton('runForward')], 50: [{ type: 'setDormant', value: true }], 60: [{ type: 'avisaQuieto', turno: 1 }], 200: [rueda(7)], 300: [{ type: 'setDormant', value: false }],
      700: [{ type: 'setDormant', value: true }], 800: [{ type: 'avisaQuieto', turno: 2 }], 900: [{ type: 'setDormant', value: false }]
    });
    comparar('sequencer', undefined, 13, 400, (b) => ({
      inputs: Array.from({ length: 8 }, () => []), salta: b === 100 ? 777 : 0,
      mensajes: b === 0 ? [rueda(6.3), { type: 'setDormant', value: true }] : b === 100 ? [{ type: 'avisaQuieto', turno: 5 }] : b === 200 ? [{ type: 'setDormant', value: false }] : []
    }));
  });

  it('a lo loco: ocho partidas con entradas, mandos y botones al azar', () => {
    for (let partida = 1; partida <= 8; partida++) {
      const r = azar(partida * 1009);
      const uno = (lista) => lista[Math.floor(r() * lista.length)];
      const SEÑALES = [null, null, () => 0, () => 0.25, () => 0.125, () => 1.25, cuadrada(5), cuadrada(50), cuadrada(1700), (n) => Math.sin(n / 40), () => r() * 0.4, (n) => (n % 128 === 127 ? 1 : 0), (n) => (n % 128 === 0 ? 1 : 0)];
      const tomas = {};
      const { avisos } = comparar('sequencer', undefined, 13, 1500, (b) => {
        if (b % 25 === 0) tomas[Math.floor(r() * 8)] = uno(SEÑALES);
        const mensajes = b === 0 ? [...MANDOS] : [];
        if (r() < 0.05) mensajes.push(uno([rueda(r() * 10), boton('runForward'), boton('runForward'), boton('runReverse'), boton('stop'), boton('resetSequence'), boton('masterReset'), boton('stepForward'),
          boton('stepReverse'), boton('testOP'), { type: 'setRunClock', value: r() < 0.7 }, { type: 'setSwitch', switch: uno(GRABAR), value: r() < 0.5 }, { type: 'setKnob', knob: uno(MANDOS).knob, value: r() * 10 },
          { type: 'setDormant', value: r() < 0.3 }, { type: 'setPapel', papel: uno(['solo', 'maestro', 'seguidor']) }, { type: 'setPapel', papel: 'solo' }]));
        return { inputs: Array.from({ length: 8 }, (_, k) => (tomas[k] ? [llena(i => tomas[k](b * BLOQUE + i))] : [])), mensajes };
      });
      assert.ok(avisos.length > 20);
    }
  });
});
