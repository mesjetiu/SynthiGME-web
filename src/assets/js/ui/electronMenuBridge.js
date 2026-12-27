/**
 * Puente con el menú nativo de Electron (electron/menuTemplate.cjs).
 *
 * - Lo que se pulsa en el menú llega como { action, data } y se hace por el mismo camino que en
 *   la web: los ajustes moviendo su control del diálogo de Ajustes (SettingsModal.ponerAjuste);
 *   lo demás, con los eventos de la barra rápida y los atajos.
 * - Con cada cambio se vuelve a leer todo el estado y, si algo es distinto, se manda al menú.
 * - Los textos van enteros en cada cambio de idioma: no hay lista de claves que mantener.
 *
 * Solo se activa si window.menuAPI existe (la pone electron/preload.cjs).
 */

import { SESION_EN_REPOSO } from './sesionMenu.js';
import { getTextos, onLocaleChange, getLocale, getSupportedLocales } from '../i18n/index.js';
import { getOpenPips, toggleRememberedPip, openAllPips, closeAllPips } from './pipManager.js';
import { openKeyboard, closeKeyboard, isKeyboardOpen } from './keyboardWindow.js';
import { keyboardShortcuts } from './keyboardShortcuts.js';
import { undoRedoManager } from '../state/undoRedoManager.js';
import { midiLearnManager } from '../midi/midiLearnManager.js';
import { getCandado } from './candado.js';
import { accionesMidi } from './ajustes/paginaMidi.js';
import { isEncendido } from '../utils/corriente.js';
import { pedirReinicio } from './pedirReinicio.js';
import { createLogger } from '../utils/logger.js';

const log = createLogger('MenuBridge');

const emitir = (nombre, detail) => document.dispatchEvent(new CustomEvent(nombre, { detail }));

/** Con una ventana flotante enfocada, el zoom es el suyo. */
const zoom = (direccion, evento) => {
  if (window.__synthFocusedPip && window.__synthZoomFocusedPip) window.__synthZoomFocusedPip(direccion);
  else emitir(evento);
};

async function pantallaCompleta() {
  const entrar = !document.fullscreenElement;
  window.__synthPrepareForFullscreen?.(entrar);
  if (entrar) await document.documentElement.requestFullscreen();
  else await document.exitFullscreen();
}

/**
 * @param {import('./settingsModal.js').SettingsModal} ajustes
 * @param {() => void} repintar - manda el estado aunque no haya cambiado
 */
function crearAcciones(ajustes, repintar) {
  return {
    ajuste: ({ control, valor }) => {
      if (ajustes.ponerAjuste(control, valor)) return;
      log.warn(`El menú pide ${control} = ${valor} y no se puede poner`);
      repintar(); // el nativo ya ha movido la marca de los radios
    },
    openSettings: ({ tab, control } = {}) => emitir('synth:toggleSettings', { tabId: tab, control }),

    alternarEncendido: () => emitir('synth:alternarEncendido'),
    togglePatches: () => emitir('synth:togglePatches'),
    sonidos: () => emitir('synth:sonidos'),
    demos: () => emitir('synth:demos'),
    deshacer: () => emitir('synth:undo'),
    rehacer: () => emitir('synth:redo'),
    resetSynth: () => pedirReinicio(),

    toggleQuickbar: ({ visible }) => emitir('synth:toggleQuickbar', { visible }),
    toggleFullscreen: () => pantallaCompleta().catch(err => log.error('Pantalla completa:', err)),
    zoomIn: () => zoom('in', 'synth:zoomIn'),
    zoomOut: () => zoom('out', 'synth:zoomOut'),
    zoomReset: () => zoom('reset', 'synth:zoomReset'),
    setLockPan: ({ enabled }) => getCandado().setPan(enabled),
    setLockZoom: ({ enabled }) => getCandado().setZoom(enabled),

    toggleMute: () => emitir('synth:toggleMute'),
    toggleRecording: () => emitir('synth:toggleRecording'),

    sesionGrabar: () => emitir('sesion:grabar'),
    sesionTocar: () => emitir('sesion:tocar'),
    sesionPrincipio: () => emitir('sesion:principio'),
    sesionEspera: ({ ms }) => emitir('sesion:espera', { ms }),
    sesionVentana: () => emitir('sesion:ventana'),
    sesionGuardar: () => emitir('sesion:guardar'),
    sesionAbrir: () => emitir('sesion:abrir'),

    togglePip: ({ panelId }) => toggleRememberedPip(panelId),
    detachAllPips: () => openAllPips(),
    attachAllPips: () => closeAllPips(),
    setKeyboardVisible: ({ visible }) => (visible ? openKeyboard() : closeKeyboard()),

    salaAbrir: () => emitir('sala:abrir'),
    salaSalir: () => emitir('sala:salir'),
    salaMaestro: () => emitir('sala:maestro'),
    salaCandado: ({ candado }) => emitir('sala:candado', { candado }),

    midiClearAll: () => accionesMidi.borrarTodas(),
    midiExport: () => accionesMidi.exportar(),
    midiImport: () => accionesMidi.importar(),

    toggleOsc: () => emitir('osc:toggle'),

    aprender: () => emitir('synth:aprender'),
    estadoVentana: () => emitir('estado:ventana')
  };
}

/** Un atajo de la web en el formato de Electron, o null si no hay o no sabe enseñarlo. */
export function acelerador({ key = '', ctrl, alt, shift } = {}) {
  const tecla = /^[a-z0-9]$/i.test(key) ? key.toUpperCase() : /^F\d{1,2}$/.test(key) ? key : null;
  if (!tecla) return null;
  return [ctrl && 'Ctrl', alt && 'Alt', shift && 'Shift', tecla].filter(Boolean).join('+');
}

/** Lo que la web solo cuenta con eventos, sin sitio donde preguntarlo. */
const oido = {
  muted: false,
  recording: false,
  patchBrowserOpen: false,
  oscEnabled: false,
  midiDeviceCount: 0,
  sesion: SESION_EN_REPOSO,
  sala: { dentro: false, nombre: '', n: 1, maestro: false, candado: false, entrando: false }
};

/** Todo el estado que pinta el menú: las claves de ESTADO_INICIAL en menuTemplate.cjs. */
function leerEstado(ajustes) {
  const abiertas = getOpenPips();
  const { enabled, vista, panLocked, zoomLocked } = getCandado();
  return {
    ...oido,
    encendido: isEncendido(),
    ajustes: ajustes.leerAjustes(),
    atajos: Object.fromEntries(Object.entries(keyboardShortcuts.getAll())
      .map(([id, b]) => [id, acelerador(b)]).filter(([, a]) => a)),
    quickbarVisible: document.getElementById('mobileQuickbar')?.style.display !== 'none',
    puedeDeshacer: undoRedoManager.canUndo,
    puedeRehacer: undoRedoManager.canRedo,
    bloqueo: { posible: enabled, vista, pan: panLocked, zoom: zoomLocked },
    pipPanels: Object.fromEntries(abiertas.map(id => [id, true])),
    keyboardVisible: isKeyboardOpen(),
    midiMappingCount: midiLearnManager.mappingCount
  };
}

/** Evento de document → lo que se apunta de él */
const OIDOS = {
  'synth:muteChanged': (d) => ({ muted: !!d.muted }),
  'synth:recordingChanged': (d) => ({ recording: !!d.recording }),
  'synth:patchBrowserChanged': (d) => ({ patchBrowserOpen: !!d.open }),
  'osc:statusChanged': (d) => ({ oscEnabled: !!d.enabled }),
  'midi:statusChanged': (d) => ({ midiDeviceCount: d.inputs?.length ?? 0 }),
  'midi:devicesChanged': (d) => ({ midiDeviceCount: d.count ?? 0 }),
  'sesion:estado': (d) => ({ sesion: { ...d } }),
  'sala:estado': (d) => ({
    sala: {
      dentro: d.estado !== 'fuera', entrando: d.estado === 'entrando', nombre: d.sala, n: d.n,
      maestro: !!d.maestro, candado: !!d.candado
    }
  })
};

/** Eventos de document tras los que basta con volver a mirar */
const AVISOS = ['synth:settingChanged', 'synth:dspChanged', 'synth:telemetryEnabledChange', 'synth:quickbarVisibilityChanged',
  'synth:bloqueoVistaChange', 'synth:cabecerasFijasChange', 'synth:minimapaChange', 'synth:modoTrabajoChange', 'synth:vistaChange',
  'synth:inclinacionChange', 'synth:luzArmarioChange', 'synth:encendidoChange', 'synth:lucesPuestas', 'synth:keyboardToggle', 'midi:mappingChanged', 'midi:enabledChanged'];

/** Los de las ventanas flotantes van por window */
const AVISOS_VENTANAS = ['pip:open', 'pip:close', 'pip:focuschange', 'pip:lockchange'];

let iniciado = false;

/**
 * Se llama con la interfaz ya montada (barra rápida, Ajustes, navegación).
 * @param {{ ajustes: import('./settingsModal.js').SettingsModal }} deps
 */
export function initElectronMenuBridge({ ajustes }) {
  if (iniciado || !window.menuAPI) return;
  iniciado = true;

  let enviado = '';
  let pendiente = false;
  const sincronizar = () => {
    // Un gesto suelta varios eventos seguidos: se mira una vez, cuando ya han pasado todos
    if (pendiente) return;
    pendiente = true;
    queueMicrotask(() => {
      pendiente = false;
      const estado = leerEstado(ajustes);
      const foto = JSON.stringify(estado);
      if (foto === enviado) return;
      enviado = foto;
      window.menuAPI.syncMenuState(estado);
    });
  };
  const enviarTextos = () => window.menuAPI.syncTranslations({
    idioma: getLocale(), idiomas: getSupportedLocales(), textos: getTextos()
  });

  ajustes.enlazarMenu(sincronizar);
  for (const [evento, leer] of Object.entries(OIDOS)) {
    document.addEventListener(evento, (e) => {
      Object.assign(oido, leer(e.detail ?? {}));
      sincronizar();
    });
  }
  for (const evento of AVISOS) document.addEventListener(evento, sincronizar);
  for (const evento of AVISOS_VENTANAS) window.addEventListener(evento, sincronizar);
  undoRedoManager.onChange(sincronizar);
  keyboardShortcuts.onChange(sincronizar);
  onLocaleChange(() => { enviarTextos(); sincronizar(); });

  const acciones = crearAcciones(ajustes, () => { enviado = ''; sincronizar(); });
  window.menuAPI.onMenuAction(({ action, data }) => {
    if (!Object.hasOwn(acciones, action)) {
      log.error(`Acción de menú desconocida: ${action}`);
      return;
    }
    acciones[action](data ?? {});
  });

  sincronizar();
  enviarTextos();
}
