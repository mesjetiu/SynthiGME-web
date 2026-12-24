/**
 * Las piezas con las que se montan los Ajustes: grupos de filas, cada una con su nombre y un
 * detalle corto a la izquierda y su control a la derecha. Toda la fila se puede tocar.
 *
 * @module ui/ajustes/piezas
 */

import { rotular } from '../../i18n/index.js';

/** Crea un elemento con su clase y lo que lleva dentro. */
export function el(etiqueta, clase, ...dentro) {
  const e = document.createElement(etiqueta);
  if (clase) e.className = clase;
  e.append(...dentro.filter(Boolean));
  return e;
}

/** Un elemento con un texto de las traducciones (cambia solo con el idioma). */
export function texto(etiqueta, clase, clave) {
  const e = el(etiqueta, clase);
  if (clave) rotular(e, clave);
  return e;
}

/** Filas juntas en una caja, con un título encima si hace falta. */
export function grupo(clave, ...filas) {
  return el('section', 'settings-group',
    clave && texto('h4', 'settings-group__title', clave),
    el('div', 'settings-group__box', ...filas));
}

/**
 * Una fila. Sin control, solo dice algo.
 * @param {Object} opciones
 * @param {string} [opciones.nombre] - Clave del texto
 * @param {string} [opciones.detalle] - Clave del texto pequeño de debajo
 * @param {HTMLElement[]} [opciones.control] - Lo que va a la derecha
 * @param {string} [opciones.etiqueta] - 'label' une el control con su nombre
 */
export function fila({ nombre, detalle, control = [], etiqueta = 'div', clase = '' }) {
  const textos = el('span', 'settings-row__texts',
    texto('span', 'settings-row__label', nombre),
    texto('span', 'settings-row__detail', detalle));
  return el(etiqueta, `settings-row ${clase}`.trim(), textos, ...control);
}

/** El sitio del texto pequeño de una fila, para lo que se compone sobre la marcha. */
export const detalleDe = (f) => f.querySelector('.settings-row__detail');

/** Escribe algo compuesto donde antes podía haber un texto fijo. */
export function escribir(e, valor) {
  e.removeAttribute('data-i18n');
  e.textContent = valor ?? '';
}

export function interruptor({ id, ...resto }) {
  const control = el('input', 'settings-switch');
  control.type = 'checkbox';
  control.id = id;
  control.setAttribute('role', 'switch');
  return { fila: fila({ ...resto, control: [control], etiqueta: 'label', clase: 'settings-row--switch' }), control };
}

/** @param {Array<[string, string]>} opciones - [valor, clave del texto] */
export function desplegable({ id, opciones = [], ...resto }) {
  const control = el('select', 'settings-select');
  control.id = id;
  for (const [valor, clave] of opciones) {
    const opcion = texto('option', '', clave);
    opcion.value = valor;
    control.append(opcion);
  }
  const f = fila({ ...resto, control: [control], etiqueta: 'label', clase: 'settings-row--select' });
  // Tocar el nombre abre la lista, donde el navegador lo permite
  f.addEventListener('click', (e) => {
    if (e.target === control || control.disabled) return;
    try { control.showPicker?.(); } catch { /* se queda con el foco */ }
  });
  return { fila: f, control };
}

export function deslizador({ id, min, max, paso = 1, unidad = '', ...resto }) {
  const control = el('input', 'settings-range');
  Object.assign(control, { type: 'range', id, min: String(min), max: String(max), step: String(paso) });
  const valor = el('output', 'settings-row__value');
  const pintar = () => { valor.textContent = `${control.value}${unidad}`; };
  control.addEventListener('input', pintar);
  const f = fila({ ...resto, control: [control, valor], etiqueta: 'label', clase: 'settings-row--range' });
  return { fila: f, control, pintar };
}

/** Fila con un botón a la derecha. */
export function filaBoton({ boton: clave, alPulsar, claseBoton = '', ...resto }) {
  const control = boton(clave, alPulsar, claseBoton);
  return { fila: fila({ ...resto, control: [control] }), control };
}

export function boton(clave, alPulsar, clase = '') {
  const b = texto('button', `settings-button ${clase}`.trim(), clave);
  b.type = 'button';
  b.addEventListener('click', alPulsar);
  return b;
}

/** Fila que lleva a otra página: `subpagina` es el nombre de la que abre. */
export function filaSigue({ subpagina: nombre, ...resto }) {
  const f = fila({ ...resto, etiqueta: 'button', clase: 'settings-row--more' });
  f.type = 'button';
  f.dataset.abre = nombre;
  return f;
}

/** La página a la que lleva una filaSigue. SettingsModal la coloca y la enseña. */
export function subpagina(nombre, titulo, ...dentro) {
  const s = el('div', 'settings-subpage', ...dentro);
  s.dataset.subpagina = nombre;
  s.dataset.titulo = titulo;
  s.hidden = true;
  return s;
}

/** Un párrafo suelto. */
export const parrafo = (clave) => texto('p', 'settings-note', clave);
