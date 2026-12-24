/**
 * Adónde llevar la vista para que un detalle de un panel (un mando, un pin) se vea bien y no quede debajo
 * de lo que tape parte de la ventana: el panel entero si el detalle ya se ve bastante grande y, si no, más
 * cerca y con el detalle en el centro de lo libre. Y el Synthi entero al lado de lo que tape.
 *
 * @module navigation/detalle
 */

/** Aire alrededor del detalle: en px de la ventana, y cuánto más grande que él ha de ser lo libre. */
const MARGEN = 14;
const HOLGURA = 1.25;
/** Lo que mide de ancho un panel en sus px. */
const ANCHO_PANEL = 760;

const sujetar = (v, min, max) => Math.max(min, Math.min(max, v));

/** El desplazamiento en un eje. `p`, el panel; `z`, el detalle; `v`, la ventana; `l`, lo libre: [inicio, largo]. */
function eje(s, p, z, v, l) {
  const cabe = (d) => z[0] * s + d >= l[0] + MARGEN && (z[0] + z[1]) * s + d <= l[0] + l[1] - MARGEN;
  const centrado = (v - p[1] * s) / 2 - p[0] * s;
  const alDetalle = l[0] + l[1] / 2 - (z[0] + z[1] / 2) * s;
  // Si el panel no cabe, que al menos no se vea nada de fuera
  const d = p[1] * s <= v ? centrado : sujetar(alDetalle, v - (p[0] + p[1]) * s, -p[0] * s);
  return cabe(d) ? d : alDetalle;
}

/** Lo que deja libre algo que tape parte de la ventana mientras se navega (la tarjeta de un tutorial). */
let libreAhora = null;

/** @param {{x,y,w,h}|null} caja lo libre, en px de la ventana; null si ya no hay nada que tape */
export function ponerLibre(caja) {
  libreAhora = caja;
}

/** @returns {{x,y,w,h}|null} */
export const loLibre = () => libreAhora;

/**
 * Una vista del mueble o de un panel, corrida para que quede en el centro de lo libre: con el mismo zoom, la
 * tarjeta de un tutorial no tapa los paneles de un lado. Si no cabe, pegado al borde contrario a la tarjeta.
 *
 * @param {{scale:number, offsetX:number, offsetY:number}} vista
 * @param {{x,y,w,h}} mueble lo que ha de verse, en px de la vista
 * @param {{x,y,w,h}} libre lo que no tapa nada (px de la ventana)
 * @param {{w,h}} ventana
 */
export function vistaEnLoLibre({ scale: s, offsetX, offsetY }, mueble, libre, ventana) {
  const correr = (d, m, l, v) => {
    if (l[1] >= v) return d;
    const largo = m[1] * s;
    const sobra = l[1] - largo;
    const desde = sobra >= 0 ? l[0] + sobra / 2 : l[0] > 0 ? v - largo : 0;
    return desde - m[0] * s;
  };
  return {
    scale: s,
    offsetX: correr(offsetX, [mueble.x, mueble.w], [libre.x, libre.w], ventana.w),
    offsetY: correr(offsetY, [mueble.y, mueble.h], [libre.y, libre.h], ventana.h)
  };
}

/**
 * Hasta dónde se puede subir y bajar el mueble. De pie, la tarjeta va abajo: lo último del mueble (el teclado)
 * ha de poder subir por encima de ella, con el mismo margen que se da a la ventana.
 *
 * @param {[number, number]} topes los de la ventana, sin tarjeta
 * @param {number} alto el del mueble, en px de la ventana
 * @param {{y,h}} libre
 * @param {number} margen
 */
export const topesEnLoLibre = ([min, max], alto, libre, margen) =>
  [Math.min(min, libre.y + libre.h - margen - alto), Math.max(max, libre.y + margen)];

/**
 * @param {object} de
 * @param {{x,y,w,h}} de.panel su sitio en el mueble plano
 * @param {number} de.escala la que encaja el panel entero en la ventana
 * @param {number} de.maxima
 * @param {{x,y,w,h}} de.zona el detalle, en px del panel
 * @param {number} [de.ancho] los que tiene de ancho (los paneles, 760)
 * @param {number} de.lado lo que ha de medir su lado corto en la ventana (px)
 * @param {{x,y,w,h}} de.libre lo que no tapa nada (px de la ventana)
 * @param {{w,h}} de.ventana
 * @returns {{s:number, x:number, y:number}}
 */
export function vistaDeDetalle({ panel, escala, maxima, zona, ancho = ANCHO_PANEL, lado, libre, ventana }) {
  const k = panel.w / ancho;
  const z = { x: panel.x + zona.x * k, y: panel.y + zona.y * k, w: zona.w * k, h: zona.h * k };
  const cabe = Math.min(libre.w / (z.w * HOLGURA), libre.h / (z.h * HOLGURA), maxima);
  const s = Math.max(escala, Math.min(lado / Math.min(z.w, z.h), cabe));
  return {
    s,
    x: eje(s, [panel.x, panel.w], [z.x, z.w], ventana.w, [libre.x, libre.w]),
    y: eje(s, [panel.y, panel.h], [z.y, z.h], ventana.h, [libre.y, libre.h])
  };
}
