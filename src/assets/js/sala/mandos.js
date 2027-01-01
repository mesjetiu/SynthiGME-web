/**
 * Los mandos del Synthi que comparte la sala: todo lo que se guarda en un patch
 * menos los pines, y la nota que retiene cada teclado, que no se guarda. Cada
 * uno, con su clave, cómo se lee, cómo se pone y en qué sitio del patch va.
 *
 *   osc/<1-12>/<mando|range>      ruido/<1-2>/<mando>     azar/<mando>
 *   env/<1-3>/<mando>             lp|hp/<1-4>/<mando>     anillo/<1-3>/level
 *   reverb/<mando>                eco/<mando>             octava/<1-8>
 *   entrada/<1-8>                 envio|retorno/<1-4>/level
 *   osciloscopio/<mando>          frecuencimetro/<mando>  pvc/range
 *   voltimetro/<1-8>              slew/<1-3>/rate         seguidor/<1-2>/level
 *   invertor/<gain|offset>
 *   teclado/<upper|lower>/<mando> teclado/<upper|lower>/retenida
 *   secuenciador/<mando>          secuenciador/palanca/<nombre>
 *   secuenciador/memoria/<0-63>   lo grabado, de 16 en 16 pasos
 *   joystick/<left|right>/<x|y|rangeX|rangeY>
 *   salida/<1-8>/<level|filter|pan|power>
 *
 * El valor que viaja es el que guarda el patch, salvo lo grabado: ahí va entero en
 * un texto, y aquí a trozos, para que grabar un paso no mande los 1024. Las claves no se cambian: son
 * el idioma común de aparatos que pueden tener versiones distintas.
 *
 * @module sala/mandos
 * @see /SALA-DISTRIBUIDA.md
 */

import { retenidaValida } from '../modules/keyboard.js';
import { bloqueValido, BLOQUES } from '../core/memoriaSecuenciador.js';
import { keyboardConfig, pitchToVoltageConverterConfig, sequencerConfig, joystickConfig, outputChannelConfig } from '../configs/index.js';

/** Mandos del oscilador, en el orden de SGME_Oscillator.knobs. */
export const PARAMETROS = ['pulseLevel', 'pulseWidth', 'sineLevel', 'sineSymmetry', 'triangleLevel', 'sawtoothLevel', 'frequency'];

const numero = (v) => typeof v === 'number' && Number.isFinite(v);
const entre = (v, min, max) => Math.max(min, Math.min(max, v));

/**
 * @typedef {Object} Mando
 * @property {() => *} leer
 * @property {(valor: *) => void} poner - sin avisar de que se ha tocado algo
 * @property {(valor: *) => boolean} vale
 * @property {() => boolean} cogido - hay un dedo moviéndolo: no se le arranca
 * @property {() => Element|null} el - lo que destella, y lo que ilumina un tutorial; null si ya destella él
 * @property {Array<string|number>|null} ruta - su sitio en el patch, dentro de «modules»; null si no se guarda
 */

/** Un mando que guarda en el patch su propio valor. */
function perilla(knob, ruta) {
  return {
    leer: () => knob.getValue(),
    poner: (v) => knob.setValue(v, { avisar: false }),
    sonar: knob.sonar && ((v) => knob.sonar(v)),
    vale: numero,
    cogido: () => !!knob.dragging,
    // Los botones y deslizantes del Gould destellan solos
    el: () => ('dragging' in knob ? knob.rootEl : null),
    ruta
  };
}

/** Un mando de 0 a 1 cuyo módulo, y el patch, trabajan en la escala del dial. */
function perillaConEscala(knob, leer, { min = 0, max = 10 } = {}, ruta) {
  return { ...perilla(knob, ruta), leer, poner: (v) => knob.setValue((v - min) / (max - min), { avisar: false }) };
}

/** Un interruptor. */
function palanca(leer, poner, vale, ruta, el = () => null) {
  return { leer, poner, vale, cogido: () => false, el, ruta };
}

/** Un módulo con sus mandos en un objeto `knobs`. */
function* deModulo(clave, ui, ruta) {
  for (const [k, knob] of Object.entries(ui?.knobs ?? {})) yield [`${clave}/${k}`, perilla(knob, [...ruta, k])];
}

const boleano = (v) => typeof v === 'boolean';

function* todos(app) {
  const serie = function* (n, fn) { for (let i = 1; i <= n; i++) yield* fn(i); };

  // Panel 3 (y 3b): osciladores, ruido y tensiones al azar
  yield* serie(12, function* (n) {
    const id = `panel3-osc-${n}`;
    const ui = app._oscillatorUIs?.[id];
    if (!ui) return;
    for (const [i, p] of PARAMETROS.entries()) {
      if (ui.knobs[i]) yield [`osc/${n}/${p}`, perilla(ui.knobs[i], ['oscillators', id, 'knobs', i])];
    }
    yield [`osc/${n}/range`, palanca(() => ui.rangeState, (v) => ui.ponerRango(v),
      (v) => v === 'hi' || v === 'lo', ['oscillators', id, 'rangeState'], () => ui.rangeEl ?? null)];
  });
  yield* serie(2, (n) => deModulo(`ruido/${n}`, app._noiseUIs?.[`panel3-noise-${n}`], ['noise', `panel3-noise-${n}`]));
  yield* deModulo('azar', app._randomVoltageUIs?.['panel3-random-cv'], ['randomVoltage', 'panel3-random-cv']);

  // Panel 1
  yield* serie(3, (n) => deModulo(`env/${n}`, app._envelopeShaperUIs?.[`envelopeShaper${n}`], ['envelopeShaper', `envelopeShaper${n}`]));
  for (const tipo of ['lp', 'hp']) {
    yield* serie(4, (n) => deModulo(`${tipo}/${n}`, app._panel1FilterUIs?.[`f${tipo}${n}-module`], ['filters', `f${tipo}${n}`]));
  }
  yield* serie(3, (n) => deModulo(`anillo/${n}`, app._panel1RingModUIs?.[`ringModulator${n}`], ['ringModulators', `ringModulator${n}`]));
  yield* deModulo('reverb', app._panel1ReverbUI, ['reverberation']);
  yield* deModulo('eco', app._panel1EchoUI, ['echo']);

  // Panel 2
  for (const [k, control] of Object.entries(app._oscilloscopeUI?.controls ?? {})) {
    yield [`osciloscopio/${k}`, perilla(control, ['oscilloscope', k])];
  }
  yield* deModulo('frecuencimetro', app._frequencyMeterUI, ['frequencyMeter']);
  for (const [i, knob] of (app._octaveFilterBankUI?.knobs ?? []).entries()) {
    yield [`octava/${i + 1}`, perilla(knob, ['octaveFilterBank', 'levels', i])];
  }
  for (const [i, knob] of (app._inputAmplifierUIs?.['input-amplifiers']?.knobs ?? []).entries()) {
    yield [`entrada/${i + 1}`, perilla(knob, ['inputAmplifiers', 'input-amplifiers', 'levels', i])];
  }
  yield* serie(4, (n) => deModulo(`envio/${n}`, app._treatmentSendUIs?.[`extTreatmentSend${n}-module`], ['treatmentSends', `extTreatmentSend${n}-module`]));
  yield* serie(4, (n) => deModulo(`retorno/${n}`, app._treatmentReturnUIs?.[`extTreatmentReturn${n}-module`], ['treatmentReturns', `extTreatmentReturn${n}-module`]));

  // Panel 4
  yield* serie(8, function* (n) {
    const vm = app._panel4Data?.voltmeters?.[`voltmeter${n}`];
    if (vm) {
      yield [`voltimetro/${n}`, palanca(() => vm.serialize().mode, (mode) => vm.deserialize({ mode }),
        (v) => v === 'signal' || v === 'control', ['voltmeters', `voltmeter${n}`, 'mode'])];
    }
  });
  yield* serie(3, (n) => deModulo(`slew/${n}`, app._slewLimiterUIs?.[`slewLimiter${n}-module`], ['slewLimiters', `slewLimiter${n}-module`]));
  yield* serie(2, (n) => deModulo(`seguidor/${n}`, app._envelopeFollowerUIs?.[`envelopeFollower${n}-module`], ['envelopeFollowers', `envelopeFollower${n}-module`]));
  yield* deModulo('invertor', app._invertorBufferUI, ['invertorBuffer']);
  if (app._pvcModule && app._pvcKnobs?.range) {
    yield ['pvc/range', perillaConEscala(app._pvcKnobs.range, () => app._pvcModule.values.range,
      pitchToVoltageConverterConfig.knobs.range, ['pitchToVoltageConverter', 'range'])];
  }
  for (const [lado, modulo] of Object.entries(app._keyboardModules ?? {})) {
    const { retrigger, ...perillas } = app._keyboardKnobs?.[lado] ?? {};
    for (const [k, knob] of Object.entries(perillas)) {
      yield [`teclado/${lado}/${k}`, perillaConEscala(knob, () => modulo.values[k], keyboardConfig.knobs[k], ['keyboards', lado, k])];
    }
    if (retrigger) {
      yield [`teclado/${lado}/retrigger`, palanca(() => modulo.values.retrigger, (v) => {
        modulo.setRetrigger(v);
        retrigger.setState(v === 1 ? 'a' : 'b');
      }, (v) => v === 0 || v === 1, ['keyboards', lado, 'retrigger'], () => retrigger.element ?? null)];
    }
    yield [`teclado/${lado}/retenida`, palanca(() => modulo.retenida, (v) => modulo.ponerRetenida(v), retenidaValida, null)];
  }

  // Panel 7
  const sec = app._sequencerModule;
  if (sec) {
    for (const [k, knob] of Object.entries(app._sequencerKnobs ?? {})) {
      yield [`secuenciador/${k}`, perillaConEscala(knob, () => sec.values[k], sequencerConfig.knobs[k], ['sequencer', 'values', k])];
    }
    for (const [k, ui] of Object.entries(app._sequencerSwitchUIs ?? {})) {
      yield [`secuenciador/palanca/${k}`, palanca(() => sec.switches[k], (v) => { sec.setSwitch(k, v); ui.setState(v); },
        boleano, ['sequencer', 'switches', k], () => ui.el ?? null)];
    }
    for (let i = 0; i < BLOQUES; i++) {
      yield [`secuenciador/memoria/${i}`, palanca(() => sec.getBloque(i), (v) => sec.setBloque(i, v), bloqueValido, null)];
    }
  }
  for (const [lado, modulo] of Object.entries(app._joystickModules ?? {})) {
    const pad = app._joystickUIs?.[`joystick-${lado}`]?.padEl;
    for (const eje of ['x', 'y']) {
      yield [`joystick/${lado}/${eje}`, {
        leer: () => (eje === 'x' ? modulo.getX() : modulo.getY()),
        poner: (v) => {
          modulo.setPosition(eje === 'x' ? v : modulo.getX(), eje === 'y' ? v : modulo.getY());
          pad?._joystickUpdateHandle?.(modulo.getX(), modulo.getY());
        },
        vale: numero,
        cogido: () => !!pad?._joystickCogido?.(),
        el: () => pad ?? null,
        ruta: ['joysticks', lado, eje]
      }];
    }
    for (const rango of ['rangeX', 'rangeY']) {
      const knob = app._joystickKnobs?.[lado]?.[rango]?.knobInstance;
      if (knob) {
        yield [`joystick/${lado}/${rango}`, perillaConEscala(knob, () => (rango === 'rangeX' ? modulo.getRangeX() : modulo.getRangeY()),
          { ...joystickConfig[lado]?.knobs?.[rango], min: 0 }, ['joysticks', lado, rango])];
      }
    }
  }
  const { min = 0, max = 10 } = outputChannelConfig.faders.level;
  for (const [i, canal] of (app._outputFadersModule?.channels ?? []).entries()) {
    const ruta = (k) => ['outputFaders', 'channels', i, k];
    yield [`salida/${i + 1}/level`, {
      leer: () => canal.values.level,
      poner: (v) => canal.ponerNivel(entre(v, min, max)),
      sonar: (v) => canal.sonarNivel(entre(v, min, max)),
      vale: numero,
      cogido: () => canal.faderCogido,
      el: () => canal._sliderWrapEl ?? null,
      ruta: ruta('level')
    }];
    if (canal.filterKnobUI) yield [`salida/${i + 1}/filter`, perilla(canal.filterKnobUI, ruta('filter'))];
    if (canal.panKnobUI) yield [`salida/${i + 1}/pan`, perilla(canal.panKnobUI, ruta('pan'))];
    yield [`salida/${i + 1}/power`, palanca(() => canal.values.power, (v) => canal.ponerEncendido(v),
      boleano, ruta('power'), () => canal.powerSwitch)];
  }
}

/** Los mandos de este Synthi. @returns {Map<string, Mando>} */
export function mandosDe(app) {
  return new Map(todos(app));
}

/** Pone un valor en su sitio de un patch; si ese sitio no existe, nada. */
export function ponerEnRuta(estado, ruta, valor) {
  let sitio = estado.modules;
  for (const paso of ruta.slice(0, -1)) sitio = sitio?.[paso];
  if (sitio && typeof sitio === 'object') sitio[ruta.at(-1)] = valor;
}
