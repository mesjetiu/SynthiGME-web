/**
 * De los mandos del Gould OS300 a lo que hacen sus circuitos. Funciones puras:
 * las usan el módulo (que manda el resultado al worklet) y la pantalla en
 * reposo. El porqué de cada regla: module_research/oscilloscope/NOTAS.md.
 */

import { oscilloscopeConfig } from '../configs/index.js';
import { clamp } from '../utils/math.js';

/** Lo que se ve a lo ancho, con un poco de margen a cada lado (cm). */
export const VISIBLE_X = 5.2;

/** Grupos de mandos y, de cada uno, su recorrido y si va a saltos. */
const CONTROL_SPECS = (() => {
  const c = oscilloscopeConfig;
  const specs = {};
  const last = {
    mode: c.modes.length - 1,
    voltsCh1: c.voltsPerCm.length - 1,
    voltsCh2: c.voltsPerCm.length - 1,
    timebase: c.secondsPerCm.length - 1
  };
  for (const [key, spec] of Object.entries(c.knobs)) specs[key] = { ...spec, stepped: false };
  for (const [key, spec] of Object.entries(c.selectors)) specs[key] = { min: 0, max: last[key], ...spec, stepped: true };
  for (const [key, spec] of Object.entries(c.buttons)) specs[key] = { min: 0, max: 1, ...spec, stepped: true };
  for (const [key, spec] of Object.entries(c.sliders)) specs[key] = { min: 0, max: c.couplings.length - 1, ...spec, stepped: true };
  return Object.freeze(specs);
})();

export { CONTROL_SPECS as oscilloscopeControls };

/** Todos los mandos, como salen de fábrica. */
export function initialControls() {
  return Object.fromEntries(Object.entries(CONTROL_SPECS).map(([key, spec]) => [key, spec.initial]));
}

/**
 * Valor válido para un mando, o null si el mando o el valor no valen.
 * @param {string} key
 * @param {number|boolean} value
 */
export function normalizeControl(key, value) {
  const spec = CONTROL_SPECS[key];
  const n = value === null || value === '' ? NaN : Number(value);
  if (!spec || !Number.isFinite(n)) return null;
  return clamp(spec.stepped ? Math.round(n) : n, spec.min, spec.max);
}

/** Divisor de un mando VAR: 1 en CAL (tope derecho), `ratio` en el otro. */
const variable = (key, value) => {
  const { max, ratio } = oscilloscopeConfig.knobs[key];
  return 1 + (ratio - 1) * (1 - value / max);
};

export const channelVoltsPerCm = (controls, channel) =>
  oscilloscopeConfig.voltsPerCm[controls[`voltsCh${channel}`]]
  * variable(`varSensCh${channel}`, controls[`varSensCh${channel}`]);

export const sweepSecondsPerCm = (controls) =>
  oscilloscopeConfig.secondsPerCm[controls.timebase] * variable('varSweep', controls.varSweep);

/**
 * De dónde sale el disparo con los botones CH1 y CH2: solo CH2 metido, del
 * canal 2; los dos, de «Ext Trig», donde en el Synthi no hay nada enchufado.
 */
export function triggerSource(controls) {
  if (!controls.triggerCh2) return 'ch1';
  return controls.triggerCh1 ? 'ext' : 'ch2';
}

/** Magnitudes físicas que necesita el worklet. */
export function scopeSettings(controls) {
  const c = oscilloscopeConfig;
  const mode = c.modes[controls.mode];
  const rangeSeconds = c.secondsPerCm[controls.timebase];
  const slow = rangeSeconds >= c.timebase.slowFrom;
  const channel = (n) => ({
    gain: c.audio.voltsPerUnit / channelVoltsPerCm(controls, n),
    coupling: c.couplings[controls[`couplingCh${n}`]],
    position: controls[`positionCh${n}`]
  });
  const tv = !!(controls.triggerAc && controls.triggerDc);
  return {
    power: controls.intensity > 0,
    mode,
    ch1: channel(1),
    ch2: channel(2),
    invert: !!controls.invert,
    positionX: controls.positionX,
    magnification: controls.magnifier ? c.timebase.magnifier : 1,
    secondsPerCm: sweepSecondsPerCm(controls),
    holdoff: slow ? c.timebase.holdoffSlow : c.timebase.holdoffFast,
    chopped: slow,
    brightLine: !controls.brightLine,
    trigger: {
      source: triggerSource(controls),
      ac: !!controls.triggerAc,
      tv,
      tvField: tv && rangeSeconds >= c.trigger.tvFieldFrom,
      slope: controls.slope ? -1 : 1,
      level: controls.triggerLevel
    }
  };
}

/**
 * Lo que se ve sin señal en las entradas: las líneas (o el punto, en X-Y) en
 * reposo. Mismo formato que los trazos del worklet: vértices x, y (cm) y
 * brillo, y por cada trazo canal, primer vértice y cuántos.
 */
export function idleTraces(controls) {
  const s = scopeSettings(controls);
  const vertices = [];
  const strokes = [];
  const add = (channel, x0, x1, y) => {
    strokes.push(channel, vertices.length / 3, 2);
    vertices.push(x0, y, 1, x1, y, 1);
  };
  if (s.power) {
    if (s.mode === 'xy') {
      add(2, s.positionX, s.positionX, s.ch2.position);
    } else if (s.brightLine) {
      const screenX = (cm) => s.magnification * (cm - 5 + s.positionX);
      const x0 = Math.max(-VISIBLE_X, screenX(0));
      const x1 = Math.min(VISIBLE_X, screenX(oscilloscopeConfig.timebase.sweepCm));
      if (x1 > x0) {
        if (s.mode === 'add') {
          add(1, x0, x1, s.ch1.position + s.ch2.position);
        } else {
          if (s.mode !== 'ch2') add(1, x0, x1, s.ch1.position);
          if (s.mode !== 'ch1') add(2, x0, x1, s.ch2.position);
        }
      }
    }
  }
  return { vertices: Float32Array.from(vertices), strokes: Int32Array.from(strokes) };
}

/**
 * Ganancia del nudo de entrada. Cada pin trae su corriente a una columna que
 * acaba en el 1 MΩ del Gould: V = Σ(Vi·Gi) / (ΣGi + 0,1). El sumatorio de
 * arriba ya lo hace el grafo de audio; aquí, lo de abajo.
 * @param {number[]} conductances - 100k/R de cada pin de la columna
 */
export function inputLoadGain(conductances) {
  const total = conductances.reduce((sum, g) => sum + Math.abs(g), 0);
  return 1 / (total + oscilloscopeConfig.audio.inputConductance);
}
