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
 * - Lo que está en la web se llama igual que allí, con su misma clave de texto, y los ajustes van
 *   por las secciones de la ventana, en su orden. Con `menu.*` solo va lo que es del escritorio.
 *
 * tests/electron/menuFrenteALaWeb.test.js falla si la web gana un botón, un ajuste, un
 * atajo o una opción del menú contextual que no esté aquí ni figure como excepción, o si algo
 * se llama de otra manera, lleva otro atajo o cae en otra sección.
 */

/** Estado con el que se pinta el menú hasta que llega el de la aplicación. */
const ESTADO_INICIAL = {
  /** id o name del control de Ajustes → su valor */
  ajustes: {},
  /** atajos de teclado, ya en el formato de Electron: { mute: 'M', undo: 'Ctrl+Z' } */
  atajos: {},
  encendido: false,
  muted: false,
  recording: false,
  quickbarVisible: true,
  patchBrowserOpen: false,
  puedeDeshacer: false,
  puedeRehacer: false,
  /** El candado de la barra rápida: de la ventana flotante con el foco o de la vista general */
  bloqueo: { posible: false, vista: false, pan: false, zoom: false },
  pipPanels: {},
  /** Lo que se graba y se reproduce: src/assets/js/ui/sesionMenu.js */
  sesion: { grabando: false, estado: 'parado', hay: false, guardada: true, nombre: '', espera: null },
  keyboardVisible: false,
  sala: { dentro: false, nombre: '', n: 1, maestro: false, candado: false, entrando: false },
  midiDeviceCount: 0,
  midiMappingCount: 0,
  oscEnabled: false
};

/** Los de src/assets/js/utils/paneles.js, que desde aquí no se puede leer, con su acción, que da el atajo y el nombre:
    tests/utils/paneles.test.js los compara. */
const PANELES = [
  ['panel-1', 'panel1'],
  ['panel-2', 'panel2'],
  ['panel-3', 'panel3'],
  ['panel-4', 'panel4'],
  ['panel-5', 'panel5'],
  ['panel-6', 'panel6'],
  ['panel-output', 'panelOutput'],
  ['panel-a', 'panelA'],
  ['panel-b', 'panelB'],
  ['panel-c', 'panelC'],
  ['panel-d', 'panelD']
];

/** Los deslizadores de Ajustes, en pasos: en un menú no caben. El valor de ahora se añade si no es uno de ellos. */
const INCLINACIONES = [0, 15, 30, 40, 50, 60, 67, 70];
/** Las de la ventana de las sesiones, ui/sesionVentana.js */
const ESPERAS = [null, 1000, 2000, 5000, 10000, 30000];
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
  const { ajustes, bloqueo, sala, sesion } = estado;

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

  /** Lo que lleva a una ventana o a un diálogo acaba en puntos suspensivos. */
  const conPuntos = (item) => ({ ...item, label: `${item.label}…` });

  // ☰ → «Tu sonido»
  const archivo = {
    id: 'archivo',
    label: t('menu.file'),
    submenu: [
      orden('llave', t(estado.encendido ? 'quickbar.turnOff' : 'quickbar.turnOn'), 'alternarEncendido', undefined, atajo('encender')),
      raya,
      conPuntos(orden('sonidos', t('sounds.title'), 'sonidos')),
      conPuntos(orden('demos', t('demos.title'), 'demos')),
      marca('patches', t('quickbar.patches'), estado.patchBrowserOpen, 'togglePatches', () => undefined, atajo('patches')),
      orden('grabar', t(estado.recording ? 'quickbar.stopRecording' : 'quickbar.record'), 'toggleRecording', undefined, atajo('record')),
      {
        id: 'sesion',
        label: t('sesion.title'),
        submenu: [
          conPuntos(orden('sesionVentana', t('sesion.window'), 'sesionVentana')),
          raya,
          orden('sesionGrabar', t(sesion.grabando ? 'sesion.stop' : 'sesion.record'), 'sesionGrabar'),
          orden('sesionTocar', t({ sonando: 'sesion.pause', pausa: 'sesion.resume' }[sesion.estado] ?? 'sesion.play'), 'sesionTocar', undefined, { enabled: sesion.hay }),
          orden('sesionPrincipio', t('sesion.rewind'), 'sesionPrincipio', undefined, { enabled: sesion.hay && sesion.estado !== 'parado' }),
          {
            id: 'sesionEspera',
            label: t('sesion.wait'),
            submenu: ESPERAS.map(ms => ({
              id: `sesionEspera:${ms}`, type: 'radio', checked: sesion.espera === ms,
              label: ms === null ? t('sesion.wait.none') : `${ms / 1000} s`,
              click: () => enviar('sesionEspera', { ms })
            }))
          },
          raya,
          orden('sesionGuardar', t('sesion.save'), 'sesionGuardar', undefined, { enabled: sesion.hay }),
          orden('sesionAbrir', t('sesion.open'), 'sesionAbrir')
        ]
      },
      conPuntos(orden('reiniciar', t('quickbar.reset'), 'resetSynth', undefined, atajo('reset'))),
      raya,
      { id: 'recargar', label: t('menu.file.reload'), click: () => sistema.recargar() },
      { id: 'salir', label: t('menu.file.quit'), accelerator: mac ? 'Cmd+Q' : 'Alt+F4', click: () => sistema.salir() }
    ]
  };

  const edicion = {
    id: 'edicion',
    label: t('menu.edit'),
    submenu: [
      orden('deshacer', t('menu.edit.undo'), 'deshacer', undefined, { enabled: estado.puedeDeshacer, ...atajo('undo') }),
      orden('rehacer', t('menu.edit.redo'), 'rehacer', undefined, { enabled: estado.puedeRehacer, ...atajo('redo') })
    ]
  };

  // ☰ → «Fijar la vista» y lo de la pantalla que no son ventanas
  const ver = {
    id: 'ver',
    label: t('menu.view'),
    submenu: [
      { id: 'bloqueo', label: t(bloqueo.vista ? 'quickbar.group.holdView' : 'quickbar.group.holdWindow'), enabled: false },
      marca('bloqueoPan', `${t('quickbar.hold.pan')} · ${t('quickbar.hold.pan.detail')}`, bloqueo.pan, 'setLockPan', (enabled) => ({ enabled }), { enabled: bloqueo.posible }),
      marca('bloqueoZoom', t('quickbar.hold.zoom'), bloqueo.zoom, 'setLockZoom', (enabled) => ({ enabled }), { enabled: bloqueo.posible }),
      raya,
      orden('zoomIn', t('menu.view.zoomIn'), 'zoomIn', undefined, { accelerator: 'CmdOrCtrl+Plus' }),
      orden('zoomOut', t('menu.view.zoomOut'), 'zoomOut', undefined, { accelerator: 'CmdOrCtrl+-' }),
      orden('zoomReset', t('menu.view.zoomReset'), 'zoomReset', undefined, { accelerator: 'CmdOrCtrl+0' }),
      raya,
      marca('quickbar', t('menu.view.quickbar'), estado.quickbarVisible, 'toggleQuickbar', (visible) => ({ visible })),
      orden('pantallaCompleta', t('quickbar.fullscreen'), 'toggleFullscreen', undefined, atajo('fullscreen')),
      // La tecla de siempre en un programa de escritorio, además de la de la web
      orden('pantallaCompletaF11', t('quickbar.fullscreen'), 'toggleFullscreen', undefined, { accelerator: 'F11', visible: false }),
      raya,
      { id: 'devTools', label: t('menu.view.devTools'), accelerator: 'CmdOrCtrl+Shift+I', click: () => sistema.devTools() }
    ]
  };

  const paneles = {
    id: 'paneles',
    label: t('menu.panels'),
    submenu: [
      { id: 'panelesFlotantes', label: t('quickbar.pip'), enabled: false },
      ...PANELES.map(([panelId, tecla]) => marca(`pip-${panelId}`, t(`settings.shortcuts.${tecla}`), estado.pipPanels[panelId], 'togglePip', () => ({ panelId }), atajo(tecla))),
      raya,
      orden('extraerTodos', t('pip.detachAll'), 'detachAllPips', undefined, atajo('openAllPips')),
      orden('devolverTodos', t('pip.attachAll'), 'attachAllPips', undefined, atajo('closeAllPips')),
      raya,
      marca('teclados', t('quickbar.keyboard'), estado.keyboardVisible, 'setKeyboardVisible', (visible) => ({ visible }), atajo('toggleKeyboard'))
    ]
  };

  // ─── Ajustes: una sección de la ventana, un menú, con lo mismo y en el mismo orden ───

  const enMueble = ajustes.vistaGeneral !== 'plana';
  const general = {
    id: 'ajustesGeneral',
    label: t('settings.tab.general'),
    submenu: [
      {
        id: 'idioma',
        label: t('settings.language'),
        submenu: idiomas.todos.map(codigo => ({
          id: `idioma:${codigo}`,
          label: t(`settings.language.${codigo}`),
          type: 'radio',
          checked: codigo === idiomas.actual,
          click: () => enviar('ajuste', { control: 'languageSelect', valor: codigo })
        }))
      },
      raya,
      { id: 'autoguardado', label: t('settings.autosave'), enabled: false },
      opciones('autoSaveInterval', 'settings.autosave.interval',
        ['off', '30s', '1m', '5m', '10m'].map(v => [v, t(`settings.autosave.interval.${v}`)])),
      casilla('saveOnExitCheckbox', 'settings.autosave.onExit'),
      casilla('restoreOnStartCheckbox', 'settings.autosave.restoreOnStart'),
      casilla('askBeforeRestoreCheckbox', 'settings.autosave.askBeforeRestore', { enabled: !!ajustes.restoreOnStartCheckbox }),
      raya,
      casilla('encenderAlAbrir', 'settings.synth.encenderAlAbrir'),
      casilla('confirmResetCheckbox', 'settings.synth.confirmReset'),
      casilla('wakeLockCheckbox', 'settings.wakelock'),
      // Sin adónde enviar los reportes, Ajustes no trae esta casilla
      ...('telemetryEnabledCheckbox' in ajustes ? [casilla('telemetryEnabledCheckbox', 'settings.telemetry.label')] : []),
      raya,
      conPuntos(ajustesDe('abrirGeneral', 'menu.settings.openPage', 'general'))
    ]
  };

  const pantalla = {
    id: 'ajustesPantalla',
    label: t('settings.tab.interface'),
    submenu: [
      opciones('modoTrabajo', 'settings.display.modoTrabajo',
        ['zoom', 'pip'].map(v => [v, t(`settings.display.modoTrabajo.${v}`)])),
      opciones('vistaGeneral', 'settings.display.vistaGeneral',
        ['mueble', 'plana'].map(v => [v, t(`settings.display.vistaGeneral.${v}`)])),
      { ...pasos('inclinacionPupitre', 'settings.display.inclinacionPupitre', INCLINACIONES, '°'), enabled: enMueble },
      { ...opciones('minimapa', 'settings.display.minimapa',
        ['siempre', 'movimiento', 'no'].map(v => [v, t(`settings.display.minimapa.${v}`)])), enabled: ajustes.modoTrabajo !== 'pip' },
      casilla('pipRememberCheckbox', 'settings.display.pip.remember'),
      raya,
      casilla('salaAOscuras', 'settings.display.salaAOscuras', atajo('salaAOscuras')),
      casilla('panelLights', 'settings.display.panelLights', atajo('panelLights')),
      { ...pasos('luzArmario', 'settings.display.luzArmario', LUCES, ' %'), enabled: enMueble },
      raya,
      opciones('knobStyle', 'settings.display.knobStyle',
        ['svg', 'css'].map(v => [v, t(`settings.display.knobStyle.${v}`)])),
      opciones('glowPreset', 'settings.display.glow',
        ['audience', 'performance', 'standard', 'subtle', 'off'].map(v => [v, t(`settings.display.glow.${v}`)])),
      casilla('cabecerasFijas', 'settings.display.matrixHeaders'),
      casilla('inactivePinsCheckbox', 'settings.display.inactivePins.show'),
      opciones('seqDisplayFormat', 'settings.display.seqDisplayFormat',
        ['decimal', 'hex'].map(v => [v, t(`settings.display.seqDisplayFormat.${v}`)])),
      raya,
      casilla('signalFlowEnabled', 'settings.signalFlow.enabled'),
      casilla('signalFlowNoModifier', 'settings.signalFlow.noModifier', { enabled: ajustes.signalFlowEnabled !== false }),
      raya,
      casilla('tooltipsCheckbox', 'settings.display.paramInfo.show'),
      ...[['tooltipPositionCheckbox', 'position'], ['tooltipVoltageCheckbox', 'voltage'], ['tooltipAudioCheckbox', 'audio'], ['tooltipDrawingCheckbox', 'drawing'],
        ['tooltipCablesCheckbox', 'cables']]
        .map(([id, texto]) => casilla(id, `settings.display.paramInfo.${texto}`, { enabled: ajustes.tooltipsCheckbox !== false })),
      raya,
      conPuntos(ajustesDe('abrirPantalla', 'menu.settings.openPage', 'interface'))
    ]
  };

  const manejo = {
    id: 'ajustesManejo',
    label: t('settings.tab.controls'),
    submenu: [
      casilla('singleFingerPanCheckbox', 'settings.display.touchInteraction.singleFingerPan'),
      casilla('multitouchControlsCheckbox', 'settings.display.touchInteraction.multitouch'),
      casilla('singleTapPinsCheckbox', 'settings.display.touchInteraction.singleTapPins'),
      raya,
      casilla('faderLinearCheckbox', 'settings.display.faderResponse.linear'),
      conPuntos(ajustesDe('atajosDeTeclado', 'settings.shortcuts', 'controls'))
    ]
  };

  const avanzado = {
    id: 'ajustesAvanzado',
    label: t('settings.tab.advanced'),
    submenu: [
      casilla('voltagePinToleranceCheckbox', 'settings.voltageEmulation.pinTolerance'),
      raya,
      casilla('dormancyEnabledCheckbox', 'settings.dormancy.enabled'),
      casilla('sharpRasterizeCheckbox', 'settings.display.sharpRasterize'),
      raya,
      casilla('dormancyDebugCheckbox', 'settings.dormancy.debug'),
      raya,
      conPuntos(ajustesDe('abrirAvanzado', 'menu.settings.openPage', 'advanced'))
    ]
  };

  const todosLosAjustes = {
    id: 'menuAjustes',
    label: t('settings.title'),
    submenu: [
      conPuntos(orden('ajustes', t('menu.settings.all'), 'openSettings', undefined, atajo('settings'))),
      raya,
      general, pantalla, manejo, avanzado
    ]
  };

  // ─── Las otras tres secciones de Ajustes son menús por sí mismas: se usan tocando ───

  // Las mismas que en Ajustes (COLCHONES, utils/pruebaLatencia.js)
  const latencias = ['interactive', '0.02', '0.03', '0.04', '0.06', '0.08', '0.1', '0.15', '0.2'];
  // Una guardada de otra versión no es de éstas: sale si es la elegida
  const elegida = ajustes.webAudioLatencySelect;
  if (elegida && !latencias.includes(elegida)) latencias.push(elegida);
  const latencia = opciones('webAudioLatencySelect', 'audio.latency.webAudio',
    latencias.map(v => [v, Number(v) ? `${Math.round(1000 * v)} ms` : t(`audio.latency.${v}`)]));
  latencia.submenu.push(raya, conPuntos(orden('latenciaProbar', t('audio.latency.test'), 'openSettings', { tab: 'audio', control: 'latencyTestButton' })), { id: 'latenciaAviso', label: t('audio.latency.restartRequired'), enabled: false });

  const audio = {
    id: 'audio',
    label: t('settings.tab.audio'),
    submenu: [
      orden('mute', t(estado.muted ? 'menu.audio.unmute' : 'menu.audio.mute'), 'toggleMute', undefined, atajo('mute')),
      raya,
      casilla('dspEnabledCheckbox', 'settings.dsp.enabled'),
      casilla('dspStartEnabledCheckbox', 'settings.dsp.startEnabled'),
      // Solo si está el programa de sonido aparte
      ...('sonidoNativoCheckbox' in ajustes ? [casilla('sonidoNativoCheckbox', 'audio.native.title')] : []),
      latencia,
      // Solo en Linux
      ...('bloquesCortosCheckbox' in ajustes ? [casilla('bloquesCortosCheckbox', 'audio.shortBlocks.title')] : []),
      raya,
      conPuntos(ajustesDe('ajustesAudio', 'menu.settings.audio', 'audio'))
    ]
  };

  const hayMapas = estado.midiMappingCount > 0;
  const midi = {
    id: 'midi',
    label: t('settings.tab.midi'),
    submenu: [
      casilla('midiEnabled', 'settings.midi.enabled'),
      raya,
      { id: 'midiAparatos', label: `${t('settings.midi.devices')}: ${estado.midiDeviceCount}`, enabled: false },
      { id: 'midiMapas', label: `${t('settings.midi.mappings')}: ${estado.midiMappingCount}`, enabled: false },
      orden('midiExportar', t('settings.midi.export'), 'midiExport', undefined, { enabled: hayMapas }),
      orden('midiImportar', t('settings.midi.import'), 'midiImport'),
      orden('midiBorrar', t('settings.midi.clearAll'), 'midiClearAll', undefined, { enabled: hayMapas }),
      raya,
      conPuntos(ajustesDe('ajustesMidi', 'menu.settings.openPage', 'midi'))
    ]
  };

  const osc = {
    id: 'osc',
    label: t('settings.tab.osc'),
    submenu: [
      marca('osc-enable-checkbox', t('settings.osc.enable'), estado.oscEnabled, 'toggleOsc', () => undefined),
      opciones('osc-mode', 'settings.osc.mode',
        ['peer', 'master', 'slave'].map(v => [v, t(`settings.osc.mode.${v}`)])),
      casilla('osc-log-checkbox', 'settings.osc.log.show'),
      raya,
      casilla('osc-sc-send-checkbox', 'settings.osc.supercollider.send', { enabled: estado.oscEnabled }),
      casilla('osc-sc-receive-checkbox', 'settings.osc.supercollider.receive', { enabled: estado.oscEnabled }),
      raya,
      conPuntos(ajustesDe('ajustesOsc', 'menu.settings.openPage', 'osc'))
    ]
  };

  const enSala = sala.dentro && !sala.entrando;
  const tocarJuntos = {
    id: 'sala',
    label: t('quickbar.sala.name'),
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

  const ayuda = {
    id: 'ayuda',
    label: t('menu.help'),
    submenu: [
      orden('aprender', `${t('quickbar.learn')}: ${t('quickbar.learn.detail')}`, 'aprender'),
      conPuntos(orden('estado', t('estado.title'), 'estadoVentana')),
      raya,
      conPuntos(ajustesDe('acercaDe', 'settings.tab.about', 'about')),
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

  return [...app, archivo, edicion, ver, paneles, audio, midi, osc, tocarJuntos, todosLosAjustes, ayuda];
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
