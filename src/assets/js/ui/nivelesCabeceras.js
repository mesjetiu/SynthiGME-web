/**
 * Los niveles de las cabeceras de las matrices (paneles 5 y 6): qué casillas del dibujo nombran a
 * cada fila y a cada columna, y la silueta que las ilumina (ui/cabecerasMatriz.js).
 *
 * El rótulo de un pin va de lo concreto a lo general: su número, «Sine/Saw», OSCILLATOR 1. La luz
 * sigue esas casillas enteras, hasta las líneas que las cierran, y ninguna otra: sale del pin con
 * el ancho de su fila y se abre a escalones al llegar a cada nivel (Carlos, 30-dic-2026).
 *
 * Todo en mm del fondo (viewBox de 210), sacado de las líneas de panel5_bg.svg y panel6_bg.svg.
 * tests/ui/nivelesCabeceras.test.js lo comprueba contra el dibujo y contra la tabla de conexiones.
 *
 * @module ui/nivelesCabeceras
 */

/** Los rótulos del a al b, para los grupos numerados. */
const del = (a, b) => Array.from({ length: b - a + 1 }, (_, i) => String(a + i));

/**
 * Un grupo de filas o columnas seguidas, con la numeración de la serigrafía.
 * @param {number} de
 * @param {number} a
 * @param {string} rotulo lo que pone en su casilla ('' si no pone nada)
 * @param {number} [corte] dónde acaba su casilla y empiezan las de dentro, desde el borde del
 *   panel: donde nacen las líneas que las separan o, si el rótulo de dentro asoma antes que ellas
 *   (KEY, el MIX del eco, Pulse/Triangle), justo por delante de él
 * @param {(string|object)[]} [dentro] un rótulo por fila o columna, u otros grupos
 */
const grupo = (de, a, rotulo, corte = null, dentro = null) => ({ de, a, rotulo, corte, dentro });
const suelto = (n, rotulo = '') => grupo(n, n, rotulo);

const SALIDAS = (corte) => grupo(75, 82, 'OUTPUT CHANNELS', corte, del(1, 8));
const ENTRADAS = (corte) => grupo(67, 74, 'INPUT AMPLIFIERS', corte, del(1, 8));
const ONDAS = ['Sine/Saw', 'Pulse/Triangle'];
const ENVOLVENTE = ['KEY', 'DELAY', 'ATTACK', 'DECAY', 'SUSTAIN', 'RELEASE'];
const TECLADO = ['Pitch', 'Velocity', 'Gate'];

/**
 * Por panel, las columnas y las filas:
 * - inicio: el canto de dentro del marco negro, donde empiezan las casillas de fuera
 * - rotulos: la línea donde acaban los rótulos; desde ella van la casilla vacía y la del número
 * - fin: el borde de la franja, donde empiezan los pines (BORDES_FONDO_MM)
 * - tramos: los pines seguidos entre huecos. El primero (de 0 en adelante, en la matriz, y su
 *   número en la serigrafía) y las líneas que separan sus casillas
 */
export const NIVELES = {
  5: {
    columnas: {
      inicio: 0.93, rotulos: 18.83, fin: 24.02,
      tramos: [
        { fisica: 0, numero: 1, bordes: [
          24.44, 27, 29.51, 32, 34.54, 37.01, 39.57, 42.04, 44.62, 47.05, 49.6, 52.12, 54.56, 57.11, 59.7, 62.1, 64.59,
          67.15, 69.68, 72.18, 74.67, 77.22, 79.77, 82.25, 84.76, 87.24, 89.8, 92.34, 94.84, 97.37, 99.84, 102.32,
          104.88, 107.42] },
        { fisica: 34, numero: 34, bordes: [
          109.93, 112.45, 114.98, 117.47, 120, 122.52, 125.03, 127.55, 130.08, 132.61, 135.12, 137.68, 140.18, 142.71,
          145.26, 147.75, 150.28, 152.83, 155.55, 158.03, 160.54, 163.05, 165.41, 167.89, 170.43, 172.94, 175.47,
          177.95, 180.45, 182.97, 185.51, 188.02, 190.57, 193.15] }
      ],
      grupos: [
        suelto(1, 'REVERB'),
        suelto(2, 'ECHO A.D.L.'),
        grupo(3, 8, 'RING MODULATORS', 6.93, [
          grupo(3, 4, '1', 16.33, ['A', 'B']), grupo(5, 6, '2', 16.33, ['A', 'B']), grupo(7, 8, '3', 16.33, ['A', 'B'])]),
        grupo(9, 14, 'ENVELOPE SHAPERS', 6.93, [
          grupo(9, 11, 'SIGNAL INPUTS', 16.33, del(1, 3)), grupo(12, 14, 'SIGNAL TRIGGERS', 16.33, del(1, 3))]),
        grupo(15, 22, 'FILTERS', 6.88, [
          grupo(15, 18, '(LOW PASS)', 16.33, del(1, 4)), grupo(19, 22, '(HIGH PASS)', 16.33, del(5, 8))]),
        suelto(23, 'FILTER BANK'),
        grupo(24, 35, 'OSCILLATORS · SYNCHRONISATION INPUTS', 16.33, del(1, 12)),
        grupo(36, 43, 'OUTPUT CHANNELS', 16.31, del(1, 8)),
        grupo(44, 47, 'EXTERNAL TREATMENT DEVICES · SEND', 16.31, del(1, 4)),
        grupo(48, 49, 'ENVELOPE FOLLOWER', 16.31, del(1, 2)),
        suelto(50, 'PITCH TO VOLTAGE'),
        grupo(51, 55, 'SEQUENCER CONTROL', 10.23, ['CLOCK', 'RESET', 'FORWARD', 'REVERSE', 'STOP']),
        suelto(56, 'FREQUENCY METER'),
        grupo(57, 58, 'OSCILLOSCOPE', 14.38, ['Y1', 'Y2 [X]']),
        grupo(59, 64, 'OSCILLATORS · PULSE WIDTH MODULATION', 16.33, del(1, 6)),
        suelto(65),
        suelto(66)
      ]
    },
    filas: {
      inicio: 0.88, rotulos: 19.42, fin: 24.57,
      tramos: [
        { fisica: 0, numero: 67, bordes: [
          23.89, 26.64, 29.3, 31.94, 34.59, 37.41, 40.05, 42.7, 45.19, 47.88, 50.53, 53.17, 55.83, 58.65, 61.28, 63.94,
          66.46, 69.23, 71.86, 74.52, 77.17, 79.81, 82.53, 85.1, 87.86, 90.44, 93.28, 95.69, 98.44, 101.24, 103.96] },
        { fisica: 33, numero: 97, bordes: [
          111.9, 114.51, 117.29, 119.8, 122.52, 125.24, 127.84, 130.48, 133.2, 135.84, 138.52, 141.18, 143.88, 146.53,
          149.17, 151.8, 154.46, 157.21, 159.95, 162.58, 165.24, 167.89, 170.54, 173.19, 175.96, 178.7, 181.36, 184.03,
          186.88, 189.46, 192.24] }
      ],
      grupos: [
        ENTRADAS(17.2),
        SALIDAS(17.2),
        grupo(83, 86, 'EXTERNAL TREATMENT RETURNS', 17.2, del(1, 4)),
        grupo(87, 88, 'SEQUENCER', 15.6, ['Key 4', 'Clock']),
        grupo(89, 90, 'NOISE GENERATORS', 17.46, del(1, 2)),
        ...del(1, 9).map((n, i) => grupo(91 + 2 * i, 92 + 2 * i, `OSCILLATOR ${n}`, 11.15, ONDAS)),
        suelto(109, 'OCTAVE FILTER BANK'),
        grupo(110, 113, 'FILTERS LOW PASS', 17.2, del(1, 4)),
        grupo(114, 117, 'FILTERS HIGH PASS', 17.25, del(1, 4)),
        grupo(118, 120, 'ENVELOPE SHAPERS', 17.2, del(1, 3)),
        grupo(121, 123, 'RING MODULATORS', 17.2, del(1, 3)),
        suelto(124, 'REVERB'),
        suelto(125, 'ECHO / A.D.L.'),
        suelto(126)
      ]
    }
  },
  6: {
    columnas: {
      inicio: 0.93, rotulos: 18.83, fin: 24.02,
      tramos: [
        { fisica: 0, numero: 1, bordes: [
          24.44, 27, 29.48, 31.94, 34.47, 37.01, 39.59, 42.04, 44.58, 47, 49.6, 52.12, 54.62, 57.11, 59.59, 62.12, 64.59,
          67.15, 69.68, 72.18, 74.67, 77.15, 79.73, 82.22, 84.77, 87.31, 89.82, 92.34, 94.82, 97.38, 99.84, 102.38,
          104.88, 107.42] },
        { fisica: 34, numero: 34, bordes: [
          109.93, 112.45, 114.95, 117.47, 120.03, 122.55, 125.05, 127.57, 130.08, 132.57, 135.09, 137.6, 140.16, 142.67,
          145.23, 147.74, 150.23, 152.76, 155.3, 157.8, 160.34, 162.93, 165.43, 167.97, 170.5, 173, 175.48, 177.95,
          180.45, 183.02, 185.56, 188.02, 190.57, 193.15] }
      ],
      grupos: [
        suelto(1, 'REVERB MIX'),
        grupo(2, 3, 'ECHO A.D.L.', 10.96, ['MIX', 'DELAY']),
        grupo(4, 9, 'ENVELOPE SHAPERS 1', 10.8, ENVOLVENTE),
        grupo(10, 15, 'ENVELOPE SHAPERS 2', 10.8, ENVOLVENTE),
        grupo(16, 21, 'ENVELOPE SHAPERS 3', 10.8, ENVOLVENTE),
        grupo(22, 29, 'FILTERS', 7.18, [
          grupo(22, 25, '(LOW PASS)', 16.32, del(1, 4)), grupo(26, 29, '(HIGH PASS)', 16.32, del(5, 8))]),
        grupo(30, 41, 'OSCILLATORS · FREQUENCY CONTROL', 16.31, del(1, 12)),
        grupo(42, 53, 'OUTPUT CHANNELS', 5.77, [
          grupo(42, 45, 'VOLTAGE INPUT', 16.31, del(1, 4)), grupo(46, 53, 'LEVEL CONTROL', 16.3, del(1, 8))]),
        grupo(54, 59, 'SLEW LIMITERS', 5.77, [
          grupo(54, 56, 'VOLTAGE INPUT', 16.29, del(1, 3)), grupo(57, 59, 'SLEW CONTROL', 16.29, del(1, 3))]),
        grupo(60, 62, 'SEQUENCER · VOLTAGE INPUT', 14.3, ['A.C.E.', 'B.D.F.', 'KEY']),
        grupo(63, 64, 'OSCILLOSCOPE', 14.34, ['Y1', 'Y2 [X]']),
        suelto(65, 'BUFFER/INVERTOR'),
        suelto(66)
      ]
    },
    filas: {
      inicio: 0.88, rotulos: 19.42, fin: 24.57,
      tramos: [
        { fisica: 0, numero: 67, bordes: [
          23.89, 26.64, 29.3, 31.94, 34.59, 37.41, 40.05, 42.7, 45.19, 47.88, 50.53, 53.17, 55.83, 58.65, 61.28, 63.94,
          66.46, 69.1, 71.67, 74.35, 77.12, 79.9, 82.53, 85.04, 87.65, 90.35, 93.03, 95.73, 98.5, 101.16, 103.96] },
        // Las filas 123 a 126 no tienen líneas a la izquierda: sus alturas, las de los números de la derecha
        { fisica: 33, numero: 97, bordes: [
          111.9, 114.79, 117.45, 119.98, 122.61, 125.22, 127.84, 130.58, 133.19, 135.95, 138.55, 141.16, 143.88, 146.53,
          149.14, 151.84, 154.45, 157.21, 159.76, 162.37, 165.11, 167.73, 170.64, 173.26, 176, 178.63, 181.33, 184.06,
          186.69, 189.54, 192.24] }
      ],
      grupos: [
        ENTRADAS(17.2),
        SALIDAS(17.2),
        ...del(10, 12).map((n, i) => grupo(83 + 2 * i, 84 + 2 * i, `OSCILLATOR ${n}`, 11.48, ONDAS)),
        grupo(89, 91, 'RANDOM GENERATOR', 13.77, ['Key', 'Voltage 1', 'Voltage 2']),
        grupo(92, 93, 'ENVELOPE FOLLOWERS', 17.21, del(1, 2)),
        grupo(94, 96, 'SLEW LIMITERS', 17.25, del(1, 3)),
        grupo(97, 99, 'ENVELOPE SHAPER CONTROL OUTPUTS', 17.35, del(1, 3)),
        grupo(100, 102, 'SEQUENCER LAYER 1', 13.85, ['Voltage A', 'Voltage B', 'Key']),
        grupo(103, 105, 'SEQUENCER LAYER 2', 13.85, ['Voltage C', 'Voltage D', 'Key']),
        grupo(106, 108, 'SEQUENCER LAYER 3', 13.85, ['Voltage E', 'Voltage F', 'Key']),
        suelto(109, 'SEQUENCER KEY 4'),
        suelto(110, 'CLOCK RATE KNOB'),
        grupo(111, 113, 'KEYBOARD UPPER', 13.98, TECLADO),
        grupo(114, 116, 'KEYBOARD LOWER', 13.98, TECLADO),
        grupo(117, 118, 'LEFT JOYSTICK', 13.95, ['↕', '↔']),
        grupo(119, 120, 'RIGHT JOYSTICK', 13.9, ['↕', '↔']),
        suelto(121, 'PITCH TO VOLTAGE'),
        suelto(122, 'INVERTOR / BUFFER'),
        suelto(123), suelto(124), suelto(125), suelto(126)
      ]
    }
  }
};

/** El tramo de una fila o columna de la matriz (de 0 en adelante), o null si es un hueco. */
function tramoDe(eje, fisica) {
  for (const { fisica: f, numero, bordes } of eje.tramos) {
    const i = fisica - f;
    if (i >= 0 && i < bordes.length - 1) return { numero: numero + i, ini: bordes[i], fin: bordes[i + 1] };
  }
  return null;
}

/** Dónde empieza (o acaba) la casilla de un número de la serigrafía. */
function bordeDe(eje, numero, cual) {
  const t = eje.tramos.find((x) => numero >= x.numero && numero < x.numero + x.bordes.length - 1);
  return t.bordes[numero - t.numero + (cual === 'fin' ? 1 : 0)];
}

/**
 * El camino de una fila o columna, de lo general a lo concreto. Cada nivel es una casilla: de
 * `desde` a `hasta` hacia los pines y de `ini` a `fin` a lo ancho. El último llega hasta los pines:
 * es su rótulo con la casilla vacía y la del número.
 * @param {object} eje NIVELES[panel].columnas o .filas
 * @param {number} fisica fila o columna de la matriz, de 0 en adelante
 * @returns {{numero:number, niveles:{rotulo:string, desde:number, hasta:number, ini:number, fin:number}[]}|null}
 *   null en los huecos
 */
export function caminoDeCabecera(eje, fisica) {
  const tramo = tramoDe(eje, fisica);
  if (!tramo) return null;
  const { numero, ini, fin } = tramo;
  const niveles = [];
  let desde = eje.inicio;
  let lista = eje.grupos;
  while (lista) {
    const g = lista.find((x) => numero >= x.de && numero <= x.a);
    if (!g) return null;
    if (!g.dentro) { niveles.push({ rotulo: g.rotulo, desde, hasta: eje.fin, ini, fin }); break; }
    niveles.push({ rotulo: g.rotulo, desde, hasta: g.corte, ini: bordeDe(eje, g.de, 'ini'), fin: bordeDe(eje, g.a, 'fin') });
    desde = g.corte;
    if (typeof g.dentro[0] === 'string') {
      niveles.push({ rotulo: g.dentro[numero - g.de], desde, hasta: eje.fin, ini, fin });
      break;
    }
    lista = g.dentro;
  }
  return { numero, niveles };
}

/**
 * Lo que nombra una casilla de las cabeceras: una fila o una columna, en la de su número y su
 * rótulo, o todas las que abarca, en las de grupo («FILTERS», «OSCILLATOR 1»).
 * @param {object} eje NIVELES[panel].columnas o .filas
 * @param {number} ancho dónde, a lo ancho de las casillas (mm del fondo)
 * @param {number} largo dónde, hacia los pines (mm del fondo)
 * @returns {number|number[]|null} de 0 en adelante, en la matriz; un grupo, [primera, última]
 */
export function casillaDeCabecera(eje, ancho, largo) {
  // La última que empieza antes: en el hueco entre dos tramos, un rótulo de grupo puede cruzarlo
  let cual = null;
  for (const { fisica, bordes } of eje.tramos) {
    for (let i = 0; i < bordes.length - 1 && bordes[i] <= ancho; i++) cual = fisica + i;
  }
  if (cual === null) return null;
  const { niveles } = caminoDeCabecera(eje, cual);
  const nivel = niveles.find((n) => largo >= n.desde && largo < n.hasta && ancho >= n.ini && ancho < n.fin);
  if (!nivel) return null;
  if (nivel === niveles.at(-1)) return cual;
  const [de, a] = extremos(eje, nivel);
  return de === a ? de : [de, a];
}

/** La primera y la última fila o columna de la matriz que abarca un nivel. */
function extremos(eje, { ini, fin }) {
  const donde = (borde, corrido) => {
    for (const { fisica, bordes } of eje.tramos) {
      const i = bordes.indexOf(borde);
      if (i >= 0) return fisica + i - corrido;
    }
    return null;
  };
  return [donde(ini, 0), donde(fin, 1)];
}

/** Si dos de casillaDeCabecera son lo mismo. */
export const mismaCasilla = (a, b) => String(a) === String(b);

/**
 * El camino de lo que devuelve casillaDeCabecera. El de un grupo acaba en su casilla, que baja
 * hasta los pines a todo lo ancho.
 * @param {object} eje
 * @param {number|number[]} que
 */
export function caminoDeCasilla(eje, que) {
  if (!Array.isArray(que)) return caminoDeCabecera(eje, que);
  const camino = caminoDeCabecera(eje, que[0]);
  const i = camino?.niveles.findIndex((n) => mismaCasilla(extremos(eje, n), que)) ?? -1;
  if (i < 0) return null;
  return { numero: camino.numero, niveles: [...camino.niveles.slice(0, i), { ...camino.niveles[i], hasta: eje.fin }] };
}

/** Los pines seguidos que hay de `ini` a `fin`, sin los huecos entre tramos. */
export function trozosDeCasilla(eje, { ini, fin }) {
  return eje.tramos
    .map(({ bordes }) => ({ ini: Math.max(ini, bordes[0]), fin: Math.min(fin, bordes.at(-1)) }))
    .filter((t) => t.fin > t.ini);
}

/** La opacidad de cada nivel, del concreto al general: se ve de quién es el pin y luego de qué grupo. */
export const TONOS = [0.42, 0.3, 0.22];
const AMBAR = [255, 166, 0];
const COLOR = AMBAR.join(', ');
/** Por cuánto multiplica lo de debajo el ámbar con esa opacidad (mix-blend-mode: multiply). */
export const tinteDeLuz = (tono) => AMBAR.map((c) => 1 - tono * (1 - c / 255));

/**
 * La silueta de un camino: una sola pieza, sin juntas ni solapes, y el tono de cada nivel.
 * @param {{niveles:object[]}} camino de caminoDeCabecera
 * @param {number} k px del panel por mm
 * @param {{x:number, y:number}} origen de la franja donde va, en px del panel
 * @param {boolean} esFila si los niveles van de izquierda a derecha
 * @returns {{left:string, top:string, width:string, height:string, clipPath:string, background:string}}
 */
export function siluetaDeCabecera({ niveles }, k, origen, esFila) {
  const px = (v) => Math.round(v * 1000) / 1000;
  const ini = Math.min(...niveles.map((n) => n.ini));
  const fin = Math.max(...niveles.map((n) => n.fin));
  const desde = niveles[0].desde;
  const hasta = niveles.at(-1).hasta;
  // Se baja por un lado y se vuelve por el otro
  const ida = [], vuelta = [];
  for (const n of niveles) {
    for (const largo of [n.desde, n.hasta]) {
      ida.push([n.ini, largo]);
      vuelta.unshift([n.fin, largo]);
    }
  }
  const puntos = [...ida, ...vuelta].map(([ancho, largo]) => {
    const [a, l] = [`${px((ancho - ini) * k)}px`, `${px((largo - desde) * k)}px`];
    return esFila ? `${l} ${a}` : `${a} ${l}`;
  });
  const franjas = niveles.map((n, i) => {
    const tono = TONOS[Math.min(niveles.length - 1 - i, TONOS.length - 1)];
    return `rgba(${COLOR}, ${tono}) ${px((n.desde - desde) * k)}px ${px((n.hasta - desde) * k)}px`;
  });
  const ancho = [px(ini * k), px((fin - ini) * k)];
  const largo = [px(desde * k), px((hasta - desde) * k)];
  const [[x, w], [y, h]] = esFila ? [largo, ancho] : [ancho, largo];
  return {
    left: `${px(x - origen.x)}px`, top: `${px(y - origen.y)}px`, width: `${w}px`, height: `${h}px`,
    clipPath: `polygon(${puntos.join(', ')})`,
    background: `linear-gradient(to ${esFila ? 'right' : 'bottom'}, ${franjas.join(', ')})`
  };
}
