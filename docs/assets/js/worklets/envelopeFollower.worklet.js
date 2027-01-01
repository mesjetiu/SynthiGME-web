/**
 * Envelope Follower AudioWorkletProcessor
 *
 * Emula uno de los dos envelope followers del Synthi 100 (manual técnico
 * Datanomics 1982, sección 20; planos D100-14 C1 y D100-14 W). El
 * razonamiento componente a componente está en
 * module_research/envelope_followers/NOTAS.md; aquí, lo que se calcula.
 *
 * Cadena (en voltios del circuito; signos como en el plano):
 *
 *   SIGNAL INPUT ─ C1 1µ ─ R1 10K ─ A1 (tierra virtual)
 *        A1 con diodos en la realimentación, dos por polaridad:
 *          corriente entrante → D1: nodo superior = −Vd(i)
 *          corriente saliente → D4: nodo inferior = +Vd(|i|)
 *        (rectificador de onda completa y logarítmico: Vd = n·VT·ln(1+i/Is))
 *
 *   nodo sup. ─ R6 3K9 ─┬─ R8 3K9 ─ A2 (−)  R11 220K ‖ C4 22n
 *                      C3 1µ                (+ R10 100K desde PR1)
 *   nodo inf. ─ R7 3K9 ─┴─ R9 3K9 ─ A2 (+)  R12 220K ‖ C5 22n a 0 V
 *
 *   A2 ─ mando LEVEL 10K LIN (CW = A2, CCW = 0 V) ─ A3: 2·cursor − A2
 *
 * - Salida de A2 ≈ 28·(Vd medio): **logarítmica**, unos 0,88 V por cada 6 dB
 *   de la entrada («a D.C. output proportional to the Log of the mean
 *   level»). Con una señal a plena escala (8 Vpp, pin de 100K) A2 llega a su
 *   tope (+10,5 V): el aparato es muy sensible, cubre de ~1 mV a ~1 V.
 * - El diferencial es un paso bajo de dos polos reales, ~33 Hz (R11·C4) y
 *   ~41 Hz (R6‖R8 con C3 visto doble): responde en unos 10 ms y deja algo de
 *   rizado con graves. Se resuelve como circuito (tres condensadores) y se
 *   discretiza exacto (exponencial de la matriz), no como un filtro genérico.
 * - R10 desequilibra el diferencial: el semiciclo negativo pesa un 7 % más
 *   que el negativo. Se conserva.
 * - El mando LEVEL va de −A2 (0) a +A2 (10) pasando por 0 en el centro:
 *   «adjustable in voltage and polarity».
 *
 * Entrada: input 0, SIGNAL INPUT en unidades digitales (1 = 4 V con pin de
 * 100K). La corriente se calcula con el pin estándar en serie con R1:
 * i = V / (100K + 10K).
 * Salida: VOLTAGE OUT, en unidades digitales.
 *
 * @version 1.0.0
 */

// ═══════════════════════════════════════════════════════════════════════════
// DEFAULTS (sobrescribibles por processorOptions desde envelopeFollower.config.js)
// ═══════════════════════════════════════════════════════════════════════════

const DEFAULTS = {
  // Entrada: pin estándar 100K + R1 10K, C1 1 µF en serie
  inputOhm: 110000,
  couplingF: 1e-6,
  // 1N4148 (modelo SPICE habitual: Is 2,52 nA, N 1,752) a 25 °C
  diodeIs: 2.52e-9,
  diodeN: 1.752,
  thermalVoltage: 0.02585,
  // Diferencial A2
  r6: 3900, r7: 3900, r8: 3900, r9: 3900,
  r10: 100000,
  r11: 220000, r12: 220000,
  c3: 1e-6, c4: 22e-9, c5: 22e-9,
  // PR1 (OUTPUT OFFSET): se ajusta para 0 V en A2 sin señal → cursor a 0 V
  offsetV: 0,
  // CA3140 a ±12 V
  opampMinV: -11.9,
  opampMaxV: 10.5,
  // Suavizado del mando. Lo pone la configuración, con el número de
  // configs/suavizado.js; aquí, 0: de golpe
  knobSmoothingMs: 0
};

const DIGITAL_TO_VOLTAGE = 4;

// ═══════════════════════════════════════════════════════════════════════════
// FUNCIONES PURAS (exportadas en globalThis.__envelopeFollowerMath)
// ═══════════════════════════════════════════════════════════════════════════

function clampV(v, o) {
  return v < o.opampMinV ? o.opampMinV : (v > o.opampMaxV ? o.opampMaxV : v);
}

/** Caída del diodo (V) para una corriente (A) ≥ 0. */
function diodeDrop(current, o) {
  return o.diodeN * o.thermalVoltage * Math.log1p(current / o.diodeIs);
}

/** Factor del mando LEVEL: −1 (dial 0) … 0 (dial 5) … +1 (dial 10). */
function levelFactor(dial) {
  const d = Math.max(0, Math.min(10, dial));
  return 2 * d / 10 - 1;
}

/**
 * Derivadas del diferencial A2. Estados: [vC3 (M1−M2), v3 (pata 3 = C5),
 * vC4 (pata 2 − salida)]. Entradas: [nodo superior, nodo inferior, PR1].
 */
function a2Derivatives(x, u, o) {
  const [vc3, v3, vc4] = x;
  const [vt, vb, vpr] = u;
  const g6 = 1 / o.r6, g7 = 1 / o.r7, g8 = 1 / o.r8, g9 = 1 / o.r9;
  const m2 = (g6 * vt + g7 * vb + (g8 + g9) * v3 - (g6 + g8) * vc3) / (g6 + g7 + g8 + g9);
  const m1 = m2 + vc3;
  const i3 = (vt - m1) * g6 + (v3 - m1) * g8;
  const i9 = (m2 - v3) * g9;
  const i8 = (m1 - v3) * g8;
  const i10 = (vpr - v3) / o.r10;
  return [
    i3 / o.c3,
    (i9 - v3 / o.r12) / o.c5,
    (i8 + i10 - vc4 / o.r11) / o.c4
  ];
}

/** Ganancia en continua de A2 para cada nodo (V de salida por V del nodo). */
function a2DcGains(o) {
  // En continua C3, C4 y C5 están abiertos: diferencial resistivo con R10
  const rin = o.r6 + o.r8;
  const rp = o.r7 + o.r9;
  const down = 1 / (1 / rin + 1 / o.r10);
  return {
    top: -o.r11 / rin,
    bottom: (o.r12 / (rp + o.r12)) * (1 + o.r11 / down)
  };
}

/** exp(M) de una matriz cuadrada (escalado y cuadrado con Taylor). */
function expm(M) {
  const n = M.length;
  let norm = 0;
  for (const row of M) norm = Math.max(norm, row.reduce((s, v) => s + Math.abs(v), 0));
  const s = Math.max(0, Math.ceil(Math.log2(norm)) + 1);
  const A = M.map(row => row.map(v => v / 2 ** s));
  const I = Array.from({ length: n }, (_, i) => Array.from({ length: n }, (_, j) => (i === j ? 1 : 0)));
  const mul = (P, Q) => P.map((row, i) => Q[0].map((_, j) => row.reduce((acc, v, k) => acc + v * Q[k][j], 0)));
  let E = I.map(r => r.slice());
  let term = I.map(r => r.slice());
  for (let k = 1; k <= 18; k++) {
    term = mul(term, A).map(r => r.map(v => v / k));
    E = E.map((r, i) => r.map((v, j) => v + term[i][j]));
  }
  for (let k = 0; k < s; k++) E = mul(E, E);
  return E;
}

/** Discretiza el diferencial A2 (retención de orden cero) a fs. */
function discretizeA2(o, fs) {
  const n = 3, m = 3;
  const A = [], B = [];
  for (let j = 0; j < n; j++) {
    const x = [0, 0, 0]; x[j] = 1;
    A.push(a2Derivatives(x, [0, 0, 0], o));
  }
  for (let j = 0; j < m; j++) {
    const u = [0, 0, 0]; u[j] = 1;
    B.push(a2Derivatives([0, 0, 0], u, o));
  }
  // A y B salen por columnas; la matriz aumentada [[A B][0 0]]·dt
  const dt = 1 / fs;
  const M = Array.from({ length: n + m }, () => new Array(n + m).fill(0));
  for (let i = 0; i < n; i++) {
    for (let j = 0; j < n; j++) M[i][j] = A[j][i] * dt;
    for (let j = 0; j < m; j++) M[i][n + j] = B[j][i] * dt;
  }
  const E = expm(M);
  return {
    Ad: E.slice(0, n).map(r => r.slice(0, n)),
    Bd: E.slice(0, n).map(r => r.slice(n, n + m))
  };
}

globalThis.__envelopeFollowerMath = {
  DEFAULTS, diodeDrop, levelFactor, a2Derivatives, a2DcGains, discretizeA2, expm
};

// ═══════════════════════════════════════════════════════════════════════════
// PROCESSOR
// ═══════════════════════════════════════════════════════════════════════════

class EnvelopeFollowerProcessor extends AudioWorkletProcessor {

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

    // Acoplo C1 con la resistencia de entrada: paso alto de un polo
    const fc = 1 / (2 * Math.PI * o.inputOhm * o.couplingF);
    const k = Math.tan(Math.PI * fc / fs);
    this._hpB0 = 1 / (1 + k);
    this._hpA1 = (k - 1) / (k + 1);

    const { Ad, Bd } = discretizeA2(o, fs);
    this._Ad = Ad;
    this._Bd = Bd;
    this._nVt = o.diodeN * o.thermalVoltage;
    this._invIs = 1 / o.diodeIs;
    this._gainIn = DIGITAL_TO_VOLTAGE / o.inputOhm;

    // El mando arranca donde esté (processorOptions.initialLevel), sin rampa:
    // los mensajes del puerto llegan cuando el audio ya corre
    const initialLevel = Number(opts.initialLevel);
    this._target = Number.isFinite(initialLevel) ? Math.max(0, Math.min(10, initialLevel)) : 5;
    this._smooth = this._target;
    this._smoothCoeff = 1 - Math.exp(-1 / (o.knobSmoothingMs / 1000 * fs));
    // Sin una mano (utils/deGolpe.js), un fundido corto: constante de 1,2 ms, durante 10
    this._coefRapido = Math.max(this._smoothCoeff, 1 - Math.exp(-1 / (0.0012 * fs)));
    this._rapidas = 0;

    this._resetState();

    this._dormant = false;
    this._stopped = false;
    this._processErrorReported = false;

    this.port.onmessage = (event) => {
      const data = event.data || {};
      switch (data.type) {
        case 'setLevel': {
          const v = Number(data.value);
          if (Number.isFinite(v)) {
            this._target = Math.max(0, Math.min(10, v));
            if (data.deGolpe === 'momento') this._rapidas = Math.round(0.01 * sampleRate);
            else if (data.deGolpe) this._smooth = this._target;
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
    this._hpX1 = 0;
    this._hpY1 = 0;
    this._vc3 = 0;
    this._v3 = 0;
    this._vc4 = 0;
  }

  process(inputs, outputs) {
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
      const Ad = this._Ad;
      const Bd = this._Bd;
      const nVt = this._nVt;
      const invIs = this._invIs;
      const sc = this._rapidas > 0 ? this._coefRapido : this._smoothCoeff;
      if (this._rapidas > 0) this._rapidas -= blockSize;
      const vpr = o.offsetV;
      let { _vc3: vc3, _v3: v3, _vc4: vc4 } = this;

      for (let i = 0; i < blockSize; i++) {
        this._smooth += sc * (this._target - this._smooth);

        // Corriente por C1 + R1 hacia la tierra virtual de A1
        const x = inChannel ? (inChannel[i] || 0) : 0;
        const iRaw = x * this._gainIn;
        const iin = this._hpB0 * (iRaw - this._hpX1) - this._hpA1 * this._hpY1;
        this._hpX1 = iRaw;
        this._hpY1 = iin;

        // A1: rectificador logarítmico de onda completa
        let vt = 0;
        let vb = 0;
        if (iin > 0) {
          vt = -nVt * Math.log1p(iin * invIs);
        } else if (iin < 0) {
          vb = nVt * Math.log1p(-iin * invIs);
        }

        // A2: diferencial con sus tres condensadores
        const n0 = Ad[0][0] * vc3 + Ad[0][1] * v3 + Ad[0][2] * vc4 + Bd[0][0] * vt + Bd[0][1] * vb + Bd[0][2] * vpr;
        const n1 = Ad[1][0] * vc3 + Ad[1][1] * v3 + Ad[1][2] * vc4 + Bd[1][0] * vt + Bd[1][1] * vb + Bd[1][2] * vpr;
        const n2 = Ad[2][0] * vc3 + Ad[2][1] * v3 + Ad[2][2] * vc4 + Bd[2][0] * vt + Bd[2][1] * vb + Bd[2][2] * vpr;
        vc3 = n0; v3 = n1; vc4 = n2;
        let a2 = v3 - vc4;
        if (a2 > o.opampMaxV || a2 < o.opampMinV) {
          // A2 saturada: C4 no puede cargarse más allá del tope
          a2 = clampV(a2, o);
          vc4 = v3 - a2;
        }

        // LEVEL y A3: 2·cursor − A2
        const y = clampV(levelFactor(this._smooth) * a2, o);
        if (!Number.isFinite(y)) {
          throw new Error('envelope-follower: estado no finito');
        }
        out[i] = y / DIGITAL_TO_VOLTAGE;
      }
      this._vc3 = vc3;
      this._v3 = v3;
      this._vc4 = vc4;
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

registerProcessor('envelope-follower', EnvelopeFollowerProcessor);
