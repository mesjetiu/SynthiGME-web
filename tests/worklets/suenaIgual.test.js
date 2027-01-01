/**
 * El filtro, el secuenciador y la envolvente gastan menos que antes, y suenan IGUAL: la misma entrada pasa por el worklet de ahora y por
 * el congelado (referencia/), y lo que sale ha de ser lo mismo, muestra a muestra y sin tolerancia. También los avisos del
 * secuenciador y de la envolvente (de ellos viven el visor, los pilotos y la memoria), en el mismo bloque y en el mismo orden.
 *
 * A la envolvente y al filtro, además, se los mira (utils/mirilla.js) a ratos: entonces cuentan por dónde van, y suenan igual; sin mirarlos, ni
 * un aviso de más.
 *
 * Si algún día se cambia el sonido a propósito, este test ha de fallar: se copia entonces el worklet nuevo a referencia/.
 */
import { describe, it, before, beforeEach, after } from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';

import { clasesDe } from '../mocks/motorDeAudio.js';
import { filterConfig, envelopeShaperConfig } from '../../src/assets/js/configs/index.js';
import { opcionesDelWorklet, polo, voltiosDeFrecuencia } from '../../src/assets/js/utils/filtroD100.js';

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
  const de = async (carpeta) => ({ ...await clasesDe(aqui(`${carpeta}/synthiFilter.worklet.js`)), ...await clasesDe(aqui(`${carpeta}/sequencer.worklet.js`)),
    ...await clasesDe(aqui(`${carpeta}/envelopeShaper.worklet.js`)) });
  deAntes = await de('referencia');
  deAhora = await de('../../src/assets/js/worklets');
});
beforeEach(() => { globalThis.sampleRate = FS; });
after(() => {
  Math.random = deVerdad.azar;
  globalThis.sampleRate = deVerdad.sr;
  if (deVerdad.frame) Object.defineProperty(globalThis, 'currentFrame', deVerdad.frame); else delete globalThis.currentFrame;
});

/**
 * Los dos a la vez. `bloque(b)` da `{ inputs, parameters, mensajes, salta }`; devuelve lo que ha sonado y lo avisado.
 * `canales`, los de la única salida; o una lista, los de cada una (en `sonado`, seguidos).
 */
function comparar(nombre, opciones, canales, bloques, bloque, tam = BLOQUE) {
  const forma = [canales].flat();
  const total = forma.reduce((a, b) => a + b);
  const gemelos = [deAntes, deAhora].map(c => new c[nombre]({ processorOptions: opciones }));
  const dados = azar(77);
  let frame = 0, pico = 0, mirada = false;
  const avisos = [], vistas = [], cuando = [], sonado = Array.from({ length: total }, () => new Set());
  Object.defineProperty(globalThis, 'currentFrame', { configurable: true, get: () => frame });
  for (let b = 0; b < bloques; b++) {
    const { inputs = [[]], parameters = {}, mensajes = [], salta = 0, mira } = bloque(b);
    const desde = dados.s;
    const [antes, ahora] = gemelos.map((p) => {
      dados.s = desde;
      Math.random = dados;
      const sale = forma.map(k => Array.from({ length: k }, () => new Float32Array(tam).fill(9)));   // 9: lo que no se escriba, canta
      if (p.port.sent) p.port.sent.length = 0;
      for (const m of mensajes) p.port.onmessage({ data: structuredClone(m) });
      if (mira !== undefined && p === gemelos[1]) p.port.onmessage({ data: { type: 'mirar', value: mira } });
      if (salta) p.port.sent?.push('salta');
      const vive = p.process(inputs, sale, parameters);
      return { sale: sale.flat(), vive, tirados: dados.s, avisos: p.port.sent ? [...p.port.sent] : [] };
    });
    Math.random = deVerdad.azar;
    for (let c = 0; c < total; c++) {
      const x = antes.sale[c], y = ahora.sale[c];
      for (let i = 0; i < tam; i++) {
        if (!(x[i] === y[i] || (x[i] !== x[i] && y[i] !== y[i]))) assert.fail(`bloque ${b}, canal ${c}, muestra ${i}: antes ${x[i]}, ahora ${y[i]}`);
        pico = Math.max(pico, Math.abs(x[i]) || 0);
        if (sonado[c].size < 9) sonado[c].add(x[i]);
      }
    }
    assert.equal(ahora.vive, antes.vive);
    assert.equal(ahora.tirados, antes.tirados, `bloque ${b}: no han tirado los mismos dados`);
    mirada = mira ?? mirada;
    const suyas = mirada ? ahora.avisos.filter(m => m.type === 'aqui') : [];
    vistas.push(...suyas);
    cuando.push(...suyas.map(() => b));
    assert.deepEqual(ahora.avisos.filter(m => !suyas.includes(m)), antes.avisos, `bloque ${b}`);
    avisos.push(...antes.avisos);
    frame += tam * (1 + salta);
  }
  return { pico, avisos, sonado, vistas, cuando };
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
        return { ...bloqueDe(caso)(b), mensajes: b === 899 ? [{ type: 'stop' }] : mensajes, mira: b % 90 === 20 ? true : b % 90 === 75 ? false : undefined };
      });
    });

    // El mando a 6 y un cable que le suma lo suyo (voltios; uno, una octava)
    const CABLES = {
      'despacio': (n) => 2 * Math.sin(2 * Math.PI * 0.7 * n / FS),
      'deprisa': (n) => 1.5 * Math.sin(2 * Math.PI * 9 * n / FS),
      'a ritmo de audio': (n) => 2 * Math.sin(2 * Math.PI * 440 * n / FS),
      'a saltos, también de una muestra': (n) => [0, 3, -2.5, 1][Math.floor(n / 4001) % 4] + (n % 9973 === 0 ? 2 : 0),
      'más allá de lo que da el filtro': (n) => 30 * Math.sin(2 * Math.PI * 0.9 * n / FS)
    };
    for (const [como, cable] of Object.entries(CABLES)) {
      it(`paso ${tipo}: mirado, con un cable que mueve el corte ${como}, dice por dónde va`, () => {
        const cv = (n) => (voltiosDeFrecuencia(6) + cable(n)) / 4;
        const [DESDE, HASTA, BLOQUES] = [50, 650, 700];
        const { vistas, cuando } = comparar('synthi-filter', opcionesDelWorklet(banco), 1, BLOQUES, (b) => ({
          ...bloqueDe({ entra: ruido(0.5), cv, response: 6, level: 1 })(b), mira: b === DESDE ? true : b === HASTA ? false : undefined
        }));
        const herzios = (v) => polo(banco, 5, v);
        let desde = DESDE;
        vistas.forEach(({ min, max }, i) => {
          const suyo = Array.from({ length: (cuando[i] + 1 - desde) * BLOQUE }, (_, k) => cv(desde * BLOQUE + k) * 4);
          for (const [dice, es] of [[min, Math.min(...suyo)], [max, Math.max(...suyo)]]) {
            assert.ok(Math.abs(herzios(dice) / herzios(es) - 1) < 0.01, `aviso ${i}: dice ${herzios(dice)} Hz y son ${herzios(es)}`);
          }
          desde = cuando[i] + 1;
        });
        assert.equal(cuando[0], DESDE, 'lo primero, en cuanto se le mira');
        assert.ok(cuando.at(-1) < HASTA);
        const segundos = (HASTA - DESDE) * BLOQUE / FS;
        assert.ok(vistas.length <= segundos * 63 + 1, `${vistas.length} avisos en ${segundos} s`);
        if (como !== 'a saltos, también de una muestra') assert.ok(vistas.length > segundos * 55, `solo ${vistas.length} avisos`);
      });
    }

    it(`paso ${tipo}: mirado y quieto, lo dice una vez; dormido, que no se sabe; y al despertar, otra vez`, () => {
      const { vistas, cuando } = comparar('synthi-filter', opcionesDelWorklet(banco), 1, 300, (b) => ({
        ...bloqueDe({ entra: ruido(0.5), cv: 0.25, response: 6, level: 1 })(b), mira: b === 10 || b === 220 ? true : b === 200 ? false : undefined,
        mensajes: b === 100 || b === 210 ? [{ type: 'setDormant', dormant: true }] : b === 150 || b === 250 ? [{ type: 'setDormant', dormant: false }] : []
      }));
      assert.deepEqual(vistas.map(({ min, max }) => [min, max]), [[1, 1], [null, null], [1, 1], [null, null], [1, 1]]);
      assert.deepEqual(cuando, [10, 100, 150, 220, 250]);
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

describe('la envolvente hace lo mismo que antes, muestra a muestra y aviso a aviso', () => {
  const [SENAL, DISPARO, PUERTA, DELAY, ATTACK, DECAY, SUSTAIN, RELEASE] = [0, 1, 2, 3, 4, 5, 6, 7];
  const MODOS = { 'Gated F/R': 0, 'Free Run': 1, Gated: 2, Triggered: 3, Hold: 4 };
  const opciones = { circuito: envelopeShaperConfig.circuito, logBase: envelopeShaperConfig.signalLevelCurve.logBase, ramps: envelopeShaperConfig.ramps };
  const pon = (type, value) => ({ type, value });
  const mandos = ({ delay = 0, attack = 2, decay = 3, sustain = 5, release = 3, env = 5, nivel = 8 } = {}) => [pon('setDelay', delay), pon('setAttack', attack), pon('setDecay', decay),
    pon('setSustain', sustain), pon('setRelease', release), pon('setEnvelopeLevel', env), pon('setSignalLevel', nivel)];
  const llave = (cada, dura, v = 1.25, en = 0) => (n) => (n >= en && (n - en) % cada < dura ? v : 0);
  const seno = (hz, v) => (n) => v * Math.sin(2 * Math.PI * hz * n / FS);

  /** `tomas`: por entrada, una función de la muestra. `mensajes`: por bloque, o una función del bloque. */
  const correr = (bloques, tomas = {}, mensajes = {}, tam = BLOQUE) => {
    const una = (mira) => comparar('envelope-shaper', opciones, [1, 1], bloques, (b) => ({
      inputs: Array.from({ length: 8 }, (_, k) => (tomas[k] ? [Float32Array.from({ length: tam }, (_, i) => tomas[k](b * tam + i))] : [])),
      mensajes: typeof mensajes === 'function' ? mensajes(b) : mensajes[b] ?? [],
      mira: mira(b)
    }), tam);
    const sola = una(() => undefined);
    const conMirilla = una((b) => (b % 90 === 3 ? true : b % 90 === 80 ? false : undefined));
    assert.ok(conMirilla.vistas.length > 2, 'mirándola, no cuenta nada');
    assert.equal(sola.vistas.length, 0);
    return sola;
  };
  const pilotos = (avisos) => avisos.filter(m => m.type === 'active').length;
  /** Que la prueba pruebe algo: han salido la envolvente y la señal, y el piloto ha cambiado. */
  const haSonado = ({ avisos, sonado }, { senal = true, piloto = 2 } = {}) => {
    assert.ok(sonado[0].size > 5, 'la envolvente no se ha movido');
    assert.equal(sonado[1].size > 5, senal, 'la señal');
    assert.ok(pilotos(avisos) >= piloto, `el piloto ha cambiado ${pilotos(avisos)} veces`);
  };

  for (const [nombre, modo] of Object.entries(MODOS)) {
    const pone = (o) => [pon('setMode', modo), ...mandos(o)];
    /** En Free Run el piloto no se apaga entre ciclos tan cortos; y en Hold se queda encendido. */
    const piloto = modo === MODOS['Free Run'] || modo === MODOS.Hold ? 1 : 2;

    it(`${nombre}: la llave, con señal y sin ella`, () => {
      haSonado(correr(1500, { [PUERTA]: llave(24000, 9001, 1.25, 700), [SENAL]: seno(220, 1) }, { 0: pone() }), { piloto });
      haSonado(correr(1500, { [PUERTA]: llave(24000, 9001, 1.25, 700) }, { 0: pone() }), { senal: false, piloto });
    });

    it(`${nombre}: el pulsador, también pulsado y soltado de golpe, y dos veces en un bloque`, () => {
      const r = correr(2200, { [SENAL]: seno(330, 0.7) }, {
        0: pone({ attack: 1, decay: 2, release: 2 }), 100: [pon('gate', true)], 300: [pon('gate', false)], 700: [pon('gate', true), pon('gate', false)],
        1200: [pon('gate', true), pon('gate', false), pon('gate', true)], 1201: [pon('gate', true)], 1203: [pon('gate', false)], 1204: [pon('gate', true)], 1700: [pon('gate', false)],
        1900: [pon('setAttack', 0), pon('gate', true), pon('gate', false)], 1901: [pon('gate', true)], 1903: [pon('gate', false)]      // la segunda llega con la primera sin acabar
      });
      haSonado(r, { piloto });
    });

    it(`${nombre}: disparos dentro del bloque, de una muestra, en el borde y repicando, con y sin Delay`, () => {
      for (const delay of [0, 3.5, 5.2]) {
        const r = correr(1500, { [PUERTA]: (n) => (n % 9001 < 1 || n % 12800 === 127 || n % 12800 === 6400 || (n % 40000 < 300 && n % 2) ? 1.25 : 0), [SENAL]: seno(500, 1) },
          { 0: pone({ delay, attack: 0, decay: 1, sustain: 2, release: 0.5 }) });
        // En los modos con puerta, un disparo de una muestra se va antes de que acabe el Delay
        if (delay === 0 && modo !== MODOS.Gated && modo !== MODOS['Gated F/R']) haSonado(r, { piloto: 1 });
      }
    });

    it(`${nombre}: disparada por el sonido del panel 5, con un toque que se apaga`, () => {
      const toque = (n) => 1.2 * Math.exp(-(n % 48000) / 6000) * Math.sin(n / 11);
      haSonado(correr(1500, { [DISPARO]: toque, [SENAL]: toque }, { 0: pone() }), { piloto });
      // Y el pin, quitado a medio toque: lo que quede en los condensadores se va solo
      correr(1500, { [DISPARO]: (n) => (n % 30000 < 9000 ? Math.sin(n / 11) * (n % 30000 < 8900 ? 1 : 0.02) : 0) }, { 0: pone() });
    });

    it(`${nombre}: los mandos, girando a mitad`, () => {
      const tipos = ['setDelay', 'setAttack', 'setDecay', 'setSustain', 'setRelease', 'setEnvelopeLevel', 'setSignalLevel'];
      const r = azar(modo + 41);
      haSonado(correr(2500, { [PUERTA]: llave(15000, 7000), [SENAL]: seno(150, 1) }, (b) => (b === 0 ? pone() : b % 7 === 0
        ? [pon(tipos[Math.floor(r() * 7)], b % 5 ? r() * 4 : r() * 12 - 1)] : [])), { piloto: 1 });
    });

    it(`${nombre}: el panel 6 mueve los tiempos, el sustain y el Delay, de a una y todos a la vez`, () => {
      const CV = { [DELAY]: seno(3, 0.8), [ATTACK]: seno(5, 0.6), [DECAY]: seno(40, 1), [SUSTAIN]: seno(7, 1.5), [RELEASE]: seno(440, 0.7) };
      for (const cv of [...Object.keys(CV).map(k => ({ [k]: CV[k] })), CV]) {
        correr(500, { ...cv, [PUERTA]: llave(12000, 5000), [SENAL]: seno(220, 1) }, { 0: pone({ delay: 1, attack: 1.5, decay: 1.5, release: 1 }) });
      }
      // Quietas, que es lo corriente: una tensión de un teclado o del secuenciador
      haSonado(correr(900, { [DECAY]: () => 0.3, [SUSTAIN]: (n) => (n < 50000 ? 0.2 : -0.6), [RELEASE]: () => -0.2, [PUERTA]: llave(12000, 5000), [SENAL]: seno(220, 1) }, { 0: pone({ attack: 1 }) }), { piloto });
    });
  }

  it('Free Run a toda velocidad, que se oye como un tono, y con la señal topando', () => {
    for (const [attack, decay, sustain, release] of [[0, 0, 0, 0], [0, 0.5, 3, 0], [1, 0, 10, 1], [0.3, 1, 0, 0.2]]) {
      haSonado(correr(600, { [SENAL]: seno(700, 4) }, { 0: [pon('setMode', 1), ...mandos({ attack, decay, sustain, release, nivel: 10 })] }), { piloto: 1 });
    }
  });

  it('el nivel de la envolvente en negativo y a cero, el de la señal a cero, y el sustain a tope', () => {
    for (const [env, nivel, sustain] of [[-5, 10, 10], [0, 5, 5], [2.5, 0, 0]]) correr(700, { [SENAL]: seno(200, 2.5), [PUERTA]: llave(20000, 12000) }, { 0: mandos({ env, nivel, sustain }) });
  });

  it('el selector, de un modo a otro con la nota sonando', () => {
    haSonado(correr(3000, { [PUERTA]: llave(30000, 17000), [SENAL]: seno(220, 1) }, (b) => (b === 0 ? mandos() : b % 61 === 0 ? [pon('setMode', (b / 61 * 3) % 5)] : [])));
  });

  it('llega al reposo, se queda quieta con y sin silencio enchufado, contesta y despierta', () => {
    const toca = (n) => (n < 6000 || (n > 200000 && n < 206000) ? 1.25 : 0);
    for (const tomas of [{ [PUERTA]: toca }, { [PUERTA]: toca, [SENAL]: () => 0 }, { [PUERTA]: toca, [SENAL]: (n) => (n < 100000 ? Math.sin(n / 30) : 0), [DECAY]: () => 0 }]) {
      const { avisos } = correr(2600, tomas, { 0: mandos({ attack: 0, decay: 1, release: 0.5 }), 20: [{ type: 'avisaQuieto', turno: 1 }], 1000: [{ type: 'avisaQuieto', turno: 2 }], 1200: [pon('setSignalLevel', 3), pon('setEnvelopeLevel', 1)],
        1400: [{ type: 'avisaQuieto', turno: 3 }], 2300: [pon('gate', true), pon('gate', false)], 2400: [{ type: 'avisaQuieto', turno: 4 }] });
      assert.ok(avisos.some(m => m.type === 'quieto') && pilotos(avisos) >= 6, 'no ha llegado a quedarse quieta');
    }
    const { avisos } = correr(400, {}, { 100: [{ type: 'stop' }] });     // y parada del todo
    assert.equal(avisos.length, 0);
  });

  it('muestras rotas por cada entrada, y se recupera', () => {
    for (let k = 0; k < 8; k++) for (const rota of [NaN, Infinity, -Infinity]) {
      correr(260, { [SENAL]: seno(220, 1), [PUERTA]: llave(9000, 4000), ...{ [k]: (n) => (n === 5000 || n === 14007 ? rota : k < 2 ? Math.sin(n / 30) : k === 2 ? llave(9000, 4000)(n) : 0.1) } }, { 0: mandos({ attack: 1, decay: 1, release: 1 }) });
    }
  });

  it('a lo loco: veinte partidas con entradas, mandos, modos y pulsaciones al azar, con otros bloques y a 44,1 kHz', () => {
    const TIPOS = ['setDelay', 'setAttack', 'setDecay', 'setSustain', 'setRelease', 'setEnvelopeLevel', 'setSignalLevel'];
    let cambios = 0;
    for (let partida = 1; partida <= 20; partida++) {
      if (partida === 16) globalThis.sampleRate = 44100;
      const r = azar(partida * 2003);
      const uno = (lista) => lista[Math.floor(r() * lista.length)];
      const SEÑALES = [null, null, null, () => 0, () => 0.31, () => -0.5, () => 1.25, llave(5000, 2100), llave(700, 90), llave(128, 1), (n) => (n % 128 === 127 ? 1 : 0), seno(90, 0.4), seno(1300, 3), () => r() * 2 - 1, (n) => (n % 30000) / 20000];
      const tomas = {};
      const { avisos } = correr(1200, tomas, (b) => {
        if (b % 20 === 0) { const k = Math.floor(r() * 8), f = uno(SEÑALES); if (f) tomas[k] = f; else delete tomas[k]; }
        const mensajes = b === 0 ? mandos({ delay: r() * 3, attack: r() * 4, decay: r() * 4, sustain: r() * 10, release: r() * 4 }) : [];
        if (r() < 0.06) mensajes.push(uno([pon('setMode', Math.floor(r() * 5)), pon('gate', true), pon('gate', false), pon(uno(TIPOS), r() * (r() < 0.7 ? 4 : 11)), { type: 'avisaQuieto', turno: b }]));
        return mensajes;
      }, [BLOQUE, BLOQUE, 64, 512][partida % 4]);
      cambios += pilotos(avisos);
    }
    assert.ok(cambios > 200, `el piloto solo ha cambiado ${cambios} veces`);
  });
});
