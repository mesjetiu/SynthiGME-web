/**
 * ═══════════════════════════════════════════════════════════════════════════
 * DIGITAL SEQUENCER 1000 — AudioWorklet Processor
 * ═══════════════════════════════════════════════════════════════════════════
 *
 * Emulación del secuenciador digital del Synthi 100 (modelo Cuenca 1982).
 *
 * Genera 13 canales de salida simultáneos:
 *   Canal 0:    Tensión del mando Clock Rate (Panel 6, fila 110)
 *   Canal 1:    (libre)
 *   Canal 2-3:  Voltage A, Voltage B
 *   Canal 4:    Key 1
 *   Canal 5-6:  Voltage C, Voltage D
 *   Canal 7:    Key 2
 *   Canal 8-9:  Voltage E, Voltage F
 *   Canal 10:   Key 3
 *   Canal 11:   Key 4 (Panel 6, fila 109, y Panel 5, fila 87)
 *   Canal 12:   Clock pulse (Panel 5, fila 88)
 *
 * Acepta 8 entradas:
 *   Input 0: Clock externo (Panel 5, col 51)
 *   Input 1: Reset externo (Panel 5, col 52)
 *   Input 2: Forward externo (Panel 5, col 53)
 *   Input 3: Reverse externo (Panel 5, col 54)
 *   Input 4: Stop externo (Panel 5, col 55)
 *   Input 5: A·C·E voltage in (Panel 6, col 60)
 *   Input 6: B·D·F voltage in (Panel 6, col 61)
 *   Input 7: Key digital in (Panel 6, col 62)
 *
 * Fase 2: Clock interno + estructura base.
 * Fase 3: FSM de transporte (counter, botones, entradas externas).
 * Fase 4: Grabación y reproducción (memoria 8K, switches, knobs, 8-bit DAC).
 * Siguiente: Fase 5 (Módulo de audio main thread).
 *
 * @see sequencer.config.js — Parámetros de configuración
 * @see modules/sequencerModule.js — Módulo de audio (main thread)
 */

// ─────────────────────────────────────────────────────────────────────────────
// DEFAULTS (overridable via processorOptions from sequencer.config.js)
// ─────────────────────────────────────────────────────────────────────────────

const DEFAULTS = {
  clockMinFreq:        0.1,      // Hz — frecuencia mínima del reloj interno
  clockMaxFreq:        500,      // Hz — frecuencia máxima (compatible Z80)
  clockPulseWidth:     0.005,    // 5 ms — ancho del pulso clock
  extClockThreshold:   1.0,      // V — «voltage greater than 1 volt will activate» (Handbook)
  extClockLowThreshold: 0.5,     // V — umbral bajo del Schmitt trigger (histéresis)
  extClockBlankingTime: 0.0005,  // 0.5 ms — blanking anti-ringing
  analogVoltageRange:  7,        // 0-7V DC por canal analógico
  keyOnVoltage:        5,        // +5V cuando key activa
  keyThreshold:        0.6,      // V — umbral del Schmitt trigger para grabar key
  clockRateKnobVoltage: -12      // V — lo que da el mando Clock Rate a tope (fila 110)
};

// Aquí dentro todo va en voltios. Al entrar y al salir se pasa a la escala del
// resto del instrumento, donde 1 en digital son 4 V.
const DIGITAL_TO_VOLTAGE = 4;

/** Índice del canal de salida del clock */
const CH_CLOCK = 12;

/** Total de canales de salida */
const TOTAL_CHANNELS = 13;

// ─── Canales de salida individuales ───────────────────────────────────────
const CH_CLOCK_RATE = 0;
const CH_VOLTAGE_A = 2;
const CH_VOLTAGE_B = 3;
const CH_KEY1 = 4;
const CH_VOLTAGE_C = 5;
const CH_VOLTAGE_D = 6;
const CH_KEY2 = 7;
const CH_VOLTAGE_E = 8;
const CH_VOLTAGE_F = 9;
const CH_KEY3 = 10;
const CH_KEY4 = 11;

const ANALOG_RESOLUTION = 256;      // 8-bit → 0-255 (structural, not tunable)

// ─── Índices de entradas de conversión ────────────────────────────────────
const INPUT_VOLTAGE_ACE = 5;
const INPUT_VOLTAGE_BDF = 6;
const INPUT_KEY = 7;

// ─── Índices de bytes en un evento (8 bytes por evento) ──────────────────
const BYTE_VOLTAGE_A = 0;
const BYTE_VOLTAGE_B = 1;
const BYTE_VOLTAGE_C = 2;
const BYTE_VOLTAGE_D = 3;
const BYTE_VOLTAGE_E = 4;
const BYTE_VOLTAGE_F = 5;
const BYTE_KEYS = 6;
// Byte 7 = padding (Z80 alignment)

// ─── Estados de transporte ────────────────────────────────────────────────
const STATE_STOPPED = 0;
const STATE_RUNNING_FORWARD = 1;
const STATE_RUNNING_REVERSE = 2;
const STATE_TEST_MODE = 3;

// ─── De dónde salen las salidas ahora mismo ───────────────────────────────
const SALIDA_MEMORIA = 0;   // del paso en que está el contador
const SALIDA_CERO = 1;      // Master Reset las ha puesto a cero
const SALIDA_TEST = 2;      // Test O/P: todas al máximo

// ─── Qué enseña el visor ──────────────────────────────────────────────────
const VISTA_PASO = 0;
const VISTA_DESBORDE = 1;   // «ofof»
const VISTA_TEST = 2;       // «CAll»

/** Número máximo de eventos (posiciones 0-1023) */
const MAX_EVENTS = 1024;
/** Los bloques en que la reparte core/memoriaSecuenciador.js */
const PASOS_POR_BLOQUE = 16;

// ─── Índices de entradas de transporte externo ────────────────────────────
const INPUT_RESET = 1;
const INPUT_FORWARD = 2;
const INPUT_REVERSE = 3;
const INPUT_STOP = 4;

// ─────────────────────────────────────────────────────────────────────────────
// PROCESSOR
// ─────────────────────────────────────────────────────────────────────────────

class SequencerProcessor extends AudioWorkletProcessor {

  constructor(options) {
    super();

    // ─── Config from processorOptions (sequencer.config.js) ────────────
    const opts = options?.processorOptions ?? {};
    this._clockMinFreq       = opts.clockMinFreq       ?? DEFAULTS.clockMinFreq;
    this._clockMaxFreq       = opts.clockMaxFreq       ?? DEFAULTS.clockMaxFreq;
    this._clockFreqRatio     = this._clockMaxFreq / this._clockMinFreq;
    this._clockPulseWidth    = opts.clockPulseWidth     ?? DEFAULTS.clockPulseWidth;
    this._extClockThreshold  = opts.extClockThreshold   ?? DEFAULTS.extClockThreshold;
    this._extClockLowThreshold = opts.extClockLowThreshold ?? DEFAULTS.extClockLowThreshold;
    this._extClockBlankingTime = opts.extClockBlankingTime ?? DEFAULTS.extClockBlankingTime;
    this._analogVoltageRange = opts.analogVoltageRange   ?? DEFAULTS.analogVoltageRange;
    this._keyOnVoltage       = opts.keyOnVoltage         ?? DEFAULTS.keyOnVoltage;
    this._keyThreshold       = opts.keyThreshold         ?? DEFAULTS.keyThreshold;
    this._clockRateKnobVoltage = opts.clockRateKnobVoltage ?? DEFAULTS.clockRateKnobVoltage;

    // ─── Estado del reloj interno ──────────────────────────────────────
    this._clockRate = 5;          // el mando, de 0 a 10
    this._clockFreq = this._clockRateDialToFreq(this._clockRate);
    this._clockSamplesUntilNext = 0;
    this._clockIntervalLength = 0;
    this._clockPulseSamples = 0;  // calculado al primer process()
    this._clockPulseRemaining = 0;
    this._runClock = true;        // switch initial = true

    // ─── Estado del clock externo (Schmitt trigger con histéresis + blanking) ─
    this._extClockArmed = true;    // Armado: listo para detectar flanco de subida
    this._extClockBlanking = 0;    // Contador de blanking (samples restantes)
    this._extClockBlankingSamples = 0; // Calculado al primer process()

    // ─── FSM de transporte ─────────────────────────────────────────────
    this._transportState = STATE_STOPPED;
    this._counter = 0;
    this._overflow = false;

    this._vista = VISTA_PASO;

    // ─── En una sala, un solo secuenciador (SALA-DISTRIBUIDA.md) ───────
    // 'solo'      el de siempre
    // 'maestro'   igual, y cuenta cada paso al hilo principal
    // 'seguidor'  sin reloj, entradas ni grabación: da los pasos que le dicen
    this._papel = 'solo';
    this._contada = '';        // la última marcha contada
    this._cola = [];           // pasos por dar
    this._cadaPaso = 0;        // samples entre uno y otro
    this._hastaPaso = 0;
    this._salidaFinal = SALIDA_MEMORIA;  // de dónde salen las salidas tras el último

    // ─── Detección de flancos para entradas externas de transporte ─────
    // Schmitt trigger independiente por cada entrada (Reset, Forward, Reverse, Stop)
    this._extTransportArmed = [true, true, true, true, true]; // inputs 0-4
    this._extTransportBlanking = [0, 0, 0, 0, 0]; // blanking counters

    // ─── Memoria de eventos (1024 × 8 bytes) ─────────────────────────
    this._eventMemory = new Uint8Array(MAX_EVENTS * 8);
    // El hilo principal tiene una copia: se le manda lo que se graba. Si él
    // escribe entretanto en ese trozo, lo grabado antes lleva la tanda vieja de
    // su bloque y no cuenta.
    this._tandas = new Array(MAX_EVENTS / PASOS_POR_BLOQUE).fill(0);
    this._pasoAntes = new Uint8Array(8);

    // ─── Switches de grabación ───────────────────────────────────────
    // Cada switch tiene { analog: ['A','B',...], digital: ['key1',...] }
    this._recordSwitches = {
      abKey1: false, b: false,
      cdKey2: false, d: false,
      efKey3: false, f: false,
      key4: false
    };

    // ─── Knobs de salida (Panel 4) ───────────────────────────────────
    this._knobVoltageA = 10;  // 0-10 linear, initial = 10 (full)
    this._knobVoltageB = 10;
    this._knobVoltageC = 10;
    this._knobVoltageD = 10;
    this._knobVoltageE = 10;
    this._knobVoltageF = 10;
    this._knobKey1 = 0;       // -5 to +5 bipolar, initial = 0
    this._knobKey2 = 0;
    this._knobKey3 = 0;
    this._knobKey4 = 0;

    // ─── Valores DC actuales de playback (sample & hold) ─────────────
    this._currentOutputs = new Float32Array(CH_CLOCK); // 12 canales, en voltios
    this._outputsBefore = new Float32Array(CH_CLOCK);  // los del último cambio dentro del bloque
    this._outputsChanged = false;
    this._salida = SALIDA_CERO;

    // ─── Últimos valores muestreados de inputs analógicos ────────────
    this._lastInputACE = 0;
    this._lastInputBDF = 0;
    this._lastInputKey = 0;

    // ─── Control ──────────────────────────────────────────────────────
    this._dormant = false;
    this._stopped = false;

    // ─── Mensajes desde main thread ──────────────────────────────────
    this.port.onmessage = (e) => this._handleMessage(e.data);
  }

  /**
   * Procesa un bloque de audio (128 samples).
   */
  process(inputs, outputs, parameters) {
    if (this._stopped) return false;

    const output = outputs[0];
    if (!output || output.length < TOTAL_CHANNELS) return true;

    const blockSize = output[0].length;

    // Calcular ancho de pulso clock en samples (una sola vez)
    if (this._clockPulseSamples === 0) {
      this._clockPulseSamples = Math.round(this._clockPulseWidth * sampleRate);
      this._extClockBlankingSamples = Math.round(this._extClockBlankingTime * sampleRate);
    }

    // ─── Dormancy: silencio pero el clock sigue corriendo ─────────────
    if (this._dormant) {
      for (let i = 0; i < blockSize; i++) this._avanzar(i, inputs);
      // Silenciar todas las salidas
      for (let ch = 0; ch < TOTAL_CHANNELS; ch++) {
        output[ch].fill(0);
      }
      return true;
    }

    // ─── Generación sample a sample ──────────────────────────────────
    const clockChannel = output[CH_CLOCK];

    // Muestrear inputs analógicos antes del loop (disponible para grabación)
    const lastSample = blockSize - 1;
    // Sin nada conectado la entrada viene vacía: 0 V, no lo último que hubo
    this._lastInputACE = (inputs[INPUT_VOLTAGE_ACE]?.[0]?.[lastSample] ?? 0) * DIGITAL_TO_VOLTAGE;
    this._lastInputBDF = (inputs[INPUT_VOLTAGE_BDF]?.[0]?.[lastSample] ?? 0) * DIGITAL_TO_VOLTAGE;
    this._lastInputKey = (inputs[INPUT_KEY]?.[0]?.[lastSample] ?? 0) * DIGITAL_TO_VOLTAGE;

    // Cada cambio de paso se escribe desde su muestra: con el reloj rápido caben
    // varios en un bloque
    let from = 0;
    this._outputsBefore.set(this._currentOutputs);
    this._outputsChanged = false;

    for (let i = 0; i < blockSize; i++) {
      this._avanzar(i, inputs);
      if (this._outputsChanged) {
        this._writeOutputs(output, this._outputsBefore, from, i);
        this._outputsBefore.set(this._currentOutputs);
        this._outputsChanged = false;
        from = i;
      }

      // Clock pulse output
      if (this._clockPulseRemaining > 0) {
        clockChannel[i] = this._keyOnVoltage / DIGITAL_TO_VOLTAGE;
        this._clockPulseRemaining--;
      } else {
        clockChannel[i] = 0.0;
      }
    }

    // ─── Canales 0-11: playback DC (sample & hold) ───────────────────
    this._writeOutputs(output, this._currentOutputs, from, blockSize);
    output[CH_CLOCK_RATE].fill(this._clockRateKnobVoltage * this._clockRate / 10 / DIGITAL_TO_VOLTAGE);

    return true;
  }

  /** Escribe los 12 canales de playback en un tramo del bloque. */
  _writeOutputs(output, volts, from, to) {
    for (let ch = 0; ch < CH_CLOCK; ch++) {
      output[ch].fill(volts[ch] / DIGITAL_TO_VOLTAGE, from, to);
    }
  }

  /** Un sample: el reloj y las entradas de transporte, o la cola de quien sigue a otro. */
  _avanzar(i, inputs) {
    if (this._papel === 'seguidor') {
      this._avanzarCola();
      return;
    }
    // Reloj (interno + externo) y entradas externas de transporte (inputs 1-4)
    this._advanceClock(i, inputs);
    this._checkExternalTransport(i, inputs);
  }

  /**
   * Avanza el reloj un sample.
   * El clock interno SOLO genera el pulso de salida (ch 12, fila 88).
   * El counter avanza SOLO por señal en la entrada de clock (ch 0, col 51).
   * El usuario debe parchear fila 88 → col 51 para que el clock interno
   * avance el secuenciador, tal como en el hardware real.
   * @param {number} sampleIndex - Índice del sample en el bloque actual
   * @param {Float32Array[][]} inputs - Entradas del worklet
   * @private
   */
  _advanceClock(sampleIndex, inputs) {
    // ── Clock interno: solo genera pulso de salida ───────────────────
    if (this._runClock) {
      if (this._clockSamplesUntilNext <= 0) {
        const interval = this._calculateClockInterval();
        this._clockSamplesUntilNext = interval;
        this._clockIntervalLength = interval;
        // Limitar ancho de pulso a ≤50% del periodo para garantizar
        // flanco de caída entre pulsos (necesario para detección vía matriz)
        this._clockPulseRemaining = Math.min(
          this._clockPulseSamples,
          Math.max(1, Math.floor(interval / 2))
        );
      }
      this._clockSamplesUntilNext--;
    }

    // ── Entrada de clock (input 0, col 51): Schmitt trigger + blanking ───
    // Histéresis: el trigger se dispara al cruzar EXT_CLOCK_THRESHOLD (HIGH)
    // y se re-arma solo cuando la señal cae bajo EXT_CLOCK_LOW_THRESHOLD (LOW)
    // DESPUÉS del período de blanking. El blanking se activa tanto al disparar
    // como al re-armar, protegiendo contra ringing en ambos flancos.
    const extInput = inputs[0];
    if (extInput && extInput[0]) {
      const extSample = extInput[0][sampleIndex] * DIGITAL_TO_VOLTAGE;
      if (this._extClockBlanking > 0) {
        this._extClockBlanking--;
      } else if (this._extClockArmed) {
        if (extSample >= this._extClockThreshold) {
          this._extClockArmed = false;
          this._extClockBlanking = this._extClockBlankingSamples;
          this._onTick();
        }
      } else {
        if (extSample < this._extClockLowThreshold) {
          this._extClockArmed = true;
          this._extClockBlanking = this._extClockBlankingSamples;
        }
      }
    }
  }

  /**
   * Procesa un tick del clock recibido por la entrada (col 51).
   * Orden del hardware real (Z80): avanza counter → graba A/D → lee D/A.
   * Las salidas reflejan lo recién grabado en la nueva posición.
   * @private
   */
  _onTick() {
    // Notificar tick al main thread
    this.port.postMessage({ type: 'tick' });

    // Avanzar counter según FSM
    switch (this._transportState) {
      case STATE_RUNNING_FORWARD:
        this._stepCounter(1);
        this._recordCurrentInputs();
        this._updateOutputsFromEvent(this._counter);
        break;
      case STATE_RUNNING_REVERSE:
        this._stepCounter(-1);
        this._recordCurrentInputs();
        this._updateOutputsFromEvent(this._counter);
        break;
      // STOPPED y TEST_MODE: no avanza
    }
    this._contarMarcha();
  }

  /**
   * Avanza o retrocede el counter un paso y notifica al main thread.
   * No actualiza salidas — el caller es responsable de llamar
   * _updateOutputsFromEvent() después de grabar (si aplica).
   * @param {number} direction +1 para avanzar, -1 para retroceder
   * @returns {boolean} true si el counter se movió, false si overflow/límite
   * @private
   */
  _stepCounter(direction) {
    if (direction > 0) {
      if (this._overflow) {
        this._vista = VISTA_DESBORDE;
        this.port.postMessage({ type: 'overflow', value: true });
        return false;
      }
      if (this._counter >= MAX_EVENTS - 1) {
        // Counter ya está en 1023, siguiente step → overflow
        this._overflow = true;
        this._vista = VISTA_DESBORDE;
        this.port.postMessage({ type: 'overflow', value: true });
        return false;
      }
      this._counter++;
    } else {
      // Handbook: tras «ofof», cambiar el sentido vuelve a poner en marcha
      this._overflow = false;
      if (this._counter <= 0) {
        this._counter = 0;
      } else {
        this._counter--;
      }
    }

    this._vista = VISTA_PASO;
    this.port.postMessage({
      type: 'counter',
      value: this._counter,
      text: this._counterToHex(this._counter)
    });

    return true;
  }

  /**
   * Convierte un valor de counter a hex de 4 dígitos.
   * @param {number} value
   * @returns {string} hex con 4 dígitos (e.g. "0000", "03ff")
   * @private
   */
  _counterToHex(value) {
    return value.toString(16).padStart(4, '0');
  }

  /**
   * Detecta flancos positivos en las entradas externas de transporte.
   * @param {number} sampleIndex
   * @param {Float32Array[][]} inputs
   * @private
   */
  _checkExternalTransport(sampleIndex, inputs) {
    for (let inp = INPUT_RESET; inp <= INPUT_STOP; inp++) {
      const inputData = inputs[inp];
      if (!inputData || !inputData[0]) continue;

      const sample = inputData[0][sampleIndex] * DIGITAL_TO_VOLTAGE;

      if (this._extTransportBlanking[inp] > 0) {
        this._extTransportBlanking[inp]--;
      } else if (this._extTransportArmed[inp]) {
        if (sample >= this._extClockThreshold) {
          this._extTransportArmed[inp] = false;
          this._extTransportBlanking[inp] = this._extClockBlankingSamples;
          this._handleExternalTransport(inp);
        }
      } else {
        if (sample < this._extClockLowThreshold) {
          this._extTransportArmed[inp] = true;
          this._extTransportBlanking[inp] = this._extClockBlankingSamples;
        }
      }
    }
  }

  /**
   * Procesa un flanco externo de transporte.
   * @param {number} inputIndex - Índice de la entrada (1-4)
   * @private
   */
  _handleExternalTransport(inputIndex) {
    if (this._transportState === STATE_TEST_MODE) return; // hasta el Master Reset
    switch (inputIndex) {
      case INPUT_RESET:
        this._doResetSequence();
        break;
      case INPUT_FORWARD:
        this._transportState = STATE_RUNNING_FORWARD;
        break;
      case INPUT_REVERSE:
        this._transportState = STATE_RUNNING_REVERSE;
        break;
      case INPUT_STOP:
        this._transportState = STATE_STOPPED;
        break;
    }
    this._contarMarcha();
  }

  /**
   * Resetea el counter a 0 sin cambiar el estado de transporte.
   * @private
   */
  _doResetSequence() {
    this._counter = 0;
    this._overflow = false;
    this._updateOutputsFromEvent(0);
    this._vista = VISTA_PASO;
    this.port.postMessage({ type: 'reset', value: 0, text: '0000' });
  }

  /**
   * Master reset: counter a 0, estado a STOPPED, limpia overflow y outputs.
   * @private
   */
  _doMasterReset() {
    this._counter = 0;
    this._overflow = false;
    this._transportState = STATE_STOPPED;
    this._ponerACero();
    this._vista = VISTA_PASO;
    this.port.postMessage({ type: 'reset', value: 0, text: '0000' });
  }

  // ─────────────────────────────────────────────────────────────────────────
  // UN SOLO SECUENCIADOR PARA VARIOS APARATOS
  // ─────────────────────────────────────────────────────────────────────────

  /**
   * Cuenta por dónde va, si ha cambiado algo. Lo grabado en este paso ya se ha
   * mandado antes: quien lo siga lo tendrá al llegar a él.
   * @private
   */
  _contarMarcha() {
    if (this._papel !== 'maestro') return;
    const marcha = { paso: this._counter, transporte: this._transportState, desborde: this._overflow, salida: this._salida, vista: this._vista };
    const foto = Object.values(marcha).join();
    if (foto === this._contada) return;
    this._contada = foto;
    this.port.postMessage({ type: 'marcha', ...marcha });
  }

  /**
   * Cambia de papel. Quien deja de seguir continúa desde el último paso que le
   * dijeron: su reloj espera un periodo entero, y una entrada que ya estuviera
   * alta no cuenta como un flanco.
   * @param {{ papel: string, marcha?: Object }} data - con marcha, se coloca ahí antes
   * @private
   */
  _ponerPapel({ papel, marcha }) {
    if (marcha) {
      this._ponerEstado(marcha);
      this._colocar(marcha.paso, marcha.salida);
    }
    if (this._papel === 'seguidor' && papel !== 'seguidor') {
      if (this._cola.length) this._colocar(this._cola.at(-1), this._salidaFinal);
      this._clockSamplesUntilNext = this._clockIntervalLength = this._calculateClockInterval();
      this._extClockArmed = false;
      this._extTransportArmed.fill(false);
    }
    this._cola.length = 0;
    this._hastaPaso = 0;
    this._clockPulseRemaining = 0;
    this._papel = papel;
    this._contada = '';
    this._contarMarcha();
  }

  _ponerEstado({ transporte, desborde, vista }) {
    this._transportState = transporte;
    this._overflow = desborde;
    this._vista = vista;
  }

  /**
   * Los pasos que ha dado el que lleva el secuenciador, repartidos en el tiempo
   * que le han costado. Si aún quedaban de los de antes, se dan todos en ese
   * mismo tiempo: no se acumula retraso.
   * @param {{ pasos: number[], ms: number }} data - y cómo queda tras el último
   * @private
   */
  _seguir(data) {
    this._ponerEstado(data);
    this._salidaFinal = data.salida;
    this._cola.push(...data.pasos);
    this._cadaPaso = Math.round(data.ms / 1000 * sampleRate / this._cola.length);
    this._hastaPaso = Math.min(this._hastaPaso, this._cadaPaso);
  }

  _avanzarCola() {
    if (this._hastaPaso > 0) {
      this._hastaPaso--;
      return;
    }
    if (!this._cola.length) return;
    const paso = this._cola.shift();
    // Aquí no corre el reloj: en su salida (fila 88) hay un pulso por paso
    if (paso !== this._counter && this._runClock) {
      this._clockPulseRemaining = this._cadaPaso ? Math.min(this._clockPulseSamples, Math.ceil(this._cadaPaso / 2)) : this._clockPulseSamples;
    }
    this._colocar(paso, this._cola.length ? SALIDA_MEMORIA : this._salidaFinal);
    this._hastaPaso = this._cadaPaso;
  }

  /** Pone el contador en un paso, y las salidas como toque. */
  _colocar(paso, salida) {
    this._counter = paso;
    if (salida === SALIDA_TEST) this._setTestOutputs();
    else this._updateOutputsFromEvent(paso);
    if (salida === SALIDA_CERO) this._ponerACero();
  }

  _ponerACero() {
    this._currentOutputs.fill(0);
    this._outputsChanged = true;
    this._salida = SALIDA_CERO;
  }

  // ─────────────────────────────────────────────────────────────────────────
  // GRABACIÓN Y REPRODUCCIÓN
  // ─────────────────────────────────────────────────────────────────────────

  /**
   * Graba los inputs actuales en la posición del counter, según switches activos.
   * Se almacena el último sample muestreado del bloque anterior.
   * @private
   */
  _recordCurrentInputs() {
    const pos = this._counter;
    const offset = pos * 8;
    for (let i = 0; i < 8; i++) this._pasoAntes[i] = this._eventMemory[offset + i];

    // Muestrear inputs (último valor conocido)
    const aceV = this._lastInputACE;
    const bdfV = this._lastInputBDF;
    const keyV = this._lastInputKey;

    // Cuantizar voltajes a 8-bit
    const aceByte = this._voltageToByte(aceV);
    const bdfByte = this._voltageToByte(bdfV);
    const keyBits = (keyV > this._keyThreshold) ? 0x0F : 0x00; // 4 keys simultáneos

    // Grabar según switches activos
    const sw = this._recordSwitches;

    // abKey1: graba A (ACE), B (BDF), Key1
    if (sw.abKey1) {
      this._eventMemory[offset + BYTE_VOLTAGE_A] = aceByte;
      this._eventMemory[offset + BYTE_VOLTAGE_B] = bdfByte;
      this._eventMemory[offset + BYTE_KEYS] =
        (this._eventMemory[offset + BYTE_KEYS] & 0x0E) | (keyBits & 0x01);
    }

    // b: graba solo B (BDF)
    if (sw.b) {
      this._eventMemory[offset + BYTE_VOLTAGE_B] = bdfByte;
    }

    // cdKey2: graba C (ACE), D (BDF), Key2
    if (sw.cdKey2) {
      this._eventMemory[offset + BYTE_VOLTAGE_C] = aceByte;
      this._eventMemory[offset + BYTE_VOLTAGE_D] = bdfByte;
      this._eventMemory[offset + BYTE_KEYS] =
        (this._eventMemory[offset + BYTE_KEYS] & 0x0D) | (keyBits & 0x02);
    }

    // d: graba solo D (BDF)
    if (sw.d) {
      this._eventMemory[offset + BYTE_VOLTAGE_D] = bdfByte;
    }

    // efKey3: graba E (ACE), F (BDF), Key3
    if (sw.efKey3) {
      this._eventMemory[offset + BYTE_VOLTAGE_E] = aceByte;
      this._eventMemory[offset + BYTE_VOLTAGE_F] = bdfByte;
      this._eventMemory[offset + BYTE_KEYS] =
        (this._eventMemory[offset + BYTE_KEYS] & 0x0B) | (keyBits & 0x04);
    }

    // f: graba solo F (BDF)
    if (sw.f) {
      this._eventMemory[offset + BYTE_VOLTAGE_F] = bdfByte;
    }

    // key4: graba solo Key4
    if (sw.key4) {
      this._eventMemory[offset + BYTE_KEYS] =
        (this._eventMemory[offset + BYTE_KEYS] & 0x07) | (keyBits & 0x08);
    }

    if (this._pasoAntes.some((b, i) => b !== this._eventMemory[offset + i])) {
      this.port.postMessage({ type: 'grabado', paso: pos, bytes: this._eventMemory.slice(offset, offset + 8), tanda: this._tandas[Math.floor(pos / PASOS_POR_BLOQUE)] });
    }
  }

  /**
   * Escribe en la memoria desde el hilo principal: un patch, o un trozo que ha
   * grabado otro aparato de la sala.
   * @param {{ paso: number, datos: Uint8Array, tanda: number }} data - bloques enteros
   * @private
   */
  _ponerMemoria({ paso, datos, tanda }) {
    this._eventMemory.set(datos, paso * 8);
    this._tandas.fill(tanda, paso / PASOS_POR_BLOQUE, (paso + datos.length / 8) / PASOS_POR_BLOQUE);
    if (this._salida === SALIDA_MEMORIA) this._updateOutputsFromEvent(this._counter);
  }

  /**
   * Convierte un voltaje analógico (0-7V) a byte (0-255) con clamp.
   * @param {number} voltage
   * @returns {number} Byte 0-255
   * @private
   */
  _voltageToByte(voltage) {
    if (voltage <= 0) return 0;
    if (voltage >= this._analogVoltageRange) return 255;
    return Math.round((voltage / this._analogVoltageRange) * 255);
  }

  /**
   * Convierte un byte (0-255) a voltaje analógico (0-7V).
   * @param {number} byte8
   * @returns {number} Voltaje
   * @private
   */
  _byteToVoltage(byte8) {
    return (byte8 / 255) * this._analogVoltageRange;
  }

  /**
   * Lee el evento en la posición dada y actualiza _currentOutputs.
   * Aplica knob scaling.
   * @param {number} pos - Posición del evento (0-1023)
   * @private
   */
  _updateOutputsFromEvent(pos) {
    const offset = pos * 8;
    this._salida = SALIDA_MEMORIA;
    this._outputsChanged = true;

    // Voltajes A-F → canales 2-9 (con huecos para keys)
    this._currentOutputs[CH_VOLTAGE_A] =
      this._byteToVoltage(this._eventMemory[offset + BYTE_VOLTAGE_A]) *
      (this._knobVoltageA / 10);
    this._currentOutputs[CH_VOLTAGE_B] =
      this._byteToVoltage(this._eventMemory[offset + BYTE_VOLTAGE_B]) *
      (this._knobVoltageB / 10);
    this._currentOutputs[CH_VOLTAGE_C] =
      this._byteToVoltage(this._eventMemory[offset + BYTE_VOLTAGE_C]) *
      (this._knobVoltageC / 10);
    this._currentOutputs[CH_VOLTAGE_D] =
      this._byteToVoltage(this._eventMemory[offset + BYTE_VOLTAGE_D]) *
      (this._knobVoltageD / 10);
    this._currentOutputs[CH_VOLTAGE_E] =
      this._byteToVoltage(this._eventMemory[offset + BYTE_VOLTAGE_E]) *
      (this._knobVoltageE / 10);
    this._currentOutputs[CH_VOLTAGE_F] =
      this._byteToVoltage(this._eventMemory[offset + BYTE_VOLTAGE_F]) *
      (this._knobVoltageF / 10);

    // Keys 1-4 → canales 4, 7, 10, 11
    const keys = this._eventMemory[offset + BYTE_KEYS];
    this._currentOutputs[CH_KEY1] = (keys & 0x01) ? this._knobKey1 : 0;
    this._currentOutputs[CH_KEY2] = (keys & 0x02) ? this._knobKey2 : 0;
    this._currentOutputs[CH_KEY3] = (keys & 0x04) ? this._knobKey3 : 0;
    this._currentOutputs[CH_KEY4] = (keys & 0x08) ? this._knobKey4 : 0;
  }

  /**
   * Activa las salidas de test: todos los canales al máximo, que es lo que se
   * usa para calibrar con los mandos de salida.
   * @private
   */
  _setTestOutputs() {
    this._salida = SALIDA_TEST;
    this._outputsChanged = true;
    // Voltajes A-F al máximo (7V), por su mando
    this._currentOutputs[CH_VOLTAGE_A] = this._analogVoltageRange * (this._knobVoltageA / 10);
    this._currentOutputs[CH_VOLTAGE_B] = this._analogVoltageRange * (this._knobVoltageB / 10);
    this._currentOutputs[CH_VOLTAGE_C] = this._analogVoltageRange * (this._knobVoltageC / 10);
    this._currentOutputs[CH_VOLTAGE_D] = this._analogVoltageRange * (this._knobVoltageD / 10);
    this._currentOutputs[CH_VOLTAGE_E] = this._analogVoltageRange * (this._knobVoltageE / 10);
    this._currentOutputs[CH_VOLTAGE_F] = this._analogVoltageRange * (this._knobVoltageF / 10);
    // Keys activas: los voltios de su mando
    this._currentOutputs[CH_KEY1] = this._knobKey1;
    this._currentOutputs[CH_KEY2] = this._knobKey2;
    this._currentOutputs[CH_KEY3] = this._knobKey3;
    this._currentOutputs[CH_KEY4] = this._knobKey4;
  }

  /**
   * Calcula el intervalo en samples hasta el próximo tick del clock interno.
   * @returns {number} Samples hasta el próximo tick
   * @private
   */
  _calculateClockInterval() {
    const period = 1 / this._clockFreq;
    return Math.max(1, Math.round(period * sampleRate));
  }

  /**
   * Convierte el valor del dial Clock Rate (0-10) a frecuencia del reloj.
   *
   * Mapeo exponencial: dial 0 → 0.1 Hz, dial 5 → ~7.07 Hz, dial 10 → 500 Hz
   *
   *   freq = CLOCK_MIN_FREQ × CLOCK_FREQ_RATIO^(dial / 10)
   *        = 0.1 × 5000^(dial / 10)
   *
   * @param {number} dialValue - Valor del dial Clock Rate (0-10)
   * @returns {number} Frecuencia en Hz
   * @private
   */
  _clockRateDialToFreq(dialValue) {
    const normalized = dialValue / 10; // 0..1
    return this._clockMinFreq * Math.pow(this._clockFreqRatio, normalized);
  }

  /**
   * Procesa mensajes desde el hilo principal.
   * @param {Object} data - Mensaje recibido
   * @private
   */
  _handleMessage(data) {
    switch (data.type) {
      case 'setClockRate': {
        const oldFreq = this._clockFreq;
        this._clockRate = data.value;
        this._clockFreq = this._clockRateDialToFreq(data.value);

        // Recálculo proporcional mid-cycle
        if (this._clockIntervalLength > 0 && oldFreq > 0) {
          const elapsed = this._clockIntervalLength - this._clockSamplesUntilNext;
          const fraction = elapsed / this._clockIntervalLength;
          const newBasePeriod = Math.max(
            Math.round(sampleRate / this._clockFreq),
            1
          );
          const newRemaining = Math.round(newBasePeriod * (1 - fraction));
          this._clockSamplesUntilNext = Math.max(0, newRemaining);
          this._clockIntervalLength = elapsed + this._clockSamplesUntilNext;
        }
        break;
      }

      case 'setRunClock':
        this._runClock = !!data.value;
        if (!this._runClock) {
          // Al parar el clock, limpiar pulso residual
          this._clockPulseRemaining = 0;
        }
        break;

      case 'button':
        this._handleButton(data.value);
        break;

      case 'setPapel':
        this._ponerPapel(data);
        break;

      case 'seguir':
        this._seguir(data);
        break;

      case 'setSwitch':
        if (data.switch in this._recordSwitches) {
          this._recordSwitches[data.switch] = !!data.value;
        }
        break;

      case 'setMemoria':
        this._ponerMemoria(data);
        break;

      case 'setKnob':
        this._handleKnob(data.knob, data.value);
        break;

      case 'setDormant':
        this._dormant = !!data.value;
        if (!this._dormant) {
          // Limpiar pulso residual de eventos fantasma durante dormancy
          this._clockPulseRemaining = 0;
        }
        break;

      case 'stop':
        this._stopped = true;
        break;
    }
  }

  /**
   * Procesa cambios de knobs de salida del Panel 4.
   * @param {string} knob - Nombre del knob
   * @param {number} value - Valor del knob
   * @private
   */
  _handleKnob(knob, value) {
    switch (knob) {
      case 'voltageA': this._knobVoltageA = value; break;
      case 'voltageB': this._knobVoltageB = value; break;
      case 'voltageC': this._knobVoltageC = value; break;
      case 'voltageD': this._knobVoltageD = value; break;
      case 'voltageE': this._knobVoltageE = value; break;
      case 'voltageF': this._knobVoltageF = value; break;
      case 'key1': this._knobKey1 = value; break;
      case 'key2': this._knobKey2 = value; break;
      case 'key3': this._knobKey3 = value; break;
      case 'key4': this._knobKey4 = value; break;
    }
    // Re-calcular outputs con nuevos knob values. A cero (Master Reset) no hay
    // nada que escalar.
    if (this._salida === SALIDA_TEST) this._setTestOutputs();
    else if (this._salida === SALIDA_MEMORIA) this._updateOutputsFromEvent(this._counter);
    this._contarMarcha();
  }

  /**
   * Procesa un botón de transporte.
   * @param {string} button - Nombre del botón
   * @private
   */
  _handleButton(button) {
    // Handbook: Test O/P se queda hasta que se pulsa Master Reset
    if (this._transportState === STATE_TEST_MODE && button !== 'masterReset') return;
    switch (button) {
      case 'masterReset':
        this._doMasterReset();
        break;

      case 'runForward':
        this._transportState = STATE_RUNNING_FORWARD;
        break;

      case 'runReverse':
        this._transportState = STATE_RUNNING_REVERSE;
        break;

      case 'stop':
        this._transportState = STATE_STOPPED;
        break;

      case 'resetSequence':
        this._doResetSequence();
        break;

      case 'stepForward':
        if (this._stepCounter(1)) {
          this._recordCurrentInputs();
          this._updateOutputsFromEvent(this._counter);
        }
        break;

      case 'stepReverse':
        if (this._stepCounter(-1)) {
          this._recordCurrentInputs();
          this._updateOutputsFromEvent(this._counter);
        }
        break;

      case 'testOP':
        this._transportState = STATE_TEST_MODE;
        this._setTestOutputs();
        this._vista = VISTA_TEST;
        this.port.postMessage({ type: 'testMode', value: true });
        break;
    }
    this._contarMarcha();
  }
}

registerProcessor('sequencer', SequencerProcessor);
