/**
 * Serialización y restauración del estado del sintetizador.
 *
 * Extraído de app.js (R7) para aislar la lógica de patch:
 *   - serializeCurrentState(app)         → objeto de estado
 *   - applyPatch(patchData, app, deps)    → restaura módulos
 *
 * El parámetro `app` es la instancia de App (o cualquier objeto con las
 * mismas propiedades). El parámetro opcional `deps` permite inyectar
 * dependencias en tests: { sessionManager, flashGlow }.
 *
 * @module stateSerializer
 */

import { createLogger } from './utils/logger.js';
import { sessionManager as defaultSessionManager } from './state/sessionManager.js';
import { migratePatch } from './state/migrations.js';
import { FORMAT_VERSION } from './state/schema.js';
import { flashGlow as defaultFlashGlow } from './ui/glowManager.js';
import { alMomento } from './utils/deGolpe.js';
import { dejarDeCalentar } from './utils/calentar.js';
import { keyboardConfig, pitchToVoltageConverterConfig, sequencerConfig } from './configs/index.js';

const log = createLogger('StateSerializer');

// ─────────────────────────────────────────────────────────────────────────────
// serializeCurrentState
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Serializa el estado actual del sintetizador a un objeto de patch.
 * @param {object} app - Instancia de App
 * @param {{ grabacion?: boolean }} [opciones] - sin la grabación del secuenciador,
 *   para el historial de deshacer: no es un gesto, y deshacer no ha de tocarla
 * @returns {{ modules: object }} Estado serializado
 */
export function serializeCurrentState(app, { grabacion = true } = {}) {
  const state = {
    formatVersion: FORMAT_VERSION,
    modules: {}
  };

  // Serializar osciladores
  if (app._oscillatorUIs) {
    state.modules.oscillators = {};
    for (const [id, ui] of Object.entries(app._oscillatorUIs)) {
      if (ui && typeof ui.serialize === 'function') {
        state.modules.oscillators[id] = ui.serialize();
      }
    }
  }

  // Serializar generadores de ruido
  if (app._noiseUIs) {
    state.modules.noise = {};
    for (const [id, ui] of Object.entries(app._noiseUIs)) {
      if (ui && typeof ui.serialize === 'function') {
        state.modules.noise[id] = ui.serialize();
      }
    }
  }

  // Serializar Random Voltage
  if (app._randomVoltageUIs) {
    state.modules.randomVoltage = {};
    for (const [id, ui] of Object.entries(app._randomVoltageUIs)) {
      if (ui && typeof ui.serialize === 'function') {
        state.modules.randomVoltage[id] = ui.serialize();
      }
    }
  }

  // Serializar Envelope Shapers
  if (app._envelopeShaperUIs) {
    state.modules.envelopeShaper = {};
    for (const [id, ui] of Object.entries(app._envelopeShaperUIs)) {
      if (ui && typeof ui.serialize === 'function') {
        state.modules.envelopeShaper[id] = ui.serialize();
      }
    }
  }

  // Serializar filtros del Panel 1
  if (app._panel1FilterUIs) {
    state.modules.filters = {};
    for (const [id, ui] of Object.entries(app._panel1FilterUIs)) {
      if (ui && typeof ui.serialize === 'function') {
        state.modules.filters[id.replace(/-module$/, '')] = ui.serialize();
      }
    }
  }

  // Serializar Reverberation
  if (app._panel1ReverbUI) {
    state.modules.reverberation = app._panel1ReverbUI.serialize();
  }

  // Serializar Echo A.D.L.
  if (app._panel1EchoUI) {
    state.modules.echo = app._panel1EchoUI.serialize();
  }

  // Serializar Ring Modulators
  if (app._panel1RingModUIs) {
    state.modules.ringModulators = {};
    for (const [id, ui] of Object.entries(app._panel1RingModUIs)) {
      if (ui && typeof ui.serialize === 'function') {
        state.modules.ringModulators[id] = ui.serialize();
      }
    }
  }

  // Serializar Keyboards
  if (app._keyboardModules) {
    state.modules.keyboards = {};
    for (const [side, mod] of Object.entries(app._keyboardModules)) {
      if (mod && typeof mod.serialize === 'function') {
        state.modules.keyboards[side] = mod.serialize();
      }
    }
  }

  // Serializar envíos y retornos externos (panel 2)
  if (app._treatmentSendUIs && Object.keys(app._treatmentSendUIs).length > 0) {
    state.modules.treatmentSends = {};
    for (const [id, ui] of Object.entries(app._treatmentSendUIs)) {
      state.modules.treatmentSends[id] = ui.serialize();
    }
  }
  if (app._treatmentReturnUIs && Object.keys(app._treatmentReturnUIs).length > 0) {
    state.modules.treatmentReturns = {};
    for (const [id, ui] of Object.entries(app._treatmentReturnUIs)) {
      state.modules.treatmentReturns[id] = ui.serialize();
    }
  }

  // Serializar el frecuencímetro (panel 2)
  if (app._frequencyMeterUI) {
    state.modules.frequencyMeter = app._frequencyMeterUI.serialize();
  }

  // Serializar el Invertor/Buffer (panel 4)
  if (app._invertorBufferUI) {
    state.modules.invertorBuffer = app._invertorBufferUI.serialize();
  }

  // Serializar slew limiters y envelope followers (panel 4)
  if (app._slewLimiterUIs && Object.keys(app._slewLimiterUIs).length > 0) {
    state.modules.slewLimiters = {};
    for (const [id, ui] of Object.entries(app._slewLimiterUIs)) {
      state.modules.slewLimiters[id] = ui.serialize();
    }
  }
  if (app._envelopeFollowerUIs && Object.keys(app._envelopeFollowerUIs).length > 0) {
    state.modules.envelopeFollowers = {};
    for (const [id, ui] of Object.entries(app._envelopeFollowerUIs)) {
      state.modules.envelopeFollowers[id] = ui.serialize();
    }
  }

  // Serializar PVC
  if (app._pvcModule && typeof app._pvcModule.serialize === 'function') {
    state.modules.pitchToVoltageConverter = app._pvcModule.serialize();
  }

  // Serializar Output Faders
  if (app._outputFadersModule && typeof app._outputFadersModule.serialize === 'function') {
    state.modules.outputFaders = app._outputFadersModule.serialize();
  }

  // Serializar Input Amplifiers
  if (app._inputAmplifierUIs) {
    state.modules.inputAmplifiers = {};
    for (const [id, ui] of Object.entries(app._inputAmplifierUIs)) {
      if (ui && typeof ui.serialize === 'function') {
        state.modules.inputAmplifiers[id] = ui.serialize();
      }
    }
  }

  // Serializar el banco de filtros de octava (panel 2)
  if (app._octaveFilterBankUI) {
    state.modules.octaveFilterBank = app._octaveFilterBankUI.serialize();
  }

  // Serializar matriz de conexiones de audio
  if (app.largeMatrixAudio && typeof app.largeMatrixAudio.serialize === 'function') {
    state.modules.matrixAudio = app.largeMatrixAudio.serialize();
  }

  // Serializar matriz de conexiones de control
  if (app.largeMatrixControl && typeof app.largeMatrixControl.serialize === 'function') {
    state.modules.matrixControl = app.largeMatrixControl.serialize();
  }

  // Serializar estado de joysticks (posición + rangos)
  if (app._joystickModules) {
    state.modules.joysticks = {};
    for (const [side, module] of Object.entries(app._joystickModules)) {
      state.modules.joysticks[side] = {
        x: module.getX(),
        y: module.getY(),
        rangeX: module.getRangeX(),
        rangeY: module.getRangeY()
      };
    }
  }

  // Serializar secuenciador digital (knobs + switches + lo grabado)
  if (app._sequencerModule) {
    state.modules.sequencer = {
      values:   { ...app._sequencerModule.values },
      switches: { ...app._sequencerModule.switches }
    };
    if (grabacion) state.modules.sequencer.memoria = app._sequencerModule.getMemoria();
  }

  if (app._oscilloscopeUI) {
    state.modules.oscilloscope = app._oscilloscopeUI.serialize();
  }

  // Serializar voltímetros (modo signal/control)
  if (app._panel4Data?.voltmeters) {
    state.modules.voltmeters = {};
    for (const [id, vm] of Object.entries(app._panel4Data.voltmeters)) {
      state.modules.voltmeters[id] = vm.serialize();
    }
  }

  return state;
}

// ─────────────────────────────────────────────────────────────────────────────
// applyPatch
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Aplica un patch cargado al sintetizador.
 * @param {object|null} patchData - Datos del patch a aplicar
 * @param {object} app - Instancia de App
 * @param {{ sessionManager?, flashGlow?, soloDiferencias?: boolean, abrir?: boolean, alPrincipio?: Function,
 *   alPonerlo?: Function }} [deps] -
 *   Dependencias inyectables (tests), si se dejan en paz los pines que no cambian, si es alguien que abre un sonido, y cómo
 *   vuelve a empezar (core/engine.js, conElSonidoBajado). `alPonerlo`, lo que se repone además y no va en el patch: antes de
 *   contar que está puesto
 */
export async function applyPatch(patchData, app, deps = {}) {
  const sm         = deps.sessionManager ?? defaultSessionManager;
  const doFlashGlow = deps.flashGlow    ?? defaultFlashGlow;

  log.info('applyPatch called with:', patchData);

  if (!patchData || !patchData.modules) {
    log.warn('Invalid patch data - missing modules');
    return;
  }

  dejarDeCalentar();

  // Asegurar que el worklet esté listo antes de aplicar el patch
  if (app.engine?.dspEnabled) {
    await app.ensureAudio?.();
  }

  log.info('Modules to restore:', Object.keys(patchData.modules));

  const soloDiferencias = deps.soloDiferencias === true;
  const restaurar = () => {
    // Deshabilitar tracking de cambios durante la aplicación del patch. Aunque un
    // módulo falle hay que rehabilitarlo, o se acaba el autoguardado
    sm.applyingPatch(true);
    try {
      restaurarModulos(patchData.modules, app, doFlashGlow, { soloDiferencias });
    } finally {
      sm.applyingPatch(false);
    }

    // Forzar actualización síncrona de dormancy para que los módulos se
    // resincronicen inmediatamente (fix: noise level no se restauraba porque
    // setLevel() durante dormancy salta el AudioParam y el wake-up dependía
    // de un requestAnimationFrame que podía deduplicarse o retrasarse)
    app.dormancyManager?.flushPendingUpdate();
    deps.alPonerlo?.();
    // Con todo ya en su sitio: la grabadora de sesiones lo apunta como un patch, y no mando a mando
    if (!soloDiferencias) globalThis.document?.dispatchEvent?.(new CustomEvent('synth:patchPuesto'));
  };

  // Deshacer un gesto, o un paso de un tutorial, no corta el sonido: solo toca lo que cambia, y al momento
  if (soloDiferencias || !app.engine?.conElSonidoBajado) alMomento(restaurar);
  else await app.engine.conElSonidoBajado(restaurar, { abrir: deps.abrir === true, alPrincipio: deps.alPrincipio });

  log.info('Patch applied successfully');
}

/** Módulos que son una colección: { id: estado } */
const COLECCIONES = new Set([
  'oscillators', 'noise', 'randomVoltage', 'envelopeShaper', 'filters', 'ringModulators', 'keyboards',
  'treatmentSends', 'treatmentReturns', 'slewLimiters', 'envelopeFollowers', 'inputAmplifiers',
  'joysticks', 'voltmeters'
]);

/**
 * Un patch de antes de que existiera un módulo no dice nada de él, y al cargarlo
 * se quedaba como lo hubiera dejado el patch anterior. Lo que falta, de fábrica. Y
 * lo que está, al formato de ahora: es la puerta por la que entra todo lo guardado.
 * @param {object} original - No se modifica
 * @param {{ modules: object }} fabrica - Estado serializado recién abierto
 * @returns {object} El patch con todos los módulos
 */
export function completarConFabrica(original, fabrica) {
  if (!original?.modules) return original;
  const { patch } = migratePatch(original);
  if (!fabrica?.modules) return patch;
  const modules = { ...patch.modules };
  for (const [nombre, estado] of Object.entries(fabrica.modules)) {
    if (modules[nombre] === undefined || modules[nombre] === null) modules[nombre] = estado;
    else if (COLECCIONES.has(nombre)) modules[nombre] = { ...estado, ...modules[nombre] };
  }
  return { ...patch, modules };
}

/** Pone cada módulo como diga `modules`; lo que no venga se queda como está. */
function restaurarModulos(modules, app, doFlashGlow, opcionesMatriz) {

  // Restaurar osciladores
  if (modules.oscillators && app._oscillatorUIs) {
    for (const [id, data] of Object.entries(modules.oscillators)) {
      const ui = app._oscillatorUIs[id];
      if (ui && typeof ui.deserialize === 'function') {
        ui.deserialize(data);
      } else {
        log.warn(`Oscillator UI not found for ${id}`);
      }
    }
  }

  // Restaurar generadores de ruido
  if (modules.noise && app._noiseUIs) {
    for (const [id, data] of Object.entries(modules.noise)) {
      const ui = app._noiseUIs[id];
      if (ui && typeof ui.deserialize === 'function') {
        ui.deserialize(data);
      }
    }
  }

  // Restaurar Random Voltage
  if (modules.randomVoltage && app._randomVoltageUIs) {
    for (const [id, data] of Object.entries(modules.randomVoltage)) {
      const ui = app._randomVoltageUIs[id];
      if (ui && typeof ui.deserialize === 'function') {
        ui.deserialize(data);
      }
    }
  }

  // Restaurar Envelope Shapers
  if (modules.envelopeShaper && app._envelopeShaperUIs) {
    for (const [id, data] of Object.entries(modules.envelopeShaper)) {
      const ui = app._envelopeShaperUIs[id];
      if (ui && typeof ui.deserialize === 'function') {
        ui.deserialize(data);
      }
    }
  }

  // Restaurar filtros Panel 1
  if (modules.filters && app._panel1FilterUIs) {
    for (const [id, data] of Object.entries(modules.filters)) {
      const ui = app._panel1FilterUIs[`${id}-module`];
      if (ui && typeof ui.deserialize === 'function') {
        ui.deserialize(data);
      }
    }
  }

  // Restaurar Reverberation
  if (modules.reverberation && app._panel1ReverbUI) {
    app._panel1ReverbUI.deserialize(modules.reverberation);
  }

  // Restaurar Echo A.D.L.
  if (modules.echo && app._panel1EchoUI) {
    app._panel1EchoUI.deserialize(modules.echo);
  }

  // Restaurar Ring Modulators
  if (modules.ringModulators && app._panel1RingModUIs) {
    for (const [id, data] of Object.entries(modules.ringModulators)) {
      const ui = app._panel1RingModUIs[id];
      if (ui && typeof ui.deserialize === 'function') {
        ui.deserialize(data);
      }
    }
  }

  // Restaurar Keyboards
  if (modules.keyboards && app._keyboardModules) {
    for (const [side, data] of Object.entries(modules.keyboards)) {
      const mod = app._keyboardModules[side];
      if (mod && typeof mod.deserialize === 'function') {
        mod.deserialize(data);
      }
      // Actualizar knobs de la UI
      const knobRefs = app._keyboardKnobs?.[side];
      if (knobRefs && data) {
        const kbKnobs = keyboardConfig.knobs;
        if (data.pitchSpread !== undefined && knobRefs.pitchSpread) {
          knobRefs.pitchSpread.setValue(data.pitchSpread / (kbKnobs.pitchSpread.max ?? 10));
        }
        if (data.velocityLevel !== undefined && knobRefs.velocityLevel) {
          const vl = kbKnobs.velocityLevel;
          knobRefs.velocityLevel.setValue((data.velocityLevel - (vl.min ?? -5)) / ((vl.max ?? 5) - (vl.min ?? -5)));
        }
        if (data.gateLevel !== undefined && knobRefs.gateLevel) {
          const gl = kbKnobs.gateLevel;
          knobRefs.gateLevel.setValue((data.gateLevel - (gl.min ?? -5)) / ((gl.max ?? 5) - (gl.min ?? -5)));
        }
        if (data.retrigger !== undefined && knobRefs.retrigger) {
          knobRefs.retrigger.setState(data.retrigger === 1 ? 'a' : 'b');
        }
      }
    }
  }

  // Restaurar envíos y retornos externos
  if (modules.treatmentSends && app._treatmentSendUIs) {
    for (const [id, data] of Object.entries(modules.treatmentSends)) {
      app._treatmentSendUIs[id]?.deserialize(data);
    }
  }
  if (modules.treatmentReturns && app._treatmentReturnUIs) {
    for (const [id, data] of Object.entries(modules.treatmentReturns)) {
      app._treatmentReturnUIs[id]?.deserialize(data);
    }
  }

  // Restaurar el frecuencímetro
  if (modules.frequencyMeter && app._frequencyMeterUI) {
    app._frequencyMeterUI.deserialize(modules.frequencyMeter);
  }

  // Restaurar el Invertor/Buffer
  if (modules.invertorBuffer && app._invertorBufferUI) {
    app._invertorBufferUI.deserialize(modules.invertorBuffer);
  }

  // Restaurar slew limiters y envelope followers
  if (modules.slewLimiters && app._slewLimiterUIs) {
    for (const [id, data] of Object.entries(modules.slewLimiters)) {
      app._slewLimiterUIs[id]?.deserialize(data);
    }
  }
  if (modules.envelopeFollowers && app._envelopeFollowerUIs) {
    for (const [id, data] of Object.entries(modules.envelopeFollowers)) {
      app._envelopeFollowerUIs[id]?.deserialize(data);
    }
  }

  // Restaurar PVC
  if (modules.pitchToVoltageConverter && app._pvcModule) {
    app._pvcModule.deserialize(modules.pitchToVoltageConverter);
    const pvcData = modules.pitchToVoltageConverter;
    if (pvcData.range !== undefined && app._pvcKnobs?.range) {
      const rCfg = pitchToVoltageConverterConfig.knobs?.range || {};
      const rMin = rCfg.min ?? 0;
      const rMax = rCfg.max ?? 10;
      app._pvcKnobs.range.setValue((pvcData.range - rMin) / (rMax - rMin));
    }
  }

  // Restaurar Output Faders
  if (modules.outputFaders && app._outputFadersModule && typeof app._outputFadersModule.deserialize === 'function') {
    app._outputFadersModule.deserialize(modules.outputFaders);
  }

  // Restaurar Input Amplifiers
  if (modules.inputAmplifiers && app._inputAmplifierUIs) {
    for (const [id, data] of Object.entries(modules.inputAmplifiers)) {
      const ui = app._inputAmplifierUIs[id];
      if (ui && typeof ui.deserialize === 'function') {
        ui.deserialize(data);
      }
    }
  }

  // Restaurar el banco de filtros de octava
  if (modules.octaveFilterBank && app._octaveFilterBankUI) {
    app._octaveFilterBankUI.deserialize(modules.octaveFilterBank);
  }

  // Restaurar matriz de conexiones de audio
  if (modules.matrixAudio && app.largeMatrixAudio && typeof app.largeMatrixAudio.deserialize === 'function') {
    app.largeMatrixAudio.deserialize(modules.matrixAudio, opcionesMatriz);
  }

  // Restaurar matriz de conexiones de control
  if (modules.matrixControl && app.largeMatrixControl && typeof app.largeMatrixControl.deserialize === 'function') {
    app.largeMatrixControl.deserialize(modules.matrixControl, opcionesMatriz);
  }

  if (modules.oscilloscope && app._oscilloscopeUI) {
    app._oscilloscopeUI.deserialize(modules.oscilloscope);
  }

  // Restaurar voltímetros (modo signal/control)
  if (modules.voltmeters && app._panel4Data?.voltmeters) {
    for (const [id, data] of Object.entries(modules.voltmeters)) {
      const vm = app._panel4Data.voltmeters[id];
      if (vm) vm.deserialize(data);
    }
  }

  // Restaurar estado de joysticks
  if (modules.joysticks && app._joystickModules) {
    for (const [side, data] of Object.entries(modules.joysticks)) {
      const module = app._joystickModules[side];
      if (module && data) {
        // Aplicar rangos primero (para que estén listos cuando se aplique posición)
        if (data.rangeX !== undefined) module.setRangeX(data.rangeX);
        if (data.rangeY !== undefined) module.setRangeY(data.rangeY);
        // Aplicar posición
        if (data.x !== undefined && data.y !== undefined) {
          module.setPosition(data.x, data.y);
        }
        // Actualizar handle visual del pad (flash solo si posición cambió)
        const joystickUI = Object.values(app._joystickUIs || {}).find(ui => ui.module === module);
        if (joystickUI?.padEl?._joystickUpdateHandle) {
          joystickUI.padEl._joystickUpdateHandle(module.getX(), module.getY());
          if (data.x !== undefined || data.y !== undefined) doFlashGlow(joystickUI.padEl);
        }
        // Actualizar knobs de la UI
        const knobs = app._joystickKnobs?.[side];
        if (knobs) {
          if (data.rangeX !== undefined && knobs.rangeX?.knobInstance) {
            knobs.rangeX.knobInstance.setValue(data.rangeX / 10);
          }
          if (data.rangeY !== undefined && knobs.rangeY?.knobInstance) {
            knobs.rangeY.knobInstance.setValue(data.rangeY / 10);
          }
        }
      }
    }
  }

  // Restaurar secuenciador digital
  if (modules.sequencer && app._sequencerModule) {
    const seqData = modules.sequencer;
    // Restaurar switches
    if (seqData.switches) {
      for (const [name, value] of Object.entries(seqData.switches)) {
        app._sequencerModule.setSwitch(name, value);
        app._sequencerSwitchUIs?.[name]?.setState(value);
      }
    }
    // Restaurar knobs (valores normalizados)
    if (seqData.values) {
      for (const [name, dial] of Object.entries(seqData.values)) {
        if (name === 'clockRate') {
          app._sequencerModule.setClockRate(dial);
        } else {
          app._sequencerModule.setKnob(name, dial);
        }
        // Actualizar knob UI
        const knobInstance = app._sequencerKnobs?.[name];
        if (knobInstance) {
          // Las llaves van de -5 a +5; lo demás, de 0 a 10
          const { min = 0, max = 10 } = sequencerConfig.knobs[name] ?? {};
          knobInstance.setValue((dial - min) / (max - min));
        }
      }
    }
    // Lo grabado. Si no viene (patches de antes, y deshacer), se queda lo que haya
    if (seqData.memoria !== undefined && !app._sequencerModule.setMemoria(seqData.memoria)) {
      log.error('La grabación del secuenciador del patch no se entiende: se deja la que había');
    }
  }
}
