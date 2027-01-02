/**
 * Qué ajustes hay y qué hace cada uno. Una entrada por ajuste: dónde se guarda, cuánto vale de
 * serie, a quién se avisa y cómo se llama. SettingsModal los pinta y los mantiene al día.
 *
 * Cada entrada:
 * - `id`: el del control en la página. El menú de Electron mueve el control por ese id
 *   (electron/menuTemplate.cjs), así que no se cambia por las buenas.
 * - `tipo`: 'interruptor', 'desplegable' o 'deslizador'.
 * - `leer()` y `poner(valor, ventana)`: el valor de ahora, y cambiarlo.
 * - `visible()`, `activo()`: si sale, y si se puede tocar. Se miran tras cada cambio.
 * - `nombre`, `detalle`: claves de texto. `compuesto()` da el detalle cuando hay que componerlo.
 *
 * Al añadir uno hay que decidir si va también en el menú de escritorio:
 * tests/electron/menuFrenteALaWeb.test.js no pasa hasta que se decide.
 *
 * @module ui/ajustes/catalogo
 */

import { t, getLocale, setLocale, getSupportedLocales } from '../../i18n/index.js';
import { STORAGE_KEYS, AUTOSAVE_INTERVALS, DEFAULT_AUTOSAVE_INTERVAL } from '../../utils/constants.js';
import { guardarAjuste, leerSiNo } from '../../utils/almacen.js';
import { WakeLockManager } from '../../utils/wakeLock.js';
import { setEnabled as telemetrySetEnabled, hayDireccion } from '../../utils/telemetry.js';
import { getGlowPreset, setGlowPreset, getGlowPresetIds } from '../glowManager.js';
import { OPCIONES_MINIMAPA, getMinimapa, setMinimapa } from '../minimapa.js';
import { getCabecerasFijas, setCabecerasFijas } from '../cabecerasMatriz.js';
import { ConfirmDialog } from '../confirmDialog.js';
import { midiLearnManager } from '../../midi/midiLearnManager.js';
import {
  getVistaGeneral, setVistaGeneral, getInclinacionPupitre, setInclinacionPupitre,
  getLuzArmario, setLuzArmario, getModoTrabajo, setModoTrabajo, isModoZoom, MODOS_TRABAJO, VISTAS
} from '../../utils/muebleState.js';
import { getEncenderAlAbrir, setEncenderAlAbrir } from '../../encendido.js';
import { getPanelLights, isSalaAOscuras, setPanelLights, setSalaAOscuras } from '../../utils/corriente.js';
import { PROPORCIONES_MUEBLE } from '../../utils/muebleProporciones.js';

const K = STORAGE_KEYS;
const avisar = (suceso, detail) => document.dispatchEvent(new CustomEvent(suceso, { detail }));

/** Sin rótulos, los cuatro sueltos no se ven; lo que tuvieran puesto se queda guardado. */
const conRotulos = () => leerSiNo(K.TOOLTIPS, true);

/** Interruptor guardado en el navegador; al cambiar, lo guarda y avisa. */
const siNo = (id, clave, deSerie, alCambiar, resto) => ({
  id,
  tipo: 'interruptor',
  leer: () => leerSiNo(clave, deSerie),
  poner: (valor, ventana) => {
    guardarAjuste(clave, valor);
    alCambiar?.(valor, ventana);
  },
  ...resto
});

/** Desplegable cuyos textos son `prefijo.valor`. */
const lista = (prefijo, valores) => valores.map(v => [v, `${prefijo}.${v}`]);

/** Cómo se pintan los mandos: los del Synthi, o los sencillos. */
export function aplicarEstiloDeMandos(estilo = localStorage.getItem(K.KNOB_STYLE)) {
  document.body.classList.toggle('knob-style-css', estilo === 'css');
}

/** Lo que ha elegido quien usa la aplicación para el autoguardado. */
export function intervaloDeAutoguardado() {
  const v = localStorage.getItem(K.AUTOSAVE_INTERVAL);
  return v && Object.hasOwn(AUTOSAVE_INTERVALS, v) ? v : DEFAULT_AUTOSAVE_INTERVAL;
}

const restaura = () => leerSiNo(K.RESTORE_ON_START, true);
const enMueble = () => getVistaGeneral() === 'mueble';

// ─── General ───

const GENERAL = [
  {
    filas: [{
      id: 'languageSelect',
      tipo: 'desplegable',
      nombre: 'settings.language',
      opciones: () => lista('settings.language', getSupportedLocales()),
      leer: getLocale,
      poner: (idioma) => setLocale(idioma)
    }]
  },
  {
    titulo: 'settings.autosave',
    filas: [
      {
        id: 'autoSaveInterval',
        tipo: 'desplegable',
        nombre: 'settings.autosave.interval',
        detalle: 'settings.autosave.description',
        opciones: () => lista('settings.autosave.interval', ['off', '30s', '1m', '5m', '10m']),
        leer: intervaloDeAutoguardado,
        poner: (clave, ventana) => {
          guardarAjuste(K.AUTOSAVE_INTERVAL, clave);
          ventana.onAutoSaveIntervalChange?.(AUTOSAVE_INTERVALS[clave], clave);
        }
      },
      siNo('saveOnExitCheckbox', K.SAVE_ON_EXIT, true, (si, ventana) => ventana.onSaveOnExitChange?.(si),
        { nombre: 'settings.autosave.onExit' }),
      siNo('restoreOnStartCheckbox', K.RESTORE_ON_START, true, (si, ventana) => ventana.onRestoreOnStartChange?.(si),
        { nombre: 'settings.autosave.restoreOnStart', detalle: 'settings.autosave.restoreOnStart.description' }),
      siNo('askBeforeRestoreCheckbox', K.ASK_BEFORE_RESTORE, true, (si) => {
        // Vuelve a preguntar: la respuesta recordada, fuera
        if (si) ConfirmDialog.clearRememberedChoice('restore-last-session');
      }, { nombre: 'settings.autosave.askBeforeRestore', visible: restaura })
    ]
  },
  {
    titulo: 'settings.group.app',
    filas: [
      {
        id: 'encenderAlAbrir',
        tipo: 'interruptor',
        nombre: 'settings.synth.encenderAlAbrir',
        detalle: 'settings.synth.encenderAlAbrir.description',
        leer: getEncenderAlAbrir,
        poner: setEncenderAlAbrir
      },
      {
        id: 'confirmResetCheckbox',
        tipo: 'interruptor',
        nombre: 'settings.synth.confirmReset',
        leer: () => localStorage.getItem(K.CONFIRM_SYNTH_RESET) !== 'false',
        poner: (si) => si ? localStorage.removeItem(K.CONFIRM_SYNTH_RESET) : guardarAjuste(K.CONFIRM_SYNTH_RESET, false)
      },
      siNo('wakeLockCheckbox', K.WAKE_LOCK_ENABLED, true, (si, ventana) => ventana.onWakeLockChange?.(si), {
        nombre: 'settings.wakelock',
        compuesto: () => WakeLockManager.isSupported() ? '' : t('settings.wakelock.unsupported'),
        activo: () => WakeLockManager.isSupported()
      }),
      {
        // Solo si esta versión tiene adónde enviarlos
        id: 'telemetryEnabledCheckbox',
        tipo: 'interruptor',
        existe: hayDireccion,
        nombre: 'settings.telemetry.label',
        detalle: 'settings.telemetry.description',
        leer: () => leerSiNo(K.TELEMETRY_ENABLED, false),
        poner: (enabled) => {
          telemetrySetEnabled(enabled);
          avisar('synth:telemetryEnabledChange', { enabled });
        }
      },
      { propia: 'filaDeActualizaciones' }
    ]
  }
];

// ─── Pantalla ───

const { inclinacion: INCLINACION, luzArmario: LUZ } = PROPORCIONES_MUEBLE;

const PANTALLA = [
  {
    titulo: 'settings.group.instrument',
    filas: [
      {
        id: 'modoTrabajo',
        tipo: 'desplegable',
        nombre: 'settings.display.modoTrabajo',
        detalle: 'settings.display.modoTrabajo.description',
        opciones: () => lista('settings.display.modoTrabajo', [...MODOS_TRABAJO].reverse()),
        leer: getModoTrabajo,
        poner: setModoTrabajo
      },
      {
        id: 'vistaGeneral',
        tipo: 'desplegable',
        nombre: 'settings.display.vistaGeneral',
        detalle: 'settings.display.vistaGeneral.description',
        opciones: () => lista('settings.display.vistaGeneral', VISTAS),
        leer: getVistaGeneral,
        poner: setVistaGeneral
      },
      {
        id: 'inclinacionPupitre',
        tipo: 'deslizador',
        ...INCLINACION,
        unidad: '°',
        nombre: 'settings.display.inclinacionPupitre',
        // La de serie, siempre a la vista
        compuesto: () => t('settings.display.porDefecto', { valor: `${INCLINACION.porDefecto}°` }),
        visible: enMueble,
        leer: getInclinacionPupitre,
        poner: (grados) => setInclinacionPupitre(Number(grados))
      },
      {
        id: 'minimapa',
        tipo: 'desplegable',
        nombre: 'settings.display.minimapa',
        detalle: 'settings.display.minimapa.description',
        // En el modo Ventanas la vista no se acerca, y no sale nunca
        visible: isModoZoom,
        opciones: () => lista('settings.display.minimapa', OPCIONES_MINIMAPA),
        leer: getMinimapa,
        poner: setMinimapa
      },
      siNo('pipRememberCheckbox', K.REMEMBER_VISUAL_LAYOUT, false, (remember) => {
        avisar('synth:settingChanged', { key: 'rememberVisualLayout', value: remember });
        if (!remember) {
          localStorage.removeItem(STORAGE_KEYS.PIP_STATE);
          localStorage.removeItem(STORAGE_KEYS.VIEWPORT_STATE);
          localStorage.removeItem(STORAGE_KEYS.KEYBOARD_STATE);
        }
      }, { nombre: 'settings.display.pip.remember', detalle: 'settings.display.pip.description' })
    ]
  },
  {
    titulo: 'settings.group.lights',
    filas: [
      {
        id: 'salaAOscuras',
        tipo: 'interruptor',
        nombre: 'settings.display.salaAOscuras',
        detalle: 'settings.display.salaAOscuras.description',
        leer: isSalaAOscuras,
        poner: setSalaAOscuras
      },
      {
        id: 'panelLights',
        tipo: 'interruptor',
        nombre: 'settings.display.panelLights',
        detalle: 'settings.display.panelLights.description',
        leer: getPanelLights,
        poner: setPanelLights
      },
      {
        id: 'luzArmario',
        tipo: 'deslizador',
        ...LUZ,
        unidad: ' %',
        // Se va viendo mientras se mueve
        vivo: true,
        nombre: 'settings.display.luzArmario',
        visible: enMueble,
        leer: getLuzArmario,
        poner: (luz) => setLuzArmario(Number(luz))
      }
    ]
  },
  {
    titulo: 'settings.group.panels',
    filas: [
      {
        id: 'knobStyle',
        tipo: 'desplegable',
        nombre: 'settings.display.knobStyle',
        opciones: () => lista('settings.display.knobStyle', ['svg', 'css']),
        leer: () => localStorage.getItem(K.KNOB_STYLE) === 'css' ? 'css' : 'svg',
        poner: (estilo) => {
          guardarAjuste(K.KNOB_STYLE, estilo);
          aplicarEstiloDeMandos(estilo);
        }
      },
      {
        id: 'glowPreset',
        tipo: 'desplegable',
        nombre: 'settings.display.glow',
        detalle: 'settings.display.glow.description',
        opciones: () => lista('settings.display.glow', getGlowPresetIds()),
        leer: getGlowPreset,
        poner: setGlowPreset
      },
      {
        id: 'cabecerasFijas',
        tipo: 'interruptor',
        nombre: 'settings.display.matrixHeaders',
        detalle: 'settings.display.matrixHeaders.description',
        leer: getCabecerasFijas,
        poner: setCabecerasFijas
      },
      siNo('inactivePinsCheckbox', K.SHOW_INACTIVE_PINS, false,
        (show) => avisar('synth:showInactivePinsChange', { show }),
        { nombre: 'settings.display.inactivePins.show', detalle: 'settings.display.inactivePins.description' }),
      {
        id: 'seqDisplayFormat',
        tipo: 'desplegable',
        nombre: 'settings.display.seqDisplayFormat',
        opciones: () => lista('settings.display.seqDisplayFormat', ['decimal', 'hex']),
        leer: () => localStorage.getItem(K.SEQUENCER_DISPLAY_FORMAT) === 'hex' ? 'hex' : 'decimal',
        poner: (format) => {
          guardarAjuste(K.SEQUENCER_DISPLAY_FORMAT, format);
          avisar('synth:seqDisplayFormatChange', { format });
        }
      }
    ]
  },
  {
    titulo: 'settings.group.hints',
    filas: [
      siNo('signalFlowEnabled', K.SIGNAL_FLOW_ENABLED, true,
        (enabled) => avisar('synth:signalFlowEnabledChanged', { enabled }),
        { nombre: 'settings.signalFlow.enabled', detalle: 'settings.signalFlow.description' }),
      {
        // Se guarda al revés: si hace falta la tecla
        id: 'signalFlowNoModifier',
        tipo: 'interruptor',
        nombre: 'settings.signalFlow.noModifier',
        visible: () => leerSiNo(K.SIGNAL_FLOW_ENABLED, true),
        leer: () => !leerSiNo(K.SIGNAL_FLOW_REQUIRE_MODIFIER, false),
        poner: (sinTecla) => {
          guardarAjuste(K.SIGNAL_FLOW_REQUIRE_MODIFIER, !sinTecla);
          avisar('synth:signalFlowModeChanged', { requireModifier: !sinTecla });
        }
      }
    ]
  },
  {
    titulo: 'settings.group.labels',
    filas: [
      siNo('tooltipsCheckbox', K.TOOLTIPS, true,
        (value) => avisar('synth:settingChanged', { key: 'tooltips', value }),
        { nombre: 'settings.display.paramInfo.show', detalle: 'settings.display.paramInfo.description' }),
      siNo('tooltipPositionCheckbox', K.TOOLTIP_SHOW_POSITION, true,
        (value) => avisar('synth:settingChanged', { key: 'tooltipShowPosition', value }),
        { nombre: 'settings.display.paramInfo.position', visible: conRotulos }),
      siNo('tooltipVoltageCheckbox', K.TOOLTIP_SHOW_VOLTAGE, true,
        (value) => avisar('synth:settingChanged', { key: 'tooltipShowVoltage', value }),
        { nombre: 'settings.display.paramInfo.voltage', visible: conRotulos }),
      siNo('tooltipAudioCheckbox', K.TOOLTIP_SHOW_AUDIO_VALUES, true,
        (value) => avisar('synth:settingChanged', { key: 'tooltipShowAudioValues', value }),
        { nombre: 'settings.display.paramInfo.audio', visible: conRotulos }),
      siNo('tooltipDrawingCheckbox', K.TOOLTIP_DRAWINGS, true,
        (value) => avisar('synth:settingChanged', { key: 'tooltipDrawings', value }),
        { nombre: 'settings.display.paramInfo.drawing', detalle: 'settings.display.paramInfo.drawing.description', visible: conRotulos }),
      siNo('tooltipCablesCheckbox', K.TOOLTIP_CABLES, false,
        (value) => avisar('synth:settingChanged', { key: 'tooltipCables', value }),
        { nombre: 'settings.display.paramInfo.cables', detalle: 'settings.display.paramInfo.cables.description', visible: conRotulos })
    ]
  }
];

// ─── Manejo ───

const MANEJO = [
  {
    titulo: 'settings.display.touchInteraction',
    filas: [
      siNo('singleFingerPanCheckbox', K.SINGLE_FINGER_PAN, true,
        (enabled) => avisar('synth:singleFingerPanChange', { enabled }), {
          nombre: 'settings.display.touchInteraction.singleFingerPan',
          detalle: 'settings.display.touchInteraction.singleFingerPan.description'
        }),
      siNo('multitouchControlsCheckbox', K.MULTITOUCH_CONTROLS, false,
        (enabled) => avisar('synth:multitouchControlsChange', { enabled }), {
          nombre: 'settings.display.touchInteraction.multitouch',
          detalle: 'settings.display.touchInteraction.multitouch.description'
        }),
      siNo('singleTapPinsCheckbox', K.SINGLE_TAP_PINS, false, null, {
        nombre: 'settings.display.touchInteraction.singleTapPins',
        detalle: 'settings.display.touchInteraction.singleTapPins.description'
      })
    ]
  },
  {
    titulo: 'settings.group.knobs',
    filas: [
      siNo('faderLinearCheckbox', K.FADER_LINEAR_RESPONSE, true,
        (linear) => avisar('synth:faderResponseChanged', { linear }),
        { nombre: 'settings.display.faderResponse.linear', detalle: 'settings.display.faderResponse.description' }),
      { propia: 'filaDeAtajos' }
    ]
  }
];

// ─── Audio: solo el motor. Las tarjetas, las conexiones y la grabadora, en sus ficheros ───

const MOTOR = [{
  titulo: 'settings.dsp',
  filas: [
    {
      // Lo guarda el motor, que es quien se apaga
      id: 'dspEnabledCheckbox',
      tipo: 'interruptor',
      nombre: 'settings.dsp.enabled',
      detalle: 'settings.dsp.description',
      leer: () => leerSiNo(K.DSP_ENABLED, true),
      poner: (enabled) => avisar('synth:toggleDSP', { enabled })
    },
    siNo('dspStartEnabledCheckbox', K.DSP_START_ENABLED, true, null, { nombre: 'settings.dsp.startEnabled' })
  ]
}];

// ─── MIDI: el interruptor. Los aparatos y las asignaciones, en su fichero ───

const MIDI = [{
  filas: [{
    id: 'midiEnabled',
    tipo: 'interruptor',
    nombre: 'settings.midi.enabled',
    detalle: 'settings.midi.description',
    leer: () => leerSiNo(K.MIDI_ENABLED, true),
    poner: (si) => midiLearnManager.setEnabled(si)
  }]
}];

// ─── Avanzado ───

const AVANZADO = [
  {
    titulo: 'settings.voltageEmulation',
    filas: [
      siNo('voltagePinToleranceCheckbox', K.VOLTAGE_PIN_TOLERANCE_ENABLED, true,
        (enabled) => avisar('synth:voltagePinToleranceChange', { enabled }),
        { nombre: 'settings.voltageEmulation.pinTolerance', detalle: 'settings.voltageEmulation.pinTolerance.description' })
    ]
  },
  {
    titulo: 'settings.optimizations',
    filas: [
      siNo('dormancyEnabledCheckbox', K.DORMANCY_ENABLED, true,
        (enabled) => avisar('synth:dormancyEnabledChange', { enabled }),
        { nombre: 'settings.dormancy.enabled', detalle: 'settings.dormancy.description' }),
      siNo('sharpRasterizeCheckbox', K.SHARP_RASTERIZE_ENABLED, false,
        (enabled) => avisar('synth:sharpRasterizeChange', { enabled }),
        { nombre: 'settings.display.sharpRasterize', detalle: 'settings.display.sharpRasterize.description' })
    ]
  },
  {
    titulo: 'settings.group.dev',
    filas: [
      siNo('dormancyDebugCheckbox', K.DORMANCY_DEBUG, false,
        (enabled) => avisar('synth:dormancyDebugChange', { enabled }),
        { nombre: 'settings.dormancy.debug' })
    ]
  },
  { filas: [{ propia: 'filaDeRestaurar' }] }
];

/** Los ajustes de cada página que sale del catálogo. */
export const CATALOGO = { general: GENERAL, interface: PANTALLA, controls: MANEJO, audio: MOTOR, midi: MIDI, advanced: AVANZADO };
