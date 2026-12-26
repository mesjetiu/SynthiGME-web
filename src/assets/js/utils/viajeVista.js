/**
 * Los viajes automáticos de la vista (doble toque, regleta, teclado, tutoriales, minimapa, giro…):
 * por dónde va, cuánto tarda y con qué arranque y qué frenada. Puro, sin DOM; los mueve la
 * navegación (navigation/viewportNavigation.js). Lo medido, en design/viajes/LEEME.md.
 *
 * - El camino es el de van Wijk y Nuij («Smooth and efficient zooming and panning», 2003): el
 *   tamaño cambia en proporción, que es como lo ve el ojo, y si hay que ir lejos sin cambiar de
 *   tamaño, se aleja un poco por el camino.
 * - El tiempo sale de lo largo que es ese camino, no de quién lo pide.
 * - La curva sale y llega con velocidad y aceleración cero: sin tirones en las puntas.
 */

/** Cuánto se aleja en los viajes largos: con 1,1, a dos pantallas de distancia, se aleja 1,6 veces. */
const RHO = 1.1;

/** Sacudida mínima: arrancada y frenada iguales. */
const simetrica = (t) => t * t * t * (10 + t * (-15 + 6 * t));
/** La frenada, más larga que la arrancada: lo más deprisa, al 40 % del tiempo. */
const frenadaLarga = (t) => t * t * t * (20 + t * (-45 + t * (36 - 10 * t)));

/**
 * Las maneras de viajar, para elegir una (ui/pruebaViajes.js). Tiempos en ms: `base` más
 * `porTramo` por cada unidad del camino (acercarse 2,7 veces es una), entre `minimo` y `maximo`.
 */
export const MANERAS = Object.freeze({
  a: Object.freeze({ curva: frenadaLarga, base: 350, porTramo: 360, minimo: 350, maximo: 1200 }),
  b: Object.freeze({ curva: simetrica, base: 450, porTramo: 500, minimo: 450, maximo: 1600 }),
  c: Object.freeze({ curva: simetrica, base: 260, porTramo: 280, minimo: 260, maximo: 900 })
});
export const MANERA_DE_SERIE = 'a';

const entre = (v, a, b) => Math.min(b, Math.max(a, v));

/**
 * El viaje de una vista a otra ({ scale, offsetX, offsetY }, px de la ventana).
 * @param {{w:number, h:number}} ventana
 * @returns {{ duracion:number, largo:number, curva:Function, en:(t:number)=>{scale:number, offsetX:number, offsetY:number} }}
 *   `en(t)`: la vista a la fracción `t` del tiempo (0 a 1)
 */
export function crearViaje(desde, hasta, ventana, manera = MANERAS[MANERA_DE_SERIE]) {
  // Lo que abarca la vista y dónde está su centro, en px del Synthi
  const lado = Math.sqrt(ventana.w * ventana.h) || 1;
  const centro = (v) => ({ x: (ventana.w / 2 - v.offsetX) / v.scale, y: (ventana.h / 2 - v.offsetY) / v.scale });
  const [w0, w1] = [lado / desde.scale, lado / hasta.scale];
  const [c0, c1] = [centro(desde), centro(hasta)];
  const d = Math.hypot(c1.x - c0.x, c1.y - c0.y);
  const k = Math.log(w1 / w0);
  let largo; // en veces e del tamaño
  let camino; // s (0 a 1) → { w, u }, u = fracción de la distancia

  if (d / Math.min(w0, w1) < 1e-3) {
    largo = Math.abs(k);
    camino = (s) => ({ w: w0 * Math.exp(k * s), u: s });
  } else {
    const r2 = RHO * RHO;
    const r4d2 = r2 * r2 * d * d;
    // −asinh(b) es ln(√(b²+1) − b) sin perder cifras cuando b es grande
    const r0 = -Math.asinh((w1 * w1 - w0 * w0 + r4d2) / (2 * w0 * r2 * d));
    const r1 = -Math.asinh((w1 * w1 - w0 * w0 - r4d2) / (2 * w1 * r2 * d));
    largo = r1 - r0;
    const tanh0 = Math.tanh(r0);
    const cosh0 = Math.cosh(r0);
    camino = (s) => {
      const r = r0 + largo * s;
      // cosh0·(tanh(r) − tanh0) = sinh(r − r0) / cosh(r)
      return { w: w0 * cosh0 / Math.cosh(r), u: (w0 * cosh0 * (Math.tanh(r) - tanh0)) / (r2 * d) };
    };
  }

  const en = (t) => {
    if (t >= 1) return { scale: hasta.scale, offsetX: hasta.offsetX, offsetY: hasta.offsetY };
    if (t <= 0) return { scale: desde.scale, offsetX: desde.offsetX, offsetY: desde.offsetY };
    const { w, u } = camino(manera.curva(t));
    const scale = lado / w;
    return {
      scale,
      offsetX: ventana.w / 2 - (c0.x + (c1.x - c0.x) * u) * scale,
      offsetY: ventana.h / 2 - (c0.y + (c1.y - c0.y) * u) * scale
    };
  };
  const quieto = largo < 1e-4;
  return {
    largo,
    duracion: quieto ? 0 : entre(manera.base + manera.porTramo * largo, manera.minimo, manera.maximo),
    curva: manera.curva,
    en
  };
}
