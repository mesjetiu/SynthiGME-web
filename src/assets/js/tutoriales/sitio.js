/**
 * Dónde se ve en la ventana algo de un panel, para señalarlo.
 *
 * En la vista general del modo zoom los paneles van en un lienzo WebGL (ui/vistaHibrida.js): de lejos,
 * en perspectiva y con los mandos del panel 7 en relieve; de cerca, planos. La caja del elemento no
 * dice dónde se ve hasta que la vista se para. Lo dice la cuenta del propio lienzo
 * (escenaMueble.enVentana), que vale parado y en marcha, y no obliga al navegador a medir nada.
 *
 * En los demás casos (una ventana flotante, el modo Ventanas, la vista plana, sin WebGL), el elemento
 * se ve donde está su caja.
 *
 * @module tutoriales/sitio
 */

import { enVentana, planosDe } from '../utils/escenaMueble.js';
import { PANELES_PUPITRE } from '../utils/muebleGeometry.js';
import { PANEL_EN_RELIEVE } from '../utils/relievePanel7.js';
import { MM, TECLADO, puntoDelDibujo } from '../utils/volumenTeclado.js';

/** El lado de un panel, en sus px. */
export const LADO = 760;

/**
 * Las cuatro esquinas de una caja de un panel, como las pinta el lienzo, en px de la ventana.
 * @param {ReturnType<import('../utils/muebleGeometry.js').calcularMueble>} g el mueble de ahora
 * @param {string} panelId
 * @param {{x:number, y:number, w:number, h:number}} caja px del panel
 * @param {{s:number, x:number, y:number}} vista
 * @param {number} [alto] lo que sobresale de la chapa (px del panel)
 * @returns {{x:number, y:number}[]} arriba a la izquierda, arriba a la derecha, abajo a la derecha, abajo a la izquierda
 */
export function esquinasEnElLienzo(g, panelId, caja, vista, alto = 0) {
  const hueco = g.huecos[panelId];
  const k = hueco.ancho / LADO;
  const planos = planosDe(g);
  const plano = PANELES_PUPITRE.includes(panelId) ? 'pupitre' : 'frente';
  const punto = (x, y) => enVentana(planos, plano, hueco.x + x * k, hueco.y + y * k, vista, alto * k);
  const [x1, y1] = [caja.x + caja.w, caja.y + caja.h];
  return [punto(caja.x, caja.y), punto(x1, caja.y), punto(x1, y1), punto(caja.x, y1)];
}

/**
 * Lo mismo para algo del teclado doble, que no es un panel: va en volumen, delante del pie, y al acercarse es su
 * dibujo (muebleGeometry.cajaDelTeclado).
 * @param {{x,y,w,h}} caja px del dibujo del teclado (utils/volumenTeclado.js)
 */
export function esquinasDelTeclado(g, caja, vista) {
  const { origen, perspectiva, suelo, teclado: { plano, arribaPlano } } = g;
  const centro = g.margenX + g.ancho / 2;
  const punto = (px, py) => {
    const { x, alto, z, deArriba } = puntoDelDibujo(px, py);
    const w = 1 - (TECLADO.z + z) * MM * (1 - plano) / perspectiva;
    const enPlano = arribaPlano - deArriba;
    return {
      x: vista.x + vista.s * (origen.x + (centro + x * MM - origen.x) / w),
      y: vista.y + vista.s * (origen.y + (suelo - (alto + (enPlano - alto) * plano) * MM) / w)
    };
  };
  const [x1, y1] = [caja.x + caja.w, caja.y + caja.h];
  return [punto(caja.x, caja.y), punto(x1, caja.y), punto(x1, y1), punto(caja.x, y1)];
}

/** La caja recta que cubre unos puntos. */
export function cajaDe(puntos) {
  const xs = puntos.map(p => p.x);
  const ys = puntos.map(p => p.y);
  const [x, y] = [Math.min(...xs), Math.min(...ys)];
  return { x, y, w: Math.max(...xs) - x, h: Math.max(...ys) - y };
}

/**
 * Lo que ocupa en la ventana algo del panel 7 que sobresale: su base y su tapa, que en perspectiva
 * se ve más arriba. Plano, las dos coinciden.
 * @param {number} aplanado 0 = perspectiva, 1 = plano
 */
export function conSuRelieve(g, panelId, caja, vista, { alto = 0, aplanado = 0 } = {}) {
  const base = esquinasEnElLienzo(g, panelId, caja, vista);
  if (panelId !== PANEL_EN_RELIEVE || !alto || aplanado >= 1) return base;
  return [...base, ...esquinasEnElLienzo(g, panelId, caja, vista, alto * (1 - aplanado))];
}

/**
 * La caja de un elemento en los px de su panel. Los del pupitre van inclinados: se mide sin su postura,
 * que se le devuelve en el acto, sin que llegue a verse.
 * @returns {{x:number, y:number, w:number, h:number}|null} null si no se puede medir
 */
export function cajaEnPanel(panel, el) {
  const { style } = panel;
  const antes = style.transform;
  const inclinado = PANELES_PUPITRE.includes(panel.id);
  if (inclinado) style.transform = 'none';
  try {
    const de = panel.getBoundingClientRect();
    const c = el.getBoundingClientRect();
    if (!(de.width > 0) || !(c.width || c.height)) return null;
    const k = LADO / de.width;
    return { x: (c.left - de.left) * k, y: (c.top - de.top) * k, w: c.width * k, h: c.height * k };
  } finally {
    if (inclinado) style.transform = antes;
  }
}

/** Ver de cerca un aparato: que ocupe esta parte de lo libre, a lo ancho o a lo alto, y que se vea casi todo lo que cabe. */
const DE_CERCA = { ocupa: 0.6, seVe: 0.7, al: 0.8 };

/** ¿Se ve de cerca? Pasarse no molesta: solo cuenta lo que cabe. Las dos cajas, en px de la ventana. */
export function seVeDeCerca(caja, libre) {
  const visto = (desde, largo, libre0, cabe) =>
    Math.min(desde + largo, libre0 + cabe) - Math.max(desde, libre0) >= DE_CERCA.seVe * Math.min(largo, cabe);
  return Math.max(caja.w / libre.w, caja.h / libre.h) >= DE_CERCA.ocupa
    && visto(caja.x, caja.w, libre.x, libre.w) && visto(caja.y, caja.h, libre.y, libre.h);
}

/** Lo que ha de medir el lado corto de un aparato para verlo de cerca y entero. */
export const ladoDeCerca = (zona, libre) => Math.min(zona.w, zona.h) * DE_CERCA.al * Math.min(libre.w / zona.w, libre.h / zona.h);
