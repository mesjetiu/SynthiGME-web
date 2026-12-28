/**
 * Slew Limiter AudioWorkletProcessor
 *
 * Emula uno de los tres slew limiters del Synthi 100 (manual técnico
 * Datanomics 1982, sección 16; planos D100-06 C1 y D100-06 W, diseño de
 * Tim Orr). El razonamiento componente a componente está en
 * module_research/slew_limiters/NOTAS.md; aquí, lo que se calcula.
 *
 * Cadena (en voltios del circuito; signos como en el plano):
 *
 *   VOLTAGE I/P ─ IC1 (suma, Rf 100K ‖ 330p: −V, polo 4,8 kHz)
 *                   │ R3 10K
 *                   ├──────────── R4 10K ◄── salida (IC4)
 *                 IC2 (lazo abierto: compara entrada y salida)
 *                   │ R5 100K / R6 1K
 *                 IC3 OTA 3080 ── corriente ±Iabc ──► IC4 integrador, C2 0,1µ
 *                   ▲ pata 5: R7 1M2
 *   SLEW CONTROL ─ IC5 (suma, Rf 100K ‖ 330p) ◄─ R10 100K ◄─ mando (0..+12 V)
 *
 * Lo que eso hace: IC2 está en lazo abierto y satura en cuanto entrada y
 * salida difieren unos microvoltios, así que el OTA entrega su corriente
 * máxima, ±Iabc, y el integrador sube o baja **en rampa recta** a
 * Iabc / C2 voltios por segundo hasta alcanzar la entrada; ahí el lazo se
 * vuelve lineal y la salida la sigue exacta (ganancia 1, no invierte).
 * No es un paso bajo exponencial: es un limitador de pendiente de verdad.
 *
 * - Iabc = (V_IC5 + 11,4 V) / 1M2: la pata 5 del 3080 está a un diodo sobre
 *   −12 V. Mando a 0 (cursor a 0 V) → 9,5 µA → 95 V/s, lo más rápido sin CV.
 *   Mando hacia 10 (cursor a +12 V) → IC5 baja hacia −12 V → Iabc → 0:
 *   la pendiente cae linealmente con el mando y, pasado ~9,5, la salida
 *   **se congela** (track & hold): el OTA no da corriente.
 * - CV positivo frena (resta corriente); negativo acelera, hasta que IC5
 *   satura a +10,5 V (~18 µA, ~180 V/s). El texto del manual dice que los
 *   negativos no hacen más efecto; el plano da ese margen de ×1,9 (ver NOTAS).
 * - La rampa de subida usa la saturación positiva de IC2 (+10,5 V) y la de
 *   bajada la negativa (−11,9 V): el OTA da tanh(V/101/2VT) de Iabc, 0,965
 *   y 0,978. Bajar es un 1,4 % más rápido.
 *
 * Entradas:
 *   - input 0: VOLTAGE I/P (nodo de suma de IC1, Rf 100K: ganancia 1 con
 *     pin de 100K), en unidades digitales (1 = 4 V).
 *   - AudioParam slewCV (a-rate): nodo SLEW CONTROL de IC5, Rf 100K.
 * Salida: VOLTAGE O/P, en unidades digitales.
 *
 * @version 1.0.0
 */

// ═══════════════════════════════════════════════════════════════════════════
// DEFAULTS (sobrescribibles por processorOptions desde slewLimiter.config.js)
// ═══════════════════════════════════════════════════════════════════════════

const DEFAULTS = {
  // Mando «Slew Rate»: 10K LIN entre 0 V (CCW) y +12 V (CW) (D100-06 W)
  potV: 12,
  // IC1 e IC5: Rf 100K ‖ 330p → polo a 4,82 kHz
  inputPoleHz: 4823,
  controlPoleHz: 4823,
  // Ganancia de los nodos respecto al pin estándar de 100K
  inputGain: 1,                // R1 100K
  controlGain: 1,              // R11 100K
  // OTA 3080 (IC3): corriente de control por R7 desde IC5
  abcOhm: 1.2e6,               // R7 1M2
  abcOffsetV: 11.4,            // pata 5 a un diodo sobre −12 V
  integratorF: 1e-7,           // C2 0,1 µF
  otaInputDivider: 1 / 101,    // R5 100K / R6 1K
  thermalVoltage: 0.02585,
  // CA3140 a ±12 V: casi al negativo, ~1,5 V por debajo del positivo
  opampMinV: -11.9,
  opampMaxV: 10.5,
  // Suavizado del mando (el potenciómetro real es continuo). Lo pone la configuración, con el número de
  // configs/suavizado.js; aquí, 0: de golpe
  knobSmoothingMs: 0
};

const DIGITAL_TO_VOLTAGE = 4;

// ═══════════════════════════════════════════════════════════════════════════
// FUNCIONES PURAS (exportadas en globalThis.__slewLimiterMath para los tests)
// ═══════════════════════════════════════════════════════════════════════════

function clampV(v, o) {
  return v < o.opampMinV ? o.opampMinV : (v > o.opampMaxV ? o.opampMaxV : v);
}

/** Tensión del cursor del mando Slew Rate (V). */
function wiperVoltage(dial, o) {
  const d = Math.max(0, Math.min(10, dial));
  return o.potV * d / 10;
}

/** Salida de IC5 (V) para un dial y un CV en voltios (sin el polo de 330p). */
function controlVoltage(dial, cvVolts, o) {
  return clampV(-(wiperVoltage(dial, o) + o.controlGain * cvVolts), o);
}

/** Corriente de control del OTA (A) para la salida de IC5. */
function abcCurrent(ic5Volts, o) {
  return Math.max(0, ic5Volts + o.abcOffsetV) / o.abcOhm;
}

/** Pendientes máximas (V/s) de subida y de bajada para una Iabc. */
function slewRates(iabc, o) {
  const twoVt = 2 * o.thermalVoltage;
  const kUp = Math.tanh(o.opampMaxV * o.otaInputDivider / twoVt);
  const kDown = Math.tanh(-o.opampMinV * o.otaInputDivider / twoVt);
  return { up: iabc * kUp / o.integratorF, down: iabc * kDown / o.integratorF };
}

/** Pendiente de subida (V/s) para un dial y un CV (V), en régimen. */
function riseRate(dial, cvVolts, o) {
  return slewRates(abcCurrent(controlVoltage(dial, cvVolts, o), o), o).up;
}

function lowpass1(fc, fs) {
  const k = Math.tan(Math.PI * Math.min(fc, fs * 0.49) / fs);
  return { b0: k / (1 + k), a1: (k - 1) / (k + 1) };
}

globalThis.__slewLimiterMath = {
  DEFAULTS, wiperVoltage, controlVoltage, abcCurrent, slewRates, riseRate
};

// ═══════════════════════════════════════════════════════════════════════════
// FILTRO DE UN POLO
// ═══════════════════════════════════════════════════════════════════════════

class OnePole {
  constructor(c) {
    this.b0 = c.b0;
    this.a1 = c.a1;
    this.x1 = 0;
    this.y1 = 0;
  }
  process(x) {
    const y = this.b0 * (x + this.x1) - this.a1 * this.y1;
    this.x1 = x;
    this.y1 = y;
    return y;
  }
}

// ═══════════════════════════════════════════════════════════════════════════
// PROCESSOR
// ═══════════════════════════════════════════════════════════════════════════

class SlewLimiterProcessor extends AudioWorkletProcessor {

  static get parameterDescriptors() {
    return [
      { name: 'slewCV', defaultValue: 0, minValue: -10, maxValue: 10, automationRate: 'a-rate' }
    ];
  }

  constructor(options) {
    super();
    const o = { ...DEFAULTS };
    const opts = options?.processorOptions ?? {};
    for (const key of Object.keys(DEFAULTS)) {
      if (typeof opts[key] === 'number' && Number.isFinite(opts[key])) {
        o[key] = opts[key];
      }
    }
    this._o = o;
    const fs = sampleRate;

    // El mando arranca donde esté (processorOptions.initialRate), sin rampa:
    // los mensajes del puerto llegan cuando el audio ya corre
    const initialRate = Number(opts.initialRate);
    this._target = Number.isFinite(initialRate) ? Math.max(0, Math.min(10, initialRate)) : 0;
    this._smooth = this._target;
    this._smoothCoeff = 1 - Math.exp(-1 / (o.knobSmoothingMs / 1000 * fs));

    // Factores de la pendiente: dV por muestra = Iabc · k
    const twoVt = 2 * o.thermalVoltage;
    this._kUp = Math.tanh(o.opampMaxV * o.otaInputDivider / twoVt) / (o.integratorF * fs);
    this._kDown = Math.tanh(-o.opampMinV * o.otaInputDivider / twoVt) / (o.integratorF * fs);

    this._resetState();

    this._dormant = false;
    this._stopped = false;
    this._processErrorReported = false;

    this.port.onmessage = (event) => {
      const data = event.data || {};
      switch (data.type) {
        case 'setRate': {
          const v = Number(data.value);
          if (Number.isFinite(v)) {
            this._target = Math.max(0, Math.min(10, v));
            if (data.deGolpe) this._smooth = this._target;
          }
          break;
        }
        case 'setDormant':
          this._dormant = !!data.dormant;
          break;
        case 'stop':
          this._stopped = true;
          break;
      }
    };
  }

  _resetState() {
    const fs = sampleRate;
    const o = this._o;
    this._ic1 = new OnePole(lowpass1(o.inputPoleHz, fs));
    this._ic5 = new OnePole(lowpass1(o.controlPoleHz, fs));
    this._out = 0;   // salida de IC4 (V): la carga de C2
  }

  process(inputs, outputs, parameters) {
    if (this._stopped) {
      return false;
    }
    const output = outputs[0];
    if (!output || output.length === 0) {
      return true;
    }
    try {
      const out = output[0];
      const inChannel = inputs[0]?.[0];
      const blockSize = out.length;

      if (this._dormant) {
        out.fill(0);
        for (let ch = 1; ch < output.length; ch++) output[ch].fill(0);
        return true;
      }

      const o = this._o;
      const slewCV = parameters.slewCV;
      const sc = this._smoothCoeff;
      const kUp = this._kUp;
      const kDown = this._kDown;
      let y = this._out;

      for (let i = 0; i < blockSize; i++) {
        this._smooth += sc * (this._target - this._smooth);

        // IC1: nodo de suma, invierte; la salida tiene que acabar en −v1
        const x = inChannel ? (inChannel[i] || 0) : 0;
        const v1 = clampV(this._ic1.process(-x * DIGITAL_TO_VOLTAGE * o.inputGain), o);
        const goal = -v1;

        // IC5 y corriente de control del OTA
        const cv = (slewCV.length > 1 ? slewCV[i] : slewCV[0]) * DIGITAL_TO_VOLTAGE;
        const ic5 = clampV(this._ic5.process(-(wiperVoltage(this._smooth, o) + o.controlGain * cv)), o);
        const iabc = ic5 > -o.abcOffsetV ? (ic5 + o.abcOffsetV) / o.abcOhm : 0;

        // IC2 + OTA + IC4: rampa a ±Iabc/C2 hasta alcanzar la entrada
        const diff = goal - y;
        if (diff > 0) {
          const step = iabc * kUp;
          y = diff > step ? y + step : goal;
        } else if (diff < 0) {
          const step = iabc * kDown;
          y = -diff > step ? y - step : goal;
        }
        y = clampV(y, o);

        if (!Number.isFinite(y)) {
          throw new Error('slew-limiter: estado no finito');
        }
        out[i] = y / DIGITAL_TO_VOLTAGE;
      }
      this._out = y;
      for (let ch = 1; ch < output.length; ch++) output[ch].set(out);
      return true;
    } catch (err) {
      for (let ch = 0; ch < output.length; ch++) output[ch].fill(0);
      this._resetState();
      if (!this._processErrorReported) {
        this._processErrorReported = true;
        this.port.postMessage({ type: 'process-error', message: err.message || String(err) });
      }
      return true;
    }
  }
}

registerProcessor('slew-limiter', SlewLimiterProcessor);
