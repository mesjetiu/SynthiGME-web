/**
 * El catálogo de Ajustes entero, de una sesión a la siguiente: cada ajuste se cambia, llega a quien
 * lo usa, se guarda y sigue ahí al volver a abrir. Y con el almacenamiento prohibido, lleno o con
 * valores que no se entienden, Ajustes se abre, enseña algo en cada control y dice lo que no guarda.
 *
 * Cada sesión es un hilo aparte: los módulos se cargan de nuevo, como al abrir la aplicación.
 *
 * Al añadir un ajuste hay que decir en LLEGA cómo se entera quien lo usa.
 */
import { it } from 'node:test';
import assert from 'node:assert/strict';
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';

const JS = '../../src/assets/js/';

/** id → [clave donde se guarda, lo que recibe quien lo usa: el suceso o la llamada] */
const LLEGA = {
  languageSelect: ['language', 'idioma'],
  autoSaveInterval: ['autosave-interval', 'onAutoSaveIntervalChange'],
  saveOnExitCheckbox: ['save-on-exit', 'onSaveOnExitChange'],
  restoreOnStartCheckbox: ['restore-on-start', 'onRestoreOnStartChange'],
  askBeforeRestoreCheckbox: ['ask-before-restore', null],        // lo pregunta la restauración, al abrir
  encenderAlAbrir: ['encender-al-abrir', null],                  // al abrir
  confirmResetCheckbox: ['confirm-synth-reset', null],           // al reiniciar
  wakeLockCheckbox: ['wake-lock-enabled', 'onWakeLockChange'],
  modoTrabajo: ['modo-trabajo', 'synth:modoTrabajoChange'],
  vistaGeneral: ['vista-general', 'synth:vistaChange'],
  inclinacionPupitre: ['inclinacion-pupitre', 'synth:inclinacionChange'],
  minimapa: ['minimapa', 'synth:minimapaChange'],
  pipRememberCheckbox: ['remember-visual-layout', 'synth:settingChanged'],
  salaAOscuras: ['sala-a-oscuras', 'synth:lucesPuestas'],
  panelLights: ['panel-lights', 'synth:lucesPuestas'],
  luzArmario: ['luz-armario', 'synth:luzArmarioChange'],
  knobStyle: ['knob-style', 'estiloDeMandos'],
  glowPreset: ['glow-preset', 'synth:settingChanged'],
  cabecerasFijas: ['cabeceras-fijas', 'synth:cabecerasFijasChange'],
  inactivePinsCheckbox: ['show-inactive-pins', 'synth:showInactivePinsChange'],
  seqDisplayFormat: ['sequencer-display-format', 'synth:seqDisplayFormatChange'],
  signalFlowEnabled: ['signal-flow-enabled', 'synth:signalFlowEnabledChanged'],
  signalFlowNoModifier: ['signal-flow-require-modifier', 'synth:signalFlowModeChanged'],
  tooltipsCheckbox: ['tooltips', 'synth:settingChanged'],
  tooltipPositionCheckbox: ['tooltip-show-position', 'synth:settingChanged'],
  tooltipVoltageCheckbox: ['tooltip-show-voltage', 'synth:settingChanged'],
  tooltipAudioCheckbox: ['tooltip-show-audio-values', 'synth:settingChanged'],
  tooltipDrawingCheckbox: ['tooltip-drawings', 'synth:settingChanged'],
  tooltipCablesCheckbox: ['tooltip-cables', 'synth:settingChanged'],
  singleFingerPanCheckbox: ['single-finger-pan', 'synth:singleFingerPanChange'],
  multitouchControlsCheckbox: ['multitouch-controls', 'synth:multitouchControlsChange'],
  singleTapPinsCheckbox: ['single-tap-pins', null],              // al tocar un pin
  faderLinearCheckbox: ['fader-linear-response', 'synth:faderResponseChanged'],
  dspEnabledCheckbox: ['dsp-enabled', 'synth:toggleDSP'],
  dspStartEnabledCheckbox: ['dsp-start-enabled', null],          // al abrir
  midiEnabled: ['midi-enabled', 'midi:enabledChanged'],
  voltagePinToleranceCheckbox: ['voltage-pin-tolerance-enabled', 'synth:voltagePinToleranceChange'],
  dormancyEnabledCheckbox: ['dormancy-enabled', 'synth:dormancyEnabledChange'],
  sharpRasterizeCheckbox: ['sharp-rasterize-enabled', 'synth:sharpRasterizeChange'],
  dormancyDebugCheckbox: ['dormancy-debug', 'synth:dormancyDebugChange']
};
const GRABADORA = { 'recording-format': 'recording-format', 'recording-bitrate': 'recording-bitrate', 'recording-track-count': 'recording-tracks' };
const OSC = {
  'osc-mode': 'osc-mode', 'osc-prefix-input': 'osc-prefix', 'osc-port-input': 'osc-port', 'osc-sc-port-input': 'osc-supercollider-port',
  'osc-sc-receive-checkbox': 'osc-supercollider-receive', 'osc-log-checkbox': 'osc-log-visible', 'osc-sc-send-checkbox': 'osc-supercollider-send'
};
const CLAVES = [...Object.values(LLEGA).map(([clave]) => clave), ...Object.values(GRABADORA), ...Object.values(OSC),
  'recording-routing', 'osc-unicast-targets', 'last-state'];

if (!isMainThread) await sesion(workerData);

/** Lo que pasa al abrir la aplicación, cambiar lo que se diga y mirar. */
async function sesion({ guardado, modo, cambiar }) {
  const { JSDOM } = await import('jsdom');
  const { window } = new JSDOM('<!DOCTYPE html><html><body></body></html>', { url: 'http://127.0.0.1:49372/', pretendToBeVisual: true });
  for (const k of ['document', 'CustomEvent', 'Event', 'KeyboardEvent', 'HTMLElement', 'Element', 'Node', 'MutationObserver', 'navigator',
    'requestAnimationFrame', 'cancelAnimationFrame', 'getComputedStyle']) {
    Object.defineProperty(globalThis, k, { value: window[k], configurable: true, writable: true });
  }
  Object.defineProperty(globalThis, 'window', { value: globalThis, configurable: true });
  window.navigator.wakeLock = { request: async () => ({ release: async () => {}, addEventListener() {} }) };
  window.navigator.mediaDevices = { enumerateDevices: async () => [], addEventListener() {} };
  globalThis.matchMedia = () => ({ matches: false, addEventListener() {}, removeEventListener() {} });
  globalThis.addEventListener ??= () => {};
  globalThis.dispatchEvent ??= () => true;
  globalThis.oscAPI = { getStatus: async () => ({ running: false }), getTargets: async () => [], addTarget: async () => [], removeTarget: async () => [] };

  const datos = new Map(Object.entries(guardado));
  const almacen = {
    getItem: (k) => datos.get(k) ?? null,
    setItem: (k, v) => {
      if (modo === 'lleno') throw new window.DOMException('lleno', 'QuotaExceededError');
      datos.set(k, String(v));
    },
    removeItem: (k) => { datos.delete(k); },
    key: (i) => [...datos.keys()][i] ?? null,
    get length() { return datos.size; }
  };
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    get() {
      if (modo === 'prohibido') throw new window.DOMException('prohibido', 'SecurityError');
      return almacen;
    }
  });

  const importar = (f) => import(new URL(JS + f, import.meta.url));
  await importar('utils/almacen.js');
  const { setLogLevel, LogLevel } = await importar('utils/logger.js');
  setLogLevel(LogLevel.NONE ?? 0);
  const i18n = await importar('i18n/index.js');
  await i18n.initI18n();
  const llegadas = [];
  const llega = (que) => (...x) => llegadas.push(que, ...x.map(String));
  i18n.onLocaleChange(llega('idioma'));
  for (const suceso of new Set([...Object.values(LLEGA).map(([, s]) => s), 'synth:sinGuardar'])) {
    if (suceso?.includes(':')) document.addEventListener(suceso, llega(suceso));
  }
  const { initGlowManager } = await importar('ui/glowManager.js');
  initGlowManager();
  const { midiLearnManager } = await importar('midi/midiLearnManager.js');
  await midiLearnManager.init?.({});
  // Quien apaga el motor y lo guarda es el motor
  const { AudioEngine } = await importar('core/engine.js');
  const motor = new AudioEngine();
  document.addEventListener('synth:toggleDSP', (e) => { e.detail.enabled ? motor.resumeDSP() : motor.suspendDSP(); });
  const { RecordingEngine } = await importar('core/recordingEngine.js');
  const { RecordingSettingsModal } = await importar('ui/recordingSettingsModal.js');
  const { SettingsModal } = await importar('ui/settingsModal.js');
  const grabadora = new RecordingEngine(motor);
  const llamadas = Object.fromEntries(['onAutoSaveIntervalChange', 'onSaveOnExitChange', 'onRestoreOnStartChange', 'onWakeLockChange'].map(k => [k, llega(k)]));
  const ajustes = new SettingsModal({ ...llamadas, recordingSettingsModal: new RecordingSettingsModal({ recordingEngine: grabadora }) });
  ajustes.open();
  for (const tab of Object.keys(ajustes.tabButtons)) ajustes._switchTab(tab);

  const nota = {};
  for (const [id, valor] of Object.entries(cambiar)) {
    llegadas.length = 0;
    const puesto = ajustes.ponerAjuste(id, valor);
    await new Promise(r => setTimeout(r));
    if (id === 'languageSelect') await new Promise(r => setTimeout(r, 200));
    nota[id] = { puesto, llegadas: [...llegadas], estilo: document.body.classList.contains('knob-style-css'), queda: ajustes.leerAjustes()[id] };
  }
  const { WakeLockManager } = await importar('utils/wakeLock.js');
  const { DormancyManager } = await importar('core/dormancyManager.js');
  const { SignalFlowHighlighter } = await importar('ui/signalFlowHighlighter.js');
  const voltaje = await importar('utils/voltageConstants.js');
  const flujo = new SignalFlowHighlighter({});
  const dormancia = new DormancyManager({});
  parentPort.postMessage({
    del: [...ajustes._ajustes.keys()],
    ajustes: ajustes.leerAjustes(),
    opciones: Object.fromEntries([...ajustes.modal.querySelectorAll('select')].map(s => [s.id, [...s.options].map(o => o.value)])),
    enBlanco: [...ajustes.modal.querySelectorAll('select, input[type="number"], input[type="range"]')].filter(c => c.id && !c.value).map(c => c.id),
    paginas: Object.fromEntries(Object.entries(ajustes.tabContents).map(([t, c]) => [t, c.querySelectorAll('.settings-row').length])),
    filasDeGrabacion: Array.from({ length: 4 }, (_, i) => { grabadora.setRouting(i, 0, true); return grabadora.getRouting(i, 0); }),
    /** Lo que lee al arrancar cada uno de los que lo usan */
    usan: {
      wakeLockCheckbox: new WakeLockManager({ storageKey: 'synthigme-wake-lock-enabled' }).isEnabled(),
      dormancyEnabledCheckbox: dormancia.isEnabled(),
      dormancyDebugCheckbox: dormancia._debugIndicators,
      signalFlowEnabled: flujo._enabled,
      signalFlowNoModifier: !flujo.getRequireModifier(),
      faderLinearCheckbox: voltaje.isFaderLinearResponseEnabled(),
      dspEnabledCheckbox: motor.dspEnabled,
      midiEnabled: midiLearnManager.enabled,
      'recording-format': grabadora.format,
      'recording-bitrate': String(grabadora.bitrate)
    },
    nota,
    datos: Object.fromEntries(datos)
  });
  process.exit(0);
}

const abrir = (guardado = {}, { modo = 'bien', cambiar = {} } = {}) => new Promise((resolver, rechazar) => {
  const w = new Worker(new URL(import.meta.url), { workerData: { guardado, modo, cambiar } });
  let dicho = null;
  w.on('message', (m) => { dicho = m; });
  w.on('error', rechazar);
  w.on('exit', () => dicho ? resolver(dicho) : rechazar(new Error('la sesión se ha cerrado sin decir nada')));
});

/** Otro valor que el que tiene ahora, para cada ajuste. */
function otros({ ajustes, opciones }) {
  const ORDEN = Object.keys(ajustes).filter(id => id in LLEGA || id in GRABADORA || id in OSC);
  return Object.fromEntries(ORDEN.map(id => {
    const v = ajustes[id];
    if (typeof v === 'boolean') return [id, !v];
    if (opciones[id]) return [id, opciones[id].find(o => o !== v)];
    return [id, id === 'osc-prefix-input' ? 'Otro' : String(Number(v) + 1)];
  }));
}

if (isMainThread) {
  const deFabrica = await abrir();
  const cambios = otros(deFabrica);

  it('cada ajuste del catálogo está en LLEGA, y ninguno de más', () => {
    assert.deepEqual([...deFabrica.del].sort(), Object.keys(LLEGA).sort());
    for (const id of [...Object.keys(LLEGA), ...Object.keys(GRABADORA), ...Object.keys(OSC)]) assert.ok(id in cambios, `${id} no está en la ventana`);
  });

  it('cada ajuste se cambia, llega a quien lo usa, se guarda y sigue ahí al volver a abrir', async () => {
    const primera = await abrir({}, { cambiar: cambios });
    for (const [id, valor] of Object.entries(cambios)) {
      const { puesto, llegadas, queda, estilo } = primera.nota[id];
      assert.ok(puesto, `${id}: no se ha podido cambiar`);
      assert.equal(queda, valor, `${id}: no se queda como se ha puesto`);
      assert.ok(!llegadas.includes('synth:sinGuardar'), `${id}: dice que no se ha guardado`);
      const aviso = LLEGA[id]?.[1];
      if (aviso === 'estiloDeMandos') assert.ok(estilo, id);
      else if (aviso) assert.ok(llegadas.includes(aviso), `${id}: no ha llegado ${aviso}`);
      const clave = `synthigme-${LLEGA[id]?.[0] ?? GRABADORA[id] ?? OSC[id]}`;
      assert.ok(clave in primera.datos, `${id}: no está guardado en ${clave}`);
    }
    const segunda = await abrir(primera.datos);
    for (const [id, valor] of Object.entries(cambios)) assert.equal(segunda.ajustes[id], valor, `${id}: al volver a abrir`);
    for (const [id, valor] of Object.entries(segunda.usan)) assert.equal(valor, cambios[id], `${id}: quien lo usa lee otra cosa`);
  });

  it('con el almacenamiento prohibido abre con lo de serie, cada ajuste hace efecto y se dice que no se guarda', async () => {
    const s = await abrir({}, { modo: 'prohibido', cambiar: cambios });
    for (const [id, valor] of Object.entries(cambios)) {
      const { llegadas, queda } = s.nota[id];
      assert.equal(queda, valor, id);
      assert.ok(llegadas.includes('synth:sinGuardar'), `${id}: no lo dice`);
      const aviso = LLEGA[id]?.[1];
      if (aviso && aviso !== 'estiloDeMandos') assert.ok(llegadas.includes(aviso), `${id}: no ha llegado ${aviso}`);
    }
    const sinTocar = await abrir({}, { modo: 'prohibido' });
    assert.deepEqual(sinTocar.ajustes, deFabrica.ajustes);
    assert.deepEqual(sinTocar.paginas, deFabrica.paginas);
  });

  it('con el almacenamiento lleno, igual: hace efecto hasta que se cierra, y se dice', async () => {
    const s = await abrir({}, { modo: 'lleno', cambiar: cambios });
    for (const [id, valor] of Object.entries(cambios)) {
      const { llegadas, queda } = s.nota[id];
      assert.equal(queda, valor, id);
      assert.ok(llegadas.includes('synth:sinGuardar'), `${id}: no lo dice`);
      const aviso = LLEGA[id]?.[1];
      if (aviso && aviso !== 'estiloDeMandos') assert.ok(llegadas.includes(aviso), `${id}: no ha llegado ${aviso}`);
    }
  });

  for (const roto of ['', 'basura', '{"a":', 'null', '-1', '[]', '[null,5]', '{"a":1}', '1e999', 'constructor']) {
    it(`con «${roto}» guardado en todo, vale lo de serie: en Ajustes y para quien lo usa`, async () => {
      const s = await abrir(Object.fromEntries(CLAVES.map(c => [`synthigme-${c}`, roto])));
      assert.deepEqual(s.enBlanco, []);
      assert.deepEqual(s.paginas, deFabrica.paginas);
      // Los deslizadores llevan lo que haya a sus límites, y un prefijo de OSC es un texto cualquiera
      const { inclinacionPupitre, luzArmario, 'osc-prefix-input': _p, ...resto } = s.ajustes;
      assert.ok(Number.isFinite(Number(inclinacionPupitre)) && Number.isFinite(Number(luzArmario)));
      for (const [id, valor] of Object.entries(resto)) assert.equal(valor, deFabrica.ajustes[id], id);
      for (const [id, valor] of Object.entries(s.usan)) assert.equal(valor, deFabrica.usan[id], `${id}: quien lo usa`);
      assert.deepEqual(s.filasDeGrabacion, [1, 1, 1, 1], 'una salida no se puede grabar');
    });
  }
}
