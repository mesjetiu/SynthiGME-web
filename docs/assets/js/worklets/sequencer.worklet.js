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
 *   Canal 12:   Reloj interno, cuadrada de 0 a 5 V (Panel 5, fila 88)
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
  clockMaxFreq:        50,       // Hz — frecuencia máxima (Handbook: «below 50 C/S»)
  extClockThreshold:   1.0,      // V — «voltage greater than 1 volt will activate» (Handbook)
  extClockLowThreshold: 0.5,     // V — umbral bajo del Schmitt trigger (histéresis)
  extClockBlankingTime: 0.0005,  // 0.5 ms — blanking anti-ringing
  analogVoltageRange:  7,        // 0-7V DC por canal analógico
  adcNoise:            0.2,      // peldaños — lo que tiembla a cada lado lo que se convierte
  keyOnVoltage:        5,        // +5V cuando key activa
  keyThreshold:        0.6,      // V — umbral del Schmitt trigger para grabar key
  outputUnityDial:     9,        // mando de nivel A-F en que sale lo mismo que se grabó
  clockRateKnobVoltage: -12      // V — lo que da el mando Clock Rate a tope (fila 110)
};

// Aquí dentro todo va en voltios. Al entrar y al salir se pasa a la escala del
// resto del instrumento, donde 1 en digital son 4 V.
const DIGITAL_TO_VOLTAGE = 4;

/** Índice del canal de salida del clock */
const CH_CLOCK = 12;

/** Lo que mete la palanca Stop Clock en la entrada de reloj */
const STOP_CLOCK_VOLTAGE = 12;

/** Total de canales de salida */
const TOTAL_CHANNELS = 13;

// ─── Canales de salida individuales ───────────────────────────────────────
const CH_CLOCK_RATE = 0;
/** Las pistas en el orden de sus bytes: [mando, canal] */
const CANALES_VOLTAJE = [['voltageA', 2], ['voltageB', 3], ['voltageC', 5], ['voltageD', 6], ['voltageE', 8], ['voltageF', 9]];
/** Y las llaves en el de sus bits */
const CANALES_LLAVE = [['key1', 4], ['key2', 7], ['key3', 10], ['key4', 11]];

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
    this._extClockThreshold  = opts.extClockThreshold   ?? DEFAULTS.extClockThreshold;
    this._extClockLowThreshold = opts.extClockLowThreshold ?? DEFAULTS.extClockLowThreshold;
    this._extClockBlankingTime = opts.extClockBlankingTime ?? DEFAULTS.extClockBlankingTime;
    this._analogVoltageRange = opts.analogVoltageRange   ?? DEFAULTS.analogVoltageRange;
    this._adcNoise           = opts.adcNoise             ?? DEFAULTS.adcNoise;
    this._keyOnVoltage       = opts.keyOnVoltage         ?? DEFAULTS.keyOnVoltage;
    this._keyThreshold       = opts.keyThreshold         ?? DEFAULTS.keyThreshold;
    this._outputUnityDial    = opts.outputUnityDial      ?? DEFAULTS.outputUnityDial;
    this._clockRateKnobVoltage = opts.clockRateKnobVoltage ?? DEFAULTS.clockRateKnobVoltage;

    // ─── Estado del reloj interno ──────────────────────────────────────
    this._clockRate = 5;          // el mando, de 0 a 10
    this._clockFreq = this._clockRateDialToFreq(this._clockRate);
    // Un 4046: cuadrada, alta la primera mitad de cada vuelta. En negativo espera, baja
    this._clockPhase = 0;
    // Al seguir a otro, un pulso por paso: lo que queda de él, si está alto, y lo
    // que ha de estar bajo antes
    this._pulsoCola = 0;
    this._altoCola = false;
    this._huecoCola = 0;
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
    // Niveles A-F, de 0 a 10, y llaves 1-4, de -5 a +5 V
    this._mandos = Object.fromEntries([
      ...CANALES_VOLTAJE.map(([nombre]) => [nombre, this._outputUnityDial]),
      ...CANALES_LLAVE.map(([nombre]) => [nombre, 0])
    ]);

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
    this._turno = 0;              // la pregunta por contestar (utils/latido.js)
    this._apartado = false;       // ya contestada: puede que no se entre aquí en un rato
    this._hasta = 0;              // la muestra por la que va el reloj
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
    this._ponerseAlDia();
    this._apartado = false;

    if (this._extClockBlankingSamples === 0) {
      this._extClockBlankingSamples = Math.round(this._extClockBlankingTime * sampleRate);
    }

    // Lo que se graba, muestreado antes de avanzar. Sin nada conectado la entrada
    // viene vacía: 0 V, no lo último que hubo
    const lastSample = blockSize - 1;
    this._lastInputACE = (inputs[INPUT_VOLTAGE_ACE]?.[0]?.[lastSample] ?? 0) * DIGITAL_TO_VOLTAGE;
    this._lastInputBDF = (inputs[INPUT_VOLTAGE_BDF]?.[0]?.[lastSample] ?? 0) * DIGITAL_TO_VOLTAGE;
    this._lastInputKey = (inputs[INPUT_KEY]?.[0]?.[lastSample] ?? 0) * DIGITAL_TO_VOLTAGE;

    // ─── Dormancy: silencio pero el clock sigue corriendo ─────────────
    if (this._dormant) {
      if (this._nadaQueMirar(inputs)) {
        this._clockPhase = (this._clockPhase + blockSize * this._clockFreq / sampleRate) % 1;
        if (this._turno) {
          this.port.postMessage({ type: 'quieto', turno: this._turno });
          this._turno = 0;
          this._apartado = true;
          this._hasta = currentFrame + blockSize;
        }
      } else for (let i = 0; i < blockSize; i++) this._avanzar(i, inputs);
      // Silenciar todas las salidas
      for (let ch = 0; ch < TOTAL_CHANNELS; ch++) {
        output[ch].fill(0);
      }
      return true;
    }

    // ─── Generación sample a sample ──────────────────────────────────
    const clockChannel = output[CH_CLOCK];

    // Cada cambio de paso se escribe desde su muestra: con el reloj rápido caben
    // varios en un bloque
    let from = 0;
    this._outputsBefore.set(this._currentOutputs);
    this._outputsChanged = false;

    // Casi nunca pasa nada: hasta el próximo flanco solo corre el reloj, y se hace de un tirón. La muestra en que cambia
    // algo va como siempre. Da lo mismo que ir de una en una: tests/worklets/suenaIgual.test.js
    for (let i = 0; i < blockSize; i++) {
      if (this._papel !== 'seguidor') {
        const hasta = this._hastaElFlanco(inputs, i, blockSize);
        this._correrReloj(clockChannel, i, hasta);
        if (hasta === blockSize) break;
        i = hasta;
      }
      this._avanzar(i, inputs);
      if (this._outputsChanged) {
        this._writeOutputs(output, this._outputsBefore, from, i);
        this._outputsBefore.set(this._currentOutputs);
        this._outputsChanged = false;
        from = i;
      }

      clockChannel[i] = this._relojAlto() ? this._keyOnVoltage / DIGITAL_TO_VOLTAGE : 0;
    }

    // ─── Canales 0-11: playback DC (sample & hold) ───────────────────
    this._writeOutputs(output, this._currentOutputs, from, blockSize);
    output[CH_CLOCK_RATE].fill(this._clockRateKnobVoltage * this._clockRate / 10 / DIGITAL_TO_VOLTAGE);

    return true;
  }

  /**
   * La primera muestra, de `desde` a `fin`, en que una entrada de pulsos se dispara o se rearma (o `fin`), con lo que
   * esperaba cada una ya descontado hasta ahí. Los umbrales, los de _advanceClock y _checkExternalTransport.
   */
  _hastaElFlanco(inputs, desde, fin) {
    let hasta = this._runClock
      ? this._flanco(inputs[0]?.[0], 0, desde + this._extClockBlanking, fin, this._extClockArmed)
      : this._flanco(null, STOP_CLOCK_VOLTAGE, desde + this._extClockBlanking, fin, this._extClockArmed);
    for (let k = INPUT_RESET; k <= INPUT_STOP; k++) {
      hasta = this._flanco(inputs[k]?.[0], 0, desde + this._extTransportBlanking[k], hasta, this._extTransportArmed[k]);
    }
    const pasan = hasta - desde;
    this._extClockBlanking = Math.max(0, this._extClockBlanking - pasan);
    for (let k = INPUT_RESET; k <= INPUT_STOP; k++) {
      if (this._extTransportBlanking[k] > 0) this._extTransportBlanking[k] = Math.max(0, this._extTransportBlanking[k] - pasan);
    }
    return hasta;
  }

  /** Dónde cambia una entrada, mirándola desde `i`; sin pin, vale siempre `quieta` voltios. */
  _flanco(entrada, quieta, i, fin, armada) {
    const alto = this._extClockThreshold, bajo = this._extClockLowThreshold;
    if (!entrada) return i < fin && (armada ? quieta >= alto : quieta < bajo) ? i : fin;
    if (armada) {
      for (; i < fin; i++) if (entrada[i] * DIGITAL_TO_VOLTAGE >= alto) return i;
    } else {
      for (; i < fin; i++) if (entrada[i] * DIGITAL_TO_VOLTAGE < bajo) return i;
    }
    return fin;
  }

  /** El reloj de dentro, solo, y lo que sale de él. */
  _correrReloj(canal, desde, hasta) {
    const paso = this._clockFreq / sampleRate, alto = this._keyOnVoltage / DIGITAL_TO_VOLTAGE;
    let fase = this._clockPhase;
    for (let i = desde; i < hasta; i++) {
      fase += paso;
      if (fase >= 1) fase -= 1;
      canal[i] = fase >= 0 && fase < 0.5 ? alto : 0;
    }
    this._clockPhase = fase;
  }

  /** Mientras estaba apartado el reloj no ha parado: se le suma lo que ha pasado. */
  _ponerseAlDia() {
    if (!this._apartado) return;
    const falta = currentFrame - this._hasta;
    if (falta <= 0) return;
    this._clockPhase = (this._clockPhase + falta * this._clockFreq / sampleRate) % 1;
    this._hasta = currentFrame;
  }

  /** ¿Sin nada que entre (una toma sin pin llega a ceros) y con las entradas ya asentadas? Entonces solo corre el reloj de dentro. */
  _nadaQueMirar(inputs) {
    if (this._papel === 'seguidor' || this._extClockBlanking > 0 || this._extClockArmed !== this._runClock) return false;
    for (let i = 0; i <= INPUT_STOP; i++) {
      const entra = inputs[i]?.[0];
      if (entra) for (let k = 0; k < entra.length; k++) if (entra[k] !== 0) return false;
      if (i >= INPUT_RESET && (this._extTransportBlanking[i] > 0 || !this._extTransportArmed[i])) return false;
    }
    return true;
  }

  /** ¿Está alta la salida de reloj? Aquí no corre el de quien sigue a otro: un pulso por paso. */
  _relojAlto() {
    if (this._papel === 'seguidor') {
      if (this._huecoCola > 0) {
        this._huecoCola--;
        this._altoCola = false;
      } else {
        this._altoCola = this._pulsoCola > 0;
        if (this._altoCola) this._pulsoCola--;
      }
      return this._altoCola;
    }
    return this._clockPhase >= 0 && this._clockPhase < 0.5;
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
   * Un sample de reloj: el de dentro, que corre siempre y solo sale por la
   * fila 88, y la entrada (col 51), que es la única que hace contar. Hay que
   * unirlas con un pin, como en el instrumento.
   *
   * Stop Clock no para el de dentro: mete +12 V en la entrada y la deja alta, y
   * así no hay flanco que contar venga de donde venga (D100-23 W1). Si estaba
   * baja, ese es el último.
   * @param {number} sampleIndex - Índice del sample en el bloque actual
   * @param {Float32Array[][]} inputs - Entradas del worklet
   * @private
   */
  _advanceClock(sampleIndex, inputs) {
    this._clockPhase += this._clockFreq / sampleRate;
    if (this._clockPhase >= 1) this._clockPhase -= 1;

    // Schmitt trigger: dispara al pasar del umbral alto y se rearma por debajo
    // del bajo. Tras cada cambio no mira durante el blanking, por si hay ringing.
    // Sin pin, 0 V.
    const extSample = this._runClock ? (inputs[0]?.[0]?.[sampleIndex] ?? 0) * DIGITAL_TO_VOLTAGE : STOP_CLOCK_VOLTAGE;
    if (this._extClockBlanking > 0) {
      this._extClockBlanking--;
    } else if (this._extClockArmed) {
      if (extSample >= this._extClockThreshold) {
        this._extClockArmed = false;
        this._extClockBlanking = this._extClockBlankingSamples;
        this._onTick();
      }
    } else if (extSample < this._extClockLowThreshold) {
      this._extClockArmed = true;
      this._extClockBlanking = this._extClockBlankingSamples;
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
        this._darPaso(1);
        break;
      case STATE_RUNNING_REVERSE:
        this._darPaso(-1);
        break;
      // STOPPED y TEST_MODE: no avanza
    }
    this._contarMarcha();
  }

  /**
   * Un paso: cuenta, graba lo que haya que grabar y saca lo que queda en él.
   * Sin memoria por delante no se mueve ni graba.
   * @param {number} direction +1 para avanzar, -1 para retroceder
   * @private
   */
  _darPaso(direction) {
    if (!this._stepCounter(direction)) return;
    this._recordCurrentInputs();
    this._updateOutputsFromEvent(this._counter);
  }

  /**
   * Mueve el contador un paso, si hay memoria en ese sentido, y lo cuenta al
   * hilo principal. Handbook: si no la hay, el visor pone «ofof» y solo se sale
   * con un reset o cambiando de sentido. Vale para los dos extremos.
   * @param {number} direction +1 para avanzar, -1 para retroceder
   * @returns {boolean} si se ha movido
   * @private
   */
  _stepCounter(direction) {
    const siguiente = this._counter + direction;
    this._overflow = siguiente < 0 || siguiente >= MAX_EVENTS;
    if (this._overflow) {
      this._vista = VISTA_DESBORDE;
      this.port.postMessage({ type: 'overflow', value: true });
      return false;
    }
    this._counter = siguiente;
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
      // Sin pin, 0 V: si se quitó estando alta, al volver a ponerlo cuenta
      const sample = (inputs[inp]?.[0]?.[sampleIndex] ?? 0) * DIGITAL_TO_VOLTAGE;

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
    if (this._papel === 'seguidor') return;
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
   * @param {{ papel: string, marcha?: Object, hora?: number }} data - con marcha, se coloca ahí antes; con hora, el reloj no
   *   vuelve a subir hasta entonces, y como mucho un segundo después
   * @private
   */
  _ponerPapel({ papel, marcha, hora }) {
    if (marcha) {
      this._ponerEstado(marcha);
      this._colocar(marcha.paso, marcha.salida);
    }
    if (hora > 0) {
      this._clockPhase = -this._clockFreq * Math.max(0, Math.min(1, hora - currentFrame / sampleRate));
      // El pulso que acabe de salir aún viene por el cable, un bloque por detrás: que no cuente
      this._extClockArmed = false;
      this._extClockBlanking = 1024;
    }
    if (this._papel === 'seguidor' && papel !== 'seguidor') {
      if (this._cola.length) this._colocar(this._cola.at(-1), this._salidaFinal);
      this._clockPhase = -1;
      this._extClockArmed = false;
      this._extTransportArmed.fill(false);
    }
    this._cola.length = 0;
    this._hastaPaso = 0;
    this._pulsoCola = this._huecoCola = 0;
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
    if (paso !== this._counter) {
      this._pulsoCola = Math.ceil((this._cadaPaso || sampleRate / this._clockMaxFreq) / 2);
      // Si aún está alto el de antes, 1 ms abajo: si no, dos pulsos se harían uno
      if (this._altoCola) this._huecoCola = Math.round(sampleRate / 1000);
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
    const aceByte = this._voltageToByte(this._temblar(aceV));
    const bdfByte = this._voltageToByte(this._temblar(bdfV));
    const keyBits = (keyV > this._keyThreshold) ? 0x0F : 0x00; // 4 keys simultáneos

    // Cada palanca, lo que dice su rótulo en el panel: A/B+Key 1, B, C+Key 2, D,
    // E+Key 3, F, Key 4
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

    // cdKey2: graba C (ACE) y Key2; D solo va con su palanca
    if (sw.cdKey2) {
      this._eventMemory[offset + BYTE_VOLTAGE_C] = aceByte;
      this._eventMemory[offset + BYTE_KEYS] =
        (this._eventMemory[offset + BYTE_KEYS] & 0x0D) | (keyBits & 0x02);
    }

    // d: graba solo D (BDF)
    if (sw.d) {
      this._eventMemory[offset + BYTE_VOLTAGE_D] = bdfByte;
    }

    // efKey3: graba E (ACE) y Key3; F solo va con su palanca
    if (sw.efKey3) {
      this._eventMemory[offset + BYTE_VOLTAGE_E] = aceByte;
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
   * Lo que llega al conversor nunca está quieto del todo. Entre dos peldaños no se
   * nota; una nota que cae justo en el borde sale unas veces en uno y otras en el
   * otro, y sostenida, baila: es lo que el Handbook manda afinar primero (PDF 83).
   * @private
   */
  _temblar(voltage) {
    return voltage + (Math.random() * 2 - 1) * this._adcNoise * this._analogVoltageRange / 255;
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

    this._ponerSalidas(
      (n) => this._byteToVoltage(this._eventMemory[offset + n]),
      (n) => this._eventMemory[offset + BYTE_KEYS] & (1 << n)
    );
  }

  /**
   * Pone las diez salidas, cada una por su mando.
   * @param {(n: number) => number} voltaje - de la pista A (0) a la F (5), en voltios
   * @param {(n: number) => boolean|number} llave - si está puesta, de la 1 (0) a la 4 (3)
   * @private
   */
  _ponerSalidas(voltaje, llave) {
    CANALES_VOLTAJE.forEach(([mando, canal], n) => {
      this._currentOutputs[canal] = voltaje(n) * this._mandos[mando] / this._outputUnityDial;
    });
    CANALES_LLAVE.forEach(([mando, canal], n) => {
      this._currentOutputs[canal] = llave(n) ? this._mandos[mando] : 0;
    });
  }

  /**
   * Activa las salidas de test: todos los canales al máximo, que es lo que se
   * usa para calibrar con los mandos de salida.
   * @private
   */
  _setTestOutputs() {
    this._salida = SALIDA_TEST;
    this._outputsChanged = true;
    this._ponerSalidas(() => this._analogVoltageRange, () => true);
  }

  /**
   * Convierte el valor del dial Clock Rate (0-10) a frecuencia del reloj.
   *
   * Mapeo exponencial: dial 0 → 0.1 Hz, dial 5 → 2.2 Hz, dial 8 → 14 Hz, dial 10 → 50 Hz
   * Es una aproximación: la ley del de verdad no consta (ver la comprobación en
   * module_research/sequencer/)
   *
   *   freq = CLOCK_MIN_FREQ × CLOCK_FREQ_RATIO^(dial / 10)
   *        = 0.1 × 500^(dial / 10)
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
    this._ponerseAlDia();     // con el reloj de antes, que esto puede cambiarlo
    switch (data.type) {
      case 'setClockRate':
        this._clockRate = data.value;
        this._clockFreq = this._clockRateDialToFreq(data.value);
        break;

      case 'setRunClock':
        this._runClock = !!data.value;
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

      case 'avisaQuieto':
        this._turno = data.turno;
        break;

      case 'setDormant':
        this._dormant = !!data.value;
        // Sin restos de los pasos dados mientras dormía
        if (!this._dormant) this._pulsoCola = this._huecoCola = 0;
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
    if (Object.hasOwn(this._mandos, knob)) this._mandos[knob] = value;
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
        this._darPaso(1);
        break;

      case 'stepReverse':
        this._darPaso(-1);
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
