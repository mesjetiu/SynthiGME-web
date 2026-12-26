/**
 * El menú rápido, arriba a la derecha.
 *
 * Siempre a la vista, solo lo que se usa tocando: silencio, ☰ y, en cuanto hay algo que deshacer, deshacer
 * y rehacer. Lo demás está en el panel que abre ☰, con su nombre y en grupos (design/menu-rapido/LEEME.md).
 * Todo lo de aquí tiene que estar también en el menú de escritorio: tests/electron/menuFrenteALaWeb.test.js.
 *
 * @module ui/quickbar
 */

import { ponerSesion } from './sesionMenu.js';
import { getPanelLights, isEncendido, isSalaAOscuras, setPanelLights, setSalaAOscuras } from '../utils/corriente.js';
import { enAndroid } from '../utils/entorno.js';
import { onUpdateAvailable, hasWaitingUpdate } from '../utils/serviceWorker.js';
import { t, rotular, onLocaleChange } from '../i18n/index.js';
import { rotularPanel } from './nombrePanel.js';
import { keyboardShortcuts } from './keyboardShortcuts.js';
import { pedirReinicio } from './pedirReinicio.js';
import { getCandado } from './candado.js';
import { OPCIONES_MINIMAPA, getMinimapa, setMinimapa } from './minimapa.js';
import { isModoZoom } from '../utils/muebleState.js';
import { createLogger } from '../utils/logger.js';
import {
  toggleRememberedPip,
  ALL_PANELS,
  getOpenPips,
  openAllPips,
  closeAllPips
} from './pipManager.js';
import { oscBridge } from '../osc/oscBridge.js';
import { undoRedoManager } from '../state/undoRedoManager.js';
import { toggleKeyboard, isKeyboardOpen } from './keyboardWindow.js';
import { abrirDialogo, cerrarDialogo } from './dialogos.js';

const log = createLogger('Quickbar');

/**
 * Helper para establecer aria-label y tooltip en un botón.
 * @param {HTMLElement} btn - El botón
 * @param {string} text - Texto traducido
 */
function setButtonTooltip(btn, text) {
  btn.setAttribute('aria-label', text);
  btn.setAttribute('data-tooltip', text);
}

/** Tiempo mínimo de pulsación para mostrar tooltip (ms) */
const LONG_PRESS_DURATION = 400;

/** Referencia al tooltip activo para poder ocultarlo */
let activeTooltipBtn = null;
let longPressTimer = null;

/**
 * Oculta el tooltip activo.
 */
function hideActiveTooltip() {
  if (activeTooltipBtn) {
    activeTooltipBtn.classList.remove('tooltip-visible');
    activeTooltipBtn = null;
  }
  if (longPressTimer) {
    clearTimeout(longPressTimer);
    longPressTimer = null;
  }
}

/**
 * Configura long-press para mostrar tooltip en un botón (solo táctil).
 * @param {HTMLElement} btn - El botón a configurar
 */
function setupLongPressTooltip(btn) {
  let startX = 0;
  let startY = 0;
  let tooltipShown = false;
  
  btn.addEventListener('touchstart', (e) => {
    // Guardar posición inicial para detectar movimiento
    const touch = e.touches[0];
    startX = touch.clientX;
    startY = touch.clientY;
    tooltipShown = false;
    
    // Iniciar timer de long-press
    longPressTimer = setTimeout(() => {
      // Ocultar cualquier otro tooltip activo
      hideActiveTooltip();
      
      // Mostrar tooltip de este botón
      btn.classList.add('tooltip-visible');
      activeTooltipBtn = btn;
      tooltipShown = true;
      
      // Vibración háptica sutil si está disponible
      if (navigator.vibrate) {
        navigator.vibrate(15);
      }
    }, LONG_PRESS_DURATION);
  }, { passive: true });
  
  btn.addEventListener('touchmove', (e) => {
    // Cancelar si el usuario mueve el dedo (umbral de 10px)
    const touch = e.touches[0];
    const dx = Math.abs(touch.clientX - startX);
    const dy = Math.abs(touch.clientY - startY);
    if (dx > 10 || dy > 10) {
      hideActiveTooltip();
    }
  }, { passive: true });
  
  btn.addEventListener('touchend', (e) => {
    // Si se mostró el tooltip, prevenir el click
    if (tooltipShown) {
      e.preventDefault();
      // Ocultar tooltip después de un tiempo
      setTimeout(hideActiveTooltip, 1500);
    } else {
      // No fue long-press, cancelar timer
      hideActiveTooltip();
    }
  });
  
  btn.addEventListener('touchcancel', () => {
    hideActiveTooltip();
  }, { passive: true });
}

/**
 * Configura long-press tooltips para los botones que solo llevan icono.
 * @param {HTMLElement[]} buttons - Array de botones
 */
function setupAllLongPressTooltips(buttons) {
  // Solo en dispositivos táctiles
  const isTouch = window.matchMedia && window.matchMedia('(pointer: coarse)').matches;
  if (!isTouch) return;
  
  buttons.forEach(btn => setupLongPressTooltip(btn));
  
  // Ocultar tooltip al tocar fuera
  document.addEventListener('touchstart', (e) => {
    if (activeTooltipBtn && !activeTooltipBtn.contains(e.target)) {
      hideActiveTooltip();
    }
  }, { passive: true });
}

/**
 * Monta el menú rápido.
 */
export function setupMobileQuickActionsBar() {
  if (document.getElementById('mobileQuickbar')) return;

  const ICON_SPRITE = './assets/icons/ui-sprite.svg';
  const iconSvg = symbolId => `
    <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" focusable="false"
      fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
      <use href="${ICON_SPRITE}#${symbolId}"></use>
    </svg>
  `;

  const bar = document.createElement('div');
  bar.id = 'mobileQuickbar';
  bar.className = 'mobile-quickbar mobile-quickbar--collapsed';
  bar.setAttribute('data-prevent-pan', 'true');

  /**
   * Una opción del panel: icono, nombre y, si hace falta, una línea que lo explica.
   * @param {string} id
   * @param {string} icono
   * @param {string} nombre - clave del texto
   * @param {{detalle?: string, atajo?: string}} [mas] detalle: clave del texto; atajo: el de keyboardShortcuts, si lo tiene
   */
  function opcion(id, icono, nombre, { detalle, atajo } = {}) {
    const boton = document.createElement('button');
    boton.type = 'button';
    boton.id = id;
    boton.className = 'quick-panel__opcion';
    const dibujo = document.createElement('span');
    dibujo.className = 'quick-panel__icono';
    dibujo.innerHTML = iconSvg(icono);
    const textos = document.createElement('span');
    textos.className = 'quick-panel__textos';
    const rotulo = document.createElement('span');
    rotulo.className = 'quick-panel__nombre';
    rotular(rotulo, nombre);
    textos.append(rotulo);
    if (detalle) {
      const linea = document.createElement('span');
      linea.className = 'quick-panel__detalle';
      rotular(linea, detalle);
      textos.append(linea);
    }
    boton.append(dibujo, textos);
    if (atajo) {
      const tecla = document.createElement('kbd');
      tecla.className = 'quick-panel__tecla';
      tecla.setAttribute('aria-hidden', 'true');
      const poner = () => {
        const puesto = keyboardShortcuts.get(atajo);
        tecla.textContent = puesto?.key ? keyboardShortcuts.formatBinding(puesto) : '';
      };
      keyboardShortcuts.onChange(poner);
      poner();
      boton.append(tecla);
    }
    return boton;
  }

  /** Un grupo del panel, con su título. */
  function grupo(nombre, titulo, opciones) {
    const el = document.createElement('div');
    el.className = `quick-panel__grupo quick-panel__grupo--${nombre}`;
    el.setAttribute('role', 'group');
    const cabecera = document.createElement('h3');
    cabecera.id = `quickPanel-${nombre}`;
    cabecera.className = 'quick-panel__titulo';
    rotular(cabecera, titulo);
    el.setAttribute('aria-labelledby', cabecera.id);
    el.append(cabecera, ...opciones);
    return el;
  }

  // Siempre a la vista
  const fixedGroup = document.createElement('div');
  fixedGroup.className = 'mobile-quickbar__fixed';

  // Botón de MUTE global (siempre visible, panic button)
  const btnMute = document.createElement('button');
  btnMute.type = 'button';
  btnMute.className = 'mobile-quickbar__btn mobile-quickbar__mute';
  btnMute.id = 'btnGlobalMute';
  setButtonTooltip(btnMute, t('quickbar.mute'));
  btnMute.setAttribute('aria-pressed', 'false');
  btnMute.innerHTML = iconSvg('ti-volume');

  const tab = document.createElement('button');
  tab.type = 'button';
  tab.className = 'mobile-quickbar__tab';
  setButtonTooltip(tab, t('quickbar.open'));
  tab.setAttribute('aria-expanded', 'false');
  tab.setAttribute('aria-controls', 'quickPanel');
  tab.innerHTML = iconSvg('ti-menu-2');
  // Dentro hay algo que mirar: una versión nueva o un fallo de la sala
  const tabAviso = document.createElement('span');
  tabAviso.className = 'quickbar-update-badge';
  tabAviso.hidden = true;
  tab.appendChild(tabAviso);
  // Badge de actualización disponible, en Ajustes
  const updateBadge = document.createElement('span');
  updateBadge.className = 'quickbar-update-badge';
  updateBadge.hidden = true;
  let salaActual = { estado: 'fuera' };
  // Y mientras se graba una sesión, que se sepa con el menú cerrado
  function updateTabAviso() { tabAviso.hidden = updateBadge.hidden && !salaActual.aviso && !grabandoSesion; }

  // Mandan en la ventana flotante con el foco y, si no la hay, en la vista general (candado.js)
  const btnPan = opcion('btnLockPan', 'ti-hand-stop', 'quickbar.hold.pan', { detalle: 'quickbar.hold.pan.detail' });
  const btnZoom = opcion('btnLockZoom', 'ti-zoom-cancel', 'quickbar.hold.zoom');

  const btnPatches = opcion('btnPatches', 'ti-files', 'quickbar.patches',
    { detalle: 'quickbar.patches.detail', atajo: 'patches' });
  btnPatches.setAttribute('aria-pressed', 'false');

  // Botones de Undo/Redo
  const btnUndo = document.createElement('button');
  btnUndo.type = 'button';
  btnUndo.className = 'mobile-quickbar__btn';
  btnUndo.id = 'btnUndo';
  btnUndo.disabled = true;
  setButtonTooltip(btnUndo, t('quickbar.undo'));
  btnUndo.innerHTML = iconSvg('ti-arrow-back-up');
  
  const btnRedo = document.createElement('button');
  btnRedo.type = 'button';
  btnRedo.className = 'mobile-quickbar__btn';
  btnRedo.id = 'btnRedo';
  btnRedo.disabled = true;
  setButtonTooltip(btnRedo, t('quickbar.redo'));
  btnRedo.innerHTML = iconSvg('ti-arrow-forward-up');
  
  // Sin nada que deshacer ni rehacer no están: salen los dos juntos, para que no bailen
  btnUndo.hidden = btnRedo.hidden = true;
  function updateUndoRedoButtons(canUndo, canRedo) {
    btnUndo.hidden = btnRedo.hidden = !canUndo && !canRedo;
    btnUndo.disabled = !canUndo;
    btnUndo.classList.toggle('is-disabled', !canUndo);
    btnRedo.disabled = !canRedo;
    btnRedo.classList.toggle('is-disabled', !canRedo);
  }
  
  btnUndo.addEventListener('click', () => {
    document.dispatchEvent(new CustomEvent('synth:undo'));
  });
  
  btnRedo.addEventListener('click', () => {
    document.dispatchEvent(new CustomEvent('synth:redo'));
  });
  
  // Suscribirse a cambios del historial de undo/redo
  undoRedoManager.onChange(updateUndoRedoButtons);
  
  function updatePatchesButton(open) {
    btnPatches.setAttribute('aria-pressed', String(open));
    btnPatches.classList.toggle('is-active', open);
  }
  
  btnPatches.addEventListener('click', () => {
    setExpanded(false);
    document.dispatchEvent(new CustomEvent('synth:togglePatches'));
  });
  
  // Los sonidos de ejemplo (sonidos/entrada.js)
  const btnSonidos = opcion('btnSonidos', 'ti-wave-sine', 'sounds.title', { detalle: 'sounds.detail' });
  btnSonidos.addEventListener('click', () => {
    setExpanded(false);
    document.dispatchEvent(new CustomEvent('synth:sonidos'));
  });

  // Las demos, que se tocan solas (demos/)
  const btnDemos = opcion('btnDemos', 'ti-player-play', 'demos.title', { detalle: 'demos.detail' });
  btnDemos.addEventListener('click', () => {
    setExpanded(false);
    document.dispatchEvent(new CustomEvent('synth:demos'));
  });
  
  document.addEventListener('synth:patchBrowserChanged', (e) => {
    updatePatchesButton(e.detail?.open ?? false);
  });

  // Los paneles flotantes tienen su propia página dentro del panel
  const btnPip = opcion('btnPip', 'ti-picture-in-picture', 'quickbar.pip');
  btnPip.classList.add('quick-panel__opcion--sigue');
  btnPip.setAttribute('aria-expanded', 'false');

  const pipMenu = document.createElement('div');
  pipMenu.className = 'pip-menu';
  const btnVolver = document.createElement('button');
  btnVolver.type = 'button';
  btnVolver.className = 'pip-menu__volver';
  rotular(btnVolver, 'quickbar.pip');
  btnVolver.addEventListener('click', () => {
    togglePipMenu(false);
    btnPip.focus({ preventScroll: true });
  });
  pipMenu.appendChild(btnVolver);

  // Crear items del menú para cada panel
  ALL_PANELS.forEach(({ id }) => {
    const item = document.createElement('button');
    item.type = 'button';
    item.className = 'pip-menu__item';
    item.dataset.panelId = id;
    rotularPanel(item, id);
    
    item.addEventListener('click', () => {
      toggleRememberedPip(id);
      updatePipMenuState();
    });
    
    pipMenu.appendChild(item);
  });
  
  // Botón "Extraer todos"
  const detachAllBtn = document.createElement('button');
  detachAllBtn.type = 'button';
  detachAllBtn.className = 'pip-menu__item pip-menu__item--action';
  detachAllBtn.id = 'btnDetachAllPips';
  rotular(detachAllBtn, 'pip.detachAll');
  detachAllBtn.addEventListener('click', () => {
    openAllPips();
    updatePipMenuState();
  });
  pipMenu.appendChild(detachAllBtn);
  
  // Botón "Devolver todos"
  const attachAllBtn = document.createElement('button');
  attachAllBtn.type = 'button';
  attachAllBtn.className = 'pip-menu__item pip-menu__item--action';
  attachAllBtn.id = 'btnAttachAllPips';
  rotular(attachAllBtn, 'pip.attachAll');
  attachAllBtn.addEventListener('click', () => {
    closeAllPips();
    updatePipMenuState();
  });
  pipMenu.appendChild(attachAllBtn);
  
  function updatePipMenuState() {
    const openPips = getOpenPips();
    const totalPanels = ALL_PANELS.length;
    
    pipMenu.querySelectorAll('.pip-menu__item[data-panel-id]').forEach(item => {
      const isOpen = openPips.includes(item.dataset.panelId);
      item.classList.toggle('is-active', isOpen);
      item.setAttribute('aria-pressed', String(isOpen));
    });
    
    // Actualizar estado del botón principal
    btnPip.classList.toggle('has-active-pips', openPips.length > 0);
    
    // Deshabilitar "Extraer todos" si todos ya están extraídos
    const allExtracted = openPips.length >= totalPanels;
    detachAllBtn.disabled = allExtracted;
    detachAllBtn.classList.toggle('is-disabled', allExtracted);
    
    // Deshabilitar "Devolver todos" si ninguno está extraído
    const noneExtracted = openPips.length === 0;
    attachAllBtn.disabled = noneExtracted;
    attachAllBtn.classList.toggle('is-disabled', noneExtracted);
  }
  
  // La sesión, en otra página (ui/sesionMenu.js)
  const btnSesion = opcion('btnSesion', 'ti-player-play', 'sesion.title', { detalle: 'sesion.detail' });
  btnSesion.classList.add('quick-panel__opcion--sigue');
  btnSesion.setAttribute('aria-expanded', 'false');
  const sesionMenu = document.createElement('div');
  sesionMenu.className = 'pip-menu pip-menu--sesion';
  const btnVolverSesion = document.createElement('button');
  btnVolverSesion.type = 'button';
  btnVolverSesion.className = 'pip-menu__volver';
  rotular(btnVolverSesion, 'sesion.title');
  btnVolverSesion.addEventListener('click', () => {
    toggleSesionMenu(false);
    btnSesion.focus({ preventScroll: true });
  });
  sesionMenu.append(btnVolverSesion);
  let grabandoSesion = false;
  ponerSesion(sesionMenu, {
    cerrar: () => setExpanded(false),
    alCambiar: ({ grabando, estado }) => {
      grabandoSesion = grabando;
      btnSesion.classList.toggle('is-recording', grabando);
      btnSesion.classList.toggle('is-active', estado === 'sonando');
      updateTabAviso();
    }
  });
  function toggleSesionMenu(show) {
    panel.classList.toggle('ve-sesion', show);
    btnSesion.setAttribute('aria-expanded', String(show));
    if (show) btnVolverSesion.focus({ preventScroll: true });
  }
  btnSesion.addEventListener('click', () => toggleSesionMenu(true));

  function togglePipMenu(show) {
    panel.classList.toggle('ve-paneles', show);
    btnPip.setAttribute('aria-expanded', String(show));
    if (show) {
      updatePipMenuState();
      btnVolver.focus({ preventScroll: true });
    }
  }
  btnPip.addEventListener('click', () => togglePipMenu(true));

  // Escuchar eventos de apertura/cierre de PiPs para actualizar estado
  window.addEventListener('pip:open', updatePipMenuState);
  window.addEventListener('pip:close', updatePipMenuState);
  
  const btnFs = opcion('btnFullscreen', 'ti-arrows-maximize', 'quickbar.fullscreen', { atajo: 'fullscreen' });

  const btnSettings = opcion('btnGeneralSettings', 'ti-settings', 'quickbar.settings', { atajo: 'settings' });

  btnSettings.querySelector('.quick-panel__icono').appendChild(updateBadge);
  
  // Mostrar badge si ya hay actualización pendiente
  if (hasWaitingUpdate()) {
    updateBadge.hidden = false;
  }
  
  // Escuchar notificaciones de actualización disponible
  onUpdateAvailable((available) => {
    updateBadge.hidden = !available;
    updateTabAviso();
  });
  
  btnSettings.addEventListener('click', () => {
    setExpanded(false);
    document.dispatchEvent(new CustomEvent('synth:toggleSettings'));
  });

  const displayModeQueries = ['(display-mode: standalone)']
    .map(query => window.matchMedia ? window.matchMedia(query) : null)
    .filter(Boolean);

  const isStandaloneDisplay = () => {
    const matchesQuery = displayModeQueries.some(mq => mq.matches);
    const navigatorStandalone = typeof window.navigator !== 'undefined' && 'standalone' in window.navigator
      ? window.navigator.standalone
      : false;
    return matchesQuery || Boolean(navigatorStandalone);
  };

  const canFullscreen = !!(document.documentElement && document.documentElement.requestFullscreen);
  // En la aplicación de Android ya lo está siempre
  const shouldHideFullscreen = () => !canFullscreen || enAndroid();

  const applyPressedState = () => {
    const lock = getCandado();
    btnPan.setAttribute('aria-pressed', String(lock.panLocked));
    btnZoom.setAttribute('aria-pressed', String(lock.zoomLocked));
    btnFs.setAttribute('aria-pressed', String(Boolean(document.fullscreenElement)));

    rotular(tituloFijar, lock.vista ? 'quickbar.group.holdView' : 'quickbar.group.holdWindow');

    btnPan.classList.toggle('is-active', lock.panLocked);
    btnZoom.classList.toggle('is-active', lock.zoomLocked);
    btnFs.classList.toggle('is-active', Boolean(document.fullscreenElement));

    btnPan.disabled = !lock.enabled;
    btnZoom.disabled = !lock.enabled;

    btnFs.hidden = shouldHideFullscreen();
    btnFs.disabled = btnFs.hidden;
  };

  let expanded = false;
  function setExpanded(value) {
    if (expanded === value) return;
    expanded = value;
    bar.classList.toggle('mobile-quickbar--collapsed', !expanded);
    bar.classList.toggle('mobile-quickbar--expanded', expanded);
    tab.setAttribute('aria-expanded', String(expanded));
    setButtonTooltip(tab, t(expanded ? 'quickbar.close' : 'quickbar.open'));
    togglePipMenu(false);
    toggleSesionMenu(false);
    if (expanded) {
      panel.scrollTop = 0;
      // Escape, y «atrás» en el móvil: primero vuelve de los paneles flotantes y luego cierra
      abrirDialogo('menu', bar, () => {
        if (panel.classList.contains('ve-paneles')) btnVolver.click();
        else if (panel.classList.contains('ve-sesion')) btnVolverSesion.click();
        else setExpanded(false);
      });
    } else {
      cerrarDialogo(bar);
    }
  }

  tab.addEventListener('click', () => {
    setExpanded(!expanded);
  });
  // Fuera del panel, la barra pone un velo que recoge el toque: cerrar no puede mover un mando ni poner un pin
  bar.addEventListener('click', (e) => {
    if (e.target === bar) setExpanded(false);
  });

  btnPan.addEventListener('click', () => {
    const lock = getCandado();
    if (!lock.enabled) return;
    lock.setPan(!lock.panLocked);
    applyPressedState();
  });

  btnZoom.addEventListener('click', () => {
    const lock = getCandado();
    if (!lock.enabled) return;
    lock.setZoom(!lock.zoomLocked);
    applyPressedState();
  });

  btnFs.addEventListener('click', async () => {
    if (btnFs.disabled) return;
    setExpanded(false);
    try {
      if (document.fullscreenElement) {
        // Pre-calcular dimensiones para salida de fullscreen
        if (typeof window.__synthPrepareForFullscreen === 'function') {
          window.__synthPrepareForFullscreen(false);
        }
        await document.exitFullscreen();
      } else {
        // Pre-calcular dimensiones para entrada a fullscreen
        if (typeof window.__synthPrepareForFullscreen === 'function') {
          window.__synthPrepareForFullscreen(true);
        }
        await document.documentElement.requestFullscreen();
      }
    } catch (error) {
      log.error('No se pudo alternar pantalla completa:', error);
    } finally {
      applyPressedState();
    }
  });

  window.addEventListener('pip:focuschange', applyPressedState);
  window.addEventListener('pip:lockchange', applyPressedState);
  window.addEventListener('pip:open', applyPressedState);
  document.addEventListener('synth:bloqueoVistaChange', applyPressedState);
  window.addEventListener('pip:close', applyPressedState);

  document.addEventListener('fullscreenchange', applyPressedState);
  displayModeQueries.forEach(mq => mq.addEventListener('change', applyPressedState));

  // Handler del botón de MUTE global
  let isMuted = false;
  
  function updateMuteButton(muted) {
    isMuted = muted;
    btnMute.innerHTML = iconSvg(muted ? 'ti-volume-off' : 'ti-volume');
    setButtonTooltip(btnMute, t(muted ? 'quickbar.unmute' : 'quickbar.mute'));
    btnMute.setAttribute('aria-pressed', String(muted));
    btnMute.classList.toggle('is-muted', muted);
  }
  
  btnMute.addEventListener('click', () => {
    document.dispatchEvent(new CustomEvent('synth:toggleMute'));
  });
  
  // Escuchar cambios de estado de mute desde engine
  document.addEventListener('synth:muteChanged', (e) => {
    updateMuteButton(e.detail?.muted ?? false);
  });
  
  // Inicializar sistema de atajos de teclado personalizables
  keyboardShortcuts.init();

  // Botón de grabación de audio
  const btnRecord = opcion('btnRecord', 'ti-circle', 'quickbar.record', { atajo: 'record' });

  function updateRecordButton(recording) {
    btnRecord.querySelector('.quick-panel__icono').innerHTML = iconSvg(recording ? 'ti-player-stop' : 'ti-circle');
    rotular(btnRecord.querySelector('.quick-panel__nombre'), recording ? 'quickbar.stopRecording' : 'quickbar.record');
    btnRecord.setAttribute('aria-pressed', String(recording));
    btnRecord.classList.toggle('is-recording', recording);
  }
  
  btnRecord.addEventListener('click', () => {
    setExpanded(false);
    document.dispatchEvent(new CustomEvent('synth:toggleRecording'));
  });
  
  // Escuchar cambios de estado de grabación
  document.addEventListener('synth:recordingChanged', (e) => {
    updateRecordButton(e.detail?.recording ?? false);
  });

  // La llave: encenderlo o apagarlo (encendido.js)
  const btnLlave = opcion('btnLlave', 'ti-power', 'quickbar.turnOn', { atajo: 'encender' });
  const actualizarLlave = () => {
    rotular(btnLlave.querySelector('.quick-panel__nombre'), isEncendido() ? 'quickbar.turnOff' : 'quickbar.turnOn');
    btnLlave.classList.toggle('is-active', isEncendido());
  };
  btnLlave.addEventListener('click', () => {
    setExpanded(false);
    document.dispatchEvent(new CustomEvent('synth:alternarEncendido'));
  });
  document.addEventListener('synth:encendidoChange', actualizarLlave);
  actualizarLlave();

  // Lo que se enciende y se apaga. El panel se queda abierto: se ve lo que hace
  const interruptor = (id, icono, nombre, { atajo, aviso, leer, poner }) => {
    const boton = opcion(id, icono, nombre, { atajo });
    const actualizar = () => {
      boton.setAttribute('aria-pressed', String(leer()));
      boton.classList.toggle('is-active', leer());
    };
    boton.addEventListener('click', () => poner(!leer()));
    document.addEventListener(aviso, actualizar);
    actualizar();
    return boton;
  };
  // Las luces (utils/corriente.js): la sala, a oscuras, y PANEL LIGHTS
  const btnSalaAOscuras = interruptor('btnSalaAOscuras', 'ti-moon', 'settings.display.salaAOscuras',
    { atajo: 'salaAOscuras', aviso: 'synth:lucesPuestas', leer: isSalaAOscuras, poner: setSalaAOscuras });
  const btnPanelLights = interruptor('btnPanelLights', 'ti-bulb', 'settings.display.panelLights',
    { atajo: 'panelLights', aviso: 'synth:lucesPuestas', leer: getPanelLights, poner: setPanelLights });
  // En el modo Ventanas no sale nunca, y no hay nada que quitar
  const btnMinimapa = opcion('btnMinimapa', 'ti-map', 'settings.display.minimapa', { detalle: 'settings.display.minimapa.siempre' });
  // Son tres: cada toque pasa a la siguiente, y debajo pone cuál es
  const ponerMinimapa = () => {
    const cual = getMinimapa();
    rotular(btnMinimapa.querySelector('.quick-panel__detalle'), `settings.display.minimapa.${cual}`);
    btnMinimapa.setAttribute('aria-pressed', String(cual !== 'no'));
    btnMinimapa.classList.toggle('is-active', cual !== 'no');
  };
  btnMinimapa.addEventListener('click', () => {
    setMinimapa(OPCIONES_MINIMAPA[(OPCIONES_MINIMAPA.indexOf(getMinimapa()) + 1) % OPCIONES_MINIMAPA.length]);
  });
  document.addEventListener('synth:minimapaChange', ponerMinimapa);
  ponerMinimapa();
  const esconderMinimapa = () => { btnMinimapa.hidden = !isModoZoom(); };
  document.addEventListener('synth:modoTrabajoChange', esconderMinimapa);
  esconderMinimapa();

  // Botón de reset (Init)
  const btnReset = opcion('btnReset', 'ti-refresh', 'quickbar.reset', { atajo: 'reset' });
  btnReset.classList.add('quick-panel__opcion--danger');
  btnReset.addEventListener('click', () => {
    setExpanded(false);
    pedirReinicio();
  });

  // Botón OSC (solo visible si OSC está disponible)
  const btnOsc = opcion('btnOsc', 'ti-broadcast-off', 'settings.tab.osc');
  btnOsc.hidden = !oscBridge.isAvailable();

  function updateOscButton(enabled) {
    btnOsc.querySelector('.quick-panel__icono').innerHTML = iconSvg(enabled ? 'ti-broadcast' : 'ti-broadcast-off');
    btnOsc.setAttribute('aria-pressed', String(enabled));
    btnOsc.classList.toggle('is-osc-active', enabled);
  }
  
  updateOscButton(false);
  
  btnOsc.addEventListener('click', () => {
    document.dispatchEvent(new CustomEvent('osc:toggle'));
  });
  
  // Escuchar cambios de estado OSC
  document.addEventListener('osc:statusChanged', (e) => {
    updateOscButton(e.detail?.enabled ?? false);
  });

  // Botón de la sala: cuántos aparatos tocan este Synthi, y si el máster es este (lo lleva ui/salaControl.js)
  const btnSala = opcion('btnSala', 'ti-users', 'quickbar.sala.name', { detalle: 'sala.title' });
  const salaCuenta = document.createElement('span');
  salaCuenta.className = 'quickbar-sala-cuenta';
  btnSala.querySelector('.quick-panel__icono').appendChild(salaCuenta);
  const salaMaestro = document.createElement('span');
  salaMaestro.className = 'quickbar-sala-maestro';
  btnSala.querySelector('.quick-panel__icono').appendChild(salaMaestro);

  function updateSalaButton(detalle = salaActual) {
    salaActual = detalle;
    const dentro = detalle.estado !== 'fuera';
    salaCuenta.textContent = dentro ? String(detalle.n) : '';
    salaCuenta.hidden = !dentro;
    salaMaestro.hidden = !(dentro && detalle.maestro);
    const linea = btnSala.querySelector('.quick-panel__detalle');
    rotular(linea, 'sala.title');
    if (dentro) {
      linea.removeAttribute('data-i18n');
      linea.textContent = detalle.sala;
    }
    btnSala.setAttribute('aria-label', !dentro ? t('quickbar.sala')
      : t(detalle.maestro ? 'quickbar.salaMaster' : 'quickbar.salaIn', { sala: detalle.sala, n: detalle.n }));
    btnSala.setAttribute('aria-pressed', String(dentro));
    btnSala.classList.toggle('is-sala-activa', dentro);
    btnSala.classList.toggle('is-sala-aviso', !!detalle.aviso);
    updateTabAviso();
  }

  updateSalaButton();
  btnSala.addEventListener('click', () => {
    setExpanded(false);
    document.dispatchEvent(new CustomEvent('sala:abrir'));
  });
  document.addEventListener('sala:estado', (e) => updateSalaButton(e.detail));

  // Botón Keyboard (teclados flotantes)
  const btnKeyboard = opcion('btnKeyboard', 'ti-piano', 'quickbar.keyboard', { atajo: 'toggleKeyboard' });

  function updateKeyboardButton() {
    const open = isKeyboardOpen();
    btnKeyboard.setAttribute('aria-pressed', String(open));
    btnKeyboard.classList.toggle('is-active', open);
  }

  btnKeyboard.addEventListener('click', () => {
    setExpanded(false);
    toggleKeyboard();
    updateKeyboardButton();
  });

  document.addEventListener('synth:keyboardToggle', () => {
    updateKeyboardButton();
  });

  // Los tutoriales (tutoriales/entrada.js)
  const btnAprender = opcion('btnAprender', 'ti-school', 'quickbar.learn', { detalle: 'quickbar.learn.detail' });
  btnAprender.classList.add('quick-panel__opcion--aprender');
  btnAprender.addEventListener('click', () => {
    setExpanded(false);
    document.dispatchEvent(new CustomEvent('synth:aprender'));
  });

  // Qué está en marcha y a dónde va (estado/ventana.js)
  const btnEstado = opcion('btnEstado', 'ti-search', 'estado.title');
  btnEstado.addEventListener('click', () => {
    setExpanded(false);
    document.dispatchEvent(new CustomEvent('estado:ventana'));
  });

  const fijar = grupo('fijar', 'quickbar.group.holdView', [btnPan, btnZoom]);
  const tituloFijar = fijar.querySelector('.quick-panel__titulo');
  const panel = document.createElement('div');
  panel.id = 'quickPanel';
  panel.className = 'quick-panel';
  const inicio = document.createElement('div');
  inicio.className = 'quick-panel__inicio';
  inicio.append(
    btnAprender, btnSonidos, btnDemos, btnSettings,
    btnLlave, btnSalaAOscuras, btnPanelLights,
    grupo('sonido', 'quickbar.group.sound', [btnPatches, btnRecord, btnSesion, btnReset]),
    grupo('pantalla', 'quickbar.group.screen', [btnKeyboard, btnPip, btnFs, btnEstado]),
    fijar, btnMinimapa,
    grupo('conectar', 'quickbar.group.connect', [btnSala, btnOsc])
  );
  panel.append(inicio, pipMenu, sesionMenu);

  fixedGroup.append(btnUndo, btnRedo, btnMute, tab);
  bar.append(fixedGroup, panel);
  document.body.appendChild(bar);

  applyPressedState();
  
  // Configurar long-press para tooltips en móvil
  setupAllLongPressTooltips([btnUndo, btnRedo, btnMute, tab]);

  // Actualizar tooltips cuando cambie el idioma
  onLocaleChange(() => {
    setButtonTooltip(btnMute, t(isMuted ? 'quickbar.unmute' : 'quickbar.mute'));
    setButtonTooltip(tab, t(expanded ? 'quickbar.close' : 'quickbar.open'));
    setButtonTooltip(btnUndo, t('quickbar.undo'));
    setButtonTooltip(btnRedo, t('quickbar.redo'));
    updateSalaButton();
    applyPressedState(); // El título de «Fijar»
  });

  // ─── Visibilidad del quickbar (toggle desde menú nativo de Electron) ───
  // En Electron, el quickbar se puede ocultar porque el menú nativo cubre
  // todas las acciones. El botón de mute siempre permanece visible.
  function sincronizarMuteFlotante() {
    const flotante = document.getElementById('floatingMuteBtn');
    if (!flotante) return;
    flotante.innerHTML = btnMute.innerHTML;
    for (const attr of ['aria-pressed', 'aria-label']) flotante.setAttribute(attr, btnMute.getAttribute(attr));
    flotante.classList.toggle('is-muted', isMuted);
  }

  function setQuickbarVisibility(visible) {
    if (!visible) setExpanded(false);
    bar.style.display = visible ? '' : 'none';
    // Siempre mostrar el mute como botón flotante cuando el quickbar está oculto
    let floatingMute = document.getElementById('floatingMuteBtn');
    if (!visible) {
      if (!floatingMute) {
        floatingMute = document.createElement('button');
        floatingMute.id = 'floatingMuteBtn';
        floatingMute.type = 'button';
        floatingMute.className = 'mobile-quickbar__btn mobile-quickbar__mute floating-mute-btn';
        floatingMute.addEventListener('click', () => {
          document.dispatchEvent(new CustomEvent('synth:toggleMute'));
        });
        document.body.appendChild(floatingMute);
      }
      floatingMute.style.display = '';
      sincronizarMuteFlotante();
    } else if (floatingMute) {
      floatingMute.style.display = 'none';
    }
    document.dispatchEvent(new CustomEvent('synth:quickbarVisibilityChanged', {
      detail: { visible }
    }));
  }

  // Escuchar toggle de visibilidad desde menú de Electron
  document.addEventListener('synth:toggleQuickbar', (e) => {
    const visible = e.detail?.visible ?? bar.style.display === 'none';
    setQuickbarVisibility(visible);
    try {
      localStorage.setItem('synthigme-quickbar-visible', String(visible));
    } catch { /* ignore */ }
  });

  // Sincronizar mute al botón flotante cuando cambia
  document.addEventListener('synth:muteChanged', sincronizarMuteFlotante);
  onLocaleChange(sincronizarMuteFlotante);

  // Restaurar visibilidad guardada (en Electron)
  if (typeof window.menuAPI !== 'undefined') {
    try {
      const saved = localStorage.getItem('synthigme-quickbar-visible');
      if (saved === 'false') {
        setQuickbarVisibility(false);
      }
    } catch { /* ignore */ }
  }
}
