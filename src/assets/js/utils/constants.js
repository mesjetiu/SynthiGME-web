/**
 * Constantes globales de la aplicación.
 * Centraliza valores que se usan en múltiples lugares.
 * 
 * @module utils/constants
 */

// ─────────────────────────────────────────────────────────────────────────────
// CONFIGURACIÓN DEL SINTETIZADOR
// ─────────────────────────────────────────────────────────────────────────────

/** Número de canales de salida lógicos del sintetizador */
export const OUTPUT_CHANNELS = 8;

/** Número de canales de entrada lógicos (input amplifiers) */
export const INPUT_CHANNELS = 8;

/** Número máximo de pistas de grabación */
export const MAX_RECORDING_TRACKS = 12;

/** Número de canales físicos por defecto (estéreo) */
export const DEFAULT_PHYSICAL_CHANNELS = 2;

// ─────────────────────────────────────────────────────────────────────────────
// TIEMPOS Y ANIMACIONES
// ─────────────────────────────────────────────────────────────────────────────

/** Duración de animación al navegar a un panel (ms) */
export const PANEL_ANIMATION_DURATION = 1000;

/** Delay para double-tap en móvil (ms) */
export const DOUBLE_TAP_DELAY = 300;

/** Delay para salir del modo low-zoom (ms) */
export const LOW_ZOOM_EXIT_DELAY = 500;

/** Duración de pulsación larga para tooltip (ms) */
export const LONG_PRESS_DURATION = 400;

// ─────────────────────────────────────────────────────────────────────────────
// PREFIJO DE STORAGE
// ─────────────────────────────────────────────────────────────────────────────

/** Prefijo común para todas las claves de localStorage */
export const STORAGE_PREFIX = 'synthigme-';

// ─────────────────────────────────────────────────────────────────────────────
// CLAVES DE LOCALSTORAGE
// ─────────────────────────────────────────────────────────────────────────────

export const STORAGE_KEYS = {
  // Lo que tardó la última carga entera, en ms: a ese paso se llena la pantalla de carga
  LOAD_MS: `${STORAGE_PREFIX}load-ms`,

  // Idioma
  LANGUAGE: `${STORAGE_PREFIX}language`,
  
  // Audio (DSP)
  DSP_ENABLED: `${STORAGE_PREFIX}dsp-enabled`,
  DSP_START_ENABLED: `${STORAGE_PREFIX}dsp-start-enabled`,
  
  // Audio (routing)
  AUDIO_ROUTING: `${STORAGE_PREFIX}audio-routing`,
  AUDIO_ROUTING_MULTICHANNEL: `${STORAGE_PREFIX}audio-routing-multichannel`,
  INPUT_ROUTING: `${STORAGE_PREFIX}input-routing`,
  INPUT_ROUTING_MULTICHANNEL: `${STORAGE_PREFIX}input-routing-multichannel`,
  STEREO_BUS_ROUTING: `${STORAGE_PREFIX}stereo-bus-routing`,
  STEREO_BUS_ROUTING_MULTICHANNEL: `${STORAGE_PREFIX}stereo-bus-routing-multichannel`,
  // Envíos y retornos externos (panel 2): envío → canal físico y entrada física → retorno
  TREATMENT_SEND_ROUTING: `${STORAGE_PREFIX}treatment-send-routing`,
  TREATMENT_SEND_ROUTING_MULTICHANNEL: `${STORAGE_PREFIX}treatment-send-routing-multichannel`,
  TREATMENT_RETURN_ROUTING: `${STORAGE_PREFIX}treatment-return-routing`,
  TREATMENT_RETURN_ROUTING_MULTICHANNEL: `${STORAGE_PREFIX}treatment-return-routing-multichannel`,
  // MIC AMP: entrada física → amplificador de micrófono, y a qué INPUT va cada uno
  MIC_ROUTING: `${STORAGE_PREFIX}mic-routing`,
  MIC_ROUTING_MULTICHANNEL: `${STORAGE_PREFIX}mic-routing-multichannel`,
  MIC_DESTINATIONS: `${STORAGE_PREFIX}mic-destinations`,
  OUTPUT_MODE: `${STORAGE_PREFIX}output-mode`,
  OUTPUT_DEVICE: `${STORAGE_PREFIX}output-device`,
  INPUT_DEVICE: `${STORAGE_PREFIX}input-device`,
  MIC_PERMISSION_DENIED: `${STORAGE_PREFIX}mic-permission-denied`,
  
  // Grabación
  RECORDING_TRACKS: `${STORAGE_PREFIX}recording-tracks`,
  RECORDING_ROUTING: `${STORAGE_PREFIX}recording-routing`,
  RECORDING_FORMAT: `${STORAGE_PREFIX}recording-format`,
  RECORDING_BITRATE: `${STORAGE_PREFIX}recording-bitrate`,
  
  // Sesión
  LAST_STATE: `${STORAGE_PREFIX}last-state`,
  
  // Ajustes generales
  AUTOSAVE_INTERVAL: `${STORAGE_PREFIX}autosave-interval`,
  SAVE_ON_EXIT: `${STORAGE_PREFIX}save-on-exit`,
  RESTORE_ON_START: `${STORAGE_PREFIX}restore-on-start`,
  ASK_BEFORE_RESTORE: `${STORAGE_PREFIX}ask-before-restore`,
  
  // Tutoriales: la copia de lo que había antes de empezar uno, y por dónde se va en cada uno (tutoriales/)
  TUTORIAL_COPIA: `${STORAGE_PREFIX}tutorial-copia`,
  TUTORIAL_PROGRESO: `${STORAGE_PREFIX}tutorial-progreso`,
  /** Ya se ha respondido a la invitación de la primera visita (tutoriales/invitacion.js) */
  INVITACION_VISTA: `${STORAGE_PREFIX}invitacion-vista`,
  
  // Sala distribuida: última sala, nombre de este aparato y relés propios (separados por comas)
  SALA_NOMBRE: `${STORAGE_PREFIX}sala-nombre`,
  SALA_APARATO: `${STORAGE_PREFIX}sala-aparato`,
  SALA_RELES: `${STORAGE_PREFIX}sala-reles`,
  
  // Atajos de teclado
  KEYBOARD_SHORTCUTS: `${STORAGE_PREFIX}keyboard-shortcuts`,
  
  // Pantalla
  WAKE_LOCK_ENABLED: `${STORAGE_PREFIX}wake-lock-enabled`,
  
  // Visualización de matriz
  SHOW_INACTIVE_PINS: `${STORAGE_PREFIX}show-inactive-pins`,
  // Cabeceras fijas de las matrices 5 y 6 (ui/cabecerasMatriz.js)
  CABECERAS_FIJAS: `${STORAGE_PREFIX}cabeceras-fijas`,
  MINIMAPA: `${STORAGE_PREFIX}minimapa`,
  
  // Solo para las pruebas: 'quality' o 'performance', sin mirar la tarjeta gráfica (utils/gpuDetect.js)
  EFECTOS_FORZADOS: `${STORAGE_PREFIX}efectos-forzados`,

  // Rasterización adaptativa (nitidez de zoom)
  SHARP_RASTERIZE_ENABLED: `${STORAGE_PREFIX}sharp-rasterize-enabled`,

  // Vista general: 'mueble' (el Synthi entero con su mueble, por defecto) o 'plana' (rejilla 4×2)
  VISTA_GENERAL: `${STORAGE_PREFIX}vista-general`,
  MODO_TRABAJO: `${STORAGE_PREFIX}modo-trabajo`,
  // Inclinación del pupitre en la vista de mueble, en grados
  INCLINACION_PUPITRE: `${STORAGE_PREFIX}inclinacion-pupitre`,
  // Luz de la cara del armario frente a la del pupitre, en % (vista de mueble)
  LUZ_ARMARIO: `${STORAGE_PREFIX}luz-armario`,
  // La corriente (utils/corriente.js): la palanca PANEL LIGHTS, la luz de la sala, y si se abre ya encendido
  PANEL_LIGHTS: `${STORAGE_PREFIX}panel-lights`,
  SALA_A_OSCURAS: `${STORAGE_PREFIX}sala-a-oscuras`,
  ENCENDER_AL_ABRIR: `${STORAGE_PREFIX}encender-al-abrir`,
  
  // Patches: incluir configuración visual (paneles flotantes + vista)
  PATCH_INCLUDE_VISUAL: `${STORAGE_PREFIX}patch-include-visual`,
  
  // Disposición visual: paneles flotantes + posición del canvas
  PIP_STATE: `${STORAGE_PREFIX}pip-state`,
  VIEWPORT_STATE: `${STORAGE_PREFIX}viewport-state`,
  REMEMBER_VISUAL_LAYOUT: `${STORAGE_PREFIX}remember-visual-layout`,
  
  // Notas post-it en paneles
  PANEL_NOTES: `${STORAGE_PREFIX}panel-notes`,
  
  /** Formato del display del secuenciador: 'decimal' (por defecto) o 'hex' */
  SEQUENCER_DISPLAY_FORMAT: `${STORAGE_PREFIX}sequencer-display-format`,
  
  // ─────────────────────────────────────────────────────────────────────────
  // Optimización de rendimiento
  // Cada optimización tiene un toggle enabled + un toggle debug opcional
  // ─────────────────────────────────────────────────────────────────────────
  
  /** Dormancy: silencia módulos sin conexiones activas */
  DORMANCY_ENABLED: `${STORAGE_PREFIX}dormancy-enabled`,
  DORMANCY_DEBUG: `${STORAGE_PREFIX}dormancy-debug`,
  
  /** Latency Mode: 'playback' para móviles (estable), 'interactive' para desktop (baja latencia) */
  LATENCY_MODE: `${STORAGE_PREFIX}latency-mode`,

  /** 'true': el teclado superior lo toca el programa de sonido aparte. Solo en la aplicación de escritorio */
  SONIDO_NATIVO: `${STORAGE_PREFIX}sonido-nativo`,
  
  // ─────────────────────────────────────────────────────────────────────────
  // Emulación de voltajes (Synthi 100 Cuenca/Datanomics 1982)
  // ─────────────────────────────────────────────────────────────────────────
  
  /** Pin tolerance: aplicar variación de ±0.5%/±10% según tipo de pin */
  VOLTAGE_PIN_TOLERANCE_ENABLED: `${STORAGE_PREFIX}voltage-pin-tolerance-enabled`,
  
  // ─────────────────────────────────────────────────────────────────────────
  // Faders de Output Channels
  // ─────────────────────────────────────────────────────────────────────────
  
  /** Respuesta lineal de faders: el slider controla ganancia directamente en vez de voltaje */
  FADER_LINEAR_RESPONSE: `${STORAGE_PREFIX}fader-linear-response`,
  
  /** Estilo visual de knobs: 'svg' (auténtico Synthi 100) o 'css' (simplificado) */
  KNOB_STYLE: `${STORAGE_PREFIX}knob-style`,
  
  // ─────────────────────────────────────────────────────────────────────────
  // Tooltips de parámetros (knobs)
  // ─────────────────────────────────────────────────────────────────────────
  
  /** Los rótulos de los mandos del instrumento, todos: apagado, se toca a ciegas. Los cuatro de abajo guardan lo suyo */
  TOOLTIPS: `${STORAGE_PREFIX}tooltips`,

  /** Lo que marca el mando: su cifra de 0 a 10, o su posición */
  TOOLTIP_SHOW_POSITION: `${STORAGE_PREFIX}tooltip-show-position`,

  /** Mostrar valores de voltaje en tooltips de knobs */
  TOOLTIP_SHOW_VOLTAGE: `${STORAGE_PREFIX}tooltip-show-voltage`,
  
  /** Mostrar valores de audio (frecuencia, ganancia) en tooltips de knobs */
  TOOLTIP_SHOW_AUDIO_VALUES: `${STORAGE_PREFIX}tooltip-show-audio-values`,
  TOOLTIP_DRAWINGS: `${STORAGE_PREFIX}tooltip-drawings`,
  TOOLTIP_CABLES: `${STORAGE_PREFIX}tooltip-cables`,

  // ─────────────────────────────────────────────────────────────────────────
  // Interacción táctil
  // ─────────────────────────────────────────────────────────────────────────
  
  /** Multitouch en controles: permite mover varios knobs/faders simultáneamente */
  MULTITOUCH_CONTROLS: `${STORAGE_PREFIX}multitouch-controls`,
  
  /** Al tacto, el primer toque ya pone el pin (de serie, el primero solo dice qué une) */
  SINGLE_TAP_PINS: `${STORAGE_PREFIX}single-tap-pins`,
  
  /** Pan con un dedo: arrastrar el canvas con un dedo en dispositivos táctiles */
  SINGLE_FINGER_PAN: `${STORAGE_PREFIX}single-finger-pan`,
  
  // ─────────────────────────────────────────────────────────────────────────
  // Quickbar (barra de acciones rápidas)
  // ─────────────────────────────────────────────────────────────────────────
  
  /** Visibilidad del quickbar (en Electron se puede ocultar porque el menú nativo lo reemplaza) */
  QUICKBAR_VISIBLE: `${STORAGE_PREFIX}quickbar-visible`,
  
  /** Pedir confirmación al reiniciar el sintetizador (default: true) */
  CONFIRM_SYNTH_RESET: `${STORAGE_PREFIX}confirm-synth-reset`,
  
  // ─────────────────────────────────────────────────────────────────────────
  // OSC (Open Sound Control) - Comunicación peer-to-peer
  // ─────────────────────────────────────────────────────────────────────────
  
  /** OSC habilitado */
  OSC_ENABLED: `${STORAGE_PREFIX}osc-enabled`,
  
  /** Modo OSC: 'peer' (bidireccional), 'master' (solo envía), 'slave' (solo recibe) */
  OSC_MODE: `${STORAGE_PREFIX}osc-mode`,
  
  /** Prefijo de direcciones OSC (por defecto /SynthiGME/) */
  OSC_PREFIX: `${STORAGE_PREFIX}osc-prefix`,
  
  /** Lista de targets unicast en formato JSON */
  OSC_UNICAST_TARGETS: `${STORAGE_PREFIX}osc-unicast-targets`,
  
  /** Enviar OSC a SuperCollider */
  OSC_SUPERCOLLIDER_SEND: `${STORAGE_PREFIX}osc-supercollider-send`,
  
  /** Puerto de SuperCollider (default: 57120) */
  OSC_SUPERCOLLIDER_PORT: `${STORAGE_PREFIX}osc-supercollider-port`,
  
  /** Puerto de escucha OSC (default: 57121) */
  OSC_PORT: `${STORAGE_PREFIX}osc-port`,
  
  /** Recibir OSC desde SuperCollider */
  OSC_SUPERCOLLIDER_RECEIVE: `${STORAGE_PREFIX}osc-supercollider-receive`,
  
  /** Mostrar ventana de log OSC */
  OSC_LOG_VISIBLE: `${STORAGE_PREFIX}osc-log-visible`,
  
  // ─────────────────────────────────────────────────────────────────────────
  // MIDI Learn (mapeo de controladores MIDI a controles del sintetizador)
  // ─────────────────────────────────────────────────────────────────────────

  /** MIDI habilitado */
  MIDI_ENABLED: `${STORAGE_PREFIX}midi-enabled`,

  /** Mappings MIDI en formato JSON (estructura exportable) */
  MIDI_MAPPINGS: `${STORAGE_PREFIX}midi-mappings`,

  // ─────────────────────────────────────────────────────────────────────────
  // Telemetría anónima
  // ─────────────────────────────────────────────────────────────────────────
  
  /** Consentimiento de telemetría (true/false) */
  TELEMETRY_ENABLED: `${STORAGE_PREFIX}telemetry-enabled`,
  
  /** ID anónimo persistente (UUID) */
  TELEMETRY_ID: `${STORAGE_PREFIX}telemetry-id`,
  
  /** Cola de eventos offline (JSON array) */
  TELEMETRY_QUEUE: `${STORAGE_PREFIX}telemetry-queue`,
  
  // ─────────────────────────────────────────────────────────────────────────
  // Efecto glow (halo brillante en controles)
  // ─────────────────────────────────────────────────────────────────────────
  
  /** Preset de glow: 'audience', 'performance', 'standard', 'subtle', 'off' */
  GLOW_PRESET: `${STORAGE_PREFIX}glow-preset`,
  
  // ─────────────────────────────────────────────────────────────────────────
  // Signal Flow Highlighter (resaltado visual de flujo de señal)
  // ─────────────────────────────────────────────────────────────────────────
  
  /** Activar/desactivar resaltado de flujo de señal */
  SIGNAL_FLOW_ENABLED: `${STORAGE_PREFIX}signal-flow-enabled`,

  /** Requerir tecla modificadora para activar el resaltado de flujo de señal */
  SIGNAL_FLOW_REQUIRE_MODIFIER: `${STORAGE_PREFIX}signal-flow-require-modifier`,

  // ─────────────────────────────────────────────────────────────────────────
  // Teclados flotantes (Keyboard Window)
  // ─────────────────────────────────────────────────────────────────────────

  /** Estado de la ventana flotante de teclados (posición, tamaño, visibilidad) */
  KEYBOARD_STATE: `${STORAGE_PREFIX}keyboard-state`
};

// ─────────────────────────────────────────────────────────────────────────────
// INTERVALOS DE AUTOSAVE
// ─────────────────────────────────────────────────────────────────────────────

/** Opciones de intervalo de autoguardado (clave → milisegundos) */
export const AUTOSAVE_INTERVALS = {
  '30s': 30000,
  '1m': 60000,
  '5m': 300000,
  '10m': 600000,
  'off': 0
};

/** Intervalo de autosave por defecto */
export const DEFAULT_AUTOSAVE_INTERVAL = '30s';

// ─────────────────────────────────────────────────────────────────────────────
// DETECCIÓN DE DISPOSITIVO
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Detecta si el dispositivo es móvil basándose en user agent y touch.
 * @returns {boolean}
 */
export function isMobileDevice() {
  if (typeof navigator === 'undefined') return false;
  const ua = navigator.userAgent || '';
  return /Android|iPhone|iPad|iPod|webOS|BlackBerry|IEMobile|Opera Mini/i.test(ua) ||
         ('ontouchstart' in window && navigator.maxTouchPoints > 1);
}
