/**
 * El «×» que cierra: uno solo para todas las ventanas. Mismo dibujo (14 px), misma zona para el dedo
 * (44 px) y mismo sitio, la esquina de arriba a la derecha de quien lo lleva (.cierre, en main.css).
 */
import { rotular } from '../i18n/index.js';

const EQUIS = '<svg viewBox="0 0 14 14" width="14" height="14" aria-hidden="true"><path d="M1.5 1.5l11 11m0-11l-11 11"/></svg>';

/** Para las ventanas que se escriben de una vez: se pone en su sitio con ponerCierre(). */
export function ponerCierre(boton, clave, hacer) {
  boton.type = 'button';
  boton.classList.add('cierre');
  boton.innerHTML = EQUIS;
  rotular(boton, clave, 'aria-label');
  if (hacer) boton.addEventListener('click', hacer);
  return boton;
}

/**
 * @param {string} clase - La de la ventana (ventana__cerrar…), para encontrarlo
 * @param {string} clave - Lo que dice a quien no lo ve
 * @param {Function} [hacer]
 */
export function crearCierre(clase, clave, hacer) {
  const boton = document.createElement('button');
  boton.className = clase;
  return ponerCierre(boton, clave, hacer);
}
