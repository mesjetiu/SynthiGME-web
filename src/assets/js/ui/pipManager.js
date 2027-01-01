// Gestor de paneles Picture-in-Picture (PiP)
// Permite extraer paneles del viewport principal para verlos de forma flotante

import { guardarAjuste } from '../utils/almacen.js';
import { createLogger } from '../utils/logger.js';
import { perfMonitor } from '../utils/perfMonitor.js';
import { t, onLocaleChange } from '../i18n/index.js';
import { STORAGE_KEYS } from '../utils/constants.js';
import { showContextMenu, hideContextMenu } from './contextMenuManager.js';
import { pinFromEvent } from './largeMatrix.js';
import { uniquifySvgTree } from './svgInlineLoader.js';
import { hideAllTooltips } from './tooltipManager.js';
import { isPerformanceMode } from '../utils/gpuDetect.js';
import { pulsacionLarga } from '../utils/pulsacionLarga.js';
import { SIN_DESPLAZAR, enConcierto, esMando, calladoEnConcierto } from '../utils/modoConcierto.js';
import { isVistaMueble, inclinacionDePanel } from '../utils/muebleState.js';
import { tamanoDesplegado } from '../utils/muebleGeometry.js';
import { LADO, TODOS_LOS_PANELES, esDeLaRegleta, panelDe } from '../utils/paneles.js';
import { rotularPanel } from './nombrePanel.js';
import { ponerCierre } from './cierre.js';
import { actualizarCabeceras } from './cabecerasMatriz.js';
import { bordeEn, mueveElQueQueda } from '../utils/relevoDeDedo.js';
import { dentroDeLoLibre, zonaLibre } from '../utils/zonaLibre.js';

const log = createLogger('PipManager');

/**
 * @typedef {Object} PipPanelState
 * @property {string} panelId - ID del panel
 * @property {HTMLElement} originalParent - Contenedor original del panel
 * @property {number} originalIndex - Índice original en el DOM
 * @property {HTMLElement} pipContainer - Contenedor PiP creado
 * @property {number} x - Posición X del PiP
 * @property {number} y - Posición Y del PiP
 * @property {number} width - Ancho del PiP
 * @property {number} height - Alto del PiP
 * @property {number} scale - Zoom del panel dentro del PiP
 */

/** Mapa de paneles actualmente en modo PiP */
const activePips = new Map();

/** Última geometría/zoom recordada de cada panel detached durante la sesión actual */
const rememberedPipConfigs = new Map();

/** Contenedor de todos los PiPs */
let pipLayer = null;

/** Flag para evitar guardar estado durante la restauración */
let _isRestoring = false;

/** Z-index base para PiPs (por encima del viewport pero debajo de modales) */
const PIP_Z_INDEX_BASE = 1200;

/**
 * Marco de las PiP (module_research/mueble/estudio.md, «Las PiP con marco»):
 * costados de madera y canal negro, con el título arriba. Va por fuera de la
 * caja de la PiP, así que no cambia ninguna de las cuentas de tamaño y zoom.
 */
const PIP_MARCO = Object.freeze({ izq: 28, der: 28, arriba: 44, abajo: 18 });

/** Perspectiva con la que un panel del pupitre se levanta al desplegarse (× ancho de la PiP) */
const PIP_PERSPECTIVA_LEVANTAR = 1.6;

/** Zoom máximo con que se despliega un panel desde el mueble (en pantallas grandes) */
const MAX_SCALE_DESPLEGADO = 1.4;

/** Dimensiones mínimas del PiP */
const MIN_PIP_SIZE = 150;
/** Lo mismo de ancho para los de la regleta, que son anchos y bajos: el alto, el que les toque. */
const MIN_PIP_ANCHO_REGLETA = 300;

/** Lo más pequeña que puede ser la ventana de un panel, con su forma. */
function minimoDe(panelId) {
  const p = panelDe(panelId);
  if (!esDeLaRegleta(panelId)) return { ancho: MIN_PIP_SIZE, alto: MIN_PIP_SIZE };
  return { ancho: MIN_PIP_ANCHO_REGLETA, alto: Math.round(MIN_PIP_ANCHO_REGLETA * p.alto / p.ancho) };
}
// MAX_PIP_SIZE es dinámico: se calcula según el tamaño de la ventana

/** Parte mínima visible de una PiP fuera del canvas principal */
const PIP_MIN_VISIBLE_RATIO = 0.2;
const PIP_MIN_VISIBLE_PX = 120;

/** Tamaño de cabecera del PiP: modo sin marco, sin barra visible */
const PIP_HEADER_HEIGHT = 0;

/** Espacio extra del contenedor PiP por bordes CSS en modo sin marco */
const PIP_BORDER_SIZE = 0;

/** Sensibilidad y suavizado del zoom con rueda/touchpad sobre PiP */
const PIP_WHEEL_ZOOM_SENSITIVITY = 0.0014;
const PIP_WHEEL_ZOOM_SMOOTHING = 0.28;

/** Factores discretos de zoom PiP para atajos y acciones programáticas */
const PIP_ZOOM_STEP_IN_FACTOR = 1.18;
const PIP_ZOOM_STEP_OUT_FACTOR = 1.32;

/** Factor de pan aplicado a deltas de rueda/touchpad normalizados a píxeles CSS */
const PIP_WHEEL_PAN_FACTOR = 1;

/** Ajuste fino para que el drag con dos dedos se sienta como un drag normal del ratón */
const PIP_TOUCHPAD_MOVE_FACTOR = 0.22;

/** Debounce para persistir estado PiP tras interacciones continuas */
const PIP_SAVE_DEBOUNCE_MS = 180;

/** Duración/easing de la animación al extraer/devolver un panel entre canvas y PiP */
const PIP_TRANSITION_DURATION_MS = 380;
const PIP_TRANSITION_EASING = (t) => 1 - ((1 - t) ** 4);

/** Velocidad del paneo por teclado sobre PiPs (en anchos/altos por segundo) */
const PIP_KEYBOARD_PAN_BASE_SPEED = 0.55;
const PIP_KEYBOARD_PAN_MAX_SPEED = 1.8;
const PIP_KEYBOARD_PAN_ACCELERATION_MS = 520;
const PIP_KEYBOARD_PAN_FRAME_MS = 1000 / 60;

/** Velocidad del zoom por teclado sobre PiPs (factor exponencial por segundo) */
const PIP_KEYBOARD_ZOOM_BASE_RATE = 1.35;
const PIP_KEYBOARD_ZOOM_MAX_RATE = 4.2;
const PIP_KEYBOARD_ZOOM_ACCELERATION_MS = 520;

/** Tiempo sin interacción antes de restaurar el panel vivo en PiP */
const PIP_PREVIEW_IDLE_MS = 220;

/** Delay antes de activar rasterización nítida en PiP tras quedar idle */
const PIP_RASTERIZE_DELAY_MS = 200;

/** En táctil se prioriza fluidez y se espera más antes de afilar la vista */
const PIP_TOUCH_RASTERIZE_DELAY_MS = 420;

/** Límite de zoom nítido seguro para PiP */
const PIP_MAX_SHARP_ZOOM = 3;

/** Escala mínima a partir de la que merece la pena re-rasterizar */
const PIP_MIN_SHARP_SCALE = 1.05;

/** En tablet solo merece la pena afilar cuando el zoom ya es claramente alto */
const PIP_TOUCH_MIN_SHARP_SCALE = 1.45;

/** Máxima dimensión de raster seguro para el compositor */
const PIP_MAX_RASTER_DIMENSION = 16384;

/** Máx frames difiriendo el commit nítido si sigue entrando input */
const PIP_MAX_SHARP_DEFER_FRAMES = 10;

/** Debounce antes de refrescar el snapshot visual del preview PiP */
const PIP_PREVIEW_REFRESH_DEBOUNCE_MS = 120;

/** Timeout máximo para tareas idle de prewarm/refresco del preview PiP */
const PIP_PREVIEW_IDLE_TIMEOUT_MS = 800;

/** Límites de zoom */
const MIN_SCALE_ABSOLUTE = 0.1; // Mínimo absoluto de seguridad
const MAX_SCALE = 3.0;

/** Protección anti-zoom accidental en pinch */
const PIP_MIN_PINCH_DIST = 48;   // Distancia mínima para amortiguar, sin crear mesetas
const PIP_MAX_ZOOM_DELTA = 0.12; // Cambio máximo de zoom por frame
const PIP_PINCH_EPSILON = 0.002; // Cambio mínimo para aplicar zoom

let _pipStateSaveTimer = null;
const pipPreviewRefreshTimers = new Map();
const pipPreviewIdleJobs = new Map();
const pipTransitionJobs = new Map();
let pipSharpRasterizeEnabled = localStorage.getItem(STORAGE_KEYS.SHARP_RASTERIZE_ENABLED) === 'true';
let activeWheelGesturePanelId = null;
let activeWheelGestureTimer = null;
const pipKeyboardPanState = {
  panelId: null,
  dirX: 0,
  dirY: 0,
  rafId: null,
  lastTs: 0,
  startedAt: 0
};
const pipKeyboardZoomState = {
  panelId: null,
  direction: null,
  rafId: null,
  lastTs: 0,
  startedAt: 0
};

const PIP_PREVIEW_REMOVE_SELECTORS = [
  '.knob-label',
  '.knob-value',
  '.synth-toggle__label',
  '.rotary-switch__label',
  '.matrix-container',
  '.pin-btn',
  '.pip-detach-btn',
  '.knob-tooltip',
  '.tooltip',
  '.joystick-pad',
  '.panel7-joystick-pad',
  '.joystick-handle',
  '.note-editor-toolbar',
  '.scope-screen',
  '.oscilloscope',
  'canvas',
  'video',
  'iframe',
  '[contenteditable="true"]',
  '[id="vd-counter"]'
].join(', ');

const PIP_PREVIEW_SNAPSHOT_SELECTORS = [
  '.knob-wrapper',
  '.synth-toggle',
  '.rotary-switch',
  '.gould-button',
  '.gould-slider',
  '.output-channel__slider-wrap',
  '.output-channel__switch-wrap'
].join(', ');

function prefersReducedMotion() {
  try {
    return Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches);
  } catch (_) {
    return false;
  }
}

function normalizeRect(rect) {
  if (!rect) return null;
  const width = Number(rect.width ?? (rect.right - rect.left));
  const height = Number(rect.height ?? (rect.bottom - rect.top));
  const left = Number(rect.left);
  const top = Number(rect.top);

  if (![width, height, left, top].every(Number.isFinite)) return null;
  if (width < 1 || height < 1) return null;

  return { left, top, width, height };
}

function getElementRect(element) {
  if (!(element instanceof Element)) return null;
  return normalizeRect(element.getBoundingClientRect());
}

function resetDetachedPanelPresentation(panelEl) {
  if (!panelEl?.style) return;
  panelEl.style.zoom = '';
  panelEl.style.transform = '';
  panelEl.style.transformOrigin = '';
  // Limpiar dimensiones fijas que openPip asignó (naturalW/naturalH)
  // para que el panel vuelva a usar el sizing de CSS.
  panelEl.style.width = '';
  panelEl.style.height = '';
}

function applyPipTransitionRect(state, rect) {
  if (!state?.pipContainer || !rect) return;

  state.x = rect.left;
  state.y = rect.top;
  state.width = rect.width;
  state.height = rect.height;
  state.pipContainer.style.left = `${rect.left}px`;
  state.pipContainer.style.top = `${rect.top}px`;
  state.pipContainer.style.width = `${rect.width}px`;
  state.pipContainer.style.height = `${rect.height}px`;
  refreshPipViewportMetrics(state);
}

function cancelPipTransition(panelId) {
  const job = pipTransitionJobs.get(panelId);
  if (!job) return;

  pipTransitionJobs.delete(panelId);
  try {
    job.animation?.cancel?.();
  } catch (_) {
    // ignore
  }
  job.cleanup?.();
}

function runPipTransition(panelId, {
  state,
  fromRect,
  toRect,
  mode = 'enter',
  tilt = 0,
  onFinish = null
} = {}) {
  cancelPipTransition(panelId);

  const finish = () => {
    state?.pipContainer?.classList?.remove?.('pip-container--animating');
    if (state?.pipContainer?.style) {
      state.pipContainer.style.pointerEvents = state.transitionPointerEvents || '';
      state.pipContainer.style.transform = '';
      state.pipContainer.style.transformOrigin = '';
    }
    if (state) {
      state.isTransitioning = false;
      state.transitionPointerEvents = null;
    }
    onFinish?.();
  };

  const startRect = normalizeRect(fromRect);
  const endRect = normalizeRect(toRect);
  if (_isRestoring || prefersReducedMotion() || !state?.pipContainer || !startRect || !endRect) {
    finish();
    return;
  }

  const baseRect = mode === 'exit' ? startRect : endRect;

  // Panel del pupitre: sale tumbado desde su sitio y se levanta (o vuelve a
  // tumbarse al guardarlo), como en la maqueta del mueble. Origen en el centro.
  if (tilt) {
    const slotRect = mode === 'exit' ? endRect : startRect;
    const dx = (slotRect.left + slotRect.width / 2) - (baseRect.left + baseRect.width / 2);
    const dy = (slotRect.top + slotRect.height / 2) - (baseRect.top + baseRect.height / 2);
    const slotScale = slotRect.width / Math.max(1, baseRect.width);
    const persp = Math.round(baseRect.width * PIP_PERSPECTIVA_LEVANTAR);
    state.isTransitioning = true;
    state.transitionPointerEvents = state.pipContainer.style.pointerEvents;
    state.pipContainer.style.pointerEvents = 'none';
    state.pipContainer.classList.add('pip-container--animating');
    applyPipTransitionRect(state, baseRect);
    state.pipContainer.style.transformOrigin = '50% 50%';
    let rafIdTilt = 0;
    let t0 = 0;
    const jobTilt = {
      cleanup: () => {
        if (rafIdTilt) cancelAnimationFrame(rafIdTilt);
        finish();
      }
    };
    pipTransitionJobs.set(panelId, jobTilt);
    const pintar = (w) => {
      // w: cuánto está aún (o ya) en el sitio del mueble, de 0 a 1
      const sc = 1 + (slotScale - 1) * w;
      state.pipContainer.style.transform =
        `translate3d(${dx * w}px, ${dy * w}px, 0) perspective(${persp}px) rotateX(${tilt * w}deg) scale(${sc})`;
    };
    pintar(mode === 'exit' ? 0 : 1);
    const stepTilt = (now) => {
      if (pipTransitionJobs.get(panelId) !== jobTilt) return;
      if (!t0) t0 = now;
      const raw = Math.min(1, (now - t0) / PIP_TRANSITION_DURATION_MS);
      const eased = PIP_TRANSITION_EASING(raw);
      pintar(mode === 'exit' ? eased : 1 - eased);
      if (raw >= 1) {
        state.pipContainer.style.transform = '';
        pipTransitionJobs.delete(panelId);
        finish();
        return;
      }
      rafIdTilt = requestAnimationFrame(stepTilt);
    };
    rafIdTilt = requestAnimationFrame(stepTilt);
    return;
  }

  const startTranslateX = mode === 'exit' ? 0 : startRect.left - endRect.left;
  const startTranslateY = mode === 'exit' ? 0 : startRect.top - endRect.top;
  const endTranslateX = mode === 'exit' ? endRect.left - startRect.left : 0;
  const endTranslateY = mode === 'exit' ? endRect.top - startRect.top : 0;
  const startScaleX = mode === 'exit' ? 1 : startRect.width / Math.max(1, endRect.width);
  const startScaleY = mode === 'exit' ? 1 : startRect.height / Math.max(1, endRect.height);
  const endScaleX = mode === 'exit' ? endRect.width / Math.max(1, startRect.width) : 1;
  const endScaleY = mode === 'exit' ? endRect.height / Math.max(1, startRect.height) : 1;

  if (![startScaleX, startScaleY, endScaleX, endScaleY].every(Number.isFinite)) {
    finish();
    return;
  }

  state.isTransitioning = true;
  state.transitionPointerEvents = state.pipContainer.style.pointerEvents;
  state.pipContainer.style.pointerEvents = 'none';
  state.pipContainer.classList.add('pip-container--animating');
  applyPipTransitionRect(state, baseRect);
  state.pipContainer.style.transformOrigin = 'top left';

  let rafId = 0;
  let startTime = 0;
  const job = {
    cleanup: () => {
      if (rafId) cancelAnimationFrame(rafId);
      finish();
    }
  };
  pipTransitionJobs.set(panelId, job);

  const step = (now) => {
    if (pipTransitionJobs.get(panelId) !== job) return;

    if (!startTime) startTime = now;
    const rawProgress = Math.min(1, (now - startTime) / PIP_TRANSITION_DURATION_MS);
    const eased = PIP_TRANSITION_EASING(rawProgress);

    const translateX = startTranslateX + ((endTranslateX - startTranslateX) * eased);
    const translateY = startTranslateY + ((endTranslateY - startTranslateY) * eased);
    const scaleX = startScaleX + ((endScaleX - startScaleX) * eased);
    const scaleY = startScaleY + ((endScaleY - startScaleY) * eased);
    state.pipContainer.style.transform = `translate3d(${translateX}px, ${translateY}px, 0) scale(${scaleX}, ${scaleY})`;

    if (rawProgress >= 1) {
      state.pipContainer.style.transform = '';
      pipTransitionJobs.delete(panelId);
      finish();
      return;
    }

    rafId = requestAnimationFrame(step);
  };

  rafId = requestAnimationFrame(step);
}

function ensurePipLockFlags(state) {
  if (!state) return null;
  if (typeof state.panLocked !== 'boolean') state.panLocked = Boolean(state.locked);
  if (typeof state.zoomLocked !== 'boolean') state.zoomLocked = Boolean(state.locked);
  state.locked = Boolean(state.panLocked && state.zoomLocked);
  return state;
}

function isPipPanLocked(state) {
  return Boolean(ensurePipLockFlags(state)?.panLocked);
}

function isPipZoomLocked(state) {
  return Boolean(ensurePipLockFlags(state)?.zoomLocked);
}

function isPipFullyLocked(state) {
  return Boolean(ensurePipLockFlags(state)?.locked);
}

function isPipAnyLocked(state) {
  const normalized = ensurePipLockFlags(state);
  return Boolean(normalized && (normalized.panLocked || normalized.zoomLocked));
}

function buildRememberedPipConfig(panelId, source) {
  if (!source) return null;
  const normalized = ensurePipLockFlags({ ...source });
  const width = Number(normalized.width);
  const height = Number(normalized.height);
  const scale = Number(normalized.scale);
  const x = Number(normalized.x);
  const y = Number(normalized.y);
  return {
    panelId,
    x: Number.isFinite(x) ? x : undefined,
    y: Number.isFinite(y) ? y : undefined,
    width: Number.isFinite(width) ? width : undefined,
    height: Number.isFinite(height) ? height : undefined,
    scale: Number.isFinite(scale) ? scale : undefined,
    locked: Boolean(normalized.locked),
    panLocked: Boolean(normalized.panLocked),
    zoomLocked: Boolean(normalized.zoomLocked),
    isMaximized: Boolean(normalized.isMaximized),
    defaultWidth: Number.isFinite(Number(normalized.defaultWidth)) ? Number(normalized.defaultWidth) : undefined,
    defaultHeight: Number.isFinite(Number(normalized.defaultHeight)) ? Number(normalized.defaultHeight) : undefined
  };
}

function rememberPipConfig(panelId, source) {
  const config = buildRememberedPipConfig(panelId, source);
  if (!config) return null;
  rememberedPipConfigs.set(panelId, config);
  return config;
}

function getRememberedPipConfig(panelId) {
  const config = rememberedPipConfigs.get(panelId);
  return config ? { ...config } : null;
}

function dispatchPipFocusChange(panelId = focusedPipId) {
  window.dispatchEvent(new CustomEvent('pip:focuschange', {
    detail: { panelId: panelId || null }
  }));
}

function dispatchPipLockChange(panelId, state) {
  const normalized = ensurePipLockFlags(state);
  window.dispatchEvent(new CustomEvent('pip:lockchange', {
    detail: {
      panelId,
      panLocked: isPipPanLocked(normalized),
      zoomLocked: isPipZoomLocked(normalized),
      locked: isPipFullyLocked(normalized)
    }
  }));
}

function updatePipLockUi(state, lockBtn = null) {
  const normalized = ensurePipLockFlags(state);
  if (!normalized) return;
  normalized.pipContainer?.classList.toggle('pip-container--locked', isPipAnyLocked(normalized));
  normalized.pipContainer?.classList.toggle(SIN_DESPLAZAR, Boolean(isPipPanLocked(normalized)));
  const button = lockBtn || normalized.pipContainer?.querySelector('.pip-lock');
  if (!button) return;
  const label = isPipFullyLocked(normalized)
    ? t('pip.unlock', 'Desbloquear')
    : t('pip.lock', 'Bloquear');
  button.setAttribute('aria-label', label);
  button.setAttribute('data-tooltip', label);
}

function setPipPanLocked(panelId, enabled, { save = true, dispatch = true } = {}) {
  const state = ensurePipLockFlags(activePips.get(panelId));
  if (!state) return false;
  const nextValue = Boolean(enabled);
  if (state.panLocked === nextValue) return false;
  state.panLocked = nextValue;
  ensurePipLockFlags(state);
  updatePipLockUi(state);
  rememberPipConfig(panelId, state);
  if (save) savePipState();
  if (dispatch) dispatchPipLockChange(panelId, state);
  return true;
}

function setPipZoomLocked(panelId, enabled, { save = true, dispatch = true } = {}) {
  const state = ensurePipLockFlags(activePips.get(panelId));
  if (!state) return false;
  const nextValue = Boolean(enabled);
  if (state.zoomLocked === nextValue) return false;
  state.zoomLocked = nextValue;
  ensurePipLockFlags(state);
  updatePipLockUi(state);
  rememberPipConfig(panelId, state);
  if (save) savePipState();
  if (dispatch) dispatchPipLockChange(panelId, state);
  return true;
}

function setPipLock(panelId, enabled, { save = true, dispatch = true } = {}) {
  const state = ensurePipLockFlags(activePips.get(panelId));
  if (!state) return false;
  const nextValue = Boolean(enabled);
  if (state.panLocked === nextValue && state.zoomLocked === nextValue) return false;
  state.panLocked = nextValue;
  state.zoomLocked = nextValue;
  ensurePipLockFlags(state);
  updatePipLockUi(state);
  rememberPipConfig(panelId, state);
  if (save) savePipState();
  if (dispatch) dispatchPipLockChange(panelId, state);
  return true;
}

function focusTopmostPip() {
  if (activePips.size === 0) {
    focusedPipId = null;
    window.__synthFocusedPip = null;
    dispatchPipFocusChange(null);
    return false;
  }

  let topmostPanelId = null;
  let topmostZIndex = -Infinity;
  for (const [panelId, state] of activePips.entries()) {
    if (state?.isClosing) continue;
    const zIndex = parseInt(state.pipContainer.style.zIndex, 10) || PIP_Z_INDEX_BASE;
    if (zIndex >= topmostZIndex) {
      topmostZIndex = zIndex;
      topmostPanelId = panelId;
    }
  }

  if (!topmostPanelId) return false;
  return focusPip(topmostPanelId);
}

function isPipTouchOptimizedMode() {
  return Boolean(window.matchMedia?.('(pointer: coarse)')?.matches);
}

function shouldUseTouchSharpRasterize(state) {
  if (!isPipTouchOptimizedMode()) return true;
  return (state?.scale || 1) >= PIP_TOUCH_MIN_SHARP_SCALE;
}

function runWhenBrowserIdle(callback, timeout = PIP_PREVIEW_IDLE_TIMEOUT_MS) {
  if (typeof window.requestIdleCallback === 'function') {
    return window.requestIdleCallback(callback, { timeout });
  }
  return window.setTimeout(() => callback({ didTimeout: true, timeRemaining: () => 0 }), 32);
}

function cancelBrowserIdleJob(id) {
  if (!id) return;
  if (typeof window.cancelIdleCallback === 'function') {
    window.cancelIdleCallback(id);
    return;
  }
  clearTimeout(id);
}

function clearScheduledPipPreviewRefresh(panelId) {
  const timerId = pipPreviewRefreshTimers.get(panelId);
  if (timerId) {
    clearTimeout(timerId);
    pipPreviewRefreshTimers.delete(panelId);
  }

  const idleJobId = pipPreviewIdleJobs.get(panelId);
  if (idleJobId) {
    cancelBrowserIdleJob(idleJobId);
    pipPreviewIdleJobs.delete(panelId);
  }
}

function ensurePipPreviewLayer(panelEl) {
  if (!panelEl) return null;

  let previewEl = panelEl.querySelector(':scope > .pip-panel-preview');
  if (previewEl) return previewEl;

  previewEl = document.createElement('div');
  previewEl.className = 'pip-panel-preview';
  previewEl.setAttribute('aria-hidden', 'true');

  const inlineBg = panelEl.querySelector(':scope > .panel-inline-bg');
  if (inlineBg?.nextSibling) {
    panelEl.insertBefore(previewEl, inlineBg.nextSibling);
  } else if (inlineBg) {
    panelEl.appendChild(previewEl);
  } else {
    panelEl.insertBefore(previewEl, panelEl.firstChild);
  }

  return previewEl;
}

function sanitizePipPreviewTree(root) {
  if (!root) return;

  root.querySelectorAll(PIP_PREVIEW_REMOVE_SELECTORS).forEach(el => el.remove());

  const walker = document.createTreeWalker(root, NodeFilter.SHOW_ELEMENT);
  let current = root;

  while (current) {
    if (current.namespaceURI === 'http://www.w3.org/1999/xhtml') {
      current.removeAttribute('id');
      current.removeAttribute('for');
      current.removeAttribute('aria-labelledby');
      current.removeAttribute('aria-describedby');
      current.removeAttribute('tabindex');
      current.removeAttribute('contenteditable');
      current.removeAttribute('data-tooltip');
      current.removeAttribute('title');
      current.classList?.remove('is-tooltip-active', 'tooltip-visible', 'glow-flash', 'glow-flash-pin', 'destello-aparte');
      if (typeof current.style?.removeProperty === 'function') {
        current.style.removeProperty('cursor');
      }
    }

    if (current instanceof HTMLButtonElement || current instanceof HTMLInputElement || current instanceof HTMLSelectElement || current instanceof HTMLTextAreaElement) {
      current.disabled = true;
    }

    current = walker.nextNode();
  }
}

function destroyPipPreviewLayer(panelId) {
  const panelEl = document.getElementById(panelId);
  const previewEl = panelEl?.querySelector(':scope > .pip-panel-preview');
  previewEl?.remove();
}

function rebuildPipPreviewLayer(panelId, idleDeadline = null) {
  if (isPerformanceMode()) return false;
  const panelEl = document.getElementById(panelId);
  if (!panelEl) return false;

  const previewEl = ensurePipPreviewLayer(panelEl);
  if (!previewEl) return false;

  const state = activePips.get(panelId);
  const panelScale = state?.scale || 1;
  const invPanelScale = panelScale > 0 ? 1 / panelScale : 1;

  // ── Fase de lectura ──
  // Comprobar deadline ANTES de forzar layout con getBoundingClientRect.
  // Si queda poco presupuesto, reprogramar para el siguiente idle.
  const HAS_DEADLINE = idleDeadline && typeof idleDeadline.timeRemaining === 'function';
  if (HAS_DEADLINE && idleDeadline.timeRemaining() < 8) {
    schedulePipPreviewRefresh(panelId);
    return false;
  }

  const panelRect = panelEl.getBoundingClientRect();
  const controls = panelEl.querySelectorAll(PIP_PREVIEW_SNAPSHOT_SELECTORS);

  // Batch de lecturas: leer todos los rects de golpe antes de mutar DOM.
  // Así el browser solo hace un reflow en vez de uno por control.
  const rects = [];
  for (const control of controls) {
    if (control.closest('.pip-panel-preview')) continue;
    if (control.closest('.matrix-container')) continue;
    rects.push({ control, rect: control.getBoundingClientRect() });
  }

  // Fase de escritura: clonar y construir fragment sin leer layout.
  const fragment = document.createDocumentFragment();
  for (const { control, rect } of rects) {
    if (rect.width <= 0 || rect.height <= 0) continue;

    // Comprobar si debemos ceder al browser (idle deadline agotado)
    if (HAS_DEADLINE && idleDeadline.timeRemaining() < 2) {
      // Reprogramar el trabajo restante para el próximo idle
      schedulePipPreviewRefresh(panelId);
      return false;
    }

    const item = document.createElement('div');
    item.className = 'pip-panel-preview__item';
    item.style.left = `${(rect.left - panelRect.left) * invPanelScale}px`;
    item.style.top = `${(rect.top - panelRect.top) * invPanelScale}px`;
    item.style.width = `${rect.width * invPanelScale}px`;
    item.style.height = `${rect.height * invPanelScale}px`;

    const clone = control.cloneNode(true);
    sanitizePipPreviewTree(clone);
    uniquifySvgTree(clone);
    item.appendChild(clone);
    fragment.appendChild(item);
  }

  previewEl.replaceChildren(fragment);

  if (state) {
    state.previewReady = true;
    state.previewDirty = false;
  }

  return true;
}

function schedulePipPreviewRefresh(panelId, { immediate = false } = {}) {
  clearScheduledPipPreviewRefresh(panelId);

  if (isPipTouchOptimizedMode()) {
    const state = activePips.get(panelId);
    if (state) {
      state.previewReady = false;
      state.previewDirty = true;
    }
    return;
  }

  const run = (deadline) => {
    pipPreviewIdleJobs.delete(panelId);
    rebuildPipPreviewLayer(panelId, deadline);
  };

  if (immediate) {
    run();
    return;
  }

  const timerId = setTimeout(() => {
    pipPreviewRefreshTimers.delete(panelId);
    // Esperar al menos un frame de pintura antes de leer layout.
    // requestIdleCallback puede dispararse al final del mismo frame
    // antes de que el browser haya calculado layout, provocando un
    // forced reflow costoso en paneles con muchos controles (P3, P7).
    requestAnimationFrame(() => {
      const idleJobId = runWhenBrowserIdle(run);
      pipPreviewIdleJobs.set(panelId, idleJobId);
    });
  }, PIP_PREVIEW_REFRESH_DEBOUNCE_MS);

  pipPreviewRefreshTimers.set(panelId, timerId);
}

function flushPendingPipDrag(panelId) {
  const state = activePips.get(panelId);
  if (!state) return;

  state.pendingDragRaf = null;

  if (state.pendingDragX == null || state.pendingDragY == null) return;

  state.pipContainer.style.transform = `translate3d(${state.pendingDragX - dragStartPosition.x}px, ${state.pendingDragY - dragStartPosition.y}px, 0)`;
}

function schedulePendingPipDrag(panelId) {
  const state = activePips.get(panelId);
  if (!state || state.pendingDragRaf) return;
  state.pendingDragRaf = requestAnimationFrame(() => flushPendingPipDrag(panelId));
}

/**
 * El preview visual del pinch se aplica directamente en touchmove
 * (style.transform es compositor-only, sin latencia de RAF).
 * schedulePendingPinchZoom ya no programa nada — solo se mantiene
 * por compatibilidad con cancelPendingPipInteraction.
 * El resize real se commitea en touchend via commitPendingPinchZoom.
 */
function schedulePendingPinchZoom(_panelId) {
  // No-op: el transform se aplica directamente en touchmove
}

function flushPendingPinchZoom(_panelId) {
  // No-op: solo se usa commitPendingPinchZoom en touchend
}

/**
 * Commitea el pinch-zoom acumulado: redimensiona el contenedor PiP
 * exactamente como lo hace el resize por handle/esquina.
 * Se llama solo en touchend.
 */
function commitPendingPinchZoom(panelId) {
  const state = activePips.get(panelId);
  if (!state) return;

  if (state.pendingPinchRaf) {
    cancelAnimationFrame(state.pendingPinchRaf);
    state.pendingPinchRaf = null;
  }

  const vs = state.pinchPreviewScale || 1;
  const ox = state.pinchPreviewOriginX || 0;
  const oy = state.pinchPreviewOriginY || 0;
  const tx = state.pinchPreviewTx || 0;
  const ty = state.pinchPreviewTy || 0;

  // Reset acumuladores
  state.pendingPinchFactor = 1;
  state.pendingPinchClientX = null;
  state.pendingPinchClientY = null;
  state.pendingPinchPanDx = 0;
  state.pendingPinchPanDy = 0;
  state.pinchPreviewScale = 1;
  state.pinchPreviewTx = 0;
  state.pinchPreviewTy = 0;
  state.pinchPreviewOriginX = null;
  state.pinchPreviewOriginY = null;

  // Quitar el transform de preview
  state.pipContainer.style.transform = '';
  state.pipContainer.style.transformOrigin = '';

  if (Math.abs(vs - 1) <= PIP_PINCH_EPSILON && Math.abs(tx) < 0.5 && Math.abs(ty) < 0.5) {
    return; // Sin cambio significativo
  }

  const { panelWidth, panelHeight } = ensurePanelMetrics(state);

  // ── Todo zoom = resize del contenedor ──
  // El panel siempre llena la ventana PiP completamente.
  // La escala se deriva del tamaño del contenedor: scale = width / panelWidth.
  // panelEl tiene width/height fijos → redimensionar el contenedor NO provoca
  // re-layout del SVG (~17k nodos). transform:scale() es compositor-only.
  const ar = state.width / state.height;
  let newW = state.width * vs;
  let newH = state.height * vs;

  // Clamp mínimo
  const minimo = minimoDe(panelId);
  if (newW < minimo.ancho) { newW = minimo.ancho; newH = newW / ar; }
  if (newH < minimo.alto) { newH = minimo.alto; newW = newH * ar; }

  // Escala derivada del contenedor, clampeada
  let newScale = Math.max(newW / panelWidth, newH / panelHeight);
  const minScale = getMinScale(panelId);
  newScale = Math.max(minScale, Math.min(MAX_SCALE, newScale));

  // Si la escala fue clampeada, ajustar contenedor para ser coherente
  newW = panelWidth * newScale;
  newH = panelHeight * newScale;
  const actualFactor = newW / state.width;

  // Posición: el punto de pellizco queda en la misma posición de pantalla
  const visualX = state.x + ox * (1 - actualFactor) + tx;
  const visualY = state.y + oy * (1 - actualFactor) + ty;
  const clampedPosition = clampPipPosition(visualX, visualY, newW, newH);

  state.width = newW;
  state.height = newH;
  state.x = clampedPosition.x;
  state.y = clampedPosition.y;
  state.pipContainer.style.width = `${newW}px`;
  state.pipContainer.style.height = `${newH}px`;
  state.pipContainer.style.left = `${state.x}px`;
  state.pipContainer.style.top = `${state.y}px`;

  updatePipScale(panelId, newScale, false);
  refreshPipViewportMetrics(state);
  schedulePipStateSave();
}

function finalizePendingPipDrag(state, { deactivatePreview = true } = {}) {
  if (!state) return false;

  const finalX = state.pendingDragX ?? state.x;
  const finalY = state.pendingDragY ?? state.y;

  if (state.pendingDragRaf) {
    cancelAnimationFrame(state.pendingDragRaf);
    state.pendingDragRaf = null;
  }

  state.x = finalX;
  state.y = finalY;
  state.pipContainer.style.left = `${finalX}px`;
  state.pipContainer.style.top = `${finalY}px`;
  state.pipContainer.style.transform = '';
  state.pendingDragX = null;
  state.pendingDragY = null;

  if (deactivatePreview) {
    setPipPreviewMode(state.panelId, false);
  }

  return true;
}

function dismissPipTransientUi() {
  hidePipTooltip();
  hideAllTooltips();
  document.dispatchEvent(new Event('synth:dismissTooltips'));
}

/**
 * Calcula las dimensiones iniciales del PiP para que el panel se vea
 * como en el canvas principal a zoom mínimo, y con su forma.
 * @param {string} panelId
 * @returns {{width: number, height: number, scale: number}}
 */
function getInitialPipDimensions(panelId) {
  // La del encaje, no la mínima: en la vista de mueble se puede alejar más, hasta ver el pie
  const nav = window.__synthNavState;
  const mainMinScale = nav?.escalaDeAjuste?.() || nav?.getMinScale?.() || 0.4;
  const { ancho, alto } = panelDe(panelId) || { ancho: LADO, alto: LADO };
  const forma = alto / ancho;

  // Acotar: al menos su mínimo, como máximo 50% de la pantalla
  const maxDim = Math.min(window.innerWidth * 0.5, (window.innerHeight - PIP_HEADER_HEIGHT) * 0.5 / forma);
  const contentWidth = Math.max(minimoDe(panelId).ancho, Math.min(maxDim, Math.round(ancho * mainMinScale)));

  return {
    width: contentWidth + PIP_BORDER_SIZE,
    height: contentWidth * forma + PIP_HEADER_HEIGHT + PIP_BORDER_SIZE,
    scale: contentWidth / ancho
  };
}

function ensurePanelMetrics(state) {
  if (!state) {
    return { panelWidth: 760, panelHeight: 760 };
  }

  // Usar valores cacheados si ya se midieron (evita layout flush por offsetWidth)
  if (state.panelWidth > 0 && state.panelHeight > 0) {
    return { panelWidth: state.panelWidth, panelHeight: state.panelHeight };
  }

  const panelEl = state.panelEl || document.getElementById(state.panelId);
  if (panelEl) {
    state.panelEl = panelEl;
    state.panelWidth = panelEl.offsetWidth || 760;
    state.panelHeight = panelEl.offsetHeight || 760;
  }

  return {
    panelWidth: state.panelWidth || 760,
    panelHeight: state.panelHeight || 760
  };
}

function refreshPipViewportMetrics(state) {
  if (!state) {
    return { viewportWidth: 0, viewportHeight: 0 };
  }

  // Calcular desde state.width/height en vez de leer clientWidth/clientHeight.
  // Leer el DOM forzaría un reflow si se acaba de escribir algún estilo.
  // Como PIP_BORDER_SIZE=0 y PIP_HEADER_HEIGHT=0 (frameless), el viewport
  // cubre el 100% del contenedor: state.width/height ya es el valor correcto.
  state.viewportWidth = state.width - PIP_BORDER_SIZE;
  state.viewportHeight = state.height - PIP_HEADER_HEIGHT - PIP_BORDER_SIZE;

  // Cachear referencias DOM si aún no están
  if (!state.viewportEl) {
    state.viewportEl = state.pipContainer?.querySelector('.pip-viewport');
  }
  if (!state.viewportInnerEl) {
    state.viewportInnerEl = state.pipContainer?.querySelector('.pip-viewport-inner');
  }

  return {
    viewportWidth: state.viewportWidth,
    viewportHeight: state.viewportHeight
  };
}

function clampPipPosition(x, y, width, height) {
  const minVisibleX = Math.min(PIP_MIN_VISIBLE_PX, Math.max(1, width * PIP_MIN_VISIBLE_RATIO));
  const minVisibleY = Math.min(PIP_MIN_VISIBLE_PX, Math.max(1, height * PIP_MIN_VISIBLE_RATIO));

  const minX = minVisibleX - width;
  const maxX = window.innerWidth - minVisibleX;
  const minY = minVisibleY - height;
  const maxY = window.innerHeight - minVisibleY;

  return {
    x: Math.max(minX, Math.min(maxX, x)),
    y: Math.max(minY, Math.min(maxY, y))
  };
}

function startPipWindowDrag(panelId, pointerEvent, dragSurface) {
  const state = activePips.get(panelId);
  if (!state || isPipPanLocked(state)) return false;

  pointerEvent.preventDefault();
  pointerEvent.stopPropagation();
  dismissPipTransientUi();
  setPipPreviewMode(panelId, true);
  draggingPip = panelId;
  dragPointerId = pointerEvent.pointerId;
  dragCaptureEl = dragSurface || null;

  if (dragSurface?.setPointerCapture) {
    try {
      dragSurface.setPointerCapture(pointerEvent.pointerId);
    } catch (_) { /* ignore */ }
  }

  const rect = state.pipContainer.getBoundingClientRect();
  dragOffset.x = pointerEvent.clientX - rect.left;
  dragOffset.y = pointerEvent.clientY - rect.top;
  dragStartPosition.x = rect.left;
  dragStartPosition.y = rect.top;
  state.pipContainer.classList.add('pip-container--dragging');
  bringToFront(panelId);
  return true;
}

function clampPipScroll(state, scrollLeft, scrollTop, scale = state?.scale || 1) {
  const { panelWidth, panelHeight } = ensurePanelMetrics(state);
  const { viewportWidth, viewportHeight } = refreshPipViewportMetrics(state);
  const maxScrollX = Math.max(0, panelWidth * scale - viewportWidth);
  const maxScrollY = Math.max(0, panelHeight * scale - viewportHeight);

  return {
    scrollLeft: Math.max(0, Math.min(maxScrollX, scrollLeft)),
    scrollTop: Math.max(0, Math.min(maxScrollY, scrollTop)),
    maxScrollX,
    maxScrollY
  };
}

function cancelPendingPipInteraction(state) {
  if (!state) return;
  if (state.panelId && pipKeyboardPanState.panelId === state.panelId) {
    stopFocusedPipKeyboardPan({ scheduleSave: false, deactivatePreview: false });
  }
  if (state.panelId && pipKeyboardZoomState.panelId === state.panelId) {
    stopFocusedPipKeyboardZoom({ scheduleSave: false, deactivatePreview: false });
  }
  if (state.pendingWheelRaf) {
    cancelAnimationFrame(state.pendingWheelRaf);
    state.pendingWheelRaf = null;
  }
  if (state.pendingDragRaf) {
    cancelAnimationFrame(state.pendingDragRaf);
    state.pendingDragRaf = null;
  }
  if (state.pendingPinchRaf) {
    cancelAnimationFrame(state.pendingPinchRaf);
    state.pendingPinchRaf = null;
  }
  state.pendingPinchFactor = 1;
  state.pendingPinchClientX = null;
  state.pendingPinchClientY = null;
  state.pendingPinchPanDx = 0;
  state.pendingPinchPanDy = 0;
  state.pinchPreviewScale = 1;
  state.pinchPreviewTx = 0;
  state.pinchPreviewTy = 0;
  state.pinchPreviewOriginX = null;
  state.pinchPreviewOriginY = null;
  if (state.pipContainer) {
    state.pipContainer.style.transform = '';
    state.pipContainer.style.transformOrigin = '';
  }
  cancelPipRasterize(state);
  if (state.previewTimer) {
    clearTimeout(state.previewTimer);
    state.previewTimer = null;
  }
  state.previewMode = false;
  state.previewDirty = true;
  state.panelEl?.classList?.remove('panel--pip-preview');
  state.pipContainer?.classList?.remove('pip-container--preview');
  state.pendingWheelPanX = 0;
  state.pendingWheelPanY = 0;
  state.pendingWheelMoveX = 0;
  state.pendingWheelMoveY = 0;
  state.pendingWheelZoomDelta = 0;
  state.pendingWheelClientX = null;
  state.pendingWheelClientY = null;
  // Reset wheel zoom preview
  state.wheelPreviewActive = false;
  state.wheelPreviewScale = 1;
  state.wheelPreviewTargetScale = 1;
  state.wheelPreviewOriginX = null;
  state.wheelPreviewOriginY = null;
  state._wheelVisMinScale = null;
  state._pinchVisMinScale = null;
  state._pinchVisMaxScale = null;
}

function setPipPreviewMode(panelId, active = true) {
  const state = activePips.get(panelId);
  if (!state) return;

  const panelEl = state.panelEl || document.getElementById(panelId);
  if (panelEl) state.panelEl = panelEl;

  if (!panelEl || !state.pipContainer) return;

  if (state.previewTimer) {
    clearTimeout(state.previewTimer);
    state.previewTimer = null;
  }

  if (isPipTouchOptimizedMode()) {
    cancelPipRasterize(state);
    state.previewMode = false;
    panelEl.classList.remove('panel--pip-preview');
    state.pipContainer.classList.remove('pip-container--preview');
    if (!active) {
      schedulePipRasterize(panelId);
    }
    return;
  }

  if (active) {
    dismissPipTransientUi();
  }

  if (!active) {
    state.previewMode = false;
    panelEl.classList.remove('panel--pip-preview');
    state.pipContainer.classList.remove('pip-container--preview');
    schedulePipRasterize(panelId);
    return;
  }

  if (state.previewMode) {
    state.previewTimer = setTimeout(() => {
      state.previewTimer = null;
      state.previewMode = false;
      state.panelEl?.classList?.remove('panel--pip-preview');
      state.pipContainer?.classList?.remove('pip-container--preview');
      schedulePipRasterize(panelId);
    }, PIP_PREVIEW_IDLE_MS);
    return;
  }

  cancelPipRasterize(state);

  state.previewMode = true;
  panelEl.classList.add('panel--pip-preview');
  state.pipContainer.classList.add('pip-container--preview');
  state.previewTimer = setTimeout(() => {
    state.previewTimer = null;
    state.previewMode = false;
    state.panelEl?.classList?.remove('panel--pip-preview');
    state.pipContainer?.classList?.remove('pip-container--preview');
    schedulePipRasterize(panelId);
  }, PIP_PREVIEW_IDLE_MS);
}

function schedulePipStateSave() {
  if (_isRestoring) return;
  if (_pipStateSaveTimer) clearTimeout(_pipStateSaveTimer);
  _pipStateSaveTimer = setTimeout(() => {
    _pipStateSaveTimer = null;
    savePipState();
  }, PIP_SAVE_DEBOUNCE_MS);
}

function cancelPipSharpCommit(state) {
  if (!state?.sharpCommitRaf) return;
  cancelAnimationFrame(state.sharpCommitRaf);
  state.sharpCommitRaf = null;
  state.sharpDeferCount = 0;
}

function cancelPipRasterize(state) {
  if (!state) return;
  if (state.rasterizeTimer) {
    clearTimeout(state.rasterizeTimer);
    state.rasterizeTimer = null;
  }
  cancelPipSharpCommit(state);
  state.sharpMode = false;
  state.sharpZoomFactor = 1;
}

function disablePipSharpMode(panelId) {
  const state = activePips.get(panelId);
  if (!state) return;
  cancelPipRasterize(state);
  state.activeZoom = 1;
  state.panelEl?.style?.setProperty('zoom', '');
  updatePipScale(panelId, state.scale, false);
}

function requestPipSharpCommit(panelId) {
  const state = activePips.get(panelId);
  if (!state) return;
  cancelPipSharpCommit(state);
  state.sharpDeferCount = 0;
  state.sharpCommitRaf = requestAnimationFrame(() => commitPipSharpMode(panelId));
}

function commitPipSharpMode(panelId) {
  const state = activePips.get(panelId);
  if (!state) return;

  state.sharpCommitRaf = null;
  if (state.sharpZoomFactor <= 1) return;

  const hasPendingInput = typeof navigator?.scheduling?.isInputPending === 'function'
    && navigator.scheduling.isInputPending({ includeContinuous: true });

  if (hasPendingInput && state.sharpDeferCount < PIP_MAX_SHARP_DEFER_FRAMES) {
    state.sharpDeferCount++;
    state.sharpCommitRaf = requestAnimationFrame(() => commitPipSharpMode(panelId));
    return;
  }

  state.sharpMode = true;
  updatePipScale(panelId, state.scale, false);
}

function enterPipSharpMode(panelId) {
  const state = activePips.get(panelId);
  if (!state || !pipSharpRasterizeEnabled || isPerformanceMode()) return;
  if (!shouldUseTouchSharpRasterize(state)) return;

  const target = Math.min(state.scale, PIP_MAX_SHARP_ZOOM);
  if (target < PIP_MIN_SHARP_SCALE) {
    if (state.activeZoom > 1) {
      state.activeZoom = 1;
      state.panelEl?.style?.setProperty('zoom', '');
      updatePipScale(panelId, state.scale, false);
    }
    return;
  }

  const { panelWidth, panelHeight } = ensurePanelMetrics(state);
  const maxByW = PIP_MAX_RASTER_DIMENSION / Math.max(panelWidth, 1);
  const maxByH = PIP_MAX_RASTER_DIMENSION / Math.max(panelHeight, 1);
  const safeZoom = Math.min(target, maxByW, maxByH);
  if (safeZoom < PIP_MIN_SHARP_SCALE) return;

  state.sharpZoomFactor = Math.round(safeZoom * 100) / 100;
  requestPipSharpCommit(panelId);
}

function schedulePipRasterize(panelId) {
  const state = activePips.get(panelId);
  if (!state || !pipSharpRasterizeEnabled || isPerformanceMode()) return;
  if (!shouldUseTouchSharpRasterize(state)) {
    if (state.sharpMode) {
      disablePipSharpMode(panelId);
    }
    return;
  }
  cancelPipRasterize(state);
  state.rasterizeTimer = setTimeout(() => {
    state.rasterizeTimer = null;
    enterPipSharpMode(panelId);
  }, isPipTouchOptimizedMode() ? PIP_TOUCH_RASTERIZE_DELAY_MS : PIP_RASTERIZE_DELAY_MS);
}

// ═══════════════════════════════════════════════════════════════════════════════
// TOOLTIPS PARA BOTONES PIP (estilo quickbar)
// ═══════════════════════════════════════════════════════════════════════════════

/** Tiempo de pulsación larga para mostrar tooltip en táctil (ms) */
const PIP_LONG_PRESS_DURATION = 400;

/** Tooltip PiP activo actualmente */
let _pipTooltipBtn = null;
let _pipLongPressTimer = null;

/**
 * Oculta el tooltip PiP activo.
 */
function hidePipTooltip() {
  if (_pipTooltipBtn) {
    _pipTooltipBtn.classList.remove('tooltip-visible');
    _pipTooltipBtn = null;
  }
  if (_pipLongPressTimer) {
    clearTimeout(_pipLongPressTimer);
    _pipLongPressTimer = null;
  }
}

/**
 * Configura long-press tooltip en un botón PiP individual.
 * @param {HTMLElement} btn - Botón a configurar
 */
function setupPipBtnLongPress(btn) {
  let startX = 0, startY = 0, shown = false;

  btn.addEventListener('touchstart', (e) => {
    const touch = e.touches[0];
    startX = touch.clientX;
    startY = touch.clientY;
    shown = false;
    _pipLongPressTimer = setTimeout(() => {
      hidePipTooltip();
      btn.classList.add('tooltip-visible');
      _pipTooltipBtn = btn;
      shown = true;
      if (navigator.vibrate) navigator.vibrate(15);
    }, PIP_LONG_PRESS_DURATION);
  }, { passive: true });

  btn.addEventListener('touchmove', (e) => {
    const touch = e.touches[0];
    if (Math.abs(touch.clientX - startX) > 10 || Math.abs(touch.clientY - startY) > 10) {
      hidePipTooltip();
    }
  }, { passive: true });

  btn.addEventListener('touchend', (e) => {
    if (shown) {
      e.preventDefault();
      setTimeout(hidePipTooltip, 1500);
    } else {
      hidePipTooltip();
    }
  });

  btn.addEventListener('touchcancel', () => hidePipTooltip(), { passive: true });
}

/**
 * Configura tooltips long-press para todos los botones de un contenedor PiP.
 * @param {HTMLElement} pipContainer - Contenedor PiP
 */
function setupPipLongPressTooltips(pipContainer) {
  const isTouch = window.matchMedia && window.matchMedia('(pointer: coarse)').matches;
  if (!isTouch) return;
  const buttons = pipContainer.querySelectorAll('.pip-controls button[data-tooltip]');
  buttons.forEach(btn => setupPipBtnLongPress(btn));
}

function getPipCoverScale(viewportWidth, viewportHeight, panelWidth, panelHeight) {
  const scaleX = viewportWidth / panelWidth;
  const scaleY = viewportHeight / panelHeight;
  return Math.max(MIN_SCALE_ABSOLUTE, Math.max(scaleX, scaleY));
}

function getDefaultPipScale(state) {
  if (!state) return MIN_SCALE_ABSOLUTE;

  const { panelWidth, panelHeight } = ensurePanelMetrics(state);
  // Calcular dimensiones por defecto ACTUALES (basadas en el tamaño de
  // ventana vigente), no las cacheadas en state.defaultWidth/defaultHeight.
  // Así, si el usuario reduce la pestaña, el mínimo de zoom se adapta.
  const currentDefaults = getInitialPipDimensions(state.panelId);
  const defaultViewportWidth = Math.max(1, currentDefaults.width - PIP_BORDER_SIZE);
  const defaultViewportHeight = Math.max(1, currentDefaults.height - PIP_HEADER_HEIGHT - PIP_BORDER_SIZE);

  return getPipCoverScale(defaultViewportWidth, defaultViewportHeight, panelWidth, panelHeight);
}

/**
 * Calcula la escala mínima permitida para un PiP.
 *
 * Además de cubrir completamente el viewport, el zoom negativo nunca debe
 * encoger la ventana por debajo de su tamaño de origen (la geometría
 * por defecto con la que se abrió el PiP). Así el usuario puede volver al
 * tamaño inicial, pero no reducir el panel a una miniatura excesiva.
 * @param {string} panelId - ID del panel
 * @returns {number} Escala mínima
 */
function getMinScale(panelId) {
  const state = activePips.get(panelId);
  if (!state) return MIN_SCALE_ABSOLUTE;

  const { panelWidth, panelHeight } = ensurePanelMetrics(state);
  const minimo = minimoDe(panelId);
  return Math.max(
    MIN_SCALE_ABSOLUTE,
    getDefaultPipScale(state),
    minimo.ancho / Math.max(panelWidth, 1),
    minimo.alto / Math.max(panelHeight, 1)
  );
}

function applyPipWheelZoom(panelId, targetScale, clientX = null, clientY = null) {
  const state = activePips.get(panelId);
  if (!state) return false;
  dismissPipTransientUi();

  const oldScale = state.scale || 1;
  if (oldScale <= 0) return false;

  refreshPipViewportMetrics(state);
  const viewport = state.viewportEl;
  if (!viewport) return false;

  const { panelWidth, panelHeight } = ensurePanelMetrics(state);
  const requestedScale = Math.max(MIN_SCALE_ABSOLUTE, Math.min(MAX_SCALE, targetScale));

  // Si el zoom es centrado (sin coordenadas de ratón), el ratio es 0.5
  // en ambos ejes y no necesitamos getBoundingClientRect() (evita reflow).
  let anchorRatioX = 0.5;
  let anchorRatioY = 0.5;
  if (clientX != null || clientY != null) {
    const containerRect = state.pipContainer.getBoundingClientRect();
    if (clientX != null) {
      anchorRatioX = state.width > 0 ? (clientX - containerRect.left) / state.width : 0.5;
    }
    if (clientY != null) {
      anchorRatioY = state.height > 0 ? (clientY - containerRect.top) / state.height : 0.5;
    }
  }
  const finalScale = Math.max(getMinScale(panelId), requestedScale);
  const minimo = minimoDe(panelId);
  const newWidth = Math.max(minimo.ancho, Math.round(panelWidth * finalScale) + PIP_BORDER_SIZE);
  const newHeight = Math.max(minimo.alto, Math.round(panelHeight * finalScale) + PIP_HEADER_HEIGHT + PIP_BORDER_SIZE);

  // Guardar dimensiones antiguas para detectar cambio
  const prevWidth = state.width;
  const prevHeight = state.height;

  // Calcular nueva posición: si el zoom es centrado, mantener centro en su sitio.
  // Si hay coordenadas de ratón, anclar al punto del cursor.
  const anchorAbsX = state.x + anchorRatioX * state.width;
  const anchorAbsY = state.y + anchorRatioY * state.height;
  let newX = anchorAbsX - anchorRatioX * newWidth;
  let newY = anchorAbsY - anchorRatioY * newHeight;
  const clampedPosition = clampPipPosition(newX, newY, newWidth, newHeight);
  newX = clampedPosition.x;
  newY = clampedPosition.y;

  state.width = newWidth;
  state.height = newHeight;
  state.x = newX;
  state.y = newY;
  state.pipContainer.style.width = `${newWidth}px`;
  state.pipContainer.style.height = `${newHeight}px`;
  state.pipContainer.style.left = `${newX}px`;
  state.pipContainer.style.top = `${newY}px`;

  updatePipScale(panelId, finalScale, false);
  // No resetear scrollLeft/scrollTop aquí: el scroll del viewport PiP
  // está permanentemente deshabilitado (el listener siempre lo resetea a 0).
  // Asignar scrollLeft = 0 fuerza un layout/reflow costoso sin efecto.

  return finalScale !== oldScale || newWidth !== prevWidth || newHeight !== prevHeight;
}

function flushPipWheelInteraction(panelId) {
  const state = activePips.get(panelId);
  if (!state) return;

  state.pendingWheelRaf = null;

  let didChange = false;
  let shouldContinue = false;

  // ── Zoom con Ctrl+rueda: acumular como transform preview (compositor-only) ──
  if (state.pendingWheelZoomDelta !== 0 || state.wheelPreviewActive) {
    const zoomDelta = state.pendingWheelZoomDelta;
    const clientX = state.pendingWheelClientX;
    const clientY = state.pendingWheelClientY;
    state.pendingWheelZoomDelta = 0;
    // Mantener clientX/Y para próximos frames

    // Inicializar preview en el primer frame del gesto
    if (!state.wheelPreviewActive) {
      const containerRect = state.pipContainer.getBoundingClientRect();
      state.wheelPreviewActive = true;
      state.wheelPreviewScale = 1;
      state.wheelPreviewTargetScale = 1;
      state.wheelPreviewOriginX =
        (clientX != null ? clientX : containerRect.left + state.width / 2) - containerRect.left;
      state.wheelPreviewOriginY =
        (clientY != null ? clientY : containerRect.top + state.height / 2) - containerRect.top;
      state.pipContainer.style.transformOrigin =
        `${state.wheelPreviewOriginX}px ${state.wheelPreviewOriginY}px`;
      // Pre-calcular límites (evita offsetWidth en cada frame)
      state._wheelVisMinScale = getMinScale(panelId);
    }

    if (zoomDelta !== 0) {
      const zoomFactor = Math.exp((-zoomDelta) * PIP_WHEEL_ZOOM_SENSITIVITY);
      const newTarget = state.wheelPreviewTargetScale * zoomFactor;
      const effectiveTarget = state.scale * newTarget;
      if (effectiveTarget < state._wheelVisMinScale) {
        state.wheelPreviewTargetScale = state._wheelVisMinScale / Math.max(state.scale, 0.01);
      } else if (effectiveTarget > MAX_SCALE) {
        state.wheelPreviewTargetScale = MAX_SCALE / Math.max(state.scale, 0.01);
      } else {
        state.wheelPreviewTargetScale = newTarget;
      }
    }

    // Acercarse al target de forma suave
    const nextPreview = state.wheelPreviewScale
      + ((state.wheelPreviewTargetScale - state.wheelPreviewScale) * PIP_WHEEL_ZOOM_SMOOTHING);
    const currentEffective = state.scale * nextPreview;
    if (currentEffective < state._wheelVisMinScale) {
      state.wheelPreviewScale = state._wheelVisMinScale / Math.max(state.scale, 0.01);
    } else if (currentEffective > MAX_SCALE) {
      state.wheelPreviewScale = MAX_SCALE / Math.max(state.scale, 0.01);
    } else {
      state.wheelPreviewScale = nextPreview;
    }

    if (Math.abs(state.wheelPreviewTargetScale - state.wheelPreviewScale) <= 0.0008) {
      state.wheelPreviewScale = state.wheelPreviewTargetScale;
    } else {
      shouldContinue = true;
    }

    // Transform compositor-only — sin layout/paint
    state.pipContainer.style.transform = `scale(${state.wheelPreviewScale})`;
    didChange = true;
  }

  if (state.pendingWheelPanX !== 0 || state.pendingWheelPanY !== 0) {
    // Si había un zoom preview activo, comitearlo antes de panear
    if (state.wheelPreviewActive) commitPendingWheelZoom(panelId);
    const deltaX = state.pendingWheelPanX;
    const deltaY = state.pendingWheelPanY;
    state.pendingWheelPanX = 0;
    state.pendingWheelPanY = 0;
    refreshPipViewportMetrics(state);
    setPipPreviewMode(panelId, true);

    const clampedScroll = clampPipScroll(
      state,
      viewport.scrollLeft + deltaX * PIP_WHEEL_PAN_FACTOR,
      viewport.scrollTop + deltaY * PIP_WHEEL_PAN_FACTOR
    );
    viewport.scrollLeft = clampedScroll.scrollLeft;
    viewport.scrollTop = clampedScroll.scrollTop;
    didChange = true;
  }

  if (state.pendingWheelMoveX !== 0 || state.pendingWheelMoveY !== 0) {
    // Si había un zoom preview activo, comitearlo antes de mover
    if (state.wheelPreviewActive) commitPendingWheelZoom(panelId);
    const moveX = state.pendingWheelMoveX;
    const moveY = state.pendingWheelMoveY;
    state.pendingWheelMoveX = 0;
    state.pendingWheelMoveY = 0;
    setPipPreviewMode(panelId, true);

    const clampedPosition = clampPipPosition(state.x - moveX, state.y - moveY, state.width, state.height);
    state.x = clampedPosition.x;
    state.y = clampedPosition.y;
    state.pipContainer.style.left = `${state.x}px`;
    state.pipContainer.style.top = `${state.y}px`;
    didChange = true;
  }

  if (didChange) {
    schedulePipStateSave();
  }
  if (shouldContinue) {
    schedulePipWheelInteraction(panelId);
  }
}

/**
 * Commitea el zoom preview acumulado con rueda/touchpad: aplica el resize real
 * al contenedor y re-renderiza el panel. Se llama cuando acaba el gesto o
 * cuando el usuario cambia de zoom a pan.
 */
function commitPendingWheelZoom(panelId) {
  const state = activePips.get(panelId);
  if (!state || !state.wheelPreviewActive) return;

  const vs = state.wheelPreviewTargetScale || state.wheelPreviewScale || 1;
  const ox = state.wheelPreviewOriginX || 0;
  const oy = state.wheelPreviewOriginY || 0;

  // Reset estado del preview
  state.wheelPreviewActive = false;
  state.wheelPreviewScale = 1;
  state.wheelPreviewTargetScale = 1;
  state.wheelPreviewOriginX = null;
  state.wheelPreviewOriginY = null;
  state._wheelVisMinScale = null;
  state.pipContainer.style.transform = '';
  state.pipContainer.style.transformOrigin = '';

  if (Math.abs(vs - 1) <= PIP_PINCH_EPSILON) return;

  const { panelWidth, panelHeight } = ensurePanelMetrics(state);
  const finalScale = Math.max(getMinScale(panelId), Math.min(MAX_SCALE, state.scale * vs));
  const minimo = minimoDe(panelId);
  const newWidth = Math.max(minimo.ancho, Math.round(panelWidth * finalScale) + PIP_BORDER_SIZE);
  const newHeight = Math.max(minimo.alto, Math.round(panelHeight * finalScale) + PIP_HEADER_HEIGHT + PIP_BORDER_SIZE);

  // Posición desde geometría del preview
  const visualX = state.x + ox * (1 - vs);
  const visualY = state.y + oy * (1 - vs);
  const clampedPosition = clampPipPosition(visualX, visualY, newWidth, newHeight);

  state.x = clampedPosition.x;
  state.y = clampedPosition.y;
  state.width = newWidth;
  state.height = newHeight;
  state.pipContainer.style.left = `${state.x}px`;
  state.pipContainer.style.top = `${state.y}px`;
  state.pipContainer.style.width = `${newWidth}px`;
  state.pipContainer.style.height = `${newHeight}px`;

  updatePipScale(panelId, finalScale, false);

  refreshPipViewportMetrics(state);
  const viewport = state.viewportEl;
  if (viewport) {
    viewport.scrollLeft = 0;
    viewport.scrollTop = 0;
    state.lastScrollLeft = 0;
    state.lastScrollTop = 0;
  }

  schedulePipStateSave();
  schedulePipRasterize(panelId);
}

function refreshActiveWheelGesture(panelId) {
  activeWheelGesturePanelId = panelId;
  if (activeWheelGestureTimer) {
    clearTimeout(activeWheelGestureTimer);
  }
  activeWheelGestureTimer = setTimeout(() => {
    const commitId = activeWheelGesturePanelId;
    activeWheelGestureTimer = null;
    activeWheelGesturePanelId = null;
    // Commitear zoom preview acumulado al final del gesto
    if (commitId) commitPendingWheelZoom(commitId);
  }, 180);
}

function queuePipWheelInteraction(panelId, e) {
  const state = activePips.get(panelId);
  if (!state) return false;

  bringToFront(panelId);
  refreshActiveWheelGesture(panelId);

  if ((e.ctrlKey && isPipZoomLocked(state)) || (!e.ctrlKey && isPipPanLocked(state))) {
    e.preventDefault();
    return true;
  }

  if (e.ctrlKey) {
    if (perfMonitor.isEnabled()) {
      perfMonitor.incrementCounter(`pip.wheel.zoom.${panelId}`);
    }
    e.preventDefault();
    const lineHeight = 16;
    const deltaUnit = e.deltaMode === 1
      ? lineHeight
      : (e.deltaMode === 2 ? (state.viewportEl?.clientHeight || state.viewportHeight || 1) : 1);
    state.pendingWheelZoomDelta += e.deltaY * deltaUnit;
    state.pendingWheelClientX = e.clientX;
    state.pendingWheelClientY = e.clientY;
    schedulePipWheelInteraction(panelId);
    return true;
  }

  if (perfMonitor.isEnabled()) {
    perfMonitor.incrementCounter(`pip.wheel.pan.${panelId}`);
  }
  const lineHeight = 16;
  const deltaUnit = e.deltaMode === 1
    ? lineHeight
    : (e.deltaMode === 2 ? (state.viewportEl?.clientHeight || state.viewportHeight || 1) : 1);
  const moveFactor = e.deltaMode === 0 ? PIP_TOUCHPAD_MOVE_FACTOR : 1;
  e.preventDefault();
  state.pendingWheelMoveX += (e.deltaX || 0) * deltaUnit * moveFactor;
  state.pendingWheelMoveY += (e.deltaY || 0) * deltaUnit * moveFactor;
  schedulePipWheelInteraction(panelId);
  return true;
}

function schedulePipWheelInteraction(panelId) {
  const state = activePips.get(panelId);
  if (!state || state.pendingWheelRaf) return;
  state.pendingWheelRaf = requestAnimationFrame(() => flushPipWheelInteraction(panelId));
}

function stopFocusedPipKeyboardPan({ scheduleSave = true, deactivatePreview = true } = {}) {
  const activePanelId = pipKeyboardPanState.panelId;
  const activeState = activePanelId ? activePips.get(activePanelId) : null;

  if (pipKeyboardPanState.rafId) {
    cancelAnimationFrame(pipKeyboardPanState.rafId);
    pipKeyboardPanState.rafId = null;
  }

  pipKeyboardPanState.panelId = null;
  pipKeyboardPanState.dirX = 0;
  pipKeyboardPanState.dirY = 0;
  pipKeyboardPanState.lastTs = 0;
  pipKeyboardPanState.startedAt = 0;

  if (!activeState?.pipContainer) return;

  activeState.pipContainer.classList.remove('pip-container--keyboard-panning');
  if (deactivatePreview) {
    setPipPreviewMode(activeState.panelId, false);
  }
  if (scheduleSave) {
    schedulePipStateSave();
  }
}

function stopFocusedPipKeyboardZoom({ scheduleSave = true, deactivatePreview = true } = {}) {
  const activePanelId = pipKeyboardZoomState.panelId;
  const activeState = activePanelId ? activePips.get(activePanelId) : null;

  if (pipKeyboardZoomState.rafId) {
    cancelAnimationFrame(pipKeyboardZoomState.rafId);
    pipKeyboardZoomState.rafId = null;
  }

  pipKeyboardZoomState.panelId = null;
  pipKeyboardZoomState.direction = null;
  pipKeyboardZoomState.lastTs = 0;
  pipKeyboardZoomState.startedAt = 0;

  if (!activeState?.pipContainer) return;

  activeState.pipContainer.classList.remove('pip-container--keyboard-zooming');
  if (deactivatePreview) {
    setPipPreviewMode(activeState.panelId, false);
  }
  if (scheduleSave) {
    schedulePipStateSave();
  }
}

function stepFocusedPipKeyboardPan(timestamp) {
  const panelId = pipKeyboardPanState.panelId;
  const state = panelId ? activePips.get(panelId) : null;

  if (!panelId || !state || focusedPipId !== panelId || !state.pipContainer || isPipPanLocked(state)) {
    stopFocusedPipKeyboardPan({ scheduleSave: false, deactivatePreview: true });
    return;
  }

  const dtMs = pipKeyboardPanState.lastTs > 0
    ? Math.max(8, Math.min(40, timestamp - pipKeyboardPanState.lastTs))
    : PIP_KEYBOARD_PAN_FRAME_MS;
  pipKeyboardPanState.lastTs = timestamp;

  const heldMs = Math.max(0, timestamp - pipKeyboardPanState.startedAt);
  const accel = Math.min(1, heldMs / PIP_KEYBOARD_PAN_ACCELERATION_MS);
  const speedFactor = PIP_KEYBOARD_PAN_BASE_SPEED
    + ((PIP_KEYBOARD_PAN_MAX_SPEED - PIP_KEYBOARD_PAN_BASE_SPEED) * PIP_TRANSITION_EASING(accel));

  const deltaX = pipKeyboardPanState.dirX * state.width * speedFactor * (dtMs / 1000);
  const deltaY = pipKeyboardPanState.dirY * state.height * speedFactor * (dtMs / 1000);

  if (Math.abs(deltaX) > 0.001 || Math.abs(deltaY) > 0.001) {
    setPipPreviewMode(panelId, true);
    const clampedPosition = clampPipPosition(state.x + deltaX, state.y + deltaY, state.width, state.height);
    state.x = clampedPosition.x;
    state.y = clampedPosition.y;
    state.pipContainer.style.left = `${state.x}px`;
    state.pipContainer.style.top = `${state.y}px`;
    schedulePipStateSave();
  }

  if (pipKeyboardPanState.dirX === 0 && pipKeyboardPanState.dirY === 0) {
    stopFocusedPipKeyboardPan({ scheduleSave: false, deactivatePreview: true });
    return;
  }

  pipKeyboardPanState.rafId = requestAnimationFrame(stepFocusedPipKeyboardPan);
}

function stepFocusedPipKeyboardZoom(timestamp) {
  const panelId = pipKeyboardZoomState.panelId;
  const state = panelId ? activePips.get(panelId) : null;

  if (!panelId || !state || focusedPipId !== panelId || !state.pipContainer || isPipZoomLocked(state)) {
    stopFocusedPipKeyboardZoom({ scheduleSave: false, deactivatePreview: true });
    return;
  }

  const direction = pipKeyboardZoomState.direction;
  if (direction !== 'in' && direction !== 'out') {
    stopFocusedPipKeyboardZoom({ scheduleSave: false, deactivatePreview: true });
    return;
  }

  const dtMs = pipKeyboardZoomState.lastTs > 0
    ? Math.max(8, Math.min(40, timestamp - pipKeyboardZoomState.lastTs))
    : PIP_KEYBOARD_PAN_FRAME_MS;
  pipKeyboardZoomState.lastTs = timestamp;

  const heldMs = Math.max(0, timestamp - pipKeyboardZoomState.startedAt);
  const accel = Math.min(1, heldMs / PIP_KEYBOARD_ZOOM_ACCELERATION_MS);
  const zoomRate = PIP_KEYBOARD_ZOOM_BASE_RATE
    + ((PIP_KEYBOARD_ZOOM_MAX_RATE - PIP_KEYBOARD_ZOOM_BASE_RATE) * PIP_TRANSITION_EASING(accel));
  const zoomFactor = Math.exp(zoomRate * (dtMs / 1000));
  const minScale = getMinScale(panelId);

  let nextScale = state.scale;
  if (direction === 'in') {
    nextScale = Math.min(MAX_SCALE, state.scale * zoomFactor);
  } else if (direction === 'out') {
    nextScale = Math.max(minScale, state.scale / zoomFactor);
  }

  if (Math.abs(nextScale - state.scale) > 0.0005) {
    setPipPreviewMode(panelId, true);
    applyPipWheelZoom(panelId, nextScale);
    schedulePipStateSave();
  }

  pipKeyboardZoomState.rafId = requestAnimationFrame(stepFocusedPipKeyboardZoom);
}

function startFocusedPipKeyboardPan(panelId, dirX, dirY) {
  const state = panelId ? activePips.get(panelId) : null;
  const magnitude = Math.hypot(dirX, dirY) || 1;
  const nextDirX = magnitude > 0 ? (dirX / magnitude) : 0;
  const nextDirY = magnitude > 0 ? (dirY / magnitude) : 0;

  if (!panelId || !state || (nextDirX === 0 && nextDirY === 0)) {
    stopFocusedPipKeyboardPan({ scheduleSave: true, deactivatePreview: true });
    return Boolean(panelId ? activePips.has(panelId) : true);
  }

  if (isPipPanLocked(state)) {
    stopFocusedPipKeyboardPan({ scheduleSave: false, deactivatePreview: true });
    return true;
  }

  const now = globalThis.performance?.now?.() ?? Date.now();
  const isSamePanel = pipKeyboardPanState.panelId === panelId;
  const directionChanged = pipKeyboardPanState.dirX !== nextDirX || pipKeyboardPanState.dirY !== nextDirY;

  pipKeyboardPanState.panelId = panelId;
  pipKeyboardPanState.dirX = nextDirX;
  pipKeyboardPanState.dirY = nextDirY;
  dismissPipTransientUi();
  state.pipContainer.classList.add('pip-container--keyboard-panning');

  if (!isSamePanel || directionChanged) {
    pipKeyboardPanState.startedAt = now;
    pipKeyboardPanState.lastTs = now - PIP_KEYBOARD_PAN_FRAME_MS;
  }

  if (!pipKeyboardPanState.rafId) {
    pipKeyboardPanState.rafId = requestAnimationFrame(stepFocusedPipKeyboardPan);
  }

  return true;
}

function startFocusedPipKeyboardZoom(panelId, direction) {
  const state = panelId ? activePips.get(panelId) : null;

  if (!panelId || !state || (direction !== 'in' && direction !== 'out')) {
    stopFocusedPipKeyboardZoom({ scheduleSave: true, deactivatePreview: true });
    return Boolean(panelId ? activePips.has(panelId) : true);
  }

  if (isPipZoomLocked(state)) {
    stopFocusedPipKeyboardZoom({ scheduleSave: false, deactivatePreview: true });
    return true;
  }

  const now = globalThis.performance?.now?.() ?? Date.now();
  const isSamePanel = pipKeyboardZoomState.panelId === panelId;
  const directionChanged = pipKeyboardZoomState.direction !== direction;

  pipKeyboardZoomState.panelId = panelId;
  pipKeyboardZoomState.direction = direction;
  dismissPipTransientUi();
  state.pipContainer.classList.add('pip-container--keyboard-zooming');

  if (!isSamePanel || directionChanged) {
    pipKeyboardZoomState.startedAt = now;
    pipKeyboardZoomState.lastTs = now - PIP_KEYBOARD_PAN_FRAME_MS;
  }

  if (!pipKeyboardZoomState.rafId) {
    pipKeyboardZoomState.rafId = requestAnimationFrame(stepFocusedPipKeyboardZoom);
  }

  return true;
}

/**
 * ID del PiP con foco (último interactuado). null = foco en canvas principal.
 * Se expone como window.__synthFocusedPip para que el bridge de zoom lo consulte.
 */
let focusedPipId = null;

/** Panel actualmente siendo arrastrado */
let draggingPip = null;
let dragOffset = { x: 0, y: 0 };
let dragStartPosition = { x: 0, y: 0 };
let dragPointerId = null;
let dragCaptureEl = null;

/** Panel actualmente siendo redimensionado */
let resizingPip = null;
let resizeStart = { x: 0, y: 0, w: 0, h: 0 };
let resizePointerId = null;
/** Borde que se está redimensionando: 'corner' | 'right' | 'bottom' | 'left' | 'top' */
let resizeEdge = 'corner';

/** Panel actualmente siendo paneado con ratón */
let panningPip = null;
let panStart = { x: 0, y: 0, scrollX: 0, scrollY: 0 };
let panPointerId = null;

/** Flag para indicar que hay un gesto táctil activo (evita ciclos de layout en Samsung) */
let gestureInProgress = false;

/** Los paneles, en el orden en que están en la página: por filas, y en cada una de izquierda a derecha. */
const PANEL_ORDER = [...TODOS_LOS_PANELES].sort((a, b) => a.fila - b.fila || a.col - b.col).map(p => p.id);

/** Lista de todos los paneles disponibles */
export const ALL_PANELS = TODOS_LOS_PANELES.map(({ id }) => ({ id }));

/** Duración del long press en ms para activar menú contextual (iOS Safari) */
const LONG_PRESS_DURATION = 500;

/** Cómo anular la pulsación larga en curso, por panel */
const longPressTimers = new Map();

/** Tracking de long-press disparados (para prevenir click sintético en touchend) */
const longPressFired = new Map();

/** Flag para suprimir el contextmenu nativo que el browser dispara tras un long-press táctil */
let suppressNextContextMenu = false;

/**
 * Inicializa el sistema PiP creando el layer contenedor.
 */
export function initPipManager() {
  if (pipLayer) return;
  
  pipLayer = document.createElement('div');
  pipLayer.id = 'pipLayer';
  pipLayer.className = 'pip-layer';
  document.body.appendChild(pipLayer);
  
  // Listeners globales para drag y resize
  document.addEventListener('pointermove', handlePointerMove);
  document.addEventListener('pointerup', handlePointerUp);
  document.addEventListener('pointercancel', handlePointerUp);
  document.addEventListener('wheel', (e) => {
    if (!activeWheelGesturePanelId) return;
    const state = activePips.get(activeWheelGesturePanelId);
    if (!state) {
      activeWheelGesturePanelId = null;
      return;
    }
    const target = e.target instanceof Element ? e.target : null;
    if (target && state.pipContainer.contains(target)) return;
    if (queuePipWheelInteraction(activeWheelGesturePanelId, e)) {
      e.stopPropagation();
    }
  }, { passive: false, capture: true });

  const marcarVistasPrevias = () => {
    for (const panelId of activePips.keys()) {
      const state = activePips.get(panelId);
      if (!state) continue;
      if (isPipTouchOptimizedMode()) continue;
      state.previewDirty = true;
      if (!state.previewMode) {
        schedulePipPreviewRefresh(panelId);
      }
    }
  };
  document.addEventListener('synth:userInteraction', marcarVistasPrevias);
  // Lo que mueve otro aparato de la sala (sala/enlaceSynthi.js)
  document.addEventListener('sala:cambioAjeno', marcarVistasPrevias);

  document.addEventListener('synth:svgInlineLoaded', (event) => {
    const container = event.target;
    if (!(container instanceof Element)) return;

    const panelEl = container.closest('.panel--pipped');
    const panelId = panelEl?.id;
    if (!panelId || !activePips.has(panelId)) return;

    const state = activePips.get(panelId);
    if (!state) return;
    if (isPipTouchOptimizedMode()) return;

    state.previewDirty = true;
    if (!state.previewMode) {
      schedulePipPreviewRefresh(panelId, { immediate: !state.previewReady });
    }
  });

  document.addEventListener('synth:sharpRasterizeChange', (event) => {
    pipSharpRasterizeEnabled = Boolean(event.detail?.enabled);
    for (const [panelId, state] of activePips) {
      if (!pipSharpRasterizeEnabled) {
        cancelPipRasterize(state);
        state.panelEl?.style?.setProperty('zoom', '');
      }
      updatePipScale(panelId, state.scale, false);
      if (pipSharpRasterizeEnabled && !state.previewMode && !state.locked) {
        schedulePipRasterize(panelId);
      }
    }
  });
  
  // Al cambiar de vista, cada panel se despliega con el tamaño de esa vista
  document.addEventListener('synth:vistaChange', () => rememberedPipConfigs.clear());

  // Shortcut para cerrar todos los PiPs: Escape doble
  let lastEscapeTime = 0;
  // Click en el canvas principal → quitar foco del PiP
  const viewportOuter = document.getElementById('viewportOuter');
  if (viewportOuter) {
    viewportOuter.addEventListener('pointerdown', () => {
      stopFocusedPipKeyboardPan({ scheduleSave: true, deactivatePreview: true });
      stopFocusedPipKeyboardZoom({ scheduleSave: true, deactivatePreview: true });
      focusedPipId = null;
      window.__synthFocusedPip = null;
      dispatchPipFocusChange(null);
    });
  }

  // Exponer función de zoom para PiP enfocado (usada por electronMenuBridge)
  window.__synthZoomFocusedPip = (direction, { continuous = false } = {}) => {
    if (continuous) {
      if (direction === 'stop') {
        stopFocusedPipKeyboardZoom({ scheduleSave: true, deactivatePreview: true });
        return true;
      }
      return startFocusedPipKeyboardZoom(focusedPipId, direction);
    }

    stopFocusedPipKeyboardZoom({ scheduleSave: false, deactivatePreview: false });
    if (!focusedPipId || !activePips.has(focusedPipId)) return false;
    const state = activePips.get(focusedPipId);
    if (!state) return false;
    // Bloquear zoom externo cuando está bloqueado
    if (isPipZoomLocked(state)) return true;
    const minScale = getMinScale(focusedPipId);
    let nextScale = state.scale;
    if (direction === 'in') {
      nextScale = Math.min(state.scale * PIP_ZOOM_STEP_IN_FACTOR, MAX_SCALE);
    } else if (direction === 'out') {
      nextScale = Math.max(state.scale / PIP_ZOOM_STEP_OUT_FACTOR, minScale);
    } else if (direction === 'reset') {
      nextScale = minScale;
    }
    applyPipWheelZoom(focusedPipId, nextScale);
    schedulePipStateSave();
    return true;
  };

  // Exponer función de paneo con flechas para PiP enfocado
  window.__synthPanFocusedPip = (dirX, dirY, { continuous = false } = {}) => {
    if (continuous) {
      return startFocusedPipKeyboardPan(focusedPipId, dirX, dirY);
    }
    if (!focusedPipId || !activePips.has(focusedPipId)) return false;
    const state = activePips.get(focusedPipId);
    if (!state || isPipPanLocked(state)) return true; // Absorber pero no actuar si bloqueado
    const stepX = state.width * 0.15;
    const stepY = state.height * 0.15;
    const clampedPosition = clampPipPosition(state.x + dirX * stepX, state.y + dirY * stepY, state.width, state.height);
    state.x = clampedPosition.x;
    state.y = clampedPosition.y;
    state.pipContainer.style.left = `${state.x}px`;
    state.pipContainer.style.top = `${state.y}px`;
    actualizarCabeceras();
    schedulePipStateSave();
    return true;
  };
  
  window.__synthPipDebug = {
    open: openPip,
    close: closePip,
    openAll: openAllPips,
    closeAll: closeAllPips,
    focus: focusPip,
    list() {
      return Array.from(activePips.entries()).map(([panelId, pipState]) => ({
        panelId,
        scale: pipState.scale,
        x: pipState.x,
        y: pipState.y,
        width: pipState.width,
        height: pipState.height,
        locked: isPipFullyLocked(pipState),
        panLocked: isPipPanLocked(pipState),
        zoomLocked: isPipZoomLocked(pipState)
      }));
    }
  };

  window.__synthToggleRememberedPip = toggleRememberedPip;
  window.__synthGetFocusedPipLockState = getFocusedPipLockState;

  document.addEventListener('keydown', (e) => {
    if (e.defaultPrevented) return;

    if (e.key === 'Escape' && activePips.size > 0) {
      const now = Date.now();
      if (now - lastEscapeTime < 400) {
        // Doble Escape: cerrar todos los PiPs
        closeAllPips();
      }
      lastEscapeTime = now;
    }
    
    // Shortcuts +/- (sin Ctrl) para redimensionar PiP enfocado
    // Ctrl+/- se usa para zoom del contenido (viewportNavigation)
    if (focusedPipId && !e.ctrlKey && !e.metaKey && !e.altKey) {
      const state = activePips.get(focusedPipId);
      if (!state || isPipPanLocked(state)) return;
      if (e.key === '+' || e.key === '=') {
        e.preventDefault();
        maximizePip(focusedPipId);
      } else if (e.key === '-' || e.key === '_') {
        e.preventDefault();
        restorePipSize(focusedPipId);
      } else if (e.key === '0') {
        e.preventDefault();
        fitPanelToSquare(focusedPipId);
      }
    }
  });
  
  // Configurar menú contextual en paneles
  setupPanelContextMenus();
  
  log.info('PipManager inicializado');
}

/**
 * Configura el menú contextual en todos los paneles.
 * Incluye soporte para long press en dispositivos táctiles (iOS Safari).
 */
function setupPanelContextMenus() {
  const panels = document.querySelectorAll('.panel');
  log.info(`Configurando menú contextual en ${panels.length} paneles`);
  
  panels.forEach(panelEl => {
    // Evento contextmenu estándar (click derecho en desktop)
    panelEl.addEventListener('contextmenu', (e) => {
      e.preventDefault();
      // Si el long-press timer ya abrió el menú, suprimir el contextmenu nativo duplicado
      if (suppressNextContextMenu) {
        suppressNextContextMenu = false;
        return;
      }
      // Solo mostrar si el panel no está ya en PiP
      if (activePips.has(panelEl.id)) return;
      if (calladoEnConcierto(e)) return;
      
      showContextMenu({
        x: e.clientX,
        y: e.clientY,
        panelId: panelEl.id,
        isPipped: false,
        target: e.target,
        onDetach: toggleRememberedPip
      });
    });
    
    // Long press para dispositivos táctiles (iOS Safari no dispara contextmenu)
    panelEl.addEventListener('touchstart', (e) => {
      if (activePips.has(panelEl.id) || enConcierto(e.target)) return;
      // En un pin sale su menú de colores: el del panel se abría también, por detrás
      const pin = pinFromEvent(e);
      if (pin && !pin.disabled && !pin.classList.contains('is-hidden-pin')) return;
      
      // Cancelar timer previo si existe
      if (longPressTimers.has(panelEl.id)) {
        longPressTimers.get(panelEl.id)();
      }
      longPressFired.delete(panelEl.id);
      
      const touch = e.touches[0];
      const startX = touch.clientX;
      const startY = touch.clientY;
      
      const anular = pulsacionLarga(LONG_PRESS_DURATION, () => {
        longPressTimers.delete(panelEl.id);
        longPressFired.set(panelEl.id, true);
        // Suprimir el contextmenu nativo que el browser puede disparar tras el long-press
        suppressNextContextMenu = true;
        // Vibrar si está disponible (feedback háptico)
        if (navigator.vibrate) {
          navigator.vibrate(50);
        }
        showContextMenu({
          x: startX,
          y: startY,
          panelId: panelEl.id,
          isPipped: false,
          target: e.target,
          onDetach: toggleRememberedPip
        });
      });
      
      longPressTimers.set(panelEl.id, anular);
    }, { passive: true });
    
    // Cancelar long press si el dedo se mueve
    panelEl.addEventListener('touchmove', (e) => {
      if (longPressTimers.has(panelEl.id)) {
        longPressTimers.get(panelEl.id)();
        longPressTimers.delete(panelEl.id);
      }
      longPressFired.delete(panelEl.id);
    }, { passive: true });
    
    // Cancelar long press si el dedo se levanta
    panelEl.addEventListener('touchend', (e) => {
      if (longPressTimers.has(panelEl.id)) {
        longPressTimers.get(panelEl.id)();
        longPressTimers.delete(panelEl.id);
      }
      // Prevenir click sintético tras long-press (cerraría el menú contextual)
      if (longPressFired.has(panelEl.id)) {
        e.preventDefault();
        longPressFired.delete(panelEl.id);
      }
    }, { passive: false });
    
    panelEl.addEventListener('touchcancel', () => {
      if (longPressTimers.has(panelEl.id)) {
        longPressTimers.get(panelEl.id)();
        longPressTimers.delete(panelEl.id);
      }
      longPressFired.delete(panelEl.id);
    }, { passive: true });
  });
}

/**
 * Calcula la posición inicial de un PiP basada en su posición en el grid del Synthi.
 * @param {string} panelId - ID del panel
 * @returns {{x: number, y: number}} Posición inicial
 */
function getInitialPipPosition(panelId, pipWidth, pipHeight) {
  const { col, fila } = panelDe(panelId) || { col: 0, fila: 0 };
  const cols = 4;
  const rows = 3;
  
  // Calcular posición proporcional en la ventana
  // Dejamos margen para la quickbar (derecha) y bordes
  const marginTop = 60;
  const marginRight = 80;
  const marginBottom = 40;
  const marginLeft = 20;
  
  const availableWidth = window.innerWidth - marginLeft - marginRight;
  const availableHeight = window.innerHeight - marginTop - marginBottom;
  
  const cellWidth = availableWidth / cols;
  const cellHeight = availableHeight / rows;
  
  // Centro de la celda menos la mitad del tamaño del PiP
  const x = marginLeft + (col * cellWidth) + (cellWidth - pipWidth) / 2;
  const y = marginTop + (fila * cellHeight) + (cellHeight - pipHeight) / 2;
  
  return {
    x: Math.max(marginLeft, Math.min(x, window.innerWidth - pipWidth - marginRight)),
    y: Math.max(marginTop, Math.min(y, window.innerHeight - pipHeight - marginBottom))
  };
}

/**
 * Alterna el estado PiP de un panel.
 * @param {string} panelId - ID del panel
 */
export function togglePip(panelId) {
  toggleRememberedPip(panelId);
}

/**
 * Alterna detach/return reutilizando la última geometría detached recordada en la sesión.
 * @param {string} panelId - ID del panel
 */
export function toggleRememberedPip(panelId) {
  if (activePips.has(panelId)) {
    closePip(panelId);
  } else {
    openPip(panelId, getRememberedPipConfig(panelId));
  }
}

/**
 * Obtiene los IDs de los paneles actualmente en modo PiP.
 * @returns {string[]} Array de IDs de paneles abiertos como PiP
 */
export function getOpenPips() {
  return Array.from(activePips.keys());
}

/**
 * Trae un PiP al frente y le da foco.
 * Usado por los atajos de teclado (1-7) cuando el panel está en PiP.
 * @param {string} panelId - ID del panel
 * @returns {boolean} true si el panel estaba en PiP y se enfocó
 */
export function focusPip(panelId) {
  if (!activePips.has(panelId)) return false;
  bringToFront(panelId);
  return true;
}

/**
 * Extrae un panel a modo PiP.
 * @param {string} panelId - ID del panel
 * @param {Object} [restoredConfig] - Configuración guardada para restaurar (posición, tamaño, zoom, scroll, lock)
 */
export function openPip(panelId, restoredConfig = null) {
  const panelEl = document.getElementById(panelId);
  if (!panelEl || activePips.has(panelId)) return;
  const pipConfig = restoredConfig || getRememberedPipConfig(panelId);

  // ── Batch de lecturas ANTES de cualquier mutación DOM ──
  // Leer todas las propiedades de layout de una sola vez para evitar
  // forced reflows intercalados con escrituras.
  // IMPORTANTE: antes de cancelPipTransition, que puede escribir estilos
  // si hay una transición activa (doble-clic rápido).
  const sourceRect = getElementRect(panelEl);
  const naturalW = panelEl.offsetWidth || 760;
  const naturalH = panelEl.offsetHeight || 760;
  
  // ── Fase de escritura ──
  cancelPipTransition(panelId);
  window.dispatchEvent(new CustomEvent('pip:opening', { detail: { panelId } }));
  
  const originalParent = panelEl.parentElement;
  const siblings = Array.from(originalParent.children);
  const originalIndex = siblings.indexOf(panelEl);
  
  // Crear placeholder que ocupa el lugar del panel en el grid
  const placeholder = document.createElement('div');
  placeholder.className = `pip-placeholder${esDeLaRegleta(panelId) ? ' pip-placeholder--regleta' : ''}`;
  placeholder.id = `pip-placeholder-${panelId}`;
  
  // Copiar la posición de grid del panel original
  const panelCol = panelEl.style.getPropertyValue('--panel-col');
  const panelRow = panelEl.style.getPropertyValue('--panel-row');
  if (panelCol) placeholder.style.setProperty('--panel-col', panelCol);
  if (panelRow) placeholder.style.setProperty('--panel-row', panelRow);
  
  placeholder.innerHTML = `
    <div class="pip-placeholder__content">
      <span class="pip-placeholder__title"></span>
      <span class="pip-placeholder__hint">${t('pip.placeholderHint', 'Mantener pulsado para opciones')}</span>
    </div>
  `;
  
  rotularPanel(placeholder.querySelector('.pip-placeholder__title'), panelId);
  
  // Insertar placeholder donde estaba el panel
  panelEl.parentElement.insertBefore(placeholder, panelEl);
  
  // Menú contextual en placeholder: right-click (desktop) + long-press (touch).
  // Unificar lógica de suppressNextContextMenu y preventDefault como en paneles principales
  placeholder.addEventListener('contextmenu', (e) => {
    e.preventDefault();
    e.stopPropagation();
    if (suppressNextContextMenu) {
      suppressNextContextMenu = false;
      return;
    }
    showContextMenu({
      x: e.clientX,
      y: e.clientY,
      panelId,
      isPipped: true,
      target: e.target,
      onAttach: toggleRememberedPip
    });
  });

  // Long press para dispositivos táctiles (iOS Safari no dispara contextmenu)
  let phLongPressTimer = null;
  let phLongPressFired = false;

  placeholder.addEventListener('touchstart', (e) => {
    if (phLongPressTimer) clearTimeout(phLongPressTimer);
    phLongPressFired = false;
    const touch = e.touches[0];
    const sx = touch.clientX;
    const sy = touch.clientY;

    phLongPressTimer = setTimeout(() => {
      phLongPressTimer = null;
      phLongPressFired = true;
      suppressNextContextMenu = true;
      if (navigator.vibrate) navigator.vibrate(50);
      showContextMenu({
        x: sx, y: sy,
        panelId,
        isPipped: true,
        target: e.target,
        onAttach: toggleRememberedPip
      });
    }, LONG_PRESS_DURATION);
  }, { passive: true });

  placeholder.addEventListener('touchmove', () => {
    if (phLongPressTimer) { clearTimeout(phLongPressTimer); phLongPressTimer = null; }
    phLongPressFired = false;
  }, { passive: true });

  placeholder.addEventListener('touchend', (e) => {
    if (phLongPressTimer) { clearTimeout(phLongPressTimer); phLongPressTimer = null; }
    // Prevenir click sintético tras long-press
    if (phLongPressFired) {
      e.preventDefault();
      phLongPressFired = false;
    }
  }, { passive: false });

  placeholder.addEventListener('touchcancel', () => {
    if (phLongPressTimer) { clearTimeout(phLongPressTimer); phLongPressTimer = null; }
    phLongPressFired = false;
  }, { passive: true });
  
  // Crear contenedor PiP
  const pipContainer = document.createElement('div');
  pipContainer.className = 'pip-container pip-container--frameless';
  pipContainer.dataset.panelId = panelId;
  const defaultPipDims = getInitialPipDimensions(panelId);
  const minimo = minimoDe(panelId);
  
  // ── Dimensiones y posición: usar config restaurada o calcular iniciales ──
  let initX, initY, initW, initH, initScale;
  
  if (pipConfig) {
    // Ajustar posición a los límites de la ventana actual
    const maxX = window.innerWidth - pipConfig.width;
    const maxY = window.innerHeight - 40;
    const maxW = window.innerWidth - Math.max(0, pipConfig.x);
    const maxH = window.innerHeight - Math.max(0, pipConfig.y);
    initX = Math.max(0, Math.min(maxX, pipConfig.x));
    initY = Math.max(0, Math.min(maxY, pipConfig.y));
    initW = Math.max(minimo.ancho, Math.min(maxW, pipConfig.width));
    initH = Math.max(minimo.alto, Math.min(maxH, pipConfig.height));
    initScale = pipConfig.scale; // Se clampeará después del reflow
    pipContainer.style.zIndex = pipConfig.zIndex || PIP_Z_INDEX_BASE + activePips.size;
  } else if (isVistaMueble()) {
    // Desde el mueble: delante, centrado y ya a buen tamaño, con su marco
    const libre = zonaLibre();
    const d = tamanoDesplegado(libre, PIP_MARCO,
      { panel: naturalW, alto: naturalH, minimo: minimo.ancho, escalaMax: MAX_SCALE_DESPLEGADO });
    initX = libre.x + d.x;
    initY = libre.y + d.y;
    initW = d.width;
    initH = d.height;
    initScale = d.scale;
    pipContainer.style.zIndex = PIP_Z_INDEX_BASE + activePips.size;
  } else {
    const pipDims = defaultPipDims;
    const initialPos = getInitialPipPosition(panelId, pipDims.width, pipDims.height);
    initX = initialPos.x;
    initY = initialPos.y;
    initW = pipDims.width;
    initH = pipDims.height;
    initScale = pipDims.scale;
    pipContainer.style.zIndex = PIP_Z_INDEX_BASE + activePips.size;
  }
  
  pipContainer.style.left = `${initX}px`;
  pipContainer.style.top = `${initY}px`;
  pipContainer.style.width = `${initW}px`;
  pipContainer.style.height = `${initH}px`;
  const targetRect = { left: initX, top: initY, width: initW, height: initH };
  
  // Barra de título
  const header = document.createElement('div');
  header.className = 'pip-header';
  header.innerHTML = `
    <span class="pip-title"></span>
    <div class="pip-controls">
      <button type="button" class="pip-minimize" aria-label="${t('pip.minimize', 'Minimizar')}" data-tooltip="${t('pip.minimize', 'Minimizar')}">−</button>
      <button type="button" class="pip-maximize" aria-label="${t('pip.maximize', 'Maximizar')}" data-tooltip="${t('pip.maximize', 'Maximizar')}">+</button>
      <button type="button" class="pip-fit" aria-label="${t('pip.fitPanel', 'Ajustar panel')}" data-tooltip="${t('pip.fitPanel', 'Ajustar panel')}">
        <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2.5">
          <rect x="3" y="3" width="18" height="18" rx="2"/>
          <path d="M9 3v18M3 9h18"/>
        </svg>
      </button>
      <button type="button" class="pip-lock" aria-label="${t('pip.lock', 'Bloquear')}" data-tooltip="${t('pip.lock', 'Bloquear')}">
        <svg class="pip-lock__icon-unlocked" viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2.5">
          <rect x="3" y="11" width="18" height="11" rx="2"/>
          <path d="M7 11V7a5 5 0 0 1 10 0"/>
        </svg>
        <svg class="pip-lock__icon-locked" viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2.5">
          <rect x="3" y="11" width="18" height="11" rx="2"/>
          <path d="M7 11V7a5 5 0 0 1 10 0v4"/>
        </svg>
      </button>
      <button type="button" class="pip-close" aria-label="${t('pip.close', 'Cerrar')}" data-tooltip="${t('pip.close', 'Cerrar')}">&times;</button>
    </div>
  `;
  
  rotularPanel(header.querySelector('.pip-title'), panelId);
  
  // Marco: costados de madera, canal negro y barra con el título y la ×
  const marco = document.createElement('div');
  marco.className = 'pip-marco';
  marco.innerHTML = `
    <div class="pip-marco__costado pip-marco__costado--izq"></div>
    <div class="pip-marco__canal pip-marco__canal--izq"></div>
    <div class="pip-marco__barra">
      <span class="pip-marco__titulo"></span>
      <button class="pip-marco__cerrar"></button>
    </div>
    <div class="pip-marco__canal pip-marco__canal--der"></div>
    <div class="pip-marco__costado pip-marco__costado--der"></div>
  `;

  rotularPanel(marco.querySelector('.pip-marco__titulo'), panelId);
  ponerCierre(marco.querySelector('.pip-marco__cerrar'), 'pip.close');

  // Contenedor del contenido con scroll/zoom
  const content = document.createElement('div');
  content.className = 'pip-content';
  
  // Viewport interno para el panel (este hace scroll)
  const viewport = document.createElement('div');
  viewport.className = 'pip-viewport';
  
  // Contenedor interno: 100% del viewport vía CSS. El panel lo llena con
  // transform:scale(). overflow:hidden limita la textura GPU al área visible.
  const viewportInner = document.createElement('div');
  viewportInner.className = 'pip-viewport-inner';
  
  // Mover el panel al contenedor interno. Fijar ancho/alto del panelEl
  // para que no dependa del layout del padre (viewportInner).
  // Así, al redimensionar viewportInner, el panel NO re-layoutea.
  // naturalW / naturalH se leyeron al inicio de openPip (antes de mutar el DOM).
  panelEl.style.width = `${naturalW}px`;
  panelEl.style.height = `${naturalH}px`;
  viewportInner.appendChild(panelEl);
  viewport.appendChild(viewportInner);
  content.appendChild(viewport);
  pipContainer.appendChild(marco);
  pipContainer.appendChild(header);
  pipContainer.appendChild(content);
  
  // Handles de resize: todos preservan proporción de panel detached
  for (const edge of ['right', 'bottom', 'left', 'top']) {
    const edgeHandle = document.createElement('div');
    edgeHandle.className = `pip-resize-edge pip-resize-edge--${edge}`;
    edgeHandle.dataset.edge = edge;
    pipContainer.appendChild(edgeHandle);
  }
  const resizeHandle = document.createElement('div');
  resizeHandle.className = 'pip-resize-handle';
  resizeHandle.dataset.edge = 'corner';
  pipContainer.appendChild(resizeHandle);

  pipLayer.appendChild(pipContainer);
  
  // Estado inicial
  const state = {
    panelId,
    originalParent,
    originalIndex,
    pipContainer,
    panelEl,
    contentEl: content,
    viewportEl: viewport,
    viewportInnerEl: viewportInner,
    x: initX,
    y: initY,
    width: initW,
    height: initH,
    scale: initScale,
    panelWidth: naturalW,
    panelHeight: naturalH,
    viewportWidth: 0,
    viewportHeight: 0,
    previewMode: false,
    previewReady: false,
    previewDirty: true,
    activeZoom: 1,
    sharpMode: false,
    sharpZoomFactor: 1,
    rasterizeTimer: null,
    sharpCommitRaf: null,
    sharpDeferCount: 0,
    previewTimer: null,
    defaultWidth: pipConfig?.defaultWidth || defaultPipDims.width,
    defaultHeight: pipConfig?.defaultHeight || defaultPipDims.height,
    panLocked: Boolean(pipConfig?.panLocked ?? pipConfig?.locked),
    zoomLocked: Boolean(pipConfig?.zoomLocked ?? pipConfig?.locked),
    locked: Boolean(pipConfig?.locked),
    isMaximized: pipConfig?.isMaximized || false,
    // El contenido del panel detached no debe desplazarse dentro del viewport.
    lastScrollLeft: 0,
    lastScrollTop: 0,
    pendingWheelRaf: null,
    pendingWheelPanX: 0,
    pendingWheelPanY: 0,
    pendingWheelMoveX: 0,
    pendingWheelMoveY: 0,
    pendingWheelZoomDelta: 0,
    pendingWheelClientX: null,
    pendingWheelClientY: null,
    pendingDragX: null,
    pendingDragY: null,
    pendingDragRaf: null,
    pendingPinchFactor: 1,
    pendingPinchClientX: null,
    pendingPinchClientY: null,
    pendingPinchPanDx: 0,
    pendingPinchPanDy: 0,
    pendingPinchRaf: null,
    pinchPreviewScale: 1,
    pinchPreviewTx: 0,
    pinchPreviewTy: 0,
    pinchPreviewOriginX: null,
    pinchPreviewOriginY: null,
    wheelPreviewTargetScale: 1
  };

  refreshPipViewportMetrics(state);
  activePips.set(panelId, state);
  ensurePipLockFlags(state);
  rememberPipConfig(panelId, state);
  if (perfMonitor.isEnabled()) {
    perfMonitor.incrementCounter('pip.open');
    perfMonitor.mark('pip:open', { panelId, restored: !!restoredConfig });
  }
  
  if (pipConfig) {
    // ── RESTAURACIÓN: aplicar escala guardada directamente ──
    // refreshPipViewportMetrics ya calcula desde state (sin DOM),
    // así que no necesitamos forzar reflow con offsetHeight.
    state.scale = Math.max(getMinScale(panelId), Math.min(MAX_SCALE, initScale));
    applyPipWheelZoom(panelId, state.scale);
    
    log.debug(`PiP ${panelId} restaurado: scale=${state.scale.toFixed(3)} (saved=${initScale}), size=${initW}x${initH}`);
    
    // Restaurar lock en rAF (tras primer frame de pintura)
    const shouldPanLock = Boolean(pipConfig.panLocked ?? pipConfig.locked);
    const shouldZoomLock = Boolean(pipConfig.zoomLocked ?? pipConfig.locked);
    const appliedScale = state.scale;
    
    requestAnimationFrame(() => {
      // Re-aplicar escala/tamaño con layout definitivo.
      // No leer viewport.scrollLeft (fuerza reflow); el scroll está
      // permanentemente deshabilitado por el listener del viewport.
      applyPipWheelZoom(panelId, appliedScale);
      
      if (shouldPanLock || shouldZoomLock) {
        // Diferir lock al macrotask: eventuales scroll events asíncronos
        // del layout inicial deben resolverse antes de activar el lock.
        setTimeout(() => {
          state.panLocked = shouldPanLock;
          state.zoomLocked = shouldZoomLock;
          ensurePipLockFlags(state);
          updatePipLockUi(state);
          dispatchPipLockChange(panelId, state);
        }, 0);
      }
    });
  } else {
    // ── NUEVO PIP: calcular escala y centrar ──
    // No asignar scrollLeft/scrollTop = 0: el viewport acaba de crearse
    // (ya es 0) y el listener de scroll lo mantiene neutralizado.
    applyPipWheelZoom(panelId, state.scale);
  }
  
  // Event listeners del PiP
  setupPipEvents(pipContainer, panelId);
  updatePipLockUi(state);
  bringToFront(panelId);

  runPipTransition(panelId, {
    state,
    fromRect: sourceRect,
    toRect: targetRect,
    mode: 'enter',
    tilt: inclinacionDePanel(panelId),
    onFinish: () => {
      schedulePipPreviewRefresh(panelId);
      schedulePipRasterize(panelId);
    }
  });
  
  // Marcar panel como pipped para CSS
  panelEl.classList.add('panel--pipped');
  
  log.info(`Panel ${panelId} extraído a PiP`);
  
  // Guardar estado
  savePipState();
  
  // Emitir evento
  window.dispatchEvent(new CustomEvent('pip:open', { detail: { panelId } }));
}

/**
 * Devuelve un panel PiP a su posición original.
 * @param {string} panelId - ID del panel
 */
export function closePip(panelId) {
  const state = activePips.get(panelId);
  if (!state) return;

  // ── Batch de lecturas ANTES de cualquier escritura DOM/estilos ──
  // Leer rects y cachear estado antes de que cancelPipTransition,
  // cancelPendingPipInteraction o resetDetachedPanelPresentation
  // escriban estilos (lo que invalidaría layout).
  const closeFromRect = { left: state.x, top: state.y, width: state.width, height: state.height };
  const panelEl = document.getElementById(panelId);
  if (!panelEl) return;
  const placeholder = document.getElementById(`pip-placeholder-${panelId}`);
  const targetRect = getElementRect(placeholder) || getElementRect(panelEl);

  // ── Fase de escritura ──
  if (state.isClosing) return;
  cancelPipTransition(panelId);
  window.dispatchEvent(new CustomEvent('pip:closing', { detail: { panelId } }));
  rememberPipConfig(panelId, state);
  cancelPendingPipInteraction(state);
  cancelPipRasterize(state);
  clearScheduledPipPreviewRefresh(panelId);
  destroyPipPreviewLayer(panelId);
  // NO resetear zoom/transform del panel aquí: la escala interna debe
  // mantenerse durante la animación de salida para que el contenido no
  // aparezca grande/cortado. Se resetea en onFinish, tras la animación.

  state.isClosing = true;
  state.pipContainer.style.pointerEvents = 'none';
  if (focusedPipId === panelId) {
    focusedPipId = null;
    window.__synthFocusedPip = null;
    dispatchPipFocusChange(null);
  }

  runPipTransition(panelId, {
    state,
    fromRect: closeFromRect,
    toRect: targetRect,
    mode: 'exit',
    tilt: inclinacionDePanel(panelId),
    onFinish: () => {
      panelEl.classList.remove('panel--pipped');

      if (placeholder && placeholder.parentElement) {
        placeholder.parentElement.insertBefore(panelEl, placeholder);
        placeholder.remove();
      } else {
        const { originalParent } = state;
        const currentElements = Array.from(originalParent.children);
        const targetIndex = PANEL_ORDER.indexOf(panelId);

        let insertBefore = null;
        for (const existing of currentElements) {
          const existingId = existing.id.replace('pip-placeholder-', '');
          const existingIndex = PANEL_ORDER.indexOf(existingId);
          if (existingIndex > targetIndex) {
            insertBefore = existing;
            break;
          }
        }

        if (insertBefore) {
          originalParent.insertBefore(panelEl, insertBefore);
        } else {
          originalParent.appendChild(panelEl);
        }
      }

      resetDetachedPanelPresentation(panelEl);

      state.pipContainer.remove();
      activePips.delete(panelId);
      if (perfMonitor.isEnabled()) {
        perfMonitor.incrementCounter('pip.close');
        perfMonitor.mark('pip:close', { panelId });
      }

      focusTopmostPip();
      log.info(`Panel ${panelId} devuelto a viewport`);
      savePipState();
      window.dispatchEvent(new CustomEvent('pip:close', { detail: { panelId } }));
    }
  });
}

/**
 * Cierra todos los PIPs activos.
 */
export function closeAllPips() {
  for (const panelId of activePips.keys()) {
    closePip(panelId);
  }
}

/**
 * Abre todos los paneles como PiP.
 */
export function openAllPips() {
  for (const panel of ALL_PANELS) {
    if (!activePips.has(panel.id)) {
      openPip(panel.id, getRememberedPipConfig(panel.id));
    }
  }
}

/**
 * Alterna todos los paneles entre canvas y PiP reutilizando estados recordados.
 */
export function toggleAllRememberedPips() {
  if (activePips.size > 0) {
    closeAllPips();
  } else {
    openAllPips();
  }
}

/**
 * Configura los eventos de un contenedor PiP.
 * @param {HTMLElement} pipContainer - Contenedor PiP
 * @param {string} panelId - ID del panel
 */
function setupPipEvents(pipContainer, panelId) {
  const header = pipContainer.querySelector('.pip-header');
  const closeBtn = pipContainer.querySelector('.pip-close');
  const maximizeBtn = pipContainer.querySelector('.pip-maximize');
  const minimizeBtn = pipContainer.querySelector('.pip-minimize');
  const fitBtn = pipContainer.querySelector('.pip-fit');
  const lockBtn = pipContainer.querySelector('.pip-lock');
  const resizeHandle = pipContainer.querySelector('.pip-resize-handle');
  
  // Configurar tooltips long-press para táctil en todos los botones del PiP
  setupPipLongPressTooltips(pipContainer);
  
  // Cerrar
  closeBtn.addEventListener('click', () => closePip(panelId));
  const marcoCerrar = pipContainer.querySelector('.pip-marco__cerrar');
  marcoCerrar?.addEventListener('click', () => closePip(panelId));

  // El marco es el asa de la ventana (salvo la ×)
  const marco = pipContainer.querySelector('.pip-marco');
  marco?.addEventListener('pointerdown', (e) => {
    if (e.target.closest('button')) return;
    if (e.button !== undefined && e.button !== 0 && e.pointerType !== 'touch') return;
    startPipWindowDrag(panelId, e, marco);
  });
  
  // Maximizar ventana (crece proporcionalmente hasta borde de pantalla)
  maximizeBtn.addEventListener('click', () => {
    const state = activePips.get(panelId);
    if (!state || isPipPanLocked(state)) return;
    maximizePip(panelId);
  });
  
  // Minimizar ventana (vuelve al tamaño por defecto manteniendo proporción)
  minimizeBtn.addEventListener('click', () => {
    const state = activePips.get(panelId);
    if (!state || isPipPanLocked(state)) return;
    restorePipSize(panelId);
  });
  
  // Ajustar a cuadrado mostrando panel completo
  fitBtn.addEventListener('click', () => {
    const state = activePips.get(panelId);
    if (!state || isPipPanLocked(state)) return;
    fitPanelToSquare(panelId);
  });
  
  // Bloquear/desbloquear
  lockBtn.addEventListener('click', () => {
    const state = activePips.get(panelId);
    if (!state) return;
    setPipLock(panelId, !isPipFullyLocked(state));
  });
  
  // Fallback: si la cabecera reaparece en otro modo, sigue permitiendo arrastre.
  header.addEventListener('pointerdown', (e) => {
    if (e.target.closest('button')) return;
    startPipWindowDrag(panelId, e, header);
  });
  
  // Resize — todos los handles mantienen proporción del panel
  const startResize = (e, edge) => {
    const state = activePips.get(panelId);
    if (state && isPipPanLocked(state)) return;
    e.preventDefault();
    e.stopPropagation();
    dismissPipTransientUi();
    setPipPreviewMode(panelId, true);
    resizingPip = panelId;
    resizeEdge = edge;
    resizePointerId = e.pointerId;
    e.target.setPointerCapture(e.pointerId);
    const viewport = pipContainer.querySelector('.pip-viewport');
    const viewportW = viewport ? viewport.clientWidth : (state.width - PIP_BORDER_SIZE);
    const viewportH = viewport ? viewport.clientHeight : (state.height - PIP_HEADER_HEIGHT - PIP_BORDER_SIZE);
    const scrollX = viewport ? viewport.scrollLeft : 0;
    const scrollY = viewport ? viewport.scrollTop : 0;
    // Sin padding: el panel empieza en (0,0)
    const viewCenterOnPanelX = (scrollX + viewportW / 2) / state.scale;
    const viewCenterOnPanelY = (scrollY + viewportH / 2) / state.scale;
    resizeStart = {
      x: e.clientX,
      y: e.clientY,
      w: state.width,
      h: state.height,
      pipX: state.x,
      pipY: state.y,
      scale: state.scale,
      aspectRatio: state.width / state.height,
      viewCenterX: viewCenterOnPanelX,
      viewCenterY: viewCenterOnPanelY,
      scrollX,
      scrollY
    };
    pipContainer.classList.add('pip-container--resizing');
    bringToFront(panelId);
  };
  
  // Corner handle (proporcional)
  resizeHandle.addEventListener('pointerdown', (e) => startResize(e, 'corner'));
  
  // Edge handles (también proporcionales)
  pipContainer.querySelectorAll('.pip-resize-edge').forEach(edgeEl => {
    edgeEl.addEventListener('pointerdown', (e) => startResize(e, edgeEl.dataset.edge));
  });
  
  // ==========================================================================
  // BLOQUEO DE PROPAGACIÓN AL VIEWPORT GENERAL
  // - Pointer events: fase de BURBUJEO (para que drag/resize funcionen via document)
  // - Touch/dblclick: fase de CAPTURA (para interceptar antes que el viewport)
  // ==========================================================================
  
  // Pointer events en fase de burbujeo
  pipContainer.addEventListener('pointerdown', (e) => {
    e.stopPropagation();
    bringToFront(panelId);
  });
  
  // Durante drag/resize, permitir que los eventos lleguen al document
  pipContainer.addEventListener('pointermove', (e) => {
    if (!draggingPip && !resizingPip) e.stopPropagation();
  });
  
  pipContainer.addEventListener('pointerup', (e) => {
    if (!draggingPip && !resizingPip) e.stopPropagation();
  });
  
  pipContainer.addEventListener('pointercancel', (e) => {
    if (!draggingPip && !resizingPip) e.stopPropagation();
  });
  
  pipContainer.addEventListener('click', (e) => e.stopPropagation());
  
  // Mouse events legacy: bloquear propagación al canvas principal
  pipContainer.addEventListener('mousedown', (e) => e.stopPropagation());
  pipContainer.addEventListener('mouseup', (e) => e.stopPropagation());
  pipContainer.addEventListener('mousemove', (e) => e.stopPropagation());
  
  // Menú contextual personalizado en el contenido PiP (devolver panel + reset)
  pipContainer.addEventListener('contextmenu', (e) => {
    e.preventDefault();
    e.stopPropagation();
    if (calladoEnConcierto(e)) return;
    showContextMenu({
      x: e.clientX,
      y: e.clientY,
      panelId,
      isPipped: true,
      target: e.target,
      onAttach: toggleRememberedPip,
      pipActions: {
        isLocked: () => Boolean(isPipFullyLocked(activePips.get(panelId))),
        toggleLock: () => setPipLock(panelId, !isPipFullyLocked(activePips.get(panelId))),
        maximize: () => maximizePip(panelId),
        restore: () => restorePipSize(panelId),
        fit: () => fitPanelToSquare(panelId)
      }
    });
  });
  
  // dblclick y touch en fase de CAPTURA para interceptar antes que el viewport
  pipContainer.addEventListener('dblclick', (e) => {
    if (!isInteractivePipTarget(e.target) && !calladoEnConcierto(e)) {
      closePip(panelId);
    }
    e.preventDefault();
    e.stopPropagation();
  }, { capture: true });
  
  // Touch events: fase de BURBUJA para que primero los maneje el content (pinch zoom)
  // y luego pipContainer solo hace stopPropagation() para evitar que llegue al canvas global.
  // El preventDefault() para evitar zoom de página se hace en el content, no aquí.
  pipContainer.addEventListener('touchstart', (e) => e.stopPropagation(), { passive: true });
  pipContainer.addEventListener('touchmove', (e) => e.stopPropagation(), { passive: true });
  
  pipContainer.addEventListener('touchcancel', (e) => {
    seVaUnDedo(e);
    e.stopPropagation();
  }, { capture: true, passive: true });
  
  // touchend: bloquear propagación + detectar doble tap
  // IMPORTANTE: fase de BURBUJA (no captura) para que primero se ejecute
  // el touchend de lo de dentro; el gesto lo cierra seVaUnDedo
  let lastTapTime = 0;
  let lastTapX = 0;
  let lastTapY = 0;
  pipContainer.addEventListener('touchend', (e) => {
    e.stopPropagation();
    // Levantar los dedos de un gesto de dos no es un doble toque, aunque caigan cerca
    if (seVaUnDedo(e)) {
      lastTapTime = 0;
      return;
    }
    const now = Date.now();
    const touch = e.changedTouches?.[0];
    const tapX = touch?.clientX ?? 0;
    const tapY = touch?.clientY ?? 0;
    const dist = Math.hypot(tapX - lastTapX, tapY - lastTapY);
    if (now - lastTapTime < 300 && dist < 50 && !isInteractivePipTarget(e.target) && !enConcierto(content)) {
      closePip(panelId);
      e.preventDefault();
    }
    lastTapTime = now;
    lastTapX = tapX;
    lastTapY = tapY;
  }, { passive: false });
  
  // wheel: bloquear propagación al viewport
  pipContainer.addEventListener('wheel', (e) => e.stopPropagation(), { passive: true });

  // Wheel para pan/zoom en el PiP
  // Un solo handler: preventDefault solo en Ctrl+wheel (zoom), pan es pasivo de hecho
  // NOTA: passive:false es necesario porque Ctrl+wheel necesita preventDefault().
  // Chrome reporta Violation pero es intencional y necesario para evitar el zoom del navegador.
  const pipViewport = pipContainer.querySelector('.pip-viewport');
  pipContainer.querySelector('.pip-content').addEventListener('wheel', (e) => {
    queuePipWheelInteraction(panelId, e);
  }, { passive: false });
  
  // Helper: detectar si un elemento es un control interactivo (knobs, pines, etc.)
  const isInteractivePipTarget = (el) => {
    if (!el) return false;
    const selector = [
      '.knob',
      '.knob-inner',
      '.knob-wrapper',
      '.pin-btn',
      '.joystick-pad',
      '.panel7-joystick-pad',
      '.joystick-handle',
      '.output-fader',
      '.output-channel__slider-wrap',
      '.output-channel__switch-wrap',
      '.synth-toggle',
      '.rotary-switch',
      '.toggle-svg-container',
      '.panel-note',
      '.note-editor-toolbar',
      'button',
      'input',
      'select',
      'textarea',
      '[contenteditable="true"]'
    ].join(', ');
    if (el.closest('[data-prevent-pan="true"]')) return true;
    return !!el.closest(selector);
  };
  
  // Gestos táctiles dentro del PiP:
  // - 1 dedo: mover la ventana completa
  // - 2 dedos: pinch-zoom centrado en el punto de pellizco
  // Usa enfoque frame-by-frame con protección anti-jitter (como el canvas principal)
  const content = pipContainer.querySelector('.pip-content');
  const viewport = pipContainer.querySelector('.pip-viewport');
  let lastPinchDist = 0;
  let lastPinchCenterX = 0;
  let lastPinchCenterY = 0;
  // Estado para drag táctil de 1 dedo
  let touchPanId = null;        // touch identifier activo
  let touchPanStartX = 0;
  let touchPanStartY = 0;
  let touchPanWindowX = 0;
  let touchPanWindowY = 0;
  let relevo = null;            // { x, y, t }: el dedo que queda tras un gesto de dos (utils/relevoDeDedo.js)
  let eranDos = false;          // ha habido dos dedos, y aún queda alguno
  let finDelGesto = null;

  /** Desde dónde se mide el pellizco. */
  const medirPellizco = ([a, b]) => {
    lastPinchDist = Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY);
    lastPinchCenterX = (a.clientX + b.clientX) / 2;
    lastPinchCenterY = (a.clientY + b.clientY) / 2;
  };

  /** La ventana sigue desde aquí a este dedo. */
  const cogerConElDedo = (touch, state) => {
    touchPanId = touch.identifier;
    touchPanStartX = touch.clientX;
    touchPanStartY = touch.clientY;
    touchPanWindowX = dragStartPosition.x = state.x;
    touchPanWindowY = dragStartPosition.y = state.y;
  };

  // En toda la ventana, marco incluido: un dedo del pellizco puede caer en él
  pipContainer.addEventListener('touchstart', (e) => {
    if (e.touches.length === 2) {
      // ── Pinch con 2 dedos: lo que hiciera uno solo (moverla, estirarla) se queda donde iba ──
      const state = activePips.get(panelId);
      if (draggingPip === panelId || resizingPip === panelId) handlePointerUp(e);
      if (touchPanId !== null) finalizePendingPipDrag(state, { deactivatePreview: false });
      touchPanId = null;
      relevo = null;
      // En concierto, dos dedos son dos dedos en los mandos, salvo que los dos estén en la chapa. Y que
      // el navegador no los tome por un pellizco suyo: los cancelaría
      if (enConcierto(content) && (isPipZoomLocked(state) || Array.from(e.touches).some(t => esMando(t.target) || !content.contains(t.target)))) {
        e.preventDefault();
        return;
      }
      eranDos = true;
      if (state && isPipZoomLocked(state)) return;
      e.preventDefault();
      clearTimeout(finDelGesto);
      gestureInProgress = true;
      window.__synthPipGestureActive = true;
      // Ocultar tooltips de controles interactivos (ej. joystick pad)
      // para que cancelen drag y no muevan el handle durante el pinch
      document.dispatchEvent(new Event('synth:dismissTooltips'));
      medirPellizco(e.touches);
      // Cachear rect del contenedor para transformOrigin (evita layout flush en touchmove)
      if (state) {
        const rect = state.pipContainer.getBoundingClientRect();
        state.pendingPinchFactor = 1;
        state.pinchPreviewScale = 1;
        state.pinchPreviewTx = 0;
        state.pinchPreviewTy = 0;
        state.pinchPreviewOriginX = lastPinchCenterX - rect.left;
        state.pinchPreviewOriginY = lastPinchCenterY - rect.top;
        state.pipContainer.style.transformOrigin =
          `${state.pinchPreviewOriginX}px ${state.pinchPreviewOriginY}px`;
        // Límites de escala visual para el preview CSS transform.
        // Mínimo: el contenedor no puede ser menor que el de su panel.
        const minimo = minimoDe(panelId);
        state._pinchVisMinScale = Math.max(
          minimo.ancho / Math.max(state.width, 1),
          minimo.alto / Math.max(state.height, 1)
        );
        // Máximo: la escala interna del panel no puede superar MAX_SCALE
        state._pinchVisMaxScale = MAX_SCALE / Math.max(state.scale, 0.01);
      }
    } else if (e.touches.length === 1 && touchPanId === null && content.contains(e.target)) {
      // ── Drag de ventana con 1 dedo ──
      const state = activePips.get(panelId);
      if (!state || isPipPanLocked(state)) return;
      // Junto al borde la está estirando (el pointerdown llega antes)
      if (resizingPip === panelId) return;
      // No iniciar pan si el target es un control interactivo
      if (isInteractivePipTarget(e.touches[0].target)) return;
      cogerConElDedo(e.touches[0], state);
    }
  }, { passive: false });
  
  pipContainer.addEventListener('touchmove', (e) => {
    if (e.touches.length === 2 && lastPinchDist > 0) {
      // ── Pinch-zoom con 2 dedos ──
      const state = activePips.get(panelId);
      if (state && isPipZoomLocked(state)) return;
      e.preventDefault();
      e.stopPropagation();
      // No llamar a setPipPreviewMode aquí: ya se activó en touchstart.
      // Repetirlo en cada touchmove fuerza classList/cancelRasterize innecesarios.
      const dx = e.touches[0].clientX - e.touches[1].clientX;
      const dy = e.touches[0].clientY - e.touches[1].clientY;
      const currentDist = Math.hypot(dx, dy);
      const pinchClientX = (e.touches[0].clientX + e.touches[1].clientX) / 2;
      const pinchClientY = (e.touches[0].clientY + e.touches[1].clientY) / 2;
      const panDx = pinchClientX - lastPinchCenterX;
      const panDy = pinchClientY - lastPinchCenterY;
      
      // Protección: amortiguar cuando los dedos están muy juntos, sin crear
      // una meseta dura de zoom al cruzar un umbral fijo.
      const stabilizedBase = Math.max((currentDist + lastPinchDist) * 0.5, PIP_MIN_PINCH_DIST);
      const zoomFactor = 1 + ((currentDist - lastPinchDist) / stabilizedBase);
      
      // Limitar cambio máximo de zoom por frame
      const clampedFactor = Math.max(1 - PIP_MAX_ZOOM_DELTA, Math.min(1 + PIP_MAX_ZOOM_DELTA, zoomFactor));
      
      lastPinchDist = currentDist;
      lastPinchCenterX = pinchClientX;
      lastPinchCenterY = pinchClientY;
      
      if (!state) return;
      
      // Acumular factor de zoom y pan para preview GPU-only
      state.pendingPinchClientX = pinchClientX;
      state.pendingPinchClientY = pinchClientY;
      state.pendingPinchPanDx += panDx;
      state.pendingPinchPanDy += panDy;

      // Escala visual acumulada
      state.pinchPreviewScale = (state.pinchPreviewScale || 1) * clampedFactor;
      // Clamp visual (límites pre-calculados en touchstart — sin reads de layout)
      state.pinchPreviewScale = Math.max(
        state._pinchVisMinScale ?? 0.01,
        Math.min(state._pinchVisMaxScale ?? MAX_SCALE, state.pinchPreviewScale)
      );
      state.pendingPinchFactor = state.pinchPreviewScale;

      // Traslación acumulada
      state.pinchPreviewTx = (state.pinchPreviewTx || 0) + panDx;
      state.pinchPreviewTy = (state.pinchPreviewTy || 0) + panDy;

      // Aplicar transform directo (sin RAF): style.transform es compositor-only,
      // no provoca layout/paint. Ir por RAF añadiría 1 frame de latencia (8-16ms).
      state.pipContainer.style.transform =
        `translate3d(${state.pinchPreviewTx}px, ${state.pinchPreviewTy}px, 0) scale(${state.pinchPreviewScale})`;
    } else if (e.touches.length === 1 && eranDos && touchPanId === null) {
      // El otro se ha levantado fuera de la ventana, y aquí no ha llegado
      seVaUnDedo(e);
    } else if (e.touches.length === 1 && touchPanId !== null) {
      // ── Drag de ventana con 1 dedo ──
      // Buscar el touch activo por su identifier
      const touch = Array.from(e.touches).find(t => t.identifier === touchPanId);
      if (!touch) return;
      const state = activePips.get(panelId);
      if (!state || isPipPanLocked(state)) return;
      e.preventDefault();
      if (relevo) {
        if (!mueveElQueQueda(relevo, touch.clientX, touch.clientY, e.timeStamp)) return;
        relevo = null;
        cogerConElDedo(touch, state);
        return;
      }
      setPipPreviewMode(panelId, true);
      const dx = touch.clientX - touchPanStartX;
      const dy = touch.clientY - touchPanStartY;
      const clampedPosition = clampPipPosition(touchPanWindowX + dx, touchPanWindowY + dy, state.width, state.height);
      state.pendingDragX = clampedPosition.x;
      state.pendingDragY = clampedPosition.y;
      schedulePendingPipDrag(panelId);
      schedulePipStateSave();
    }
  }, { passive: false });
  
  /**
   * Se levanta un dedo, o se pierde. Si eran dos, el que queda sigue moviendo la ventana, caiga donde caiga.
   * @returns {boolean} si era de un gesto de dos
   */
  function seVaUnDedo(e) {
    const state = activePips.get(panelId);
    const eran = eranDos;
    // Si se ha soltado un tercero, el pellizco sigue con los otros dos: lo medido era entre los de antes
    if (e.touches.length === 2 && lastPinchDist > 0) medirPellizco(e.touches);
    if (e.touches.length < 2) {
      // Commitear el pinch-zoom acumulado (resize real, una sola vez)
      commitPendingPinchZoom(panelId);
      lastPinchDist = 0;
      // Programar rasterización nítida si procede (commit ya limpió transform)
      setPipPreviewMode(panelId, false);
    }
    // Resetear pan de 1 dedo si el touch que se levantó es el que estaba paneando
    if (touchPanId !== null && !Array.from(e.touches).some(t => t.identifier === touchPanId)) {
      finalizePendingPipDrag(state, { deactivatePreview: false });
      touchPanId = null;
      relevo = null;
      savePipState();
    }
    const queda = e.touches.length === 1 && pipContainer.contains(e.touches[0].target) ? e.touches[0] : null;
    if (eran && queda && state && !isPipPanLocked(state)) {
      cogerConElDedo(queda, state);
      relevo = { x: queda.clientX, y: queda.clientY, t: e.timeStamp };
    }
    if (e.touches.length < 2 && !queda) {
      eranDos = false;
      // Hasta que no queda ninguno sigue siendo un gesto: si no, el mando que hubiera debajo se movería.
      // Con delay para que el momentum scroll termine
      clearTimeout(finDelGesto);
      finDelGesto = setTimeout(() => {
        gestureInProgress = false;
        window.__synthPipGestureActive = false;
      }, 500);
    }
    return eran;
  }
  
  // Neutralizar cualquier scroll interno residual y guardar estado
  if (viewport) {
    let scrollSaveTimeout = null;
    viewport.addEventListener('scroll', () => {
      viewport.scrollLeft = 0;
      viewport.scrollTop = 0;
      const state = activePips.get(panelId);
      if (!state) return;
      state.lastScrollLeft = 0;
      state.lastScrollTop = 0;
      if (_isRestoring || gestureInProgress) return;
      if (scrollSaveTimeout) clearTimeout(scrollSaveTimeout);
      scrollSaveTimeout = setTimeout(() => {
        if (!gestureInProgress && !_isRestoring) {
          savePipState();
        }
      }, 500);
    }, { passive: true });
  }
  
  // ── Ratón/pen dentro del contenido ──
  // Click izquierdo en fondo no interactivo o click central → mover la ventana flotante.
  // El drag táctil se gestiona con touch events (arriba) para evitar conflictos con pines y controles.
  
  content.addEventListener('pointerdown', (e) => {
    // El touch se gestiona con touchstart/touchmove, salvo estirarla por la chapa que hay junto al
    // borde. Donde hay un mando manda él: en un móvil, los bordes tapaban los de las orillas
    if (e.pointerType === 'touch') {
      if (!e.isPrimary || isInteractivePipTarget(e.target) || esMando(e.target) || e.target.closest('.voltmeter')) return;
      const borde = bordeEn(content.getBoundingClientRect(), e.clientX, e.clientY);
      if (borde) startResize(e, borde);
      return;
    }
    const state = activePips.get(panelId);
    if (!state || isPipPanLocked(state)) return;

    const targetIsInteractive = isInteractivePipTarget(e.target);
    const isMiddle = e.button === 1;
    const isLeft = e.button === 0;
    if (!isMiddle && !isLeft) return;

    const wantsWindowDrag = isMiddle || (isLeft && !targetIsInteractive);

    if (!wantsWindowDrag) return;
    if (wantsWindowDrag) {
      startPipWindowDrag(panelId, e, content);
      return;
    }
  });
}

/**
 * Maneja el movimiento del puntero para drag/resize.
 * @param {PointerEvent} e
 */
function handlePointerMove(e) {
  if (draggingPip) {
    const state = activePips.get(draggingPip);
    if (!state || isPipPanLocked(state)) return;
    setPipPreviewMode(draggingPip, true);

    const clampedPosition = clampPipPosition(e.clientX - dragOffset.x, e.clientY - dragOffset.y, state.width, state.height);
    const newX = clampedPosition.x;
    const newY = clampedPosition.y;

    state.pendingDragX = newX;
    state.pendingDragY = newY;
    schedulePendingPipDrag(draggingPip);
  }
  
  if (resizingPip) {
    const state = activePips.get(resizingPip);
    if (!state) return;
    setPipPreviewMode(resizingPip, true);
    
    const dx = e.clientX - resizeStart.x;
    const dy = e.clientY - resizeStart.y;
    
    let newW = resizeStart.w;
    let newH = resizeStart.h;
    let newX = resizeStart.pipX;
    let newY = resizeStart.pipY;
    const ar = resizeStart.aspectRatio;
    
    if (resizeEdge === 'corner') {
      // Esquina: resize proporcional proyectando el desplazamiento sobre la
      // diagonal del aspect ratio. Esto da un movimiento continuo sin saltos.
      // Vector diagonal unitario: (1, 1/ar) normalizado
      const invAr = 1 / ar;
      const diagLen = Math.hypot(1, invAr);
      // Proyectar (dx, dy) sobre la dirección diagonal
      const proj = (dx * 1 + dy * invAr) / diagLen;
      // Convertir la proyección escalar a delta de ancho
      newW = resizeStart.w + proj * (1 / diagLen);
      newH = newW / ar;
    } else if (resizeEdge === 'right') {
      newW = resizeStart.w + dx;
      newH = newW / ar;
    } else if (resizeEdge === 'bottom') {
      newH = resizeStart.h + dy;
      newW = newH * ar;
    } else if (resizeEdge === 'left') {
      newW = resizeStart.w - dx;
      newH = newW / ar;
      newX = resizeStart.pipX + resizeStart.w - newW;
    } else if (resizeEdge === 'top') {
      newH = resizeStart.h - dy;
      newW = newH * ar;
      newY = resizeStart.pipY + resizeStart.h - newH;
    }
    
    // ── Límite mínimo de tamaño ──
    // El contenedor no puede ser más pequeño que lo que getMinScale() requiere,
    // igual que con Ctrl+rueda / Ctrl+-. Así el fondo nunca se recorta.
    const { panelWidth: rPW, panelHeight: rPH } = ensurePanelMetrics(state);
    const minScale = getMinScale(resizingPip);
    const minimo = minimoDe(resizingPip);
    const minW = Math.max(minimo.ancho, Math.round(rPW * minScale) + PIP_BORDER_SIZE);
    const minH = Math.max(minimo.alto, Math.round(rPH * minScale) + PIP_HEADER_HEIGHT + PIP_BORDER_SIZE);

    if (newW < minW) {
      newW = minW;
      newH = newW / ar;
      if (resizeEdge === 'left') {
        newX = resizeStart.pipX + resizeStart.w - newW;
      }
    }
    if (newH < minH) {
      newH = minH;
      newW = newH * ar;
      if (resizeEdge === 'top') {
        newY = resizeStart.pipY + resizeStart.h - newH;
      }
    }
    
    state.width = newW;
    state.height = newH;
    const clampedPosition = clampPipPosition(newX, newY, newW, newH);
    state.x = clampedPosition.x;
    state.y = clampedPosition.y;
    state.pipContainer.style.width = `${newW}px`;
    state.pipContainer.style.height = `${newH}px`;
    state.pipContainer.style.left = `${state.x}px`;
    state.pipContainer.style.top = `${state.y}px`;
    
    const scaleFactor = newW / resizeStart.w;
    const baseScale = resizeStart.scale || state.scale;
    const newScale = Math.max(minScale, Math.min(MAX_SCALE, baseScale * scaleFactor));

    updatePipScale(resizingPip, newScale, false);
    refreshPipViewportMetrics(state);
    // No resetear scrollLeft/scrollTop: el paneo interno está
    // permanentemente deshabilitado y asignar scroll fuerza reflow.
  }
}

/**
 * Finaliza drag/resize.
 * @param {PointerEvent} e
 */
function handlePointerUp(e) {
  let stateChanged = false;
  
  if (draggingPip) {
    const state = activePips.get(draggingPip);
    if (state) {
      state.pipContainer.classList.remove('pip-container--dragging');
      finalizePendingPipDrag(state);
      // Liberar pointer capture
      if (dragPointerId !== null && dragCaptureEl) {
        try { dragCaptureEl.releasePointerCapture(dragPointerId); } catch (_) { /* ignore */ }
      }
      stateChanged = true;
    }
    draggingPip = null;
    dragPointerId = null;
    dragCaptureEl = null;
  }
  
  if (resizingPip) {
    const state = activePips.get(resizingPip);
    if (state) {
      state.pipContainer.classList.remove('pip-container--resizing');
      setPipPreviewMode(resizingPip, false);
      // Liberar pointer capture del handle activo (esquina o borde)
      if (resizePointerId !== null) {
        try {
          const activeEl = state.pipContainer.querySelector(`[data-edge="${resizeEdge}"]`);
          if (activeEl) activeEl.releasePointerCapture(resizePointerId);
        } catch (_) { /* ignore */ }
      }
      stateChanged = true;
    }
    resizingPip = null;
    resizePointerId = null;
    resizeEdge = 'corner';
  }
  
  // Guardar estado después de drag/resize
  if (stateChanged) {
    savePipState();
  }
}

/**
 * Maximiza la ventana PiP proporcionalmente hasta que un eje alcance el borde de la pantalla.
 * Mantiene la proporción de lados actual del usuario.
 * @param {string} panelId - ID del panel
 */
function maximizePip(panelId) {
  const state = activePips.get(panelId);
  if (!state || isPipPanLocked(state)) return;
  
  const margin = 20; // Margen en píxeles desde los bordes
  const libre = zonaLibre();
  const maxW = libre.ancho - margin * 2;
  const maxH = libre.alto - margin * 2;
  
  // Proporción del VIEWPORT (sin header ni bordes) para preservar la forma real
  const vpW = state.width - PIP_BORDER_SIZE;
  const vpH = state.height - PIP_HEADER_HEIGHT - PIP_BORDER_SIZE;
  const vpRatio = vpW / vpH; // 1.0 si es cuadrado
  
  // Espacio disponible para el viewport dentro del contenedor máximo
  const maxVpW = maxW - PIP_BORDER_SIZE;
  const maxVpH = maxH - PIP_HEADER_HEIGHT - PIP_BORDER_SIZE;
  
  // Calcular viewport máximo manteniendo proporción
  let newVpW, newVpH;
  if (vpRatio >= maxVpW / maxVpH) {
    newVpW = maxVpW;
    newVpH = Math.round(newVpW / vpRatio);
  } else {
    newVpH = maxVpH;
    newVpW = Math.round(newVpH * vpRatio);
  }
  
  // Reconstruir dimensiones del contenedor desde el viewport
  let newW = newVpW + PIP_BORDER_SIZE;
  let newH = newVpH + PIP_HEADER_HEIGHT + PIP_BORDER_SIZE;
  
  // Mantener posición actual pero ajustar si se sale de pantalla
  const { x: newX, y: newY } = dentroDeLoLibre(state.x, state.y, newW, newH);
  
  // Calcular nueva escala proporcional al cambio de tamaño
  // Para que se vea la misma porción de panel, la escala escala con el tamaño
  const oldW = state.width;
  const sizeFactor = newW / oldW;
  const oldScale = state.scale;
  // Calcular minScale con las NUEVAS dimensiones del viewport (no las actuales)
  const panelEl = document.getElementById(panelId);
  const panelWidth = panelEl?.offsetWidth || 760;
  const panelHeight = panelEl?.offsetHeight || 760;
  const newViewportW = newW - PIP_BORDER_SIZE;
  const newViewportH = newH - PIP_HEADER_HEIGHT - PIP_BORDER_SIZE;
  // Cover: el marco nunca puede superar al panel visible sin que este crezca.
  const coverScale = getPipCoverScale(newViewportW, newViewportH, panelWidth, panelHeight);
  const newScale = Math.max(coverScale, Math.min(MAX_SCALE, oldScale * sizeFactor));
  
  // Aplicar nuevo tamaño y posición
  state.width = newW;
  state.height = newH;
  state.x = newX;
  state.y = newY;
  state.isMaximized = true;
  state.pipContainer.style.width = `${newW}px`;
  state.pipContainer.style.height = `${newH}px`;
  state.pipContainer.style.left = `${newX}px`;
  state.pipContainer.style.top = `${newY}px`;
  
  // Actualizar escala — usar cover para evitar espacios en blanco
  updatePipScale(panelId, newScale, false);
  
  // Sin paneo interno: mantener scroll a cero
  const viewport = state.pipContainer.querySelector('.pip-viewport');
  if (viewport) {
    viewport.scrollLeft = 0;
    viewport.scrollTop = 0;
  }
  
  savePipState();
  log.debug(`PiP ${panelId} maximizado a ${newW}x${newH} (escala ${oldScale.toFixed(2)} → ${newScale.toFixed(2)})`);
}

/**
 * Restaura la ventana PiP a su tamaño por defecto, manteniendo la proporción actual.
 * @param {string} panelId - ID del panel
 */
function restorePipSize(panelId) {
  const state = activePips.get(panelId);
  if (!state || isPipPanLocked(state)) return;
  
  // Proporción del VIEWPORT (sin header ni bordes) para preservar la forma real
  const vpW = state.width - PIP_BORDER_SIZE;
  const vpH = state.height - PIP_HEADER_HEIGHT - PIP_BORDER_SIZE;
  const vpRatio = vpW / vpH; // 1.0 si es cuadrado
  
  // Dimensiones por defecto del viewport (basadas en el tamaño actual de ventana)
  const currentDefaults = getInitialPipDimensions(panelId);
  const minimo = minimoDe(panelId);
  const defVpW = currentDefaults.width - PIP_BORDER_SIZE;
  const defVpH = currentDefaults.height - PIP_HEADER_HEIGHT - PIP_BORDER_SIZE;
  const defVpRatio = defVpW / defVpH;
  
  // Ajustar viewport por defecto a la proporción actual
  let newVpW, newVpH;
  if (vpRatio >= defVpRatio) {
    newVpW = defVpW;
    newVpH = Math.round(newVpW / vpRatio);
    if (newVpH < minimo.alto - PIP_HEADER_HEIGHT - PIP_BORDER_SIZE) {
      newVpH = minimo.alto - PIP_HEADER_HEIGHT - PIP_BORDER_SIZE;
      newVpW = Math.round(newVpH * vpRatio);
    }
  } else {
    newVpH = defVpH;
    newVpW = Math.round(newVpH * vpRatio);
    if (newVpW < minimo.ancho - PIP_BORDER_SIZE) {
      newVpW = minimo.ancho - PIP_BORDER_SIZE;
      newVpH = Math.round(newVpW / vpRatio);
    }
  }
  
  // Reconstruir dimensiones del contenedor desde el viewport
  let newW = newVpW + PIP_BORDER_SIZE;
  let newH = newVpH + PIP_HEADER_HEIGHT + PIP_BORDER_SIZE;
  
  // Calcular nueva escala proporcional al cambio de tamaño
  const oldW = state.width;
  const sizeFactor = newW / oldW;
  const oldScale = state.scale;
  // Calcular minScale con las NUEVAS dimensiones del viewport (no las actuales)
  const panelEl = document.getElementById(panelId);
  const panelWidth = panelEl?.offsetWidth || 760;
  const panelHeight = panelEl?.offsetHeight || 760;
  const newViewportW = newW - PIP_BORDER_SIZE;
  const newViewportH = newH - PIP_HEADER_HEIGHT - PIP_BORDER_SIZE;
  const coverScale = getPipCoverScale(newViewportW, newViewportH, panelWidth, panelHeight);
  const newScale = Math.max(coverScale, Math.min(MAX_SCALE, oldScale * sizeFactor));
  
  // Mantener posición pero ajustar si se sale de pantalla
  let newX = state.x;
  let newY = state.y;
  if (newX + newW > window.innerWidth) newX = Math.max(0, window.innerWidth - newW);
  if (newY + newH > window.innerHeight) newY = Math.max(0, window.innerHeight - newH);
  
  // Aplicar nuevo tamaño
  state.width = newW;
  state.height = newH;
  state.x = newX;
  state.y = newY;
  state.isMaximized = false;
  state.pipContainer.style.width = `${newW}px`;
  state.pipContainer.style.height = `${newH}px`;
  state.pipContainer.style.left = `${newX}px`;
  state.pipContainer.style.top = `${newY}px`;
  
  // Actualizar escala — usar contain para que se vea completo
  updatePipScale(panelId, newScale, false);
  
  // Sin paneo interno: mantener scroll a cero
  const viewport = state.pipContainer.querySelector('.pip-viewport');
  if (viewport) {
    viewport.scrollLeft = 0;
    viewport.scrollTop = 0;
  }
  
  savePipState();
  log.debug(`PiP ${panelId} restaurado a ${newW}x${newH} (escala ${oldScale.toFixed(2)} → ${newScale.toFixed(2)})`);
}

/**
 * Ajusta la ventana PiP a la forma del panel (casi todos, cuadrados), para que se vea entero,
 * usando el eje que menos sitio da como referencia para caber en pantalla.
 * @param {string} panelId - ID del panel
 */
function fitPanelToSquare(panelId) {
  const state = activePips.get(panelId);
  if (!state || isPipPanLocked(state)) return;
  
  const panelEl = document.getElementById(panelId);
  const { ancho, alto } = panelDe(panelId) ?? { ancho: LADO, alto: LADO };
  const panelWidth = panelEl?.offsetWidth || ancho;
  const panelHeight = panelWidth * alto / ancho;
  
  // El eje que menos sitio da
  const viewportW = state.width - PIP_BORDER_SIZE;
  const viewportH = state.height - PIP_HEADER_HEIGHT - PIP_BORDER_SIZE;
  const containScale = Math.min(viewportW / panelWidth, viewportH / panelHeight);

  // Tamaño de la ventana PiP: la forma del panel, a esa escala
  const minimo = minimoDe(panelId);
  const newW = Math.max(minimo.ancho, Math.round(panelWidth * containScale) + PIP_BORDER_SIZE);
  const newH = Math.max(minimo.alto, Math.round(panelHeight * containScale) + PIP_HEADER_HEIGHT + PIP_BORDER_SIZE);

  // Centrar en la posición actual
  let newX = state.x + (state.width - newW) / 2;
  let newY = state.y + (state.height - newH) / 2;
  
  // Asegurar que no se sale de pantalla
  ({ x: newX, y: newY } = dentroDeLoLibre(newX, newY, newW, newH));
  
  // Aplicar nuevo tamaño
  const oldScale = state.scale;
  state.width = newW;
  state.height = newH;
  state.x = newX;
  state.y = newY;
  state.pipContainer.style.width = `${newW}px`;
  state.pipContainer.style.height = `${newH}px`;
  state.pipContainer.style.left = `${newX}px`;
  state.pipContainer.style.top = `${newY}px`;
  
  // Escala: el panel debe cubrir el viewport completo
  const finalViewportW = newW - PIP_BORDER_SIZE;
  const finalViewportH = newH - PIP_HEADER_HEIGHT - PIP_BORDER_SIZE;
  const fitScale = getPipCoverScale(finalViewportW, finalViewportH, panelWidth, panelHeight);
  
  updatePipScale(panelId, fitScale, false);
  
  // Centrar scroll (el panel es más pequeño que el viewport, scroll = 0)
  const viewport = state.pipContainer.querySelector('.pip-viewport');
  if (viewport) {
    viewport.scrollLeft = 0;
    viewport.scrollTop = 0;
  }
  
  savePipState();
  log.debug(`PiP ${panelId} ajustado a su forma ${newW}x${newH} (escala ${oldScale.toFixed(2)} → ${fitScale.toFixed(2)})`);
}

/**
 * Trae un PiP al frente (mayor z-index).
 * @param {string} panelId - ID del panel
 */
function bringToFront(panelId) {
  const maxZ = Math.max(PIP_Z_INDEX_BASE, ...Array.from(activePips.values()).map(s => parseInt(s.pipContainer.style.zIndex) || PIP_Z_INDEX_BASE));
  const state = activePips.get(panelId);
  if (state) {
    state.pipContainer.style.zIndex = maxZ + 1;
  }
  // Registrar como PiP con foco (para zoom global con Ctrl+/-)
  focusedPipId = panelId;
  window.__synthFocusedPip = panelId;
  dispatchPipFocusChange(panelId);
}

/**
 * Actualiza la escala del panel dentro del PiP.
 * @param {string} panelId - ID del panel
 * @param {number} newScale - Nueva escala
 * @param {boolean} [persist=true] - Si se debe guardar el estado
 */
function updatePipScale(panelId, newScale, persist = true) {
  const t0 = perfMonitor.isEnabled() ? performance.now() : 0;
  const state = activePips.get(panelId);
  if (!state) return;

  const previousScale = state.scale || 1;
  state.scale = newScale;
  const panelEl = state.panelEl || document.getElementById(panelId);
  if (!panelEl) return;

  state.panelEl = panelEl;

  if (Math.abs(newScale - previousScale) > 0.0001) {
    state.sharpMode = false;
    state.activeZoom = 1;
    panelEl.style.zoom = '';
  }

  // Obtener tamaño real del panel (760x760 normalmente)
  const { panelWidth, panelHeight } = ensurePanelMetrics(state);

  let effectiveZoom = 1;
  // Firefox no soporta CSS zoom correctamente — desactivar sharp rasterize
  const isFirefox = window.__synthIsFirefox;
  if (pipSharpRasterizeEnabled && !isFirefox && state.sharpMode && !state.previewMode) {
    effectiveZoom = Math.min(state.sharpZoomFactor || 1, Math.max(1, newScale));
  }
  const visualScale = newScale / effectiveZoom;
  
  // Aplicar escala al panel: transform:scale() es compositor-only,
  // no cambia el layout del subtree SVG (~17k nodos).
  // viewportInner usa width:100%;height:100% en CSS — no necesita JS.
  panelEl.style.zoom = effectiveZoom > 1 ? String(effectiveZoom) : '';
  panelEl.style.transform = `scale(${visualScale})`;
  panelEl.style.transformOrigin = '0 0';
  // Las cabeceras fijas de las matrices siguen a la escala de la PiP
  actualizarCabeceras();
  
  // Guardar estado después de cambiar zoom
  if (persist) {
    schedulePipStateSave();
  }

  if (perfMonitor.isEnabled()) {
    perfMonitor.incrementCounter('pip.updateScale');
    perfMonitor.recordDuration('pip.updateScale', performance.now() - t0, {
      panelId,
      newScale,
      effectiveZoom,
      persist
    });
  }
}

/**
 * Verifica si un panel está en modo PiP.
 * @param {string} panelId - ID del panel
 * @returns {boolean}
 */
export function isPipped(panelId) {
  return activePips.has(panelId);
}

/**
 * Estado de locks del PiP enfocado.
 * @returns {{panelId: string|null, hasFocusedPip: boolean, panLocked: boolean, zoomLocked: boolean, locked: boolean}}
 */
export function getFocusedPipLockState() {
  if (!focusedPipId || !activePips.has(focusedPipId)) {
    return {
      panelId: null,
      hasFocusedPip: false,
      panLocked: false,
      zoomLocked: false,
      locked: false
    };
  }

  const state = activePips.get(focusedPipId);
  return {
    panelId: focusedPipId,
    hasFocusedPip: true,
    panLocked: isPipPanLocked(state),
    zoomLocked: isPipZoomLocked(state),
    locked: isPipFullyLocked(state)
  };
}

export function setFocusedPipPanLocked(enabled) {
  if (!focusedPipId || !activePips.has(focusedPipId)) return false;
  return setPipPanLocked(focusedPipId, enabled);
}

export function setFocusedPipZoomLocked(enabled) {
  if (!focusedPipId || !activePips.has(focusedPipId)) return false;
  return setPipZoomLocked(focusedPipId, enabled);
}

/**
 * Obtiene los IDs de todos los paneles en modo PiP.
 * @returns {string[]}
 */
export function getActivePips() {
  return Array.from(activePips.keys());
}

// ═══════════════════════════════════════════════════════════════════════════════
// PERSISTENCIA DE ESTADO
// ═══════════════════════════════════════════════════════════════════════════════

/**
 * Serializa el estado actual de todos los PiPs para guardarlo.
 * @returns {Array} Array de objetos con el estado de cada PiP
 */
export function serializePipState() {
  const states = [];
  for (const [panelId, state] of activePips) {
    states.push({
      panelId,
      x: state.x,
      y: state.y,
      width: state.width,
      height: state.height,
      scale: state.scale,
      scrollX: 0,
      scrollY: 0,
      zIndex: parseInt(state.pipContainer.style.zIndex) || PIP_Z_INDEX_BASE,
      locked: isPipFullyLocked(state),
      panLocked: isPipPanLocked(state),
      zoomLocked: isPipZoomLocked(state),
      isMaximized: state.isMaximized || false,
      defaultWidth: state.defaultWidth,
      defaultHeight: state.defaultHeight
    });
  }
  return states;
}

/**
 * Guarda el estado de los PiPs en localStorage.
 */
export function savePipState() {
  if (_pipStateSaveTimer) {
    clearTimeout(_pipStateSaveTimer);
    _pipStateSaveTimer = null;
  }
  // No guardar durante restauración (openPip llama a savePipState con datos iniciales)
  if (_isRestoring) return;
  
  // Verificar si está habilitado recordar disposición visual
  const remember = localStorage.getItem(STORAGE_KEYS.REMEMBER_VISUAL_LAYOUT);
  if (remember !== 'true') return;
  
  const state = serializePipState();
  try {
    localStorage.setItem(STORAGE_KEYS.PIP_STATE, JSON.stringify(state));
    log.debug('Estado PiP guardado:', state.length, 'paneles');
  } catch (e) {
    log.warn('No se pudo guardar estado PiP:', e);
  }
}

/**
 * Restaura el estado de los PiPs desde localStorage.
 * Debe llamarse después de que los paneles estén en el DOM.
 */
export function restorePipState() {
  // Verificar si está habilitado recordar disposición visual
  const remember = localStorage.getItem(STORAGE_KEYS.REMEMBER_VISUAL_LAYOUT);
  if (remember !== 'true') return;
  
  try {
    const saved = localStorage.getItem(STORAGE_KEYS.PIP_STATE);
    if (!saved) return;
    
    const states = JSON.parse(saved);
    if (!Array.isArray(states) || states.length === 0) return;
    
    log.info('Restaurando', states.length, 'paneles PiP');
    
    // Bloquear saves intermedios durante la restauración
    _isRestoring = true;
    
    for (const savedState of states) {
      rememberPipConfig(savedState.panelId, savedState);
      const panelEl = document.getElementById(savedState.panelId);
      if (!panelEl) {
        log.warn('Panel no encontrado para restaurar:', savedState.panelId);
        continue;
      }
      
      // Abrir PiP directamente con la configuración guardada
      // (openPip se encarga de aplicar dimensiones, escala, scroll y lock)
      openPip(savedState.panelId, savedState);
    }
    
    // Desbloquear saves después de que los rAF de restauración terminen
    // Doble rAF: el primero es el de openPip (scale+scroll+lock),
    // el segundo garantiza que ya terminó
    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        _isRestoring = false;
        savePipState();
        log.debug('PiP restore completado, estado guardado');
      });
    });
    
  } catch (e) {
    _isRestoring = false;
    log.warn('Error restaurando estado PiP:', e);
  }
}

/**
 * Limpia el estado guardado de PiPs.
 */
export function clearPipState() {
  localStorage.removeItem(STORAGE_KEYS.PIP_STATE);
}

/**
 * Limpia la memoria de geometrías recordadas de PiPs (posiciones, tamaños, zoom).
 * Al reabrir un PiP tras llamar esta función se usarán los valores por defecto.
 */
export function clearRememberedPipConfigs() {
  rememberedPipConfigs.clear();
  log.debug('Remembered PiP configs cleared');
}

/**
 * Verifica si está habilitado recordar la disposición visual entre sesiones.
 * @returns {boolean}
 */
export function isRememberPipsEnabled() {
  const saved = localStorage.getItem(STORAGE_KEYS.REMEMBER_VISUAL_LAYOUT);
  // Por defecto false (deshabilitado)
  return saved === 'true';
}

/**
 * Establece si se debe recordar la disposición visual entre sesiones.
 * @param {boolean} enabled
 */
export function setRememberPips(enabled) {
  guardarAjuste(STORAGE_KEYS.REMEMBER_VISUAL_LAYOUT, enabled);
  if (!enabled) {
    clearPipState();
  }
}
