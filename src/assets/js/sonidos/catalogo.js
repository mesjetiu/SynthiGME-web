/**
 * Los sonidos de ejemplo: montajes enteros, listos para abrir y tocar. Salen de los montajes de los manuales
 * (Handbook for Synthi 100 y Synthi Educational Handbook), puestos por el nombre de cada cosa y con los valores
 * de este instrumento, que no es el de los libros. Los textos, en i18n (ver `textoDe`).
 *
 * Cada uno:
 *   id         el de la dirección (?sonido=<id>): no se cambia
 *   para       'solo' (suena al abrirlo), 'teclado' o 'secuenciador'
 *   fuente     { libro: 'handbook' | 'educational', paginas } las impresas
 *   mandos     lo que cambia respecto a como sale de fábrica: clave de sala/mandos.js → valor
 *   pines      [matriz, origen, destino, color?], con los nombres de tutoriales/filas.js
 *   grabado    lo que lleva el secuenciador en la memoria: ver sonidos/memoria.js
 *   prueba     lo que se le hace al medirlo (design/sonidos/medir.mjs y su test): teclas o mandos
 *
 * El nivel de los faders está en la respuesta lineal, la que viene puesta: la otra se traduce al abrir.
 *
 * @module sonidos/catalogo
 */

import { voltiosDe } from './memoria.js';

/** El dial de un oscilador que da esos hercios, en HI: 250 en el 6, y 1,6 octavas por división. */
const hz = (f) => Math.round((6 + Math.log2(f / 250) / 1.6) * 1000) / 1000;
/** Lo mismo en LO, para los lentos. */
const lento = (f) => Math.round((6 + Math.log2(f / 0.678) / 1.6) * 1000) / 1000;

/** Un canal de salida abierto. */
const canal = (n, level, pan = 0, filter = 0) => ({ [`salida/${n}/power`]: true, [`salida/${n}/level`]: level, [`salida/${n}/pan`]: pan, [`salida/${n}/filter`]: filter });
/** Un módulo con sus mandos. */
const de = (modulo, mandos) => Object.fromEntries(Object.entries(mandos).map(([k, v]) => [`${modulo}/${k}`, v]));

/** El reloj del secuenciador, en pasos por segundo: de 0,1 a 50 en todo el mando. */
const reloj = (f) => Math.round(10 * Math.log(f / 0.1) / Math.log(500) * 100) / 100;
/** Lo que vibra un do de 36 del teclado, a 0 V. */
const DO = 65.41;
/** Una pista, de una nota cada dos pasos: el primero la dispara y el segundo la suelta. */
const doble = (...v) => v.flatMap(x => [x, x]);
const notas = (...n) => doble(...n.map(voltiosDe));
const golpes = (l) => [...l].map(x => `${x}.`).join('');

export const PARA = Object.freeze(['solo', 'teclado', 'secuenciador']);

export const SONIDOS = Object.freeze([
  {
    // Ruido por dos filtros a punto de oscilar, que llevan arriba y abajo tres osciladores lentos
    id: 'viento',
    para: 'solo',
    fuente: { libro: 'handbook', paginas: [28, 53] },
    mandos: {
      ...de('ruido/1', { colour: 5, level: 8 }), ...de('ruido/2', { colour: 3, level: 8 }),
      ...de('lp/1', { frequency: 4.7, response: 5.6, level: 8 }), ...de('lp/2', { frequency: 4.2, response: 5.2, level: 8 }),
      ...de('osc/10', { range: 'lo', frequency: lento(0.13), triangleLevel: 0.72 }), ...de('osc/11', { range: 'lo', frequency: lento(0.21), triangleLevel: 0.72 }),
      ...de('osc/12', { range: 'lo', frequency: lento(0.08), sineLevel: 0.7 }),
      ...canal(1, 6, -0.6), ...canal(2, 6, 0.6)
    },
    pines: [
      ['audio', 'ruido/1', 'lp/1'], ['audio', 'ruido/2', 'lp/2'], ['audio', 'lp/1', 'salida/1'], ['audio', 'lp/2', 'salida/2'],
      ['control', 'osc/10/triPulse', 'lp/1/frequency'], ['control', 'osc/11/triPulse', 'lp/1/frequency'],
      ['control', 'osc/11/triPulse', 'lp/2/frequency'], ['control', 'osc/12/sineSaw', 'lp/2/frequency']
    ]
  },
  {
    // La llave del azar abre el modulador de anillo. Aquí dura 0,36 ms, y sola daría un chasquido: antes dispara una
    // envolvente, que pasa a la matriz de audio por un canal que no suena
    id: 'pizzicato',
    para: 'solo',
    fuente: { libro: 'handbook', paginas: [66] },
    mandos: {
      ...de('azar', { mean: 3, variance: 1.5, voltage1: 9, voltage2: 6, key: 5 }),
      ...de('osc/1', { frequency: hz(330), triangleLevel: 1 }), 'anillo/1/level': 8,
      ...de('env/1', { mode: 3, delay: 0, attack: 0.5, decay: 5, sustain: 0, release: 5, envelopeLevel: 2.5 }), ...de('salida/3', { level: 9 }), ...de('reverb', { mix: 4, level: 8 }),
      ...canal(1, 6)
    },
    pines: [
      ['control', 'azar/voltage1', 'osc/1/frequency'], ['control', 'azar/key', 'env/1/key'], ['control', 'env/1', 'salida/3'], ['audio', 'salida/3', 'anillo/1/b'],
      ['audio', 'osc/1/triPulse', 'anillo/1/a'], ['audio', 'anillo/1', 'reverb'], ['audio', 'reverb', 'salida/1']
    ]
  },
  {
    // Dos senos, por los tres moduladores en cadena
    id: 'tres-anillos',
    para: 'solo',
    fuente: { libro: 'handbook', paginas: [46, 47] },
    mandos: {
      ...de('osc/1', { frequency: hz(250), sineLevel: 0.95 }), ...de('osc/2', { frequency: hz(300), sineLevel: 0.95 }),
      'anillo/1/level': 8, 'anillo/2/level': 9, 'anillo/3/level': 9,
      ...de('osc/10', { range: 'lo', frequency: lento(0.06), triangleLevel: 0.45 }),
      ...de('reverb', { mix: 3, level: 8 }), ...canal(1, 6)
    },
    pines: [
      ['audio', 'osc/1/sineSaw', 'anillo/1/a'], ['audio', 'osc/2/sineSaw', 'anillo/1/b'],
      ['audio', 'anillo/1', 'anillo/2/a'], ['audio', 'osc/1/sineSaw', 'anillo/2/b'],
      ['audio', 'anillo/2', 'anillo/3/a'], ['audio', 'anillo/1', 'anillo/3/b'],
      ['audio', 'anillo/1', 'reverb'], ['audio', 'anillo/2', 'reverb'], ['audio', 'anillo/3', 'reverb'], ['audio', 'reverb', 'salida/1'],
      ['control', 'osc/10/triPulse', 'osc/2/frequency']
    ]
  },
  {
    // «Gated Free Run»: mientras hay disparo, la envolvente se repite
    id: 'grillos',
    para: 'solo',
    fuente: { libro: 'handbook', paginas: [36, 37] },
    mandos: {
      ...de('osc/1', { frequency: hz(4200), sineLevel: 1 }), ...de('osc/2', { frequency: hz(3500), sineLevel: 1 }),
      ...de('osc/10', { range: 'lo', frequency: lento(0.9), pulseLevel: 1, pulseWidth: 0.6 }), ...de('osc/11', { range: 'lo', frequency: lento(0.63), pulseLevel: 1, pulseWidth: 0.6 }),
      ...de('env/1', { mode: 0, delay: 0, attack: 1, decay: 3.2, sustain: 0, release: 2, signalLevel: 8 }),
      ...de('env/2', { mode: 0, delay: 0, attack: 1, decay: 3.5, sustain: 0, release: 2, signalLevel: 8 }),
      ...canal(1, 6, -0.7), ...canal(2, 6, 0.7)
    },
    pines: [
      ['audio', 'osc/1/sineSaw', 'env/1'], ['audio', 'env/1', 'salida/1'], ['control', 'osc/10/triPulse', 'env/1/key'],
      ['audio', 'osc/2/sineSaw', 'env/2'], ['audio', 'env/2', 'salida/2'], ['control', 'osc/11/triPulse', 'env/2/key']
    ]
  },
  {
    // La envolvente, repitiéndose tan deprisa que es ella la que suena; un oscilador lento le pisa el acelerador
    id: 'motor',
    para: 'solo',
    fuente: { libro: 'handbook', paginas: [32, 33] },
    mandos: {
      ...de('env/1', { mode: 1, delay: 0, attack: 0.5, decay: 0.9, sustain: 3, release: 0.5, envelopeLevel: 4 }),
      ...de('osc/10', { range: 'lo', frequency: lento(0.09), sineLevel: 0.72 }),
      ...de('joystick/left', { rangeX: 4, rangeY: 4 }),
      ...canal(1, 5)
    },
    pines: [
      ['control', 'env/1', 'salida/1'], ['control', 'osc/10/sineSaw', 'env/1/decay'], ['control', 'osc/10/sineSaw', 'env/1/release'],
      ['control', 'joystick/left/y', 'env/1/decay'], ['control', 'joystick/left/y', 'env/1/release'], ['control', 'joystick/left/x', 'env/1/attack']
    ]
  },
  {
    // Un oscilador sube y baja; el convertidor lo oye y lleva a otro, y el invertor lo pone del revés
    id: 'espejo',
    para: 'solo',
    fuente: { libro: 'handbook', paginas: [82, 83] },
    mandos: {
      ...de('osc/1', { frequency: hz(330), triangleLevel: 0.9 }), ...de('osc/2', { frequency: hz(330), triangleLevel: 0.9 }),
      ...de('osc/10', { range: 'lo', frequency: lento(0.12), triangleLevel: 0.75 }), 'pvc/range': 10, 'invertor/gain': -5,
      ...canal(1, 5, -0.8), ...canal(2, 5, 0.8)
    },
    pines: [
      ['control', 'osc/10/triPulse', 'osc/1/frequency'], ['audio', 'osc/1/triPulse', 'salida/1'], ['audio', 'osc/1/triPulse', 'pvc'],
      ['control', 'pvc', 'invertor'], ['control', 'invertor', 'osc/2/frequency'], ['audio', 'osc/2/triPulse', 'salida/2']
    ]
  },
  {
    // El «Prestopatch» de la batalla: ruido por el filtro y la envolvente, que se repite con el Decay a merced de dos lentos
    id: 'batalla',
    para: 'solo',
    fuente: { libro: 'educational', paginas: [65, 66] },
    mandos: {
      ...de('ruido/1', { colour: 5, level: 9 }), ...de('lp/1', { frequency: 4.5, response: 4, level: 9 }),
      ...de('env/1', { mode: 1, delay: 0, attack: 0, decay: 5, sustain: 0, release: 5, signalLevel: 8.3 }),
      ...de('osc/10', { range: 'lo', frequency: lento(0.31), sawtoothLevel: 0.75 }), ...de('osc/11', { range: 'lo', frequency: lento(0.19), sawtoothLevel: 0.7 }),
      ...de('osc/12', { range: 'lo', frequency: lento(0.47), pulseLevel: 0.6, pulseWidth: 0.5 }),
      ...de('joystick/left', { rangeX: 3, rangeY: 3 }), ...de('reverb', { mix: 7, level: 7 }),
      ...canal(1, 6, -0.6), ...canal(2, 5.5, 0.6)
    },
    pines: [
      ['audio', 'ruido/1', 'lp/1'], ['audio', 'lp/1', 'env/1'], ['audio', 'env/1', 'salida/1'], ['audio', 'env/1', 'reverb'], ['audio', 'reverb', 'salida/2'],
      ['control', 'osc/10/sineSaw', 'env/1/decay'], ['control', 'osc/11/sineSaw', 'env/1/decay'], ['control', 'osc/11/sineSaw', 'lp/1/frequency'],
      ['control', 'osc/12/triPulse', 'reverb/mix'], ['control', 'joystick/left/y', 'lp/1/frequency'], ['control', 'joystick/left/x', 'env/1/decay']
    ]
  },
  {
    // El experimento 10: dos osciladores que no casan, por el anillo, el filtro y la envolvente
    id: 'campana',
    para: 'teclado',
    fuente: { libro: 'educational', paginas: [35, 36] },
    mandos: {
      ...de('osc/1', { frequency: hz(DO * 2), sineLevel: 1 }), ...de('osc/2', { frequency: hz(DO * 2 * 1.52), sineLevel: 1 }),
      'anillo/1/level': 9, ...de('lp/1', { frequency: 5.2, response: 2, level: 8.5 }),
      ...de('env/1', { mode: 2, delay: 0, attack: 0, decay: 8.2, sustain: 0, release: 8.2, signalLevel: 8.5 }),
      ...de('teclado/upper', { gateLevel: 5, retrigger: 1 }), ...de('reverb', { mix: 5, level: 7.5 }), ...canal(1, 5.5)
    },
    pines: [
      ['audio', 'osc/1/sineSaw', 'anillo/1/a'], ['audio', 'osc/2/sineSaw', 'anillo/1/b'], ['audio', 'anillo/1', 'lp/1'], ['audio', 'lp/1', 'env/1'],
      ['audio', 'env/1', 'reverb'], ['audio', 'reverb', 'salida/1'],
      ['control', 'teclado/upper/pitch', 'osc/1/frequency'], ['control', 'teclado/upper/pitch', 'osc/2/frequency'], ['control', 'teclado/upper/gate', 'env/1/key']
    ],
    prueba: { teclas: [['upper', 48], ['upper', 60], ['upper', 67]] }
  },
  {
    // Seis senos, cada uno en su armónico y enganchados al primero
    id: 'organo',
    para: 'teclado',
    fuente: { libro: 'handbook', paginas: [21] },
    mandos: {
      ...Object.assign({}, ...[1, 2, 3, 4, 6, 8].map((armonico, i) => de(`osc/${i + 1}`, { frequency: hz(DO * armonico * (i ? 0.995 : 1)), sineLevel: [0.75, 0.68, 0.6, 0.58, 0.5, 0.5][i] }))),
      'osc/1/pulseLevel': 1, ...de('env/1', { mode: 2, delay: 0, attack: 4, decay: 3, sustain: 9, release: 4.5, signalLevel: 7.5 }),
      ...de('teclado/upper', { gateLevel: 5 }), ...de('reverb', { mix: 4, level: 8 }), ...canal(1, 5.5)
    },
    pines: [
      ...[1, 2, 3, 4, 5, 6].flatMap(n => [['audio', `osc/${n}/sineSaw`, 'env/1'], ['control', 'teclado/upper/pitch', `osc/${n}/frequency`], ...(n > 1 ? [['audio', 'osc/1/triPulse', `osc/${n}/sync`]] : [])]),
      ['audio', 'env/1', 'reverb'], ['audio', 'reverb', 'salida/1'], ['control', 'teclado/upper/gate', 'env/1/key']
    ],
    prueba: { teclas: [['upper', 48], ['upper', 60], ['upper', 72]] }
  },
  {
    // Una voz para cada teclado, y la fuerza de la mano al canal
    id: 'dos-voces',
    para: 'teclado',
    fuente: { libro: 'handbook', paginas: [57, 58] },
    mandos: {
      ...de('osc/1', { frequency: hz(DO * 2), sineLevel: 1 }), ...de('osc/7', { frequency: hz(DO), triangleLevel: 1 }),
      ...de('env/1', { mode: 2, delay: 0, attack: 3, decay: 7, sustain: 5, release: 6, signalLevel: 8 }),
      ...de('env/2', { mode: 2, delay: 0, attack: 1, decay: 6.5, sustain: 3, release: 5.5, signalLevel: 8 }),
      ...de('teclado/upper', { gateLevel: 5, velocityLevel: 1, retrigger: 1 }), ...de('teclado/lower', { gateLevel: 5, velocityLevel: 1, retrigger: 1 }),
      ...canal(1, 2.8, 0.4), ...canal(2, 3.4, -0.4)
    },
    pines: [
      ['audio', 'osc/1/sineSaw', 'env/1'], ['audio', 'env/1', 'salida/1'], ['audio', 'osc/7/triPulse', 'env/2'], ['audio', 'env/2', 'salida/2'],
      ['control', 'teclado/upper/pitch', 'osc/1/frequency'], ['control', 'teclado/upper/velocity', 'salida/1/level'], ['control', 'teclado/upper/gate', 'env/1/key'],
      ['control', 'teclado/lower/pitch', 'osc/7/frequency'], ['control', 'teclado/lower/velocity', 'salida/2/level'], ['control', 'teclado/lower/gate', 'env/2/key']
    ],
    prueba: { teclas: [['lower', 48], ['upper', 64], ['upper', 67, 127], ['lower', 43, 40]] }
  },
  {
    // Arriba, gongs; abajo, soplos: todo lo de la mano (nota, fuerza y disparo) cambia algo
    id: 'gongs-y-soplos',
    para: 'teclado',
    fuente: { libro: 'handbook', paginas: [59, 60] },
    mandos: {
      ...de('osc/1', { frequency: hz(150), sineLevel: 1 }), ...de('osc/2', { frequency: hz(410), sineLevel: 1 }), 'anillo/1/level': 7.5,
      ...Object.fromEntries([7, 8, 9, 8, 7, 7, 6, 5].map((v, i) => [`octava/${i + 1}`, v])),
      ...de('env/1', { mode: 2, delay: 0, attack: 0, decay: 8.5, sustain: 0, release: 8.5, signalLevel: 8.5 }), ...de('reverb', { mix: 5, level: 7.5 }),
      ...de('ruido/1', { colour: 5, level: 9 }), ...de('lp/1', { frequency: 3.9, response: 5, level: 8 }),
      ...de('env/2', { mode: 2, delay: 0, attack: 6.8, decay: 7, sustain: 4, release: 7, signalLevel: 8 }),
      ...de('teclado/upper', { gateLevel: 5, velocityLevel: 1, retrigger: 1 }), ...de('teclado/lower', { gateLevel: 5, velocityLevel: 1 }),
      ...canal(1, 3, 0.3), ...canal(2, 2.5, -0.3)
    },
    pines: [
      ['audio', 'osc/1/sineSaw', 'anillo/1/a'], ['audio', 'osc/2/sineSaw', 'anillo/1/b'], ['audio', 'anillo/1', 'octava'], ['audio', 'octava', 'env/1'],
      ['audio', 'env/1', 'reverb'], ['audio', 'reverb', 'salida/1'],
      ['control', 'teclado/upper/pitch', 'osc/1/frequency'], ['control', 'teclado/upper/velocity', 'osc/2/frequency'], ['control', 'teclado/upper/velocity', 'salida/1/level'], ['control', 'teclado/upper/gate', 'env/1/key'],
      ['audio', 'ruido/1', 'lp/1'], ['audio', 'lp/1', 'env/2'], ['audio', 'env/2', 'salida/2'],
      ['control', 'teclado/lower/pitch', 'lp/1/frequency'], ['control', 'teclado/lower/pitch', 'salida/2/level', 'CYAN'], ['control', 'teclado/lower/gate', 'env/2/key']
    ],
    prueba: { teclas: [['upper', 40], ['lower', 60], ['upper', 55, 127], ['lower', 72]] }
  },
  {
    // La nota pasa por un limitador antes de llegar a los osciladores: no salta, resbala
    id: 'portamento',
    para: 'teclado',
    fuente: { libro: 'handbook', paginas: [68] },
    mandos: {
      ...de('osc/1', { frequency: hz(DO), sawtoothLevel: 0.8 }), ...de('osc/2', { frequency: hz(DO * 1.005), sawtoothLevel: 0.8 }),
      ...de('lp/1', { frequency: 4.3, response: 4, level: 7.5 }), 'slew/1/rate': 9,
      ...de('env/1', { mode: 2, delay: 0, attack: 3, decay: 7, sustain: 5, release: 6, signalLevel: 7.5 }),
      ...de('teclado/upper', { gateLevel: 5 }), ...de('reverb', { mix: 3, level: 8 }), ...canal(1, 5.5)
    },
    pines: [
      ['control', 'teclado/upper/pitch', 'slew/1'], ['control', 'slew/1', 'osc/1/frequency'], ['control', 'slew/1', 'osc/2/frequency'], ['control', 'slew/1', 'lp/1/frequency'],
      ['audio', 'osc/1/sineSaw', 'lp/1'], ['audio', 'osc/2/sineSaw', 'lp/1'], ['audio', 'lp/1', 'env/1'], ['audio', 'env/1', 'reverb'], ['audio', 'reverb', 'salida/1'],
      ['control', 'teclado/upper/gate', 'env/1/key']
    ],
    prueba: { teclas: [['upper', 48], ['upper', 72], ['upper', 55]] }
  },
  {
    // El montaje de siempre: una pista a cada voz, una llave a cada envolvente, y la llave 4 que vuelve al principio
    id: 'secuencia',
    para: 'secuenciador',
    fuente: { libro: 'handbook', paginas: [77, 78] },
    mandos: {
      ...de('secuenciador', { voltageA: 9, voltageB: 9, voltageC: 9, key1: 5, key2: 5, key4: 5, clockRate: reloj(12) }),
      ...de('osc/1', { frequency: hz(DO), triangleLevel: 1 }), ...de('osc/2', { frequency: hz(DO), sawtoothLevel: 0.85 }),
      ...de('env/1', { mode: 2, delay: 0, attack: 0, decay: 6.3, sustain: 0, release: 6, signalLevel: 8 }),
      ...de('env/2', { mode: 2, delay: 0, attack: 1, decay: 7, sustain: 3, release: 5.5, signalLevel: 7 }),
      ...de('lp/1', { frequency: 3.6, response: 4, level: 7.5 }), ...de('eco', { delay: 5, mix: 4, feedback: 4, level: 8 }),
      ...canal(1, 3, 0.3), ...canal(2, 6.5, -0.2)
    },
    pines: [
      ['audio', 'secuenciador/clock', 'secuenciador/clock'], ['audio', 'secuenciador/key4', 'secuenciador/reset'],
      ['control', 'secuenciador/voltageA', 'osc/1/frequency'], ['control', 'secuenciador/key1', 'env/1/key'], ['audio', 'osc/1/triPulse', 'env/1'], ['audio', 'env/1', 'eco'], ['audio', 'eco', 'salida/1'],
      ['control', 'secuenciador/voltageC', 'osc/2/frequency'], ['control', 'secuenciador/key2', 'env/2/key'], ['control', 'secuenciador/voltageB', 'lp/1/frequency'],
      ['audio', 'osc/2/sineSaw', 'lp/1'], ['audio', 'lp/1', 'env/2'], ['audio', 'env/2', 'salida/2']
    ],
    grabado: {
      vuelve: true,
      A: notas(69, 72, 76, 72, 81, 79, 76, 72, 69, 72, 77, 72, 81, 79, 77, 72, 67, 72, 76, 72, 79, 76, 74, 72, 67, 71, 74, 71, 79, 77, 74, 71),
      C: notas(...[45, 41, 48, 43].flatMap(n => [n, n, n, n, n, n, n + 12, n])),
      B: doble(0, 0.3, 1, 0, 0, 0.6, 1.6, 0.3, 0, 0.3, 1, 0, 0, 0.6, 1.6, 0.3, 0, 0.3, 1, 0, 0, 0.6, 2, 0.3, 0, 0.3, 1, 0, 0, 1, 2, 1),
      llaves: { 1: golpes('xx.xx.xxxx.xx.xxxx.xx.xxxx.xxxx.'), 2: golpes('x..x..x.x..x..x.x..x..x.x..x..xx') }
    }
  },
  {
    // Tres llaves, tres envolventes, tres golpes: bombo, caja y platillo
    id: 'ritmo',
    para: 'secuenciador',
    fuente: { libro: 'handbook', paginas: [78, 79] },
    mandos: {
      ...de('secuenciador', { voltageA: 9, key1: 5, key2: 5, key3: 5, key4: 5, clockRate: reloj(16) }),
      ...de('osc/1', { frequency: hz(52), sineLevel: 1 }), ...de('env/1', { mode: 2, delay: 0, attack: 0, decay: 5.8, sustain: 0, release: 5.8, envelopeLevel: 0.7, signalLevel: 8.5 }),
      ...de('ruido/1', { colour: 5, level: 9 }), ...de('lp/1', { frequency: 5.3, response: 3, level: 8 }), ...de('env/2', { mode: 2, delay: 0, attack: 0, decay: 5.5, sustain: 0, release: 5.5, signalLevel: 8 }),
      ...de('ruido/2', { colour: 8, level: 9 }), ...de('hp/1', { frequency: 6, response: 2, level: 8.5 }), ...de('env/3', { mode: 2, delay: 0, attack: 0, decay: 4.6, sustain: 0, release: 4.6, signalLevel: 8 }),
      ...canal(1, 5), ...canal(2, 4, -0.2), ...canal(3, 4, 0.4)
    },
    pines: [
      ['audio', 'secuenciador/clock', 'secuenciador/clock'], ['audio', 'secuenciador/key4', 'secuenciador/reset'],
      ['control', 'secuenciador/key1', 'env/1/key'], ['control', 'secuenciador/voltageA', 'osc/1/frequency'], ['control', 'env/1', 'osc/1/frequency'], ['audio', 'osc/1/sineSaw', 'env/1'], ['audio', 'env/1', 'salida/1'],
      ['control', 'secuenciador/key2', 'env/2/key'], ['audio', 'ruido/1', 'lp/1'], ['audio', 'lp/1', 'env/2'], ['audio', 'env/2', 'salida/2'],
      ['control', 'secuenciador/key3', 'env/3/key'], ['audio', 'ruido/2', 'hp/1'], ['audio', 'hp/1', 'env/3'], ['audio', 'env/3', 'salida/3']
    ],
    grabado: {
      vuelve: true,
      A: doble(0, 0, 0, 0, 0, 0, 0.6, 0, 0, 0, 0, 0, 0, 1.2, 1, 0.7),
      llaves: { 1: golpes('x.....x.x.x..xxx'), 2: golpes('....x.......x..x'), 3: golpes('x.xxx.x.x.xxx.x.') }
    }
  }
]);

export const sonidoDe = (id) => SONIDOS.find(s => s.id === id) ?? null;

/** La clave del texto de un sonido. Las claves de i18n no llevan guiones: `dos-voces` → `sounds.dosVoces.name`. */
export const textoDe = (id, que) => `sounds.${id.replace(/-(.)/g, (_, letra) => letra.toUpperCase())}.${que}`;
