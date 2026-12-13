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
 * Modo zoom (design/zoom-general/ESTUDIO.md): con todo a la vista, el mueble
 * con su perspectiva; según se amplía se va aplanando (el «aplanado» de
 * muebleState, que pone la navegación según la escala) hasta quedar plano:
 * pupitre a 0°, la regleta de frente (el armario plano se funde encima del
 * hundido) y el armario con toda la luz. En perspectiva los paneles solo se
 * miran; planos, se manejan en la propia vista general. Ningún toque
 * despliega nada: las PiP se abren solo desde el menú del panel. El pupitre
 * no se pinta en el lienzo: sus paneles van vivos sobre su fondo en SVG, con
 * la inclinación del momento.
 *
 * Los paneles son los mismos nodos de siempre: no se duplica nada. Aquí solo
 * se añaden las piezas del mueble (el armario y el reposabrazos como <img> de
 * SVG, que no suman nodos a la página, y el pupitre como un lienzo con las
 * instantáneas de sus paneles: ui/pupitreLienzo.js), un velo que da a la cara
 * del armario menos luz que al pupitre, como en las fotos, y una hoja de estilos con
 * el sitio y la perspectiva de cada panel, calculada en utils/muebleGeometry.js.
 */

import { cssDelMueble, veloDeLuz } from '../utils/muebleGeometry.js';
import {
  geometriaVista, getAplanado, getLuzEfectiva, isModoZoom, isMueblePlano, isVistaMueble
} from '../utils/muebleState.js';
import { crearDetectorToque } from '../utils/toqueSimple.js';
import { openPip, closePip, isPipped } from './pipManager.js';
import { crearLienzoPupitre } from './pupitreLienzo.js';
import { createLogger } from '../utils/logger.js';

const log = createLogger('MuebleView');

const ARMARIO = './assets/panels/mueble_armario.svg';
/** El del modo zoom: la regleta de frente, sin hundir ni sombra. */
const ARMARIO_PLANO = './assets/panels/mueble_armario_plano.svg';
const PIEZAS = [
  ['armario', ARMARIO],
  ['reposabrazos', './assets/panels/mueble_reposabrazos.svg']
];
const FONDO_PUPITRE = './assets/panels/mueble_pupitre.svg';

/** El lienzo del pupitre (instantáneas en perspectiva) solo en el mueble del modo PiP. */
const lienzoActivo = () => isVistaMueble() && !isModoZoom();

/** Tras abrir o cerrar, un momento sin aceptar toques en el mueble (el doble toque no reabre). */
const PAUSA_TRAS_CAMBIO_MS = 450;

let inner = null;
let hojaEstilo = null;
let geometria = null;
let pausaHasta = 0;
let pupitre = null;
let velo = null;
let armario = null;
let armarioPlano = null;

/** La cara del armario con menos luz que el pupitre (Ajustes → Interfaz). */
function aplicarLuz() {
  if (velo) velo.style.backgroundColor = `rgba(0, 0, 0, ${veloDeLuz(getLuzEfectiva()).toFixed(4)})`;
}

/**
 * Lo que cambia con el aplanado (y con el modo): la hoja de estilos, la luz, el
 * armario plano fundido sobre el hundido y si los paneles se manejan. Cada
 * fotograma del aplanado pasa por aquí: nada de instantáneas ni del lienzo.
 */
function aplicarAplanado() {
  if (!inner) return;
  const zoom = isModoZoom();
  const { g, alto } = geometriaVista();
  geometria = g;
  hojaEstilo.textContent = cssDelMueble(geometria, undefined, { alto });
  document.body.style.setProperty('--inclinacion-pupitre', `${geometria.inclinacion}deg`);
  // El armario plano (regleta de frente) encima del hundido, con la opacidad del aplanado;
  // el que no se ve, fuera del pintado
  const t = zoom ? getAplanado() : 0;
  if (armarioPlano) {
    armarioPlano.style.opacity = String(t);
    armarioPlano.style.visibility = t > 0 ? '' : 'hidden';
  }
  if (armario) armario.style.visibility = t >= 1 ? 'hidden' : '';
  document.body.classList.toggle('mueble-en-perspectiva', zoom && isVistaMueble() && !isMueblePlano());
  aplicarLuz();
}

/** El panel al que corresponde un elemento del mueble (el panel o su hueco), o null. */
export function panelDelMueble(el) {
  if (!el || !inner || typeof el.closest !== 'function') return null;
  const slot = el.closest('.panel, .pip-placeholder');
  if (!slot || slot.parentElement !== inner) return null;
  if (slot.classList.contains('pip-placeholder')) return slot.id.replace(/^pip-placeholder-/, '');
  return slot.id || null;
}

function aplicar(cambioDeVista = true) {
  if (!inner) return;
  const mueble = isVistaMueble();
  const zoom = isModoZoom();
  document.body.classList.toggle('vista-mueble', mueble);
  document.body.classList.toggle('vista-plana', !mueble);
  document.body.classList.toggle('modo-zoom', zoom);
  aplicarAplanado();
  if (!mueble) return;
  // Al pasar al mueble, instantáneas nuevas; si solo cambia la inclinación, basta proyectar otra vez.
  // En el modo zoom el lienzo no está activo: pintar() le devuelve a cada panel su dibujo vivo.
  if (cambioDeVista && lienzoActivo()) pupitre?.activar();
  else pupitre?.pintar();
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
    if (nombre === 'armario') {
      armario = img;
      // El armario plano, para el modo zoom: encima del hundido, se funde con el aplanado
      armarioPlano = img.cloneNode();
      armarioPlano.className = 'mueble-pieza mueble-armario mueble-armario-plano';
      armarioPlano.src = ARMARIO_PLANO;
      armarioPlano.style.opacity = '0';
      armarioPlano.style.visibility = 'hidden';
      frag.appendChild(armarioPlano);
    }
  }
  // El fondo del pupitre en SVG, para el modo zoom (nítido a cualquier escala;
  // en el modo PiP lo lleva el lienzo, y esta imagen no se ve)
  const fondoPupitre = document.createElement('img');
  fondoPupitre.className = 'mueble-pieza mueble-pupitre mueble-pupitre-svg';
  fondoPupitre.src = FONDO_PUPITRE;
  fondoPupitre.alt = '';
  fondoPupitre.setAttribute('aria-hidden', 'true');
  fondoPupitre.draggable = false;
  fondoPupitre.decoding = 'async';
  frag.insertBefore(fondoPupitre, frag.lastChild);
  pupitre = crearLienzoPupitre({
    inner,
    fondoUrl: FONDO_PUPITRE,
    getGeometria: () => geometria,
    activo: lienzoActivo
  });
  frag.insertBefore(pupitre.lienzo, frag.lastChild);
  // El resaltado del flujo de señal, justo encima del pupitre (y debajo del reposabrazos)
  for (const h of pupitre.halos || []) frag.insertBefore(h, frag.lastChild);
  inner.insertBefore(frag, inner.firstChild);
  // El velo va después de los paneles: los oscurece sin tocar sus dibujos
  velo = document.createElement('div');
  velo.className = 'mueble-pieza mueble-luz';
  velo.setAttribute('aria-hidden', 'true');
  inner.appendChild(velo);
  aplicarLuz();
}

function escucharToques() {
  const detector = crearDetectorToque();
  let panelAbajo = null;

  inner.addEventListener('pointerdown', (e) => {
    // En el modo zoom los paneles se manejan aquí mismo: ningún toque despliega
    if (!isVistaMueble() || isModoZoom()) return;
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
    if (!toque || !isVistaMueble() || isModoZoom() || !panelId || panelDelMueble(e.target) !== panelId) return;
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
  document.addEventListener('synth:modoTrabajoChange', () => aplicar(true));
  document.addEventListener('synth:inclinacionChange', () => aplicar(false));
  document.addEventListener('synth:luzArmarioChange', aplicarLuz);
  document.addEventListener('synth:aplanadoChange', aplicarAplanado);
  log.info(`Vista ${isVistaMueble() ? 'mueble' : 'plana'}, modo ${isModoZoom() ? 'zoom' : 'PiP'}, pupitre a ${geometria.inclinacion}°`);
}

export function getGeometriaMueble() {
  return geometria;
}
