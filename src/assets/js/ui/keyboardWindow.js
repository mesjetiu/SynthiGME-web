/**
 * @module keyboardWindow
 * @description Ventana flotante PiP (Picture-in-Picture) para los teclados del Synthi 100.
 *
 * Muestra los dos teclados de 5 octavas (C2–C7) en una ventana sin marco,
 * arrastrable desde la madera/cuero (no desde las teclas), redimensionable
 * con aspect-ratio fijo, y con menú contextual para cerrar.
 *
 * Cerrada, el teclado no desaparece: el mismo SVG vuelve a su sitio en el
 * mueble, donde también suena (ui/tecladoEnMueble.js, que lo registra con
 * ponerSitioDelTeclado). No hay dos copias: se lleva y se trae el nodo.
 *
 * Las teclas responden visualmente a pulsación (mousedown/touchstart).
 * El estado abierto/cerrado y la posición se persisten en localStorage
 * y en patches (campo `keyboardVisible`).
 *
 * @fires synth:keyboardToggle  – cuando se abre/cierra el teclado
 */

import { STORAGE_KEYS } from '../utils/constants.js';
import { t } from '../i18n/index.js';
import { pulsados } from '../core/pulsados.js';
import { alCambiarTecla, teclasBajadas } from '../core/teclasDeAqui.js';
import { midiLearnManager } from '../midi/midiLearnManager.js';
import { midiAccess } from '../midi/midiAccess.js';
import { calladoEnConcierto } from '../utils/modoConcierto.js';
import { pulsacionLarga } from '../utils/pulsacionLarga.js';
import { dentroDeLoLibre, sitioDeMenu, zonaLibre } from '../utils/zonaLibre.js';

// ─── Constantes ─────────────────────────────────────────────────────────────

/** Aspect ratio del SVG (viewBox 980 × 481, en mm) */
const ASPECT_RATIO = 980 / 481;

/** Fracción del ancho de pantalla para el tamaño por defecto (~2.5 paneles) */
const DEFAULT_WIDTH_RATIO = 0.5;

/** Límites absolutos (px) */
const MAX_DEFAULT_WIDTH = 1200;
const MIN_WIDTH = 300;
const MIN_HEIGHT = Math.round(MIN_WIDTH / ASPECT_RATIO);

/**
 * Calcula el ancho por defecto proporcional a la pantalla.
 * @returns {number}
 */
function _computeDefaultWidth() {
  const w = Math.round(window.innerWidth * DEFAULT_WIDTH_RATIO);
  return Math.max(MIN_WIDTH, Math.min(MAX_DEFAULT_WIDTH, w));
}

/** Z-index base (por encima de PiP panels = 1200, debajo de quickbar = 1500) */
const Z_INDEX = 1350;

/** Selectores de regiones arrastrables (IDs de grupos SVG del housing) */
const DRAG_SELECTORS = [
  '#rail-left', '#rail-right',
  '#leather-strip',
  '#cheeks-and-step',
  '#front-panel'
];

/** Selectores de teclas (para feedback visual, NO arrastrables) */
const KEY_SELECTOR = '.white-key, .black-key';

/** Los dos teclados: las teclas y lo que asoma entre ellas */
const KEYBOARDS_SELECTOR = '#keyboard-upper, #keyboard-lower';

/** La pulsación larga que abre el menú en la madera: cuánto, y lo que puede temblar el dedo */
const LONG_PRESS_MS = 500;
const QUIETO_PX = 10;

/** IDs lógicos para MIDI Learn */
const KEYBOARD_UPPER_ID = 'keyboard-upper';
const KEYBOARD_LOWER_ID = 'keyboard-lower';

/**
 * Nombres de notas MIDI → ID de tecla SVG.
 * MIDI note 36 = C2, ... 96 = C7 (5 octavas + 1 nota).
 * Sharps: Cs (C#), Ds (D#), Fs (F#), Gs (G#), As (A#).
 */
const NOTE_NAMES = ['C', 'Cs', 'D', 'Ds', 'E', 'F', 'Fs', 'G', 'Gs', 'A', 'As', 'B'];
const MIDI_NOTE_MIN = 36; // C2
const MIDI_NOTE_MAX = 96; // C7

/**
 * Convierte un número de nota MIDI al ID de tecla SVG.
 * @param {'upper'|'lower'} side
 * @param {number} midiNote 0–127
 * @returns {string|null} Ej: 'upper-C4', 'lower-Fs3', o null si fuera de rango
 */
function midiNoteToKeyId(side, midiNote) {
  if (midiNote < MIDI_NOTE_MIN || midiNote > MIDI_NOTE_MAX) return null;
  const octave = Math.floor(midiNote / 12) - 1; // MIDI 36 → octava 2
  const name = NOTE_NAMES[midiNote % 12];
  const prefix = side === 'upper' ? 'upper' : 'lower';
  return `${prefix}-${name}${octave}`;
}

/**
 * Convierte un ID de tecla SVG a número de nota MIDI y side.
 * @param {string} keyId — Ej: 'upper-C4', 'lower-Fs3'
 * @returns {{ side: 'upper'|'lower', midiNote: number }|null}
 */
function keyIdToMidiNote(keyId) {
  if (!keyId) return null;
  const match = keyId.match(/^(upper|lower)-([A-G]s?)(\d)$/);
  if (!match) return null;
  const side = match[1];
  const noteName = match[2];
  const octave = parseInt(match[3], 10);
  const noteIndex = NOTE_NAMES.indexOf(noteName);
  if (noteIndex < 0) return null;
  const midiNote = (octave + 1) * 12 + noteIndex; // octava 2 → MIDI 36
  if (midiNote < MIDI_NOTE_MIN || midiNote > MIDI_NOTE_MAX) return null;
  return { side, midiNote };
}

// ─── Estado del módulo ──────────────────────────────────────────────────────

/** @type {HTMLDivElement|null} */
let container = null;

/** El dibujo, en la ventana o en el mueble. @type {SVGSVGElement|null} */
let svg = null;

/** Su sitio en el mueble, si lo hay. @type {{el: HTMLElement, vivo: () => boolean}|null} */
let sitio = null;

/** El viaje entre la ventana y el mueble, mientras dura. @type {Animation|null} */
let viaje = null;
const VIAJE_MS = 240;

/** @type {boolean} */
let isOpen = false;

/** Posición y tamaño actuales */
let state = {
  x: -1,   // -1 = sin posición guardada → centrar al abrir
  y: -1,
  width: 0,
  height: 0
};

/** true si el usuario ha redimensionado manualmente (su tamaño se preserva) */
let _userResized = false;

/** Flag para evitar saves durante restore */
let _isRestoring = false;

// ─── Touch modes ────────────────────────────────────────────────────────────

/**
 * Modo de toque para interacción SVG (no afecta a MIDI externo).
 * - 'normal': tecla pulsada mientras se mantiene el botón/dedo
 * - 'latch':  toggle — cada clic alterna on/off, se pueden acumular varias
 * - 'legato': una sola tecla activa en cada teclado — al pulsar otra se libera la anterior
 * @type {'normal'|'latch'|'legato'}
 */
let touchMode = 'normal';

/**
 * Teclas actualmente retenidas por latch/legato (Set de Element SVG).
 * Solo para interacciones SVG — MIDI externo no las modifica.
 */
const latchedKeys = new Set();
/** La mano que las sujeta cuando el dedo ya se ha ido (core/teclasDeAqui.js) */
const RETENIDA = 'retenida';

/**
 * Referencia interna a releaseKey (se asigna desde _setupKeyFeedback
 * para que _releaseAllLatched pueda usarla sin estar en la misma closure).
 * @type {((key: Element) => void)|null}
 */
let _releaseKeyFn = null;

/** Qué tecla hay en un punto de la pantalla (closure de _setupKeyFeedback). @type {Function|null} */
let _teclaEnFn = null;

/**
 * Libera todas las teclas retenidas por latch/legato.
 * Se llama al cambiar modo o al cerrar el teclado.
 */
function _releaseAllLatched() {
  if (_releaseKeyFn) {
    for (const key of latchedKeys) {
      _releaseKeyFn(key);
    }
  }
  latchedKeys.clear();
}

/**
 * Cambia el modo de toque. Si se pasa de latch/legato a otro modo,
 * libera todas las teclas retenidas.
 * @param {'normal'|'latch'|'legato'} mode
 */
export function ponerModoDeToque(mode) {
  if (mode === touchMode) return;
  _releaseAllLatched();
  touchMode = mode;
  _saveTouchMode();
}

/** @returns {'normal'|'latch'|'legato'} */
export const modoDeToque = () => touchMode;

function _saveTouchMode() {
  try {
    localStorage.setItem('synthigme:keyboardTouchMode', touchMode);
  } catch { /* ignore */ }
}

function _restoreTouchMode() {
  try {
    const saved = localStorage.getItem('synthigme:keyboardTouchMode');
    if (saved === 'latch' || saved === 'legato') touchMode = saved;
  } catch { /* ignore */ }
}

// ─── API pública ────────────────────────────────────────────────────────────

/**
 * Inicializa el sistema de teclado flotante.
 * Crea el contenedor (oculto) y restaura el estado guardado.
 */
export function initKeyboardWindow() {
  _createContainer();
  _restoreState();
  _restoreTouchMode();
  alCambiarTecla(_pintarPropia);
  pulsados.alCambiar(_pintarAjena);
}

/**
 * Dónde se queda el teclado cuando su ventana está cerrada. Llamar antes de initKeyboardWindow.
 * @param {HTMLElement} el
 * @param {{vivo: () => boolean}} o si ahí, ahora, se puede tocar
 */
export function ponerSitioDelTeclado(el, { vivo }) {
  sitio = { el, vivo };
  _escucharMenu(el);
}

/** El dibujo, a la ventana si está abierta, y si no a su sitio en el mueble. */
function _alojar() {
  const casa = isOpen || !sitio ? container : sitio.el;
  if (svg && svg.parentElement !== casa) casa.prepend(svg);
}

/**
 * La ventana, del sitio del teclado en el mueble al suyo, o al revés (si se ve).
 * @param {boolean} vuelve
 * @param {() => void} [alLlegar]
 */
function _viajar(vuelve, alLlegar = () => {}) {
  viaje?.cancel();
  viaje = null;
  const r = sitio?.el.getBoundingClientRect();
  const seVe = r && r.width > 0 && r.right > 0 && r.bottom > 0 && r.left < window.innerWidth && r.top < window.innerHeight;
  const quieto = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  if (!seVe || quieto || _isRestoring || !svg || !container.animate) { alLlegar(); return; }
  const enElMueble = {
    transformOrigin: '0 0',
    transform: `translate(${r.left - state.x}px, ${r.top - state.y}px) scale(${r.width / state.width}, ${r.height / state.height})`
  };
  const enSuVentana = { transformOrigin: '0 0', transform: 'none' };
  const este = container.animate(vuelve ? [enSuVentana, enElMueble] : [enElMueble, enSuVentana], { duration: VIAJE_MS, easing: 'ease-in-out' });
  viaje = este;
  este.onfinish = () => { if (viaje === este) { viaje = null; alLlegar(); } };
}

/**
 * Abre el teclado flotante.
 */
export function openKeyboard() {
  if (isOpen) return;
  _releaseAllLatched();
  isOpen = true;

  // Si no hay tamaño aún (primera apertura), calcular por defecto
  if (state.width <= 0) {
    _applyDefaults();
  }

  container.style.display = '';
  _applyPosition();
  _alojar();
  _viajar(false);
  _saveState();
  _dispatchToggle();
}

/**
 * Cierra el teclado flotante.
 */
export function closeKeyboard() {
  if (!isOpen) return;
  _releaseAllLatched();
  isOpen = false;
  _viajar(true, () => {
    container.style.display = 'none';
    _alojar();
    _dispatchToggle();
  });
  _saveState();
}

/**
 * Alterna la visibilidad del teclado flotante.
 */
export function toggleKeyboard() {
  if (isOpen) closeKeyboard();
  else openKeyboard();
}

/**
 * Devuelve si el teclado está abierto.
 * @returns {boolean}
 */
export function isKeyboardOpen() {
  return isOpen;
}

/**
 * Serializa el estado del teclado para inclusión en patches.
 * @returns {{ visible: boolean, x: number, y: number, width: number, height: number }}
 */
export function serializeKeyboardState() {
  return {
    visible: isOpen,
    x: state.x,
    y: state.y,
    width: state.width,
    height: state.height,
    userResized: _userResized
  };
}

/**
 * Restaura el estado del teclado desde un patch.
 * @param {{ visible?: boolean, x?: number, y?: number, width?: number, height?: number }} data
 */
export function restoreKeyboardState(data) {
  if (!data) return;
  _isRestoring = true;

  if (typeof data.x === 'number') state.x = data.x;
  if (typeof data.y === 'number') state.y = data.y;

  _userResized = !!data.userResized;

  if (_userResized && typeof data.width === 'number') {
    // El usuario redimensionó — respetar su tamaño
    state.width = Math.max(MIN_WIDTH, data.width);
    state.height = Math.round(state.width / ASPECT_RATIO);
  } else {
    // Calcular proporcional a la pantalla actual
    state.width = _computeDefaultWidth();
    state.height = Math.round(state.width / ASPECT_RATIO);
  }
  _encajar();

  _applyPosition();

  if (data.visible) openKeyboard();
  else closeKeyboard();

  _isRestoring = false;
}

// ─── Creación del DOM ───────────────────────────────────────────────────────

function _createContainer() {
  container = document.createElement('div');
  container.id = 'keyboardWindow';
  container.className = 'keyboard-window';
  container.style.display = 'none';
  container.style.zIndex = Z_INDEX;

  // Cargar el SVG inline a través de fetch
  fetch('./assets/panels/keyboards.svg')
    .then(r => r.text())
    .then(svgText => {
      container.innerHTML = svgText;
      svg = container.querySelector('svg');
      if (svg) {
        // Eliminar dimensiones fijas en mm y dejar que CSS controle
        svg.removeAttribute('width');
        svg.removeAttribute('height');
        svg.style.width = '100%';
        svg.style.height = '100%';
        svg.style.display = 'block';
      }
      _alojar();
      _setupDrag();
      _setupKeyFeedback();
      for (const clave of teclasBajadas()) _pintarPropia(clave, 1);
      for (const clave of pulsados.ajenas()) _pintarAjena(clave);
      _escucharMenu(container);
      _setupResize();
    })
    .catch(err => console.warn('[KeyboardWindow] Failed to load keyboards.svg:', err));

  document.body.appendChild(container);
}

// ─── Drag (solo desde housing, no teclas) ───────────────────────────────────

function _setupDrag() {
  if (!svg) return;

  let dragging = false;
  let offsetX = 0;
  let offsetY = 0;

  /**
   * Comprueba si el target del evento está dentro de una zona arrastrable.
   * @param {Element} target
   * @returns {boolean}
   */
  function isDragRegion(target) {
    // Si es una tecla, no arrastrar
    if (target.closest(KEY_SELECTOR)) return false;
    // Si es una zona de housing, arrastrar
    for (const sel of DRAG_SELECTORS) {
      if (target.closest(sel)) return true;
    }
    return false;
  }

  function onPointerDown(e) {
    if (e.button !== 0) return;               // solo botón primario (left-click)
    if (!isDragRegion(e.target)) return;
    dragging = true;
    offsetX = e.clientX - state.x;
    offsetY = e.clientY - state.y;
    container.classList.add('keyboard-window--dragging');
    container.setPointerCapture(e.pointerId);
    e.preventDefault();
  }

  function onPointerMove(e) {
    if (!dragging) return;
    Object.assign(state, dentroDeLoLibre(e.clientX - offsetX, e.clientY - offsetY, state.width, state.height));
    _applyPosition();
  }

  function onPointerUp(e) {
    if (!dragging) return;
    dragging = false;
    container.classList.remove('keyboard-window--dragging');
    container.releasePointerCapture(e.pointerId);
    _saveState();
  }

  container.addEventListener('pointerdown', onPointerDown);
  container.addEventListener('pointermove', onPointerMove);
  container.addEventListener('pointerup', onPointerUp);
  container.addEventListener('pointercancel', onPointerUp);
}

// ─── Feedback visual de teclas ──────────────────────────────────────────────

function _setupKeyFeedback() {
  if (!svg) return;

  /** @type {Map<number, {key: Element|null, x: number, y: number}>} */
  const activePointers = new Map();

  /** Paso de interpolación en px — menor que el ancho de la tecla más estrecha */
  const INTERP_STEP = 3;

  // ── Cache de rectángulos de teclas (evita tocar el DOM en cada frame) ──
  // Se reconstruye cuando cambia el tamaño de la ventana, y al pulsar si el teclado
  // ya no está donde estaba (teclaEn).
  /** @type {{el: Element, left: number, right: number, top: number, bottom: number}[]} */
  let blackKeyRects = [];
  /** @type {{el: Element, left: number, right: number, top: number, bottom: number}[]} */
  let whiteKeyRects = [];

  /**
   * Las dos teclas de las puntas (la primera de un teclado y la última del otro) y dónde
   * estaban al medir: si siguen ahí, no se ha movido, girado ni ampliado nada.
   * @type {{el: Element, r: DOMRect}[]}
   */
  let testigos = [];
  const sigueAhi = (el, r) => {
    const a = el.getBoundingClientRect();
    return a.left === r.left && a.top === r.top && a.right === r.right && a.bottom === r.bottom;
  };

  function rebuildKeyCache() {
    blackKeyRects = [];
    whiteKeyRects = [];
    for (const k of svg.querySelectorAll('.black-key')) {
      const r = k.getBoundingClientRect();
      blackKeyRects.push({ el: k, left: r.left, right: r.right, top: r.top, bottom: r.bottom, medido: r });
    }
    for (const k of svg.querySelectorAll('.white-key')) {
      const r = k.getBoundingClientRect();
      whiteKeyRects.push({ el: k, left: r.left, right: r.right, top: r.top, bottom: r.bottom, medido: r });
    }
    testigos = [whiteKeyRects[0], whiteKeyRects.at(-1)].filter(Boolean).map(({ el, medido }) => ({ el, r: medido }));
    // Ordenar por x para poder hacer early-exit
    blackKeyRects.sort((a, b) => a.left - b.left);
    whiteKeyRects.sort((a, b) => a.left - b.left);
    // La rendija entre dos blancas es de la de la izquierda: un clic ahí también toca
    for (const kr of whiteKeyRects) {
      const alLado = whiteKeyRects.find(o => o.left > kr.left && o.top < kr.bottom && o.bottom > kr.top);
      if (alLado && alLado.left - kr.right < (kr.right - kr.left) / 4) kr.right = Math.max(kr.right, alLado.left);
    }
  }

  // Construir cache al inicio y en cada resize de la ventana
  rebuildKeyCache();
  const resizeObserver = new ResizeObserver(() => rebuildKeyCache());
  resizeObserver.observe(container);

  const rectDe = (key) => {
    const esEsta = (kr) => kr.el === key;
    return blackKeyRects.find(esEsta) ?? whiteKeyRects.find(esEsta);
  };

  /**
   * La fuerza de un dedo o del ratón, que no la tienen: según dónde se toca la
   * tecla. Arriba del todo, lo más flojo; en el borde de delante, lo más fuerte.
   * Solo se nota con Key Velocity fuera del centro.
   */
  function fuerzaEn(key, clientY) {
    const { top, bottom } = rectDe(key);
    const t = (clientY - top) / (bottom - top || 1);
    // Con un margen en las puntas, para que los extremos se puedan dar
    return Math.round(1 + 126 * _clamp((t - 0.08) / 0.84, 0, 1));
  }

  /**
   * Hit-test con cache de rects — pura aritmética, sin tocar el DOM.
   * Negras primero (prioridad visual, están encima).
   */
  function hitTestKey(clientX, clientY) {
    // Negras primero
    for (const kr of blackKeyRects) {
      if (clientX < kr.left) continue;      // aún no llegamos
      if (clientX > kr.right) continue;     // ya pasamos (no break: están ordenadas pero tienen gaps)
      if (clientY >= kr.top && clientY <= kr.bottom) return kr.el;
    }
    // Blancas
    for (const kr of whiteKeyRects) {
      if (clientX < kr.left) continue;
      if (clientX > kr.right) continue;
      if (clientY >= kr.top && clientY <= kr.bottom) return kr.el;
    }
    return null;
  }

  /**
   * La tecla que hay en un punto ahora mismo. Medirlas todas costaba más de un milisegundo en
   * cada pulsación, justo antes de sonar: se pregunta solo por los testigos y por la tecla que
   * sale (por si es ella la que se ha movido), y se miden todas si algo no está donde estaba o
   * si no sale ninguna.
   */
  function teclaEn(clientX, clientY) {
    if (testigos.length && testigos.every(({ el, r }) => sigueAhi(el, r))) {
      const key = hitTestKey(clientX, clientY);
      if (key && sigueAhi(key, rectDe(key).medido)) return key;
    }
    rebuildKeyCache();
    return hitTestKey(clientX, clientY);
  }

  /** Dice que una mano baja o sube una tecla. Quién suena y cómo se pinta, core/teclasDeAqui.js. */
  function mover(type, key, mano, velocity = 0) {
    const info = keyIdToMidiNote(key.id);
    if (!info) return;
    document.dispatchEvent(new CustomEvent('synth:keyboardMIDI', {
      detail: {
        keyboardId: info.side === 'upper' ? KEYBOARD_UPPER_ID : KEYBOARD_LOWER_ID,
        type,
        note: info.midiNote,
        velocity,
        channel: 0,
        source: 'svg',
        mano
      }
    }));
  }

  /**
   * @param {Element} key — Elemento SVG de la tecla
   * @param {number} clientY — a qué altura se toca: es la fuerza
   * @param {string} [mano] — el dedo, o RETENIDA en Latch y Legato
   */
  const pressKey = (key, clientY, mano = RETENIDA) => mover('noteon', key, mano, fuerzaEn(key, clientY));
  const releaseKey = (key, mano = RETENIDA) => mover('noteoff', key, mano);
  const dedo = (pointerId) => `dedo/${pointerId}`;

  /**
   * Legato: la nueva baja antes de que suba la vieja, que es lo que es ligar. Al
   * revés, el disparo caería siempre y el selector Retrigger no pintaría nada.
   * La misma tecla otra vez sí se suelta y se repite. Cada teclado liga lo suyo: con una
   * tecla puesta en uno se puede tocar en el otro.
   */
  function ligar(key, clientY) {
    if (latchedKeys.delete(key)) releaseKey(key);
    const lado = (k) => k.id.split('-')[0];
    const viejas = [...latchedKeys].filter((k) => lado(k) === lado(key));
    pressKey(key, clientY);
    for (const k of viejas) {
      releaseKey(k);
      latchedKeys.delete(k);
    }
    latchedKeys.add(key);
  }

  // Exponer releaseKey para que _releaseAllLatched pueda usarla
  _releaseKeyFn = releaseKey;
  // Y qué tecla hay en un punto, para el menú: la rendija entre dos también suena
  _teclaEnFn = teclaEn;

  /**
   * Procesa un punto: compara con la tecla previa y actualiza estado visual.
   * Respeta el touchMode actual (normal, latch, legato).
   * @returns {Element|null} tecla resultante
   */
  function processPoint(pointerId, clientX, clientY) {
    const info = activePointers.get(pointerId);
    const prevKey = info?.key || null;
    const newKey = hitTestKey(clientX, clientY);
    if (newKey !== prevKey) {
      if (touchMode === 'latch') {
        // En glissando-latch: no liberar la anterior, acumular
        if (newKey && !latchedKeys.has(newKey)) {
          pressKey(newKey, clientY);
          latchedKeys.add(newKey);
        }
      } else if (touchMode === 'legato') {
        if (newKey) ligar(newKey, clientY);
        else if (prevKey && latchedKeys.delete(prevKey)) releaseKey(prevKey);
      } else {
        // Normal
        if (prevKey) releaseKey(prevKey, dedo(pointerId));
        if (newKey) pressKey(newKey, clientY, dedo(pointerId));
      }
    }
    return newKey;
  }

  /**
   * Interpola la línea entre (x0,y0) → (x1,y1) muestreando cada INTERP_STEP px
   * y hace hit-test en cada punto intermedio.  Esto garantiza que no se salte
   * ninguna tecla aunque el puntero se mueva más rápido que la tasa de pointermove.
   */
  function interpolateAndProcess(pointerId, x0, y0, x1, y1) {
    const dx = x1 - x0;
    const dy = y1 - y0;
    const dist = Math.sqrt(dx * dx + dy * dy);
    const steps = Math.ceil(dist / INTERP_STEP);

    let lastKey = activePointers.get(pointerId)?.key || null;

    if (steps <= 1) {
      // Movimiento pequeño — un solo hit-test
      lastKey = processPoint(pointerId, x1, y1);
    } else {
      for (let i = 1; i <= steps; i++) {
        const t = i / steps;
        const sx = x0 + dx * t;
        const sy = y0 + dy * t;
        lastKey = processPoint(pointerId, sx, sy);
        // Actualizar info parcialmente para que processPoint compare bien
        const info = activePointers.get(pointerId);
        if (info) info.key = lastKey;
      }
    }

    // Guardar posición final y tecla
    const info = activePointers.get(pointerId);
    if (info) {
      info.key = lastKey;
      info.x = x1;
      info.y = y1;
    }
  }

  // ── pointerdown en SVG: inicia el glissando ──
  svg.addEventListener('pointerdown', (e) => {
    if (e.button !== 0) return;
    // En el mueble, solo de cerca; de lejos, el toque es para acercarlo
    if (!isOpen && !sitio?.vivo()) return;
    const key = teclaEn(e.clientX, e.clientY);
    if (!key) return;
    e.preventDefault();

    if (touchMode === 'latch') {
      // Toggle: si ya está retenida, liberarla
      if (latchedKeys.has(key)) {
        releaseKey(key);
        latchedKeys.delete(key);
        // No iniciar glissando tras un unlatch
        return;
      } else {
        pressKey(key, e.clientY);
        latchedKeys.add(key);
      }
      // Registrar para posible glissando (acumular teclas al arrastrar)
      activePointers.set(e.pointerId, { key, x: e.clientX, y: e.clientY });
      return;
    }

    if (touchMode === 'legato') {
      ligar(key, e.clientY);
      activePointers.set(e.pointerId, { key, x: e.clientX, y: e.clientY });
      return;
    }

    // Normal
    activePointers.set(e.pointerId, { key, x: e.clientX, y: e.clientY });
    pressKey(key, e.clientY, dedo(e.pointerId));
  });

  // ── pointermove en document: glissando con interpolación ──
  document.addEventListener('pointermove', (e) => {
    const info = activePointers.get(e.pointerId);
    if (!info) return;

    const prevX = info.x;
    const prevY = info.y;

    // Procesar eventos coalescidos (posiciones intermedias del navegador)
    const coalesced = e.getCoalescedEvents?.() || [];
    if (coalesced.length > 1) {
      let cx = prevX, cy = prevY;
      for (const ce of coalesced) {
        interpolateAndProcess(e.pointerId, cx, cy, ce.clientX, ce.clientY);
        cx = ce.clientX;
        cy = ce.clientY;
      }
    } else {
      interpolateAndProcess(e.pointerId, prevX, prevY, e.clientX, e.clientY);
    }
  });

  // ── pointerup / pointercancel en document ──
  function levantar({ pointerId }) {
    const info = activePointers.get(pointerId);
    if (!info) return;
    // La mano del dedo se va siempre, aunque se haya cambiado de modo con la
    // tecla bajada; en Latch y Legato queda la otra, la retenida
    if (info.key) releaseKey(info.key, dedo(pointerId));
    activePointers.delete(pointerId);
  }
  document.addEventListener('pointerup', levantar);
  document.addEventListener('pointercancel', levantar);
  // Con la página escondida (otra pestaña, el móvil bloqueado) ya no llega el pointerup
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) for (const pointerId of [...activePointers.keys()]) levantar({ pointerId });
  });

  // Evitar selección de texto al arrastrar sobre teclas
  svg.addEventListener('selectstart', e => e.preventDefault());
}

// ─── Menú contextual ────────────────────────────────────────────────────────

const ICON_MIDI = `<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.5">
  <circle cx="12" cy="12" r="10"/>
  <circle cx="8" cy="9" r="1.2" fill="currentColor"/>
  <circle cx="16" cy="9" r="1.2" fill="currentColor"/>
  <circle cx="6" cy="13" r="1.2" fill="currentColor"/>
  <circle cx="18" cy="13" r="1.2" fill="currentColor"/>
  <circle cx="12" cy="15" r="1.2" fill="currentColor"/>
</svg>`;

const ICON_MIDI_UNLEARN = `<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.5">
  <circle cx="12" cy="12" r="10"/>
  <line x1="7" y1="7" x2="17" y2="17" stroke-width="2"/>
  <circle cx="8" cy="9" r="1.2" fill="currentColor"/>
  <circle cx="16" cy="9" r="1.2" fill="currentColor"/>
  <circle cx="12" cy="15" r="1.2" fill="currentColor"/>
</svg>`;

/** ¿Es de uno de los dos teclados, y no de la caja? @param {Element} target */
const _enTeclado = (target) => !!target.closest(KEYBOARDS_SELECTOR);

/**
 * Devuelve el controlInfo para MIDI Learn de un teclado.
 * @param {'upper'|'lower'} which
 */
function _keyboardControlInfo(which) {
  return {
    moduleId: which === 'upper' ? KEYBOARD_UPPER_ID : KEYBOARD_LOWER_ID,
    controlType: 'keyboard',
    controlKey: which,
    knobIndex: -1,
    label: which === 'upper'
      ? t('keyboard.upper', 'Upper Keyboard')
      : t('keyboard.lower', 'Lower Keyboard')
  };
}

/**
 * El menú sale en la madera y el cuero, nunca en las teclas: ahí el dedo quieto mantiene una nota
 * (y el botón derecho tampoco lo abre, que es lo mismo). Sale con el `contextmenu` del navegador o,
 * donde un dedo no lo da (iPhone), con una pulsación larga contada aquí.
 * @param {HTMLElement} el la ventana, o el sitio del teclado en el mueble
 */
function _escucharMenu(el) {
  const enTeclas = (e) => _enTeclado(e.target) || !!_teclaEnFn?.(e.clientX, e.clientY);
  /** El dedo que lleva un rato en la madera: dónde cayó, y cómo olvidarlo */
  let dedo = null;
  /** Ya lo ha abierto la pulsación de aquí: el del mismo dedo que mande el navegador sobra */
  let yaAbierto = false;
  const olvidar = () => { dedo?.anular(); dedo = null; };

  el.addEventListener('contextmenu', (e) => {
    e.preventDefault();
    olvidar();
    if (yaAbierto || enTeclas(e) || calladoEnConcierto(e)) return;
    _showContextMenu(e.clientX, e.clientY);
  });
  el.addEventListener('pointerdown', (e) => {
    olvidar();
    yaAbierto = false;
    // Con otro dedo puesto se está tocando: el que cae en la madera no pide nada
    if (e.pointerType !== 'touch' || !e.isPrimary || enTeclas(e) || calladoEnConcierto(e)) return;
    const { pointerId: id, clientX: x, clientY: y } = e;
    dedo = { id, x, y, anular: pulsacionLarga(LONG_PRESS_MS, () => {
      dedo = null;
      yaAbierto = true;
      _showContextMenu(x, y);
    }) };
  });
  // En la página entera: el que arrastra la ventana, o se va de ella, también se ha movido
  document.addEventListener('pointermove', (e) => {
    if (dedo?.id === e.pointerId && Math.hypot(e.clientX - dedo.x, e.clientY - dedo.y) > QUIETO_PX) olvidar();
  }, true);
  for (const fin of ['pointerup', 'pointercancel']) document.addEventListener(fin, olvidar, true);
}

/** @type {HTMLDivElement|null} */
let contextMenu = null;

/**
 * @param {number} x
 * @param {number} y
 */
function _showContextMenu(x, y) {
  _hideContextMenu();

  contextMenu = document.createElement('div');
  contextMenu.className = 'keyboard-context-menu';

  // ── MIDI Learn, de los dos teclados: en las teclas no hay menú que diga cuál ──
  for (const keyboardSide of midiAccess.supported ? ['upper', 'lower'] : []) {
    const controlInfo = _keyboardControlInfo(keyboardSide);
    const existingMapping = midiLearnManager.getMappingForControl(controlInfo);

    // "MIDI Learn"
    const learnItem = document.createElement('div');
    learnItem.className = 'keyboard-context-menu__item';
    learnItem.innerHTML = `${ICON_MIDI}<span>${t('contextMenu.midiLearn', 'MIDI Learn')}: ${controlInfo.label}</span>`;
    learnItem.addEventListener('click', () => {
      _hideContextMenu();
      midiLearnManager.startLearn(controlInfo);
    });
    contextMenu.appendChild(learnItem);

    // "Quitar MIDI" (solo si ya tiene mapping)
    if (existingMapping) {
      const sourceLabel = midiLearnManager._formatMIDISource(existingMapping);
      const unlearnItem = document.createElement('div');
      unlearnItem.className = 'keyboard-context-menu__item';
      unlearnItem.innerHTML = `${ICON_MIDI_UNLEARN}<span>${t('contextMenu.midiUnlearn', { source: sourceLabel })}</span>`;
      unlearnItem.addEventListener('click', () => {
        _hideContextMenu();
        midiLearnManager.removeMappingForControl(controlInfo);
      });
      contextMenu.appendChild(unlearnItem);
    }
  }

  // ── Modo de toque ──
  {
    // Separador antes del grupo de modos
    const sep = document.createElement('div');
    sep.className = 'keyboard-context-menu__separator';
    contextMenu.appendChild(sep);

    // Cabecera del grupo
    const header = document.createElement('div');
    header.className = 'keyboard-context-menu__header';
    header.textContent = t('keyboard.touchMode', 'Touch mode');
    contextMenu.appendChild(header);

    const modes = [
      { id: 'normal', label: t('keyboard.touchMode.normal', 'Normal') },
      { id: 'latch',  label: t('keyboard.touchMode.latch', 'Latch') },
      { id: 'legato', label: t('keyboard.touchMode.legato', 'Legato') }
    ];

    for (const mode of modes) {
      const item = document.createElement('div');
      item.className = 'keyboard-context-menu__item keyboard-context-menu__radio';
      if (touchMode === mode.id) item.classList.add('keyboard-context-menu__radio--active');
      item.innerHTML = `<span class="keyboard-context-menu__radio-dot"></span><span>${mode.label}</span>`;
      item.addEventListener('click', () => {
        ponerModoDeToque(mode.id);
        _hideContextMenu();
      });
      contextMenu.appendChild(item);
    }
  }

  // ── Separador antes de Cerrar ──
  {
    const sep = document.createElement('div');
    sep.className = 'keyboard-context-menu__separator';
    contextMenu.appendChild(sep);
  }

  // ── Cerrar el teclado, o en el mueble, sacarlo a su ventana ──
  const closeItem = document.createElement('div');
  closeItem.className = 'keyboard-context-menu__item';
  closeItem.textContent = isOpen ? t('keyboard.close', 'Cerrar teclado') : t('keyboard.detach', 'Extraer teclado');
  closeItem.addEventListener('click', () => {
    _hideContextMenu();
    toggleKeyboard();
  });
  contextMenu.appendChild(closeItem);

  // Posicionar
  contextMenu.style.left = `${x}px`;
  contextMenu.style.top = `${y}px`;
  document.body.appendChild(contextMenu);

  // Ajustar si se sale de pantalla
  requestAnimationFrame(() => {
    const rect = contextMenu?.getBoundingClientRect();
    if (!rect) return;
    const sitio = sitioDeMenu(x, y, rect.width, rect.height);
    contextMenu.style.left = `${sitio.x}px`;
    contextMenu.style.top = `${sitio.y}px`;
  });

  // Cerrar al hacer click fuera
  const onClickOut = (e) => {
    if (!contextMenu?.contains(e.target)) {
      _hideContextMenu();
      document.removeEventListener('pointerdown', onClickOut, true);
    }
  };
  setTimeout(() => document.addEventListener('pointerdown', onClickOut, true), 0);
}

function _hideContextMenu() {
  if (contextMenu) {
    contextMenu.remove();
    contextMenu = null;
  }
}

// ─── Resize con aspect ratio fijo ───────────────────────────────────────────

function _setupResize() {
  // Crear handles de resize en las 4 esquinas y 4 lados
  const handles = [
    { cls: 'nw', cursor: 'nwse-resize' },
    { cls: 'ne', cursor: 'nesw-resize' },
    { cls: 'sw', cursor: 'nesw-resize' },
    { cls: 'se', cursor: 'nwse-resize' },
    { cls: 'n',  cursor: 'ns-resize' },
    { cls: 's',  cursor: 'ns-resize' },
    { cls: 'e',  cursor: 'ew-resize' },
    { cls: 'w',  cursor: 'ew-resize' }
  ];

  for (const h of handles) {
    const handle = document.createElement('div');
    handle.className = `keyboard-resize-handle keyboard-resize-handle--${h.cls}`;
    handle.style.cursor = h.cursor;

    let startX, startY, startW, startH, startLeft, startTop;

    handle.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      e.stopPropagation();
      startX = e.clientX;
      startY = e.clientY;
      startW = state.width;
      startH = state.height;
      startLeft = state.x;
      startTop = state.y;
      handle.setPointerCapture(e.pointerId);

      const onMove = (ev) => {
        const dx = ev.clientX - startX;
        const dy = ev.clientY - startY;
        let newW = startW;
        let newH = startH;
        let newX = startLeft;
        let newY = startTop;

        // Calcular nuevo tamaño según el handle
        if (h.cls.includes('e')) newW = startW + dx;
        if (h.cls.includes('w')) { newW = startW - dx; newX = startLeft + dx; }
        if (h.cls.includes('s')) newH = startH + dy;
        if (h.cls.includes('n')) { newH = startH - dy; newY = startTop + dy; }

        // Mantener aspect ratio: usar la dimensión dominante
        if (h.cls === 'n' || h.cls === 's') {
          newW = Math.round(newH * ASPECT_RATIO);
        } else {
          newH = Math.round(newW / ASPECT_RATIO);
        }

        // Aplicar mínimos
        if (newW < MIN_WIDTH) {
          newW = MIN_WIDTH;
          newH = MIN_HEIGHT;
        }

        // Ajustar posición para handles que mueven el origen
        if (h.cls.includes('w')) newX = startLeft + (startW - newW);
        if (h.cls.includes('n')) newY = startTop + (startH - newH);

        state.width = newW;
        state.height = newH;
        Object.assign(state, dentroDeLoLibre(newX, newY, newW, newH));
        _applyPosition();
      };

      const onUp = () => {
        handle.removeEventListener('pointermove', onMove);
        handle.removeEventListener('pointerup', onUp);
        _userResized = true;
        _saveState();
      };

      handle.addEventListener('pointermove', onMove);
      handle.addEventListener('pointerup', onUp);
    });

    container.appendChild(handle);
  }
}

// ─── Utilidades internas ────────────────────────────────────────────────────

/**
 * Calcula tamaño proporcional y posición centrada (parte inferior).
 * Se usa cuando no hay tamaño guardado del usuario.
 */
function _applyDefaults() {
  state.width = _computeDefaultWidth();
  state.height = Math.round(state.width / ASPECT_RATIO);

  // Centrar horizontalmente, colocar cerca del borde inferior
  _encajar();
  const libre = zonaLibre();
  if (state.x < 0) state.x = Math.round(libre.x + (libre.ancho - state.width) / 2);
  if (state.y < 0) state.y = Math.max(libre.y, libre.y1 - state.height - 40);
}

/** Que quepa en la pantalla, que no es siempre la misma: es la mitad de alto que de ancho. */
function _encajar() {
  const libre = zonaLibre();
  if (state.height > libre.alto) {
    state.width = Math.max(MIN_WIDTH, Math.floor(libre.alto * ASPECT_RATIO));
    state.height = Math.round(state.width / ASPECT_RATIO);
  }
  const sitio = dentroDeLoLibre(state.x, state.y, state.width, state.height);
  if (state.x >= 0) state.x = sitio.x;
  if (state.y >= 0) state.y = sitio.y;
}

function _applyPosition() {
  if (!container) return;
  container.style.left = `${state.x}px`;
  container.style.top = `${state.y}px`;
  container.style.width = `${state.width}px`;
  container.style.height = `${state.height}px`;
}

function _clamp(val, min, max) {
  return Math.max(min, Math.min(max, val));
}

function _shouldRememberVisualLayout() {
  return localStorage.getItem(STORAGE_KEYS.REMEMBER_VISUAL_LAYOUT) === 'true';
}

function _saveState() {
  if (_isRestoring) return;
  if (!_shouldRememberVisualLayout()) {
    localStorage.removeItem(STORAGE_KEYS.KEYBOARD_STATE);
    return;
  }
  try {
    localStorage.setItem(STORAGE_KEYS.KEYBOARD_STATE, JSON.stringify({
      visible: isOpen,
      x: state.x,
      y: state.y,
      width: state.width,
      height: state.height,
      userResized: _userResized
    }));
  } catch { /* quota exceeded — ignore */ }
}

function _restoreState() {
  if (!_shouldRememberVisualLayout()) return;
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.KEYBOARD_STATE);
    if (!raw) return;
    const data = JSON.parse(raw);
    _isRestoring = true;
    restoreKeyboardState(data);
    _isRestoring = false;
  } catch { /* corrupted — ignore */ }
}

function _dispatchToggle() {
  document.dispatchEvent(new CustomEvent('synth:keyboardToggle', {
    detail: { visible: isOpen }
  }));
}

/**
 * Las teclas que tiene pulsadas otro aparato de la sala se ven bajar aquí. Van
 * con su propia clase: soltar la mía no levanta la suya.
 * @param {string} clave - tecla/<upper|lower>/<nota>
 */
function _pintarAjena(clave) {
  const [tipo, side, nota] = clave.split('/');
  if (tipo !== 'tecla') return;
  const keyId = midiNoteToKeyId(side, Number(nota));
  const key = keyId && svg?.getElementById(keyId);
  key?.classList.toggle('key-pressed-ajena', pulsados.deOtros(clave));
}

/** Lo menos que se ve bajada una tecla: un toque corto cabría entre dos fotogramas. */
const BAJADA_MIN_MS = 20;
/** @type {Map<string, number>} tecla → el temporizador que la va a levantar */
const levantando = new Map();

/** Una tecla de este aparato ha bajado (velocidad > 0) o subido, la toque quien la toque. */
function _pintarPropia(clave, velocidad) {
  const [, side, nota] = clave.split('/');
  const keyId = midiNoteToKeyId(side, Number(nota));
  const key = keyId && svg?.getElementById(keyId);
  if (!key) return;
  clearTimeout(levantando.get(keyId));
  if (velocidad > 0) key.classList.add('key-pressed');
  else levantando.set(keyId, setTimeout(() => key.classList.remove('key-pressed'), BAJADA_MIN_MS));
}
