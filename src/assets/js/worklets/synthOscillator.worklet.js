/**
 * SynthOscillator AudioWorklet Processor
 * 
 * Oscilador multi-waveform con fase maestra unificada:
 * - 4 formas de onda (sine, sawtooth, triangle, pulse) generadas desde una única fase
 * - La fase maestra es la rampa del sawtooth (0→1), garantizando coherencia
 * - Pulse width y sine symmetry modulables sin clicks
 * - Anti-aliasing PolyBLEP en todas las discontinuidades
 * - Soporte para hard sync (reset de fase desde señal externa)
 * - Suavizado de transiciones (slew inherente del módulo)
 * 
 * MODOS DE OPERACIÓN:
 * - 'single': Una forma de onda, 1 salida (compatibilidad legacy)
 * - 'multi': 4 formas de onda, 2 salidas (sine+saw, tri+pulse)
 * 
 * SUAVIZADO DE FORMAS DE ONDA (Synthi 100 - Datanomics 1982):
 * Los amplificadores operacionales (CA3140) tienen un slew rate finito que impide
 * transiciones de voltaje instantáneas. Esto se emula con un filtro one-pole
 * aplicado a las formas de onda con discontinuidades (pulse, sawtooth).
 * 
 * Referencia: Manual Datanomics 1982 - "la verticalidad de la onda cuadrada
 * está limitada por el slew rate de los CA3140"
 * 
 * @version 0.5.0 - Fase maestra unificada + slew inherente del módulo
 */

class SynthOscillatorProcessor extends AudioWorkletProcessor {
  static get parameterDescriptors() {
    return [
      {
        name: 'frequency',
        defaultValue: 440,
        minValue: 0.01,
        maxValue: 22050,
        automationRate: 'a-rate'
      },
      {
        name: 'detune',
        defaultValue: 0,
        minValue: -12000,  // ±10 octavas
        maxValue: 12000,
        automationRate: 'a-rate'
      },
      {
        name: 'pulseWidth',
        defaultValue: 0.5,
        minValue: 0.01,
        maxValue: 0.99,
        automationRate: 'a-rate'
      },
      {
        name: 'symmetry',
        defaultValue: 0.5,
        minValue: 0.01,
        maxValue: 0.99,
        automationRate: 'a-rate'
      },
      {
        name: 'gain',
        defaultValue: 1.0,
        minValue: 0,
        maxValue: 1,
        automationRate: 'a-rate'
      },
      // Niveles individuales para modo multi
      {
        name: 'sineLevel',
        defaultValue: 0,
        minValue: 0,
        maxValue: 1,
        automationRate: 'a-rate'
      },
      {
        name: 'sawLevel',
        defaultValue: 0,
        minValue: 0,
        maxValue: 1,
        automationRate: 'a-rate'
      },
      {
        name: 'triLevel',
        defaultValue: 0,
        minValue: 0,
        maxValue: 1,
        automationRate: 'a-rate'
      },
      {
        name: 'pulseLevel',
        defaultValue: 0,
        minValue: 0,
        maxValue: 1,
        automationRate: 'a-rate'
      }
    ];
  }

  constructor(options) {
    super();
    // Fase maestra: rampa 0→1 (= sawtooth normalizado)
    this.phase = 0;
    this.lastSyncSample = -1;
    this.isRunning = true;
    
    // Dormancy: cuando true, el worklet no procesa (early exit)
    this.dormant = false;
    
    // Modo: 'single' (1 waveform, 1 output) o 'multi' (4 waveforms, 2 outputs)
    this.mode = options?.processorOptions?.mode || 'single';
    
    // ─────────────────────────────────────────────────────────────────────────
    // SLEW INHERENTE DEL MÓDULO (Suavizado de formas de onda)
    // ─────────────────────────────────────────────────────────────────────────
    // Emula el slew rate finito del CA3140 que impide transiciones instantáneas.
    // Se aplica a pulse y sawtooth (formas con discontinuidades).
    // 
    // Frecuencia de corte por defecto: 20 kHz (límite del op-amp CA3140)
    // 
    // El filtro one-pole es: y[n] = α × x[n] + (1 - α) × y[n-1]
    // Donde α = 1 - e^(-2π × fc / fs)
    // ─────────────────────────────────────────────────────────────────────────
    
    // Frecuencia de corte inherente del módulo (Hz)
    // Configurable via processorOptions.moduleSlewCutoff
    this.moduleSlewCutoff = options?.processorOptions?.moduleSlewCutoff ?? 20000;
    
    // Coeficiente alpha del filtro one-pole (se recalcula en process si cambia sampleRate)
    this.slewAlpha = this._computeOnePoleAlpha(this.moduleSlewCutoff, sampleRate);
    
    // Estado del filtro para cada forma de onda que necesita suavizado
    // (pulse y sawtooth tienen discontinuidades; sine y triangle son inherentemente suaves)
    this.prevPulseSample = 0;
    this.prevSawSample = 0;
    
    // Flag para habilitar/deshabilitar el suavizado (para A/B testing)
    this.moduleSlewEnabled = options?.processorOptions?.moduleSlewEnabled ?? true;
    
    // ─────────────────────────────────────────────────────────────────────────
    // SUAVIZADO PER-SAMPLE DE TODOS LOS AudioParam (anti-zipper)
    // ─────────────────────────────────────────────────────────────────────────
    // Firefox resuelve AudioParam custom por bloque (128 samples = k-rate),
    // aunque se declare a-rate. Esto produce escalones audibles al girar knobs.
    //
    // Solución: filtro one-pole IIR per-sample sobre cada AudioParam.
    // Curva exponencial con derivada siempre continua → transición inaudible.
    //
    // Cutoff ~5Hz (τ≈32ms): suaviza muy agresivamente el staircase de 375Hz
    // (48000/128). Cada bloque converge solo ~8% → curva extremadamente suave.
    // En Chrome (a-rate nativo), α≈0.00065 per-sample → transparente.
    //
    // Coste: 1 mul + 1 add per-sample por parámetro → despreciable.
    // ─────────────────────────────────────────────────────────────────────────
    this._smoothAlpha = this._computeOnePoleAlpha(5, sampleRate);
    this._smoothedFreq = options?.processorOptions?.frequency ?? 440;
    this._smoothedGain = 1.0;
    this._smoothedPulseWidth = 0.5;
    this._smoothedSymmetry = 0.5;
    this._smoothedSineLevel = 0;
    this._smoothedSawLevel = 0;
    this._smoothedTriLevel = 0;
    this._smoothedPulseLevel = 0;

    // Los valores de arriba son solo un punto de partida provisional. En el
    // primer process() se igualan al valor real de cada AudioParam (ver
    // _initSmoothedFromParams): si no, el primer ~τ×5 (≈150 ms) sería un
    // barrido audible desde 440 Hz / 0.5 / 1.0 hacia el valor que pidió el
    // hilo principal. La app pasa `frequency` por processorOptions y lo
    // disimula; cualquier otro consumidor (harness de tests, uso directo) no.
    this._smoothInitialized = false;

    // Tipo de onda para modo single: 'pulse', 'sine', 'triangle', 'sawtooth'
    this.waveform = options?.processorOptions?.waveform || 'pulse';
    
    // Atenuación histórica del Sine Shape:
    // Factor de reducción de amplitud en extremos del control Shape.
    // Según manual Synthi 100: seno = 4V p-p, cuspoide = 0.5V p-p → ratio 8:1
    // 0.0 = sin atenuación (amplitud constante)
    // 1.0 = atenuación completa según hardware (8:1 en extremos)
    // Por defecto 1.0 para emular comportamiento histórico.
    this.sineShapeAttenuation = options?.processorOptions?.sineShapeAttenuation ?? 1.0;
    
    // Pureza del seno en el centro (Symmetry = 0.5):
    // Controla cuánto seno digital puro se mezcla en el centro.
    // 1.0 = seno puro perfecto en el centro (sin armónicos)
    // 0.0 = 100% componente analógica incluso en el centro (conserva carácter del circuito)
    // Valores intermedios permiten mantener algo de "coloración" analógica.
    // Por defecto 0.7 para conservar algo del carácter electrónico.
    this.sinePurity = options?.processorOptions?.sinePurity ?? 0.7;
    
    // Coeficiente de saturación k para tanh waveshaper:
    // Controla la "dureza" de la saturación.
    // 1.0 = saturación muy suave, 1.55 = default calibrado, 2.0 = más pronunciada
    this.saturationK = options?.processorOptions?.saturationK ?? 1.55;
    
    // Offset máximo de asimetría:
    // Define cuánto offset DC se aplica a la triangular antes del tanh.
    // 0.5 = deformación moderada, 0.85 = default, 1.0 = máxima
    this.maxOffset = options?.processorOptions?.maxOffset ?? 0.85;

    // Escuchar mensajes del hilo principal
    this.port.onmessage = (event) => {
      if (event.data.type === 'stop') {
        this.isRunning = false;
      } else if (event.data.type === 'resetPhase') {
        this.phase = 0;
      } else if (event.data.type === 'setWaveform') {
        this.waveform = event.data.waveform;
      } else if (event.data.type === 'setMode') {
        this.mode = event.data.mode;
      } else if (event.data.type === 'setDormant') {
        // Dormido no se suavizan los parámetros: al despertar se parte de lo
        // que valen ahora, sin barrer desde la frecuencia que tenía antes.
        if (this.dormant && !event.data.dormant) this._smoothInitialized = false;
        this.dormant = event.data.dormant;
        // Log en consola del worklet (visible en DevTools > Sources > Threads)
        console.log(`[Worklet] Oscillator dormant: ${this.dormant}`);
      } else if (event.data.type === 'setSineShapeAttenuation') {
        this.sineShapeAttenuation = event.data.value;
      } else if (event.data.type === 'setSinePurity') {
        this.sinePurity = event.data.value;
      } else if (event.data.type === 'setSaturationK') {
        this.saturationK = event.data.value;
      } else if (event.data.type === 'setMaxOffset') {
        this.maxOffset = event.data.value;
      } else if (event.data.type === 'setModuleSlewCutoff') {
        // Actualizar frecuencia de corte del slew inherente
        this.moduleSlewCutoff = event.data.value;
        this.slewAlpha = this._computeOnePoleAlpha(this.moduleSlewCutoff, sampleRate);
      } else if (event.data.type === 'setModuleSlewEnabled') {
        // Habilitar/deshabilitar suavizado (para A/B testing)
        this.moduleSlewEnabled = event.data.enabled;
      }
    };
  }

  /**
   * Calcula el coeficiente alpha de un filtro one-pole lowpass.
   * 
   * α = 1 - e^(-2π × fc / fs)
   * 
   * @param {number} cutoffHz - Frecuencia de corte en Hz
   * @param {number} sr - Sample rate en Hz
   * @returns {number} Coeficiente alpha (0-1)
   * @private
   */
  _computeOnePoleAlpha(cutoffHz, sr) {
    if (cutoffHz >= sr / 2) return 1.0;  // Bypass
    if (cutoffHz <= 0) return 0;
    return 1 - Math.exp(-2 * Math.PI * cutoffHz / sr);
  }

  /**
   * Aplica filtro one-pole para suavizar transiciones bruscas.
   * 
   * y[n] = α × x[n] + (1 - α) × y[n-1]
   * 
   * Este filtro emula el slew rate finito del CA3140 del Synthi 100.
   * 
   * @param {number} sample - Valor actual
   * @param {number} prevSample - Valor anterior filtrado
   * @param {number} alpha - Coeficiente del filtro (0-1)
   * @returns {number} Valor filtrado
   * @private
   */
  _applyOnePoleFilter(sample, prevSample, alpha) {
    return alpha * sample + (1 - alpha) * prevSample;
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
   * Genera onda sine con simetría variable (Estilo Synthi 100)
   * 
   * HYBRID APPROACH (Implementado Enero 2026):
   * Basado en análisis de diagramas de circuito del Synthi 100 y manual del GME Cuenca.
   * 
   * 1. Centro (Symmetry 0.5): 
   *    Generación digital pura (Math.cos). Garantiza ausencia total de armónicos.
   * 
   * 2. Extremos (Symmetry -> 0 o 1):
   *    Emulación analógica mediante Waveshaper (Tanh) aplicado a un núcleo triangular.
   *    Produce la característica deformación de "Vientre Redondo / Punta Aguda" 
   *    con saturación suave y cruce por cero lineal.
   * 
   * 3. Transición:
   *    Crossfade suave basado en la distancia al centro.
   * 
   * @param {number} phase - Fase actual (0 a 1)
   * @param {number} symmetry - Valor de simetría (0 a 1)
   * @param {number|null} precomputedTri - Optimización: triángulo estándar (-1 a 1) pre-calculado.
   */
  generateAsymmetricSine(phase, symmetry, precomputedTri = null) {
    // === 1. Componente ANALÓGICA (Triángulo + Tanh) ===
    
    let tri;
    
    // Optimización: Si ya tenemos el triángulo alineado (Standard: Phase 0 = Peak +1),
    // lo usamos directamente. Ya NO necesitamos invertirlo.
    if (precomputedTri !== null) {
      tri = precomputedTri;
    } else {
      // Cálculo manual si no se provee (ej. modo single)
      // Debe coincidir con el generateTriangle actualizado:
      // Phase 0 -> +1 (Peak), Phase 0.5 -> -1 (Valley)
      const triPhase = phase % 1; // Ya no necesitamos offset +0.5
      if (triPhase < 0.5) {
        tri = 1 - 4 * triPhase;
      } else {
        tri = 4 * triPhase - 3;
      }
    }
    
    // Offset para asimetría (configurable via panel3.config.js)
    const offset = (0.5 - symmetry) * 2.0 * this.maxOffset;
    
    // Waveshaping (Tanh) - k configurable via panel3.config.js
    // Default k=1.55 basado en ajuste visual "poco más de 1/4 de recorrido"
    const k = this.saturationK;
    const analogRaw = Math.tanh(k * (tri + offset));
    
    // Corrección DC y Normalización
    const maxVal = Math.tanh(k * (1 + offset));
    const minVal = Math.tanh(k * (-1 + offset));
    const scale = 2.0 / (maxVal - minVal);
    const dcCorrection = (maxVal + minVal) * 0.5;
    
    const analogSine = (analogRaw - dcCorrection) * scale;

    // === 2. Componente DIGITAL (Seno Puro) ===
    // Solo se calcula si estamos cerca del centro para eficiencia, 
    // pero siempre necesitamos alinearla: Math.cos(2PI*phase) empieza en 1 (Peak)
    const pureSine = Math.cos(phase * 2 * Math.PI);

    // === 3. MEZCLA (Crossfade) ===
    // Distancia al centro normalizada (0.0 en centro, 1.0 en extremos)
    const dist = Math.abs(symmetry - 0.5) * 2.0;
    
    // Curva de mezcla:
    // Queremos que el seno puro domine en el centro y desaparezca rápido
    // para dejar paso al carácter analógico.
    // Usamos una potencia para que la "zona pura" sea estrecha pero suave.
    const analogMix = Math.pow(dist, 0.5); // Raíz cuadrada hace que el carácter entre rápido
    
    // Aplicar sinePurity: limita cuánto seno puro se usa en el centro.
    // Si sinePurity=1, en el centro (dist=0) se usa 100% seno puro.
    // Si sinePurity=0.7, en el centro se usa 70% puro + 30% analógico.
    const pureMix = (1 - analogMix) * this.sinePurity;
    const analogFinal = 1 - pureMix; // El resto es analógico
    
    // Interpolación: pureMix de digital + analogFinal de analógico
    const mixedSine = pureSine * pureMix + analogSine * analogFinal;
    
    // === 4. ATENUACIÓN HISTÓRICA ===
    // Emula la reducción de amplitud del hardware original.
    // Manual Synthi 100: seno 4V p-p → cuspoide 0.5V p-p (ratio 8:1)
    // Curva cuadrática: suave en centro, pronunciada en extremos.
    // dist=0 → attenuation=1.0, dist=1 → attenuation=0.125
    if (this.sineShapeAttenuation > 0) {
      const minAmp = 0.125; // 1/8 = 0.5V/4V del manual
      // Interpolación: 1.0 - dist² * (1 - minAmp) * attenuationFactor
      const attenuation = 1.0 - (dist * dist) * (1.0 - minAmp) * this.sineShapeAttenuation;
      return mixedSine * attenuation;
    }
    
    return mixedSine;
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
  generateTriangle(phase, dt) {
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

  /**
   * Procesa modo single: una forma de onda, una salida
   */
  processSingle(outputs, inputs, parameters, numSamples) {
    const output = outputs[0];
    const syncInput = inputs[0]?.[0];
    
    const freqParam = parameters.frequency;
    const detuneParam = parameters.detune;
    const widthParam = parameters.pulseWidth;
    const symmetryParam = parameters.symmetry;
    const gainParam = parameters.gain;

    const alpha = this._smoothAlpha;

    for (let i = 0; i < numSamples; i++) {
      // One-pole IIR per-sample en todos los params: curva exponencial sin esquinas
      const paramFreq = freqParam.length > 1 ? freqParam[i] : freqParam[0];
      this._smoothedFreq += alpha * (paramFreq - this._smoothedFreq);
      const detuneCents = detuneParam.length > 1 ? detuneParam[i] : detuneParam[0];
      const freq = this._smoothedFreq * Math.pow(2, detuneCents / 1200);
      const rawWidth = widthParam.length > 1 ? widthParam[i] : widthParam[0];
      this._smoothedPulseWidth += alpha * (rawWidth - this._smoothedPulseWidth);
      const width = this._smoothedPulseWidth;
      const rawSym = symmetryParam.length > 1 ? symmetryParam[i] : symmetryParam[0];
      this._smoothedSymmetry += alpha * (rawSym - this._smoothedSymmetry);
      const symmetry = this._smoothedSymmetry;
      const rawGain = gainParam.length > 1 ? gainParam[i] : gainParam[0];
      this._smoothedGain += alpha * (rawGain - this._smoothedGain);
      const gain = this._smoothedGain;

      // Hard sync
      if (syncInput && syncInput.length > i) {
        const syncSample = syncInput[i];
        if (syncSample > 0 && this.lastSyncSample <= 0) {
          this.phase = 0;
        }
        this.lastSyncSample = syncSample;
      }

      const dt = this._phaseIncrement(freq);

      let sample;
      switch (this.waveform) {
        case 'sine':
          sample = this.generateAsymmetricSine(this.phase, symmetry);
          break;
        case 'triangle':
          sample = this.generateTriangle(this.phase, dt);
          break;
        case 'sawtooth':
          sample = this.generateSawtooth(this.phase, dt);
          // Aplicar slew inherente del módulo (suaviza el reset de la sierra)
          if (this.moduleSlewEnabled) {
            sample = this._applyOnePoleFilter(sample, this.prevSawSample, this.slewAlpha);
            this.prevSawSample = sample;
          }
          break;
        default:  // pulse
          sample = this.generatePulse(this.phase, width, dt);
          // Aplicar slew inherente del módulo (suaviza los edges del pulso)
          if (this.moduleSlewEnabled) {
            sample = this._applyOnePoleFilter(sample, this.prevPulseSample, this.slewAlpha);
            this.prevPulseSample = sample;
          }
      }

      sample *= gain;

      for (let channel = 0; channel < output.length; channel++) {
        output[channel][i] = sample;
      }

      this.phase += dt;
      if (this.phase >= 1) this.phase -= 1;
    }
  }

  /**
   * Procesa modo multi: 4 formas de onda desde fase maestra, 2 salidas
   * - Output 0: sine + sawtooth (mezcla en main thread)
   * - Output 1: triangle + pulse (mezcla en main thread)
   * 
   * ARQUITECTURA DE FASE MAESTRA:
   * La fase (0→1) es una rampa lineal = sawtooth normalizado.
   * Todas las formas de onda derivan de esta fase:
   * - Sawtooth: 2*phase - 1 (la fase misma, escalada)
   * - Sine: sin(transformPhase(phase) * 2π)
   * - Triangle: |2*phase - 1| escalado
   * - Pulse: phase < width ? 1 : -1
   * 
   * Esto garantiza coherencia perfecta entre formas de onda.
   */
  processMulti(outputs, inputs, parameters, numSamples) {
    const output0 = outputs[0]; // sine + saw
    const output1 = outputs[1]; // tri + pulse
    const syncInput = inputs[0]?.[0];
    
    const freqParam = parameters.frequency;
    const detuneParam = parameters.detune;
    const widthParam = parameters.pulseWidth;
    const symmetryParam = parameters.symmetry;
    const sineLevelParam = parameters.sineLevel;
    const sawLevelParam = parameters.sawLevel;
    const triLevelParam = parameters.triLevel;
    const pulseLevelParam = parameters.pulseLevel;

    const alpha = this._smoothAlpha;

    for (let i = 0; i < numSamples; i++) {
      // One-pole IIR per-sample en todos los params: curva exponencial sin esquinas
      const paramFreq = freqParam.length > 1 ? freqParam[i] : freqParam[0];
      this._smoothedFreq += alpha * (paramFreq - this._smoothedFreq);
      const detuneCents = detuneParam.length > 1 ? detuneParam[i] : detuneParam[0];
      const freq = this._smoothedFreq * Math.pow(2, detuneCents / 1200);
      const rawWidth = widthParam.length > 1 ? widthParam[i] : widthParam[0];
      this._smoothedPulseWidth += alpha * (rawWidth - this._smoothedPulseWidth);
      const width = this._smoothedPulseWidth;
      const rawSym = symmetryParam.length > 1 ? symmetryParam[i] : symmetryParam[0];
      this._smoothedSymmetry += alpha * (rawSym - this._smoothedSymmetry);
      const symmetry = this._smoothedSymmetry;
      const rawSine = sineLevelParam.length > 1 ? sineLevelParam[i] : sineLevelParam[0];
      this._smoothedSineLevel += alpha * (rawSine - this._smoothedSineLevel);
      const sineLevel = this._smoothedSineLevel;
      const rawSaw = sawLevelParam.length > 1 ? sawLevelParam[i] : sawLevelParam[0];
      this._smoothedSawLevel += alpha * (rawSaw - this._smoothedSawLevel);
      const sawLevel = this._smoothedSawLevel;
      const rawTriLvl = triLevelParam.length > 1 ? triLevelParam[i] : triLevelParam[0];
      this._smoothedTriLevel += alpha * (rawTriLvl - this._smoothedTriLevel);
      const triLevel = this._smoothedTriLevel;
      const rawPulse = pulseLevelParam.length > 1 ? pulseLevelParam[i] : pulseLevelParam[0];
      this._smoothedPulseLevel += alpha * (rawPulse - this._smoothedPulseLevel);
      const pulseLevel = this._smoothedPulseLevel;

      // Hard sync: flanco positivo resetea fase
      if (syncInput && syncInput.length > i) {
        const syncSample = syncInput[i];
        if (syncSample > 0 && this.lastSyncSample <= 0) {
          this.phase = 0;
        }
        this.lastSyncSample = syncSample;
      }

      const dt = this._phaseIncrement(freq);

      // Generar formas de onda
      // Optimización: Reutilizamos el cálculo de triángulo para el seno
      const rawTri = this.generateTriangle(this.phase, dt);
      
      // Sine: no necesita slew (ya es inherentemente suave)
      const sine = this.generateAsymmetricSine(this.phase, symmetry, rawTri) * sineLevel;
      
      // Sawtooth: aplicar slew inherente del módulo (suaviza el reset)
      let sawRaw = this.generateSawtooth(this.phase, dt);
      if (this.moduleSlewEnabled) {
        sawRaw = this._applyOnePoleFilter(sawRaw, this.prevSawSample, this.slewAlpha);
        this.prevSawSample = sawRaw;
      }
      const saw = sawRaw * sawLevel;
      
      // Triangle: no necesita slew (no tiene discontinuidades)
      const tri = rawTri * triLevel;
      
      // Pulse: aplicar slew inherente del módulo (suaviza los edges)
      // ALINEACIÓN: Shift Phase by +0.25 (90 degrees)
      // Centra el estado HIGH del pulso alrededor del ciclo positivo del Seno.
      const pulsePhase = (this.phase + 0.25) % 1;
      let pulseRaw = this.generatePulse(pulsePhase, width, dt);
      if (this.moduleSlewEnabled) {
        pulseRaw = this._applyOnePoleFilter(pulseRaw, this.prevPulseSample, this.slewAlpha);
        this.prevPulseSample = pulseRaw;
      }
      const pulse = pulseRaw * pulseLevel;

      // Output 0: sine + saw
      if (output0 && output0[0]) {
        output0[0][i] = sine + saw;
      }
      
      // Output 1: tri + pulse
      if (output1 && output1[0]) {
        output1[0][i] = tri + pulse;
      }

      // Avanzar fase maestra
      this.phase += dt;
      if (this.phase >= 1) this.phase -= 1;
    }
  }

  /**
   * Iguala cada _smoothed* al valor actual de su AudioParam.
   * Se llama una sola vez, en el primer process(): a partir de ahí el one-pole
   * solo suaviza cambios, nunca el arranque.
   */
  _initSmoothedFromParams(parameters) {
    const first = (param, fallback) =>
      (param && param.length > 0) ? param[0] : fallback;
    this._smoothedFreq = first(parameters.frequency, this._smoothedFreq);
    this._smoothedGain = first(parameters.gain, this._smoothedGain);
    this._smoothedPulseWidth = first(parameters.pulseWidth, this._smoothedPulseWidth);
    this._smoothedSymmetry = first(parameters.symmetry, this._smoothedSymmetry);
    this._smoothedSineLevel = first(parameters.sineLevel, this._smoothedSineLevel);
    this._smoothedSawLevel = first(parameters.sawLevel, this._smoothedSawLevel);
    this._smoothedTriLevel = first(parameters.triLevel, this._smoothedTriLevel);
    this._smoothedPulseLevel = first(parameters.pulseLevel, this._smoothedPulseLevel);
    this._smoothInitialized = true;
  }

  process(inputs, outputs, parameters) {
    if (!this.isRunning) return false;

    const numSamples = outputs[0]?.[0]?.length || 128;

    if (!this._smoothInitialized) {
      this._initSmoothedFromParams(parameters);
    }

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
