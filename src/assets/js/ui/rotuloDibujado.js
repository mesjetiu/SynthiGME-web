/**
 * Pone en el rótulo de un mando el dibujo de lo que hace (ui/dibujosDeMandos.js) y lo mantiene al día mientras está a la vista. Se quita
 * en Ajustes. Solo hay uno a la vez, y sin rótulo no corre nada: ni reloj, ni fotogramas.
 *
 * @module ui/rotuloDibujado
 */

import { STORAGE_KEYS } from '../utils/constants.js';
import { leerSiNo } from '../utils/almacen.js';

const SVG = 'http://www.w3.org/2000/svg';
const ID = 'rotulo-dibujo';

/** @type {{ svg: SVGElement, dar: () => Object, puesto: Object[], mando: HTMLElement, pedido: number }|null} */
let aLaVista = null;

export const quiereDibujos = () => leerSiNo(STORAGE_KEYS.TOOLTIP_DRAWINGS, true);

const poner = (el, atributo, valor, antes) => { if (valor !== antes) el.setAttribute(atributo, valor); };

/** Solo toca lo que ha cambiado desde la vez anterior. */
function pintar() {
  const { svg, puesto } = aLaVista;
  const { clase, ancho, alto, texto, piezas } = aLaVista.dar();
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
}

/**
 * Añade el dibujo a un rótulo recién hecho, si se quieren.
 * @param {HTMLElement} rotulo
 * @param {HTMLElement} mando para que el lector de pantalla lo lea con él
 * @param {(() => Object)|null} dar el dibujo de ahora
 */
export function ponerDibujo(rotulo, mando, dar) {
  if (!dar || !quiereDibujos()) return;
  quitarDibujo();
  const svg = document.createElementNS(SVG, 'svg');
  svg.setAttribute('role', 'img');
  svg.id = ID;
  aLaVista = { svg, dar, puesto: [], mando, pedido: 0 };
  pintar();
  rotulo.appendChild(svg);
  mando.setAttribute('aria-describedby', ID);
}

/** El mando ha girado: el dibujo, ya. `rotulo`, por si le han cambiado lo de dentro. */
export function repintarDibujo(rotulo) {
  if (!aLaVista) return;
  if (rotulo && aLaVista.svg.parentNode !== rotulo) rotulo.appendChild(aLaVista.svg);
  pintar();
}

/** Se ha movido otro mando, que puede ser del mismo módulo: se repinta una vez en el próximo fotograma. */
export function pedirDibujo() {
  if (!aLaVista || aLaVista.pedido) return;
  const esta = aLaVista;
  esta.pedido = requestAnimationFrame(() => {
    esta.pedido = 0;
    if (aLaVista === esta) pintar();
  });
}

/** El rótulo se va. Se queda dentro de él, quieto, mientras se desvanece. */
export function quitarDibujo(mando = aLaVista?.mando) {
  if (!aLaVista || aLaVista.mando !== mando) return;
  if (aLaVista.pedido) cancelAnimationFrame(aLaVista.pedido);
  aLaVista.mando.removeAttribute('aria-describedby');
  aLaVista.svg.removeAttribute('id');
  aLaVista = null;
}
