/**
 * Frequency Meter AudioWorkletProcessor
 *
 * El frecuencímetro del panel 2 (manual técnico Datanomics 1982, sección 17):
 * la entrada por el convertidor lineal/TTL (plano D100-18 C1) y el contador
 * comercial, un Intersil ICM7216 (hoja de datos FN3166). El razonamiento está
 * en module_research/frequency_meter/NOTAS.md; aquí, lo que se calcula.
 *
 *   columna 56 ─ IC1 3140 (sumador, R2 100K ‖ C1 330p: paso bajo a ~4,8 kHz)
 *     ─ R3 10K ─ IC2 3130 (Schmitt: referencia de 0,6 V, R4 100K a la salida)
 *     ─ TTL ─ entrada A del contador, que cuenta las bajadas (1→0)
 *
 * - Umbrales, en voltios de la matriz: la salida TTL baja al pasar de +1,16 V
 *   y vuelve a subir por debajo de +0,66 V. Una señal que no llega a 1,16 V de
 *   pico no se cuenta, y el 0 está fuera de la histéresis (0,5 V).
 * - Es un contador, no un análisis: lo que lee es cuántas bajadas hay. Una
 *   forma de onda que cruza dos veces por ciclo lee el doble, como el real.
 * - Cada cruce se sitúa entre muestras (interpolación lineal): PERIOD cuenta
 *   pulsos del reloj de 10 MHz, muy por debajo de una muestra.
 *
 * Funciones (RANGE = tiempo de puerta o número de ciclos):
 *   frequency   bajadas de A durante 0,01 / 0,1 / 1 / 10 s
 *   period      pulsos de 10 MHz durante 1 / 10 / 100 / 1000 ciclos de A
 *   ratio       A durante 1…1000 ciclos de B: sin B (el BNC), nunca acaba
 *   interval    reloj desde A hasta B: sin B, nunca acaba
 *   units       bajadas de A, sin parar
 *   oscillator  el reloj de 10 MHz durante la puerta (autoprueba)
 * Entre medidas, 0,2 s. Cambiar FUNCTION o RANGE aborta la medida en curso sin
 * tocar el display y empieza otra; en units, RANGE no hace nada.
 *
 * Mensajes que salen: { type: 'reading', count, overflow } solo si cambia.
 * La salida de audio es silencio (existe para que el nodo no se pare).
 *
 * @version 1.0.0
 */

// ═══════════════════════════════════════════════════════════════════════════
// DEFAULTS (sobrescribibles por processorOptions desde frequencyMeter.config.js)
// ═══════════════════════════════════════════════════════════════════════════

const DEFAULTS = {
  feedbackOhm: 100000,
  feedbackF: 330e-12,
  referenceV: 0.6,
  r3Ohm: 10000,
  r4Ohm: 100000,
  ttlV: 5,
  clockHz: 10000000,
  pauseSeconds: 0.2,
  maxCount: 100000000,
  liveRefreshSeconds: 0.05
};

const DIGITAL_TO_VOLTAGE = 4;

const FREQUENCY = 0;
const PERIOD = 1;
const UNITS = 4;
const OSCILLATOR = 5;
const FUNCTION_COUNT = 6;

const GATE_SECONDS = [0.01, 0.1, 1, 10];
const CYCLES = [1, 10, 100, 1000];

// Fases de una medida
const PAUSE = 0;     // entre medidas
const GATE = 1;      // puerta abierta durante un tiempo
const ARMED = 2;     // esperando la primera bajada de A
const TIMING = 3;    // contando ciclos de A
const WAITING_B = 4; // ratio e interval: la entrada B no está conectada

// ═══════════════════════════════════════════════════════════════════════════
// FUNCIONES PURAS (exportadas en globalThis.__frequencyMeterMath)
// ═══════════════════════════════════════════════════════════════════════════

/**
 * Umbrales del Schmitt en voltios de la matriz. `low`: la TTL baja al subir la
 * entrada por encima (el flanco que se cuenta); `rearm`: vuelve a subir al
 * bajar la entrada de ahí.
 */
function schmittThresholds(o) {
  const k = o.r3Ohm / o.r4Ohm;
  return {
    low: o.referenceV * (1 + k) + o.ttlV * k,
    rearm: o.referenceV * (1 + k)
  };
}

/** Frecuencia de corte (Hz) del sumador. */
function inputCutoffHz(o) {
  return 1 / (2 * Math.PI * o.feedbackOhm * o.feedbackF);
}

/** Cuenta de ocho décadas: lo que se ve y si se ha pasado. */
function wrapCount(count, o) {
  const overflow = count >= o.maxCount;
  return { count: overflow ? count % o.maxCount : count, overflow };
}

globalThis.__frequencyMeterMath = {
  DEFAULTS, GATE_SECONDS, CYCLES, schmittThresholds, inputCutoffHz, wrapCount
};

const clampInt = (v, max) => {
  const n = Math.round(Number(v));
  return Number.isFinite(n) ? Math.max(0, Math.min(max, n)) : 0;
};

// ═══════════════════════════════════════════════════════════════════════════
// PROCESSOR
// ═══════════════════════════════════════════════════════════════════════════

class FrequencyMeterProcessor extends AudioWorkletProcessor {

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
    this._fs = sampleRate;
    this._lpCoeff = 1 - Math.exp(-2 * Math.PI * inputCutoffHz(o) / this._fs);
    const { low, rearm } = schmittThresholds(o);
    this._low = low;
    this._rearm = rearm;

    // El selector nace donde esté el mando (processorOptions): los mensajes
    // del puerto llegan cuando el audio ya corre
    this._function = clampInt(opts.initialFunction ?? 0, FUNCTION_COUNT - 1);
    this._range = clampInt(opts.initialRange ?? 1, GATE_SECONDS.length - 1);

    this._n = 0;            // tiempo, en muestras
    this._lastPosted = null;
    this._nextLive = 0;
    this._resetInput();
    this._units = 0;
    this._beginMeasurement(0);

    this._dormant = false;
    this._stopped = false;
    this._processErrorReported = false;

    this.port.onmessage = (event) => {
      const data = event.data || {};
      switch (data.type) {
        case 'setFunction': {
          const fn = clampInt(data.value, FUNCTION_COUNT - 1);
          if (fn === this._function) break;
          this._function = fn;
          this._units = 0;
          this._beginMeasurement(this._n);
          break;
        }
        case 'setRange': {
          const range = clampInt(data.value, GATE_SECONDS.length - 1);
          if (range === this._range) break;
          this._range = range;
          if (this._function !== UNITS) this._beginMeasurement(this._n);
          break;
        }
        case 'setDormant': {
          const dormant = !!data.dormant;
          if (this._dormant && !dormant) {
            // Al despertar, medida nueva; la cuenta de unidades sigue donde iba
            this._lastPosted = null;
            this._resetInput();
            this._beginMeasurement(this._n);
          }
          this._dormant = dormant;
          break;
        }
        case 'stop':
          this._stopped = true;
          break;
      }
    };
  }

  _resetInput() {
    this._u = 0;         // salida del sumador (V, con el signo de la matriz)
    this._ttlLow = false;
  }

  /** Empieza una medida en el instante t (muestras, con decimales). */
  _beginMeasurement(t) {
    this._count = 0;
    switch (this._function) {
      case FREQUENCY:
      case OSCILLATOR:
        this._phase = GATE;
        this._until = t + GATE_SECONDS[this._range] * this._fs;
        break;
      case PERIOD:
        this._phase = ARMED;
        break;
      default:
        this._phase = WAITING_B;
    }
  }

  /** Acaba una medida en t: al display, y a esperar 0,2 s. */
  _finishMeasurement(count, t) {
    this._post(count);
    this._phase = PAUSE;
    this._until = t + this._o.pauseSeconds * this._fs;
  }

  /** Lo que vence por reloj (fin de puerta, fin de pausa) hasta el instante t. */
  _advance(t) {
    while ((this._phase === GATE || this._phase === PAUSE) && t >= this._until) {
      if (this._phase === PAUSE) {
        this._beginMeasurement(this._until);
      } else {
        const count = this._function === OSCILLATOR
          ? Math.round(this._o.clockHz * GATE_SECONDS[this._range])
          : this._count;
        this._finishMeasurement(count, this._until);
      }
    }
  }

  /** Una bajada de la entrada A en el instante t. */
  _edge(t) {
    if (this._function === UNITS) {
      this._units++;
    } else if (this._phase === GATE) {
      this._count++;
    } else if (this._phase === ARMED) {
      this._phase = TIMING;
      this._start = t;
    } else if (this._phase === TIMING && ++this._count >= CYCLES[this._range]) {
      this._finishMeasurement(Math.floor((t - this._start) / this._fs * this._o.clockHz), t);
    }
  }

  _post(rawCount) {
    const { count, overflow } = wrapCount(rawCount, this._o);
    const last = this._lastPosted;
    if (last && last.count === count && last.overflow === overflow) return;
    this._lastPosted = { count, overflow };
    this.port.postMessage({ type: 'reading', count, overflow });
  }

  process(inputs, outputs) {
    if (this._stopped) {
      return false;
    }
    const output = outputs[0];
    for (let ch = 0; output && ch < output.length; ch++) output[ch].fill(0);
    if (this._dormant) {
      return true;
    }
    try {
      const input = inputs[0]?.[0];
      const blockSize = output?.[0]?.length ?? input?.length ?? 128;
      const a = this._lpCoeff;
      const low = this._low;
      const rearm = this._rearm;
      let u = this._u;

      for (let i = 0; i < blockSize; i++) {
        const prev = u;
        const x = input ? input[i] * DIGITAL_TO_VOLTAGE : 0;
        u += a * (x - u);
        if (!Number.isFinite(u)) {
          throw new Error('frequency-meter: entrada no finita');
        }
        if (this._ttlLow) {
          if (u < rearm) this._ttlLow = false;
        } else if (u > low) {
          this._ttlLow = true;
          const t = this._n + (prev < low ? (low - prev) / (u - prev) : 0);
          this._advance(t);
          this._edge(t);
        }
        this._n++;
      }
      this._u = u;
      this._advance(this._n);
      if (this._function === UNITS && this._n >= this._nextLive) {
        this._post(this._units);
        this._nextLive = this._n + this._o.liveRefreshSeconds * this._fs;
      }
      return true;
    } catch (err) {
      this._resetInput();
      if (!this._processErrorReported) {
        this._processErrorReported = true;
        this.port.postMessage({ type: 'process-error', message: err.message || String(err) });
      }
      return true;
    }
  }
}

registerProcessor('frequency-meter', FrequencyMeterProcessor);
