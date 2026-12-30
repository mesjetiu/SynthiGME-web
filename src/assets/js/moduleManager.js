/**
 * Gestión de módulos del sintetizador (R7).
 *
 * Extraído de app.js — contiene findModuleById(), getModulesForPanel(),
 * resetModule() y resetToDefaults().
 *
 * @module moduleManager
 */

import { pulsados } from './core/pulsados.js';
import { flashGlow } from './ui/glowManager.js';
import { sessionManager } from './state/sessionManager.js';
import { undoRedoManager } from './state/undoRedoManager.js';
import { createLogger } from './utils/logger.js';
import { clearRememberedPipConfigs } from './ui/pipManager.js';
import { showToast } from './ui/toast.js';
import { t } from './i18n/index.js';
import {
  reverberationConfig,
  echoConfig,
  ringModulatorConfig,
  invertorBufferConfig,
  joystickConfig,
  sequencerConfig as sequencerModuleConfig,
} from './configs/index.js';

const log = createLogger('App');

const iniciales = (knobs) => Object.fromEntries(Object.entries(knobs).map(([k, cfg]) => [k, cfg.initial]));

/** Valores de fábrica de los módulos que no están en app._defaultValues */
const FABRICA = {
  reverberation: iniciales(reverberationConfig.knobs),
  echo: iniciales(echoConfig.knobs),
  ringModulator: iniciales(ringModulatorConfig.knobs),
  invertorBuffer: iniciales(invertorBufferConfig.knobs),
  voltmeter: { mode: 'signal' }
};


// ─── findModuleById ───────────────────────────────────────────────────────────

export function findModuleById(moduleId, app) {
    // El menú contextual da el id del marco (envelopeShaper1-module); estos
    // mapas van por el del módulo (envelopeShaper1)
    const sinSufijo = moduleId.replace(/-module$/, '');
    // Osciladores
    if (app._oscillatorUIs[moduleId]) {
      return { type: 'oscillator', ui: app._oscillatorUIs[moduleId] };
    }
    // Noise
    if (app._noiseUIs[moduleId]) {
      return { type: 'noise', ui: app._noiseUIs[moduleId] };
    }
    // Random voltage
    if (app._randomVoltageUIs[moduleId]) {
      return { type: 'randomVoltage', ui: app._randomVoltageUIs[moduleId] };
    }
    // Envelope Shapers
    const envelopeShaper = app._envelopeShaperUIs[moduleId] ?? app._envelopeShaperUIs[sinSufijo];
    if (envelopeShaper) {
      return { type: 'envelopeShaper', ui: envelopeShaper };
    }
    // Panel 1 filters
    if (app._panel1FilterUIs[moduleId]) {
      return { type: 'filter', ui: app._panel1FilterUIs[moduleId] };
    }
    // Panel 1 reverberation
    if (moduleId === 'reverberation1-module' && app._panel1ReverbUI) {
      return { type: 'reverberation', ui: app._panel1ReverbUI };
    }
    // Panel 1 echo
    if (moduleId === 'echoADL-module' && app._panel1EchoUI) {
      return { type: 'echo', ui: app._panel1EchoUI };
    }
    // Panel 1 ring modulators
    const ringModulator = app._panel1RingModUIs[moduleId] ?? app._panel1RingModUIs[sinSufijo];
    if (ringModulator) {
      return { type: 'ringModulator', ui: ringModulator };
    }
    // Panel 4: voltímetros
    if (app._panel4Data?.voltmeters?.[sinSufijo]) {
      return { type: 'voltmeter', ui: app._panel4Data.voltmeters[sinSufijo] };
    }
    // Oscilloscope
    if (moduleId === 'oscilloscope-module' && app._oscilloscopeUI) {
      return { type: 'oscilloscope', ui: app._oscilloscopeUI };
    }
    // Input amplifiers
    if (app._inputAmplifierUIs[moduleId]) {
      return { type: 'inputAmplifiers', ui: app._inputAmplifierUIs[moduleId] };
    }
    // Banco de filtros de octava
    if (moduleId === 'octave-filter-bank' && app._octaveFilterBankUI) {
      return { type: 'octaveFilterBank', ui: app._octaveFilterBankUI };
    }
    // Output channel individual (ID: output-channel-1..8)
    if (app._outputFadersModule && moduleId.startsWith('output-channel-')) {
      const idx = parseInt(moduleId.replace('output-channel-', ''), 10) - 1;
      const channel = app._outputFadersModule.getChannel(idx);
      if (channel) {
        return { type: 'outputChannel', ui: channel };
      }
    }
    // Joystick (ID: joystick-left, joystick-right)
    if (app._joystickUIs?.[moduleId]) {
      return { type: 'joystick', ui: app._joystickUIs[moduleId] };
    }
    // Teclados (módulo de audio con serialize/deserialize)
    if (moduleId === 'keyboard-upper' && app._keyboardModules?.upper) {
      return { type: 'keyboard', ui: app._keyboardModules.upper };
    }
    if (moduleId === 'keyboard-lower' && app._keyboardModules?.lower) {
      return { type: 'keyboard', ui: app._keyboardModules.lower };
    }
    // Sequencer
    if (moduleId === 'sequencer' && app._sequencerModule) {
      return { type: 'sequencer', ui: app._sequencerModule };
    }
    // Panel 4 keyboard frames (DOM IDs: upperKeyboard-module, lowerKeyboard-module)
    if (moduleId === 'upperKeyboard-module' && app._keyboardModules?.upper) {
      return { type: 'keyboard', ui: app._keyboardModules.upper };
    }
    if (moduleId === 'lowerKeyboard-module' && app._keyboardModules?.lower) {
      return { type: 'keyboard', ui: app._keyboardModules.lower };
    }
    // Panel 4: slew limiters y envelope followers (DOM ID: slewLimiter1-module…)
    if (app._slewLimiterUIs?.[moduleId]) {
      return { type: 'slewLimiter', ui: app._slewLimiterUIs[moduleId] };
    }
    if (app._envelopeFollowerUIs?.[moduleId]) {
      return { type: 'envelopeFollower', ui: app._envelopeFollowerUIs[moduleId] };
    }
    if (moduleId === 'invertorBuffer-module' && app._invertorBufferUI) {
      return { type: 'invertorBuffer', ui: app._invertorBufferUI };
    }
    // Panel 2: envíos y retornos externos (un marco con cuatro mandos cada uno)
    if (moduleId === 'ext-treatment-send' && app._treatmentSendUIs) {
      return { type: 'treatmentSend', ui: treatmentGroupUI(app._treatmentSendUIs) };
    }
    if (moduleId === 'ext-treatment-return' && app._treatmentReturnUIs) {
      return { type: 'treatmentReturn', ui: treatmentGroupUI(app._treatmentReturnUIs) };
    }
    // Panel 2: frecuencímetro
    if (moduleId === 'frequency-meter' && app._frequencyMeterUI) {
      return { type: 'frequencyMeter', ui: app._frequencyMeterUI };
    }
    // Panel 4 PVC frame (DOM ID: pitchVoltageConverter-module)
    if (moduleId === 'pitchVoltageConverter-module' && app._pvcModule) {
      return { type: 'pitchToVoltageConverter', ui: app._pvcModule };
    }
    // Panel 4/7 sequencer frames (DOM IDs from ModuleFrame)
    const seqFrameIds = [
      'sequencer-control',
      'seqOutputRangeL1-module', 'seqOutputRangeL2-module', 'seqOutputRangeL3-module',
      'key4-module'
    ];
    if (seqFrameIds.includes(moduleId) && app._sequencerModule) {
      return { type: 'sequencer', ui: app._sequencerModule };
    }
    return null;
  }

/**
 * Un marco del panel 2 con los cuatro mandos de los envíos (o de los
 * retornos): reiniciarlo los reinicia todos.
 * @param {Object<string, {serialize: Function, deserialize: Function}>} uis
 */
function treatmentGroupUI(uis) {
  return {
    knobs: Object.fromEntries(Object.values(uis).map((ui, i) => [`level${i + 1}`, ui.knobs?.level])),
    serialize: () => Object.fromEntries(Object.entries(uis).map(([id, ui]) => [id, ui.serialize()])),
    deserialize: (data) => {
      for (const ui of Object.values(uis)) ui.deserialize(data);
    }
  };
}

// ─── getModulesForPanel ───────────────────────────────────────────────────────────

export function getModulesForPanel(panelId, app) {
    const modules = [];
    
    switch (panelId) {
      case 'panel-1': {
        for (const [id, ui] of Object.entries(app._panel1FilterUIs || {})) {
          modules.push({ type: 'filter', id, ui });
        }
        for (const [id, ui] of Object.entries(app._envelopeShaperUIs || {})) {
          modules.push({ type: 'envelopeShaper', id, ui });
        }
        for (const [id, ui] of Object.entries(app._panel1RingModUIs || {})) {
          modules.push({ type: 'ringModulator', id, ui });
        }
        if (app._panel1ReverbUI) {
          modules.push({ type: 'reverberation', id: 'reverberation1-module', ui: app._panel1ReverbUI });
        }
        if (app._panel1EchoUI) {
          modules.push({ type: 'echo', id: 'echoADL-module', ui: app._panel1EchoUI });
        }
        break;
      }
      case 'panel-3': {
        // Osciladores
        for (const [id, ui] of Object.entries(app._oscillatorUIs)) {
          if (id.startsWith('panel3-osc-')) modules.push({ type: 'oscillator', id, ui });
        }
        // Noise generators
        for (const [id, ui] of Object.entries(app._noiseUIs)) {
          if (id.startsWith('panel3-noise-')) modules.push({ type: 'noise', id, ui });
        }
        // Random voltage
        for (const [id, ui] of Object.entries(app._randomVoltageUIs)) {
          if (id.startsWith('panel3-random')) modules.push({ type: 'randomVoltage', id, ui });
        }
        break;
      }
      case 'panel-2': {
        // Osciloscopio
        if (app._oscilloscopeUI) {
          modules.push({ type: 'oscilloscope', id: 'oscilloscope-module', ui: app._oscilloscopeUI });
        }
        // Input amplifiers
        for (const [id, ui] of Object.entries(app._inputAmplifierUIs)) {
          modules.push({ type: 'inputAmplifiers', id, ui });
        }
        // Banco de filtros de octava
        if (app._octaveFilterBankUI) {
          modules.push({ type: 'octaveFilterBank', id: 'octave-filter-bank', ui: app._octaveFilterBankUI });
        }
        // Envíos y retornos externos
        for (const [id, ui] of Object.entries(app._treatmentSendUIs || {})) {
          modules.push({ type: 'treatmentSend', id, ui });
        }
        for (const [id, ui] of Object.entries(app._treatmentReturnUIs || {})) {
          modules.push({ type: 'treatmentReturn', id, ui });
        }
        // Frecuencímetro
        if (app._frequencyMeterUI) {
          modules.push({ type: 'frequencyMeter', id: 'frequency-meter', ui: app._frequencyMeterUI });
        }
        break;
      }
      case 'panel-output': {
        // Output channels
        if (app._outputFadersModule) {
          modules.push({ type: 'outputChannels', id: 'output-channels', ui: app._outputFadersModule });
        }
        // Joysticks
        for (const [id, joyUI] of Object.entries(app._joystickUIs || {})) {
          modules.push({ type: 'joystick', id, ui: joyUI });
        }
        // Keyboards
        for (const [side, mod] of Object.entries(app._keyboardModules || {})) {
          modules.push({ type: 'keyboard', id: `keyboard-${side}`, ui: mod });
        }
        // Sequencer (controles en Panel 7: clock rate, switches, botones)
        if (app._sequencerModule) {
          modules.push({ type: 'sequencer', id: 'sequencer', ui: app._sequencerModule });
        }
        break;
      }
      case 'panel-5': {
        // Matriz de audio — reset = limpiar conexiones
        if (app.largeMatrixAudio) {
          modules.push({ type: 'matrixAudio', id: 'matrix-audio', ui: app.largeMatrixAudio });
        }
        break;
      }
      case 'panel-6': {
        // Matriz de control — reset = limpiar conexiones
        if (app.largeMatrixControl) {
          modules.push({ type: 'matrixControl', id: 'matrix-control', ui: app.largeMatrixControl });
        }
        break;
      }
      case 'panel-4': {
        // Sequencer (knobs de output range en Panel 4)
        if (app._sequencerModule) {
          modules.push({ type: 'sequencer', id: 'sequencer', ui: app._sequencerModule });
        }
        // Keyboards (knobs en Panel 4, columnas 2 y 3)
        for (const [side, mod] of Object.entries(app._keyboardModules || {})) {
          modules.push({ type: 'keyboard', id: `keyboard-${side}`, ui: mod });
        }
        // PVC (knob en Panel 4, columna 1)
        if (app._pvcModule) {
          modules.push({ type: 'pitchToVoltageConverter', id: 'pvc', ui: app._pvcModule });
        }
        // Envelope followers (columna 1) y slew limiters (fila de abajo)
        for (const [id, ui] of Object.entries(app._envelopeFollowerUIs || {})) {
          modules.push({ type: 'envelopeFollower', id, ui });
        }
        for (const [id, ui] of Object.entries(app._slewLimiterUIs || {})) {
          modules.push({ type: 'slewLimiter', id, ui });
        }
        if (app._invertorBufferUI) {
          modules.push({ type: 'invertorBuffer', id: 'invertorBuffer-module', ui: app._invertorBufferUI });
        }
        // Voltímetros (modo signal/control)
        for (const [id, ui] of Object.entries(app._panel4Data?.voltmeters || {})) {
          modules.push({ type: 'voltmeter', id, ui });
        }
        break;
      }
    }
    return modules;
  }

// ─── resetModule ──────────────────────────────────────────────────────────────

export function resetModule(type, ui, app) {
    if (!ui) return;

    // Joystick: reset especial (no usa deserialize)
    if (type === 'joystick') {
      const { module, knobs, padEl, config } = ui;
      const defRangeX = config?.knobs?.rangeX?.initial ?? 0;
      const defRangeY = config?.knobs?.rangeY?.initial ?? 0;
      const maxX = config?.knobs?.rangeX?.max || 10;
      const maxY = config?.knobs?.rangeY?.max || 10;
      const wasAtOrigin = module.getX() === 0 && module.getY() === 0;
      module.setPosition(0, 0);
      module.setRangeX(defRangeX);
      module.setRangeY(defRangeY);
      if (knobs?.rangeX?.knobInstance) knobs.rangeX.knobInstance.setValue(defRangeX / maxX);
      if (knobs?.rangeY?.knobInstance) knobs.rangeY.knobInstance.setValue(defRangeY / maxY);
      if (padEl?._joystickUpdateHandle) {
        padEl._joystickUpdateHandle(0, 0);
        if (!wasAtOrigin) flashGlow(padEl);
      }
      return;
    }

    const defaults = app._defaultValues;

    // Sequencer: reset audio module + knob UI + switch visuals + counter
    if (type === 'sequencer') {
      const seqKnobs = sequencerModuleConfig.knobs;
      for (const [name, cfg] of Object.entries(seqKnobs)) {
        if (name === 'clockRate') {
          ui.setClockRate(cfg.initial);
        } else {
          ui.setKnob(name, cfg.initial);
        }
        const knobInstance = app._sequencerKnobs[name];
        if (knobInstance) {
          const min = cfg.min ?? 0;
          const max = cfg.max ?? 10;
          knobInstance.setValue((cfg.initial - min) / (max - min));
        }
      }
      const seqSwitches = sequencerModuleConfig.switches;
      for (const [name, cfg] of Object.entries(seqSwitches)) {
        ui.setSwitch(name, cfg.initial);
        app._sequencerSwitchUIs?.[name]?.setState(cfg.initial);
      }
      // Parado y en el 0. El visor lo cambia el propio contador. Por donde todos los botones, que así lo apunta la sesión que se graba
      pulsados.toque('boton/masterReset');
      return;
    }

    // Keyboard: reset audio module + UI knobs
    if (type === 'keyboard') {
      const kbDefaults = defaults.keyboard;
      if (typeof ui.deserialize === 'function') ui.deserialize(kbDefaults);
      const side = ui === app._keyboardModules?.upper ? 'upper' : 'lower';
      app._resetKeyboardKnobs(side);
      return;
    }

    // PVC: reset audio module + UI knob
    if (type === 'pitchToVoltageConverter') {
      const pvcDefaults = defaults.pitchToVoltageConverter;
      if (typeof ui.deserialize === 'function') ui.deserialize(pvcDefaults);
      if (app._pvcKnobs.range) {
        app._pvcKnobs.range.resetToDefault();
      }
      return;
    }

    if (typeof ui.deserialize !== 'function') return;
    
    switch (type) {
      case 'oscillator':
        ui.deserialize(defaults.oscillator);
        break;
      case 'noise':
        ui.deserialize(defaults.noise);
        break;
      case 'randomVoltage':
        ui.deserialize(defaults.randomVoltage);
        break;
      case 'envelopeShaper':
        ui.deserialize(defaults.envelopeShaper);
        break;
      case 'filter':
        ui.deserialize(defaults.filters);
        break;
      case 'reverberation':
      case 'echo':
      case 'ringModulator':
      case 'voltmeter':
      case 'invertorBuffer':
        ui.deserialize(FABRICA[type]);
        break;
      case 'slewLimiter':
        ui.deserialize(defaults.slewLimiter);
        break;
      case 'envelopeFollower':
        ui.deserialize(defaults.envelopeFollower);
        break;
      case 'inputAmplifiers':
        ui.deserialize(defaults.inputAmplifiers);
        break;
      case 'octaveFilterBank':
        ui.deserialize(defaults.octaveFilterBank);
        break;
      case 'treatmentSend':
        ui.deserialize(defaults.treatmentSend);
        break;
      case 'treatmentReturn':
        ui.deserialize(defaults.treatmentReturn);
        break;
      case 'oscilloscope':
        ui.deserialize(defaults.oscilloscope);
        break;
      case 'frequencyMeter':
        ui.deserialize(defaults.frequencyMeter);
        break;
      case 'outputChannels':
        ui.deserialize(defaults.outputChannels);
        break;
      case 'outputChannel': {
        // Canal individual: construir defaults de un solo canal
        const singleChDefaults = defaults.outputChannels.channels[0];
        ui.deserialize(singleChDefaults);
        break;
      }
      case 'matrixAudio':
        ui.deserialize({ connections: [] });
        break;
      case 'matrixControl':
        ui.deserialize({ connections: [] });
        break;
    }
  }


// ─── resetToDefaults ──────────────────────────────────────────────────────────

export async function resetToDefaults(app) {
    log.info(' Resetting to defaults...');
    
    const poner = () => {
      // Deshabilitar tracking de cambios durante el reset
      sessionManager.applyingPatch(true);
      try {
        ponerDeFabrica(app);
      } finally {
        // Rehabilitar tracking de cambios, aunque un módulo falle
        sessionManager.applyingPatch(false);
      }

      // Forzar actualización síncrona de dormancy (misma razón que en _applyPatch)
      app.dormancyManager?.flushPendingUpdate();
      // Para la sesión que se graba es un patch más; y la que se reproduce ya no es la suya
      document.dispatchEvent(new CustomEvent('synth:patchPuesto'));
    };
    if (app.engine?.conElSonidoBajado) await app.engine.conElSonidoBajado(poner);
    else poner();
    
    // Limpiar estado guardado (no preguntar al reiniciar si no hay cambios)
    sessionManager.clearLastState();
    
    // Limpiar memoria de posiciones PiP (se reabrirán en posición default)
    clearRememberedPipConfigs();
    
    // Limpiar historial de undo (nuevo punto de partida)
    undoRedoManager.clear();
    
    // Mostrar toast de confirmación
    showToast(t('toast.reset'));
    
    log.info(' Reset to defaults complete');
  }

function ponerDeFabrica(app) {
    // Leer valores por defecto de los configs (fuente única de verdad)
    const defaults = app._defaultValues;
    
    // Resetear osciladores
    if (app._oscillatorUIs) {
      for (const ui of Object.values(app._oscillatorUIs)) {
        if (ui && typeof ui.deserialize === 'function') {
          ui.deserialize(defaults.oscillator);
        }
      }
    }
    
    // Resetear generadores de ruido
    if (app._noiseUIs) {
      for (const ui of Object.values(app._noiseUIs)) {
        if (ui && typeof ui.deserialize === 'function') {
          ui.deserialize(defaults.noise);
        }
      }
    }
    
    // Resetear Random Voltage
    if (app._randomVoltageUIs) {
      for (const ui of Object.values(app._randomVoltageUIs)) {
        if (ui && typeof ui.deserialize === 'function') {
          ui.deserialize(defaults.randomVoltage);
        }
      }
    }

    // Resetear Envelope Shapers
    if (app._envelopeShaperUIs) {
      for (const ui of Object.values(app._envelopeShaperUIs)) {
        if (ui && typeof ui.deserialize === 'function') {
          ui.deserialize(defaults.envelopeShaper);
        }
      }
    }

    // Resetear filtros Panel 1
    if (app._panel1FilterUIs) {
      for (const ui of Object.values(app._panel1FilterUIs)) {
        if (ui && typeof ui.deserialize === 'function') {
          ui.deserialize(defaults.filters);
        }
      }
    }

    // Resetear Reverberation
    if (app._panel1ReverbUI) {
      app._panel1ReverbUI.deserialize(FABRICA.reverberation);
    }

    // Resetear Echo A.D.L.
    if (app._panel1EchoUI) {
      app._panel1EchoUI.deserialize(FABRICA.echo);
    }

    // Resetear Ring Modulators
    if (app._panel1RingModUIs) {
      for (const ui of Object.values(app._panel1RingModUIs)) {
        if (ui && typeof ui.deserialize === 'function') {
          ui.deserialize(FABRICA.ringModulator);
        }
      }
    }

    // Resetear Keyboards
    if (app._keyboardModules) {
      for (const [side, mod] of Object.entries(app._keyboardModules)) {
        if (mod && typeof mod.deserialize === 'function') {
          mod.deserialize(defaults.keyboard);
        }
        app._resetKeyboardKnobs(side);
      }
    }

    // Resetear envíos y retornos externos
    for (const ui of Object.values(app._treatmentSendUIs || {})) {
      ui.deserialize(defaults.treatmentSend);
    }
    for (const ui of Object.values(app._treatmentReturnUIs || {})) {
      ui.deserialize(defaults.treatmentReturn);
    }

    // Resetear el frecuencímetro
    app._frequencyMeterUI?.deserialize(defaults.frequencyMeter);

    // Resetear slew limiters y envelope followers
    for (const ui of Object.values(app._slewLimiterUIs || {})) {
      ui.deserialize(defaults.slewLimiter);
    }
    for (const ui of Object.values(app._envelopeFollowerUIs || {})) {
      ui.deserialize(defaults.envelopeFollower);
    }

    // Resetear el Invertor/Buffer
    app._invertorBufferUI?.deserialize(FABRICA.invertorBuffer);

    // Resetear PVC
    if (app._pvcModule && typeof app._pvcModule.deserialize === 'function') {
      app._pvcModule.deserialize(defaults.pitchToVoltageConverter);
      if (app._pvcKnobs.range) {
        app._pvcKnobs.range.resetToDefault();
      }
    }
    
    // Resetear Input Amplifiers
    if (app._inputAmplifierUIs) {
      for (const ui of Object.values(app._inputAmplifierUIs)) {
        if (ui && typeof ui.deserialize === 'function') {
          ui.deserialize(defaults.inputAmplifiers);
        }
      }
    }
    
    // Resetear el banco de filtros de octava
    app._octaveFilterBankUI?.deserialize(defaults.octaveFilterBank);

    // Resetear Output Faders / Output Channels
    if (app._outputFadersModule && typeof app._outputFadersModule.deserialize === 'function') {
      app._outputFadersModule.deserialize(defaults.outputChannels);
    }
    
    // Limpiar matrices de conexiones
    if (app.largeMatrixAudio && typeof app.largeMatrixAudio.deserialize === 'function') {
      app.largeMatrixAudio.deserialize({ connections: [] });
    }
    
    if (app.largeMatrixControl && typeof app.largeMatrixControl.deserialize === 'function') {
      app.largeMatrixControl.deserialize({ connections: [] });
    }
    
    app._oscilloscopeUI?.deserialize(defaults.oscilloscope);

    // Resetear voltímetros a modo Signal (por defecto)
    if (app._panel4Data?.voltmeters) {
      for (const vm of Object.values(app._panel4Data.voltmeters)) {
        vm.deserialize(FABRICA.voltmeter);
      }
    }
    
    // Resetear joysticks a posición central y rango por defecto
    if (app._joystickModules) {
      for (const [side, module] of Object.entries(app._joystickModules)) {
        const sideConfig = joystickConfig[side];
        const defaultRangeX = sideConfig?.knobs?.rangeX?.initial ?? 5;
        const defaultRangeY = sideConfig?.knobs?.rangeY?.initial ?? 5;
        const wasAtOrigin = module.getX() === 0 && module.getY() === 0;
        module.setPosition(0, 0);
        module.setRangeX(defaultRangeX);
        module.setRangeY(defaultRangeY);
        // Actualizar knobs de la UI
        const knobs = app._joystickKnobs?.[side];
        if (knobs) {
          if (knobs.rangeX?.knobInstance) knobs.rangeX.knobInstance.setValue(defaultRangeX / 10);
          if (knobs.rangeY?.knobInstance) knobs.rangeY.knobInstance.setValue(defaultRangeY / 10);
        }
        // Actualizar handle visual del pad (flash solo si posición cambió)
        const joystickKey = `joystick-${side}`;
        const padEl = app._joystickUIs?.[joystickKey]?.padEl;
        if (padEl?._joystickUpdateHandle) {
          padEl._joystickUpdateHandle(0, 0);
          if (!wasAtOrigin) flashGlow(padEl);
        }
      }
    }
    
    // Resetear secuenciador digital
    if (app._sequencerModule) {
      const seqKnobs = sequencerModuleConfig.knobs;
      for (const [name, cfg] of Object.entries(seqKnobs)) {
        if (name === 'clockRate') {
          app._sequencerModule.setClockRate(cfg.initial);
        } else {
          app._sequencerModule.setKnob(name, cfg.initial);
        }
        const knobInstance = app._sequencerKnobs[name];
        if (knobInstance) {
          const min = cfg.min ?? 0;
          const max = cfg.max ?? 10;
          knobInstance.setValue((cfg.initial - min) / (max - min));
        }
      }
      const seqSwitches = sequencerModuleConfig.switches;
      for (const [name, cfg] of Object.entries(seqSwitches)) {
        app._sequencerModule.setSwitch(name, cfg.initial);
        app._sequencerSwitchUIs?.[name]?.setState(cfg.initial);
      }
      app._sequencerModule.pressButton('masterReset');
      // Solo al reiniciarlo todo, que pide confirmación: reiniciar el módulo o el
      // panel no borra lo grabado
      app._sequencerModule.setMemoria('');
      // Parado y en 0 desde ya: lo que tarde el worklet en decirlo, la sesión que se graba lo apuntaría en marcha
      app._sequencerModule.ponerMarcha();
    }
  }

