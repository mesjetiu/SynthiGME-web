/**
 * ContextMenuManager - Menú contextual jerárquico para paneles del sintetizador.
 * 
 * Muestra opciones contextuales según dónde haga clic el usuario:
 * - Extraer/Devolver panel (PiP)
 * - Reiniciar panel completo
 * - Reiniciar módulo específico
 * - Reiniciar control individual (knob, slider, switch)
 * - Desconectar, dejar como de serie y ver en Ajustes un enchufe de la regleta
 * 
 * Funciona tanto en paneles normales como en paneles en modo PiP.
 * 
 * @module ui/contextMenuManager
 */

import { createLogger } from '../utils/logger.js';
import { t } from '../i18n/index.js';
import { apuntarAbierto } from './dialogos.js';
import { createNote, sitioDeNotaNueva, pasteNoteFromClipboard, hasNoteInClipboard } from './panelNotes.js';
import { midiLearnManager } from '../midi/midiLearnManager.js';
import { midiAccess } from '../midi/midiAccess.js';
import { getCabecerasFijas, toggleCabecerasFijas } from './cabecerasMatriz.js';

const log = createLogger('ContextMenu');

/** Menú contextual activo */
let activeContextMenu = null;

/** Listeners pendientes de cleanup */
let cleanupListeners = null;

/**
 * Margen mínimo entre el menú y el borde de la ventana, en px. Tiene que
 * coincidir con la mitad de lo que resta el `max-height` de `.pip-context-menu`
 * en main.css (calc(100dvh - 16px)) para que el menú quepa entero.
 */
export const VIEWPORT_MARGIN = 8;

// ─────────────────────────────────────────────────────────────────────────────
// SVG ICONS
// ─────────────────────────────────────────────────────────────────────────────

const ICON_DETACH = `<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2">
  <rect x="3" y="3" width="18" height="18" rx="2"/>
  <path d="M9 3v18"/>
  <path d="M14 9l3 3-3 3"/>
</svg>`;

const ICON_ENCHUFE = `<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2">
  <path d="M8 3v5"/>
  <path d="M16 3v5"/>
  <path d="M5 8h14v3a7 7 0 0 1-14 0z"/>
  <path d="M12 18v3"/>
</svg>`;

const ICON_ATTACH = `<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2">
  <rect x="3" y="3" width="18" height="18" rx="2"/>
  <path d="M9 3v18"/>
  <path d="M14 9l-3 3 3 3"/>
</svg>`;

const ICON_LOCK = `<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2">
  <rect x="4" y="11" width="16" height="10" rx="2"/>
  <path d="M8 11V8a4 4 0 0 1 8 0v3"/>
</svg>`;

const ICON_MAXIMIZE = `<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2">
  <path d="M8 3H3v5"/>
  <path d="M16 3h5v5"/>
  <path d="M21 16v5h-5"/>
  <path d="M3 16v5h5"/>
</svg>`;

const ICON_RESTORE = `<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2">
  <rect x="7" y="7" width="10" height="10" rx="2"/>
  <path d="M5 12H3"/>
  <path d="M21 12h-2"/>
</svg>`;

const ICON_FIT = `<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2">
  <rect x="4" y="4" width="16" height="16" rx="2"/>
  <path d="M10 4v16"/>
  <path d="M4 10h16"/>
</svg>`;

const ICON_CABECERAS = `<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2">
  <rect x="3" y="3" width="18" height="18" rx="2"/>
  <path d="M3 9h18M9 3v18"/>
</svg>`;

/** Paneles con matriz grande: tienen el modo de cabeceras fijas (ui/cabecerasMatriz.js). */
const PANELES_CON_CABECERAS = new Set(['panel-5', 'panel-6']);

const ICON_RESET = `<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2">
  <path d="M3 12a9 9 0 1 1 3 6.74"/>
  <polyline points="3 22 3 16 9 16"/>
</svg>`;

const ICON_NOTE = `<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2">
  <path d="M15.5 3H5a2 2 0 00-2 2v14a2 2 0 002 2h14a2 2 0 002-2V8.5L15.5 3z"/>
  <polyline points="14 3 14 8 21 8"/>
  <line x1="8" y1="13" x2="16" y2="13"/>
  <line x1="8" y1="17" x2="12" y2="17"/>
</svg>`;

const ICON_PASTE_NOTE = `<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2">
  <path d="M16 4h2a2 2 0 012 2v14a2 2 0 01-2 2H6a2 2 0 01-2-2V6a2 2 0 012-2h2"/>
  <rect x="8" y="2" width="8" height="4" rx="1" ry="1"/>
  <line x1="9" y1="12" x2="15" y2="12"/>
  <line x1="9" y1="16" x2="13" y2="16"/>
</svg>`;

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

// ─────────────────────────────────────────────────────────────────────────────
// DETECCIÓN DE CONTEXTO (módulo y control bajo el cursor)
// ─────────────────────────────────────────────────────────────────────────────

/** De una clave a un rótulo: «envelopeShaper1» → «Envelope Shaper 1». */
const nombreDe = (clave) => clave
  .replace(/([a-z])([A-Z])/g, '$1 $2')
  .replace(/([a-z])(\d)/gi, '$1 $2')
  .replace(/^./, c => c.toUpperCase());

/**
 * Detecta el módulo bajo el elemento clicado.
 * Busca el ancestro más cercano que sea un módulo reconocido.
 * 
 * @param {HTMLElement} target - Elemento DOM clicado
 * @returns {{ id: string, name: string, element: HTMLElement } | null}
 */
export function detectModule(target) {
  // Selectores de módulos conocidos (más específico primero)
  // output-channel-module y panel7-joystick antes de synth-module para capturar el módulo específico
  const moduleEl = target.closest(
    '.sgme-osc, .noise-generator, .random-voltage, .output-channel-module, .panel7-joystick, .synth-module, .input-amplifiers-module'
  );
  if (!moduleEl) return null;
  
  const id = moduleEl.id;
  if (!id) return null;
  
  // Extraer nombre visible: data-module-name (ej: joystick) o header text o fallback a id
  const header = moduleEl.querySelector(
    '.sgme-osc__header, .synth-module__header, .noise-generator__header, .random-voltage__header, .input-amplifiers__header'
  );
  const name = moduleEl.dataset.moduleName || header?.textContent?.trim() || nombreDe(id.replace(/-module$/, ''));
  
  return { id, name, element: moduleEl };
}

/**
 * Detecta el control (knob) bajo el elemento clicado.
 * 
 * @param {HTMLElement} target - Elemento DOM clicado
 * @param {{ id: string, name: string, element: HTMLElement } | null} moduleInfo - Info del módulo
 * @returns {{ label: string, knobIndex: number, moduleId: string } | null}
 */
export function detectControl(target, moduleInfo) {
  if (!moduleInfo) return null;
  
  const moduleEl = moduleInfo.element;
  
  // ── Joystick: detectar pad o knob de rango ──
  if (moduleEl.classList.contains('panel7-joystick')) {
    const pad = target.closest('.panel7-joystick-pad');
    if (pad) {
      return { label: 'Joystick', knobIndex: -1, controlType: 'pad', moduleId: moduleInfo.id };
    }
    const knobWrapper = target.closest('.knob-wrapper');
    if (knobWrapper && knobWrapper.dataset.knob) {
      const knobKey = knobWrapper.dataset.knob;
      const label = knobKey === 'rangeY' ? 'Range Y' : knobKey === 'rangeX' ? 'Range X' : 'Range';
      return { label, knobIndex: -1, controlType: 'knob', controlKey: knobKey, moduleId: moduleInfo.id };
    }
    return null;
  }

  // ── Output channel: detectar slider, knob-wrap o switch ──
  if (moduleEl.classList.contains('output-channel-module')) {
    // Slider (fader de nivel)
    const sliderWrap = target.closest('.output-channel__slider-wrap');
    if (sliderWrap) {
      return { label: 'Level', knobIndex: -1, controlType: 'slider', moduleId: moduleInfo.id };
    }
    // Knobs (filter, pan) dentro de output-channel__knob-wrap
    const knobWrap = target.closest('.output-channel__knob-wrap');
    if (knobWrap) {
      const knobName = knobWrap.dataset.knob; // 'filter' o 'pan'
      const label = knobName ? knobName.charAt(0).toUpperCase() + knobName.slice(1) : 'Knob';
      return { label, knobIndex: -1, controlType: 'knob', controlKey: knobName, moduleId: moduleInfo.id };
    }
    // Switch on/off
    const switchWrap = target.closest('.output-channel__switch-wrap');
    if (switchWrap) {
      return { label: 'Power', knobIndex: -1, controlType: 'switch', moduleId: moduleInfo.id };
    }
    return null;
  }

  // ── Generic: controles con data-knob (Panel 4 seq/keyboard, Panel 7 seq) ──
  const genericKnob = target.closest('[data-knob]');
  if (genericKnob && moduleEl.contains(genericKnob)) {
    const controlKey = genericKnob.dataset.knob;
    const knobIndex = Number(genericKnob.dataset.knobIndex ?? -1);
    const label = genericKnob.dataset.knobLabel ?? nombreDe(controlKey);
    return { label, knobIndex, controlType: 'knob', controlKey, moduleId: moduleInfo.id };
  }

  // ── Generic: interruptores con data-switch-name (ui/interruptores.js) ──
  const switchBtn = target.closest('[data-switch-name]');
  if (switchBtn && moduleEl.contains(switchBtn)) {
    const controlKey = switchBtn.dataset.switchName;
    const label = nombreDe(controlKey);
    return { label, knobIndex: -1, controlType: 'switch', controlKey, moduleId: moduleInfo.id };
  }

  // ── Pulsadores: GATE y los botones del secuenciador ──
  const pulsador = target.closest('[data-pulsa]');
  if (pulsador && moduleEl.contains(pulsador)) {
    return {
      label: pulsador.dataset.rotulo ?? pulsador.getAttribute('aria-label'), knobIndex: -1, controlType: 'pulsador',
      controlKey: pulsador.dataset.pulsa, moduleId: moduleInfo.id
    };
  }

  // ── Osciladores: knobs en array por índice ──
  // Buscar el knob-shell más cercano
  const shellSelectors = '.sgme-osc__knob-shell, .noise-generator__knob-shell, .random-voltage__knob-shell';
  const shell = target.closest(shellSelectors) || target.closest('[class*="__knob-shell"]');
  if (!shell) return null;
  
  const isOscillator = moduleEl.classList.contains('sgme-osc');
  
  if (isOscillator) {
    const shellsContainer = moduleEl.querySelector('.sgme-osc__knobs');
    if (!shellsContainer) return null;
    const allShells = Array.from(shellsContainer.children);
    const knobIndex = allShells.indexOf(shell);
    if (knobIndex < 0) return null;
    
    const labelsRow = moduleEl.querySelector('.sgme-osc__labels');
    const labelSpans = labelsRow ? Array.from(labelsRow.children) : [];
    const label = labelSpans[knobIndex]?.textContent?.trim() || `Knob ${knobIndex + 1}`;
    
    return { label, knobIndex, moduleId: moduleInfo.id };
  }
  
  // ── ModuleUI (noise, random voltage, etc.): knobs por clave ──
  const labelEl = shell.querySelector('[class*="__knob-label"]');
  const label = labelEl?.textContent?.trim() || '';
  
  // Extraer clave del knob desde data-knob (puesta por ModuleUI._createKnobShell)
  const controlKey = shell.dataset?.knob || null;
  
  const knobsRow = shell.parentElement;
  const allShells = knobsRow ? Array.from(knobsRow.children).filter(
    el => el.classList.contains(`${moduleEl.className.split(' ')[0]}__knob-shell`) || 
          el.className.includes('__knob-shell')
  ) : [];
  const knobIndex = allShells.indexOf(shell);
  
  return { label: label || `Knob ${knobIndex + 1}`, knobIndex, controlKey, controlType: 'knob', moduleId: moduleInfo.id };
}

/**
 * Detecta el panelId desde un elemento DOM (busca ancestro .panel).
 * @param {HTMLElement} target
 * @returns {string|null}
 */
function detectPanelId(target) {
  const panel = target.closest('.panel');
  return panel?.id || null;
}

// ─────────────────────────────────────────────────────────────────────────────
// CONSTRUCCIÓN DEL MENÚ
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Muestra el menú contextual en la posición dada.
 * 
 * @param {Object} options
 * @param {number} options.x - Posición X (clientX)
 * @param {number} options.y - Posición Y (clientY)
 * @param {string} options.panelId - ID del panel
 * @param {boolean} options.isPipped - Si el panel está en modo PiP
 * @param {HTMLElement} options.target - Elemento DOM clicado (para detectar módulo/control)
 * @param {Function} options.onDetach - Callback para extraer panel a PiP
 * @param {Function} options.onAttach - Callback para devolver panel de PiP
 * @param {Object} [options.pipActions] - Acciones extra disponibles en PiP sin marco
 */
export function showContextMenu({ x, y, panelId, isPipped, target, onDetach, onAttach, pipActions }) {
  hideContextMenu();
  
  const moduleInfo = detectModule(target);
  const controlInfo = detectControl(target, moduleInfo);
  
  const menu = document.createElement('div');
  menu.className = 'pip-context-menu';
  menu.style.left = `${x}px`;
  menu.style.top = `${y}px`;
  
  // ── Un enchufe de la regleta: lo suyo, lo primero (lo hace ui/regleta.js) ──
  const enchufe = target.closest('.regleta-enchufe');
  if (enchufe) {
    const pedir = (accion) => () => {
      hideContextMenu();
      document.dispatchEvent(new CustomEvent('synth:enchufe', { detail: { id: enchufe.dataset.enchufe, accion } }));
    };
    if (enchufe.classList.contains('esta-puesto')) {
      menu.appendChild(createMenuItem(ICON_ENCHUFE, t('regleta.caja.desconectar'), pedir('desconectar')));
    }
    menu.appendChild(createMenuItem(ICON_ENCHUFE, t('regleta.caja.deSerie'), pedir('deSerie')));
    menu.appendChild(createMenuItem(ICON_ENCHUFE, t('regleta.caja.enAjustes'), pedir('enAjustes')));
    menu.appendChild(createSeparator());
  }

  // ── Opción 1: Extraer / Devolver panel ──
  if (isPipped) {
    menu.appendChild(createMenuItem(
      ICON_ATTACH,
      t('pip.attach'),
      () => { hideContextMenu(); onAttach?.(panelId); }
    ));
  } else {
    menu.appendChild(createMenuItem(
      ICON_DETACH,
      t('pip.detach'),
      () => { hideContextMenu(); onDetach?.(panelId); }
    ));
  }

  if (isPipped && pipActions) {
    menu.appendChild(createSeparator());

    menu.appendChild(createMenuItem(
      ICON_LOCK,
      pipActions.isLocked?.() ? t('pip.unlock', 'Desbloquear') : t('pip.lock', 'Bloquear'),
      () => {
        hideContextMenu();
        pipActions.toggleLock?.();
      }
    ));

    menu.appendChild(createMenuItem(
      ICON_MAXIMIZE,
      t('pip.maximize', 'Maximizar'),
      () => {
        hideContextMenu();
        pipActions.maximize?.();
      }
    ));

    menu.appendChild(createMenuItem(
      ICON_RESTORE,
      t('pip.minimize', 'Restaurar tamaño'),
      () => {
        hideContextMenu();
        pipActions.restore?.();
      }
    ));

    menu.appendChild(createMenuItem(
      ICON_FIT,
      t('pip.fitPanel', 'Ajustar panel'),
      () => {
        hideContextMenu();
        pipActions.fit?.();
      }
    ));
  }
  
  // ── Matrices: cabeceras fijas (activar / desactivar) ──
  if (PANELES_CON_CABECERAS.has(panelId)) {
    menu.appendChild(createSeparator());
    menu.appendChild(createMenuItem(
      ICON_CABECERAS,
      getCabecerasFijas() ? t('matrix.headers.unfix') : t('matrix.headers.fix'),
      () => { hideContextMenu(); toggleCabecerasFijas(); }
    ));
  }

  // ── Separador ──
  menu.appendChild(createSeparator());
  
  // ── Opción: Añadir nota post-it ──
  menu.appendChild(createMenuItem(
    ICON_NOTE,
    t('notes.add'),
    () => {
      hideContextMenu();
      // Calcular posición relativa al panel en %
      const panelEl = document.getElementById(panelId);
      if (panelEl) {
        const panelRect = panelEl.getBoundingClientRect();
        const scaleX = panelRect.width / panelEl.offsetWidth;
        const scaleY = panelRect.height / panelEl.offsetHeight;
        const localX = (x - panelRect.left) / scaleX;
        const localY = (y - panelRect.top) / scaleY;
        const xPct = (localX / panelEl.offsetWidth) * 100;
        const yPct = (localY / panelEl.offsetHeight) * 100;
        createNote(panelId, sitioDeNotaNueva(xPct, yPct));
      }
    }
  ));
  
  // ── Opción: Pegar nota (solo si hay nota en clipboard) ──
  if (hasNoteInClipboard()) {
    menu.appendChild(createMenuItem(
      ICON_PASTE_NOTE,
      t('notes.ctx.pasteNote'),
      () => {
        hideContextMenu();
        const panelEl = document.getElementById(panelId);
        if (panelEl) {
          const panelRect = panelEl.getBoundingClientRect();
          const scaleX = panelRect.width / panelEl.offsetWidth;
          const scaleY = panelRect.height / panelEl.offsetHeight;
          const localX = (x - panelRect.left) / scaleX;
          const localY = (y - panelRect.top) / scaleY;
          const xPct = (localX / panelEl.offsetWidth) * 100;
          const yPct = (localY / panelEl.offsetHeight) * 100;
          pasteNoteFromClipboard(panelId, xPct, yPct);
        }
      }
    ));
  }
  
  // ── Separador ──
  menu.appendChild(createSeparator());
  
  // ── Opción 2: Reiniciar panel ──
  menu.appendChild(createMenuItem(
    ICON_RESET,
    t('contextMenu.resetPanel'),
    () => {
      hideContextMenu();
      dispatchReset('panel', { panelId });
    }
  ));
  
  // ── Opción 3: Reiniciar módulo (solo si se detectó) ──
  if (moduleInfo) {
    menu.appendChild(createMenuItem(
      ICON_RESET,
      t('contextMenu.resetModule', { name: moduleInfo.name }),
      () => {
        hideContextMenu();
        dispatchReset('module', { panelId, moduleId: moduleInfo.id, moduleName: moduleInfo.name });
      }
    ));
  }
  
  // ── Opción 4: Reiniciar control (solo si se detectó; un pulsador no tiene de qué) ──
  if (controlInfo?.label && controlInfo.controlType !== 'pulsador') {
    menu.appendChild(createMenuItem(
      ICON_RESET,
      t('contextMenu.resetControl', { name: controlInfo.label }),
      () => {
        hideContextMenu();
        dispatchReset('control', { 
          panelId, 
          moduleId: controlInfo.moduleId, 
          knobIndex: controlInfo.knobIndex,
          controlType: controlInfo.controlType,
          controlKey: controlInfo.controlKey,
          controlLabel: controlInfo.label 
        });
      }
    ));
  }
  
  // ── Opciones MIDI Learn (solo si se detectó un control) ──
  if (controlInfo && controlInfo.label) {
    menu.appendChild(createSeparator());
    
    const existingMapping = midiLearnManager.getMappingForControl(controlInfo);
    
    if (midiAccess.supported) {
      // "MIDI Learn" — asignar un CC/nota/pitchbend a este control
      menu.appendChild(createMenuItem(
        ICON_MIDI,
        t('contextMenu.midiLearn'),
        () => {
          hideContextMenu();
          midiLearnManager.startLearn(controlInfo);
        }
      ));
      
      // "Quitar MIDI" — solo visible si el control ya tiene mapping
      if (existingMapping) {
        const sourceLabel = midiLearnManager._formatMIDISource(existingMapping);
        menu.appendChild(createMenuItem(
          ICON_MIDI_UNLEARN,
          t('contextMenu.midiUnlearn', { source: sourceLabel }),
          () => {
            hideContextMenu();
            midiLearnManager.removeMappingForControl(controlInfo);
          }
        ));
      }
    } else {
      // Navegador sin Web MIDI API — item deshabilitado
      const disabledItem = createMenuItem(
        ICON_MIDI,
        t('contextMenu.midiLearn'),
        () => {}
      );
      disabledItem.classList.add('is-disabled');
      disabledItem.title = t('midi.notSupported');
      menu.appendChild(disabledItem);
    }
  }
  
  document.body.appendChild(menu);
  activeContextMenu = menu;
  
  // Ajustar posición si se sale de la pantalla: se abre hacia el otro lado y,
  // si tampoco cabe (móvil: el menú es más alto que la pantalla), se pega al
  // borde con el mismo margen que deja el max-height de .pip-context-menu,
  // que es lo que le da el scroll. Antes quedaba con top negativo y sin
  // manera de llegar a las primeras opciones.
  requestAnimationFrame(() => {
    const rect = menu.getBoundingClientRect();
    if (rect.right > window.innerWidth) {
      menu.style.left = `${Math.max(VIEWPORT_MARGIN, x - rect.width)}px`;
    }
    if (rect.bottom > window.innerHeight) {
      menu.style.top = `${Math.max(VIEWPORT_MARGIN, y - rect.height)}px`;
    }
  });
  
  apuntarAbierto(hideContextMenu, () => !!activeContextMenu, hideContextMenu);

  // Cerrar al hacer click fuera
  const closeHandler = (e) => {
    if (activeContextMenu && activeContextMenu.contains(e.target)) return;
    hideContextMenu();
  };

  // Cerrar al hacer pointer/touch fuera (captura para funcionar aunque haya stopPropagation en PiP)
  const closeOnPointerDown = (e) => {
    if (activeContextMenu && activeContextMenu.contains(e.target)) return;
    hideContextMenu();
  };

  // Cerrar con Escape
  const closeOnEscape = (e) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      hideContextMenu();
    }
  };
  
  const closeOnContextMenu = (e) => {
    // Si el click derecho es en un panel o PiP, dejar que se abra el nuevo menú
    if (e.target.closest?.('.panel') || e.target.closest?.('.pip-container')) {
      cleanup();
      return;
    }
    hideContextMenu();
  };
  
  const cleanup = () => {
    document.removeEventListener('click', closeHandler);
    document.removeEventListener('contextmenu', closeOnContextMenu);
    document.removeEventListener('pointerdown', closeOnPointerDown, true);
    document.removeEventListener('touchstart', closeOnPointerDown, true);
    document.removeEventListener('keydown', closeOnEscape);
    cleanupListeners = null;
  };
  
  cleanupListeners = cleanup;
  
  // Delay antes de registrar los listeners de cierre.
  // En touch, el finger-lift tras un long-press genera touchend/pointerup/click
  // que llegarían inmediatamente si el delay es demasiado corto.
  // 300ms asegura que esos eventos sintéticos ya pasaron antes de escuchar.
  const closeDelay = ('ontouchstart' in window) ? 300 : 10;
  
  setTimeout(() => {
    document.addEventListener('click', closeHandler);
    document.addEventListener('contextmenu', closeOnContextMenu);
    document.addEventListener('pointerdown', closeOnPointerDown, true);
    document.addEventListener('touchstart', closeOnPointerDown, true);
    document.addEventListener('keydown', closeOnEscape);
  }, closeDelay);
}

/**
 * Oculta el menú contextual activo.
 */
export function hideContextMenu() {
  if (activeContextMenu) {
    activeContextMenu.remove();
    activeContextMenu = null;
  }
  if (cleanupListeners) {
    cleanupListeners();
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// HELPERS
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Crea un elemento de menú.
 */
function createMenuItem(iconSvg, text, onClick) {
  const item = document.createElement('button');
  item.className = 'pip-context-menu__item';
  item.innerHTML = `${iconSvg}<span>${text}</span>`;
  item.addEventListener('click', onClick);
  return item;
}

/**
 * Crea un separador visual.
 */
function createSeparator() {
  const sep = document.createElement('div');
  sep.className = 'pip-context-menu__separator';
  return sep;
}

/**
 * Despacha un evento custom de reinicio.
 * @param {'panel'|'module'|'control'} level
 * @param {Object} detail
 */
function dispatchReset(level, detail) {
  log.info(`Reset ${level}:`, detail);
  document.dispatchEvent(new CustomEvent('synth:resetContext', { 
    detail: { level, ...detail } 
  }));
}
