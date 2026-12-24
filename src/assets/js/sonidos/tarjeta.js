/**
 * La tarjeta del sonido de ejemplo que está puesto: qué se oye, qué tocar en él, de dónde sale y cómo volver a lo que
 * había. Cuelga de la barra, no tapa el pupitre ni bloquea nada.
 *
 * @module sonidos/tarjeta
 */

import { undoRedoManager } from '../state/undoRedoManager.js';
import { onLocaleChange, rotular, t } from '../i18n/index.js';
import { textoDe } from './catalogo.js';

const LIBROS = { handbook: 'Handbook for Synthi 100', educational: 'Synthi Educational Handbook' };
/** De dónde sale, dicho para leerlo. */
export const deDonde = ({ libro, paginas }) => t('sounds.source', { libro: LIBROS[libro], paginas: paginas.join('–') });

let quitar = null;

/**
 * @param {object} sonido - del catálogo
 * @param {{ escuchar?: Function, volver?: Function, vale?: () => boolean }} acciones - `vale`: si aún se puede volver
 */
export function ponerTarjeta(sonido, { escuchar, volver, vale } = {}) {
  quitar?.();
  const crear = (etiqueta, clase, clave) => {
    const el = document.createElement(etiqueta);
    if (etiqueta === 'button') el.type = 'button';
    el.className = clase;
    if (clave) rotular(el, clave);
    return el;
  };
  const boton = (clase, clave, hacer) => { const b = crear('button', clase, clave); b.addEventListener('click', hacer); return b; };
  const clave = (que) => textoDe(sonido.id, que);

  const el = crear('aside', 'invitacion invitacion--sonido');
  el.dataset.preventPan = 'true';
  el.setAttribute('aria-labelledby', 'sonidoTitulo');
  const titulo = crear('h2', 'invitacion__titulo', clave('name'));
  titulo.id = 'sonidoTitulo';
  const cerrar = boton('invitacion__cerrar', null, () => quitar?.());
  cerrar.textContent = '✕';
  rotular(cerrar, 'sounds.close', 'aria-label');
  const tocar = crear('p', 'invitacion__texto invitacion__tocar');
  tocar.append(crear('strong', '', 'sounds.touch'), ' ', crear('span', '', clave('touch')));
  const fuente = crear('p', 'invitacion__luego');
  const alCambiarIdioma = () => { fuente.textContent = deDonde(sonido.fuente); };
  alCambiarIdioma();

  const otros = () => document.dispatchEvent(new CustomEvent('synth:sonidos'));
  const botones = crear('div', 'invitacion__botones');
  if (escuchar) botones.append(boton('invitacion__empezar', 'sounds.listen', escuchar));
  if (volver) botones.append(boton('invitacion__otro', 'sounds.back', volver));
  botones.append(boton('invitacion__otro', 'sounds.others', otros));
  el.append(titulo, cerrar, crear('p', 'invitacion__texto', clave('hear')), tocar, botones, fuente);

  const soltar = [
    onLocaleChange(alCambiarIdioma),
    // Deshecho, o empezado otro historial: esta tarjeta ya no habla de lo que hay puesto
    ...(vale ? [undoRedoManager.onChange(() => { if (!vale()) quitar?.(); })] : [])
  ];
  document.body.append(el);
  quitar = () => {
    quitar = null;
    soltar.forEach(s => s?.());
    el.remove();
  };
}
