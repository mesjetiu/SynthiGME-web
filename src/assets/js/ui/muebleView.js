/**
 * Vista general «mueble»: el Synthi 100 entero, con su armario, la regleta de
 * conectores, el pupitre en perspectiva y el reposabrazos.
 *
 * Lo decidido (module_research/mueble/estudio.md, «Decidido», 12-dic-2026):
 * - En el mueble no se maneja nada: los paneles se ven con su estado real,
 *   pero sus mandos y pines no responden (CSS: pointer-events fuera).
 * - Tocar un panel lo despliega delante como PiP (pipManager hace la
 *   animación; los del pupitre se levantan desde su inclinación).
 * - Tocar el hueco de un panel desplegado lo vuelve a guardar.
 *
 * Los paneles son los mismos nodos de siempre: no se duplica nada. Aquí solo
 * se añaden las tres piezas del mueble como <img> de SVG (no suman nodos a la
 * página) y una hoja de estilos con el sitio y la perspectiva de cada panel,
 * calculada en utils/muebleGeometry.js.
 */

import { calcularMueble, cssDelMueble } from '../utils/muebleGeometry.js';
import { getInclinacionPupitre, isVistaMueble } from '../utils/muebleState.js';
import { crearDetectorToque } from '../utils/toqueSimple.js';
import { openPip, closePip, isPipped } from './pipManager.js';
import { createLogger } from '../utils/logger.js';

const log = createLogger('MuebleView');

const PIEZAS = [
  ['armario', './assets/panels/mueble_armario.svg'],
  ['pupitre', './assets/panels/mueble_pupitre_foto.webp'],
  ['reposabrazos', './assets/panels/mueble_reposabrazos.svg']
];

/** Tras abrir o cerrar, un momento sin aceptar toques en el mueble (el doble toque no reabre). */
const PAUSA_TRAS_CAMBIO_MS = 450;

let inner = null;
let hojaEstilo = null;
let geometria = null;
let pausaHasta = 0;

/** El panel al que corresponde un elemento del mueble (el panel o su hueco), o null. */
export function panelDelMueble(el) {
  if (!el || !inner || typeof el.closest !== 'function') return null;
  const slot = el.closest('.panel, .pip-placeholder');
  if (!slot || slot.parentElement !== inner) return null;
  if (slot.classList.contains('pip-placeholder')) return slot.id.replace(/^pip-placeholder-/, '');
  return slot.id || null;
}

function aplicar() {
  if (!inner) return;
  const mueble = isVistaMueble();
  document.body.classList.toggle('vista-mueble', mueble);
  document.body.classList.toggle('vista-plana', !mueble);
  geometria = calcularMueble({ inclinacion: getInclinacionPupitre() });
  hojaEstilo.textContent = cssDelMueble(geometria);
  document.body.style.setProperty('--inclinacion-pupitre', `${geometria.inclinacion}deg`);
}

function crearPiezas() {
  const frag = document.createDocumentFragment();
  for (const [nombre, url] of PIEZAS) {
    const img = document.createElement('img');
    img.className = `mueble-pieza mueble-${nombre}`;
    img.src = url;
    img.alt = '';
    img.setAttribute('aria-hidden', 'true');
    img.draggable = false;
    img.decoding = 'async';
    frag.appendChild(img);
  }
  inner.insertBefore(frag, inner.firstChild);
}

function escucharToques() {
  const detector = crearDetectorToque();
  let panelAbajo = null;

  inner.addEventListener('pointerdown', (e) => {
    if (!isVistaMueble()) return;
    panelAbajo = panelDelMueble(e.target);
    if (!panelAbajo) {
      detector.cancel(e);
      return;
    }
    detector.down(e);
  });
  inner.addEventListener('pointermove', (e) => detector.move(e));
  inner.addEventListener('pointercancel', (e) => detector.cancel(e));
  inner.addEventListener('pointerup', (e) => {
    const toque = detector.up(e);
    const panelId = panelAbajo;
    if (!toque || !isVistaMueble() || !panelId || panelDelMueble(e.target) !== panelId) return;
    const ahora = performance.now();
    if (ahora < pausaHasta) return;
    pausaHasta = ahora + PAUSA_TRAS_CAMBIO_MS;
    if (isPipped(panelId)) {
      closePip(panelId);
    } else {
      openPip(panelId);
    }
  });

  // Que el doble toque o doble clic no deshaga lo que acaba de hacer el primero
  // (se cuenta desde que empieza a abrirse o a cerrarse, y otra vez al terminar)
  const pausa = () => { pausaHasta = performance.now() + PAUSA_TRAS_CAMBIO_MS; };
  for (const ev of ['pip:opening', 'pip:open', 'pip:closing', 'pip:close']) window.addEventListener(ev, pausa);
}

/**
 * Monta el mueble en #viewportInner. Llamar antes de initViewportNavigation,
 * para que el primer encaje ya mida el mueble.
 */
export function initMuebleView({ viewportInner = document.getElementById('viewportInner') } = {}) {
  if (inner || !viewportInner) return;
  inner = viewportInner;
  hojaEstilo = document.createElement('style');
  hojaEstilo.id = 'muebleEstilo';
  document.head.appendChild(hojaEstilo);
  crearPiezas();
  aplicar();
  escucharToques();
  document.addEventListener('synth:vistaChange', aplicar);
  document.addEventListener('synth:inclinacionChange', aplicar);
  log.info(`Vista ${isVistaMueble() ? 'mueble' : 'plana'}, pupitre a ${geometria.inclinacion}°`);
}

export function getGeometriaMueble() {
  return geometria;
}
