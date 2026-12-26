/**
 * Las cuentas del minimapa (ui/minimapa.js): de lo que mide el Synthi a su dibujo en pequeño, de la vista al recuadro y de
 * un punto del dibujo a la vista que lo enseña. Módulo puro, sin DOM.
 *
 * El plano es el Synthi de cerca, con todo de frente: el armario, el pupitre y el teclado que cuelga debajo. Sus medidas
 * son las de la vista general (px a escala 1), con el origen en la esquina del armario.
 */

/** La imagen del Synthi entero (design/minimapa/dibujar.mjs), en px suyos: su ancho es el del armario. */
export const IMAGEN = Object.freeze({ ruta: './assets/panels/minimapa.webp', ancho: 600 });
/** Aire por debajo del teclado, en px de la vista. */
const AIRE = 20;

/** Lo que mide de ancho en pantalla, y lo más que ocupa de la ventana. */
export const TAMANO = Object.freeze({ grande: 200, pequeno: 116, parte: 0.36 });

/** La caja del Synthi entero en el mueble plano, en px de la vista. */
export function cajaDelMueble({ piezas }) {
  const { armario, teclado, reposabrazos } = piezas;
  const abajo = Math.max(reposabrazos.y + reposabrazos.alto, teclado ? teclado.y + teclado.alto + AIRE : 0);
  return { x: armario.x, y: armario.y, w: armario.ancho, h: abajo - armario.y };
}

/** La caja que abarca unas cuantas (los paneles de la vista plana), o null si no hay ninguna. */
export function cajaQueAbarca(cajas) {
  if (!cajas.length) return null;
  const x = Math.min(...cajas.map(c => c.x));
  const y = Math.min(...cajas.map(c => c.y));
  return { x, y, w: Math.max(...cajas.map(c => c.x + c.w)) - x, h: Math.max(...cajas.map(c => c.y + c.h)) - y };
}

/** Cuánto mide en pantalla, con la forma de `caja`. */
export function tamanoDelMinimapa(caja, ventana, pequeno) {
  const ancho = Math.min(pequeno ? TAMANO.pequeno : TAMANO.grande, ventana.w * TAMANO.parte, (ventana.h * TAMANO.parte * caja.w) / caja.h);
  const w = Math.round(ancho);
  return { w, h: Math.round((w * caja.h) / caja.w) };
}

const entre = (v, min, max) => Math.min(Math.max(v, min), max);

/**
 * El recuadro de lo que se ve, en px del dibujo y sin salirse de él. Si no se ve nada del Synthi, queda en el borde.
 *
 * @param {{s:number, x:number, y:number, w:number, h:number}} vista escala, desplazamiento y tamaño de la ventana
 * @param {{x,y,w,h}} caja lo dibujado, en px de la vista
 * @param {{w,h}} mapa lo que mide el dibujo
 */
export function recuadroDeLaVista(vista, caja, mapa) {
  const k = mapa.w / caja.w;
  const enMapa = (px, desplazado, origen, tope) => entre(((px - desplazado) / vista.s - origen) * k, 0, tope);
  const x = enMapa(0, vista.x, caja.x, mapa.w);
  const y = enMapa(0, vista.y, caja.y, mapa.h);
  return { x, y, w: enMapa(vista.w, vista.x, caja.x, mapa.w) - x, h: enMapa(vista.h, vista.y, caja.y, mapa.h) - y };
}

/** El sitio del Synthi (px de la vista) que hay en un punto del dibujo. */
export function puntoDelMapa(punto, caja, mapa) {
  const k = caja.w / mapa.w;
  return { x: caja.x + entre(punto.x, 0, mapa.w) * k, y: caja.y + entre(punto.y, 0, mapa.h) * k };
}

/** ¿Cae el punto en el recuadro? Con `aire`, también un poco por fuera: de cerca es más pequeño que un dedo. */
export function enElRecuadro(punto, recuadro, aire = 0) {
  return punto.x >= recuadro.x - aire && punto.x <= recuadro.x + recuadro.w + aire
    && punto.y >= recuadro.y - aire && punto.y <= recuadro.y + recuadro.h + aire;
}

/** El medio de la ventana, en px del dibujo. Aunque caiga fuera de él. */
export function medioDeLaVista(vista, caja, mapa) {
  const k = mapa.w / caja.w;
  return { x: ((vista.w / 2 - vista.x) / vista.s - caja.x) * k, y: ((vista.h / 2 - vista.y) / vista.s - caja.y) * k };
}

/** Lo contrario: el desplazamiento que deja en medio de la ventana un punto del dibujo, dentro o fuera de él. */
export function vistaConElMedioEn(medio, vista, caja, mapa) {
  const k = caja.w / mapa.w;
  return vistaEnPunto({ x: caja.x + medio.x * k, y: caja.y + medio.y * k }, vista.s, { w: vista.w, h: vista.h });
}

/** Lo que hay que mover el dedo (px) para que un recuadro cogido por fuera acabe debajo de él. */
export const ALCANCE = 24;

/** Lo que separa el dedo del medio del recuadro, de lo que había al cogerlo y los px que ha recorrido el dedo desde entonces: se va cerrando, sin saltos. */
export function alcanzar(separacion, recorrido) {
  const queda = Math.max(0, 1 - recorrido / ALCANCE);
  return { x: separacion.x * queda, y: separacion.y * queda };
}

/** El desplazamiento con el que un sitio del Synthi queda en medio de la ventana, o de lo que haya libre en ella. */
export function vistaEnPunto(punto, escala, ventana, libre = null) {
  const l = libre || { x: 0, y: 0, ...ventana };
  return { offsetX: l.x + l.w / 2 - punto.x * escala, offsetY: l.y + l.h / 2 - punto.y * escala };
}
