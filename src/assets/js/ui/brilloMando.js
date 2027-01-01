/**
 * El brillo de un mando encendido (la perilla, el deslizador, el joystick o el pin que
 * enseña su cartelito), en la vista general híbrida del modo zoom.
 *
 * El brillo es una sombra que late. Animarla en el propio mando vuelve a pintar su trozo del
 * panel en cada fotograma mientras siga encendido, fondo incluido: con la vista muy ampliada,
 * la tarjeta no para, y el dedo que va a mover la vista tiene que esperar su turno (ESTUDIO.md,
 * «Sexta vuelta»). Aquí la sombra se pinta una vez, en un elemento encima de la vista, y lo
 * que late es su opacidad: ni encender, ni latir, ni apagar repinta el panel.
 *
 * Fuera de ahí (las ventanas flotantes, el modo Ventanas, el mueble en perspectiva, sin WebGL)
 * sigue el de la hoja de estilos: encima de todo se pondría delante de otra ventana.
 */

import { hibridaActiva, getVistaHibrida } from './vistaHibrida.js';
import { isGlowEnabled } from './glowManager.js';
import { quitarDestello } from './destelloPin.js';
import { isMueblePlano } from '../utils/muebleState.js';

/** Quita la animación del mando: su brillo lo pone el elemento de aquí. */
const APARTE = 'brillo-aparte';
/** @type {Map<Element, {brillo: HTMLElement, soltar: () => void}>} */
const puestos = new Map();

/**
 * Pone o quita el brillo de un mando.
 * @param {Element} el
 * @param {string} clase la que lo marca como encendido en la hoja de estilos
 * @param {boolean} si
 */
export function iluminar(el, clase, si) {
  if (el.classList.contains(clase) !== si) el.classList.toggle(clase, si);
  if (si) quitarDestello(el);
  if (!si) apagar(el);
  else if (!puestos.has(el)) encender(el);
}

function encender(el) {
  if (!hibridaActiva() || !isMueblePlano() || !isGlowEnabled()) return;
  const outer = el.closest('#viewportOuter');
  if (!outer) return;
  // En el deslizador brilla la pista, no la caja
  const forma = el.querySelector('.output-channel__slider-shell') || el;
  const caja = forma.getBoundingClientRect();
  if (!caja.width || !forma.offsetWidth) return;
  const marco = outer.getBoundingClientRect();
  const brillo = el.ownerDocument.createElement('div');
  brillo.className = 'brillo-mando';
  brillo.setAttribute('aria-hidden', 'true');
  const sombra = forma !== el ? 'slider' : el.classList.contains('pin-btn') ? 'pin' : 'knob';
  // Al tamaño del mando y ampliado con él: así la sombra crece igual que todo lo demás
  Object.assign(brillo.style, {
    width: `${forma.offsetWidth}px`,
    height: `${forma.offsetHeight}px`,
    borderRadius: getComputedStyle(forma).borderRadius,
    boxShadow: `var(--glow-${sombra}-shadow)`,
    transform: `translate(${caja.left - marco.left}px, ${caja.top - marco.top}px) scale(${caja.width / forma.offsetWidth})`
  });
  el.classList.add(APARTE);
  outer.appendChild(brillo);
  // La vista se mueve sin pasar por el mando (el teclado, un viaje a un panel): no se queda atrás
  const soltar = getVistaHibrida().escuchar('empezar', () => brillo.remove());
  puestos.set(el, { brillo, soltar });
}

function apagar(el) {
  const p = puestos.get(el);
  if (!p) return;
  puestos.delete(el);
  p.soltar();
  p.brillo.remove();
  el.classList.remove(APARTE);
}
