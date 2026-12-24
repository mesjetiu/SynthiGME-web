/**
 * Una matriz de conexiones: qué va a dónde, con un botón en cada cruce. Los nombres de las filas
 * y de las columnas se quedan a la vista al desplazarla, y los cruces miden lo que un dedo.
 *
 * Sirve para las salidas, las entradas y las pistas de grabación. No sabe nada de ninguna: pregunta
 * si un cruce está puesto y avisa cuando se toca.
 *
 * @module ui/ajustes/matrizConexiones
 */

import { el, texto } from './piezas.js';

/** «Pan 1-4 L», si se parte, por el primer espacio. */
const junto = (nombre) => nombre.replace(/-/g, '\u2011').replace(/ (?=[LR]$)/, '\u00a0');

/**
 * @typedef {Object} Grupo
 * @property {string} [titulo] - Clave del texto
 * @property {string[]} nombres
 */

/**
 * @param {Object} opciones
 * @param {Grupo[]} opciones.filas
 * @param {Grupo[]} opciones.columnas
 * @param {(fila: number, columna: number) => boolean} opciones.puesta
 * @param {(fila: number, columna: number) => boolean} opciones.alPulsar - Cambia el cruce y dice cómo queda
 * @returns {{tabla: HTMLTableElement, botones: HTMLButtonElement[][]}}
 */
export function crearMatriz({ filas, columnas, puesta, alPulsar }) {
  const nombresDeColumna = columnas.flatMap(g => g.nombres);
  const tabla = el('table', 'connections');
  const cabecera = el('thead', '');
  const cuerpo = el('tbody', '');
  const botones = [];

  // Con varios grupos de columnas, una fila más encima que los nombra
  if (columnas.some(g => g.titulo)) {
    cabecera.append(el('tr', 'connections__groups', el('td', 'connections__corner'), ...columnas.map(g => {
      const th = el('th', 'connections__column-group', texto('span', '', g.titulo));
      th.colSpan = g.nombres.length;
      th.scope = 'colgroup';
      return th;
    })));
  }
  const inicios = new Set(columnas.slice(1).map((_, i) => columnas.slice(0, i + 1).reduce((n, g) => n + g.nombres.length, 0)));
  cabecera.append(el('tr', '', el('td', 'connections__corner'), ...nombresDeColumna.map((nombre, c) => {
    const th = el('th', 'connections__column', el('span', '', junto(nombre)));
    th.scope = 'col';
    th.classList.toggle('connections__first', inicios.has(c));
    return th;
  })));

  for (const { titulo, nombres } of filas) {
    if (titulo) {
      const th = el('th', 'connections__row-group', texto('span', '', titulo));
      th.colSpan = nombresDeColumna.length + 1;
      th.scope = 'rowgroup';
      cuerpo.append(el('tr', '', th));
    }
    for (const nombre of nombres) {
      const f = botones.length;
      const th = el('th', 'connections__row', junto(nombre));
      th.scope = 'row';
      botones.push(nombresDeColumna.map((columna, c) => {
        const b = el('button', 'connections__cross');
        b.type = 'button';
        b.title = `${nombre} → ${columna}`;
        b.setAttribute('aria-label', b.title);
        b.setAttribute('aria-pressed', String(puesta(f, c)));
        b.dataset.fila = f;
        b.dataset.columna = c;
        return b;
      }));
      cuerpo.append(el('tr', '', th, ...botones[f].map((b, c) => el('td', inicios.has(c) ? 'connections__first' : '', b))));
    }
  }

  tabla.append(cabecera, cuerpo);
  tabla.addEventListener('click', ({ target }) => {
    const b = target.closest('.connections__cross');
    if (b) b.setAttribute('aria-pressed', String(alPulsar(Number(b.dataset.fila), Number(b.dataset.columna))));
  });
  return { tabla, botones };
}
