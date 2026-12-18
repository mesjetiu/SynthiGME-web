/**
 * Display del frecuencímetro (panel 2): ocho cifras rojas de siete segmentos
 * detrás de la ventana del dibujo del panel.
 *
 * Las cifras y el punto, como los maneja el contador (ICM7216): los ceros a la
 * izquierda del punto se apagan, los de la derecha no; y si la cuenta no cabe
 * en ocho cifras se enciende el punto de la primera y no se apaga ningún cero.
 *
 * Solo toca el DOM de las cifras que cambian: con la misma lectura no hay ni
 * una mutación, que es lo que haría repintar el panel (y, con todo el mueble a
 * la vista, rehacer su instantánea: ui/instantaneasPaneles.js).
 */

import { frequencyMeterConfig } from '../configs/index.js';

const SVG_NS = 'http://www.w3.org/2000/svg';
const DIGITS = frequencyMeterConfig.display.digits;

/** Segmentos encendidos por cifra (con rabo en el 6 y el 9, como el ICM7216). */
export const DIGIT_SEGMENTS = [
  'abcdef', 'bc', 'abdeg', 'abcdg', 'bcfg', 'acdfg', 'acdefg', 'abc', 'abcdefg', 'abcdfg'
];

/**
 * Qué enseña cada cifra.
 * @param {{count: number, overflow?: boolean}} reading - cuenta de 0 a 99999999
 * @param {number} decimalPoint - cifra que lleva el punto (1 = la derecha)
 * @returns {Array<{digit: number|null, point: boolean}>} de izquierda a
 *   derecha; digit null = cifra apagada
 */
export function digitsFor({ count, overflow = false }, decimalPoint) {
  const text = String(Math.max(0, Math.floor(count))).padStart(DIGITS, '0').slice(-DIGITS);
  let blanking = !overflow;
  return [...text].map((ch, i) => {
    const position = DIGITS - i;
    if (ch !== '0' || position <= decimalPoint) blanking = false;
    return {
      digit: blanking ? null : Number(ch),
      point: position === decimalPoint || (overflow && position === DIGITS)
    };
  });
}

/** La lectura como texto («0.44», «10000.00»), para quien no ve el dibujo. */
export function textFor(cells) {
  return cells
    .map(({ digit, point }) => (digit === null ? '' : digit) + (point ? '.' : ''))
    .join('')
    .replace(/\.$/, '');
}

// Geometría en px del panel. La ventana mide 316,8 × 48,6 con un marco oscuro
// de 4 px a la izquierda y de 1,8 arriba; ocho celdas iguales.
const WINDOW = { w: 316.8, h: 48.6 };
const CELL = { x0: 4, w: 39.1 };
const DIGIT = { w: 19, h: 33, y: 8.6, stroke: 4.2, slant: -8 };

/** Polígonos de los siete segmentos en una caja de w × h, con su grueso t. */
function segmentPolygons({ w, h, stroke: t }) {
  const m = h / 2;
  const g = 0.5; // separación entre segmentos
  const k = t / 2;
  const horizontal = (y) => [
    [k + g, y], [k + g + k, y - k], [w - t - g, y - k], [w - k - g, y], [w - t - g, y + k], [k + g + k, y + k]
  ];
  const vertical = (x, y1, y2) => [
    [x, y1 + g], [x + k, y1 + k + g], [x + k, y2 - k - g], [x, y2 - g], [x - k, y2 - k - g], [x - k, y1 + k + g]
  ];
  return {
    a: horizontal(k),
    b: vertical(w - k, k, m),
    c: vertical(w - k, m, h - k),
    d: horizontal(h - k),
    e: vertical(k, m, h - k),
    f: vertical(k, k, m),
    g: horizontal(m)
  };
}

const svg = (tag, attrs) => {
  const el = document.createElementNS(SVG_NS, tag);
  for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, v);
  return el;
};

export class FrequencyMeterDisplay {
  /**
   * @param {Object} [options]
   * @param {number} [options.overviewRefreshMs] - con el panel pintado como
   *   instantánea (todo el mueble a la vista), una cifra nueva cada tanto
   */
  constructor({ overviewRefreshMs = frequencyMeterConfig.display.overviewRefreshMs } = {}) {
    this._overviewRefreshMs = overviewRefreshMs;
    this._pending = null;
    this._timer = null;
    this._lastPaint = -Infinity;
    this._cells = [];
    this._decimalPoint = null;
    /** Lo que se lee ahora mismo */
    this.text = '';
    this.element = this._build();
    this._paint({ count: 0, overflow: false }, 1);
  }

  _build() {
    const root = svg('svg', {
      class: 'freq-meter-display',
      viewBox: `0 0 ${WINDOW.w} ${WINDOW.h}`,
      role: 'img'
    });
    const polygons = Object.entries(segmentPolygons(DIGIT))
      .map(([name, pts]) => [name, pts.map(p => p.map(v => v.toFixed(2)).join(',')).join(' ')]);
    for (let i = 0; i < DIGITS; i++) {
      const x = CELL.x0 + CELL.w * i + (CELL.w - DIGIT.w) / 2;
      const group = svg('g', { transform: `translate(${x.toFixed(2)} ${DIGIT.y}) skewX(${DIGIT.slant})` });
      // La inclinación corre el pie a la izquierda: se compensa medio alto
      const shift = Math.tan(-DIGIT.slant * Math.PI / 180) * DIGIT.h / 2;
      const inner = svg('g', { transform: `translate(${shift.toFixed(2)} 0)` });
      const segments = {};
      for (const [name, points] of polygons) {
        segments[name] = svg('polygon', { points, class: 'freq-meter-display__seg' });
        inner.appendChild(segments[name]);
      }
      segments.point = svg('rect', {
        x: DIGIT.w + 3, y: DIGIT.h - DIGIT.stroke, width: DIGIT.stroke, height: DIGIT.stroke,
        class: 'freq-meter-display__seg'
      });
      inner.appendChild(segments.point);
      group.appendChild(inner);
      root.appendChild(group);
      this._cells.push({ segments, lit: '' });
    }
    return root;
  }

  /**
   * Enseña una lectura (en la vista general, como mucho una cada
   * overviewRefreshMs; siempre acaba enseñando la última). Si se mueve el punto
   * es que se ha girado un mando, y el panel se rehace igual: en el acto.
   */
  show(reading, decimalPoint) {
    const wait = decimalPoint === this._decimalPoint && this.element.closest?.('.en-lienzo')
      ? this._lastPaint + this._overviewRefreshMs - Date.now()
      : 0;
    if (wait <= 0) {
      clearTimeout(this._timer);
      this._timer = null;
      this._paint(reading, decimalPoint);
      return;
    }
    this._pending = [reading, decimalPoint];
    if (this._timer) return;
    this._timer = setTimeout(() => {
      this._timer = null;
      this._paint(...this._pending);
    }, wait);
    this._timer?.unref?.();
  }

  _paint(reading, decimalPoint) {
    this._decimalPoint = decimalPoint;
    const cells = digitsFor(reading, decimalPoint);
    const text = textFor(cells);
    cells.forEach(({ digit, point }, i) => {
      const cell = this._cells[i];
      const lit = (digit === null ? '' : DIGIT_SEGMENTS[digit]) + (point ? '.' : '');
      if (lit === cell.lit) return;
      for (const [name, el] of Object.entries(cell.segments)) {
        const key = name === 'point' ? '.' : name;
        const on = lit.includes(key);
        if (on !== cell.lit.includes(key)) el.classList.toggle('is-on', on);
      }
      cell.lit = lit;
      this._lastPaint = Date.now();
    });
    const label = reading.overflow ? `${text} (overflow)` : text;
    if (label !== this.text) {
      this.text = label;
      this.element.setAttribute('aria-label', label);
    }
  }
}

export default FrequencyMeterDisplay;
