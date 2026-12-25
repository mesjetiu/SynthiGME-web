/**
 * La letra de las etiquetas de la regleta: mayúsculas escritas a bolígrafo en una cinta, como la de la caja del teclado
 * doble del Gabinete (design/mueble/regleta.py). Son trazos, no una tipografía: salen igual en todos los aparatos y también
 * en las fotos de los paneles. Lo que no se sabe escribir así (otros alfabetos) va con la letra del sistema.
 *
 * Sin DOM: devuelve el SVG como texto.
 */

/** Cada letra en una celda de 1 × 1, con la y hacia abajo. */
const LETRAS = {
  A: 'M.02 1L.44 0L.86 1M.18 .64L.7 .62', B: 'M.12 .02L.06 1M.04 .04C.6-.08 .86 .3 .2 .46C.96 .46 .92 1.04 .04 .98',
  C: 'M.84 .14C.56-.1 .06 .06 .06 .54C.06 1.04 .6 1.1 .86 .84', D: 'M.1 0L.06 1M.02 .04C.7-.06 .95 .3 .86 .56C.78 .86 .4 1.04 .04 .98',
  E: 'M.8 .02L.12 .06L.06 .98L.8 .94M.1 .5L.64 .46', F: 'M.82 .02L.12 .06L.08 1M.1 .5L.62 .47',
  G: 'M.82 .14C.54-.1 .06 .04 .06 .54C.06 1.06 .7 1.08 .84 .78L.84 .56L.52 .57', H: 'M.1 0L.06 1M.82 0L.8 1M.08 .5L.8 .47',
  I: 'M.46 0L.42 1', J: 'M.7 0L.68 .74C.62 1.08 .14 1.06 .1 .74', K: 'M.12 0L.08 1M.8 0L.12 .56L.84 1', L: 'M.14 0L.06 .98L.78 .94',
  M: 'M.04 1L.12 0L.46 .62L.8 .02L.88 1', N: 'M.08 1L.12 0L.76 .98L.82 0', O: 'M.5 .02C.1 0-.02 .4 .08 .72C.2 1.06 .66 1.06 .84 .7C.98 .36 .84 .04 .44 .03',
  P: 'M.12 0L.08 1M.06 .05C.8-.1 .94 .5 .12 .56', Q: 'M.5 .02C.1 0-.02 .4 .08 .72C.2 1.06 .66 1.06 .84 .7C.98 .36 .84 .04 .44 .03M.56 .7L.9 1.06',
  R: 'M.12 0L.06 1M.04 .04C.8-.1 .86 .46 .14 .52L.84 1', S: 'M.78 .12C.5-.1 .1 .06 .16 .3C.24 .54 .8 .46 .8 .74C.78 1.06 .24 1.08 .06 .84',
  T: 'M.02 .06L.86 0M.44 .03L.4 1', U: 'M.06 0C.02 .4-.02 .98 .44 1C.86 1 .84 .5 .86-.02', V: 'M.04 0L.42 1L.86 0', W: 'M.02 0L.2 1L.46 .34L.68 1L.92 0',
  X: 'M.08 0L.82 1M.82 0L.06 1', Y: 'M.04 0L.44 .48M.86-.02L.3 1', Z: 'M.08 .05L.8 .02L.06 .97L.84 .95',
  0: 'M.46 .02C.12 0 .02 .4 .1 .72C.2 1.06 .62 1.06 .76 .7C.88 .36 .78 .04 .42 .03', 1: 'M.2 .22L.5 0L.46 1', 2: 'M.12 .2C.24-.1 .78-.06 .74 .3C.7 .56 .2 .76 .08 .98L.82 .95',
  3: 'M.12 .08C.5-.1 .84 .1 .7 .32C.62 .44 .4 .46 .34 .46C.7 .44 .92 .7 .72 .9C.54 1.08 .22 1.04 .06 .9', 4: 'M.52 0L.06 .66L.84 .62M.62 .36L.58 1',
  5: 'M.76 .02L.2 .05L.14 .46C.5 .3 .86 .5 .78 .78C.68 1.08 .24 1.06 .06 .9', 6: 'M.66 .02C.3 .14 .04 .5 .1 .8C.2 1.1 .74 1.04 .74 .72C.72 .42 .28 .44 .12 .68',
  7: 'M.06 .05L.82 .02L.34 1M.26 .5L.72 .47', 8: 'M.7 .16C.5-.08 .1 .04 .18 .28C.28 .52 .8 .5 .78 .8C.72 1.08 .1 1.06 .1 .78C.12 .52 .7 .46 .7 .16',
  9: 'M.74 .3C.62-.06 .1-.02 .12 .3C.16 .62 .66 .56 .74 .26L.66 1',
  '.': 'M.3 .94L.34 1', ',': 'M.36 .9L.26 1.14', '-': 'M.16 .52L.68 .5', '+': 'M.1 .54L.78 .5M.45 .2L.43 .84', '/': 'M.72-.04L.14 1.06', ':': 'M.4 .3L.43 .36M.4 .88L.43 .94',
  '(': 'M.6-.04C.26 .24 .24 .8 .56 1.08', ')': 'M.3-.04C.66 .24 .64 .8 .3 1.08', '&': 'M.84 .98C.5 .7 .14 .3 .3 .1C.46-.08 .7 .1 .56 .3C.4 .5 .02 .6 .1 .86C.24 1.12 .7 .98 .8 .56',
  "'": 'M.46 0L.42 .24', '#': 'M.34 .1L.2 .92M.68 .08L.54 .92M.08 .36L.84 .33M.04 .68L.8 .65', '_': 'M.04 1L.84 1', '’': 'M.46 0L.42 .24'
};
/** Las tildes y demás, que van encima (o debajo) de su letra. */
const MARCAS = {
  '\u0301': 'M.4-.14L.6-.34', '\u0300': 'M.56-.14L.34-.34', '\u0302': 'M.26-.14L.45-.34L.64-.14', '\u030c': 'M.26-.34L.45-.14L.64-.34', '\u0303': 'M.22-.18C.36-.38 .5-.08 .68-.3',
  '\u0308': 'M.28-.26L.31-.2M.6-.26L.63-.2', '\u030a': 'M.45-.4C.28-.4 .28-.14 .45-.14C.62-.14 .62-.4 .45-.4', '\u0327': 'M.46 1.02C.62 1.12 .5 1.26 .34 1.2'
};
const PASO = 1.22;
const TINTA = '#24407f';
const n = (v) => Math.round(v * 100) / 100;

const escapar = (s) => s.replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

/** Un trazado de una celda de 1 × 1, a su tamaño y en su sitio: solo lleva M, L y C, así que las cifras van de dos en dos. */
function aEscala(d, x, y, ancho, alto) {
  let vez = 0;
  return d.replace(/-?\d*\.?\d+/g, (v) => {
    const px = vez++ % 2 ? y + v * alto : x + v * ancho;
    return `${vez % 2 ? ' ' : ','}${n(px)}`;
  });
}

/** Las letras de un texto, cada una con sus marcas; null si hay alguna que no se sabe escribir. */
function trazosDe(texto) {
  const letras = [];
  for (const c of texto.toUpperCase().normalize('NFD')) {
    if (MARCAS[c]) { if (letras.length) letras[letras.length - 1] += MARCAS[c]; }
    else if (c === ' ') letras.push('');
    else if (LETRAS[c]) letras.push(LETRAS[c]);
    else return null;
  }
  return letras;
}

/**
 * Parte un texto en las líneas que caben en una etiqueta: una si es corto; si no, dos, por el espacio que mejor lo reparta.
 * Lo que aun así no quepa se corta con un punto, como quien se queda sin cinta.
 * @returns {string[]}
 */
export function enLineas(texto, { corto = 9, largo = 11 } = {}) {
  const limpio = texto.trim().replace(/\s+/g, ' ');
  const cortar = (s) => (s.length > largo ? `${s.slice(0, largo - 1).trimEnd()}.` : s);
  if (limpio.length <= corto || !limpio.includes(' ')) return [cortar(limpio)];
  const huecos = [...limpio].flatMap((c, i) => (c === ' ' ? [i] : []));
  const peor = (i) => Math.max(i, limpio.length - i - 1);
  const mejor = huecos.reduce((a, b) => (peor(b) < peor(a) ? b : a));
  return [limpio.slice(0, mejor), limpio.slice(mejor + 1)].map(cortar);
}

/**
 * El texto escrito dentro de una caja de `ancho` × `alto`, centrado.
 * @returns {string} SVG, para dentro de un `<svg>`
 */
export function escribirEnCinta(texto, ancho, alto) {
  const lineas = enLineas(texto);
  const cada = alto / lineas.length;
  return lineas.map((linea, i) => {
    const letras = trazosDe(linea);
    const altura = Math.min(lineas.length > 1 ? cada * 0.66 : cada * 0.56, 9.5);
    const y = cada * i + (cada - altura) / 2 + (lineas.length > 1 ? 0.3 : 0);
    if (!letras) {
      return `<text x="${n(ancho / 2)}" y="${n(y + altura)}" text-anchor="middle" font-family="sans-serif" font-size="${n(altura * 1.3)}" fill="${TINTA}">${escapar(linea)}</text>`;
    }
    const celda = Math.min(altura * 0.72, ancho / (Math.max(letras.length, 1) * PASO));
    const x0 = (ancho - (letras.length * PASO - (PASO - 0.88)) * celda) / 2;
    const d = letras.map((letra, k) => (letra ? aEscala(letra, x0 + k * PASO * celda, y, celda, altura) : '')).join('');
    return `<path d="${d}" fill="none" stroke="${TINTA}" stroke-width="${n(Math.min(1.05, altura * 0.13))}" stroke-linecap="round" stroke-linejoin="round"/>`;
  }).join('');
}
