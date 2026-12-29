/**
 * Echo A.D.L. AudioWorkletProcessor
 *
 * Emula el eco del Synthi 100 (manual técnico Datanomics 1982, sección 14,
 * plano D100-09 C1). Es una línea de retardo analógica de cubos (BBD,
 * SAD 4096) con reloj controlado por voltaje: no un delay digital limpio.
 * El razonamiento componente a componente está en
 * module_research/echo/NOTAS.md; aquí, lo que se calcula.
 *
 * Cadena (en voltios del circuito; signos como en el plano):
 *
 *   entrada ─ IC1 (×27K/Rpin, invierte) ─┬──────────────── R24 ──┐
 *                                        │                       │
 *                     IC2 (suma, invierte, polo 15,9 kHz)        │
 *                       ▲ R4 82K + C4 (realimentación, RV4)      │
 *                       │                                        │
 *         IC3: filtro de 3 polos (4,9 kHz Q 1,63 + 3,3 kHz)      │
 *                       │                                        │
 *         BBD: recorte simétrico, 2048 muestras a f_reloj        │
 *                       │                                        │
 *         IC4: filtro de 3 polos igual ─── e ─ OTA 3080 (Mix) ── IC7 (×3,3,
 *                                                  polo 4,8 kHz) → mando
 *                                                  Level → IC11 (×11) → salida
 *
 * - Reloj: VCO 4046 de ~3,6 kHz a ~74 kHz; retardo = 4096 / (2·f) ≈ 28–571 ms.
 *   El ancho de banda del BBD (f/2) baja con el retardo: a partir de ~200 ms
 *   el eco tiene alias e imágenes del muestreo. Es el carácter del aparato.
 * - Barrer el retardo cambia la afinación de lo que está dentro de la línea
 *   (el BBD se vacía más deprisa o más despacio), sin crossfade.
 * - La directa no se toca: el Mix solo abre el eco (OTA 3080 con Iabc desde
 *   IC5). Mix a 0 = solo directa ("DRY"); a 10 = directa + eco ("ECHO").
 * - La realimentación (RV4, log) llega a ×1,22 en IC2: con el pico de los
 *   filtros el lazo pasa de 1 cerca del tope del mando y el eco autooscila,
 *   como dice el Handbook. El recorte del BBD lo limita.
 *
 * Entradas de CV (AudioParams a-rate, en unidades digitales: 1 = 4 V):
 *   - delayCV: nodo DELAY (1-4A), suma virtual de IC10 con Rf 100K.
 *     Positivo = más retardo, como girar el mando hacia «+».
 *   - mixCV: nodo V/C BLEND (1-20A), suma virtual de IC5 con Rf 330K.
 *     Según el plano, un CV positivo resta eco (va contra el mando).
 *
 * @version 1.0.0
 */

// ═══════════════════════════════════════════════════════════════════════════
// DEFAULTS (sobrescribibles por processorOptions desde echo.config.js)
// ═══════════════════════════════════════════════════════════════════════════

const DEFAULTS = {
  // Línea de retardo: SAD 4096, reloj de dos fases → N/2 muestras por vuelta
  bbdStages: 4096,
  // VCO del reloj, 4046 a 12 V: C26 1 nF (+32 pF internos), R39 12K, R36 270K
  vcoMinHz: 3589,              // 1 / (270K · 1,032 nF)
  vcoSpanHz: 80749,            // 1 / (12K · 1,032 nF), a Vin = VDD
  vcoSupplyV: 12,
  clockDiodeDropV: 0.6,        // D3 1N4148 en serie con la entrada del VCO
  clockOpampSwingV: 11,        // IC10 (355) a ±12 V
  delayPotV: 12,               // Delay pot 10K LIN entre 0 V y −12 V
  // Entrada: IC1 con R1 27K frente a los 100K estándar de la matriz
  inputGain: 0.27,
  // Realimentación: R3 100K / R4 82K, RV4 10K LOG
  feedbackMaxGain: 100 / 82,
  // Filtros de 3 polos (IC3 entrada, IC4 salida): R 22K1, C 2700p, 14,4n, 120p
  filterPairHz: 4900,
  filterPairQ: 1.633,
  filterRealPoleHz: 3334,
  ic2PoleHz: 15915,            // R3 100K ‖ C3 100p
  ic7PoleHz: 4823,             // R26 330K ‖ C15 100p
  // BBD
  bbdClipV: 2.5,               // recorte simétrico (estimado; el plano no da el valor)
  bbdNoiseV: 2e-4,             // ruido propio del BBD (≈ −74 dBV)
  // OTA 3080 (IC6)
  otaInputDivider: 1 / 34,     // R19 33K / R20 1K
  otaLoadOhm: 50200,           // R22 100K (+1K) ‖ R23 100K
  otaFeedbackDivider: 1 / 101, // R22 100K / 1K
  otaAbcOhm: 820000,           // R28
  otaAbcOffsetV: 11.4,         // pin 5 a un diodo sobre −12 V
  thermalVoltage: 0.02585,
  // Mix: RV5 10K LOG entre −12 V y +12 V, IC5 con R29/R30 330K
  mixPotV: 12,
  mixCVGain: 3.3,              // 330K / 100K estándar
  mixOpampMinV: -11.9,         // CA3140 llega casi al negativo
  mixOpampMaxV: 10.5,
  // Salida: IC7, R26 330K / R24 = R23 = 100K
  outputMixGain: 3.3,
  opampClipV: 10.5,            // IC7 e IC11, a ±12 V
  outputGain: 11,              // IC11: 1 + 330K / R33 33K (la placa anterior, 100K)
  // Acoplos en serie (paso alto de 1 polo)
  feedbackCouplingHz: 19.4,    // C4 0,1µ · R4 82K
  bbdCouplingHz: 15.9,         // C8 0,1µ · R9 100K
  wetCouplingHz: 15.9,         // C14 0,1µ · R23 100K
  outputCouplingHz: 4.1,       // C24 0,47µ · R31 82K
  // Curva de los potenciómetros LOG
  potLogBase: 100,
  // Suavizado de los mandos (el potenciómetro real es continuo). Lo pone la configuración, con el número de
  // configs/suavizado.js; aquí, 0: de golpe
  knobSmoothingMs: 0
};

const DIGITAL_TO_VOLTAGE = 4;

// ═══════════════════════════════════════════════════════════════════════════
// FUNCIONES PURAS (exportadas en globalThis.__echoADLMath para los tests)
// ═══════════════════════════════════════════════════════════════════════════

/** Curva de un potenciómetro LOG (A): fracción del recorrido eléctrico. */
function logTaper(dial, base) {
  if (dial <= 0) return 0;
  const n = Math.min(dial, 10) / 10;
  return (Math.pow(base, n) - 1) / (base - 1);
}

/**
 * Frecuencia del reloj del BBD para un dial de Delay y un CV (en voltios).
 * Dial 10 = wiper a 0 V = reloj mínimo = retardo máximo.
 */
function clockFrequency(delayDial, cvVolts, o) {
  const d = Math.max(0, Math.min(10, delayDial));
  const wiper = -o.delayPotV * (1 - d / 10);
  const ic10 = Math.max(-o.clockOpampSwingV, Math.min(o.clockOpampSwingV, -(wiper + cvVolts)));
  const vin = Math.max(0, Math.min(o.vcoSupplyV, ic10 - o.clockDiodeDropV));
  return o.vcoMinHz + o.vcoSpanHz * vin / o.vcoSupplyV;
}

/** Retardo (s) de la línea para una frecuencia de reloj. */
function delayForClock(fClock, o) {
  return o.bbdStages / (2 * fClock);
}

/** Corriente de control del OTA (A) para un dial de Mix y un CV (voltios). */
function otaControlCurrent(mixDial, cvVolts, o) {
  const wiper = o.mixPotV - 2 * o.mixPotV * logTaper(mixDial, o.potLogBase);
  const ic5 = Math.max(o.mixOpampMinV, Math.min(o.mixOpampMaxV, -(wiper + o.mixCVGain * cvVolts)));
  return Math.max(0, ic5 + o.otaAbcOffsetV) / o.otaAbcOhm;
}

/** Ganancia de pequeña señal del OTA realimentado, de IC4 a su salida. */
function otaSmallSignalGain(iabc, o) {
  const a = iabc / (2 * o.thermalVoltage) * o.otaLoadOhm;
  return o.otaInputDivider * a / (1 + a * o.otaFeedbackDivider);
}

function lowpass1(fc, fs) {
  const k = Math.tan(Math.PI * Math.min(fc, fs * 0.49) / fs);
  return { b0: k / (1 + k), a1: (k - 1) / (k + 1) };
}

function highpass1(fc, fs) {
  const k = Math.tan(Math.PI * Math.min(fc, fs * 0.49) / fs);
  return { b0: 1 / (1 + k), a1: (k - 1) / (k + 1) };
}

/** Paso bajo de 2 polos por transformada bilineal con prewarping en f0. */
function lowpass2(f0, q, fs) {
  const k = Math.tan(Math.PI * Math.min(f0, fs * 0.49) / fs);
  const norm = 1 / (1 + k / q + k * k);
  const b0 = k * k * norm;
  return { b0, b1: 2 * b0, b2: b0, a1: 2 * (k * k - 1) * norm, a2: (1 - k / q + k * k) * norm };
}

globalThis.__echoADLMath = {
  DEFAULTS, logTaper, clockFrequency, delayForClock, otaControlCurrent, otaSmallSignalGain
};

// ═══════════════════════════════════════════════════════════════════════════
// FILTROS CON ESTADO
// ═══════════════════════════════════════════════════════════════════════════

class OnePole {
  constructor(c, highpass) {
    this.b0 = c.b0;
    this.a1 = c.a1;
    this.hp = highpass;
    this.x1 = 0;
    this.y1 = 0;
  }
  process(x) {
    const y = this.hp
      ? this.b0 * (x - this.x1) - this.a1 * this.y1
      : this.b0 * (x + this.x1) - this.a1 * this.y1;
    this.x1 = x;
    this.y1 = y;
    return y;
  }
}

/** Filtro de 3 polos de IC3/IC4: polo real + par complejo (Sallen-Key). */
class ThreePole {
  constructor(o, fs) {
    this.real = new OnePole(lowpass1(o.filterRealPoleHz, fs), false);
    const c = lowpass2(o.filterPairHz, o.filterPairQ, fs);
    this.b0 = c.b0; this.b1 = c.b1; this.b2 = c.b2; this.a1 = c.a1; this.a2 = c.a2;
    this.z1 = 0;
    this.z2 = 0;
  }
  process(x) {
    const v = this.real.process(x);
    // Forma directa II transpuesta
    const y = this.b0 * v + this.z1;
    this.z1 = this.b1 * v - this.a1 * y + this.z2;
    this.z2 = this.b2 * v - this.a2 * y;
    return y;
  }
}

const entre = (x, min, max) => (x < min ? min : (x > max ? max : x));

/** Un operacional que topa: recorte duro con las esquinas redondeadas (polyBLAMP), una muestra tarde. */
class Tope {
  constructor(techo) {
    this.techo = techo;
    this.crudo = 0;      // la última muestra, sin recortar
    this.sale = 0;       // la misma, ya recortada, por salir
  }

  pasar(x) {
    const techo = this.techo;
    const antes = this.crudo;
    let sale = this.sale;
    let y = x;
    if (x > techo || x < -techo || antes > techo || antes < -techo) {
      y = entre(x, -techo, techo);
      const pendiente = x - antes;
      for (let borde = -techo; borde <= techo; borde += 2 * techo) {
        const falta = (x - borde) / pendiente;     // muestras desde que se cruzó
        if (!(falta >= 0 && falta < 1)) continue;
        // La recta se dobla: entra en el techo (pierde la pendiente) o sale de él
        const giro = (x > borde) === (borde > 0) ? -pendiente : pendiente;
        const resto = 1 - falta;
        sale += giro * falta * falta * falta / 6;
        y += giro * resto * resto * resto / 6;
      }
      // Redondear nunca saca del techo; con saltos de más de cien voltios en una muestra, la cuenta sí
      sale = sale > techo ? techo : (sale < -techo ? -techo : sale);
      y = y > techo ? techo : (y < -techo ? -techo : y);
    }
    this.crudo = x;
    this.sale = y;
    return sale;
  }
}

// ═══════════════════════════════════════════════════════════════════════════
// PROCESSOR
// ═══════════════════════════════════════════════════════════════════════════

class EchoADLProcessor extends AudioWorkletProcessor {

  static get parameterDescriptors() {
    return [
      { name: 'delayCV', defaultValue: 0, minValue: -10, maxValue: 10, automationRate: 'a-rate' },
      { name: 'mixCV', defaultValue: 0, minValue: -10, maxValue: 10, automationRate: 'a-rate' },
      { name: 'level', defaultValue: 0, minValue: 0, maxValue: 1, automationRate: 'a-rate' }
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

    // Mandos (dial 0-10) y su versión suavizada. El valor de partida llega por
    // processorOptions (initialDelay, initialMix, initialFeedback): los mensajes
    // del puerto llegan cuando el audio ya corre, y sin esto el eco arrancaría
    // desde estos valores por defecto y resbalaría hasta los del patch
    // (en un render offline, ni siquiera llegarían).
    this._target = { delay: 5, mix: 0, feedback: 0 };
    for (const key of Object.keys(this._target)) {
      const v = Number(opts['initial' + key[0].toUpperCase() + key.slice(1)]);
      if (Number.isFinite(v)) this._target[key] = Math.max(0, Math.min(10, v));
    }
    this._smooth = { ...this._target };
    this._smoothCoeff = 1 - Math.exp(-1 / (o.knobSmoothingMs / 1000 * fs));
    // Sin una mano (utils/deGolpe.js), un fundido corto: constante de 1,2 ms, durante 10
    this._coefRapido = Math.max(this._smoothCoeff, 1 - Math.exp(-1 / (0.0012 * fs)));
    this._rapidas = 0;

    // Filtros
    this._ic2 = new OnePole(lowpass1(o.ic2PoleHz, fs), false);
    this._ic7 = new OnePole(lowpass1(o.ic7PoleHz, fs), false);
    this._inFilter = new ThreePole(o, fs);
    this._outFilter = new ThreePole(o, fs);
    this._fbCoupling = new OnePole(highpass1(o.feedbackCouplingHz, fs), true);
    this._bbdCoupling = new OnePole(highpass1(o.bbdCouplingHz, fs), true);
    this._wetCoupling = new OnePole(highpass1(o.wetCouplingHz, fs), true);
    this._outCoupling = new OnePole(highpass1(o.outputCouplingHz, fs), true);

    this._clip7 = new Tope(o.opampClipV);
    this._clip11 = new Tope(o.opampClipV);

    // BBD: N/2 muestras que avanzan una por ciclo de reloj
    this._bbd = new Float32Array(Math.max(2, Math.round(o.bbdStages / 2)));
    this._bbdIndex = 0;
    this._clockPhase = 0;
    this._bbdHeld = 0;
    this._prevBbdIn = 0;

    // Estado del lazo
    this._echo = 0;      // salida de IC4 (muestra anterior, para la realimentación)
    this._otaOut = 0;

    this._dormant = false;
    this._stopped = false;
    this._processErrorReported = false;

    this.port.onmessage = (event) => {
      const data = event.data || {};
      switch (data.type) {
        case 'setDelay':
        case 'setMix':
        case 'setFeedback': {
          const key = data.type.slice(3).toLowerCase();
          const v = Number(data.value);
          if (Number.isFinite(v)) {
            this._target[key] = Math.max(0, Math.min(10, v));
            if (data.deGolpe === 'momento') this._rapidas = Math.round(0.01 * sampleRate);
            else if (data.deGolpe) this._smooth[key] = this._target[key];
          }
          break;
        }
        case 'setDormant':
          this._dormant = !!data.dormant;
          // Sin esto el eco se queda congelado en la línea y suena al despertar
          if (this._dormant) this._resetState();
          break;
        case 'stop':
          this._stopped = true;
          break;
      }
    };
  }

  /** Un ciclo del BBD con salida en retención integrada sobre la muestra. */
  _runBbd(u, fClock) {
    const inc = fClock / sampleRate;
    const bbd = this._bbd;
    const len = bbd.length;
    let phase = this._clockPhase;
    let held = this._bbdHeld;
    let t0 = 0;
    let acc = 0;
    // Cada flanco de reloj cae en t ∈ (0, 1] dentro de la muestra
    for (;;) {
      const t = t0 + (1 - phase) / inc;
      if (!(t <= 1)) break;     // también si no es un número: si no, no acabaría nunca
      acc += held * (t - t0);
      const sampleIn = this._prevBbdIn + (u - this._prevBbdIn) * t;
      held = bbd[this._bbdIndex];
      bbd[this._bbdIndex] = sampleIn;
      this._bbdIndex = this._bbdIndex + 1 === len ? 0 : this._bbdIndex + 1;
      t0 = t;
      phase = 0;
    }
    acc += held * (1 - t0);
    this._clockPhase = phase + inc * (1 - t0);
    this._bbdHeld = held;
    this._prevBbdIn = u;
    return acc;
  }

  _otaProcess(e, iabc) {
    const o = this._o;
    if (iabc <= 0) {
      this._otaOut = 0;
      return 0;
    }
    const vin = e * o.otaInputDivider;
    const scale = o.otaLoadOhm * iabc;
    const twoVt = 2 * o.thermalVoltage;
    let vo = this._otaOut;
    // Punto fijo: el lazo (gm·RL/101 ≤ 0,3) es contractivo
    for (let k = 0; k < 3; k++) {
      vo = scale * Math.tanh((vin - vo * o.otaFeedbackDivider) / twoVt);
    }
    this._otaOut = vo;
    return vo;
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
      const delayCV = parameters.delayCV;
      const mixCV = parameters.mixCV;
      const sc = this._rapidas > 0 ? this._coefRapido : this._smoothCoeff;
      if (this._rapidas > 0) this._rapidas -= blockSize;
      const target = this._target;
      const sm = this._smooth;
      const level = parameters.level;

      for (let i = 0; i < blockSize; i++) {
        sm.delay += sc * (target.delay - sm.delay);
        sm.mix += sc * (target.mix - sm.mix);
        sm.feedback += sc * (target.feedback - sm.feedback);

        const x = inChannel ? (inChannel[i] || 0) : 0;
        const dCV = (delayCV.length > 1 ? delayCV[i] : delayCV[0]) * DIGITAL_TO_VOLTAGE;
        const mCV = (mixCV.length > 1 ? mixCV[i] : mixCV[0]) * DIGITAL_TO_VOLTAGE;

        // IC1: tierra virtual con R1 27K, invierte
        const v1 = -x * DIGITAL_TO_VOLTAGE * o.inputGain;

        // IC2: suma la directa y la realimentación (RV4 → R4 82K), invierte
        const fbWiper = logTaper(sm.feedback, o.potLogBase);
        const fb = this._fbCoupling.process(this._echo * fbWiper * o.feedbackMaxGain);
        const v2 = this._ic2.process(-(v1 + fb));

        // IC3: anti-alias de 3 polos; acoplo C8 y recorte simétrico del BBD
        const v3 = this._bbdCoupling.process(this._inFilter.process(v2));
        const u = o.bbdClipV * Math.tanh(v3 / o.bbdClipV) + (Math.random() * 2 - 1) * o.bbdNoiseV;

        // BBD con su reloj, IC4 reconstrucción
        const fClock = clockFrequency(sm.delay, dCV, o);
        const e = this._outFilter.process(this._runBbd(u, fClock));
        this._echo = e;

        // OTA del Mix y suma de salida en IC7 (invierte, polo 4,8 kHz)
        const wet = this._wetCoupling.process(this._otaProcess(e, otaControlCurrent(sm.mix, mCV, o)));
        const v7 = this._clip7.pasar(this._ic7.process(-o.outputMixGain * (v1 + wet)));

        // Mando de nivel, C24 e IC11
        const wiper = v7 * (level.length > 1 ? level[i] : level[0]);
        const y = this._clip11.pasar(this._outCoupling.process(wiper) * o.outputGain) / DIGITAL_TO_VOLTAGE;
        if (!Number.isFinite(y)) {
          throw new Error('echo-adl: estado no finito');
        }
        out[i] = y;
      }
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

  _resetState() {
    const fs = sampleRate;
    const o = this._o;
    this._ic2 = new OnePole(lowpass1(o.ic2PoleHz, fs), false);
    this._ic7 = new OnePole(lowpass1(o.ic7PoleHz, fs), false);
    this._inFilter = new ThreePole(o, fs);
    this._outFilter = new ThreePole(o, fs);
    this._fbCoupling = new OnePole(highpass1(o.feedbackCouplingHz, fs), true);
    this._bbdCoupling = new OnePole(highpass1(o.bbdCouplingHz, fs), true);
    this._wetCoupling = new OnePole(highpass1(o.wetCouplingHz, fs), true);
    this._outCoupling = new OnePole(highpass1(o.outputCouplingHz, fs), true);
    this._clip7 = new Tope(o.opampClipV);
    this._clip11 = new Tope(o.opampClipV);
    this._bbd.fill(0);
    this._bbdHeld = 0;
    this._prevBbdIn = 0;
    if (!Number.isFinite(this._clockPhase)) this._clockPhase = 0;
    this._echo = 0;
    this._otaOut = 0;
  }
}

registerProcessor('echo-adl', EchoADLProcessor);
