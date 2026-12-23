/**
 * SynthOscillator: el oscilador del Synthi 100 de 1982, según sus planos
 * (D100-02 C1 y W, manual técnico, PDF 31 y 83) y la hoja de datos del CEM 3340.
 * De dónde sale cada número: module_research/oscillators/comprobacion_2026-12.md.
 *
 * Una sola fase (0 a 1) para las cuatro ondas. La fase 0 es la caída de la
 * sierra, que en el chip coincide con el valle de su triángulo:
 *
 *   salida A = seno + sierra       (IC 6: dos inversiones, como sale del chip)
 *   salida B = triángulo + pulso   (IC 7: una inversión, del revés que el chip)
 *
 * 1 unidad digital = 4 V. Las salidas llevan continua, como las de verdad: el
 * seno deformado y el pulso estrecho no están centrados en 0 V.
 *
 * MODOS: 'multi' (el de la aplicación) y 'single' (una onda, a ±1, para pruebas).
 */

/** Voltios por unidad digital. */
const VOLTIOS = 4;

// Seno: el triángulo sobreexcita un OTA (IC 11, CA3080), que lo redondea.
/** Pico del OTA: 86 µA (R49, 270K) por R51 (47K). */
const SENO_TOPE = 4.056 / VOLTIOS;
/** Cuánto lo sobreexcita: VR4 se ajusta «al tono más puro», y el mínimo de la cuenta cae aquí (1,4 %). */
const SENO_K = 1.4;
/** Lo que desplaza Sine Shape en sus topes: ±12 V por R50/R48 (100K/2K2), entre 2·V_T. */
const SENO_DESPLAZA = 5;
/** R51 con C12 (220 pF). */
const SENO_CORTE_HZ = 15400;

const SIERRA = 8 / 2 / VOLTIOS;          // 2/3 de Vcc, pico a pico
const TRIANGULO = 9.667 / 2 / VOLTIOS;   // Vcc/3 por la ganancia de IC 4
const PULSO = 8.18 / 2 / VOLTIOS;

/** La tensión de control la frena C6 sobre R17 (10 nF, 1K82). */
const CORTE_FRECUENCIA_HZ = 8740;
/** Y la del ancho de pulso, C15 sobre R2 (10 nF, 100K). */
const CORTE_PULSO_HZ = 159;

// Sincronismo: IC 2 recorta la señal y C3 (1 nF) solo deja pasar los flancos.
/** Ganancia de IC 2 por debajo del recorte: R5/100K · (1 + R6/R7). */
const SINC_GANANCIA = 0.47 * 4.3 * VOLTIOS;
/** Voltios a los que recortan D1 y D2. */
const SINC_RECORTE = 2.6;
/** Lo que ha de saltar para que el chip lo vea (hoja del CEM 3340: 1 V). */
const SINC_MINIMO = 1;
/** Lo que se mira para decidir que es un flanco: dos muestras a 48 kHz. */
const SINC_VENTANA_S = 41.7e-6;

class SynthOscillatorProcessor extends AudioWorkletProcessor {
  static get parameterDescriptors() {
    const nivel = name => ({ name, defaultValue: 0, minValue: 0, maxValue: 1, automationRate: 'a-rate' });
    return [
      // Lo que pide el mando, SIN suelo: puede quedar por debajo de lo que el
      // chip sabe dar, y una tensión de la matriz lo sube desde ahí.
      { name: 'frequency', defaultValue: 440, minValue: 1e-4, maxValue: 22050, automationRate: 'a-rate' },
      // Lo más lento que va en el margen en que esté (HI o LO).
      { name: 'minFrequency', defaultValue: 0.01, minValue: 0, maxValue: 100, automationRate: 'k-rate' },
      // Lo más rápido que carga su condensador en ese margen.
      { name: 'maxFrequency', defaultValue: 22050, minValue: 0, maxValue: 192000, automationRate: 'k-rate' },
      // La tensión de la matriz, en centésimas de semitono.
      { name: 'detune', defaultValue: 0, minValue: -24000, maxValue: 24000, automationRate: 'a-rate' },
      // Fracción del ciclo arriba. Fuera de 0-1 no hay onda, solo continua.
      { name: 'pulseWidth', defaultValue: 0.5, minValue: -8, maxValue: 8, automationRate: 'a-rate' },
      { name: 'symmetry', defaultValue: 0.5, minValue: 0, maxValue: 1, automationRate: 'a-rate' },
      { name: 'gain', defaultValue: 1, minValue: 0, maxValue: 1, automationRate: 'a-rate' },
      nivel('sineLevel'), nivel('sawLevel'), nivel('triLevel'), nivel('pulseLevel')
    ];
  }

  constructor(options) {
    super();
    const opciones = options?.processorOptions ?? {};
    this.phase = 0;
    this.isRunning = true;
    this.dormant = false;
    this.mode = opciones.mode || 'single';
    this.waveform = opciones.waveform || 'pulse';

    // Suavizado de los mandos, muestra a muestra: Firefox da los AudioParam de
    // un worklet por bloques, y girar un mando haría escalones.
    this._smoothAlpha = this._computeOnePoleAlpha(5, sampleRate);
    this._smoothedFreq = opciones.frequency ?? 440;
    this._smoothedGain = 1;
    this._smoothedPulseWidth = 0.5;
    this._smoothedSymmetry = 0.5;
    this._smoothedSineLevel = 0;
    this._smoothedSawLevel = 0;
    this._smoothedTriLevel = 0;
    this._smoothedPulseLevel = 0;
    this._smoothedDetune = 0;
    this._minFrequency = -1;
    this._maxFrequency = 22050;
    // El primer process() los iguala a lo que valgan los parámetros: si no, el
    // arranque sería un barrido hacia ellos.
    this._smoothInitialized = false;

    this._detuneAlpha = this._computeOnePoleAlpha(CORTE_FRECUENCIA_HZ, sampleRate);
    this._pulseAlpha = this._computeOnePoleAlpha(CORTE_PULSO_HZ, sampleRate);
    this._sineAlpha = this._computeOnePoleAlpha(SENO_CORTE_HZ, sampleRate);
    this._sineOut = null;

    // Últimos valores del sincronismo ya recortado: dos ventanas y la muestra de ahora
    this._syncWindow = Math.max(1, Math.round(SINC_VENTANA_S * sampleRate));
    this._syncHistory = new Float32Array(2 * this._syncWindow + 1);
    this._syncPos = 0;
    this._syncFired = 0;

    this.port.onmessage = ({ data }) => {
      if (data.type === 'stop') {
        this.isRunning = false;
      } else if (data.type === 'resetPhase') {
        this.phase = 0;
      } else if (data.type === 'setWaveform') {
        this.waveform = data.waveform;
      } else if (data.type === 'setMode') {
        this.mode = data.mode;
      } else if (data.type === 'setDormant') {
        // Dormido no se suavizan los parámetros: al despertar se parte de lo
        // que valen ahora, sin barrer desde la frecuencia que tenía antes.
        if (this.dormant && !data.dormant) this._smoothInitialized = false;
        this.dormant = data.dormant;
      }
    };
  }

  /** Coeficiente de un filtro de un polo: 1 − e^(−2π·fc/fs). */
  _computeOnePoleAlpha(cutoffHz, sr) {
    if (cutoffHz >= sr / 2) return 1.0;
    if (cutoffHz <= 0) return 0;
    return 1 - Math.exp(-2 * Math.PI * cutoffHz / sr);
  }

  /**
   * Avance de fase por muestra, con techo en Nyquist (0,5 vueltas).
   *
   * Un CV puede pedir hasta +10 octavas. Por encima de una vuelta por muestra
   * la fase dejaba de caber en [0, 1), crecía sin límite y las ondas, que se
   * calculan de ella, se disparaban.
   */
  _phaseIncrement(freq) {
    return Math.min(freq / sampleRate, 0.5);
  }

  /**
   * PolyBLEP para reducir aliasing en transiciones bruscas
   */
  polyBlep(t, dt) {
    if (t < dt) {
      const t0 = t / dt;
      return t0 + t0 - t0 * t0 - 1;
    } else if (t > 1 - dt) {
      const t0 = (t - 1) / dt;
      return t0 * t0 + t0 + t0 + 1;
    }
    return 0;
  }

  /**
   * Genera onda pulse con duty cycle variable
   */
  generatePulse(phase, width, dt) {
    let sample = phase < width ? 1 : -1;
    // Aplicar PolyBLEP en las transiciones
    sample += this.polyBlep(phase, dt);
    sample -= this.polyBlep((phase + 1 - width) % 1, dt);
    return sample;
  }

  /**
   * El seno, tal como lo hace el circuito: el triángulo del chip sobreexcita un
   * OTA, que responde como una tangente hiperbólica. Sine Shape desplaza la otra
   * entrada: a la derecha quedan picos estrechos arriba, a la izquierda abajo
   * (Handbook, PDF 22, fig. 3), cada vez más pequeños y con más continua. En los
   * topes no queda casi nada que oír.
   *
   * @param {number} tri - triángulo de la salida B, a ±1 (del revés que el del chip)
   * @param {number} symmetry - mando, 0 a 1; 0,5 es el seno
   * @returns {number} en unidades digitales, con su continua
   */
  generateSine(tri, symmetry) {
    return SENO_TOPE * Math.tanh(-SENO_K * tri - (symmetry - 0.5) * 2 * SENO_DESPLAZA);
  }

  /** El pulso: arriba, centrado en el valle del triángulo de su misma salida. */
  generatePulseFromPhase(phase, width, dt) {
    const w = Math.max(0, Math.min(1, width));
    return this.generatePulse((phase + 0.5 + w / 2) % 1, w, dt);
  }

  /**
   * Sincronismo. El chip no pone la onda a cero: le da la vuelta al triángulo.
   * Un flanco que baja en la entrada (IC 2 lo invierte) lo hace solo mientras el
   * triángulo del chip sube; uno que sube, solo mientras baja. En fase, eso es
   * pasar de p a 1 − p.
   */
  _sync(entrada) {
    const v = Math.max(-SINC_RECORTE, Math.min(SINC_RECORTE, -entrada * SINC_GANANCIA));
    const h = this._syncHistory;
    const n = h.length;
    const w = this._syncWindow;
    const pos = this._syncPos;
    h[pos] = v;
    const antes = h[(pos - w + n) % n];
    const salto = v - antes;
    const saltoAnterior = antes - h[(pos - 2 * w + n) % n];
    this._syncPos = (pos + 1) % n;

    const alto = Math.abs(salto);
    const flanco = alto >= SINC_MINIMO &&
      (alto >= 1.6 * SINC_RECORTE || alto >= 4 * Math.abs(saltoAnterior));
    if (!flanco) {
      if (alto < SINC_MINIMO / 2) this._syncFired = 0;
      return;
    }
    const signo = Math.sign(salto);
    if (signo === this._syncFired) return;   // el mismo flanco, visto otra vez
    this._syncFired = signo;
    const sube = this.phase < 0.5;
    if (signo > 0 ? sube : !sube) {
      this.phase = 1 - this.phase;
      if (this.phase >= 1) this.phase -= 1;
    }
  }

  /** Frecuencia de esta muestra: lo que piden mando y matriz, sin salirse de lo que da el chip. */
  _frequencyAt(freqParam, detuneParam, i) {
    const pedida = freqParam.length > 1 ? freqParam[i] : freqParam[0];
    this._smoothedFreq += this._smoothAlpha * (pedida - this._smoothedFreq);
    const cents = detuneParam.length > 1 ? detuneParam[i] : detuneParam[0];
    this._smoothedDetune += this._detuneAlpha * (cents - this._smoothedDetune);
    const hz = this._smoothedFreq * Math.pow(2, this._smoothedDetune / 1200);
    return Math.max(this._minFrequency, Math.min(this._maxFrequency, hz));
  }

  /** Un paso del suavizado de un mando. */
  _smooth(campo, param, i, alpha = this._smoothAlpha) {
    const valor = param.length > 1 ? param[i] : param[0];
    return (this[campo] += alpha * (valor - this[campo]));
  }

  /** Una onda sola, a ±1. Solo para pruebas y medidas. */
  processSingle(outputs, inputs, parameters, numSamples) {
    const output = outputs[0];
    const syncInput = inputs[0]?.[0];
    for (let i = 0; i < numSamples; i++) {
      const freq = this._frequencyAt(parameters.frequency, parameters.detune, i);
      const width = this._smooth('_smoothedPulseWidth', parameters.pulseWidth, i, this._pulseAlpha);
      const symmetry = this._smooth('_smoothedSymmetry', parameters.symmetry, i);
      const gain = this._smooth('_smoothedGain', parameters.gain, i);
      if (syncInput && syncInput.length > i) this._sync(syncInput[i]);

      const dt = this._phaseIncrement(freq);
      let sample;
      switch (this.waveform) {
        case 'sine':
          sample = this.generateSine(this.generateTriangle(this.phase), symmetry) / (SENO_TOPE * Math.tanh(SENO_K));
          break;
        case 'triangle': sample = this.generateTriangle(this.phase); break;
        case 'sawtooth': sample = this.generateSawtooth(this.phase, dt); break;
        default: sample = this.generatePulseFromPhase(this.phase, width, dt);
      }
      sample *= gain;
      for (let channel = 0; channel < output.length; channel++) output[channel][i] = sample;

      this.phase += dt;
      if (this.phase >= 1) this.phase -= 1;
    }
  }

  /** Las cuatro ondas y las dos salidas: A = seno + sierra, B = triángulo + pulso. */
  processMulti(outputs, inputs, parameters, numSamples) {
    const salidaA = outputs[0]?.[0];
    const salidaB = outputs[1]?.[0];
    const syncInput = inputs[0]?.[0];

    for (let i = 0; i < numSamples; i++) {
      const freq = this._frequencyAt(parameters.frequency, parameters.detune, i);
      const width = this._smooth('_smoothedPulseWidth', parameters.pulseWidth, i, this._pulseAlpha);
      const symmetry = this._smooth('_smoothedSymmetry', parameters.symmetry, i);
      const sineLevel = this._smooth('_smoothedSineLevel', parameters.sineLevel, i);
      const sawLevel = this._smooth('_smoothedSawLevel', parameters.sawLevel, i);
      const triLevel = this._smooth('_smoothedTriLevel', parameters.triLevel, i);
      const pulseLevel = this._smooth('_smoothedPulseLevel', parameters.pulseLevel, i);
      if (syncInput && syncInput.length > i) this._sync(syncInput[i]);

      const dt = this._phaseIncrement(freq);
      const tri = this.generateTriangle(this.phase);

      const seno = this.generateSine(tri, symmetry);
      this._sineOut = this._sineOut === null
        ? seno
        : this._sineOut + this._sineAlpha * (seno - this._sineOut);

      if (salidaA) {
        salidaA[i] = this._sineOut * sineLevel
          + this.generateSawtooth(this.phase, dt) * SIERRA * sawLevel;
      }
      if (salidaB) {
        salidaB[i] = tri * TRIANGULO * triLevel
          + this.generatePulseFromPhase(this.phase, width, dt) * PULSO * pulseLevel;
      }

      this.phase += dt;
      if (this.phase >= 1) this.phase -= 1;
    }
  }

  /**
   * Iguala cada _smoothed* al valor actual de su AudioParam: en el primer
   * process() y al despertar. A partir de ahí solo se suavizan los cambios.
   */
  _initSmoothedFromParams(parameters) {
    const first = (param, fallback) =>
      (param && param.length > 0) ? param[0] : fallback;
    this._smoothedFreq = first(parameters.frequency, this._smoothedFreq);
    this._smoothedDetune = first(parameters.detune, this._smoothedDetune);
    this._smoothedGain = first(parameters.gain, this._smoothedGain);
    this._smoothedPulseWidth = first(parameters.pulseWidth, this._smoothedPulseWidth);
    this._smoothedSymmetry = first(parameters.symmetry, this._smoothedSymmetry);
    this._smoothedSineLevel = first(parameters.sineLevel, this._smoothedSineLevel);
    this._smoothedSawLevel = first(parameters.sawLevel, this._smoothedSawLevel);
    this._smoothedTriLevel = first(parameters.triLevel, this._smoothedTriLevel);
    this._smoothedPulseLevel = first(parameters.pulseLevel, this._smoothedPulseLevel);
    this._smoothInitialized = true;
  }

  /**
   * Genera onda sawtooth con anti-aliasing PolyBLEP
   * Rango: -1 a +1
   */
  generateSawtooth(phase, dt) {
    // Sawtooth naive: rampa de -1 a +1
    let sample = 2 * phase - 1;
    // Aplicar PolyBLEP en la discontinuidad (fase = 0/1)
    sample -= this.polyBlep(phase, dt);
    return sample;
  }

  /**
   * Genera onda triangle con anti-aliasing
   * Derivada del sawtooth integrado
   * ALINEACIÓN DE FASE:
   * Phase 0 -> +1 (Peak)
   * Phase 0.5 -> -1 (Valley)
   * Esto la alinea con el pico positivo del Sine y el reinicio del Sawtooth.
   */
  generateTriangle(phase) {
    let sample;
    if (phase < 0.5) {
      // Downward slope: 1 -> -1 (Phase 0 to 0.5)
      // Original (-1->1): 4*p - 1
      // Inverted (1->-1): 1 - 4*p
      sample = 1 - 4 * phase;
    } else {
      // Upward slope: -1 -> 1 (Phase 0.5 to 1.0)
      // Original (1->-1): 3 - 4*p
      // Inverted (-1->1): 4*p - 3
      sample = 4 * phase - 3;
    }
    return sample;
  }

  process(inputs, outputs, parameters) {
    if (!this.isRunning) return false;

    const numSamples = outputs[0]?.[0]?.length || 128;

    if (!this._smoothInitialized) {
      this._initSmoothedFromParams(parameters);
    }

    // Cambiar de margen cambia el suelo, y es un conmutador: la frecuencia salta,
    // no se desliza de una a otra.
    const suelo = parameters.minFrequency?.[0] ?? 0;
    if (suelo !== this._minFrequency) {
      if (this._minFrequency >= 0) this._smoothedFreq = parameters.frequency[0];
      this._minFrequency = suelo;
    }
    this._maxFrequency = parameters.maxFrequency?.[0] ?? 22050;

    // ─────────────────────────────────────────────────────────────────────────
    // DORMANCY: Early exit - no procesar formas de onda, solo silencio
    // La fase se mantiene para preservar coherencia al despertar
    // ─────────────────────────────────────────────────────────────────────────
    if (this.dormant) {
      // Llenar outputs con ceros (silencio)
      for (const output of outputs) {
        for (const channel of output) {
          channel.fill(0);
        }
      }
      return true; // Mantener el nodo activo pero sin procesar
    }

    try {
      if (this.mode === 'multi') {
        this.processMulti(outputs, inputs, parameters, numSamples);
      } else {
        this.processSingle(outputs, inputs, parameters, numSamples);
      }
    } catch (err) {
      // Silencio limpio en vez de basura de audio
      for (const output of outputs) {
        for (const channel of output) {
          channel.fill(0);
        }
      }
      // Notificar al hilo principal (una sola vez)
      if (!this._processErrorReported) {
        this._processErrorReported = true;
        this.port.postMessage({ type: 'process-error', message: err.message || String(err) });
      }
    }

    return true;
  }
}

registerProcessor('synth-oscillator', SynthOscillatorProcessor);
