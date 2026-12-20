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
import { midiLearnManager } from '../midi/midiLearnManager.js';
import { midiAccess } from '../midi/midiAccess.js';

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

/** Selectores de grupo de teclado superior/inferior */
const UPPER_KB_SELECTOR = '#keyboard-upper';
const LOWER_KB_SELECTOR = '#keyboard-lower';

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
 * - 'legato': una sola tecla activa — al pulsar otra se libera la anterior
 * @type {'normal'|'latch'|'legato'}
 */
let touchMode = 'normal';

/**
 * Teclas actualmente retenidas por latch/legato (Set de Element SVG).
 * Solo para interacciones SVG — MIDI externo no las modifica.
 */
const latchedKeys = new Set();

/**
 * Referencia interna a releaseKey (se asigna desde _setupKeyFeedback
 * para que _releaseAllLatched pueda usarla sin estar en la misma closure).
 * @type {((key: Element, fromMIDI?: boolean) => void)|null}
 */
let _releaseKeyFn = null;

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
function _setTouchMode(mode) {
  if (mode === touchMode) return;
  _releaseAllLatched();
  touchMode = mode;
  _saveTouchMode();
}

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
  _setupMIDIKeyListener();
  pulsados.alCambiar(_pintarAjena);
}

/**
 * Dónde se queda el teclado cuando su ventana está cerrada. Llamar antes de initKeyboardWindow.
 * @param {HTMLElement} el
 * @param {{vivo: () => boolean}} o si ahí, ahora, se puede tocar
 */
export function ponerSitioDelTeclado(el, { vivo }) {
  sitio = { el, vivo };
  el.addEventListener('contextmenu', (e) => {
    e.preventDefault();
    const which = _detectKeyboard(e.target);
    // Un dedo que mantiene una nota no está pidiendo el menú: ese, en la madera o en el cuero
    if (which && e.pointerType === 'touch') return;
    _showContextMenu(e.clientX, e.clientY, which);
  });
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
      for (const clave of pulsados.ajenas()) _pintarAjena(clave);
      _setupContextMenu();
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
    state.x = _clamp(e.clientX - offsetX, 0, window.innerWidth - state.width);
    state.y = _clamp(e.clientY - offsetY, 0, window.innerHeight - state.height);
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
  // Se reconstruye cuando cambia el tamaño de la ventana.
  /** @type {{el: Element, left: number, right: number, top: number, bottom: number}[]} */
  let blackKeyRects = [];
  /** @type {{el: Element, left: number, right: number, top: number, bottom: number}[]} */
  let whiteKeyRects = [];

  function rebuildKeyCache() {
    blackKeyRects = [];
    whiteKeyRects = [];
    for (const k of svg.querySelectorAll('.black-key')) {
      const r = k.getBoundingClientRect();
      blackKeyRects.push({ el: k, left: r.left, right: r.right, top: r.top, bottom: r.bottom });
    }
    for (const k of svg.querySelectorAll('.white-key')) {
      const r = k.getBoundingClientRect();
      whiteKeyRects.push({ el: k, left: r.left, right: r.right, top: r.top, bottom: r.bottom });
    }
    // Ordenar por x para poder hacer early-exit
    blackKeyRects.sort((a, b) => a.left - b.left);
    whiteKeyRects.sort((a, b) => a.left - b.left);
  }

  // Construir cache al inicio y en cada resize de la ventana
  rebuildKeyCache();
  const resizeObserver = new ResizeObserver(() => rebuildKeyCache());
  resizeObserver.observe(container);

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

  /** Duración mínima del flash visual de una tecla (ms) */
  const FLASH_DURATION = 20;

  /** @type {Map<Element, number>} tecla → timerId del flash pendiente */
  const flashTimers = new Map();

  /**
   * @param {Element} key — Elemento SVG de la tecla
   * @param {boolean} [fromMIDI=false] — true si la pulsación viene de MIDI externo (no re-emitir el evento)
   */
  function pressKey(key, fromMIDI = false) {
    // Si tenía un timer de release pendiente, cancelarlo (sigue pulsada)
    const prev = flashTimers.get(key);
    if (prev) clearTimeout(prev);
    flashTimers.delete(key);
    key.classList.add('key-pressed');

    // Despachar evento MIDI solo para interacciones locales (mouse/touch), no eco de MIDI externo
    if (!fromMIDI) {
      const info = keyIdToMidiNote(key.id);
      if (info) {
        const keyboardId = info.side === 'upper' ? KEYBOARD_UPPER_ID : KEYBOARD_LOWER_ID;
        document.dispatchEvent(new CustomEvent('synth:keyboardMIDI', {
          detail: {
            keyboardId,
            type: 'noteon',
            note: info.midiNote,
            velocity: 100,
            channel: 0,
            source: 'svg'
          }
        }));
      }
    }
  }

  /**
   * @param {Element} key — Elemento SVG de la tecla
   * @param {boolean} [fromMIDI=false] — true si la liberación viene de MIDI externo
   */
  function releaseKey(key, fromMIDI = false) {
    // No quitar inmediatamente — dejar al menos FLASH_DURATION ms para que
    // el navegador tenga tiempo de renderizar el estado pulsado.
    const existing = flashTimers.get(key);
    if (existing) return; // ya hay un timer pendiente
    const tid = setTimeout(() => {
      key.classList.remove('key-pressed');
      flashTimers.delete(key);
    }, FLASH_DURATION);
    flashTimers.set(key, tid);

    // Despachar evento MIDI solo para interacciones locales
    if (!fromMIDI) {
      const info = keyIdToMidiNote(key.id);
      if (info) {
        const keyboardId = info.side === 'upper' ? KEYBOARD_UPPER_ID : KEYBOARD_LOWER_ID;
        document.dispatchEvent(new CustomEvent('synth:keyboardMIDI', {
          detail: {
            keyboardId,
            type: 'noteoff',
            note: info.midiNote,
            velocity: 0,
            channel: 0,
            source: 'svg'
          }
        }));
      }
    }
  }

  // Exponer releaseKey para que _releaseAllLatched pueda usarla
  _releaseKeyFn = releaseKey;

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
          pressKey(newKey);
          latchedKeys.add(newKey);
        }
      } else if (touchMode === 'legato') {
        // En legato: liberar la tecla anterior latched, pulsar la nueva
        if (prevKey && latchedKeys.has(prevKey)) {
          releaseKey(prevKey);
          latchedKeys.delete(prevKey);
        }
        if (newKey) {
          pressKey(newKey);
          latchedKeys.add(newKey);
        }
      } else {
        // Normal
        if (prevKey) releaseKey(prevKey);
        if (newKey) pressKey(newKey);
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
    // Recachear rects (la ventana, o la vista general, puede haberse movido)
    rebuildKeyCache();
    const key = hitTestKey(e.clientX, e.clientY);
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
        pressKey(key);
        latchedKeys.add(key);
      }
      // Registrar para posible glissando (acumular teclas al arrastrar)
      activePointers.set(e.pointerId, { key, x: e.clientX, y: e.clientY });
      return;
    }

    if (touchMode === 'legato') {
      // Liberar todas las teclas retenidas antes de pulsar la nueva
      for (const k of latchedKeys) {
        releaseKey(k);
      }
      latchedKeys.clear();
      pressKey(key);
      latchedKeys.add(key);
      activePointers.set(e.pointerId, { key, x: e.clientX, y: e.clientY });
      return;
    }

    // Normal
    activePointers.set(e.pointerId, { key, x: e.clientX, y: e.clientY });
    pressKey(key);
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
  document.addEventListener('pointerup', (e) => {
    const info = activePointers.get(e.pointerId);
    if (!info) return;
    // En latch/legato, no liberar al soltar — la tecla queda retenida
    if (touchMode === 'normal' && info.key) {
      releaseKey(info.key);
    }
    activePointers.delete(e.pointerId);
  });

  document.addEventListener('pointercancel', (e) => {
    const info = activePointers.get(e.pointerId);
    if (!info) return;
    if (touchMode === 'normal' && info.key) {
      releaseKey(info.key);
    }
    activePointers.delete(e.pointerId);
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

/**
 * Detecta a qué teclado pertenece un elemento SVG.
 * @param {Element} target
 * @returns {'upper'|'lower'|null}
 */
function _detectKeyboard(target) {
  if (target.closest(UPPER_KB_SELECTOR)) return 'upper';
  if (target.closest(LOWER_KB_SELECTOR)) return 'lower';
  return null;
}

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

function _setupContextMenu() {
  container.addEventListener('contextmenu', (e) => {
    e.preventDefault();
    const which = _detectKeyboard(e.target);
    _showContextMenu(e.clientX, e.clientY, which);
  });
}

/** @type {HTMLDivElement|null} */
let contextMenu = null;

/**
 * @param {number} x
 * @param {number} y
 * @param {'upper'|'lower'|null} keyboardSide - null si clic en housing
 */
function _showContextMenu(x, y, keyboardSide) {
  _hideContextMenu();

  contextMenu = document.createElement('div');
  contextMenu.className = 'keyboard-context-menu';

  // ── MIDI Learn items (si estamos sobre un teclado) ──
  if (keyboardSide && midiAccess.supported) {
    const controlInfo = _keyboardControlInfo(keyboardSide);
    const existingMapping = midiLearnManager.getMappingForControl(controlInfo);

    // "MIDI Learn"
    const learnItem = document.createElement('div');
    learnItem.className = 'keyboard-context-menu__item';
    learnItem.innerHTML = `${ICON_MIDI}<span>${t('contextMenu.midiLearn', 'MIDI Learn')}</span>`;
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
        _setTouchMode(mode.id);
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
    if (rect.right > window.innerWidth) contextMenu.style.left = `${x - rect.width}px`;
    if (rect.bottom > window.innerHeight) contextMenu.style.top = `${y - rect.height}px`;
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
        state.x = _clamp(newX, 0, window.innerWidth - newW);
        state.y = _clamp(newY, 0, window.innerHeight - newH);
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
  if (state.x < 0) state.x = Math.round((window.innerWidth - state.width) / 2);
  if (state.y < 0) state.y = Math.max(0, window.innerHeight - state.height - 40);
}

/** Que quepa en la pantalla, que no es siempre la misma: es la mitad de alto que de ancho. */
function _encajar() {
  if (state.height > window.innerHeight) {
    state.width = Math.max(MIN_WIDTH, Math.floor(window.innerHeight * ASPECT_RATIO));
    state.height = Math.round(state.width / ASPECT_RATIO);
  }
  if (state.x >= 0) state.x = _clamp(state.x, 0, Math.max(0, window.innerWidth - state.width));
  if (state.y >= 0) state.y = _clamp(state.y, 0, Math.max(0, window.innerHeight - state.height));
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

// ─── Feedback visual de teclas vía MIDI externo ─────────────────────────────

/** @type {Map<string, Element>} noteKey → tecla SVG actualmente pulsada por MIDI */
const _midiPressedKeys = new Map();

/**
 * Escucha eventos `synth:keyboardMIDI` despachados por midiLearnManager
 * y baja/sube las teclas correspondientes del SVG.
 * Ignora eventos originados en la propia interacción SVG (source: 'svg').
 */
function _setupMIDIKeyListener() {
  document.addEventListener('synth:keyboardMIDI', (/** @type {CustomEvent} */ e) => {
    // No reaccionar a eventos originados por el propio SVG (evitar doble manipulación)
    if (e.detail.source === 'svg') return;

    const { keyboardId, type, note } = e.detail;
    if (type !== 'noteon' && type !== 'noteoff') return;

    const side = keyboardId === KEYBOARD_UPPER_ID ? 'upper' : 'lower';
    const keyId = midiNoteToKeyId(side, note);
    if (!keyId) return;

    if (!svg) return;
    const keyEl = svg.getElementById(keyId);
    if (!keyEl) return;

    const mapKey = `${side}:${note}`;

    if (type === 'noteon' && e.detail.velocity > 0) {
      keyEl.classList.add('key-pressed');
      _midiPressedKeys.set(mapKey, keyEl);
    } else {
      // noteoff o noteon con velocity 0
      keyEl.classList.remove('key-pressed');
      _midiPressedKeys.delete(mapKey);
    }
  });
}
