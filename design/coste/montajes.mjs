// Los montajes con que se mide lo que gasta el sonido. Mandos y pines, por su nombre (sala/mandos.js y tutoriales/filas.js).
const N = (n) => Array.from({ length: n }, (_, i) => i + 1);
const oscilador = (n, frecuencia, resto = {}) => ({ [`osc/${n}/frequency`]: frecuencia, [`osc/${n}/sineLevel`]: 1, [`osc/${n}/sawtoothLevel`]: 1, [`osc/${n}/triangleLevel`]: 1,
  [`osc/${n}/pulseLevel`]: 1, ...Object.fromEntries(Object.entries(resto).map(([k, v]) => [`osc/${n}/${k}`, v])) });

/** Un audio sin nada dentro: lo que cobra el navegador por tenerlo encendido. */
export const vacio = { vacio: true };

/** Recién abierto: suena el motor, y ningún pin. */
export const fabrica = { mandos: {}, pines: [] };

/** Tres osciladores por un filtro que se mueve, una envolvente que se repite sola y la reverb. */
export const normal = {
  mandos: {
    ...oscilador(1, 4), ...oscilador(2, 4.02), ...oscilador(3, 3.4), ...oscilador(10, 4, { range: 'lo' }),
    'lp/1/frequency': 6, 'lp/1/response': 5, 'lp/1/level': 8,
    'env/1/mode': 1, 'env/1/attack': 3, 'env/1/decay': 5, 'env/1/sustain': 5, 'env/1/release': 5, 'env/1/signalLevel': 8,
    'reverb/mix': 5, 'reverb/level': 7,
    'salida/1/level': 8, 'salida/2/level': 7, 'salida/1/pan': -0.5, 'salida/2/pan': 0.5
  },
  pines: [
    ...N(3).map(n => ['audio', `osc/${n}/sineSaw`, 'lp/1']),
    ['audio', 'lp/1', 'env/1'], ['audio', 'env/1', 'salida/1'], ['audio', 'env/1', 'reverb'], ['audio', 'reverb', 'salida/2'],
    ['control', 'osc/10/triPulse', 'lp/1/frequency']
  ]
};

/** Todo enchufado, con cada módulo haciendo lo que más le cuesta. */
export const tope = {
  mandos: {
    ...Object.assign({}, ...N(12).map(n => oscilador(n, 3 + n * 0.35))),
    'ruido/1/level': 7, 'ruido/2/level': 7, 'ruido/1/colour': 8, 'azar/mean': 8, 'azar/voltage1': 8, 'azar/voltage2': 8, 'azar/key': 5,
    ...Object.assign({}, ...N(4).flatMap(n => ['lp', 'hp'].map(f => ({ [`${f}/${n}/frequency`]: 3 + n, [`${f}/${n}/response`]: 8, [`${f}/${n}/level`]: 7 })))),
    ...Object.assign({}, ...N(3).map(n => ({ [`env/${n}/mode`]: 1, [`env/${n}/attack`]: 2, [`env/${n}/decay`]: 4, [`env/${n}/sustain`]: 5, [`env/${n}/release`]: 3, [`env/${n}/signalLevel`]: 8,
      [`anillo/${n}/level`]: 8, [`slew/${n}/rate`]: 5 }))),
    ...Object.assign({}, ...N(8).map(n => ({ [`salida/${n}/level`]: 6, [`salida/${n}/filter`]: n % 3 - 1, [`octava/${n}`]: 6 }))),
    'reverb/mix': 5, 'reverb/level': 6, 'eco/mix': 5, 'eco/delay': 5, 'eco/feedback': 5, 'eco/level': 6, 'seguidor/1/level': 6, 'seguidor/2/level': 6,
    'teclado/upper/pitchSpread': 9, 'secuenciador/clockRate': 7, 'secuenciador/palanca/runClock': true
  },
  pines: [
    ...N(9).flatMap(n => [['audio', `osc/${n}/sineSaw`, n < 5 ? `lp/${n}` : `hp/${n > 8 ? 1 : n - 4}`], ['audio', `osc/${n}/triPulse`, `salida/${n > 8 ? 1 : n}`]]),
    ...N(6).map(n => ['audio', 'osc/9/triPulse', `osc/${n}/pulseWidth`]), ['audio', 'osc/1/sineSaw', 'osc/2/sync'],
    ['audio', 'ruido/1', 'lp/1'], ['audio', 'ruido/2', 'hp/1'], ['audio', 'ruido/2', 'octava'],
    ...N(3).flatMap(n => [['audio', `lp/${n}`, `anillo/${n}/a`], ['audio', `hp/${n}`, `anillo/${n}/b`], ['audio', `anillo/${n}`, `env/${n}`], ['audio', `env/${n}`, `salida/${n}`]]),
    ['audio', 'lp/4', 'reverb'], ['audio', 'hp/4', 'eco'], ['audio', 'reverb', 'salida/4'], ['audio', 'eco', 'salida/5'], ['audio', 'octava', 'salida/6'],
    ['audio', 'osc/1/sineSaw', 'osciloscopio/Y'], ['audio', 'osc/2/sineSaw', 'osciloscopio/X'], ['audio', 'osc/3/sineSaw', 'frecuencimetro'], ['audio', 'osc/4/sineSaw', 'pvc'],
    ['audio', 'osc/5/sineSaw', 'seguidor/1'], ['audio', 'ruido/1', 'seguidor/2'],
    ...N(4).flatMap(n => [['control', 'osc/10/sineSaw', `lp/${n}/frequency`], ['control', 'osc/11/sineSaw', `hp/${n}/frequency`]]),
    ...N(9).map(n => ['control', 'osc/12/sineSaw', `osc/${n}/frequency`]),
    ...N(8).map(n => ['control', `seguidor/${n % 2 + 1}`, `salida/${n}/level`]),
    ['control', 'azar/voltage1', 'slew/1'], ['control', 'azar/voltage2', 'slew/2'], ['control', 'slew/1', 'reverb/mix'], ['control', 'slew/2', 'eco/delay'],
    ['control', 'pvc', 'slew/3'], ['control', 'slew/3', 'env/1/decay'], ['control', 'teclado/upper/pitch', 'invertor'], ['control', 'invertor', 'osc/1/frequency'],
    ['control', 'teclado/lower/pitch', 'osc/2/frequency'], ['control', 'joystick/left/x', 'eco/mix'],
    ['control', 'secuenciador/voltageA', 'osc/3/frequency'], ['control', 'secuenciador/key1', 'env/2/key']
  ]
};

/** A tope sin el sincronismo, para comparar dos versiones: con él, una milmillonésima ya cambia un flanco de muestra. */
const sinSincronismo = { mandos: tope.mandos, pines: tope.pines.filter(([, , a]) => !a.endsWith('/sync')) };

const alto = (n) => Object.fromEntries(['sineLevel', 'sawtoothLevel', 'triangleLevel', 'pulseLevel'].map(k => [`osc/${n}/${k}`, 1]));
/** Una voz que aún no va a ninguna salida: lo que hay enchufado antes del último pin. */
export const sinSalida = { mandos: normal.mandos, pines: [...[1, 2, 3].map(n => ['audio', `osc/${n}/sineSaw`, 'lp/1']), ['audio', 'lp/1', 'reverb'], ['control', 'osc/10/triPulse', 'lp/1/frequency']] };
/** El montaje normal sonando, y al lado otra rama a medio montar. */
export const otraRama = { mandos: { ...normal.mandos, ...alto(4), ...alto(5), ...alto(6), 'hp/1/level': 7, 'ruido/1/level': 7, 'anillo/1/level': 7, 'eco/level': 6 },
  pines: [...normal.pines, ...[4, 5, 6].map(n => ['audio', `osc/${n}/sineSaw`, 'hp/1']), ['audio', 'hp/1', 'anillo/1/a'], ['audio', 'ruido/1', 'octava'], ['audio', 'octava', 'anillo/1/b'], ['audio', 'anillo/1', 'eco']] };

export const MONTAJES = { vacio, fabrica, normal, tope };
export const PARA_COMPARAR = { normal, sinSincronismo };
