/**
 * Qué hay en el menú nativo, y con qué estado se pinta.
 *
 * Función pura, sin Electron: los tests montan el menú entero y pulsan cada opción
 * (tests/electron/). electronMenu.cjs la convierte en el menú de verdad.
 *
 * Dos reglas para que el menú no se quede atrás respecto a la web:
 * - Una opción que está en Ajustes se hace con `casilla` u `opciones` y lleva el `id` (o el
 *   `name`, si son radios) de su control en el diálogo. El menú mueve ese mismo control
 *   (ui/electronMenuBridge.js): no hay una segunda versión de lo que hace cada ajuste.
 * - Los textos son los de la web (translations.yaml), sin copias aquí.
 *
 * tests/electron/menuFrenteALaWeb.test.js falla si la web gana un botón, un ajuste, un
 * atajo o una opción del menú contextual que no esté aquí ni figure como excepción.
 */

/** Estado con el que se pinta el menú hasta que llega el de la aplicación. */
const ESTADO_INICIAL = {
  /** id o name del control de Ajustes → su valor */
  ajustes: {},
  /** atajos de teclado, ya en el formato de Electron: { mute: 'M', undo: 'Ctrl+Z' } */
  atajos: {},
  muted: false,
  recording: false,
  quickbarVisible: true,
  patchBrowserOpen: false,
  puedeDeshacer: false,
  puedeRehacer: false,
  /** El candado de la barra rápida: de la ventana flotante con el foco o de la vista general */
  bloqueo: { posible: false, vista: false, pan: false, zoom: false },
  cabecerasFijas: false,
  pipPanels: {},
  keyboardVisible: false,
  sala: { dentro: false, nombre: '', n: 1, maestro: false, candado: false, entrando: false },
  midiEnabled: true,
  midiDeviceCount: 0,
  midiMappingCount: 0,
  oscEnabled: false
};

const PANELES = [
  ['panel-1', 'Panel 1', 'panel1'],
  ['panel-2', 'Panel 2', 'panel2'],
  ['panel-3', 'Panel 3', 'panel3'],
  ['panel-4', 'Panel 4', 'panel4'],
  ['panel-5', 'Panel 5', 'panel5'],
  ['panel-6', 'Panel 6', 'panel6'],
  ['panel-output', 'Panel 7', 'panelOutput']
];

/** Los deslizadores de Ajustes, en pasos: en un menú no caben. El valor de ahora se añade si no es uno de ellos. */
const INCLINACIONES = [0, 15, 30, 40, 50, 60, 67, 70];
const LUCES = [40, 50, 60, 70, 80, 90, 100];

const REPOSITORIO = 'https://github.com/mesjetiu/SynthiGME-web';

/**
 * @param {object} p
 * @param {(clave: string) => string} p.t - texto en el idioma de la aplicación
 * @param {typeof ESTADO_INICIAL} p.estado
 * @param {{ actual: string, todos: string[] }} p.idiomas
 * @param {boolean} [p.mac]
 * @param {(accion: string, datos?: object) => void} p.enviar - a la aplicación
 * @param {{ recargar: Function, salir: Function, devTools: Function, abrirUrl: (url: string) => void }} p.sistema
 * @returns {Electron.MenuItemConstructorOptions[]}
 */
function plantillaMenu({ t: traducir, estado, idiomas, mac = false, enviar, sistema }) {
  // En un menú, un & suelto subraya la letra siguiente y no se ve
  const t = (clave, datos = {}) => traducir(clave)
    .replace(/\{(\w+)\}/g, (_, k) => datos[k] ?? '').replace(/&/g, '&&');
  const raya = { type: 'separator' };
  const { ajustes, bloqueo, sala } = estado;

  /** El atajo se enseña, pero lo atiende la web: ahí se puede cambiar y se calla al escribir. */
  const atajo = (id) => (!mac && estado.atajos[id]
    ? { accelerator: estado.atajos[id], registerAccelerator: false } : {});

  const orden = (id, label, accion, datos, extra = {}) =>
    ({ id, label, click: () => enviar(accion, datos), ...extra });

  /**
   * Electron da la vuelta a la marca al pulsar. Se deja como estaba: la pone la aplicación al
   * contar su estado, y así no miente si el cambio no llega a hacerse (OSC con el puerto ocupado).
   */
  const marca = (id, label, checked, accion, datos, extra = {}) => ({
    id, label, type: 'checkbox', checked: !!checked,
    click: (item) => {
      const nuevo = item.checked;
      item.checked = !nuevo;
      enviar(accion, datos(nuevo));
    },
    ...extra
  });

  /** Una casilla de Ajustes. */
  const casilla = (control, clave, extra = {}) =>
    marca(control, t(clave), ajustes[control], 'ajuste', (valor) => ({ control, valor }), extra);

  /** Un grupo de radios, un desplegable o un deslizador de Ajustes: [[valor, texto], …]. */
  const opciones = (control, clave, valores) => ({
    id: control,
    label: t(clave),
    submenu: valores.map(([valor, label]) => ({
      id: `${control}:${valor}`,
      label,
      type: 'radio',
      checked: String(ajustes[control]) === String(valor),
      click: () => enviar('ajuste', { control, valor })
    }))
  });

  const pasos = (control, clave, valores, unidad) => {
    const ahora = Number(ajustes[control]);
    const todos = Number.isFinite(ahora) && !valores.includes(ahora) ? [...valores, ahora].sort((a, b) => a - b) : valores;
    return opciones(control, clave, todos.map(v => [v, `${v}${unidad}`]));
  };

  const ajustesDe = (id, clave, tab) => orden(id, t(clave), 'openSettings', { tab });

  const archivo = {
    id: 'archivo',
    label: t('menu.file'),
    submenu: [
      marca('patches', t('menu.file.patches'), estado.patchBrowserOpen, 'togglePatches', () => undefined, atajo('patches')),
      raya,
      opciones('autoSaveInterval', 'settings.autosave',
        ['off', '30s', '1m', '5m', '10m'].map(v => [v, t(`settings.autosave.interval.${v}`)])),
      casilla('saveOnExitCheckbox', 'settings.autosave.onExit'),
      casilla('restoreOnStartCheckbox', 'settings.autosave.restoreOnStart'),
      casilla('askBeforeRestoreCheckbox', 'settings.autosave.askBeforeRestore', { enabled: !!ajustes.restoreOnStartCheckbox }),
      raya,
      { id: 'recargar', label: t('menu.file.reload'), click: () => sistema.recargar() },
      raya,
      { id: 'salir', label: t('menu.file.quit'), accelerator: mac ? 'Cmd+Q' : 'Alt+F4', click: () => sistema.salir() }
    ]
  };

  const edicion = {
    id: 'edicion',
    label: t('menu.edit'),
    submenu: [
      orden('deshacer', t('menu.edit.undo'), 'deshacer', undefined, { enabled: estado.puedeDeshacer, ...atajo('undo') }),
      orden('rehacer', t('menu.edit.redo'), 'rehacer', undefined, { enabled: estado.puedeRehacer, ...atajo('redo') }),
      raya,
      orden('reiniciar', t('menu.advanced.resetSynth'), 'resetSynth', undefined, atajo('reset')),
      casilla('confirmResetCheckbox', 'settings.synth.confirmReset')
    ]
  };

  const textoBloqueo = bloqueo.vista ? 'quickbar.view' : 'quickbar';
  const enMueble = ajustes.vistaGeneral !== 'plana';
  const ver = {
    id: 'ver',
    label: t('menu.view'),
    submenu: [
      opciones('modoTrabajo', 'settings.display.modoTrabajo',
        ['pip', 'zoom'].map(v => [v, t(`settings.display.modoTrabajo.${v}`)])),
      opciones('vistaGeneral', 'settings.display.vistaGeneral',
        ['mueble', 'plana'].map(v => [v, t(`settings.display.vistaGeneral.${v}`)])),
      { ...pasos('inclinacionPupitre', 'settings.display.inclinacionPupitre', INCLINACIONES, '°'), enabled: enMueble },
      { ...pasos('luzArmario', 'settings.display.luzArmario', LUCES, ' %'), enabled: enMueble },
      raya,
      marca('bloqueoPan', t(`${textoBloqueo}.pan.lock`), bloqueo.pan, 'setLockPan', (enabled) => ({ enabled }), { enabled: bloqueo.posible }),
      marca('bloqueoZoom', t(`${textoBloqueo}.zoom.lock`), bloqueo.zoom, 'setLockZoom', (enabled) => ({ enabled }), { enabled: bloqueo.posible }),
      marca('cabecerasFijas', t('menu.view.matrixHeaders'), estado.cabecerasFijas, 'setCabecerasFijas', (enabled) => ({ enabled })),
      raya,
      orden('zoomIn', t('menu.view.zoomIn'), 'zoomIn', undefined, { accelerator: 'CmdOrCtrl+Plus' }),
      orden('zoomOut', t('menu.view.zoomOut'), 'zoomOut', undefined, { accelerator: 'CmdOrCtrl+-' }),
      orden('zoomReset', t('menu.view.zoomReset'), 'zoomReset', undefined, { accelerator: 'CmdOrCtrl+0' }),
      raya,
      marca('quickbar', t('menu.view.quickbar'), estado.quickbarVisible, 'toggleQuickbar', (visible) => ({ visible })),
      orden('pantallaCompleta', t('menu.view.fullscreen'), 'toggleFullscreen', undefined, { accelerator: 'F11' }),
      raya,
      { id: 'devTools', label: t('menu.view.devTools'), accelerator: 'CmdOrCtrl+Shift+I', click: () => sistema.devTools() }
    ]
  };

  const preferencias = {
    id: 'preferencias',
    label: t('menu.preferences'),
    submenu: [
      {
        id: 'idioma',
        label: t('menu.file.language'),
        submenu: idiomas.todos.map(codigo => ({
          id: `idioma:${codigo}`,
          label: t(`settings.language.${codigo}`),
          type: 'radio',
          checked: codigo === idiomas.actual,
          click: () => enviar('ajuste', { control: 'languageSelect', valor: codigo })
        }))
      },
      raya,
      casilla('inactivePinsCheckbox', 'menu.view.inactivePins'),
      casilla('tooltipVoltageCheckbox', 'menu.view.tooltipVoltage'),
      casilla('tooltipAudioCheckbox', 'menu.view.tooltipAudioRate'),
      raya,
      casilla('signalFlowEnabled', 'settings.signalFlow.enabled'),
      casilla('signalFlowNoModifier', 'settings.signalFlow.noModifier', { enabled: ajustes.signalFlowEnabled !== false }),
      opciones('glowPreset', 'settings.display.glow',
        ['performance', 'standard', 'subtle', 'off'].map(v => [v, t(`settings.display.glow.${v}`)])),
      opciones('knobStyle', 'settings.display.knobStyle',
        ['svg', 'css'].map(v => [v, t(`settings.display.knobStyle.${v}`)])),
      opciones('seqDisplayFormat', 'settings.display.seqDisplayFormat',
        ['decimal', 'hex'].map(v => [v, t(`settings.display.seqDisplayFormat.${v}`)])),
      casilla('faderLinearCheckbox', 'menu.view.linearFaders'),
      casilla('sharpRasterizeCheckbox', 'menu.view.sharpRasterize'),
      raya,
      casilla('singleFingerPanCheckbox', 'menu.panels.singleFingerPan'),
      casilla('multitouchControlsCheckbox', 'menu.panels.multitouchControls'),
      raya,
      orden('ajustes', t('menu.preferences.settings'), 'openSettings', { tab: 'interface' }, atajo('settings'))
    ]
  };

  const latencia = opciones('webAudioLatencySelect', 'settings.latencyMode', [
    ['interactive', 'interactive'], ['balanced', 'balanced'], ['playback', 'playback'], ['0.1', 'safe'], ['0.2', 'maximum']
  ].map(([v, clave]) => [v, t(`audio.latency.${clave}`)]));
  latencia.submenu.push(raya, { id: 'latenciaAviso', label: t('audio.latency.restartRequired'), enabled: false });

  const audio = {
    id: 'audio',
    label: t('menu.audio'),
    submenu: [
      marca('dspEnabledCheckbox', t('menu.audio.dsp'), ajustes.dspEnabledCheckbox, 'toggleDSP', (enabled) => ({ enabled })),
      casilla('dspStartEnabledCheckbox', 'settings.dsp.startEnabled'),
      latencia,
      raya,
      orden('mute', t(estado.muted ? 'menu.audio.unmute' : 'menu.audio.mute'), 'toggleMute', undefined, atajo('mute')),
      orden('grabar', t(estado.recording ? 'menu.audio.stopRecording' : 'menu.audio.record'), 'toggleRecording', undefined, atajo('record')),
      raya,
      casilla('wakeLockCheckbox', 'menu.audio.preventSleep'),
      raya,
      ajustesDe('ajustesAudio', 'menu.audio.audioSettings', 'audio')
    ]
  };

  const paneles = {
    id: 'paneles',
    label: t('menu.panels'),
    submenu: [
      { id: 'separarPaneles', label: t('menu.panels.detachHeader'), enabled: false },
      ...PANELES.map(([panelId, label, tecla]) => marca(`pip-${panelId}`, label, estado.pipPanels[panelId], 'togglePip', () => ({ panelId }), atajo(tecla))),
      raya,
      orden('extraerTodos', t('menu.panels.detachAll'), 'detachAllPips', undefined, atajo('openAllPips')),
      orden('devolverTodos', t('menu.panels.attachAll'), 'attachAllPips', undefined, atajo('closeAllPips')),
      raya,
      marca('teclados', t('menu.panels.keyboards'), estado.keyboardVisible, 'setKeyboardVisible', (visible) => ({ visible }), atajo('toggleKeyboard')),
      raya,
      casilla('pipRememberCheckbox', 'menu.panels.rememberVisualLayout')
    ]
  };

  const enSala = sala.dentro && !sala.entrando;
  const tocarJuntos = {
    id: 'sala',
    label: t('menu.sala'),
    submenu: [
      {
        id: 'salaEstado',
        label: !sala.dentro ? t('menu.sala.out')
          : sala.entrando ? t('sala.status.joining')
            : t(sala.maestro ? 'quickbar.salaMaster' : 'quickbar.salaIn', { sala: sala.nombre, n: sala.n }),
        enabled: false
      },
      raya,
      orden('salaAbrir', t(sala.dentro ? 'menu.sala.show' : 'menu.sala.join'), 'salaAbrir'),
      orden('salaSalir', t('sala.leave'), 'salaSalir', undefined, { enabled: sala.dentro }),
      raya,
      orden('salaMaestro', t('sala.master.take'), 'salaMaestro', undefined, { enabled: enSala && !sala.maestro && !sala.candado }),
      marca('salaCandado', t('menu.sala.lock'), enSala && sala.candado, 'salaCandado', (candado) => ({ candado }), { enabled: enSala && sala.maestro })
    ]
  };

  const avanzado = {
    id: 'avanzado',
    label: t('menu.advanced'),
    submenu: [
      casilla('optimizationsDebugCheckbox', 'menu.advanced.debugGlobal'),
      raya,
      casilla('dormancyEnabledCheckbox', 'menu.advanced.dormancy'),
      casilla('dormancyDebugCheckbox', 'menu.advanced.dormancyDebug'),
      raya,
      casilla('filterBypassEnabledCheckbox', 'menu.advanced.filterBypass'),
      casilla('filterBypassDebugCheckbox', 'menu.advanced.filterBypassDebug'),
      raya,
      casilla('voltageSoftClipCheckbox', 'menu.advanced.softClip'),
      casilla('voltagePinToleranceCheckbox', 'menu.advanced.pinTolerance'),
      casilla('voltageThermalDriftCheckbox', 'menu.advanced.thermalDrift'),
      // Sin adónde enviar los reportes, Ajustes no trae esta casilla
      ...('telemetryEnabledCheckbox' in ajustes
        ? [raya, casilla('telemetryEnabledCheckbox', 'menu.advanced.telemetry')] : []),
      raya,
      ajustesDe('ajustesAvanzados', 'menu.advanced.settings', 'advanced')
    ]
  };

  const hayMapas = estado.midiMappingCount > 0;
  const midi = {
    id: 'midi',
    label: t('menu.midi'),
    submenu: [
      marca('midiEnabled', t('menu.midi.enable'), estado.midiEnabled, 'toggleMidi', (enabled) => ({ enabled })),
      raya,
      { id: 'midiMapas', label: `${t('menu.midi.mappings')}: ${estado.midiMappingCount}`, enabled: false },
      { id: 'midiAparatos', label: `${t('menu.midi.devices')}: ${estado.midiDeviceCount}`, enabled: false },
      raya,
      orden('midiBorrar', t('menu.midi.clearAll'), 'midiClearAll', undefined, { enabled: hayMapas }),
      orden('midiExportar', t('menu.midi.export'), 'midiExport', undefined, { enabled: hayMapas }),
      orden('midiImportar', t('menu.midi.import'), 'midiImport'),
      raya,
      ajustesDe('ajustesMidi', 'menu.midi.settings', 'midi')
    ]
  };

  const osc = {
    id: 'osc',
    label: t('menu.osc'),
    submenu: [
      marca('osc-enable-checkbox', t('menu.osc.enable'), estado.oscEnabled, 'toggleOsc', () => undefined),
      raya,
      casilla('osc-sc-send-checkbox', 'menu.osc.sendToSC', { enabled: estado.oscEnabled }),
      casilla('osc-sc-receive-checkbox', 'menu.osc.receiveFromSC', { enabled: estado.oscEnabled }),
      opciones('osc-mode', 'settings.osc.mode',
        ['peer', 'master', 'slave'].map(v => [v, t(`settings.osc.mode.${v}`)])),
      raya,
      casilla('osc-log-checkbox', 'menu.osc.showLog'),
      raya,
      ajustesDe('ajustesOsc', 'menu.osc.settings', 'osc')
    ]
  };

  const ayuda = {
    id: 'ayuda',
    label: t('menu.help'),
    submenu: [
      orden('aprender', t('menu.help.tutorials'), 'aprender'),
      raya,
      ajustesDe('acercaDe', 'menu.help.about', 'about'),
      raya,
      { id: 'repositorio', label: t('menu.help.repository'), click: () => sistema.abrirUrl(REPOSITORIO) },
      { id: 'fallo', label: t('menu.help.reportBug'), click: () => sistema.abrirUrl(`${REPOSITORIO}/issues`) },
      raya,
      { id: 'versiones', label: t('menu.help.checkUpdates'), click: () => sistema.abrirUrl(`${REPOSITORIO}/releases`) }
    ]
  };

  const app = mac ? [{
    id: 'app',
    role: 'appMenu'
  }] : [];

  return [...app, archivo, edicion, ver, preferencias, audio, paneles, tocarJuntos, avanzado, midi, osc, ayuda];
}

/**
 * Lo que hay mientras la aplicación no ha dicho en qué idioma está, o si no llega a
 * arrancar: lo justo para recargar, mirar qué pasa y salir.
 */
function plantillaMinima({ sistema }) {
  return [{
    label: 'Synthi GME',
    submenu: [
      { label: 'Reload', click: () => sistema.recargar() },
      { label: 'Developer Tools', accelerator: 'CmdOrCtrl+Shift+I', click: () => sistema.devTools() },
      { type: 'separator' },
      { label: 'Quit', click: () => sistema.salir() }
    ]
  }];
}

module.exports = { plantillaMenu, plantillaMinima, ESTADO_INICIAL };
