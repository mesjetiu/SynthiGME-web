/**
 * ═══════════════════════════════════════════════════════════════════════════
 * PITCH TO VOLTAGE CONVERTER WORKLET — Synthi 100 (Placa PC-25)
 * ═══════════════════════════════════════════════════════════════════════════
 *
 * AudioWorkletProcessor que convierte la frecuencia fundamental de una
 * señal de audio en un voltaje de control DC proporcional (1V/Octava).
 *
 * Método de conversión (basado en hardware original):
 *   1. Detección de cruces por cero. El primer medio ciclo da una primera
 *      lectura; después se mide el periodo entero (el monoestable de la placa
 *      se dispara una vez por periodo), promediado en el bloque
 *   2. Estimación de frecuencia, con el cruce situado entre muestras
 *   3. Conversión logarítmica: freq → log2(freq/ref) * V/Oct
 *   4. Track & Hold: mantiene último voltaje válido si señal < umbral
 *
 * Entrada: 1 canal de audio (input 0)
 * Salida:  1 canal DC (output 0, canal 0) — voltaje de control
 *
 * Referencia: Plano D100-25 C1, Manual Datanomics 1982
 */

// ─────────────────────────────────────────────────────────────────────────
// CONSTANTES
// ─────────────────────────────────────────────────────────────────────────

const MIN_FREQ = 250;
const MAX_FREQ = 8000;
const RANGE_TOLERANCE = 0.995;   // los extremos del rango entran, con su error de medida
const AMPLITUDE_THRESHOLD = 0.02;
const VOLTS_PER_OCTAVE = 1.0;
const DIGITAL_TO_VOLTAGE = 4.0;
const REFERENCE_FREQ = 440;

class PitchToVoltageConverterProcessor extends AudioWorkletProcessor {
  constructor(options) {
    super();

    // Estado del procesador
    this._dormant = false;
    this._stopped = false;

    // Parámetro: factor de spread del dial Range
    this._spreadFactor = 1.0; // dial=7 → 1:1

    // Estado del detector de pitch
    this._sampleCounter = 0;     // contador global de muestras
    this._resetDetector();

    // Track & Hold
    this._heldVoltage = 0;       // último voltaje válido retenido
    this._detectedFreq = 0;      // última frecuencia detectada

    // Manejar mensajes del main thread
    this.port.onmessage = (e) => this._handleMessage(e.data);
  }

  process(inputs, outputs) {
    if (this._stopped) return false;

    const output = outputs[0];
    const outputChannel = output[0];
    if (!outputChannel) return true;

    // En dormancy: silenciar salida pero mantener estado
    if (this._dormant) {
      outputChannel.fill(0);
      return true;
    }

    const input = inputs[0];
    const inputChannel = input?.[0];

    // Sin entrada conectada → mantener held voltage
    if (!inputChannel || inputChannel.length === 0) {
      this._resetDetector();
      outputChannel.fill(this._heldVoltage);
      return true;
    }

    // Calcular RMS del bloque para track & hold
    let sumSq = 0;
    for (let i = 0; i < inputChannel.length; i++) {
      sumSq += inputChannel[i] * inputChannel[i];
    }
    const rms = Math.sqrt(sumSq / inputChannel.length);

    if (rms < AMPLITUDE_THRESHOLD) {
      // Señal bajo umbral → mantener último voltaje (track & hold). Los cruces
      // de antes del silencio ya no sirven para medir la nota siguiente.
      this._resetDetector();
      outputChannel.fill(this._heldVoltage);
      return true;
    }

    let detectedFreq = this._detectedFreq;
    let lastRise = -1;   // último cruce ascendente de este bloque
    let periods = 0;     // periodos enteros desde this._riseTime
    let prev = this._prevSample;

    for (let i = 0; i < inputChannel.length; i++) {
      const sample = inputChannel[i];
      if (prev !== null && (sample >= 0) !== (prev >= 0)) {
        // El cruce cae entre las dos muestras: sin situarlo, a 1 kHz el paso
        // de una muestra ya son 70 cents
        const time = this._sampleCounter + i - sample / (sample - prev);
        if (sample >= 0) {
          if (this._riseTime >= 0) {
            periods++;
            lastRise = time;
          } else {
            this._riseTime = time;
          }
        }
        if (!this._periodMeasured) {
          if (this._firstCrossing < 0) {
            this._firstCrossing = time;
          } else {
            const freq = sampleRate / (2 * (time - this._firstCrossing));
            if (freq >= MIN_FREQ && freq <= MAX_FREQ) detectedFreq = freq;
            this._periodMeasured = true;
          }
        }
      }
      prev = sample;
    }
    this._prevSample = prev;

    if (periods > 0) {
      const freq = sampleRate * periods / (lastRise - this._riseTime);
      this._riseTime = lastRise;
      // Filtrar frecuencias fuera de rango
      if (freq >= MIN_FREQ * RANGE_TOLERANCE && freq <= MAX_FREQ / RANGE_TOLERANCE) {
        detectedFreq = freq;
      }
    }

    this._sampleCounter += inputChannel.length;
    this._detectedFreq = detectedFreq;

    // Convertir frecuencia a voltaje (logarítmico, 1V/Oct)
    if (detectedFreq > 0) {
      const octaves = Math.log2(detectedFreq / REFERENCE_FREQ);
      this._heldVoltage = (octaves * VOLTS_PER_OCTAVE * this._spreadFactor) / DIGITAL_TO_VOLTAGE;
    }

    // Escribir voltaje DC constante en el bloque
    outputChannel.fill(this._heldVoltage);

    return true;
  }

  /** Olvida los cruces: la próxima medida empieza de cero. */
  _resetDetector() {
    this._prevSample = null;      // muestra anterior
    this._riseTime = -1;          // último cruce ascendente medido
    this._firstCrossing = -1;     // primer cruce, para el medio ciclo inicial
    this._periodMeasured = false; // ya hubo primera lectura
  }

  _handleMessage(data) {
    switch (data.type) {
      case 'setRange':
        this._spreadFactor = this._rangeDialToSpread(data.value);
        break;
      case 'setDormant':
        this._dormant = !!data.dormant;
        this._resetDetector();
        break;
      case 'stop':
        this._stopped = true;
        break;
    }
  }

  /**
   * Convierte dial Range (0-10) a factor de spread.
   * 0→-2, 3.5→0, 7→1, 10→2
   */
  _rangeDialToSpread(dial) {
    if (dial <= 3.5) {
      return -2 * (1 - dial / 3.5);
    }
    if (dial <= 7) {
      return (dial - 3.5) / (7 - 3.5);
    }
    return 1 + (dial - 7) / (10 - 7);
  }
}

registerProcessor('pitch-to-voltage-converter', PitchToVoltageConverterProcessor);
