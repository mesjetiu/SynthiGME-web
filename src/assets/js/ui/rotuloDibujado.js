/**
 * Pone en el rótulo de un mando el dibujo de lo que hace (ui/dibujosDeMandos.js) y lo mantiene al día mientras está a la vista. Se quita
 * en Ajustes; entonces lo que cuenta se queda para el lector de pantalla, sin nada en la página. Solo hay uno a la vez, y con el mando
 * apagado no corre nada: ni reloj, ni fotogramas. Con una `mirilla` (utils/mirilla.js) lleva además un punto, que va por donde va el
 * sonido: lo pone el `punto(lo)` del dibujo, y al moverse no se toca nada más.
 *
 * @module ui/rotuloDibujado
 */

import { showDrawingTooltip } from '../utils/tooltipUtils.js';

const SVG = 'http://www.w3.org/2000/svg';
const ID = 'rotulo-dibujo';

/** @type {{ svg: SVGElement|null, dar: () => Object, puesto: Object[], mando: HTMLElement, pedido: number, mirilla?: Object, punto?: SVGElement }|null} */
let aLaVista = null;

/** Sin dibujo a la vista, lo que se espera a que el mando pare para volver a contarlo. */
const CONTARLO_MS = 250;

const poner = (el, atributo, valor, antes) => { if (valor !== antes) el.setAttribute(atributo, valor); };

/** Lo que cuenta el dibujo y, detrás, lo que hagan los cables. */
const conLoDemas = (texto) => (aLaVista.ademas ? `${texto}. ${aLaVista.ademas}` : texto);

const contar = () => aLaVista.mando.setAttribute('aria-description', conLoDemas(aLaVista.dar().texto));

/** Solo toca lo que ha cambiado desde la vez anterior. */
function pintar() {
  if (!aLaVista.svg) {
    clearTimeout(aLaVista.cuenta);
    aLaVista.cuenta = setTimeout(contar, CONTARLO_MS);
    return;
  }
  const { svg, puesto } = aLaVista;
  aLaVista.dibujo = aLaVista.dar();
  const { clase, ancho, alto, piezas } = aLaVista.dibujo;
  const texto = conLoDemas(aLaVista.dibujo.texto);
  const antes = aLaVista.antes ?? {};
  poner(svg, 'class', `rotulo-dibujo rotulo-dibujo--${clase}`, antes.clase && `rotulo-dibujo rotulo-dibujo--${antes.clase}`);
  poner(svg, 'viewBox', `0 0 ${ancho} ${alto}`, antes.ancho && `0 0 ${antes.ancho} ${antes.alto}`);
  poner(svg, 'aria-label', texto, antes.texto);
  aLaVista.antes = { clase, ancho, alto, texto };
  piezas.forEach(([etiqueta, suClase, atributos, letra], i) => {
    const era = puesto[i];
    const el = era?.el ?? svg.appendChild(document.createElementNS(SVG, etiqueta));
    poner(el, 'class', suClase, era?.clase);
    for (const a in atributos) poner(el, a, atributos[a], era?.atributos[a]);
    if (letra !== era?.letra) el.textContent = letra;
    puesto[i] = { el, clase: suClase, atributos, letra };
  });
  ponerPunto();
}

/** El punto, por donde vaya. Si no se sabe (el sonido está parado), no hay punto. */
function ponerPunto() {
  const { punto, mirilla, dibujo } = aLaVista;
  if (!punto) return;
  const sitio = mirilla.lo && dibujo.punto(mirilla.lo);
  const antes = aLaVista.sitio;
  if (!sitio !== !antes) punto.setAttribute('visibility', sitio ? 'visible' : 'hidden');
  if (sitio) {
    poner(punto, 'cx', sitio.x, antes?.x);
    poner(punto, 'cy', sitio.y, antes?.y);
  }
  aLaVista.sitio = sitio;
}

/**
 * Añade el dibujo a un rótulo recién hecho, si se quieren. Si no, solo lo cuenta.
 * @param {HTMLElement|null} rotulo
 * @param {HTMLElement} mando para que el lector de pantalla lo lea con él
 * @param {(() => Object)|null} dar el dibujo de ahora
 * @param {import('../utils/mirilla.js').Mirilla|null} [mirilla] si lleva un punto
 */
export function ponerDibujo(rotulo, mando, dar, mirilla = null) {
  if (!dar) return;
  quitarDibujo();
  if (!rotulo || !showDrawingTooltip()) {
    aLaVista = { svg: null, dar, puesto: [], mando, pedido: 0 };
    contar();
    return;
  }
  const svg = document.createElementNS(SVG, 'svg');
  svg.setAttribute('role', 'img');
  svg.id = ID;
  aLaVista = { svg, dar, puesto: [], mando, pedido: 0 };
  pintar();
  if (mirilla) {
    const punto = document.createElementNS(SVG, 'circle');
    for (const [k, v] of Object.entries({ class: 'punto', r: 3.6, visibility: 'hidden' })) punto.setAttribute(k, v);
    Object.assign(aLaVista, { mirilla, punto: svg.appendChild(punto) });
    mirilla.mirar(() => pedir(false));
  }
  rotulo.appendChild(svg);
  mando.setAttribute('aria-describedby', ID);
}

/** El mando ha girado: el dibujo, ya. `rotulo`, por si le han cambiado lo de dentro. */
export function repintarDibujo(rotulo) {
  if (!aLaVista) return;
  if (rotulo && aLaVista.svg && aLaVista.svg.parentNode !== rotulo) rotulo.appendChild(aLaVista.svg);
  pintar();
}

/** Otra cosa que ha de oír quien no ve el rótulo de ese mando, con lo del dibujo. Devuelve si hay dibujo con el que contarla. */
export function contarAdemas(mando, texto) {
  if (aLaVista?.mando !== mando) return false;
  aLaVista.ademas = texto;
  if (!aLaVista.svg) contar();
  else {
    aLaVista.antes.texto = conLoDemas(aLaVista.dibujo.texto);
    aLaVista.svg.setAttribute('aria-label', aLaVista.antes.texto);
  }
  return true;
}

/** Se ha movido otro mando, que puede ser del mismo módulo: se repinta una vez en el próximo fotograma. */
export const pedirDibujo = () => pedir(true);

/** `entero`, o solo el punto. */
function pedir(entero) {
  if (!aLaVista) return;
  const esta = aLaVista;
  esta.entero ||= entero;
  if (esta.pedido) return;
  esta.pedido = requestAnimationFrame(() => {
    const todo = esta.entero;
    Object.assign(esta, { pedido: 0, entero: false });
    if (aLaVista !== esta) return;
    if (todo) pintar();
    else ponerPunto();
  });
}

/** El rótulo se va. Se queda dentro de él, quieto, mientras se desvanece. */
export function quitarDibujo(mando = aLaVista?.mando) {
  if (!aLaVista || aLaVista.mando !== mando) return;
  if (aLaVista.pedido) cancelAnimationFrame(aLaVista.pedido);
  clearTimeout(aLaVista.cuenta);
  aLaVista.mirilla?.dejar();
  aLaVista.mando.removeAttribute(aLaVista.svg ? 'aria-describedby' : 'aria-description');
  aLaVista.svg?.removeAttribute('id');
  aLaVista = null;
}
