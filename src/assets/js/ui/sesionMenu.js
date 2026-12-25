/**
 * La sesión en el menú ☰: una página con lo que se puede hacer con ella. Lo hace sesion/index.js; aquí solo
 * se pide y se enseña cómo va.
 *
 * @module ui/sesionMenu
 */

import { rotular } from '../i18n/index.js';

/** Qué se ofrece y cuándo: [id, lo que se pide, clave del texto según el estado, si está] */
export const OPCIONES_SESION = [
  ['btnSesionVentana', 'ventana', () => 'sesion.window', () => true],
  ['btnSesionGrabar', 'grabar', (e) => (e.grabando ? 'sesion.stop' : 'sesion.record'), () => true],
  ['btnSesionTocar', 'tocar', (e) => ({ sonando: 'sesion.pause', pausa: 'sesion.resume' }[e.estado] ?? 'sesion.play'), (e) => e.hay],
  ['btnSesionPrincipio', 'principio', () => 'sesion.rewind', (e) => e.hay && e.estado !== 'parado'],
  ['btnSesionGuardar', 'guardar', () => 'sesion.save', (e) => e.hay],
  ['btnSesionAbrir', 'abrir', () => 'sesion.open', () => true]
];

export const SESION_EN_REPOSO = { grabando: false, estado: 'parado', hay: false, guardada: true, nombre: '', espera: null, demo: null, parte: 0 };

/**
 * @param {HTMLElement} pagina - donde van las opciones
 * @param {{ cerrar: () => void, alCambiar: (estado: object) => void }} opciones - cerrar el menú, y pintar el resto
 */
export function ponerSesion(pagina, { cerrar, alCambiar }) {
  const botones = OPCIONES_SESION.map(([id, pedido, texto, esta]) => {
    const boton = document.createElement('button');
    boton.type = 'button';
    boton.id = id;
    boton.className = 'pip-menu__item';
    boton.addEventListener('click', () => {
      cerrar();
      document.dispatchEvent(new CustomEvent(`sesion:${pedido}`));
    });
    pagina.append(boton);
    return (estado) => {
      rotular(boton, texto(estado));
      boton.disabled = !esta(estado);
      boton.classList.toggle('is-disabled', boton.disabled);
    };
  });
  const pintar = (estado) => {
    for (const poner of botones) poner(estado);
    alCambiar(estado);
  };
  document.addEventListener('sesion:estado', (e) => pintar(e.detail));
  pintar(SESION_EN_REPOSO);
}
