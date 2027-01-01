/**
 * Ensambladores de paneles del sintetizador (R7).
 *
 * Extraído de app.js — contiene buildPanel1() y buildPanel2().
 * Cada función recibe el objeto app y popula las referencias de módulos
 * y la estructura DOM del panel.
 *
 * @module panelAssembler
 */

import panel1Blueprint from './panelBlueprints/panel1.blueprint.js';
import panel2Blueprint from './panelBlueprints/panel2.blueprint.js';

import {
  filterConfig,
  inputAmplifierConfig,
  reverberationConfig,
  echoConfig,
  ringModulatorConfig,
  envelopeShaperConfig,
  octaveFilterBankConfig
} from './configs/index.js';

import { SynthiFilterModule }           from './modules/synthiFilter.js';
import { SpringReverbModule }           from './modules/springReverb.js';
import { EchoADLModule }                from './modules/echoADL.js';
import { RingModulatorModule }          from './modules/ringModulator.js';
import { EnvelopeShaperModule }         from './modules/envelopeShaper.js';
import { InputAmplifierModule }         from './modules/inputAmplifier.js';
import { OctaveFilterBankModule }      from './modules/octaveFilterBank.js';
import { OscilloscopeModule }           from './modules/oscilloscope.js';
import { TreatmentSendModule, TreatmentReturnModule } from './modules/treatment.js';
import { FrequencyMeterModule }         from './modules/frequencyMeter.js';

import { Panel1FilterUI }               from './ui/panel1Filter.js';
import {
  dibujoDePasoBajo, dibujoDePasoBajoReal, cifrasDelCorteReal, textoDelCorteReal, dibujoDeEnvolvente, dibujoDeOctavas
} from './ui/dibujosDeMandos.js';
import { Panel1ReverbUI }               from './ui/panel1Reverb.js';
import { Panel1EchoUI }                 from './ui/panel1Echo.js';
import { Panel1RingModUI }              from './ui/panel1RingMod.js';
import { InputAmplifierUI }             from './ui/inputAmplifierUI.js';
import { syncScopeLoad, cambiarColorPin } from './panelRouting.js';
import { createOscilloscopeUI }         from './ui/oscilloscopeUI.js';
import { FrequencyMeterDisplay }        from './ui/frequencyMeterDisplay.js';
import { ModuleFrame }                  from './ui/moduleFrame.js';
import { Toggle }                       from './ui/toggle.js';
import { Knob }                         from './ui/knob.js';
import { pinRechazado } from './ui/pinRechazado.js';
import { iniciarCabecerasMatrices }     from './ui/cabecerasMatriz.js';
import { t }                            from './i18n/index.js';
import { createKnob }                   from './ui/knobFactory.js';
import { applyBox, boxCss, requireBox, createControlsLayer, placeAtCenter } from './utils/panelBox.js';
import { faderVars, sequencerPlacement, placeInModule } from './utils/panel7Geometry.js';
import { createSlowMotionDialElements, SlowMotionDial } from './ui/slowMotionDial.js';

import {
  KNOB_YELLOW, KNOB_WHITE, KNOB_BLUE, KNOB_RED, KNOB_GREEN, KNOB_BLACK
} from './configs/knobColors.js';

import { envelopeShaperOSCSync }        from './osc/oscEnvelopeShaperSync.js';
import { inputAmplifierOSCSync }        from './osc/oscInputAmplifierSync.js';
import { reverbOSCSync }                from './osc/oscReverbSync.js';
import { echoOSCSync }                  from './osc/oscEchoSync.js';
import { ringModOSCSync }               from './osc/oscRingModSync.js';
import { treatmentOSCSync }             from './osc/oscTreatmentSync.js';
import { frequencyMeterOSCSync }        from './osc/oscFrequencyMeterSync.js';
import { filterOSCSync, filterBankOSCSync, voltmeterOSCSync, FILTROS, BANDAS } from './osc/oscMandosSync.js';
import { oscilloscopeOSCSync }          from './osc/oscOscilloscopeSync.js';
import { treatmentConfig, frequencyMeterConfig } from './configs/index.js';

import {
  getFrequencyMeterFunctionTooltipInfo, getFrequencyMeterRangeTooltipInfo,
  getFilterFrequencyTooltipInfo, getFilterResponseTooltipInfo, getFilterLevelTooltipInfo,
  getReverbMixTooltipInfo, getReverbLevelTooltipInfo, getRingModLevelTooltipInfo,
  getEchoDelayTooltipInfo, getEchoMixTooltipInfo, getEchoFeedbackTooltipInfo, getEchoLevelTooltipInfo,
  getEnvelopeShaperTimeTooltipInfo, getEnvelopeShaperSustainTooltipInfo,
  getEnvelopeShaperEnvLevelTooltipInfo, getEnvelopeShaperSignalLevelTooltipInfo,
  getEnvelopeShaperModeTooltipInfo,
  getOFBBandTooltipInfo, getTreatmentLevelTooltipInfo
} from './utils/tooltipUtils.js';
import { voltiosDeFrecuencia } from './utils/filtroD100.js';
import { gananciaDeLaDirecta } from './utils/reverbD100.js';

import panel3Blueprint from './panelBlueprints/panel3.blueprint.js';
import panel4Blueprint from './panelBlueprints/panel4.blueprint.js';
import panel5AudioBlueprint from './panelBlueprints/panel5.audio.blueprint.js';
import panel6ControlBlueprint from './panelBlueprints/panel6.control.blueprint.js';
import panel7Blueprint from './panelBlueprints/panel7.blueprint.js';

import { compilePanelBlueprintMappings } from './core/blueprintMapper.js';

import { JoystickModule }                from './modules/joystick.js';
import { KeyboardModule }                from './modules/keyboard.js';
import { NoiseModule }                   from './modules/noise.js';
import { RandomCVModule }                from './modules/randomCV.js';
import { OutputChannelsPanel }           from './modules/outputChannel.js';
import { SequencerModule }               from './modules/sequencerModule.js';
import { PitchToVoltageConverterModule } from './modules/pitchToVoltageConverter.js';
import { SlewLimiterModule }             from './modules/slewLimiter.js';
import { EnvelopeFollowerModule }        from './modules/envelopeFollower.js';
import { InvertorBufferModule, invertorGain, invertorOffset } from './modules/invertorBuffer.js';

import { SGME_Oscillator }               from './ui/sgmeOscillator.js';
import { NoiseGenerator }                from './ui/noiseGenerator.js';
import { RandomVoltage }                 from './ui/randomVoltage.js';
import { Voltmeter }                     from './ui/voltmeter.js';
import { RotarySwitch }                  from './ui/rotarySwitch.js';
import { VernierKnob, createVernierElements } from './ui/vernierKnob.js';
import { LargeMatrix }                   from './ui/largeMatrix.js';
import { getSharedTooltip }              from './ui/matrixTooltip.js';
import { SignalFlowHighlighter }         from './ui/signalFlowHighlighter.js';
import { keyboardShortcuts }             from './ui/keyboardShortcuts.js';
import {
  registerTooltipHideCallback, hideOtherTooltips, attachControlTooltip
} from './ui/tooltipManager.js';

import {
  joystickOSCSync
} from './osc/oscJoystickSync.js';
import { keyboardOSCSync }               from './osc/oscKeyboardSync.js';
import { noiseGeneratorOSCSync }         from './osc/oscNoiseGeneratorSync.js';
import { randomCVOSCSync }               from './osc/oscRandomCVSync.js';
import { sequencerOSCSync }              from './osc/oscSequencerSync.js';
import pvcOSCSync                        from './osc/oscPitchToVoltageConverterSync.js';
import { slewLimiterOSCSync }            from './osc/oscSlewLimiterSync.js';
import { envelopeFollowerOSCSync }       from './osc/oscEnvelopeFollowerSync.js';
import { invertorBufferOSCSync }         from './osc/oscInvertorBufferSync.js';

import {
  joystickConfig, keyboardConfig, noiseConfig, randomVoltageConfig,
  sequencerConfig as sequencerModuleConfig, pitchToVoltageConverterConfig,
  oscillatorConfig, slewLimiterConfig, envelopeFollowerConfig,
  invertorBufferConfig
} from './configs/index.js';

import { getOscillatorUIDefaults, resolveOscillatorUI, getNoiseUIDefaults, getRandomCVUIDefaults, resolveModuleUI } from './ui/layoutHelpers.js';

import {
  getNoiseColourTooltipInfo, getNoiseLevelTooltipInfo,
  getRandomCVMeanTooltipInfo, getRandomCVVarianceTooltipInfo,
  getRandomCVVoltageLevelTooltipInfo, getRandomCVKeyTooltipInfo,
  getKeyboardPitchSpreadTooltipInfo, getKeyboardVelocityTooltipInfo,
  getKeyboardGateTooltipInfo, getSequencerClockRateTooltipInfo,
  getSequencerVoltageLevelTooltipInfo, getSequencerKeyLevelTooltipInfo,
  getPVCRangeTooltipInfo, showVoltageTooltip, showAudioTooltip,
  getSlewRateTooltipInfo, getEnvelopeFollowerRangeTooltipInfo,
  getInvertorGainTooltipInfo, getInvertorOffsetTooltipInfo,
  formatGain, formatVoltage
} from './utils/tooltipUtils.js';

import { STORAGE_KEYS } from './utils/constants.js';
import { iluminar } from './ui/brilloMando.js';
import { aSuCapa, deSuCapa } from './utils/capaDeMando.js';
import { enConcierto } from './utils/modoConcierto.js';
import { registrarMando, mandaLaVista, esDedoDeLaVista, esperaDeApagado } from './utils/mandosAlTacto.js';
import { createToggleSwitchGraphic } from './ui/toggleSwitchGraphic.js';
import { flashGlow, seMueve } from './ui/glowManager.js';
import { pulsados, AQUI, OSC } from './core/pulsados.js';
import { conTeclas } from './ui/porTeclado.js';
import { alCambiarTecla } from './core/teclasDeAqui.js';
import { sessionManager } from './state/sessionManager.js';

// Mapa de color → valor hex (mismo que en app.js)
const COLOR_MAP = {
  blue: KNOB_BLUE,
  red: KNOB_RED,
  yellow: KNOB_YELLOW,
  white: KNOB_WHITE,
  green: KNOB_GREEN,
  black: KNOB_BLACK
};

// Oculta módulos marcados con visible:false en el blueprint
function applyModuleVisibility(element, blueprint, moduleKey) {
  const mod = blueprint.modules?.[moduleKey];
  if (mod && mod.visible === false) {
    element.style.visibility = 'hidden';
    element.style.pointerEvents = 'none';
  }
}

// ──────────────────────────────────────────────────
// buildPanel1
// ──────────────────────────────────────────────────

export function buildPanel1(app) {
    if (!app.panel1) return;

    const blueprint = panel1Blueprint;
    const toNum = (value, fallback = 0) => {
      const num = Number(value);
      return Number.isFinite(num) ? num : fallback;
    };

    // Visibilidad de marcos de módulos (desde blueprint)
    if (blueprint.showFrames === false) {
      app.panel1.element.classList.add('hide-frames');
    }

    // Contenedor del layout: ocupa el panel entero; cada módulo va en su caja
    // absoluta { x, y, w, h } en px del panel (utils/panelBox.js).
    const host = document.createElement('div');
    host.id = 'panel1Layout';
    host.className = 'panel1-layout';
    host.style.cssText = `
      position: absolute;
      top: 0;
      left: 0;
      width: 100%;
      height: 100%;
      box-sizing: border-box;
    `;
    app.panel1.appendElement(host);

    const layout = blueprint.layout;
    /** Caja de un módulo (rompe al cargar si falta) */
    const boxOf = (section, moduleId) =>
      requireBox(section?.modules?.[moduleId]?.box ?? section?.box, `panel 1 ${moduleId}`);
    /** Centros { x, y } de los mandos de un módulo, relativos a su caja */
    const centersOf = (section, moduleId) =>
      section?.modules?.[moduleId]?.centers ?? section?.centers ?? {};

    // ─────────────────────────────────────────────────────────────────────────
    // FILTROS FLP 1-4 + FHP 1-4
    // ─────────────────────────────────────────────────────────────────────────

    const filtersLayout = layout.filters;

    const filterBanks = [
      {
        ...filterConfig.lowPass,
        modulePrefix: 'filter-lp'
      },
      {
        ...filterConfig.highPass,
        modulePrefix: 'filter-hp'
      }
    ];
    const filterLevelTooltip = getFilterLevelTooltipInfo(filterConfig.circuito.salida.ganancia, filterConfig.levelLogBase);

    app._panel1FilterUIs = {};
    app._panel1FilterModules = {};

    for (const bank of filterBanks) {
      bank.ids.forEach((filterId, bankIndex) => {
        const moduleIndex = bankIndex + 1;
        const numeroOSC = FILTROS.indexOf(filterId);
        const filterModuleUI = blueprint.modules?.[filterId]?.ui || {};
        const filterModule = new SynthiFilterModule(app.engine, `${bank.modulePrefix}-${moduleIndex}`, {
          mode: bank.mode,
          index: moduleIndex,
          sourceKind: bank.sourceKind,
          initialValues: {
            frequency: filterConfig.knobs.frequency.initial,
            response: filterConfig.knobs.response.initial,
            level: filterConfig.knobs.level.initial
          }
        });
        // NO llamar engine.addModule() — start() se hace lazy en _handlePanel5AudioToggle
        // cuando el usuario conecta un pin (después del user gesture que activa AudioContext)
        app._panel1FilterModules[filterId] = filterModule;

        // Solo el paso bajo: el paso alto, cuando se dé por bueno este
        const getDibujo = bank.mode === 'lowpass' ? () => dibujoDePasoBajo(bank, {
          frecuencia: ui.knobs.frequency.getValue(),
          response: ui.knobs.response.getValue(),
          fs: app.engine?.audioCtx?.sampleRate
        }) : null;
        // Lo que hacen los cables con el corte: en los dos mandos lo enseña el dibujo, si lo hay; las cifras, solo en el suyo
        const cables = {
          mirilla: filterModule.mirilla,
          marca: () => voltiosDeFrecuencia(ui.knobs.frequency.getValue()),
          texto: (desde, hasta) => textoDelCorteReal(bank, desde, hasta),
          dibujo: getDibujo && ((desde, hasta) => dibujoDePasoBajoReal(bank, {
            desde, hasta, response: ui.knobs.response.getValue(), fs: app.engine?.audioCtx?.sampleRate
          }))
        };

        const ui = new Panel1FilterUI({
          id: `${filterId}-module`,
          knobSize: filterModuleUI.knobSize ?? filtersLayout.knobSize,
          knobInnerPct: filterModuleUI.knobInnerPct ?? filtersLayout.knobInnerPct,
          knobColors: filterModuleUI.knobColors ?? filtersLayout.knobColors,
          knobTypes: filterModuleUI.knobTypes ?? filtersLayout.knobTypes,
          centers: centersOf(filtersLayout, filterId),
          knobOptions: {
            frequency: {
              ...filterConfig.knobs.frequency,
              onChange: (value) => {
                filterModule.setFrequency(value);
                filterOSCSync.sendChange('frequency', value, numeroOSC);
              },
              getTooltipInfo: getFilterFrequencyTooltipInfo(bank),
              getDibujo,
              cables: { ...cables, cifras: (desde, hasta) => cifrasDelCorteReal(bank, desde, hasta) }
            },
            response: {
              ...filterConfig.knobs.response,
              onChange: (value) => {
                filterModule.setResponse(value);
                filterOSCSync.sendChange('response', value, numeroOSC);
              },
              getTooltipInfo: getFilterResponseTooltipInfo(bank),
              getDibujo,
              cables
            },
            level: {
              ...filterConfig.knobs.level,
              onChange: (value) => {
                filterModule.setLevel(value);
                filterOSCSync.sendChange('level', value, numeroOSC);
              },
              getTooltipInfo: filterLevelTooltip
            }
          }
        });

        const el = ui.createElement();
        applyBox(el, boxOf(filtersLayout, filterId));
        el.dataset.moduleName = `${bank.mode === 'lowpass' ? 'Low' : 'High'} Pass Filter ${moduleIndex}`;

        applyModuleVisibility(el, blueprint, filterId);
        host.appendChild(el);
        app._panel1FilterUIs[ui.id] = ui;
      });
    }

    // ─────────────────────────────────────────────────────────────────────────
    // ENVELOPE SHAPERS 1-3
    // ─────────────────────────────────────────────────────────────────────────

    const envLayout = layout.envelopeShapers;

    // Tooltips, compartidos por las 3 instancias
    const esSustainTooltip = getEnvelopeShaperSustainTooltipInfo();
    const esEnvLevelTooltip = getEnvelopeShaperEnvLevelTooltipInfo();
    const esSignalLevelTooltip = getEnvelopeShaperSignalLevelTooltipInfo(
      envelopeShaperConfig.circuito.vca.ganancia * envelopeShaperConfig.circuito.vca.trasElMando,
      envelopeShaperConfig.signalLevelCurve.logBase
    );
    const esModeTooltip = getEnvelopeShaperModeTooltipInfo(
      envelopeShaperConfig.knobs.mode.labels
    );

    const gates = {};
    pulsados.registrar('gate', {
      pulsar: (i, _, quien) => gates[i]?.pulsar(quien),
      soltar: (i) => gates[i]?.soltar()
    });
    for (let i = 1; i <= 3; i++) {
      const envId = `envelopeShaper${i}`;
      const envModuleUI = blueprint.modules?.[envId]?.ui || {};

      const esKnobs = {};
      const mandosDeEnvolvente = () => Object.fromEntries(Object.entries(esKnobs).map(([k, m]) => [k, m.getValue()]));

      // Definiciones de knobs del envelope shaper (orden horizontal)
      const esKnobDefs = [
        { key: 'mode',          label: 'Mode',       config: envelopeShaperConfig.knobs.mode,          tooltip: esModeTooltip,          type: 'selector' },
        { key: 'delay',         label: 'Delay',      config: envelopeShaperConfig.knobs.delay,         tooltip: getEnvelopeShaperTimeTooltipInfo('delay'), type: 'normal' },
        { key: 'attack',        label: 'Attack',     config: envelopeShaperConfig.knobs.attack,        tooltip: getEnvelopeShaperTimeTooltipInfo('attack'), type: 'normal' },
        { key: 'decay',         label: 'Decay',      config: envelopeShaperConfig.knobs.decay,         tooltip: getEnvelopeShaperTimeTooltipInfo('decay'), type: 'normal' },
        { key: 'sustain',       label: 'Sustain',    config: envelopeShaperConfig.knobs.sustain,       tooltip: esSustainTooltip,       type: 'normal' },
        { key: 'release',       label: 'Release',    config: envelopeShaperConfig.knobs.release,       tooltip: getEnvelopeShaperTimeTooltipInfo('release'), type: 'normal' },
        { key: 'envelopeLevel', label: 'Env. Level', config: envelopeShaperConfig.knobs.envelopeLevel, tooltip: esEnvLevelTooltip,      type: 'bipolar' },
        { key: 'signalLevel',   label: 'Sig. Level', config: envelopeShaperConfig.knobs.signalLevel,   tooltip: esSignalLevelTooltip,   type: 'normal' }
      ];

      // Crear módulo de audio
      const esModule = new EnvelopeShaperModule(app.engine, `envelope-shaper-${i}`);
      app._envelopeShaperModules.push(esModule);

      // Crear frame con la misma estructura del layout calibrado
      const frame = new ModuleFrame({
        id: `${envId}-module`,
        title: null,
        className: 'panel1-placeholder panel1-envelope'
      });
      const el = frame.createElement();
      // La caja hace de contenedor posicionado del LED y del gate
      applyBox(el, boxOf(envLayout, envId));

      // Mandos, gate y LED, cada uno por su centro en una capa que cubre la caja
      const envCenters = centersOf(envLayout, envId);
      const knobsContainer = createControlsLayer('panel1-controls');

      // Knobs funcionales (con Knob instance para interacción + audio)
      esKnobDefs.forEach((def, idx) => {
        const knobColor = envModuleUI.knobColors?.[idx] ?? envLayout.knobColors?.[idx] ?? '';
        const knobType = def.type;
        const knobSize = envModuleUI.knobSize ?? envLayout.knobSize;

        let svgSrc = 'assets/knobs/knob.svg';
        if (knobType === 'bipolar') svgSrc = 'assets/knobs/knob-0-center.svg';
        else if (knobType === 'selector') svgSrc = 'assets/knobs/knob-selector.svg';

        const centerColor = COLOR_MAP[knobColor] || '';

        // Selector: arco reducido (10→2 o'clock) con cuantización discreta
        const selectorOpts = knobType === 'selector' ? {
          minAngle: 300,
          maxAngle: 420,
          scaleMin: def.config.min ?? 0,
          scaleMax: def.config.max ?? 4,
          scaleDecimals: 0,
          steps: (def.config.max ?? 4) - (def.config.min ?? 0) + 1,
          stepLabels: def.config.labels,
          rotulos: envLayout.modeRotulos
        } : {};

        const knob = createKnob({
          showValue: false,
          centerColor,
          svgSrc,
          min: def.config.min ?? 0,
          max: def.config.max ?? 1,
          initial: def.config.initial ?? 0,
          pixelsForFullRange: def.config.pixelsForFullRange ?? 150,
          scaleMin: def.config.scaleMin ?? 0,
          scaleMax: def.config.scaleMax ?? 10,
          scaleDecimals: def.config.scaleDecimals ?? 1,
          ...selectorOpts,
          onChange: (value) => {
            app.ensureAudio();
            esModule[`set${def.key.charAt(0).toUpperCase() + def.key.slice(1)}`](value);
            if (!envelopeShaperOSCSync.shouldIgnoreOSC()) {
              envelopeShaperOSCSync.sendChange(i, def.key, value);
            }
          },
          getTooltipInfo: def.tooltip,
          tooltipLabel: def.label,
          getDibujo: knobType === 'selector' ? null : () => dibujoDeEnvolvente(mandosDeEnvolvente(), def.key),
          mirilla: esModule.mirilla
        });

        // Aplicar tamaño del blueprint
        if (typeof knobSize === 'number' && Number.isFinite(knobSize) && knobSize > 0) {
          knob.knobEl.style.width = `${knobSize}px`;
          knob.knobEl.style.height = `${knobSize}px`;
        }
        const inner = knob.knobEl.querySelector('.knob-inner');
        if (inner) {
          const pct = toNum(envModuleUI.knobInnerPct ?? envLayout.knobInnerPct, 78);
          inner.style.width = `${pct}%`;
          inner.style.height = `${pct}%`;
        }

        // Compensar rotación para knob bipolar
        if (knobType === 'bipolar') {
          knob.knobInstance._angleOffset = -150;
        }

        placeAtCenter(knob.wrapper, envCenters[def.key], toNum(knobSize, 65), `${envId} ${def.key}`);
        knobsContainer.appendChild(knob.wrapper);
        knob.wrapper.dataset.knob = def.key;
        esKnobs[def.key] = knob.knobInstance;
      });
      frame.appendToContent(knobsContainer);

      // LED piloto (encima, a la derecha de Delay). El borde va por fuera
      // (content-box), como siempre: el centro es el del LED entero.
      const ledSz = toNum(envModuleUI.ledSize ?? envLayout.ledSize, 10);
      const gateLed = document.createElement('div');
      gateLed.className = 'envelope-shaper__led';
      placeAtCenter(gateLed, envCenters.led, ledSz + 2, `${envId} led`);
      gateLed.style.width = `${ledSz}px`;
      gateLed.style.height = `${ledSz}px`;
      knobsContainer.appendChild(gateLed);

      // Botón de gate (abajo a la derecha del selector de modo)
      const gateSz = toNum(envModuleUI.gateSize ?? envLayout.gateSize, 16);
      const gateBtn = document.createElement('button');
      gateBtn.type = 'button';
      gateBtn.className = 'envelope-shaper__gate-btn';
      // Sin rótulo: en el panel, «GATE» está serigrafiado al lado del pulsador
      gateBtn.setAttribute('aria-label', `Envelope Shaper ${i}: Gate`);
      gateBtn.dataset.rotulo = 'Gate';
      gateBtn.dataset.pulsa = `gate/${i}`;
      placeAtCenter(gateBtn, envCenters.gate, gateSz, `${envId} gate`);

      gates[i] = {
        async pulsar(quien) {
          gateBtn.classList.add('envelope-shaper__gate-btn--active');
          // Solo un dedo de aquí puede arrancar el audio
          if (quien === AQUI) await app.ensureAudio();
          esModule.setGate(true);
          // Si se soltó mientras arrancaba
          if (!pulsados.esta(`gate/${i}`)) esModule.setGate(false);
        },
        soltar() {
          gateBtn.classList.remove('envelope-shaper__gate-btn--active');
          esModule.setGate(false);
        }
      };
      // El dedo, la tecla y MIDI: se suelta con el último
      const manos = new Set();
      const setGateActive = (active, mano = 'dedo') => {
        const estaba = manos.size > 0;
        if (active) manos.add(mano);
        else manos.delete(mano);
        if (estaba === manos.size > 0) return;
        if (active) pulsados.pulsar(`gate/${i}`);
        else pulsados.soltar(`gate/${i}`);
        if (!envelopeShaperOSCSync.shouldIgnoreOSC()) {
          envelopeShaperOSCSync.sendGate(i, active);
        }
      };
      gateBtn.addEventListener('pointerdown', (e) => { e.preventDefault(); setGateActive(true); });
      gateBtn.addEventListener('pointerup', () => setGateActive(false));
      gateBtn.addEventListener('pointercancel', () => setGateActive(false));
      gateBtn.addEventListener('pointerleave', () => setGateActive(false));
      // Con el teclado suena mientras se tiene la tecla
      conTeclas(gateBtn, (ev) => {
        if (ev.key !== 'Enter' && ev.key !== ' ') return false;
        setGateActive(true, 'tecla');
        return true;
      }, () => setGateActive(false, 'tecla'));
      (app._pulsadores ??= {})[`gate/${i}`] = { element: gateBtn, tocar: setGateActive };

      knobsContainer.appendChild(gateBtn);

      applyModuleVisibility(el, blueprint, envId);
      host.appendChild(el);

      // El piloto: lo enciende el worklet, mientras la puerta está abierta
      esModule.onActiveChange = (active) => {
        gateLed.classList.toggle('envelope-shaper__led--active', active);
      };

      // Wrapper UI ligero para serialize/deserialize (compatible con el sistema de estado)
      app._envelopeShaperUIs[envId] = {
        id: `${envId}-module`,
        knobs: esKnobs,
        gateLed,
        serialize() {
          const data = {};
          for (const [key, knob] of Object.entries(esKnobs)) {
            data[key] = knob.getValue();
          }
          return data;
        },
        deserialize(data) {
          if (!data) return;
          for (const [key, val] of Object.entries(data)) {
            if (esKnobs[key] && typeof val === 'number') {
              esKnobs[key].setValue(val);
            }
          }
        },
        getValue(key) { return esKnobs[key]?.getValue() ?? 0; },
        setValue(key, value) { esKnobs[key]?.setValue(value); }
      };
    }

    // ─────────────────────────────────────────────────────────────────────────
    // RING MODULATORS + REVERB + ECHO
    // ─────────────────────────────────────────────────────────────────────────

    const bottomFrames = {};

    // Ring Modulators 1-3 (1 knob cada uno: Level) — módulo funcional
    const rmConfig = layout.ringModulators;

    const rmLevelTooltip = getRingModLevelTooltipInfo(
      ringModulatorConfig.circuito.salida.ganancia,
      ringModulatorConfig.levelLogBase
    );

    for (let i = 1; i <= 3; i++) {
      const rmId = `ringModulator${i}`;
      const rmModuleUI = blueprint.modules?.[rmId]?.ui || {};

      // Crear módulo de audio
      const rmModule = new RingModulatorModule(app.engine, `ring-mod-${i}`, {
        index: i,
        sourceKind: ringModulatorConfig.sourceKind,
        ramps: ringModulatorConfig.ramps,
        initialValues: {
          level: ringModulatorConfig.knobs.level.initial
        }
      });
      app._panel1RingModModules.push(rmModule);

      // Crear UI funcional
      const ringModUI = new Panel1RingModUI({
        id: `${rmId}-module`,
        knobSize: rmModuleUI.knobSize ?? rmConfig.knobSize,
        knobInnerPct: rmModuleUI.knobInnerPct ?? rmConfig.knobInnerPct,
        knobColors: rmModuleUI.knobColors ?? rmConfig.knobColors,
        knobTypes: rmModuleUI.knobTypes ?? rmConfig.knobTypes,
        centers: centersOf(rmConfig, rmId),
        knobOptions: {
          level: {
            ...ringModulatorConfig.knobs.level,
            onChange: (value) => {
              rmModule.setLevel(value);
              if (!ringModOSCSync.shouldIgnoreOSC()) {
                ringModOSCSync.sendChange(i, 'level', value);
              }
            },
            getTooltipInfo: rmLevelTooltip
          }
        }
      });
      app._panel1RingModUIs[rmId] = ringModUI;

      const el = ringModUI.createElement();
      applyBox(el, boxOf(rmConfig, rmId));

      applyModuleVisibility(el, blueprint, rmId);
      host.appendChild(el);
      bottomFrames[rmId] = ringModUI.frame;
    }

    // Reverberation 1 (2 knobs: Mix, Level) — módulo funcional
    const reverbBlueprintConfig = layout.reverberation;
    const reverbModuleUI = blueprint.modules?.reverberation1?.ui || {};

    const reverbModule = new SpringReverbModule(app.engine, 'reverb-1', {
      index: 1,
      sourceKind: reverberationConfig.sourceKind,
      ramps: reverberationConfig.ramps,
      initialValues: {
        mix: reverberationConfig.knobs.mix.initial,
        level: reverberationConfig.knobs.level.initial
      }
    });
    app._panel1ReverbModule = reverbModule;

    const reverbMixTooltip = getReverbMixTooltipInfo();
    const reverbLevelTooltip = getReverbLevelTooltipInfo(
      gananciaDeLaDirecta(),
      reverberationConfig.levelLogBase
    );

    const reverbUI = new Panel1ReverbUI({
      id: 'reverberation1-module',
      knobSize: reverbModuleUI.knobSize ?? reverbBlueprintConfig.knobSize,
      knobInnerPct: reverbModuleUI.knobInnerPct ?? reverbBlueprintConfig.knobInnerPct,
      knobColors: reverbModuleUI.knobColors ?? reverbBlueprintConfig.knobColors,
      knobTypes: reverbModuleUI.knobTypes ?? reverbBlueprintConfig.knobTypes,
      centers: centersOf(reverbBlueprintConfig, 'reverberation1'),
      knobOptions: {
        mix: {
          ...reverberationConfig.knobs.mix,
          onChange: (value) => {
            reverbModule.setMix(value);
            if (!reverbOSCSync.shouldIgnoreOSC()) {
              reverbOSCSync.sendChange('mix', value);
            }
          },
          getTooltipInfo: reverbMixTooltip
        },
        level: {
          ...reverberationConfig.knobs.level,
          onChange: (value) => {
            reverbModule.setLevel(value);
            if (!reverbOSCSync.shouldIgnoreOSC()) {
              reverbOSCSync.sendChange('level', value);
            }
          },
          getTooltipInfo: reverbLevelTooltip
        }
      }
    });
    app._panel1ReverbUI = reverbUI;

    const reverbEl = reverbUI.createElement();
    applyBox(reverbEl, boxOf(reverbBlueprintConfig, 'reverberation1'));

    applyModuleVisibility(reverbEl, blueprint, 'reverberation1');
    host.appendChild(reverbEl);
    bottomFrames.reverberation1 = reverbUI.frame;

    // Echo A.D.L. (4 knobs: Delay, Mix, Feedback, Level) — módulo funcional
    const echoLayout = layout.echo;
    const echoModuleUI = blueprint.modules?.echoADL?.ui || {};

    const echoModule = new EchoADLModule(app.engine, 'echo-adl', {
      sourceKind: echoConfig.sourceKind,
      audio: echoConfig.audio,
      ramps: echoConfig.ramps,
      initialValues: {
        delay: echoConfig.knobs.delay.initial,
        mix: echoConfig.knobs.mix.initial,
        feedback: echoConfig.knobs.feedback.initial,
        level: echoConfig.knobs.level.initial
      }
    });
    app._panel1EchoModule = echoModule;

    const echoTooltips = {
      delay: getEchoDelayTooltipInfo(),
      mix: getEchoMixTooltipInfo(),
      feedback: getEchoFeedbackTooltipInfo(),
      level: getEchoLevelTooltipInfo(
        echoConfig.audio.inputGain * echoConfig.audio.outputMixGain * echoConfig.audio.outputGain,
        echoConfig.audio.levelLogBase
      )
    };
    const echoSetters = { delay: 'setDelay', mix: 'setMix', feedback: 'setFeedback', level: 'setLevel' };
    const echoKnobOptions = {};
    for (const key of Object.keys(echoSetters)) {
      echoKnobOptions[key] = {
        ...echoConfig.knobs[key],
        onChange: (value) => {
          echoModule[echoSetters[key]](value);
          if (!echoOSCSync.shouldIgnoreOSC()) {
            echoOSCSync.sendChange(key, value);
          }
        },
        getTooltipInfo: echoTooltips[key]
      };
    }

    const echoUI = new Panel1EchoUI({
      id: 'echoADL-module',
      knobSize: echoModuleUI.knobSize ?? echoLayout.knobSize,
      knobInnerPct: echoModuleUI.knobInnerPct ?? echoLayout.knobInnerPct,
      knobColors: echoModuleUI.knobColors ?? echoLayout.knobColors,
      knobTypes: echoModuleUI.knobTypes ?? echoLayout.knobTypes,
      centers: centersOf(echoLayout, 'echoADL'),
      knobOptions: echoKnobOptions
    });
    app._panel1EchoUI = echoUI;

    const echoEl = echoUI.createElement();
    applyBox(echoEl, boxOf(echoLayout, 'echoADL'));

    applyModuleVisibility(echoEl, blueprint, 'echoADL');
    host.appendChild(echoEl);
    bottomFrames.echoADL = echoUI.frame;

    // ─────────────────────────────────────────────────────────────────────────
    // GUARDAR REFERENCIAS
    // ─────────────────────────────────────────────────────────────────────────

    app._panel1Data = {
      host,
      bottomFrames
    };
  }


// ──────────────────────────────────────────────────
// buildPanel2
// ──────────────────────────────────────────────────

export function buildPanel2(app) {
    if (!app.panel2) return;

    const blueprint = panel2Blueprint;
    const toNum = (value, fallback = 0) => {
      const num = Number(value);
      return Number.isFinite(num) ? num : fallback;
    };
    const resolveOffset = (offset, fallback = { x: 0, y: 0 }) => ({
      x: toNum(offset?.x, fallback.x),
      y: toNum(offset?.y, fallback.y)
    });

    // Visibilidad de marcos de módulos (desde blueprint)
    if (blueprint.showFrames === false) {
      app.panel2.element.classList.add('hide-frames');
    }
    
    // Contenedor principal: ocupa el panel entero; cada módulo va en su caja
    // absoluta { x, y, w, h } en px del panel (utils/panelBox.js).
    const host = document.createElement('div');
    host.id = 'panel2Layout';
    host.className = 'panel2-layout';
    host.style.cssText = `
      position: absolute;
      top: 0;
      left: 0;
      width: 100%;
      height: 100%;
      box-sizing: border-box;
    `;
    app.panel2.appendElement(host);
    
    // ─────────────────────────────────────────────────────────────────────────
    // OSCILLOSCOPE (Gould OS300)
    // ─────────────────────────────────────────────────────────────────────────

    const scopeLayout = blueprint.layout.oscilloscope;
    const scopeModule = new OscilloscopeModule(app.engine, 'oscilloscope');
    app.engine.addModule(scopeModule);
    app.oscilloscope = scopeModule;

    const scopeFrame = new ModuleFrame({
      id: 'oscilloscope-module',
      title: null,
      className: 'panel2-placeholder synth-module--oscilloscope'
    });
    const scopeEl = scopeFrame.createElement();
    scopeEl.dataset.moduleName = 'Oscilloscope';
    scopeEl.style.cssText = boxCss(requireBox(scopeLayout.box, 'panel 2 oscilloscope'));
    app._oscilloscopeUI = createOscilloscopeUI(scopeLayout, scopeModule, (key, value) => {
      if (!oscilloscopeOSCSync.shouldIgnoreOSC()) oscilloscopeOSCSync.sendChange(key, value);
    });
    scopeFrame.appendToContent(app._oscilloscopeUI.element);
    applyModuleVisibility(scopeEl, blueprint, 'oscilloscope');
    host.appendChild(scopeEl);

    // ─────────────────────────────────────────────────────────────────────────
    // FREQUENCY METER («FREQUENCY - COUNTER - TIMER»)
    // ─────────────────────────────────────────────────────────────────────────

    // Los mandos con su centro en el blueprint: los dos selectores del
    // frecuencímetro y los LEVEL de los envíos y retornos externos
    const panel2Knob = (layout, opts, center, name) => {
      const size = toNum(layout.knobSize, 65);
      const knob = createKnob({
        showValue: false,
        centerColor: COLOR_MAP[layout.knobColor] || '',
        ...opts
      });
      knob.knobEl.style.width = `${size}px`;
      knob.knobEl.style.height = `${size}px`;
      placeAtCenter(knob.wrapper, center, size, name);
      return knob;
    };

    const freqMeterLayout = blueprint.layout.frequencyMeter;
    const freqMeterFrame = new ModuleFrame({
      id: 'frequency-meter',
      title: null,
      className: 'panel2-placeholder'
    });
    const freqMeterEl = freqMeterFrame.createElement();
    freqMeterEl.dataset.moduleName = 'Frequency Meter';
    freqMeterEl.style.cssText = boxCss(requireBox(freqMeterLayout.box, 'panel 2 frequencyMeter'));
    const freqMeterControls = createControlsLayer('panel2-controls');

    const freqMeterModule = new FrequencyMeterModule(app.engine, 'frequency-meter');
    const freqMeterDisplay = new FrequencyMeterDisplay();
    freqMeterDisplay.element.style.cssText = boxCss(requireBox(freqMeterLayout.display, 'panel 2 frequencyMeter display'));
    freqMeterDisplay.show(freqMeterModule.reading, freqMeterModule.decimalPoint);
    freqMeterModule.onReading = (reading, decimalPoint) => freqMeterDisplay.show(reading, decimalPoint);
    freqMeterControls.appendChild(freqMeterDisplay.element);

    // Como en el resto del panel, los mandos son la fuente de verdad: patch,
    // OSC y reinicio les ponen la posición y su onChange mueve el módulo
    const freqMeterKnobs = {};
    const freqMeterActions = {
      function: {
        label: 'Function',
        apply: (value) => freqMeterModule.setFunction(value),
        getTooltipInfo: getFrequencyMeterFunctionTooltipInfo(() => t('frequencyMeter.tooltip.noInputB'))
      },
      range: {
        label: 'Range',
        apply: (value) => freqMeterModule.setRange(value),
        getTooltipInfo: getFrequencyMeterRangeTooltipInfo(() => freqMeterModule.values.function)
      }
    };
    for (const [key, sel] of Object.entries(freqMeterLayout.selectors)) {
      const steps = sel.labels.length;
      const spec = frequencyMeterConfig.knobs[key];
      const action = freqMeterActions[key];
      const knob = panel2Knob(freqMeterLayout, {
        svgSrc: 'assets/knobs/knob-selector.svg',
        min: spec.min, max: spec.max, initial: spec.initial,
        scaleMin: spec.min, scaleMax: spec.max, scaleDecimals: 0,
        minAngle: sel.minAngle, maxAngle: sel.maxAngle,
        steps, stepLabels: sel.labels, rotulos: sel.rotulos,
        tooltipLabel: action.label,
        getTooltipInfo: action.getTooltipInfo,
        onChange: (value) => {
          action.apply(value);
          if (!frequencyMeterOSCSync.shouldIgnoreOSC()) {
            frequencyMeterOSCSync.sendChange(key, value);
          }
        }
      }, sel, `frequencyMeter ${key}`);
      knob.wrapper.dataset.knob = key;
      freqMeterKnobs[key] = knob.knobInstance;
      freqMeterControls.appendChild(knob.wrapper);
    }
    app._frequencyMeterModule = freqMeterModule;
    app._frequencyMeterUI = {
      knobs: freqMeterKnobs,
      display: freqMeterDisplay,
      module: freqMeterModule,
      serialize: () => freqMeterModule.serialize(),
      deserialize: (data) => {
        for (const [key, knob] of Object.entries(freqMeterKnobs)) {
          if (data && typeof data[key] === 'number') knob.setValue(data[key]);
        }
      }
    };
    freqMeterFrame.appendToContent(freqMeterControls);
    applyModuleVisibility(freqMeterEl, blueprint, 'frequencyMeter');
    host.appendChild(freqMeterEl);
    
    // ─────────────────────────────────────────────────────────────────────────
    // OCTAVE FILTER BANK (8 knobs de frecuencia central)
    // ─────────────────────────────────────────────────────────────────────────

    const ofbLayout = blueprint.layout.octaveFilterBank || {};
    const ofbModuleUI = blueprint.modules?.octaveFilterBank?.ui || {};
    const ofbKnobGap = Array.isArray(ofbLayout.knobGap)
      ? toNum(ofbLayout.knobGap[0], 8)
      : toNum(ofbLayout.knobGap, 8);
    const ofbUIDefaults = {
      knobGap: ofbKnobGap,
      knobSize: ofbLayout.knobSize ?? 'sm',
      knobInnerPct: toNum(ofbLayout.knobInnerPct, 78),
      knobsRowOffset: resolveOffset(ofbLayout.knobsRowOffset, { x: 0, y: 0 }),
      knobOffsets: Array.isArray(ofbLayout.knobOffsets) ? ofbLayout.knobOffsets : []
    };
    const ofbUIConfig = {
      ...ofbUIDefaults,
      ...ofbModuleUI,
      knobGap: toNum(ofbModuleUI.knobGap, ofbUIDefaults.knobGap),
      knobSize: ofbModuleUI.knobSize ?? ofbUIDefaults.knobSize,
      knobInnerPct: toNum(ofbModuleUI.knobInnerPct, ofbUIDefaults.knobInnerPct),
      knobsRowOffset: resolveOffset(ofbModuleUI.knobsRowOffset, ofbUIDefaults.knobsRowOffset),
      knobOffsets: Array.isArray(ofbModuleUI.knobOffsets)
        ? ofbModuleUI.knobOffsets
        : ofbUIDefaults.knobOffsets,
      knobColor: ofbModuleUI.knobColor ?? ofbLayout.knobColor ?? 'blue',
      knobType: ofbModuleUI.knobType ?? ofbLayout.knobType ?? 'normal'
    };

    // Formato de etiquetas: "63", "125", ..., "1k", "2k", "4k", "8k"
    const ofbLabels = (ofbLayout.knobLabels || [63, 125, 250, 500, 1000, 2000, 4000, 8000])
      .map(f => f >= 1000 ? `${f / 1000}k` : String(f));

    // Sección contenedora
    const ofbSection = document.createElement('div');
    ofbSection.className = 'panel2-octave-filter-section';
    ofbSection.style.cssText = boxCss(requireBox(ofbLayout.box, 'panel 2 octaveFilterBank'));
    applyModuleVisibility(ofbSection, blueprint, 'octaveFilterBank');
    host.appendChild(ofbSection);

    // Módulo de audio (8 BiquadFilter nativos en paralelo, sin worklet)
    const ofbModule = new OctaveFilterBankModule(app.engine, octaveFilterBankConfig.id, {
      sourceKind: octaveFilterBankConfig.sourceKind,
      initialBandLevel: octaveFilterBankConfig.knobs.bandLevel.initial
    });
    app.engine.addModule(ofbModule);
    app.octaveFilterBank = ofbModule;

    // UI con knobs (reutiliza InputAmplifierUI con labels personalizados)
    const ofbBandTooltip = getOFBBandTooltipInfo(
      octaveFilterBankConfig.circuito.centros,
      octaveFilterBankConfig.levelLogBase,
      octaveFilterBankConfig.circuito.ganancia
    );
    const ofbUI = new InputAmplifierUI({
      id: 'octave-filter-bank',
      title: 'Octave Filter Bank',
      channels: 8,
      knobLabels: ofbLabels,
      tooltipLabels: ofbLabels.map(l => `${l} Hz`),
      knobConfig: octaveFilterBankConfig.knobs.bandLevel,
      getTooltipInfo: ofbBandTooltip,
      getDibujo: (banda) => dibujoDeOctavas({ diales: ofbUI.knobs.map(k => k.getValue()), banda, fs: app.engine?.audioCtx?.sampleRate }),
      layout: {
        knobGap: ofbUIConfig.knobGap,
        knobSize: ofbUIConfig.knobSize,
        knobInnerPct: ofbUIConfig.knobInnerPct,
        knobsRowOffset: ofbUIConfig.knobsRowOffset,
        knobOffsets: ofbUIConfig.knobOffsets,
        knobColor: ofbUIConfig.knobColor,
        knobType: ofbUIConfig.knobType
      },
      onLevelChange: (bandIndex, value) => {
        ofbModule.setBandLevel(bandIndex, value);
        filterBankOSCSync.sendChange(BANDAS[bandIndex], value);
      }
    });

    ofbSection.appendChild(ofbUI.createElement());
    app._octaveFilterBankUI = ofbUI;
    
    // ─────────────────────────────────────────────────────────────────────────
    // INPUT AMPLIFIER LEVEL (8 canales de entrada)
    // ─────────────────────────────────────────────────────────────────────────

    const inputAmpLayout = blueprint.layout.inputAmplifierLevel || {};
    const inputAmpModuleUI = blueprint.modules?.inputAmplifierLevel?.ui || {};
    const inputAmpKnobGap = Array.isArray(inputAmpLayout.knobGap)
      ? toNum(inputAmpLayout.knobGap[0], toNum(inputAmpLayout.knobsGap, 8))
      : toNum(inputAmpLayout.knobGap, toNum(inputAmpLayout.knobsGap, 8));
    const inputAmpUIDefaults = {
      knobGap: inputAmpKnobGap,
      knobSize: inputAmpLayout.knobSize ?? 'sm',
      knobInnerPct: toNum(inputAmpLayout.knobInnerPct, 78),
      knobsRowOffset: resolveOffset(inputAmpLayout.knobsRowOffset, { x: 0, y: 0 }),
      knobOffsets: Array.isArray(inputAmpLayout.knobOffsets) ? inputAmpLayout.knobOffsets : []
    };
    const inputAmpModuleKnobGap = Array.isArray(inputAmpModuleUI.knobGap)
      ? toNum(inputAmpModuleUI.knobGap[0], inputAmpUIDefaults.knobGap)
      : toNum(inputAmpModuleUI.knobGap, inputAmpUIDefaults.knobGap);
    const inputAmpUIConfig = {
      ...inputAmpUIDefaults,
      ...inputAmpModuleUI,
      knobGap: inputAmpModuleKnobGap,
      knobSize: inputAmpModuleUI.knobSize ?? inputAmpUIDefaults.knobSize,
      knobInnerPct: toNum(inputAmpModuleUI.knobInnerPct, inputAmpUIDefaults.knobInnerPct),
      knobsRowOffset: resolveOffset(inputAmpModuleUI.knobsRowOffset, inputAmpUIDefaults.knobsRowOffset),
      knobOffsets: Array.isArray(inputAmpModuleUI.knobOffsets)
        ? inputAmpModuleUI.knobOffsets
        : inputAmpUIDefaults.knobOffsets,
      knobColor: inputAmpModuleUI.knobColor ?? inputAmpLayout.knobColor ?? 'white',
      knobType: inputAmpModuleUI.knobType ?? inputAmpLayout.knobType ?? 'normal'
    };
    
    // Crear sección para Input Amplifier Level
    const inputAmpSection = document.createElement('div');
    inputAmpSection.className = 'panel2-input-amp-section';
    inputAmpSection.style.cssText = boxCss(requireBox(inputAmpLayout.box, 'panel 2 inputAmplifierLevel'));
    host.appendChild(inputAmpSection);
    
    const inputAmpModule = new InputAmplifierModule(app.engine, 'input-amplifiers');
    app.engine.addModule(inputAmpModule);
    app.inputAmplifiers = inputAmpModule;
    
    // Crear UI (título e id hardcoded, no del blueprint). El mismo LEVEL que el
    // de los retornos externos: es la misma placa
    const inputAmpTooltip = getTreatmentLevelTooltipInfo(inputAmplifierConfig.placa.ganancia);
    const inputAmpUI = new InputAmplifierUI({
      id: 'input-amplifiers',
      title: 'Input Amplifier Level',
      channels: inputAmplifierConfig.count,
      knobConfig: inputAmplifierConfig.knobs.level,
      getTooltipInfo: (_channel, value) => inputAmpTooltip(value),
      layout: {
        knobGap: inputAmpUIConfig.knobGap,
        knobSize: inputAmpUIConfig.knobSize,
        knobInnerPct: inputAmpUIConfig.knobInnerPct,
        knobsRowOffset: inputAmpUIConfig.knobsRowOffset,
        knobOffsets: inputAmpUIConfig.knobOffsets,
        knobColor: inputAmpUIConfig.knobColor,
        knobType: inputAmpUIConfig.knobType
      },
      onLevelChange: (channel, value) => {
        inputAmpModule.setLevel(channel, value);
        if (!inputAmplifierOSCSync.shouldIgnoreOSC()) {
          inputAmplifierOSCSync.sendLevelChange(channel, value);
        }
      }
    });
    
    inputAmpSection.appendChild(inputAmpUI.createElement());
    
    // Guardar referencia para serialización
    app._inputAmplifierUIs['input-amplifiers'] = inputAmpUI;
    
    // ─────────────────────────────────────────────────────────────────────────
    // EXTERNAL TREATMENT DEVICES (última fila, dos módulos lado a lado)
    // ─────────────────────────────────────────────────────────────────────────
    // Cuatro envíos (D100-10) y cuatro retornos (D100-12 W1/2), cada uno con
    // su LEVEL 10K LOG. Los mandos son la fuente de verdad: patch, OSC y
    // reinicio les ponen el valor y su onChange mueve el módulo.

    app._treatmentSendModules = [];
    app._treatmentReturnModules = [];
    app._treatmentSendUIs = {};
    app._treatmentReturnUIs = {};

    const treatmentDefs = [
      {
        kind: 'send', layoutKey: 'extTreatmentSend', frameId: 'ext-treatment-send',
        label: 'Send Level', moduleName: 'Treatment Send',
        ModuleClass: TreatmentSendModule, idPrefix: 'treatment-send',
        cfg: treatmentConfig.knobs.sendLevel, placa: treatmentConfig.placas.envio,
        modules: app._treatmentSendModules, uis: app._treatmentSendUIs
      },
      {
        kind: 'return', layoutKey: 'extTreatmentReturn', frameId: 'ext-treatment-return',
        label: 'Return Level', moduleName: 'Treatment Return',
        ModuleClass: TreatmentReturnModule, idPrefix: 'treatment-return',
        cfg: treatmentConfig.knobs.returnLevel, placa: treatmentConfig.placas.retorno,
        modules: app._treatmentReturnModules, uis: app._treatmentReturnUIs
      }
    ];

    for (const def of treatmentDefs) {
      const layout = blueprint.layout[def.layoutKey];
      const frame = new ModuleFrame({
        id: def.frameId,
        title: null,
        className: 'panel2-placeholder'
      });
      const el = frame.createElement();
      el.dataset.moduleName = def.label;
      el.style.cssText = boxCss(requireBox(layout?.box, `panel 2 ${def.layoutKey}`));
      const controls = createControlsLayer('panel2-controls');
      (layout.knobs || []).forEach((center, i) => {
        const module = new def.ModuleClass(app.engine, `${def.idPrefix}-${i + 1}`, i, {
          initialLevel: def.cfg.initial
        });
        def.modules.push(module);
        const knob = panel2Knob(layout, {
          min: def.cfg.min,
          max: def.cfg.max,
          initial: def.cfg.initial,
          scaleMin: def.cfg.min,
          scaleMax: def.cfg.max,
          pixelsForFullRange: def.cfg.pixelsForFullRange,
          getTooltipInfo: getTreatmentLevelTooltipInfo(def.placa.ganancia),
          tooltipLabel: `${def.label} ${i + 1}`,
          onChange: (value) => {
            module.setLevel(value);
            if (!treatmentOSCSync.shouldIgnoreOSC()) {
              treatmentOSCSync.sendChange(def.kind, i + 1, value);
            }
          }
        }, center, `${def.layoutKey} ${i + 1}`);
        knob.wrapper.dataset.knob = `level${i + 1}`;
        const knobInstance = knob.knobInstance;
        def.uis[`${def.layoutKey}${i + 1}-module`] = {
          knobs: { level: knobInstance },
          module,
          serialize: () => ({ level: knobInstance.getValue() }),
          deserialize: (data) => {
            if (data && typeof data.level === 'number') knobInstance.setValue(data.level);
          }
        };
        controls.appendChild(knob.wrapper);
      });
      frame.appendToContent(controls);
      applyModuleVisibility(el, blueprint, def.layoutKey);
      host.appendChild(el);
    }
  }


export function setupOutputFaders(app) {
    const blueprint = panel7Blueprint;
    const layout = blueprint.layout;

    const channelUI = blueprint.outputChannelUI || {};
    const moduleOverrides = blueprint.modules || {};

    const toNum = (value, fallback = 0) => {
      const num = Number(value);
      return Number.isFinite(num) ? num : fallback;
    };

    const resolveOffset = (offset, fallback = { x: 0, y: 0 }) => ({
      x: toNum(offset?.x, fallback.x),
      y: toNum(offset?.y, fallback.y)
    });

    const applyOffset = (el, offset, fallback = { x: 0, y: 0 }) => {
      if (!el) return;
      const resolved = resolveOffset(offset, fallback);
      if (resolved.x !== 0 || resolved.y !== 0) {
        el.style.transform = `translate(${resolved.x}px, ${resolved.y}px)`;
      }
    };

    const mergePanel7UI = (defaults, moduleUI = {}) => {
      return {
        ...defaults,
        ...moduleUI,
        padOffset: resolveOffset(moduleUI.padOffset, defaults.padOffset || { x: 0, y: 0 }),
        knobsOffset: resolveOffset(moduleUI.knobsOffset, defaults.knobsOffset || { x: 0, y: 0 }),
        knobOffsets: Array.isArray(moduleUI.knobOffsets) ? moduleUI.knobOffsets : (defaults.knobOffsets || [])
      };
    };
    
    // Visibilidad de marcos de módulos (desde blueprint)
    if (blueprint.showFrames === false) {
      app.outputPanel.element.classList.add('hide-frames');
    }
    
    // Contenedor del layout: ocupa el panel entero; cada módulo va en su caja
    // absoluta { x, y, w, h } en px del panel (utils/panelBox.js).
    const panel7Layout = document.createElement('div');
    panel7Layout.id = 'panel7Layout';
    panel7Layout.className = 'panel7-layout';
    panel7Layout.style.cssText = `
      position: absolute;
      top: 0;
      left: 0;
      width: 100%;
      height: 100%;
      box-sizing: border-box;
      z-index: 1;
    `;
    app.outputPanel.appendElement(panel7Layout);

    // ── Fila superior: Joystick Left | Sequencer | Joystick Right ──────
    const joystickLeftConfig = layout.joystickLeft;
    const joystickRightConfig = layout.joystickRight;
    const sequencerConfig = layout.sequencer;
    const joystickLeftBox = requireBox(joystickLeftConfig?.box, 'panel 7 joystickLeft');
    const sequencerBox = requireBox(sequencerConfig?.box, 'panel 7 sequencer');
    const joystickRightBox = requireBox(joystickRightConfig?.box, 'panel 7 joystickRight');
    const channelBoxes = layout.outputChannels?.boxes || [];
    channelBoxes.forEach((box, i) => requireBox(box, `panel 7 outputChannels[${i}]`));

    const buildJoystickDefaults = (joystickConfig) => ({
      ...joystickConfig,
      layoutGap: joystickConfig.layoutGap ?? 6,
      knobsGap: joystickConfig.knobsGap ?? 8,
      padSize: toNum(joystickConfig.padSize, 100),
      knobsOffset: resolveOffset(joystickConfig.knobsOffset, { x: 0, y: 0 }),
      padOffset: resolveOffset(joystickConfig.padOffset, { x: 0, y: 0 }),
      knobOffsets: Array.isArray(joystickConfig.knobOffsets) ? joystickConfig.knobOffsets : []
    });
    const joystickLeftDefaults = buildJoystickDefaults(joystickLeftConfig);
    const joystickRightDefaults = buildJoystickDefaults(joystickRightConfig);

    const joystickLeftUI = mergePanel7UI(joystickLeftDefaults, moduleOverrides.joystickLeft?.ui);
    const joystickRightUI = mergePanel7UI(joystickRightDefaults, moduleOverrides.joystickRight?.ui);
    // Secuenciador: cada mando en su sitio del panel (px del panel); los
    // overrides de modules.sequencer.ui sustituyen la clave entera.
    const sequencerUI = { ...sequencerConfig, ...(moduleOverrides.sequencer?.ui || {}) };
    const seqPlacement = sequencerPlacement(sequencerUI);

    // ── Inicializar módulos de audio de joystick ──────────────────────────
    const joyRamps = joystickConfig.defaults.ramps;
    app._joystickModules = {
      left: new JoystickModule(app.engine, 'joystick-left', { ramps: joyRamps }),
      right: new JoystickModule(app.engine, 'joystick-right', { ramps: joyRamps })
    };

    // ── Inicializar módulo de audio del secuenciador ──────────────────────
    app._sequencerModule = new SequencerModule(app.engine, 'sequencer');

    // Wire sequencer display callbacks (display update function stored by _buildPanel4)
    if (app._sequencerDisplayUpdate) {
      const update = app._sequencerDisplayUpdate;
      const render = app._sequencerDisplayRender;
      app._sequencerModule.onCounterChange = (value, text) => update(value, text);
      app._sequencerModule.onReset = (value, text) => update(value, text);
      app._sequencerModule.onOverflow = (isOverflow) => {
        if (isOverflow) render('ofof');
      };
      app._sequencerModule.onTestMode = (active) => {
        if (active) render('CAll');
      };
    }

    // Lo grabado va en el autoguardado, aunque nadie haya tocado un mando
    app._sequencerModule.onGrabado = () => sessionManager.markDirty();

    // Escuchar cambio de formato del display del secuenciador desde Settings
    document.addEventListener('synth:seqDisplayFormatChange', (e) => {
      if (app._setSeqDisplayFormat) {
        app._setSeqDisplayFormat(e.detail.format);
      }
    });

    // Switch names → worklet switch IDs mapping
    const seqSwitchNames = ['abKey1', 'b', 'cdKey2', 'd', 'efKey3', 'f', 'key4', 'runClock'];
    const seqButtonNames = ['masterReset', 'runForward', 'runReverse', 'stop', 'resetSequence', 'stepForward', 'stepReverse', 'testOP'];

    // Joystick Left (knobs + pad conectados al módulo de audio)
    const joystickLeftFrame = new ModuleFrame({
      id: 'joystick-left',
      title: null,
      className: 'panel7-placeholder panel7-joystick'
    });
    const joystickLeftEl = joystickLeftFrame.createElement();
    applyBox(joystickLeftEl, joystickLeftBox);
    joystickLeftEl.dataset.moduleName = joystickConfig.left.title;

    const joyLeftContent = document.createElement('div');
    joyLeftContent.className = 'panel7-joystick-layout';
    joyLeftContent.style.gap = `${toNum(joystickLeftUI.layoutGap, 6)}px`;

    const joyLeftKnobs = document.createElement('div');
    joyLeftKnobs.className = 'panel7-joystick-knobs';
    joyLeftKnobs.style.gap = `${toNum(joystickLeftUI.knobsGap, 8)}px`;
    applyOffset(joyLeftKnobs, joystickLeftUI.knobsOffset);

    // Knob superior: Range Y
    const leftCfgY = joystickConfig.left.knobs.rangeY;
    const leftRangeYColorName = joystickLeftUI.knobColors?.[0] || 'yellow';
    const leftRangeYColor = COLOR_MAP[leftRangeYColorName] || KNOB_YELLOW;
    const leftRangeYType = joystickLeftUI.knobTypes?.[0] || 'normal';
    
    let leftRangeYSvgSrc = 'assets/knobs/knob.svg';
    if (leftRangeYType === 'bipolar') leftRangeYSvgSrc = 'assets/knobs/knob-0-center.svg';
    else if (leftRangeYType === 'vernier') leftRangeYSvgSrc = 'assets/knobs/vernier-dial.svg';

    const leftRangeYKnob = createKnob({
      size: joystickLeftUI.knobSize || 'sm',
      centerColor: leftRangeYColor,
      svgSrc: leftRangeYSvgSrc,
      showValue: false,
      initial: leftCfgY.initial / leftCfgY.max,
      scaleMin: leftCfgY.min,
      scaleMax: leftCfgY.max,
      pixelsForFullRange: leftCfgY.pixelsForFullRange,
      getTooltipInfo: app._getJoystickRangeTooltipInfo(app._joystickModules.left, 'y'),
      onChange: v => {
        app.ensureAudio();
        app._joystickModules.left.setRangeY(v * leftCfgY.max);
        if (!joystickOSCSync.shouldIgnoreOSC()) {
          joystickOSCSync.sendRangeYChange(0, v * leftCfgY.max);
        }
      }
    });
    leftRangeYKnob.knobInstance.tooltipLabel = 'Range Y';
    leftRangeYKnob.wrapper.dataset.knob = 'rangeY';
    applyOffset(leftRangeYKnob.wrapper, joystickLeftUI.knobOffsets?.[0]);
    joyLeftKnobs.appendChild(leftRangeYKnob.wrapper);

    // Knob inferior: Range X
    const leftCfgX = joystickConfig.left.knobs.rangeX;
    const leftRangeXColorName = joystickLeftUI.knobColors?.[1] || 'yellow';
    const leftRangeXColor = COLOR_MAP[leftRangeXColorName] || KNOB_YELLOW;
    const leftRangeXType = joystickLeftUI.knobTypes?.[1] || 'normal';
    
    let leftRangeXSvgSrc = 'assets/knobs/knob.svg';
    if (leftRangeXType === 'bipolar') leftRangeXSvgSrc = 'assets/knobs/knob-0-center.svg';
    else if (leftRangeXType === 'vernier') leftRangeXSvgSrc = 'assets/knobs/vernier-dial.svg';

    const leftRangeXKnob = createKnob({
      size: joystickLeftUI.knobSize || 'sm',
      centerColor: leftRangeXColor,
      svgSrc: leftRangeXSvgSrc,
      showValue: false,
      initial: leftCfgX.initial / leftCfgX.max,
      scaleMin: leftCfgX.min,
      scaleMax: leftCfgX.max,
      pixelsForFullRange: leftCfgX.pixelsForFullRange,
      getTooltipInfo: app._getJoystickRangeTooltipInfo(app._joystickModules.left, 'x'),
      onChange: v => {
        app.ensureAudio();
        app._joystickModules.left.setRangeX(v * leftCfgX.max);
        if (!joystickOSCSync.shouldIgnoreOSC()) {
          joystickOSCSync.sendRangeXChange(0, v * leftCfgX.max);
        }
      }
    });
    leftRangeXKnob.knobInstance.tooltipLabel = 'Range X';
    leftRangeXKnob.wrapper.dataset.knob = 'rangeX';
    applyOffset(leftRangeXKnob.wrapper, joystickLeftUI.knobOffsets?.[1]);
    joyLeftKnobs.appendChild(leftRangeXKnob.wrapper);
    joyLeftContent.appendChild(joyLeftKnobs);

    const joyLeftPad = document.createElement('div');
    joyLeftPad.className = 'panel7-joystick-pad';
    if (Number.isFinite(joystickLeftUI.padSize) && joystickLeftUI.padSize > 0) {
      joyLeftPad.style.width = `${joystickLeftUI.padSize}px`;
      joyLeftPad.style.height = `${joystickLeftUI.padSize}px`;
      joyLeftPad.style.maxWidth = `${joystickLeftUI.padSize}px`;
      joyLeftPad.style.maxHeight = `${joystickLeftUI.padSize}px`;
      joyLeftPad.style.flex = '0 0 auto';
    }
    applyOffset(joyLeftPad, joystickLeftUI.padOffset);
    setupJoystickPad(joyLeftPad, app._joystickModules.left, 0, app);
    joyLeftContent.appendChild(joyLeftPad);

    joystickLeftFrame.appendToContent(joyLeftContent);
    panel7Layout.appendChild(joystickLeftEl);
    
    // Sequencer Operational Control (placeholder con switches + botones)
    const sequencerFrame = new ModuleFrame({
      id: 'sequencer-control',
      title: null,
      className: 'panel7-placeholder panel7-sequencer'
    });
    const sequencerEl = sequencerFrame.createElement();
    applyBox(sequencerEl, sequencerBox);
    sequencerEl.dataset.moduleName = 'Sequencer';
    
    // Capa que ocupa el módulo entero: dentro, cada mando va en su caja
    // absoluta (placeInModule), medida en la foto.
    const seqContent = document.createElement('div');
    seqContent.className = 'panel7-sequencer-layout';

    // Fila de switches
    const switchRow = document.createElement('div');
    switchRow.className = 'panel7-sequencer-switches';
    for (const [idx, label] of sequencerConfig.switches.entries()) {
      const sw = document.createElement('div');
      sw.className = 'panel7-seq-switch';
      placeInModule(sw, seqPlacement.switches[idx], sequencerBox);
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'output-channel__switch output-channel__switch--svg';
      btn.dataset.preventPan = 'true';
      const svgContainer = document.createElement('div');
      svgContainer.className = 'toggle-svg-container';
      btn.appendChild(svgContainer);
      // Wire toggle click → sequencer module
      const switchName = seqSwitchNames[idx];
      let switchState = switchName === 'runClock';  // runClock starts true
      const getSwitchTitle = () => {
        if (switchName === 'runClock') return switchState ? 'Run Clock' : 'Stop Clock';
        return switchState ? `${label}: Record` : `${label}: Play`;
      };
      // «RECORD WHEN DOWN»: las siete de grabar graban abajo. Run Clock marcha arriba.
      const leverUp = () => (switchName === 'runClock' ? switchState : !switchState);
      // Dibujo del interruptor: tuerca y palanca como imágenes (sin filtros vivos)
      const switchGraphic = createToggleSwitchGraphic(svgContainer, { up: leverUp() });
      const updateLever = () => switchGraphic.setLeverUp(leverUp());
      btn.title = '';
      const switchTooltip = attachControlTooltip(btn, getSwitchTitle(), label);
      const rotularSwitch = () => {
        switchTooltip.update(getSwitchTitle());
        btn.setAttribute('aria-label', `Sequencer: ${getSwitchTitle()}`);
      };
      rotularSwitch();
      if (switchState) btn.classList.add('is-on');
      btn.addEventListener('click', () => {
        switchState = !switchState;
        btn.classList.toggle('is-on', switchState);
        updateLever();
        rotularSwitch();
        flashGlow(btn);
        app._sequencerModule?.setSwitch(switchName, switchState);
        sequencerOSCSync.sendSwitchChange(switchName, switchState);
        document.dispatchEvent(new CustomEvent('synth:userInteraction'));
      });
      btn.dataset.switchName = switchName;
      // Store switch UI reference for programmatic state updates
      if (!app._sequencerSwitchUIs) app._sequencerSwitchUIs = {};
      app._sequencerSwitchUIs[switchName] = {
        el: btn,
        getState: () => switchState,
        setState: (newState) => {
          switchState = newState;
          btn.classList.toggle('is-on', switchState);
          updateLever();
          rotularSwitch();
        }
      };
      sw.appendChild(btn);
      switchRow.appendChild(sw);
    }
    seqContent.appendChild(switchRow);
    
    // Fila de botones
    const buttonRow = document.createElement('div');
    buttonRow.className = 'panel7-sequencer-buttons';
    const seqButtons = {};
    pulsados.registrar('boton', {
      pulsar(buttonName, _, quien) {
        if (!Object.hasOwn(seqButtons, buttonName)) return;
        app._sequencerModule?.pressButton(buttonName);
        // Que se vea cuál ha apretado otro
        if (quien !== AQUI) flashGlow(seqButtons[buttonName]);
      }
    });
    for (const [idx, label] of sequencerConfig.buttons.entries()) {
      const btn = document.createElement('button');
      btn.className = 'panel7-seq-button';
      btn.type = 'button';
      btn.dataset.preventPan = 'true';
      placeInModule(btn, seqPlacement.keys[idx], sequencerBox);
      attachControlTooltip(btn, label, label);
      // Wire button click → sequencer module
      const buttonName = seqButtonNames[idx];
      const apretar = () => {
        pulsados.toque(`boton/${buttonName}`);
        sequencerOSCSync.sendButtonPress(buttonName);
      };
      btn.addEventListener('click', () => { apretar(); seMueve(btn); });
      btn.setAttribute('aria-label', label);
      (app._pulsadores ??= {})[`boton/${buttonName}`] = {
        element: btn,
        tocar: (si) => { if (si) { apretar(); flashGlow(btn); } }
      };
      btn.dataset.buttonName = buttonName;
      btn.dataset.pulsa = `boton/${buttonName}`;
      seqButtons[buttonName] = btn;
      buttonRow.appendChild(btn);
    }
    seqContent.appendChild(buttonRow);

    // Fila de knob central: Clock Rate
    const clockRow = document.createElement('div');
    clockRow.className = 'panel7-sequencer-clock';

    const clockRateColorName = sequencerUI.clockRateKnobColor || 'black';
    const clockRateColor = COLOR_MAP[clockRateColorName] || KNOB_BLACK;
    const clockRateType = sequencerUI.clockRateKnobType || 'normal';

    let clockRateKnob;
    if (clockRateType === 'slowMotion') {
      // Dial de cámara lenta, como en la foto (ui/slowMotionDial.js)
      const elements = createSlowMotionDialElements();
      const dialSize = seqPlacement.clockRate.w;
      elements.knobEl.style.width = `${dialSize}px`;
      elements.knobEl.style.height = `${dialSize}px`;
      const knobInstance = new SlowMotionDial(elements.knobEl, {
        min: 0, max: 1, initial: 0.5,
        scaleMin: 0, scaleMax: 10,
        pixelsForFullRange: 10000,
        scaleDecimals: 1
      });
      knobInstance.onChange = (v) => {
        const dial = v * 10;
        app._sequencerModule?.setClockRate(dial);
        sequencerOSCSync.sendKnobChange('clockRate', dial);
      };
      knobInstance.getTooltipInfo = getSequencerClockRateTooltipInfo();
      knobInstance.tooltipLabel = 'Clock Rate';
      clockRateKnob = { wrapper: elements.wrapper, knobInstance };
    } else if (clockRateType === 'vernier') {
      const elements = createVernierElements({ showValue: false });
      const vernierSize = seqPlacement.clockRate.w;
      elements.knobEl.style.width = `${vernierSize}px`;
      elements.knobEl.style.height = `${vernierSize}px`;
      elements.knobEl.style.setProperty('--vernier-size', `${vernierSize}px`);
      const knobInstance = new VernierKnob(elements.knobEl, {
        min: 0, max: 1, initial: 0.5,
        scaleMin: 0, scaleMax: 10,
        pixelsForFullRange: 10000,
        scaleDecimals: 1
      });
      knobInstance.onChange = (v) => {
        const dial = v * 10;
        app._sequencerModule?.setClockRate(dial);
        sequencerOSCSync.sendKnobChange('clockRate', dial);
      };
      knobInstance.getTooltipInfo = getSequencerClockRateTooltipInfo();
      knobInstance.tooltipLabel = 'Clock Rate';
      clockRateKnob = { wrapper: elements.wrapper, knobInstance };
    } else {
      let clockRateSvgSrc = 'assets/knobs/knob.svg';
      if (clockRateType === 'bipolar') clockRateSvgSrc = 'assets/knobs/knob-0-center.svg';

      clockRateKnob = createKnob({
        label: sequencerUI.clockRate?.label || 'Clock Rate',
        size: 'sm',
        centerColor: clockRateColor,
        svgSrc: clockRateSvgSrc,
        showValue: false,
        initial: 0.5,
        getTooltipInfo: getSequencerClockRateTooltipInfo(),
        onChange: (v) => {
          const dial = v * 10;
          app._sequencerModule?.setClockRate(dial);
          sequencerOSCSync.sendKnobChange('clockRate', dial);
        }
      });
    }
    app._sequencerKnobs.clockRate = clockRateKnob.knobInstance;
    clockRateKnob.wrapper.classList.add('panel7-seq-clock-knob');
    clockRateKnob.wrapper.dataset.knob = 'clockRate';
    placeInModule(clockRateKnob.wrapper, seqPlacement.clockRate, sequencerBox);
    clockRow.appendChild(clockRateKnob.wrapper);
    seqContent.appendChild(clockRow);
    
    sequencerFrame.appendToContent(seqContent);
    applyModuleVisibility(sequencerEl, blueprint, 'sequencer');
    panel7Layout.appendChild(sequencerEl);
    
    // Joystick Right (knobs + pad conectados al módulo de audio, columnas invertidas)
    const joystickRightFrame = new ModuleFrame({
      id: 'joystick-right',
      title: null,
      className: 'panel7-placeholder panel7-joystick panel7-joystick-right'
    });
    const joystickRightEl = joystickRightFrame.createElement();
    applyBox(joystickRightEl, joystickRightBox);
    joystickRightEl.dataset.moduleName = joystickConfig.right.title;
    
    const joyRightContent = document.createElement('div');
    joyRightContent.className = 'panel7-joystick-layout';
    joyRightContent.style.gap = `${toNum(joystickRightUI.layoutGap, 6)}px`;
    
    const joyRightKnobs = document.createElement('div');
    joyRightKnobs.className = 'panel7-joystick-knobs';
    joyRightKnobs.style.gap = `${toNum(joystickRightUI.knobsGap, 8)}px`;
    applyOffset(joyRightKnobs, joystickRightUI.knobsOffset);

    // Knob superior: Range Y
    const rightCfgY = joystickConfig.right.knobs.rangeY;
    const rightRangeYColorName = joystickRightUI.knobColors?.[0] || 'yellow';
    const rightRangeYColor = COLOR_MAP[rightRangeYColorName] || KNOB_YELLOW;
    const rightRangeYType = joystickRightUI.knobTypes?.[0] || 'normal';
    
    let rightRangeYSvgSrc = 'assets/knobs/knob.svg';
    if (rightRangeYType === 'bipolar') rightRangeYSvgSrc = 'assets/knobs/knob-0-center.svg';
    else if (rightRangeYType === 'vernier') rightRangeYSvgSrc = 'assets/knobs/vernier-dial.svg';

    const rightRangeYKnob = createKnob({
      size: joystickRightUI.knobSize || 'sm',
      centerColor: rightRangeYColor,
      svgSrc: rightRangeYSvgSrc,
      showValue: false,
      initial: rightCfgY.initial / rightCfgY.max,
      scaleMin: rightCfgY.min,
      scaleMax: rightCfgY.max,
      pixelsForFullRange: rightCfgY.pixelsForFullRange,
      getTooltipInfo: app._getJoystickRangeTooltipInfo(app._joystickModules.right, 'y'),
      onChange: v => {
        app.ensureAudio();
        app._joystickModules.right.setRangeY(v * rightCfgY.max);
        if (!joystickOSCSync.shouldIgnoreOSC()) {
          joystickOSCSync.sendRangeYChange(1, v * rightCfgY.max);
        }
      }
    });
    rightRangeYKnob.knobInstance.tooltipLabel = 'Range Y';
    rightRangeYKnob.wrapper.dataset.knob = 'rangeY';
    applyOffset(rightRangeYKnob.wrapper, joystickRightUI.knobOffsets?.[0]);
    joyRightKnobs.appendChild(rightRangeYKnob.wrapper);

    // Knob inferior: Range X
    const rightCfgX = joystickConfig.right.knobs.rangeX;
    const rightRangeXColorName = joystickRightUI.knobColors?.[1] || 'yellow';
    const rightRangeXColor = COLOR_MAP[rightRangeXColorName] || KNOB_YELLOW;
    const rightRangeXType = joystickRightUI.knobTypes?.[1] || 'normal';
    
    let rightRangeXSvgSrc = 'assets/knobs/knob.svg';
    if (rightRangeXType === 'bipolar') rightRangeXSvgSrc = 'assets/knobs/knob-0-center.svg';
    else if (rightRangeXType === 'vernier') rightRangeXSvgSrc = 'assets/knobs/vernier-dial.svg';

    const rightRangeXKnob = createKnob({
      size: joystickRightUI.knobSize || 'sm',
      centerColor: rightRangeXColor,
      svgSrc: rightRangeXSvgSrc,
      showValue: false,
      initial: rightCfgX.initial / rightCfgX.max,
      scaleMin: rightCfgX.min,
      scaleMax: rightCfgX.max,
      pixelsForFullRange: rightCfgX.pixelsForFullRange,
      getTooltipInfo: app._getJoystickRangeTooltipInfo(app._joystickModules.right, 'x'),
      onChange: v => {
        app.ensureAudio();
        app._joystickModules.right.setRangeX(v * rightCfgX.max);
        if (!joystickOSCSync.shouldIgnoreOSC()) {
          joystickOSCSync.sendRangeXChange(1, v * rightCfgX.max);
        }
      }
    });
    rightRangeXKnob.knobInstance.tooltipLabel = 'Range X';
    rightRangeXKnob.wrapper.dataset.knob = 'rangeX';
    applyOffset(rightRangeXKnob.wrapper, joystickRightUI.knobOffsets?.[1]);
    joyRightKnobs.appendChild(rightRangeXKnob.wrapper);
    joyRightContent.appendChild(joyRightKnobs);
    
    const joyRightPad = document.createElement('div');
    joyRightPad.className = 'panel7-joystick-pad';
    if (Number.isFinite(joystickRightUI.padSize) && joystickRightUI.padSize > 0) {
      joyRightPad.style.width = `${joystickRightUI.padSize}px`;
      joyRightPad.style.height = `${joystickRightUI.padSize}px`;
      joyRightPad.style.maxWidth = `${joystickRightUI.padSize}px`;
      joyRightPad.style.maxHeight = `${joystickRightUI.padSize}px`;
      joyRightPad.style.flex = '0 0 auto';
    }
    applyOffset(joyRightPad, joystickRightUI.padOffset);
    setupJoystickPad(joyRightPad, app._joystickModules.right, 1, app);
    joyRightContent.appendChild(joyRightPad);
    
    joystickRightFrame.appendToContent(joyRightContent);
    panel7Layout.appendChild(joystickRightEl);

    // Guardar referencias de knobs para serialización
    app._joystickKnobs = {
      left: { rangeY: leftRangeYKnob, rangeX: leftRangeXKnob },
      right: { rangeY: rightRangeYKnob, rangeX: rightRangeXKnob }
    };

    // Mapa de UI para reinicio contextual (módulo + knobs + pad + config)
    app._joystickUIs = {
      'joystick-left': {
        module: app._joystickModules.left,
        knobs: app._joystickKnobs.left,
        padEl: joyLeftPad,
        config: joystickConfig.left
      },
      'joystick-right': {
        module: app._joystickModules.right,
        knobs: app._joystickKnobs.right,
        padEl: joyRightPad,
        config: joystickConfig.right
      }
    };
    
    // ── Fila inferior: Output Channels ─────────────────────────────────
    // Medidas interiores de los canales como CSS custom properties de cada
    // canal (no del contenedor: los interruptores del secuenciador usan las
    // mismas clases y heredarían, p. ej., --oc-button-scale).
    const contentPadding = channelUI.contentPadding || { top: 6, right: 4, bottom: 8, left: 4 };
    const fader = channelUI.fader || {};
    const buttonSize = channelUI.buttonSize || {};
    const knobGapValue = Array.isArray(channelUI.knobGap)
      ? toNum(channelUI.knobGap[0], 8)
      : toNum(channelUI.knobGap, 8);
    const ocVars = {
      '--oc-knob-button-gap': `${toNum(channelUI.knobButtonGap, 2)}px`,
      '--oc-button-width': `${toNum(buttonSize.width, 18)}px`,
      '--oc-button-height': `${toNum(buttonSize.height, 30)}px`,
      '--oc-button-indicator-size': `${toNum(buttonSize.indicator, 8)}px`,
      '--oc-button-scale': `${toNum(buttonSize.scale, 1)}`,
      '--oc-knob-size': `${toNum(channelUI.knobSize, 42)}px`,
      '--oc-knob-inner-pct': `${toNum(channelUI.knobInnerPct, 78)}%`,
      '--oc-knob-gap': `${knobGapValue}px`,
      '--oc-knob-row-offset-x': `${toNum(channelUI.knobRowOffsetX, 0)}px`,
      '--oc-knob-row-offset-y': `${toNum(channelUI.knobRowOffsetY, 0)}px`,
      '--oc-content-padding':
        `${contentPadding.top}px ${contentPadding.right}px ${contentPadding.bottom}px ${contentPadding.left}px`
    };
    
    // Crear panel de output channels (channelCount viene del config, no del blueprint)
    app._outputChannelsPanel = new OutputChannelsPanel(app.engine, undefined, {
      knobColors: channelUI.knobColors,
      knobTypes: channelUI.knobTypes
    });
    app._outputChannelsPanel.createPanel(panel7Layout, channelBoxes);
    app._outputChannelsPanel.channels.forEach((channel, i) => {
      const vars = { ...ocVars, ...faderVars(fader, channelBoxes[i]) };
      for (const [name, value] of Object.entries(vars)) {
        channel.frame.element.style.setProperty(name, value);
      }
    });
    
    // Mantener referencia como _outputFadersModule para compatibilidad con serialización
    app._outputFadersModule = app._outputChannelsPanel;
  }


export function setupJoystickPad(padEl, module, joyIndex = 0, app) {
    const handle = document.createElement('div');
    handle.className = 'joystick-handle';
    padEl.appendChild(handle);

    let padEncendido = false; // con o sin rótulo, según Ajustes
    let tooltipEl = null;
    let padHideCallback = null; // Se asigna más abajo, tras definir las funciones que usa
    const showPadTooltip = () => {
      if (padEncendido) return;
      // Ocultar otros tooltips (knobs, matrix, sliders) para evitar superposición
      hideOtherTooltips(padHideCallback);
      padEncendido = true;
      updatePadTooltip();
    };

    const crearPadTooltip = (html) => {
      tooltipEl = document.createElement('div');
      tooltipEl.className = 'knob-tooltip';
      tooltipEl.innerHTML = html;
      document.body.appendChild(tooltipEl);
      positionPadTooltip();
      tooltipEl.offsetHeight;
      tooltipEl.classList.add('is-visible');
    };

    const positionPadTooltip = () => {
      if (!tooltipEl) return;
      const rect = padEl.getBoundingClientRect();
      const ttRect = tooltipEl.getBoundingClientRect();

      let left = rect.left + rect.width / 2 - ttRect.width / 2;
      let top = rect.top - ttRect.height - 8;

      if (left < 4) left = 4;
      if (left + ttRect.width > window.innerWidth - 4) {
        left = window.innerWidth - ttRect.width - 4;
      }
      if (top < 4) {
        top = rect.bottom + 8;
      }

      tooltipEl.style.left = `${left}px`;
      tooltipEl.style.top = `${top}px`;
    };

    const updatePadTooltip = () => {
      if (!padEncendido) return;
      const html = app._getJoystickPadTooltipContent(module);
      if (!html) {
        tooltipEl?.remove();
        tooltipEl = null;
      } else if (tooltipEl) {
        tooltipEl.innerHTML = html;
        positionPadTooltip();
      } else {
        crearPadTooltip(html);
      }
    };

    const hidePadTooltip = () => {
      padEncendido = false;
      if (!tooltipEl) return;
      const tooltip = tooltipEl;
      tooltip.classList.remove('is-visible');
      setTimeout(() => {
        if (tooltip.parentNode) {
          tooltip.parentNode.removeChild(tooltip);
        }
      }, 150);
      tooltipEl = null;
    };

    let pointerActive = false;
    let hoverMouse = false;
    let tooltipAutoHideTimer = null;
    const TOOLTIP_AUTO_HIDE_DELAY = 3000; // 3s, igual que sliders
    const isTouchDevice = () => 'ontouchstart' in window || navigator.maxTouchPoints > 0;

    const scheduleTooltipAutoHide = () => {
      if (tooltipAutoHideTimer) clearTimeout(tooltipAutoHideTimer);
      tooltipAutoHideTimer = setTimeout(() => {
        tooltipAutoHideTimer = null;
        hidePadTooltip();
        pointerActive = false;
        refreshPadGlow();
      }, esperaDeApagado(padEl, TOOLTIP_AUTO_HIDE_DELAY));
    };

    const cancelTooltipAutoHide = () => {
      if (tooltipAutoHideTimer) {
        clearTimeout(tooltipAutoHideTimer);
        tooltipAutoHideTimer = null;
      }
    };

    const refreshPadGlow = () => {
      // tooltipAutoHideTimer: tras un tap táctil, el glow debe persistir durante
      // el periodo de auto-hide (3s) aunque otro handler limpie pointerActive.
      const encendido = pointerActive || hoverMouse || !!tooltipAutoHideTimer;
      iluminar(padEl, 'is-tooltip-active', encendido);
      if (!encendido) deSuCapa(padEl);
    };

    // Callback de ocultación para tooltipManager (exclusión mutua con otros tooltips)
    padHideCallback = () => {
      cancelTooltipAutoHide();
      hidePadTooltip();
      pointerActive = false;
      refreshPadGlow();
    };
    registerTooltipHideCallback(padHideCallback, updatePadTooltip);

    // Al tacto, en la vista general del modo zoom, el primer toque solo lo
    // enciende (utils/mandosAlTacto.js). El brillo dura lo que el cartelito.
    registrarMando(padEl, {
      encendido: () => padEncendido,
      encender: () => {
        showPadTooltip();
        scheduleTooltipAutoHide();
        refreshPadGlow();
      },
      apagar: padHideCallback
    });

    // Factor de escala visual: ~5/6 del recorrido total
    const handleScale = 0.83;
    const updateHandle = (nx, ny) => {
      const px = (nx * handleScale + 1) / 2;
      const py = (1 - ny * handleScale) / 2;
      handle.style.left = (px * 100) + '%';
      handle.style.top = (py * 100) + '%';
      handle.style.transform = 'translate(-50%, -50%)';
    };

    // ─────────────────────────────────────────────────────────────────────
    // Handle-only drag: solo permitir arrastre si el pointer toca el handle.
    // Si se toca la superficie del pad fuera del handle, solo se muestra
    // tooltip pero el handle no se mueve. Usa tracking relativo para
    // arrastre suave sin saltos.
    // ─────────────────────────────────────────────────────────────────────
    let handleGrabbed = false;
    let dragOffsetNx = 0;
    let dragOffsetNy = 0;
    let dragConfirmed = false; // touch: requiere movimiento mínimo
    let dragStartX = 0;
    let dragStartY = 0;
    const HANDLE_HIT_MARGIN = 8; // px extra alrededor del handle (32px + margen)
    const TOUCH_DRAG_THRESHOLD = 6; // px mínimo antes de confirmar drag (evita pinch)

    const pointerToNormalized = (ev) => {
      const rect = padEl.getBoundingClientRect();
      const x = (ev.clientX - rect.left) / rect.width;
      const y = (ev.clientY - rect.top) / rect.height;
      return {
        nx: Math.max(-1, Math.min(1, x * 2 - 1)),
        ny: Math.max(-1, Math.min(1, 1 - y * 2))
      };
    };

    const isPointerOnHandle = (ev) => {
      const handleRect = handle.getBoundingClientRect();
      const cx = handleRect.left + handleRect.width / 2;
      const cy = handleRect.top + handleRect.height / 2;
      const hitRadius = handleRect.width / 2 + HANDLE_HIT_MARGIN;
      const dx = ev.clientX - cx;
      const dy = ev.clientY - cy;
      return (dx * dx + dy * dy) <= (hitRadius * hitRadius);
    };

    const applyPosition = (nx, ny) => {
      const clampedNx = Math.max(-1, Math.min(1, nx / handleScale));
      const clampedNy = Math.max(-1, Math.min(1, ny / handleScale));
      module.setPosition(clampedNx, clampedNy);
      updateHandle(clampedNx, clampedNy);
      updatePadTooltip();
      if (!joystickOSCSync.shouldIgnoreOSC()) {
        joystickOSCSync.sendPositionChange(joyIndex, clampedNx, clampedNy);
      }
    };

    // Con el teclado: las flechas lo llevan (con mayúsculas, despacio) e Inicio lo centra
    padEl.tabIndex = 0;
    padEl.setAttribute('role', 'slider');
    const anunciarPad = () => padEl.setAttribute('aria-valuetext', `X ${module.getX().toFixed(2)}, Y ${module.getY().toFixed(2)}`);
    anunciarPad();
    conTeclas(padEl, (ev) => {
      const [dx, dy] = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] }[ev.key] ?? [];
      if (dx === undefined && ev.key !== 'Home') return false;
      app.ensureAudio();
      if (!module.isStarted) module.start();
      const paso = ev.shiftKey ? 0.01 : 0.05;
      const donde = dx === undefined ? [0, 0] : [module.getX() + dx * paso, module.getY() + dy * paso];
      applyPosition(donde[0] * handleScale, donde[1] * handleScale);
      showPadTooltip();
      scheduleTooltipAutoHide();
      anunciarPad();
      return true;
    }, () => document.dispatchEvent(new CustomEvent('synth:userInteraction')));

    // ─────────────────────────────────────────────────────────────────────
    // Protección pinch: rastrear pointers activos en el pad. Si se detecta
    // un segundo dedo, cancelar drag y liberar captura del primero para
    // que el navegador pueda iniciar el gesto de zoom/pan.
    // ─────────────────────────────────────────────────────────────────────
    const activePointers = new Set();
    let capturedPointerId = null;
    let padTooltipDelayTimer = null;

    padEl.addEventListener('pointerdown', ev => {
      if (ev.button === 2) return; // Click derecho: no mover stick
      // El dedo es de la vista: ni se para el evento ni se captura
      if (ev.pointerType === 'touch' && esDedoDeLaVista(ev.pointerId)) return;
      activePointers.add(ev.pointerId);
      // Protección pinch: si hay más de un dedo en el pad, cancelar
      if (activePointers.size > 1) {
        handleGrabbed = false;
        if (padTooltipDelayTimer) {
          clearTimeout(padTooltipDelayTimer);
          padTooltipDelayTimer = null;
        }
        if (capturedPointerId !== null) {
          try { padEl.releasePointerCapture(capturedPointerId); } catch { /* */ }
          capturedPointerId = null;
        }
        pointerActive = false;
        refreshPadGlow();
        hidePadTooltip();
        return;
      }
      ev.stopPropagation();
      ev.preventDefault();
      app.ensureAudio();
      cancelTooltipAutoHide();
      pointerActive = true;
      refreshPadGlow();
      // En táctil, retrasar tooltip para dar tiempo a detectar pinch
      if (ev.pointerType === 'touch') {
        if (padTooltipDelayTimer) clearTimeout(padTooltipDelayTimer);
        padTooltipDelayTimer = setTimeout(() => {
          padTooltipDelayTimer = null;
          if (activePointers.size <= 1 && !window.__synthNavGestureActive && !window.__synthPipGestureActive) {
            showPadTooltip();
          }
        }, 120);
      } else {
        showPadTooltip();
      }
      // Iniciar módulo de audio si no lo está
      if (!module.isStarted) module.start();
      // Comprobar si el pointer está sobre el handle
      // (encendido en la vista general, o en concierto, se coge desde cualquier punto del joystick)
      handleGrabbed = isPointerOnHandle(ev) || (ev.pointerType === 'touch' && (mandaLaVista(padEl) || enConcierto(padEl)));
      if (handleGrabbed) {
        aSuCapa(padEl);
        padEl.setPointerCapture(ev.pointerId);
        capturedPointerId = ev.pointerId;
        // Guardar offset para tracking relativo (en espacio visual con handleScale)
        const pointer = pointerToNormalized(ev);
        dragOffsetNx = pointer.nx - module.getX() * handleScale;
        dragOffsetNy = pointer.ny - module.getY() * handleScale;
        // Touch: requiere movimiento mínimo antes de mover handle.
        // Esto da tiempo al segundo dedo del pinch para llegar sin
        // que los micro-movimientos del primer dedo muevan el handle.
        dragStartX = ev.clientX;
        dragStartY = ev.clientY;
        dragConfirmed = (ev.pointerType !== 'touch');
      }
    });

    padEl.addEventListener('pointermove', ev => {
      if (!handleGrabbed || ev.buttons === 0 || ev.buttons === 2) return;
      // Protección pinch: múltiples pointers locales O gesto de navegación/PiP global
      if (activePointers.size > 1 || window.__synthNavGestureActive || window.__synthPipGestureActive) {
        handleGrabbed = false;
        if (capturedPointerId !== null) {
          try { padEl.releasePointerCapture(capturedPointerId); } catch { /* */ }
          capturedPointerId = null;
        }
        if (padTooltipDelayTimer) {
          clearTimeout(padTooltipDelayTimer);
          padTooltipDelayTimer = null;
        }
        pointerActive = false;
        refreshPadGlow();
        hidePadTooltip();
        return;
      }
      ev.stopPropagation();
      ev.preventDefault();
      // Touch: no mover handle hasta superar umbral mínimo de movimiento.
      // Permite al segundo dedo del pinch llegar sin cambiar el valor.
      if (!dragConfirmed) {
        const dx = ev.clientX - dragStartX;
        const dy = ev.clientY - dragStartY;
        if (dx * dx + dy * dy < TOUCH_DRAG_THRESHOLD * TOUCH_DRAG_THRESHOLD) return;
        dragConfirmed = true;
      }
      // Aplicar posición relativa: pointer actual menos offset inicial
      const pointer = pointerToNormalized(ev);
      applyPosition(pointer.nx - dragOffsetNx, pointer.ny - dragOffsetNy);
      seMueve(padEl);
    });

    padEl.addEventListener('pointerup', ev => {
      if (ev.pointerType === 'touch' && esDedoDeLaVista(ev.pointerId)) return;
      activePointers.delete(ev.pointerId);
      if (capturedPointerId === ev.pointerId) {
        try { padEl.releasePointerCapture(ev.pointerId); } catch { /* ya liberado */ }
        capturedPointerId = null;
      }
      handleGrabbed = false;
      // En táctil: mantener glow pulsante activo mientras el tooltip esté visible.
      // scheduleTooltipAutoHide() lo quitará tras 3s (igual que los knobs).
      // En desktop: quitar inmediatamente si no hay hover.
      if (ev.pointerType !== 'touch') {
        pointerActive = false;
        refreshPadGlow();
      }
      // Notificar interacción al soltar (una vez por gesto, para undo/redo)
      document.dispatchEvent(new CustomEvent('synth:userInteraction'));
      // Si el timer de tooltip estaba pendiente (tap rápido), mostrar ahora
      const tooltipWasPending = !!padTooltipDelayTimer;
      if (padTooltipDelayTimer) {
        clearTimeout(padTooltipDelayTimer);
        padTooltipDelayTimer = null;
      }
      if (tooltipWasPending && activePointers.size === 0) {
        showPadTooltip();
      }
      // En táctil: auto-ocultar tooltip tras 3s. En desktop: ocultar si no hay hover.
      if (isTouchDevice()) {
        scheduleTooltipAutoHide();
      } else if (!hoverMouse) {
        hidePadTooltip();
      }
    });

    padEl.addEventListener('pointercancel', ev => {
      activePointers.delete(ev.pointerId);
      if (padTooltipDelayTimer) {
        clearTimeout(padTooltipDelayTimer);
        padTooltipDelayTimer = null;
      }
      handleGrabbed = false;
      cancelTooltipAutoHide();
      pointerActive = false;
      refreshPadGlow();
      if (!hoverMouse) hidePadTooltip();
    });

    padEl.addEventListener('pointerenter', ev => {
      if (ev.pointerType === 'mouse') {
        hoverMouse = true;
        cancelTooltipAutoHide();
        refreshPadGlow();
        showPadTooltip();
        updatePadTooltip();
      }
    });

    // Forzar cierre del tooltip y cancelar drag cuando el viewport
    // detecta gesto de navegación (multi-touch, zoom a panel, etc.).
    document.addEventListener('synth:dismissTooltips', () => {
      if (padTooltipDelayTimer) {
        clearTimeout(padTooltipDelayTimer);
        padTooltipDelayTimer = null;
      }
      // Cancelar drag activo para que el handle no se mueva
      handleGrabbed = false;
      if (capturedPointerId !== null) {
        try { padEl.releasePointerCapture(capturedPointerId); } catch { /* */ }
        capturedPointerId = null;
      }
      cancelTooltipAutoHide();
      hidePadTooltip();
      pointerActive = false;
      refreshPadGlow();
    });

    padEl.addEventListener('pointerleave', ev => {
      if (ev.pointerType === 'mouse') {
        hoverMouse = false;
        if (ev.buttons === 0) {
          refreshPadGlow();
          hidePadTooltip();
          return;
        }
      }
      if (ev.buttons === 0) return;
      try { padEl.releasePointerCapture(ev.pointerId); } catch { /* ya liberado */ }
      pointerActive = false;
      refreshPadGlow();
      if (!hoverMouse) hidePadTooltip();
    });

    // Guardar referencia para poder actualizar el handle desde deserialización
    padEl._joystickUpdateHandle = updateHandle;
    // Para que la sala no le arranque el mando a quien lo tiene cogido
    padEl._joystickCogido = () => handleGrabbed;

    updateHandle(0, 0);
  }


export function buildPanel4(app) {
    if (!app.panel4) return;

    const blueprint = panel4Blueprint;
    const toNum = (value, fallback = 0) => {
      const num = Number(value);
      return Number.isFinite(num) ? num : fallback;
    };

    const knobUI = blueprint.panel4KnobUI || {};

    // Visibilidad de marcos de módulos (desde blueprint)
    if (blueprint.showFrames === false) {
      app.panel4.element.classList.add('hide-frames');
    }

    // Contenedor del layout: ocupa el panel entero; cada módulo va en su caja
    // absoluta { x, y, w, h } en px del panel (utils/panelBox.js).
    const host = document.createElement('div');
    host.id = 'panel4Layout';
    host.className = 'panel4-layout';
    host.style.cssText = `
      position: absolute;
      top: 0;
      left: 0;
      width: 100%;
      height: 100%;
      box-sizing: border-box;
    `;
    app.panel4.appendElement(host);

    const layout = blueprint.layout;
    /** Caja de un módulo del layout (rompe al cargar si falta) */
    const boxOf = (moduleId) => requireBox(layout[moduleId]?.box, `panel 4 ${moduleId}`);

    // ─────────────────────────────────────────────────────────────────────────
    // FILA 1: 8 VOLTÍMETROS
    // ─────────────────────────────────────────────────────────────────────────

    const voltmeterBoxes = layout.voltmeters?.boxes || [];
    const voltmeterFrames = {};
    const voltmeters = {};
    for (let i = 1; i <= voltmeterBoxes.length; i++) {
      const vmId = `voltmeter${i}`;
      const frame = new ModuleFrame({
        id: `${vmId}-module`,
        title: null,
        className: 'panel4-placeholder panel4-voltmeter'
      });
      const el = frame.createElement();
      applyBox(el, requireBox(voltmeterBoxes[i - 1], `panel 4 voltmeters[${i - 1}]`));

      // Crear voltímetro funcional dentro del frame
      const vm = new Voltmeter({
        id: vmId,
        channelIndex: i - 1,
        onChange: (modo) => voltmeterOSCSync.sendChange('mode', modo === 'control' ? 1 : 0, i - 1)
      });
      frame.appendToContent(vm.createElement());

      applyModuleVisibility(el, blueprint, vmId);
      host.appendChild(el);
      voltmeterFrames[vmId] = frame;
      voltmeters[vmId] = vm;
    }

    // ─────────────────────────────────────────────────────────────────────────
    // FILA 2: SEQUENCER EVENT TIME
    // ─────────────────────────────────────────────────────────────────────────

    const seqFrame = new ModuleFrame({
      id: 'sequencerEventTime-module',
      title: null,
      className: 'panel4-placeholder panel4-sequencer-event-time'
    });
    const seqEl = seqFrame.createElement();
    applyBox(seqEl, boxOf('sequencerEventTime'));

    // ── LED display retro de 4 dígitos (7-segment real) ────────────────────
    const displayContainer = document.createElement('div');
    displayContainer.className = 'seq-event-time-display';
    const bezel = document.createElement('div');
    bezel.className = 'seq-event-time-display__bezel';

    const SEG_NAMES = ['a', 'b', 'c', 'd', 'e', 'f', 'g'];
    const segDigits = [];
    for (let i = 0; i < 4; i++) {
      const digitEl = document.createElement('div');
      digitEl.className = 'seq-7seg';
      const segs = {};
      for (const name of SEG_NAMES) {
        const seg = document.createElement('div');
        seg.className = `seq-7seg__seg --${name}`;
        digitEl.appendChild(seg);
        segs[name] = seg;
      }
      bezel.appendChild(digitEl);
      segDigits.push(segs);
    }
    displayContainer.appendChild(bezel);
    seqFrame.appendToContent(displayContainer);

    // 7-segment character map: which segments are ON for each character
    //   a
    //  f b
    //   g
    //  e c
    //   d
    const SEG_MAP = {
      '0': 'abcdef', '1': 'bc',     '2': 'abdeg', '3': 'abcdg',
      '4': 'bcfg',   '5': 'acdfg',  '6': 'acdefg','7': 'abc',
      '8': 'abcdefg','9': 'abcdfg',
      'a': 'abcefg', 'b': 'cdefg',  'c': 'adeg',  'd': 'bcdeg',
      'e': 'adefg',  'f': 'aefg',
      'A': 'abcefg', 'B': 'cdefg',  'C': 'adef',  'D': 'bcdeg',
      'E': 'adefg',  'F': 'aefg',   'l': 'def',   'o': 'cdeg',
      ' ': ''
    };

    /** Set a single digit's segments ON/OFF */
    const setDigitChar = (segs, ch) => {
      const onSegs = SEG_MAP[ch] || '';
      for (const name of SEG_NAMES) {
        segs[name].classList.toggle('--on', onSegs.includes(name));
      }
    };

    /** Update display with leading zero suppression.
     *  @param {string} text - 4-char string to display (hex, decimal, or special)
     */
    const renderSeqDisplay = (text) => {
      const padded = (text || '0000').padStart(4, ' ').slice(-4);
      // Special strings shown as-is (no suppression)
      const isSpecial = padded === 'ofof' || padded === 'CAll';
      // Leading zero suppression + uppercase hex (A,C,E,F upper; b,d stay lower)
      let display = padded;
      if (!isSpecial) {
        const upper = padded.toUpperCase();
        display = '';
        let leadingZero = true;
        for (let i = 0; i < 4; i++) {
          const ch = upper[i];
          if (leadingZero && ch === '0' && i < 3) {
            display += ' ';
          } else {
            leadingZero = false;
            display += ch;
          }
        }
      }
      for (let i = 0; i < 4; i++) {
        setDigitChar(segDigits[i], display[i]);
      }
    };

    // Formato actual del display: 'decimal' (por defecto) o 'hex'
    let seqDisplayFormat = localStorage.getItem(STORAGE_KEYS.SEQUENCER_DISPLAY_FORMAT) === 'hex' ? 'hex' : 'decimal';
    let lastCounterValue = 0;

    /** Formatea y muestra el counter según el formato actual */
    const updateSeqDisplay = (value, text) => {
      lastCounterValue = value;
      if (seqDisplayFormat === 'hex') {
        renderSeqDisplay(text);
      } else {
        renderSeqDisplay(String(value));
      }
    };

    /** Permite cambiar el formato en caliente desde ajustes */
    app._setSeqDisplayFormat = (format) => {
      seqDisplayFormat = format;
      const hex = lastCounterValue.toString(16).padStart(4, '0');
      updateSeqDisplay(lastCounterValue, hex);
    };

    // Initialize display
    renderSeqDisplay('   0');

    // Store for callback wiring
    app._sequencerDisplayUpdate = updateSeqDisplay;
    app._sequencerDisplayRender = renderSeqDisplay;

    applyModuleVisibility(seqEl, blueprint, 'sequencerEventTime');
    host.appendChild(seqEl);

    // ─────────────────────────────────────────────────────────────────────────
    // FILA 3: KEYBOARD OUTPUT RANGE (7 columnas)
    // ─────────────────────────────────────────────────────────────────────────

    const korFrames = {};

    // ── Helper: crear un knob estándar ───────────────────────────────────
    const createPanel4Knob = (knobDef) => {
      const centerColor = COLOR_MAP[knobDef.color] || '';
      
      let svgSrc;
      if (knobDef.type === 'bipolar') {
        svgSrc = 'assets/knobs/knob-0-center.svg';
      } else if (knobDef.type === 'vernier') {
        svgSrc = 'assets/knobs/vernier-dial.svg'; 
      }
      
      return createKnob({
        size: '',
        showValue: false,
        centerColor: centerColor,
        ...(svgSrc && { svgSrc })
      });
    };

    // ── Helper: crear un knob vernier ───────────────────────────────────
    const createPanel4Vernier = () => {
      const elements = createVernierElements({ showValue: false });
      const vernierSize = toNum(knobUI.vernierKnobSize, 55);
      elements.knobEl.style.width = `${vernierSize}px`;
      elements.knobEl.style.height = `${vernierSize}px`;
      elements.knobEl.style.setProperty('--vernier-size', `${vernierSize}px`);
      const knobInstance = new VernierKnob(elements.knobEl, {
        min: 0, max: 1, initial: 0,
        scaleMin: 0, scaleMax: 10,
        pixelsForFullRange: 10000,
        scaleDecimals: 3
      });
      return { wrapper: elements.wrapper, knobInstance };
    };

    // ── Helper: crear un toggle ─────────────────────────────────────────
    const createPanel4Toggle = (toggleDef, moduleId, idx) => {
      const toggle = new Toggle({
        id: `${moduleId}-toggle-${idx}`,
        labelA: toggleDef.labelA || 'Off',
        labelB: toggleDef.labelB || 'On',
        name: toggleDef.name || '',
        initial: 'a'
      });
      return toggle;
    };

    // ── Helper: crear un selector rotativo ──────────────────────────────
    const createPanel4RotarySwitch = (switchDef, moduleId, idx) => {
      return new RotarySwitch({
        id: `${moduleId}-rotary-switch-${idx}`,
        labelA: switchDef.labelA || 'A',
        labelB: switchDef.labelB || 'B',
        name: switchDef.name || '',
        modulo: moduleId === 'upperKeyboard' ? 'Upper Keyboard' : 'Lower Keyboard',
        rotulos: switchDef.rotulos,
        initial: 'a'
      });
    };

    // ── Colocación de cada mando dentro de la caja de su módulo ─────────
    // Cada mando lleva en el blueprint su centro { x, y } en px relativos a
    // la caja del módulo (la medida sobre la foto), y va en la capa común
    // de utils/panelBox.js (createControlsLayer, placeAtCenter).
    const stdKnobSize = toNum(knobUI.standardKnobSize, 65);
    const vernierKnobSize = toNum(knobUI.vernierKnobSize, 55);
    const ROTARY_SWITCH_SIZE = 32;   // cuerpo del selector (.rotary-switch__svg-container)

    // ── Módulos de audio de los envelope followers y los slew limiters ──
    // Sus mandos (Range y Slew Rate) son la fuente de verdad: patch, OSC y
    // reinicio les ponen el valor y su onChange mueve el módulo.
    app._envelopeFollowerModules = [0, 1].map(i => new EnvelopeFollowerModule(
      app.engine, `panel4-envelope-follower-${i + 1}`, i
    ));
    app._slewLimiterModules = [0, 1, 2].map(i => new SlewLimiterModule(
      app.engine, `panel4-slew-${i + 1}`, i
    ));
    app._envelopeFollowerUIs = {};
    app._slewLimiterUIs = {};

    const wiredPanel4Knobs = {};
    for (let i = 0; i < 2; i++) {
      wiredPanel4Knobs[`envelopeFollower${i + 1}`] = {
        index: i, key: 'level', setter: 'setLevel',
        cfg: envelopeFollowerConfig.knobs.level,
        module: app._envelopeFollowerModules[i],
        osc: envelopeFollowerOSCSync,
        uis: app._envelopeFollowerUIs,
        tooltip: getEnvelopeFollowerRangeTooltipInfo()
      };
    }
    for (let i = 0; i < 3; i++) {
      wiredPanel4Knobs[`slewLimiter${i + 1}`] = {
        index: i, key: 'rate', setter: 'setRate',
        cfg: slewLimiterConfig.knobs.rate,
        module: app._slewLimiterModules[i],
        osc: slewLimiterOSCSync,
        uis: app._slewLimiterUIs,
        tooltip: getSlewRateTooltipInfo()
      };
    }

    // ── Invertor/Buffer: dos mandos, con el mismo trato ──
    const invertor = app._invertorBufferModule = new InvertorBufferModule(app.engine);
    const mandosDelInvertor = {
      Gain: {
        key: 'gain', aplicar: (v) => invertor.setGain(v), cfg: invertorBufferConfig.knobs.gain,
        tooltip: getInvertorGainTooltipInfo(invertorGain)
      },
      Offset: {
        key: 'offset', aplicar: (v) => invertor.setOffset(v), cfg: invertorBufferConfig.knobs.offset,
        tooltip: getInvertorOffsetTooltipInfo(invertorOffset)
      }
    };
    app._invertorBufferUI = {
      knobs: {},
      module: invertor,
      serialize() {
        return Object.fromEntries(Object.entries(this.knobs).map(([k, knob]) => [k, knob.getValue()]));
      },
      deserialize(data) {
        for (const [k, knob] of Object.entries(this.knobs)) {
          if (typeof data?.[k] === 'number') knob.setValue(data[k]);
        }
      }
    };

    // ── Helper: mando de un módulo con audio (el resto sigue de adorno) ──
    const createWiredPanel4Knob = (knobDef, moduleId, w) => {
      const { cfg, module, osc, key, index } = w;
      const knob = createKnob({
        size: '',
        showValue: false,
        centerColor: COLOR_MAP[knobDef.color] || '',
        min: cfg.min,
        max: cfg.max,
        initial: cfg.initial,
        scaleMin: cfg.min,
        scaleMax: cfg.max,
        pixelsForFullRange: cfg.pixelsForFullRange,
        getTooltipInfo: w.tooltip,
        tooltipLabel: knobDef.name,
        onChange: (value) => {
          module[w.setter](value);
          if (!osc.shouldIgnoreOSC()) {
            osc.sendChange(index + 1, key, value);
          }
        }
      });
      knob.wrapper.dataset.knob = key;
      const knobInstance = knob.knobInstance;
      w.uis[`${moduleId}-module`] = {
        knobs: { [key]: knobInstance },
        module,
        serialize: () => ({ [key]: knobInstance.getValue() }),
        deserialize: (data) => {
          if (data && typeof data[key] === 'number') knobInstance.setValue(data[key]);
        }
      };
      return knob;
    };

    // ── Columna 1: PVC + Envelope Followers (3 módulos apilados) ────────
    for (const subId of ['pitchVoltageConverter', 'envelopeFollower1', 'envelopeFollower2']) {
      const subDef = layout[subId];
      const frame = new ModuleFrame({
        id: `${subId}-module`,
        title: null,
        className: `panel4-placeholder panel4-${subId}`
      });
      const el = frame.createElement();
      if (subId.startsWith('envelopeFollower')) {
        el.dataset.moduleName = `Envelope Follower ${subId.slice(-1)}`;
      }
      applyBox(el, boxOf(subId));

      // Crear knobs del submódulo
      const knobsContainer = createControlsLayer('panel4-controls');

      for (const knobDef of subDef.knobs) {
        if (knobDef.type === 'vernier') {
          const { wrapper, knobInstance } = createPanel4Vernier();
          placeAtCenter(wrapper, knobDef, vernierKnobSize, `${subId} ${knobDef?.name ?? ''}`);
          knobsContainer.appendChild(wrapper);
          // Capturar vernier del PVC para wiring posterior
          if (subId === 'pitchVoltageConverter') {
            wrapper.dataset.knob = 'range';
            app._pvcVernierInstance = knobInstance;
          }
        } else {
          const wired = wiredPanel4Knobs[subId];
          const knob = wired ? createWiredPanel4Knob(knobDef, subId, wired) : createPanel4Knob(knobDef);
          const stdSize = toNum(knobUI.standardKnobSize, 65);
          knob.knobEl.style.width = `${stdSize}px`;
          knob.knobEl.style.height = `${stdSize}px`;
          const inner = knob.knobEl.querySelector('.knob-inner');
          if (inner) {
            const pct = toNum(knobUI.knobInnerPct, 76);
            inner.style.width = `${pct}%`;
            inner.style.height = `${pct}%`;
          }
          placeAtCenter(knob.wrapper, knobDef, stdKnobSize, `${subId} ${knobDef?.name ?? ''}`);
          knobsContainer.appendChild(knob.wrapper);
        }
      }

      frame.appendToContent(knobsContainer);
      applyModuleVisibility(el, blueprint, subId);
      host.appendChild(el);
      korFrames[subId] = frame;
    }

    // ── Helper: construir columna de teclado (Upper/Lower Keyboard) ─────
    const buildKeyboardColumn = (colId) => {
      const colLayout = layout[colId];
      const frame = new ModuleFrame({
        id: `${colId}-module`,
        title: null,
        className: `panel4-placeholder panel4-${colId}`
      });
      const el = frame.createElement();
      el.dataset.moduleName = colId === 'upperKeyboard' ? 'Upper Keyboard' : 'Lower Keyboard';
      applyBox(el, boxOf(colId));

      const content = createControlsLayer('panel4-controls');

      // Knobs — guardar referencias para wiring posterior
      const knobElements = [];
      for (const knobDef of colLayout.knobs) {
        if (knobDef.type === 'vernier') {
          const { wrapper, knobInstance } = createPanel4Vernier();
          placeAtCenter(wrapper, knobDef, vernierKnobSize, `${colId} ${knobDef?.name ?? ''}`);
          content.appendChild(wrapper);
          knobElements.push({ type: 'vernier', knobInstance, wrapper });
        } else {
          const knob = createPanel4Knob(knobDef);
          const stdSize = toNum(knobUI.standardKnobSize, 65);
          knob.knobEl.style.width = `${stdSize}px`;
          knob.knobEl.style.height = `${stdSize}px`;
          const inner = knob.knobEl.querySelector('.knob-inner');
          if (inner) {
            const pct = toNum(knobUI.knobInnerPct, 76);
            inner.style.width = `${pct}%`;
            inner.style.height = `${pct}%`;
          }
          placeAtCenter(knob.wrapper, knobDef, stdKnobSize, `${colId} ${knobDef?.name ?? ''}`);
          content.appendChild(knob.wrapper);
          knobElements.push({ type: 'standard', knobEl: knob.knobEl, wrapper: knob.wrapper });
        }
      }

      // Switches — guardar referencias
      const switchElements = [];
      if (colLayout.switches) {
        for (let i = 0; i < colLayout.switches.length; i++) {
          const switchDef = colLayout.switches[i];
          const switchWrapper = document.createElement('div');
          switchWrapper.className = 'panel4-switch-wrapper';
          // Se coloca por el centro del cuerpo; las etiquetas, a los lados (CSS)
          placeAtCenter(switchWrapper, switchDef, ROTARY_SWITCH_SIZE, `${colId} ${switchDef?.name ?? ''}`);

          if (switchDef.type === 'rotarySwitch') {
            const rs = createPanel4RotarySwitch(switchDef, colId, i);
            switchWrapper.appendChild(rs.createElement());
            switchElements.push({ type: 'rotarySwitch', instance: rs });
          } else {
            // Fallback: toggle clásico
            const toggle = createPanel4Toggle(switchDef, colId, i);
            switchWrapper.style.transform = `scale(${toNum(knobUI.toggleScale, 0.7)})`;
            switchWrapper.appendChild(toggle.createElement());
            switchElements.push({ type: 'toggle', instance: toggle });
          }
          content.appendChild(switchWrapper);
        }
      }

      frame.appendToContent(content);
      applyModuleVisibility(el, blueprint, colId);
      return { el, frame, knobElements, switchElements };
    };

    // ── Columna 2: Upper Keyboard ───────────────────────────────────────
    const upperKb = buildKeyboardColumn('upperKeyboard');
    host.appendChild(upperKb.el);
    korFrames.upperKeyboard = upperKb.frame;

    // ── Columna 3: Lower Keyboard ───────────────────────────────────────
    const lowerKb = buildKeyboardColumn('lowerKeyboard');
    host.appendChild(lowerKb.el);
    korFrames.lowerKeyboard = lowerKb.frame;

    // ── Crear módulos de audio de los teclados ──────────────────────────
    const kbCfg = keyboardConfig;
    app._keyboardModules.upper = new KeyboardModule(
      app.engine, 'panel4-keyboard-upper', 'upper',
      { ramps: { level: kbCfg.ramps?.level || 0.06 } }
    );
    app._keyboardModules.lower = new KeyboardModule(
      app.engine, 'panel4-keyboard-lower', 'lower',
      { ramps: { level: kbCfg.ramps?.level || 0.06 } }
    );

    // ── Crear módulo de audio del PVC ───────────────────────────────────
    app._pvcModule = new PitchToVoltageConverterModule(app.engine, 'panel4-pvc');

    // ── Conectar vernier del PVC al módulo de audio ─────────────────────
    if (app._pvcVernierInstance) {
      const { min: rMin, max: rMax, initial: rInitial } = pitchToVoltageConverterConfig.knobs.range;
      const vernierInst = app._pvcVernierInstance;
      const toScale = (v, mn, mx) => mn + v * (mx - mn);

      vernierInst.value = (rInitial - rMin) / (rMax - rMin);
      vernierInst.initialValue = vernierInst.value;
      vernierInst.onChange = (value) => {
        const scaleValue = toScale(value, rMin, rMax);
        app._pvcModule.setRange(scaleValue);
        if (!pvcOSCSync.isIgnoring) {
          pvcOSCSync.sendChange('range', scaleValue);
        }
      };
      vernierInst.tooltipLabel = 'Range';
      vernierInst.getTooltipInfo = getPVCRangeTooltipInfo();
      vernierInst._updateVisual();
      app._pvcKnobs.range = vernierInst;
    }

    // ── Conectar knobs/switches del Panel 4 a los módulos de teclado ────
    const kbKnobs = kbCfg.knobs || {};
    const kbSwitches = kbCfg.switches || {};

    const wireKeyboardColumn = (kbResult, side) => {
      const mod = app._keyboardModules[side];
      if (!mod) return;

      const knobRefs = {};

      // Helper: convertir posición interna (0..1) a escala del dial
      const toScale = (internalVal, cfgMin, cfgMax) =>
        cfgMin + internalVal * (cfgMax - cfgMin);
      // Helper: convertir escala del dial a posición interna (0..1)
      const toInternal = (scaleVal, cfgMin, cfgMax) =>
        (scaleVal - cfgMin) / (cfgMax - cfgMin);

      // Knob 0: Pitch Spread (vernier) — rango de afinación
      if (kbResult.knobElements[0]?.type === 'vernier') {
        const vernierInst = kbResult.knobElements[0].knobInstance;
        const ps = kbKnobs.pitchSpread || {};
        const psMin = ps.min ?? 0;
        const psMax = ps.max ?? 10;
        const psInitial = ps.initial ?? 9;
        // Vernier ya tiene min=0, max=1, scaleMin=0, scaleMax=10
        vernierInst.value = toInternal(psInitial, psMin, psMax);
        vernierInst.initialValue = vernierInst.value;
        vernierInst.onChange = (value) => {
          const scaleValue = toScale(value, psMin, psMax);
          mod.setPitchSpread(scaleValue);
          if (!keyboardOSCSync.shouldIgnoreOSC()) {
            keyboardOSCSync.sendChange(side, 'pitchSpread', scaleValue);
          }
        };
        vernierInst.getTooltipInfo = getKeyboardPitchSpreadTooltipInfo();
        vernierInst.tooltipLabel = 'Pitch Spread';
        vernierInst._updateVisual();
        knobRefs.pitchSpread = vernierInst;
        if (kbResult.knobElements[0]?.wrapper) kbResult.knobElements[0].wrapper.dataset.knob = 'pitchSpread';
      }

      // Knob 1: Key Velocity (amarillo) — nivel de velocidad
      if (kbResult.knobElements[1]?.type === 'standard') {
        const vl = kbKnobs.velocityLevel || {};
        const vlMin = vl.min ?? -5;
        const vlMax = vl.max ?? 5;
        const vlInitial = vl.initial ?? 0;
        const vlKnob = new Knob(kbResult.knobElements[1].knobEl, {
          min: 0,
          max: 1,
          initial: toInternal(vlInitial, vlMin, vlMax),
          pixelsForFullRange: 150,
          scaleMin: vlMin,
          scaleMax: vlMax,
          scaleDecimals: 1,
          angleOffset: -150,
          getTooltipInfo: getKeyboardVelocityTooltipInfo(),
          tooltipLabel: 'Key Velocity',
          onChange: (value) => {
            const scaleValue = toScale(value, vlMin, vlMax);
            mod.setVelocityLevel(scaleValue);
            if (!keyboardOSCSync.shouldIgnoreOSC()) {
              keyboardOSCSync.sendChange(side, 'velocityLevel', scaleValue);
            }
          }
        });
        knobRefs.velocityLevel = vlKnob;
        if (kbResult.knobElements[1]?.wrapper) kbResult.knobElements[1].wrapper.dataset.knob = 'velocityLevel';
      }

      // Knob 2: Env. Control (blanco) — nivel de gate
      if (kbResult.knobElements[2]?.type === 'standard') {
        const gl = kbKnobs.gateLevel || {};
        const glMin = gl.min ?? -5;
        const glMax = gl.max ?? 5;
        const glInitial = gl.initial ?? 0;
        const glKnob = new Knob(kbResult.knobElements[2].knobEl, {
          min: 0,
          max: 1,
          initial: toInternal(glInitial, glMin, glMax),
          pixelsForFullRange: 150,
          scaleMin: glMin,
          scaleMax: glMax,
          scaleDecimals: 1,
          angleOffset: -150,
          getTooltipInfo: getKeyboardGateTooltipInfo(),
          tooltipLabel: 'Env. Control',
          onChange: (value) => {
            const scaleValue = toScale(value, glMin, glMax);
            mod.setGateLevel(scaleValue);
            if (!keyboardOSCSync.shouldIgnoreOSC()) {
              keyboardOSCSync.sendChange(side, 'gateLevel', scaleValue);
            }
          }
        });
        knobRefs.gateLevel = glKnob;
        if (kbResult.knobElements[2]?.wrapper) kbResult.knobElements[2].wrapper.dataset.knob = 'gateLevel';
      }

      // Switch 0: Retrigger (rotarySwitch)
      //   'a', abajo  = 1 (Key Release or New Pitch)
      //   'b', arriba = 0 (Retrigger Key Release)
      if (kbResult.switchElements[0]?.type === 'rotarySwitch') {
        const rsInst = kbResult.switchElements[0].instance;
        const rtrInitial = kbSwitches.retrigger?.initial ?? 0;
        rsInst.setState(rtrInitial === 1 ? 'a' : 'b');
        rsInst.onChange = (state) => {
          const mode = state === 'a' ? 1 : 0;
          mod.setRetrigger(mode);
          if (!keyboardOSCSync.shouldIgnoreOSC()) {
            keyboardOSCSync.sendChange(side, 'retrigger', mode);
          }
        };
        knobRefs.retrigger = rsInst;
        if (rsInst.element) rsInst.element.dataset.switchName = 'retrigger';
      }

      app._keyboardKnobs[side] = knobRefs;
    };

    wireKeyboardColumn(upperKb, 'upper');
    wireKeyboardColumn(lowerKb, 'lower');

    // Otro aparato de la sala; el OSC no lo es
    const ajena = (quien) => ({ ajena: quien !== AQUI && quien !== OSC });
    pulsados.registrar('tecla', {
      pulsar(resto, velocity, quien) {
        const [side, note] = resto.split('/');
        const kbModule = app._keyboardModules[side];
        // Lazy start: arranca el módulo solo si no está iniciado
        if (!kbModule.isStarted) kbModule.start();
        kbModule.noteOn(Number(note), velocity, ajena(quien));
      },
      soltar(resto, _, quien) {
        const [side, note] = resto.split('/');
        app._keyboardModules[side].noteOff(Number(note), ajena(quien));
      }
    });

    // ── Las teclas de aquí: las del teclado en pantalla y las de un MIDI ──
    alCambiarTecla((clave, velocidad) => {
      const [, side, nota] = clave.split('/');
      // Lo que entra por OSC no pasa por aquí: no hay bucle que evitar
      if (velocidad > 0) {
        pulsados.pulsar(clave, velocidad);
        keyboardOSCSync.sendNoteOn(side, Number(nota), velocidad);
      } else {
        pulsados.soltar(clave);
        keyboardOSCSync.sendNoteOff(side, Number(nota));
      }
    });

    // ── Columnas 4-7: Sequencer Section ────────────────────────────────
    // Arriba Sequencer Output Range × 3 e Invertor/Buffer + Key 4; debajo
    // Slew Limiter × 3 y Option 1. Cada uno en su caja.

    // ── Helper: map knob name → sequencer param name ───────────────────
    const seqKnobNameMap = {
      'Voltage A': 'voltageA', 'Voltage B': 'voltageB', 'Voltage C': 'voltageC',
      'Voltage D': 'voltageD', 'Voltage E': 'voltageE', 'Voltage F': 'voltageF',
      'Key 1': 'key1', 'Key 2': 'key2', 'Key 3': 'key3', 'Key 4': 'key4'
    };
    const seqVoltageTooltip = getSequencerVoltageLevelTooltipInfo();
    const seqKeyTooltip = getSequencerKeyLevelTooltipInfo();
    const getSeqKnobTooltip = (pName) => pName?.startsWith('key') ? seqKeyTooltip : seqVoltageTooltip;

    // ── Helper: módulo con knobs apilados verticalmente (enlazados al
    //    secuenciador por su nombre, si lo son)
    const buildKnobColumn = (colId) => {
      const colDef = layout[colId];
      const frame = new ModuleFrame({
        id: `${colId}-module`,
        title: null,
        className: `panel4-placeholder panel4-${colId}`
      });
      const el = frame.createElement();
      if (colDef.knobs.some(k => seqKnobNameMap[k.name])) el.dataset.moduleName = 'Sequencer';
      if (colId === 'invertorBuffer') el.dataset.moduleName = 'Invertor/Buffer';
      applyBox(el, boxOf(colId));

      const knobsContainer = createControlsLayer('panel4-controls');

      for (const knobDef of colDef.knobs) {
        const paramName = seqKnobNameMap[knobDef.name];
        if (knobDef.type === 'vernier') {
          const { wrapper, knobInstance } = createPanel4Vernier();
          if (paramName && knobInstance) {
            app._sequencerKnobs[paramName] = knobInstance;
            knobInstance.onChange = (v) => {
              const dial = v * 10;
              app._sequencerModule?.setKnob(paramName, dial);
              sequencerOSCSync.sendKnobChange(paramName, dial);
            };
            knobInstance.getTooltipInfo = getSeqKnobTooltip(paramName);
            knobInstance.tooltipLabel = knobDef.name;
          }
          if (paramName) wrapper.dataset.knob = paramName;
          placeAtCenter(wrapper, knobDef, vernierKnobSize, `${colId} ${knobDef?.name ?? ''}`);
          knobsContainer.appendChild(wrapper);
        } else {
          const isBipolar = knobDef.type === 'bipolar';
          const delInvertor = colId === 'invertorBuffer' ? mandosDelInvertor[knobDef.name] : null;
          const knob = createKnob({
            size: '',
            showValue: false,
            centerColor: COLOR_MAP[knobDef.color] || '',
            svgSrc: isBipolar ? 'assets/knobs/knob-0-center.svg' : undefined,
            min: 0,
            max: 1,
            initial: isBipolar ? 0.5 : 0,
            scaleMin: isBipolar ? -5 : 0,
            scaleMax: isBipolar ? 5 : 10,
            angleOffset: isBipolar ? -150 : undefined,
            getTooltipInfo: paramName ? getSeqKnobTooltip(paramName) : undefined,
            onChange: paramName ? (v) => {
              const dial = isBipolar ? (v - 0.5) * 10 : v * 10;
              app._sequencerModule?.setKnob(paramName, dial);
              sequencerOSCSync.sendKnobChange(paramName, dial);
            } : undefined,
            ...(delInvertor && {
              min: delInvertor.cfg.min,
              max: delInvertor.cfg.max,
              initial: delInvertor.cfg.initial,
              pixelsForFullRange: delInvertor.cfg.pixelsForFullRange,
              getTooltipInfo: delInvertor.tooltip,
              tooltipLabel: knobDef.name,
              onChange: (v) => {
                delInvertor.aplicar(v);
                if (!invertorBufferOSCSync.shouldIgnoreOSC()) invertorBufferOSCSync.sendChange(delInvertor.key, v);
              }
            })
          });
          if (delInvertor) {
            app._invertorBufferUI.knobs[delInvertor.key] = knob.knobInstance;
            knob.wrapper.dataset.knob = delInvertor.key;
          }
          if (paramName && knob.knobInstance) {
            app._sequencerKnobs[paramName] = knob.knobInstance;
            knob.knobInstance.tooltipLabel = knobDef.name;
          }
          const stdSize = toNum(knobUI.standardKnobSize, 65);
          knob.knobEl.style.width = `${stdSize}px`;
          knob.knobEl.style.height = `${stdSize}px`;
          const inner = knob.knobEl.querySelector('.knob-inner');
          if (inner) {
            const pct = toNum(knobUI.knobInnerPct, 76);
            inner.style.width = `${pct}%`;
            inner.style.height = `${pct}%`;
          }
          if (paramName) knob.wrapper.dataset.knob = paramName;
          placeAtCenter(knob.wrapper, knobDef, stdKnobSize, `${colId} ${knobDef?.name ?? ''}`);
          knobsContainer.appendChild(knob.wrapper);
        }
      }

      frame.appendToContent(knobsContainer);
      applyModuleVisibility(el, blueprint, colId);
      host.appendChild(el);
      korFrames[colId] = frame;
    };

    for (const colId of ['seqOutputRangeL1', 'seqOutputRangeL2', 'seqOutputRangeL3', 'invertorBuffer', 'key4']) {
      buildKnobColumn(colId);
    }

    // ── Slew Limiters × 3 + Option 1 (marcos de un solo knob) ──────────
    for (const modId of ['slewLimiter1', 'slewLimiter2', 'slewLimiter3', 'option1']) {
      const modDef = layout[modId];
      const frame = new ModuleFrame({
        id: `${modId}-module`,
        title: null,
        className: `panel4-placeholder panel4-${modId}`
      });
      const el = frame.createElement();
      if (modId.startsWith('slewLimiter')) {
        el.dataset.moduleName = `Slew Limiter ${modId.slice(-1)}`;
      }
      applyBox(el, boxOf(modId));

      const knobsContainer = createControlsLayer('panel4-controls');

      for (const knobDef of modDef.knobs) {
        const wired = wiredPanel4Knobs[modId];
        const knob = wired ? createWiredPanel4Knob(knobDef, modId, wired) : createPanel4Knob(knobDef);
        const stdSize = toNum(knobUI.standardKnobSize, 65);
        knob.knobEl.style.width = `${stdSize}px`;
        knob.knobEl.style.height = `${stdSize}px`;
        const inner = knob.knobEl.querySelector('.knob-inner');
        if (inner) {
          const pct = toNum(knobUI.knobInnerPct, 76);
          inner.style.width = `${pct}%`;
          inner.style.height = `${pct}%`;
        }
        placeAtCenter(knob.wrapper, knobDef, stdKnobSize, `${modId} ${knobDef?.name ?? ''}`);
        knobsContainer.appendChild(knob.wrapper);
      }

      frame.appendToContent(knobsContainer);
      applyModuleVisibility(el, blueprint, modId);
      host.appendChild(el);
      korFrames[modId] = frame;
    }

    // ─────────────────────────────────────────────────────────────────────────
    // GUARDAR REFERENCIAS
    // ─────────────────────────────────────────────────────────────────────────

    app._panel4Data = {
      host,
      voltmeterFrames,
      voltmeters,
      seqFrame,
      korFrames
    };
  }


export function buildOscillatorPanel(panelIndex, panel, panelAudio, app) {
    if (!panel) return;

    // Contenedor principal: ocupa el panel entero; cada módulo va en su caja
    // absoluta { x, y, w, h } en px del panel (utils/panelBox.js).
    const host = document.createElement('div');
    host.id = `panel${panelIndex}Layout`;
    host.className = 'panel3-layout';
    
    // Visibilidad de marcos de módulos (desde blueprint)
    if (panel3Blueprint?.showFrames === false) {
      host.classList.add('hide-frames');
    }
    panel.appendElement(host);

    const oscUIDefaults = getOscillatorUIDefaults();

    // Slots de osciladores: cada uno con su caja en el blueprint
    // (oscIndex 0-based; la UI usa index 1-based).
    const oscillatorSlots = (panel3Blueprint?.oscillatorSlots || []).map(slot => ({
      index: slot.oscIndex + 1,
      box: requireBox(slot.box, `panel 3 osc ${slot.oscIndex + 1}`),
      slotUI: slot.ui || null     // overrides de UI por oscilador
    }));

    const oscComponents = oscillatorSlots.map(slot => {
      const oscIndex = slot.index - 1;  // Convertir de 1-based a 0-based
      const knobOptions = app._getPanelKnobOptions(panelIndex, oscIndex);
      const oscId = `panel${panelIndex}-osc-${slot.index}`;
      
      // Resolver UI para este oscilador: defaults + overrides del slot
      const oscUI = resolveOscillatorUI(oscUIDefaults, slot.slotUI);
      
      const osc = new SGME_Oscillator({
        id: oscId,
        title: `Osc ${slot.index}`,
        size: { width: slot.box.w, height: slot.box.h },
        knobGap: oscUI.knobGap,
        buttonSize: oscUI.buttonSize,
        buttonScale: oscUI.buttonScale,
        switchOffset: oscUI.switchOffset,
        knobSize: oscUI.knobSize,
        knobRowOffsetX: oscUI.knobRowOffsetX,
        knobRowOffsetY: oscUI.knobRowOffsetY,
        knobInnerPct: oscUI.knobInnerPct,
        knobOffsets: oscUI.knobOffsets,
        knobOptions,
        // Callback para recalcular frecuencia cuando cambia el switch HI/LO
        onRangeChange: (rangeState) => app._onOscRangeChange(panelIndex, oscIndex, rangeState)
      });
      const el = osc.createElement();
      applyBox(el, slot.box);
      
      // Añadir data-attribute para dormancy debug (solo Panel 3 usa índices 0-8)
      if (panelIndex === 3) {
        el.dataset.oscIndex = String(slot.index - 1);
      }
      
      host.appendChild(el);
      
      // Guardar referencia para serialización
      app._oscillatorUIs[oscId] = osc;
      
      return { osc, element: el, slot, oscIndex };
    });
    
    // ─────────────────────────────────────────────────────────────────────
    // SINCRONIZAR ESTADO DE AUDIO CON VALORES INICIALES DE UI
    // ─────────────────────────────────────────────────────────────────────
    // Los knobs se inicializan con valores de la config (ej: freq dial=5).
    // Debemos sincronizar el estado de audio para que coincida con la UI.
    // NO creamos nodos de audio aquí (eso se hace lazy en la matriz).
    // Solo actualizamos el estado interno que se usará cuando se creen los nodos.
    // ─────────────────────────────────────────────────────────────────────
    oscComponents.forEach(({ osc, oscIndex }) => {
      app._syncOscillatorStateFromUI(panelIndex, oscIndex, osc);
    });

    // Fila inferior: ruidos y Random CV (solo para Panel 3), cada uno en su
    // caja del blueprint, colgando del panel igual que los osciladores.
    let noiseModules = null;
    let noiseAudioModules = null;
    let randomCVAudio = null;
    
    if (panelIndex === 3) {
      const bottomLayout = panel3Blueprint?.layout || {};
      const placeBottomModule = (el, name, ui) => {
        applyBox(el, requireBox(bottomLayout[name]?.box, `panel 3 ${name}`));
        const pad = ui.padding;
        if (pad) el.style.padding = `${pad.top}px ${pad.right}px ${pad.bottom}px ${pad.left}px`;
        host.appendChild(el);
      };
      
      // Leer configuración de módulos desde los configs de módulos
      const noise1Cfg = noiseConfig.noise1 || {};
      const noise2Cfg = noiseConfig.noise2 || {};
      const randomCVCfg = randomVoltageConfig || {};
      
      // ─────────────────────────────────────────────────────────────────────
      // Crear módulos de audio para Noise Generators
      // Los módulos se inicializan bajo demanda cuando el usuario interactúa
      // con la matriz (después del user gesture que activa el AudioContext)
      // ─────────────────────────────────────────────────────────────────────
      const nuevoRuido = ({ id, knobs }) => new NoiseModule(app.engine, id, {
        initialColour: knobs.colour.initial,
        initialLevel: knobs.level.initial
      });
      const noise1Audio = nuevoRuido(noise1Cfg);
      const noise2Audio = nuevoRuido(noise2Cfg);
      
      // NO llamar start() aquí - se hace lazy en _handlePanel5AudioToggle
      // cuando el usuario hace click en la matriz (después del user gesture)
      
      noiseAudioModules = { noise1: noise1Audio, noise2: noise2Audio };
      
      // ─────────────────────────────────────────────────────────────────────
      // Crear UI con callbacks vinculados a audio
      // ─────────────────────────────────────────────────────────────────────
      
      // Tooltips para knobs del noise generator
      const noiseColourTooltip = getNoiseColourTooltipInfo();
      const { agc, salida } = noiseConfig.circuito;
      const noiseLevelTooltip = getNoiseLevelTooltipInfo(agc.nivel / 1.72 * 6 * salida.ganancia, noiseConfig.levelLogBase);
      
      // Resolver UI config del blueprint para noise generators
      const noiseUIDefaults = getNoiseUIDefaults();
      const noise1BlueprintUI = panel3Blueprint?.modules?.noise1?.ui || {};
      const noise2BlueprintUI = panel3Blueprint?.modules?.noise2?.ui || {};
      const noise1UI = resolveModuleUI(noiseUIDefaults, noise1BlueprintUI);
      const noise2UI = resolveModuleUI(noiseUIDefaults, noise2BlueprintUI);

      // Noise Generator 1 UI
      const noise1Id = noise1Cfg.id || 'panel3-noise-1';
      const noise1 = new NoiseGenerator({
        id: noise1Id,
        title: noise1Cfg.title || 'Noise 1',
        knobOptions: {
          colour: {
            ...noise1Cfg.knobs?.colour,
            onChange: (value) => {
              noise1Audio.setColour(value);
              if (!noiseGeneratorOSCSync.shouldIgnoreOSC()) {
                noiseGeneratorOSCSync.sendColourChange(0, value);
              }
            },
            getTooltipInfo: noiseColourTooltip
          },
          level: {
            ...noise1Cfg.knobs?.level,
            onChange: (value) => {
              noise1Audio.setLevel(value);
              if (!noiseGeneratorOSCSync.shouldIgnoreOSC()) {
                noiseGeneratorOSCSync.sendLevelChange(0, value);
              }
            },
            getTooltipInfo: noiseLevelTooltip
          }
        },
        ...noise1UI
      });
      placeBottomModule(noise1.createElement(), 'noise1', noise1UI);
      app._noiseUIs[noise1Id] = noise1;
      
      // Noise Generator 2 UI
      const noise2Id = noise2Cfg.id || 'panel3-noise-2';
      const noise2 = new NoiseGenerator({
        id: noise2Id,
        title: noise2Cfg.title || 'Noise 2',
        knobOptions: {
          colour: {
            ...noise2Cfg.knobs?.colour,
            onChange: (value) => {
              noise2Audio.setColour(value);
              if (!noiseGeneratorOSCSync.shouldIgnoreOSC()) {
                noiseGeneratorOSCSync.sendColourChange(1, value);
              }
            },
            getTooltipInfo: noiseColourTooltip
          },
          level: {
            ...noise2Cfg.knobs?.level,
            onChange: (value) => {
              noise2Audio.setLevel(value);
              if (!noiseGeneratorOSCSync.shouldIgnoreOSC()) {
                noiseGeneratorOSCSync.sendLevelChange(1, value);
              }
            },
            getTooltipInfo: noiseLevelTooltip
          }
        },
        ...noise2UI
      });
      placeBottomModule(noise2.createElement(), 'noise2', noise2UI);
      app._noiseUIs[noise2Id] = noise2;
      
      // ─────────────────────────────────────────────────────────────────────
      // Random Control Voltage Generator (placa PC-21, D100-21 C1)
      // ─────────────────────────────────────────────────────────────────────
      
      // Crear módulo de audio
      randomCVAudio = new RandomCVModule(app.engine, 'panel3-random-cv');
      
      // Tooltips para knobs del Random CV
      const { reloj, tensiones, key: circuitoKey } = randomVoltageConfig.circuito;
      const rvgMeanTooltip = getRandomCVMeanTooltipInfo(reloj);
      const rvgVarianceTooltip = getRandomCVVarianceTooltipInfo();
      const rvgVoltageLevelTooltip = getRandomCVVoltageLevelTooltipInfo(tensiones.maxima, randomVoltageConfig.levelLogBase);
      const rvgKeyTooltip = getRandomCVKeyTooltipInfo(circuitoKey);
      
      // Resolver UI config del blueprint para random CV
      const randomCVUIDefaults = getRandomCVUIDefaults();
      const randomCVBlueprintUI = panel3Blueprint?.modules?.randomCV?.ui || {};
      const randomCVResolvedUI = resolveModuleUI(randomCVUIDefaults, randomCVBlueprintUI);
      
      const randomCVId = randomCVCfg.id || 'panel3-random-cv';
      const randomCV = new RandomVoltage({
        id: randomCVId,
        title: randomCVCfg.title || 'Random Control Voltage',
        knobOptions: {
          mean: {
            ...randomCVCfg.knobs?.mean,
            onChange: (value) => {
              randomCVAudio.setMean(value);
              if (!randomCVOSCSync.shouldIgnoreOSC()) {
                randomCVOSCSync.sendChange('mean', value);
              }
            },
            getTooltipInfo: rvgMeanTooltip
          },
          variance: {
            ...randomCVCfg.knobs?.variance,
            onChange: (value) => {
              randomCVAudio.setVariance(value);
              if (!randomCVOSCSync.shouldIgnoreOSC()) {
                randomCVOSCSync.sendChange('variance', value);
              }
            },
            getTooltipInfo: rvgVarianceTooltip
          },
          voltage1: {
            ...randomCVCfg.knobs?.voltage1,
            onChange: (value) => {
              randomCVAudio.setVoltage1Level(value);
              if (!randomCVOSCSync.shouldIgnoreOSC()) {
                randomCVOSCSync.sendChange('voltage1', value);
              }
            },
            getTooltipInfo: rvgVoltageLevelTooltip
          },
          voltage2: {
            ...randomCVCfg.knobs?.voltage2,
            onChange: (value) => {
              randomCVAudio.setVoltage2Level(value);
              if (!randomCVOSCSync.shouldIgnoreOSC()) {
                randomCVOSCSync.sendChange('voltage2', value);
              }
            },
            getTooltipInfo: rvgVoltageLevelTooltip
          },
          key: {
            ...randomCVCfg.knobs?.key,
            onChange: (value) => {
              randomCVAudio.setKeyLevel(value);
              if (!randomCVOSCSync.shouldIgnoreOSC()) {
                randomCVOSCSync.sendChange('key', value);
              }
            },
            getTooltipInfo: rvgKeyTooltip
          }
        },
        ...randomCVResolvedUI
      });
      app._randomVoltageUIs[randomCVId] = randomCV;
      const randomCVEl = randomCV.createElement();
      applyModuleVisibility(randomCVEl, panel3Blueprint, 'randomCV');
      placeBottomModule(randomCVEl, 'randomCV', randomCVResolvedUI);
      
      noiseModules = { noise1, noise2, randomCV };
    }

    // Guardar datos del panel (los usan el ruteo, la dormancia y OSC)
    app[`_panel${panelIndex}LayoutData`] = {
      host,
      oscillatorSlots,
      oscComponents,
      noiseModules,
      noiseAudioModules,
      randomCVAudio
    };
    panelAudio.nodes = new Array(oscComponents.length).fill(null);
  }


export function initSignalFlowHighlighter(app) {
    const signalFlowBinding = keyboardShortcuts.get('signalFlow');
    
    app._signalFlowHighlighter = new SignalFlowHighlighter({
      panel5Routing: app._panel3Routing,
      panel6Routing: app._panel6Routing,
      matrixAudio: app.largeMatrixAudio,
      matrixControl: app.largeMatrixControl
    });
    
    // Configurar la tecla modificadora según el shortcut
    if (signalFlowBinding?.key) {
      app._signalFlowHighlighter.setModifierKey(signalFlowBinding.key);
    }
    
    app._signalFlowHighlighter.init();
    
    // Escuchar cambios de tecla modificadora desde settings
    document.addEventListener('synth:signalFlowKeyChanged', (e) => {
      if (e.detail?.key) {
        app._signalFlowHighlighter.setModifierKey(e.detail.key);
      }
    });
    
    // Escuchar cambios de modo (con/sin modificador) desde settings
    document.addEventListener('synth:signalFlowModeChanged', (e) => {
      if (typeof e.detail?.requireModifier === 'boolean') {
        app._signalFlowHighlighter.setRequireModifier(e.detail.requireModifier);
      }
    });
    
    // Escuchar activación/desactivación desde settings
    document.addEventListener('synth:signalFlowEnabledChanged', (e) => {
      if (typeof e.detail?.enabled === 'boolean') {
        app._signalFlowHighlighter.setEnabled(e.detail.enabled);
      }
    });
  }


export function buildLargeMatrices(app) {
    app.panel5MatrixEl = app.panel5.addSection({ id: 'panel5Matrix', type: 'matrix' });
    app.panel6MatrixEl = app.panel6.addSection({ id: 'panel6Matrix', type: 'matrix' });

    // El marco de cada matriz en su caja, en px del panel (utils/panelBox.js).
    const LARGE_MATRIX_BOX_PANEL5 = requireBox(panel5AudioBlueprint.ui.box, 'panel 5: marco de la matriz');
    const LARGE_MATRIX_BOX_PANEL6 = requireBox(panel6ControlBlueprint.ui.box, 'panel 6: marco de la matriz');

    // Compile blueprints to get routing maps for tooltips and hidden pins
    const panel5Maps = compilePanelBlueprintMappings(panel5AudioBlueprint);
    const panel6Maps = compilePanelBlueprintMappings(panel6ControlBlueprint);

    const { hiddenCols: HIDDEN_COLS_PANEL5, hiddenRows: HIDDEN_ROWS_PANEL5 } = panel5Maps;
    const { hiddenCols: HIDDEN_COLS_PANEL6, hiddenRows: HIDDEN_ROWS_PANEL6 } = panel6Maps;

    // Función para determinar color por defecto dinámico (osciloscopio = RED)
    const getPanel5DefaultColor = (row, col) => {
      const dest = panel5Maps.destMap.get(col);
      if (dest?.kind === 'oscilloscope') return 'RED';
      return null;  // Usa el default del panel (WHITE)
    };
    
    const getPanel6DefaultColor = (row, col) => {
      const dest = panel6Maps.destMap.get(col);
      if (dest?.kind === 'oscilloscope') return 'RED';
      return null;  // Usa el default del panel (GREY)
    };

    app.largeMatrixAudio = new LargeMatrix(app.panel5MatrixEl, {
      rows: panel5AudioBlueprint.grid.rows,
      cols: panel5AudioBlueprint.grid.cols,
      box: LARGE_MATRIX_BOX_PANEL5,
      hiddenCols: HIDDEN_COLS_PANEL5,
      hiddenRows: HIDDEN_ROWS_PANEL5,
      sourceMap: panel5Maps.sourceMap,
      destMap: panel5Maps.destMap,
      panelId: 'panel-5',
      defaultPinColor: 'WHITE',  // Audio: pin blanco por defecto
      getDefaultPinColor: getPanel5DefaultColor
    });

    app.largeMatrixControl = new LargeMatrix(app.panel6MatrixEl, {
      rows: panel6ControlBlueprint.grid.rows,
      cols: panel6ControlBlueprint.grid.cols,
      box: LARGE_MATRIX_BOX_PANEL6,
      hiddenCols: HIDDEN_COLS_PANEL6,
      hiddenRows: HIDDEN_ROWS_PANEL6,
      sourceMap: panel6Maps.sourceMap,
      destMap: panel6Maps.destMap,
      panelId: 'panel-6',
      defaultPinColor: 'GREY',  // Control: pin gris (100k), que no desafina el 1 V/octava
      getDefaultPinColor: getPanel6DefaultColor
    });

    app.largeMatrixAudio.build();
    app.largeMatrixControl.build();

    // Cabeceras fijas y luz de fila y columna (ui/cabecerasMatriz.js): las
    // franjas son ventanas al fondo de cada panel, el mismo que pone app.js.
    iniciarCabecerasMatrices([
      { panel: document.getElementById('panel-5'), matriz: app.largeMatrixAudio, numero: 5, urlFondo: './assets/panels/panel5_bg.svg' },
      { panel: document.getElementById('panel-6'), matriz: app.largeMatrixControl, numero: 6, urlFondo: './assets/panels/panel6_bg.svg' }
    ], {
      textos: () => ({ activar: t('matrix.headers.fix'), desactivar: t('matrix.headers.unfix') })
    });
    
    // ─────────────────────────────────────────────────────────────────────────
    // PIN CONTEXT DETECTION
    // ─────────────────────────────────────────────────────────────────────────
    // Determina el contexto de un pin para usar el color correcto.
    // Contextos: 'audio', 'control', 'oscilloscope'
    //
    app.largeMatrixAudio.getPinContext = (row, col) => {
      const dest = panel5Maps.destMap.get(col);
      if (dest?.kind === 'oscilloscope') return 'oscilloscope';
      return 'audio';
    };
    
    app.largeMatrixControl.getPinContext = (row, col) => {
      const dest = panel6Maps.destMap.get(col);
      if (dest?.kind === 'oscilloscope') return 'oscilloscope';
      return 'control';
    };
    
    // ─────────────────────────────────────────────────────────────────────────
    // PIN COLOR CHANGE CALLBACK
    // ─────────────────────────────────────────────────────────────────────────
    // Cuando el usuario cambia el color de un pin activo, actualizar:
    // 1. La frecuencia de corte del filtro RC (emula cambio de resistencia)
    // 2. La ganancia (fórmula de tierra virtual Rf/Rpin)
    //
    app.largeMatrixAudio.onPinColorChange = (row, col, color) => cambiarColorPin('audio', row, col, color, app);
    app.largeMatrixControl.onPinColorChange = (row, col, color) => cambiarColorPin('control', row, col, color, app);
    app.largeMatrixAudio.onPinRechazado = (row, col) => pinRechazado('audio', app._panel3Routing, row, col);
    app.largeMatrixControl.onPinRechazado = (row, col) => pinRechazado('control', app._panel6Routing, row, col);

    // ─────────────────────────────────────────────────────────────────────────
    // INACTIVE PINS VISIBILITY
    // ─────────────────────────────────────────────────────────────────────────
    // Apply initial preference for inactive pins (dim by default).
    // Listen for changes to update in real-time.
    //
    const savedShowInactive = localStorage.getItem(STORAGE_KEYS.SHOW_INACTIVE_PINS) === 'true';
    app.largeMatrixAudio.setShowInactivePins(savedShowInactive);
    app.largeMatrixControl.setShowInactivePins(savedShowInactive);
    
    document.addEventListener('synth:showInactivePinsChange', (e) => {
      const show = e.detail?.show ?? false;
      app.largeMatrixAudio?.setShowInactivePins(show);
      app.largeMatrixControl?.setShowInactivePins(show);
    });

    // ─────────────────────────────────────────────────────────────────────────
    // MATRIX PIN TOOLTIPS
    // ─────────────────────────────────────────────────────────────────────────
    // Attach tooltip system to both matrices.
    // Tooltips show "Source → Destination" on hover (desktop) or tap (mobile).
    // Uses sourceMap/destMap from compiled blueprints for label generation.
    //
    const tooltip = getSharedTooltip();
    tooltip.attachToMatrix(app.panel5MatrixEl, {
      sourceMap: panel5Maps.sourceMap,
      destMap: panel5Maps.destMap,
      rowBase: panel5Maps.rowBase,
      colBase: panel5Maps.colBase
    });
    tooltip.attachToMatrix(app.panel6MatrixEl, {
      sourceMap: panel6Maps.sourceMap,
      destMap: panel6Maps.destMap,
      rowBase: panel6Maps.rowBase,
      colBase: panel6Maps.colBase
    });
  }

