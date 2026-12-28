/**
 * Gestión del estado de osciladores SGME.
 * 
 * Funciones para crear, mantener y aplicar estado de osciladores
 * a nodos de audio (worklets o nativos).
 * 
 * @module core/oscillatorState
 */

import { frecuenciaPedida, limitesDeFrecuencia, cicloDelPulso, BASE_LOG_NIVEL } from '../utils/osciladorD100.js';
import { dialToLogGain } from '../utils/audioConversions.js';
import { oscillatorConfig } from '../configs/index.js';

/**
 * Estado de un oscilador, ya en lo que entiende el worklet (no en posiciones de mando).
 * @typedef {Object} OscillatorNodeState
 * @property {number} freq - Hz que pide el mando, sin suelo ni techo
 * @property {boolean} rangeLow - Margen LO
 * @property {number} oscLevel - Ganancia del seno (0-1)
 * @property {number} sawLevel - Ganancia de la sierra (0-1)
 * @property {number} triLevel - Ganancia del triángulo (0-1)
 * @property {number} pulseLevel - Ganancia del pulso (0-1)
 * @property {number} pulseWidth - Fracción del ciclo arriba; fuera de 0-1 no hay onda
 * @property {number} sineSymmetry - Mando de forma del seno (0-1)
 */

/** Ganancia que da un mando de nivel (0-1): son logarítmicos (D100-02 W). */
export function nivelDeMando(value) {
  return dialToLogGain(value * 10, BASE_LOG_NIVEL);
}

/**
 * Pasa las posiciones de los mandos a estado.
 *
 * @param {number[]} knobs - [pulso, ancho, seno, forma, triángulo, sierra] de 0 a 1 y frecuencia de 0 a 10
 * @param {boolean} [rangeLow=false] - Margen LO
 * @returns {OscillatorNodeState}
 */
export function estadoDesdeMandos(knobs, rangeLow = false) {
  const [pulso = 0, ancho = 0.55, seno = 0, forma = 0.5, triangulo = 0, sierra = 0, frecuencia = 6] = knobs;
  return {
    freq: frecuenciaPedida(frecuencia, { rangeLow }),
    rangeLow,
    oscLevel: nivelDeMando(seno),
    sawLevel: nivelDeMando(sierra),
    triLevel: nivelDeMando(triangulo),
    pulseLevel: nivelDeMando(pulso),
    pulseWidth: cicloDelPulso(ancho * 10),
    sineSymmetry: forma
  };
}

/**
 * Estado inicial de un oscilador, desde la configuración de sus mandos.
 *
 * @param {Object} [knobsConfig] - Por defecto, oscillatorConfig.defaults.knobs
 * @param {boolean} [rangeLow=false] - Margen LO
 * @returns {OscillatorNodeState}
 */
export function createInitialOscState(knobsConfig = null, rangeLow = false) {
  const knobs = knobsConfig || oscillatorConfig?.defaults?.knobs || {};
  return estadoDesdeMandos(
    ['pulseLevel', 'pulseWidth', 'sineLevel', 'sineSymmetry', 'triangleLevel', 'sawtoothLevel', 'frequency']
      .map(name => knobs[name]?.initial),
    rangeLow
  );
}

/**
 * Obtiene o crea el estado de un oscilador en un panel de audio.
 * 
 * @param {Object} panelAudio - Objeto de audio del panel
 * @param {number} index - Índice del oscilador
 * @param {Object} [options] - Opciones de inicialización
 * @param {Object} [options.knobsConfig] - Config de knobs para valores iniciales
 * @param {boolean} [options.rangeLow=false] - Si el oscilador está en rango LO
 * @returns {OscillatorNodeState} Estado del oscilador
 */
export function getOrCreateOscState(panelAudio, index, options = {}) {
  panelAudio.state = panelAudio.state || [];
  let state = panelAudio.state[index];
  if (!state) {
    // Crear estado inicial desde configuración
    state = createInitialOscState(options.knobsConfig, options.rangeLow);
    panelAudio.state[index] = state;
  }
  return state;
}

/**
 * Aplica el estado de un oscilador a sus nodos de audio de forma inmediata.
 * Soporta tanto osciladores worklet como nativos.
 * 
 * Los try-catch protegen contra estados inválidos de AudioParam
 * (nodo no iniciado, contexto cerrado, etc.).
 * 
 * @param {Object} node - Nodo de audio del oscilador
 * @param {OscillatorNodeState} state - Estado a aplicar
 * @param {AudioContext} ctx - Contexto de audio
 */
export function applyOscStateImmediate(node, state, ctx) {
  if (!node || !state || !ctx) return;
  const now = ctx.currentTime;

  // Sine oscillator - puede ser worklet o nativo
  if (node.osc && Number.isFinite(state.freq)) {
    try {
      if (node._useWorklet && node.osc.setFrequency) {
        // El margen, detrás: con él salta el worklet, a la frecuencia que ya tenga (app.js, _updatePanelOscFreq)
        node.osc.setFrequency(state.freq);
        node.osc.setFrequencyLimits?.(limitesDeFrecuencia(state.rangeLow));
      } else if (node.osc.frequency) {
        node.osc.frequency.cancelScheduledValues(now);
        node.osc.frequency.setValueAtTime(state.freq, now);
      }
    } catch { /* AudioParam puede no estar listo */ }
  }

  // Sawtooth oscillator
  if (node.sawOsc && node.sawOsc.frequency && Number.isFinite(state.freq)) {
    try {
      node.sawOsc.frequency.cancelScheduledValues(now);
      node.sawOsc.frequency.setValueAtTime(state.freq, now);
    } catch { /* AudioParam puede no estar listo */ }
  }

  // Sine gain
  if (node.gain && node.gain.gain && Number.isFinite(state.oscLevel)) {
    try {
      node.gain.gain.cancelScheduledValues(now);
      node.gain.gain.setValueAtTime(state.oscLevel, now);
    } catch { /* AudioParam puede no estar listo */ }
  }

  // Sawtooth gain
  if (node.sawGain && node.sawGain.gain && Number.isFinite(state.sawLevel)) {
    try {
      node.sawGain.gain.cancelScheduledValues(now);
      node.sawGain.gain.setValueAtTime(state.sawLevel, now);
    } catch { /* AudioParam puede no estar listo */ }
  }

  // Triangle oscillator
  if (node.triOsc && node.triOsc.frequency && Number.isFinite(state.freq)) {
    try {
      node.triOsc.frequency.cancelScheduledValues(now);
      node.triOsc.frequency.setValueAtTime(state.freq, now);
    } catch { /* AudioParam puede no estar listo */ }
  }

  // Triangle gain
  if (node.triGain && node.triGain.gain && Number.isFinite(state.triLevel)) {
    try {
      node.triGain.gain.cancelScheduledValues(now);
      node.triGain.gain.setValueAtTime(state.triLevel, now);
    } catch { /* AudioParam puede no estar listo */ }
  }

  // Pulse oscillator - puede ser worklet o nativo
  if (node.pulseOsc && Number.isFinite(state.freq)) {
    try {
      if (node._useWorklet && node.pulseOsc.setFrequency) {
        node.pulseOsc.setFrequency(state.freq);
      } else if (node.pulseOsc.frequency) {
        node.pulseOsc.frequency.cancelScheduledValues(now);
        node.pulseOsc.frequency.setValueAtTime(state.freq, now);
      }
    } catch { /* AudioParam puede no estar listo */ }
  }

  // Pulse gain
  if (node.pulseGain && node.pulseGain.gain && Number.isFinite(state.pulseLevel)) {
    try {
      node.pulseGain.gain.cancelScheduledValues(now);
      node.pulseGain.gain.setValueAtTime(state.pulseLevel, now);
    } catch { /* AudioParam puede no estar listo */ }
  }
}
