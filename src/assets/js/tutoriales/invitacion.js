/**
 * La invitación de la primera visita: una nota pequeña que cuelga de ☰ y ofrece el primer tutorial.
 *
 * Sale hasta que se responde: empezar, cerrarla o abrir «Aprender» por su cuenta. Después no vuelve nunca,
 * y a quien ya ha empezado algún tutorial no le sale. No tapa el instrumento ni bloquea nada.
 *
 * @module tutoriales/invitacion
 */

import { STORAGE_KEYS } from '../utils/constants.js';
import { rotular } from '../i18n/index.js';

/** El tutorial que ofrece: el que hace sonar el Synthi. */
export const EL_PRIMERO = 'primer-sonido';

const CON_BARRA = '#mobileQuickbar';

/** @returns {boolean} si a este aparato todavía hay que invitarlo */
function haceFalta() {
  const { INVITACION_VISTA, TUTORIAL_PROGRESO, TUTORIAL_COPIA } = STORAGE_KEYS;
  if ([INVITACION_VISTA, TUTORIAL_PROGRESO, TUTORIAL_COPIA].some(k => localStorage.getItem(k) !== null)) return false;
  // En el escritorio se puede esconder la barra: sin ☰ no hay de dónde colgarla
  const barra = document.querySelector(CON_BARRA);
  return Boolean(barra) && barra.style.display !== 'none' && !document.querySelector('.tutorial-tarjeta, .invitacion');
}

/** @returns {HTMLElement|null} la nota, o null si no toca */
export function invitar() {
  if (!haceFalta()) return null;

  const nota = document.createElement('aside');
  nota.className = 'invitacion';
  nota.dataset.preventPan = 'true';
  nota.setAttribute('aria-labelledby', 'invitacionTitulo');

  const crear = (etiqueta, clase, clave) => {
    const el = document.createElement(etiqueta);
    el.className = `invitacion__${clase}`;
    if (clave) rotular(el, clave);
    return el;
  };
  const titulo = crear('h2', 'titulo', 'invite.title');
  titulo.id = 'invitacionTitulo';
  const cerrar = crear('button', 'cerrar');
  cerrar.type = 'button';
  cerrar.textContent = '✕';
  rotular(cerrar, 'invite.close', 'aria-label');
  const empezar = crear('button', 'empezar', 'invite.start');
  empezar.type = 'button';
  nota.append(titulo, cerrar, crear('p', 'texto', 'invite.text'), empezar, crear('p', 'luego', 'invite.later'));

  const quitar = () => {
    localStorage.setItem(STORAGE_KEYS.INVITACION_VISTA, 'true');
    document.removeEventListener('synth:aprender', quitar);
    nota.remove();
  };
  cerrar.addEventListener('click', quitar);
  empezar.addEventListener('click', () => {
    document.dispatchEvent(new CustomEvent('synth:aprender', { detail: { id: EL_PRIMERO } }));
  });
  // Por aquí o por el menú: quien abre los tutoriales ya sabe que están
  document.addEventListener('synth:aprender', quitar);

  document.body.append(nota);
  return nota;
}
