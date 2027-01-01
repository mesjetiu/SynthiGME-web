/**
 * ═══════════════════════════════════════════════════════════════════════════
 * KEYBOARD WORKLET — Synthi 100 Cuenca (Datanomics 1982)
 * ═══════════════════════════════════════════════════════════════════════════
 *
 * AudioWorkletProcessor para los teclados duales del Synthi 100.
 * Cada teclado genera 3 señales de control (DC) simultáneas:
 *
 *   Canal 0: Pitch    — voltaje proporcional a la nota (1V/Oct @ spread=9)
 *   Canal 1: Velocity — voltaje bipolar según la velocidad de pulsación
 *   Canal 2: Gate     — señal de puerta (+V mientras hay tecla pulsada)
 *
 * ─────────────────────────────────────────────────────────────────────────
 * LÓGICA DE TECLADO (modelo 1982, revisión Datanomics)
 * ─────────────────────────────────────────────────────────────────────────
 *
 * - Prioridad de nota más alta (High-note priority)
 * - Memoria (Sample & Hold): pitch y velocity se mantienen al soltar
 * - La nota más grave (do, MIDI 36) da 0 V y la más aguda (MIDI 96), 5 V, con
 *   el Pitch a 9: manual técnico de 1982, secc. 23 («Press the lowest note on
 *   each keyboard, and set […] exactly 0V») y secc. 8. El spread se abre desde
 *   ahí. El Handbook habla de un fa sostenido central y de un voltaje bipolar:
 *   no puede ser el de Cuenca, porque el secuenciador graba de 0 a 7 V y media
 *   extensión del teclado se grabaría como cero.
 * - Retrigger (manual de 1982, secc. 23; Handbook, fig. 22):
 *     0 «Key Release», arriba: hay que soltar TODAS las teclas para que
 *         vuelva a disparar. Ligando cambia la altura y nada más.
 *     1 «Key Release or New Pitch», abajo: también dispara cada vez que
 *         cambia la altura, al pulsar una más aguda o al soltar la más aguda.
 *
 * ─────────────────────────────────────────────────────────────────────────
 * CONVERSIONES
 * ─────────────────────────────────────────────────────────────────────────
 *
 * Pitch:    ((midiNote - 36) / 12 * pitchSpread/9) / DIGITAL_TO_VOLTAGE
 *           → a spread=9: 1V/Oct exacto (0.25 digital/Oct), desde 0 V en la nota más grave
 *           → a spread=0: todas las notas dan 0V
 *           → a spread=10: ~1.11V/Oct (intervalo expandido)
 *
 * Velocity: (2 * midiVelocity / 127 - 1) * velocityLevel / DIGITAL_TO_VOLTAGE
 *           Bipolar: manual técnico de 1982, plano D100-07 C1.
 *           → dial +5: de -5V la tecla más lenta a +5V la más rápida
 *           → dial  0: sin efecto (0V siempre)
 *           → dial -5: al revés, la más rápida da -5V
 *           Antes de la primera tecla, 0V (no consta qué da el de verdad)
 *           Memoria: sample & hold hasta la siguiente pulsación
 *
 * Gate:     key pulsada → +gateLevel/DTV, key soltada → 0
 *           gateLevel = dial(-5..+5). Sin memoria: desaparece al soltar
 *           → dial +5: pulso +5V = 1.25 digital para disparo de envolvente
 *           → dial -5: pulso -5V = -1.25 digital invertido
 *           → dial  0: sin gate (0 siempre)
 *
 * @module worklets/keyboard
 */

// ─── Defaults (overridable via processorOptions from keyboard.config.js) ─────

const DEFAULTS = {
  pivotNote:          36,    // do más grave — 0V
  spreadUnity:        9,     // dial value for 1V/Oct
  semitonesPerOctave: 12,
  retriggerGapMs:     20     // lo que cae el disparo al redisparar
};

/**
 * Factor de conversión voltaje → unidades digitales.
 * El sistema CV del sintetizador usa 1 unidad digital = 4V reales.
 * Todas las salidas del worklet deben emitir en unidades digitales
 * para que los destinos (ej. freqCVInput ×4800 cents) las interpreten
 * correctamente como 1V/Oct.
 * @see voltageConstants.js — DIGITAL_TO_VOLTAGE
 */
const DIGITAL_TO_VOLTAGE = 4.0;

/** Lo menos que dura un disparo, en muestras (unos 5 ms), como el botón GATE de los formadores. */
const PULSO_MINIMO = 256;

// ─── Processor ──────────────────────────────────────────────────────────────

class KeyboardProcessor extends AudioWorkletProcessor {
  constructor(options) {
    super();

    // ── Config from processorOptions (keyboard.config.js) ──
    const opts = options?.processorOptions ?? {};
    this._pivotNote          = opts.pivotNote          ?? DEFAULTS.pivotNote;
    this._spreadUnity        = opts.spreadUnity        ?? DEFAULTS.spreadUnity;
    this._semitonesPerOctave = opts.semitonesPerOctave ?? DEFAULTS.semitonesPerOctave;
    this._retriggerGapSamples = Math.round(
      (opts.retriggerGapMs ?? DEFAULTS.retriggerGapMs) * sampleRate / 1000
    );

    // ── Estado de teclas ──
    /** @type {Set<number>} MIDI notes actualmente pulsadas */
    this._keysPressed = new Set();
    /** Última nota MIDI más aguda (sample & hold) */
    this._currentPitch = null;
    /** Última velocity MIDI (sample & hold) */
    this._currentVelocity = 0;
    /** Gate on/off */
    this._gateOn = false;

    // ── Parámetros del panel (diales) ──
    /** Pitch Spread: 0-10, default 9 (1V/Oct) */
    this._pitchSpread = 9;
    /** Velocity Level: -5..+5, a 0 sin efecto */
    this._velocityLevel = 5;
    /** Gate/Envelope Trigger Level: -5..+5, normalmente +5V */
    this._gateLevel = 5;
    /** Retrigger mode: 0 = Key Release, 1 = Key Release or New Pitch */
    this._retrigger = 0;

    // ── Disparo (ver _atacar) ──
    /** Muestras que le quedan a la caída del disparo antes de volver a subir */
    this._hueco = 0;
    /** Muestras que ha de estar alto como poco, aunque ya no haya tecla */
    this._pulso = 0;
    /** ¿Acabó en alto el último bloque? */
    this._disparoAlto = false;

    // ── Valores de salida calculados (sample & hold) ──
    this._outPitch = 0;
    this._outVelocity = 0;

    // ── Dormancy ──
    this._dormant = false;
    this._stopped = false;

    // ── Notas con hora (utils/aSuHora.js), en orden, y la muestra del bloque por la que va ──
    this._cola = [];
    this.enMuestra = 0;

    this.port.onmessage = (e) => this._handleMessage(e.data);
  }

  process(_inputs, outputs) {
    if (this._stopped) return false;

    const output = outputs[0];
    const pitchCh = output[0];
    const velCh = output[1];
    const gateCh = output[2];
    const len = pitchCh.length;

    // Cada nota con hora entra en su muestra; la que llega tarde, ya
    let desde = 0;
    while (this._cola.length) {
      const muestra = Math.round(this._cola[0].hora * sampleRate) - currentFrame;
      if (muestra >= len) break;
      this.enMuestra = Math.max(desde, muestra);
      this._llenar(pitchCh, velCh, gateCh, desde, this.enMuestra);
      desde = this.enMuestra;
      this._nota(this._cola.shift());
    }
    this.enMuestra = 0;
    this._llenar(pitchCh, velCh, gateCh, desde, len);
    return true;
  }

  /** Lo que sale de la muestra `de` a la `a`, sin ella. */
  _llenar(pitchCh, velCh, gateCh, de, a) {
    if (de >= a) return;

    // ── Altura y pulsación (DC) ──
    pitchCh.fill(this._dormant ? 0 : this._outPitch, de, a);
    velCh.fill(this._dormant ? 0 : this._outVelocity, de, a);

    // ── Disparo: caído durante el hueco, y alto lo que dure la tecla o, como
    //    poco, el pulso mínimo. Dormido, los contadores siguen ──
    const alto = this._dormant ? 0 : this._computeGateVoltage(true);
    if (this._hueco === 0 && this._pulso === 0) {
      gateCh.fill(this._gateOn ? alto : 0, de, a);
      this._disparoAlto = this._gateOn;
      return;
    }
    for (let i = de; i < a; i++) {
      this._disparoAlto = this._hueco === 0 && (this._gateOn || this._pulso > 0);
      gateCh[i] = this._disparoAlto ? alto : 0;
      if (this._hueco > 0) this._hueco--;
      else if (this._pulso > 0) this._pulso--;
    }
  }

  _nota({ type, note, velocity }) {
    if (type === 'noteOn') this._handleNoteOn(note, velocity);
    else this._handleNoteOff(note);
  }

  // ─── Message Handler ────────────────────────────────────────────────────

  _handleMessage(data) {
    switch (data.type) {
      case 'noteOn':
      case 'noteOff':
        if (data.hora !== undefined) { this._cola.push(data); break; }
        // Lo que es para ya manda sobre lo entregado de esa misma tecla
        if (this._cola.length) this._cola = this._cola.filter(m => m.note !== data.note);
        this._nota(data);
        break;
      case 'anular':
        this._cola = data.note === undefined ? [] : this._cola.filter(m => m.note !== data.note);
        // La página va detrás: esa tecla queda como la tenga ella
        if (data.note !== undefined && data.pulsada !== this._keysPressed.has(data.note)) this._nota({ ...data, type: data.pulsada ? 'noteOn' : 'noteOff' });
        break;
      case 'setMemoria':
        this._ponerMemoria(data);
        break;
      case 'setPitchSpread':
        this._pitchSpread = data.value;
        this._recalcPitch();
        break;
      case 'setVelocityLevel':
        this._velocityLevel = data.value;
        this._recalcVelocity();
        break;
      case 'setGateLevel':
        this._gateLevel = data.value;
        break;
      case 'setRetrigger':
        this._retrigger = data.value;
        break;
      case 'setDormant':
        this._dormant = !!data.dormant;
        break;
      case 'stop':
        this._stopped = true;
        break;
    }
  }

  // ─── Note Logic (High-note priority, sample & hold) ─────────────────────

  /**
   * Procesa un noteOn MIDI con prioridad de nota más alta.
   * @param {number} note - MIDI note number (0-127)
   * @param {number} velocity - MIDI velocity (0-127)
   */
  _handleNoteOn(note, velocity) {
    const lastPitch = this._currentPitch;
    const ligada = this._keysPressed.size > 0;
    this._keysPressed.add(note);

    const maxNote = this._getHighestNote();

    // Actualizar pitch (siempre a la nota más alta)
    this._currentPitch = maxNote;
    this._recalcPitch();

    // La pulsación se mide con el flanco del disparo (plano D100-07 C1): una
    // tecla ligada que no redispara no la cambia. modules/keyboard.js lleva la
    // misma cuenta: si cambia aquí, cambia allí.
    if (!ligada || (this._retrigger === 1 && maxNote > lastPitch)) {
      this._currentVelocity = velocity;
      this._recalcVelocity();
    }

    // Gate ON / Retrigger
    if (!this._gateOn) {
      // Primera tecla (o tras soltar todas) → gate ON (ambos modos)
      this._gateOn = true;
      this._atacar();
    } else if (this._retrigger === 1 && maxNote !== lastPitch) {
      // Key Release or New Pitch: la altura ha cambiado
      this._atacar();
    }
  }

  /**
   * Procesa un noteOff MIDI.
   * El pitch y velocity se mantienen (sample & hold).
   * @param {number} note - MIDI note number (0-127)
   */
  _handleNoteOff(note) {
    this._keysPressed.delete(note);

    if (this._keysPressed.size === 0) {
      // No quedan teclas → gate OFF
      this._gateOn = false;
      // Pitch y velocity mantienen su último valor (sample & hold)
    } else {
      // Aún hay teclas — recalcular a la más alta
      const maxNote = this._getHighestNote();
      if (maxNote !== this._currentPitch) {
        const oldPitch = this._currentPitch;
        this._currentPitch = maxNote;
        this._recalcPitch();
        // Key Release or New Pitch: la altura ha cambiado al soltar
        // Sin pulso mínimo: si se está soltando un acorde, no hay que atacar
        if (this._retrigger === 1 && oldPitch !== null && this._disparoAlto) {
          this._hueco = this._retriggerGapSamples;
          this._pulso = 0;
        }
      }
    }
  }

  /**
   * Una tecla ataca: el disparo tiene que subir de verdad. Los mensajes llegan
   * juntos entre bloque y bloque (deslizar el dedo, un móvil cargado), así que
   * soltar y volver a pulsar puede no haberse oído, y una pulsación entera,
   * tampoco. Si el disparo sigue alto se le hace caer antes, y se le da un
   * pulso mínimo.
   */
  _atacar() {
    if (this._disparoAlto) this._hueco = this._retriggerGapSamples;
    this._pulso = PULSO_MINIMO;
  }

  /**
   * Pone las teclas y la nota retenida tal como las lleva modules/keyboard.js:
   * al crear los nodos, o porque la retenida la ha fijado otro aparato.
   * No ataca: el gate solo queda como corresponda a las teclas.
   * @param {{ teclas: number[], nota: number|null, velocidad: number }} memoria
   */
  _ponerMemoria({ teclas, nota, velocidad, porVer }) {
    // Las notas entregadas que allí no han visto y aquí ya han sonado: esta cuenta es la buena
    if (porVer && porVer !== this._cola.length) return;
    this._keysPressed = new Set(teclas);
    this._currentPitch = nota;
    this._currentVelocity = velocidad;
    this._gateOn = this._keysPressed.size > 0;
    this._recalcPitch();
    this._recalcVelocity();
  }

  // ─── Cálculos de voltaje ────────────────────────────────────────────────

  /**
   * Recalcula el voltaje de pitch basado en la nota actual y parámetros.
   * Fórmula: ((note - PIVOT) / 12) * (spread / SPREAD_UNITY)
   *          Todo dividido por DIGITAL_TO_VOLTAGE para convertir V → digital.
   *
   * Ejemplo con spread=9, el segundo do (nota 48):
   *   v = (48-36)/12 * 9/9 = 1.0V → /4.0 = 0.25 digital
   *   → freqCVInput(×4800) = 1200 cents = 1 octava ✓
   */
  _recalcPitch() {
    const v = this._currentPitch === null ? 0
      : ((this._currentPitch - this._pivotNote) / this._semitonesPerOctave) * (this._pitchSpread / this._spreadUnity);
    this._outPitch = v / DIGITAL_TO_VOLTAGE;
  }

  /**
   * Recalcula el voltaje de velocity en unidades digitales.
   *   output = (2 * midiVelocity / 127 - 1) * velocityLevel / DIGITAL_TO_VOLTAGE
   *
   * Con el dial a +5: vel=127 → +5V (1.25 digital), vel=1 → casi -5V.
   */
  _recalcVelocity() {
    const pulsacion = this._currentPitch === null ? 0 : 2 * this._currentVelocity / 127 - 1;
    this._outVelocity = pulsacion * this._velocityLevel / DIGITAL_TO_VOLTAGE;
  }

  /**
   * Calcula el voltaje de gate en unidades digitales.
   * gate ON  → +gateLevel / DIGITAL_TO_VOLTAGE
   * gate OFF → 0 (sin memoria: desaparece al soltar la tecla)
   *
   * Ejemplo: dial=+5 → 5V → /4.0 = 1.25 digital
   * @param {boolean} on
   * @returns {number}
   */
  _computeGateVoltage(on) {
    return on ? this._gateLevel / DIGITAL_TO_VOLTAGE : 0;
  }

  /**
   * @returns {number} La nota MIDI más alta del set actual
   */
  _getHighestNote() {
    let max = -1;
    for (const n of this._keysPressed) {
      if (n > max) max = n;
    }
    return max;
  }
}

registerProcessor('keyboard', KeyboardProcessor);
