/**
 * La tarjeta del sonido de ejemplo que está puesto: qué se oye, qué tocar en él, de dónde sale y cómo volver a lo que
 * había. También la que ofrece una demo (demos/index.js), que no lleva ni qué tocar ni de dónde sale. Cuelga de la barra, no tapa el pupitre ni bloquea nada.
 *
 * @module sonidos/tarjeta
 */

import { encender } from '../encendido.js';
import { undoRedoManager } from '../state/undoRedoManager.js';
import { onLocaleChange, rotular, t } from '../i18n/index.js';
import { isEncendido } from '../utils/corriente.js';
import { textoDe as textoDelSonido } from './catalogo.js';

const LIBROS = { handbook: 'Handbook for Synthi 100', educational: 'Synthi Educational Handbook' };
/** De dónde sale, dicho para leerlo. */
export const deDonde = ({ libro, paginas }) => t('sounds.source', { libro: LIBROS[libro], paginas: paginas.join('–') });

let quitar = null;

/**
 * @param {object} sonido - del catálogo, o una demo
 * @param {{ escuchar?: Function, volver?: Function, vale?: () => boolean, alQuitar?: Function, textoDe?: Function,
 *   otros?: { pide: string, clave: string } }} acciones - `vale`: si aún se puede volver; `otros`: el botón que lleva a la lista, lo que pide y su texto
 * @returns {Function} para quitarla
 */
export function ponerTarjeta(sonido, { escuchar, volver, vale, alQuitar, textoDe = textoDelSonido, otros = { pide: 'synth:sonidos', clave: 'sounds.others' } } = {}) {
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

  const botones = crear('div', 'invitacion__botones');
  if (escuchar) botones.append(boton('invitacion__empezar', 'sounds.listen', escuchar));
  // Ya puesto, pero con el Synthi apagado: falta la llave
  const apagado = crear('p', 'invitacion__texto', 'sounds.off');
  const encender = boton('invitacion__empezar', 'quickbar.turnOn', () => document.dispatchEvent(new CustomEvent('synth:alternarEncendido', { detail: { encendido: true } })));
  const alGirarLaLlave = () => { apagado.hidden = encender.hidden = isEncendido() || !!escuchar; };
  document.addEventListener('synth:encendidoChange', alGirarLaLlave);
  alGirarLaLlave();
  botones.append(encender);
  if (volver) botones.append(boton('invitacion__otro', 'sounds.back', volver));
  botones.append(boton('invitacion__otro', otros.clave, () => document.dispatchEvent(new CustomEvent(otros.pide))));
  el.append(titulo, cerrar, apagado, crear('p', 'invitacion__texto', clave('hear')));
  if (sonido.para) {
    const tocar = crear('p', 'invitacion__texto invitacion__tocar');
    tocar.append(crear('strong', '', 'sounds.touch'), ' ', crear('span', '', clave('touch')));
    el.append(tocar);
  }
  el.append(botones);
  const fuente = crear('p', 'invitacion__luego');
  const alCambiarIdioma = () => { fuente.textContent = deDonde(sonido.fuente); };
  if (sonido.fuente) { alCambiarIdioma(); el.append(fuente); }

  const soltar = [
    sonido.fuente && onLocaleChange(alCambiarIdioma),
    () => document.removeEventListener('synth:encendidoChange', alGirarLaLlave),
    alQuitar,
    // Deshecho, o empezado otro historial: esta tarjeta ya no habla de lo que hay puesto
    ...(vale ? [undoRedoManager.onChange(() => { if (!vale()) quitar?.(); })] : [])
  ];
  document.body.append(el);
  quitar = () => {
    quitar = null;
    soltar.forEach(s => s?.());
    el.remove();
  };
  return quitar;
}

export const quitarTarjeta = () => quitar?.();

/**
 * La tarjeta de algo que aún no suena, con su botón. Girar la llave ya es pedir que suene, y vale por él.
 * @param {() => *} abrir - lo abre y lo hace sonar
 * @returns {Function} para quitarla
 */
export function ofrecerTarjeta(sonido, abrir, opciones) {
  const alEncender = () => { if (isEncendido()) escuchar(); };
  const soltar = () => document.removeEventListener('synth:encendidoChange', alEncender);
  const escuchar = () => {
    soltar();
    // Aquí mismo, y no después de cargar nada: el navegador solo deja con el toque reciente
    encender().catch(() => {});
    return abrir();
  };
  const quitar = ponerTarjeta(sonido, { ...opciones, escuchar, alQuitar: soltar });
  document.addEventListener('synth:encendidoChange', alEncender);
  return quitar;
}
