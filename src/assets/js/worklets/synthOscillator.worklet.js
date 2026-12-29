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

/** Un mando a menos de esto de su sitio ha llegado. */
const YA_ESTA = 1e-13;

/**
 * Lo que tarda en llegar un mando que se gira, en segundos: el único sitio donde se decide. Va en línea recta —la altura,
 * en octavas— y vuelve a empezar con cada valor. Si llegan más separados que eso (un MIDI girado despacio), se pararía
 * entre uno y otro y se oirían los escalones: entonces dura lo que tardó en llegar el último, `MANDO_ESPERA` veces, hasta
 * `MANDO_TOPE_S`; y si hace más que no llegaba nada, es otro gesto.
 */
const MANDO_S = 0.05;
const MANDO_TOPE_S = 0.12;
const MANDO_ESPERA = 1.1;
/** Lo que tarda un nivel que no mueve una mano (s), como `FUNDIDO_S` de utils/deGolpe.js; la altura, nada. */
const FUNDIDO_S = 0.005;
/** Lo que se espera a que llegue el valor anunciado (s): el aviso y el parámetro van por caminos distintos. */
const ANUNCIO_S = 0.2;

// Sincronismo: IC 2 recorta la señal y C3 (1 nF) solo deja pasar los flancos.
/** Ganancia de IC 2 por debajo del recorte: R5/100K · (1 + R6/R7). */
const SINC_GANANCIA = 0.47 * 4.3 * VOLTIOS;
/** Voltios a los que recortan D1 y D2. */
const SINC_RECORTE = 2.6;
/** Lo que ha de saltar para que el chip lo vea (hoja del CEM 3340: 1 V). */
const SINC_MINIMO = 1;
/** Lo que se mira para decidir que es un flanco: dos muestras a 48 kHz. */
const SINC_VENTANA_S = 41.7e-6;

/**
 * La tangente hiperbólica, de una tabla: Math.tanh cuesta unos 30 ns, y aquí hacen falta hasta doce por muestra.
 * Entre punto y punto, una cúbica: se desvía menos de una cienmillonésima.
 */
const TANH_PUNTOS = 64;
const TANH_HASTA = 10;
const TANH = Float64Array.from({ length: TANH_PUNTOS * TANH_HASTA + 4 }, (_, i) => Math.tanh((i - 1) / TANH_PUNTOS));
function tanh(x) {
  const a = x < 0 ? -x : x;
  if (!(a < TANH_HASTA)) return x > 0 ? 1 : (x < 0 ? -1 : x);
  const p = a * TANH_PUNTOS + 1;
  const k = p | 0;
  const t = p - k;
  const u = t - 1;
  const v = t - 2;
  const y = u * v * ((t + 1) * TANH[k] / 2 - t * TANH[k - 1] / 6) + t * (t + 1) * (u * TANH[k + 2] / 6 - v * TANH[k + 1] / 2);
  return x < 0 ? -y : y;
}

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

    // Suavizado de los mandos, muestra a muestra: llegan de golpe, y girar uno
    // haría escalones. Solo aquí: engine.js los pone sin rampa.
    this._mandoMuestras = Math.round(MANDO_S * sampleRate);
    this._mandoTope = Math.round(MANDO_TOPE_S * sampleRate);
    this._anunciados = {};             // de cada mando, el valor que ha de ir ya, y hasta cuándo se le espera
    this._rectas = {};                 // de cada mando, adónde va y lo que le queda
    this._ahora = 0;                   // muestras que han pasado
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
    this._sinSuavizar = 0;             // bloques que quedan sin suavizar, al cargar un patch
    this._blocks = {};                 // cada mando ya suavizado, las muestras de este bloque
    this._hz = new Float64Array(128);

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
      } else if (data.type === 'deGolpe') {
        // Dura lo que dure la carga, y 50 ms más por si algún valor llega detrás del aviso
        this._sinSuavizar = data.si ? Infinity : Math.ceil(0.05 * sampleRate / 128);
      } else if (data.type === 'alMomento') {
        const hasta = this._ahora + ANUNCIO_S * sampleRate;
        for (const [mando, valor] of Object.entries(data.mandos)) {
          this._anunciados[mando === 'frequency' ? '_smoothedFreq' : `_smoothed${mando[0].toUpperCase()}${mando.slice(1)}`] = { valor, hasta };
        }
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
    const baja = phase + 1 - width;    // un resto de dividir (%) sale mucho más caro
    sample -= this.polyBlep(baja >= 1 ? baja - 1 : baja, dt);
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
    return SENO_TOPE * tanh(-SENO_K * tri - (symmetry - 0.5) * 2 * SENO_DESPLAZA);
  }

  /** El pulso: arriba, centrado en el valle del triángulo de su misma salida. */
  generatePulseFromPhase(phase, width, dt) {
    const w = Math.max(0, Math.min(1, width));
    const p = phase + 0.5 + w / 2;
    return this.generatePulse(p >= 1 ? p - 1 : p, w, dt);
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

  /**
   * Un mando que se gira a mano, para las n muestras del bloque: una recta hasta el último valor que ha llegado, que
   * empieza de nuevo con cada uno. `enOctavas`, para la altura: tarda lo mismo subiendo que bajando.
   */
  _girar(campo, param, n, enOctavas = false) {
    let sale = this._blocks[campo];
    if (sale?.length !== n) sale = this._blocks[campo] = new Float64Array(n).fill(NaN);
    let v = this[campo];
    const meta = param[param.length - 1];
    const recta = this._rectas[campo] ??= { meta: NaN, quedan: 0, paso: 0, geometrica: false, desde: -Infinity };
    if (meta !== recta.meta) {
      const espera = Math.ceil(MANDO_ESPERA * (this._ahora - recta.desde));
      const dura = espera > this._mandoMuestras && espera <= this._mandoTope ? espera : this._mandoMuestras;
      recta.geometrica = enOctavas && v > 0 && meta > 0;
      recta.paso = recta.geometrica ? Math.pow(meta / v, 1 / dura) : (meta - v) / dura;
      recta.quedan = v === meta ? 0 : dura;
      recta.meta = meta;
      recta.desde = this._ahora;
    }
    // Este valor no lo mueve una mano. Si el parámetro llegó antes que el aviso, se acorta lo que quede
    const anunciado = this._anunciados[campo];
    if (anunciado) {
      if (meta === anunciado.valor) {
        if (enOctavas) this._saltar(campo, v = meta);
        else if (recta.quedan > 0) {
          const dura = Math.min(recta.quedan, Math.round(FUNDIDO_S * sampleRate));
          Object.assign(recta, { quedan: dura, paso: (meta - v) / dura });
        }
      }
      if (meta === anunciado.valor || this._ahora > anunciado.hasta) delete this._anunciados[campo];
    }
    // Quieto, que es casi siempre, no se recalcula: son nueve por oscilador, y doce osciladores
    if (recta.quedan === 0) {
      if (sale[0] !== v || sale[n - 1] !== v) sale.fill(v);
      return sale;
    }
    const { paso, geometrica } = recta;
    const hasta = Math.min(n, recta.quedan);
    if (geometrica) for (let i = 0; i < hasta; i++) sale[i] = v *= paso;
    else for (let i = 0; i < hasta; i++) sale[i] = v += paso;
    recta.quedan -= hasta;
    if (recta.quedan === 0) {
      v = meta;
      sale.fill(v, hasta - 1);
    }
    this[campo] = v;
    return sale;
  }

  /** Deja un mando en su valor ya, sin recorrer el camino. */
  _saltar(campo, valor) {
    this[campo] = valor;
    const recta = this._rectas[campo];
    if (recta) Object.assign(recta, { meta: valor, quedan: 0, desde: -Infinity });
  }

  /**
   * Lo que llega con la tensión de la matriz (la altura por voltaje y el ancho de pulso), por el filtro de un polo de su
   * circuito, para las n muestras del bloque. Quieto no se recalcula.
   */
  _smooth(campo, param, n, alpha) {
    let sale = this._blocks[campo];
    if (sale?.length !== n) sale = this._blocks[campo] = new Float64Array(n).fill(NaN);
    let v = this[campo];
    // Una toma de la matriz sin pin llega con sus 128 muestras, todas iguales
    let seMueve = false;
    for (let i = 1; i < param.length && !seMueve; i++) seMueve = param[i] !== param[0];
    if (seMueve) {
      for (let i = 0; i < n; i++) sale[i] = v += alpha * (param[i] - v);
    } else {
      const meta = param[0];
      if (v === meta) {
        if (sale[0] !== v || sale[n - 1] !== v) sale.fill(v);
        return sale;
      }
      for (let i = 0; i < n; i++) sale[i] = v += alpha * (meta - v);
      if (Math.abs(meta - v) < YA_ESTA) v = meta;
    }
    this[campo] = v;
    return sale;
  }

  /** Los hercios de cada muestra: lo que piden mando y matriz, sin salirse de lo que da el chip. */
  _frequencies({ frequency, detune }, n) {
    const mando = this._girar('_smoothedFreq', frequency, n, true);
    const cents = this._smooth('_smoothedDetune', detune, n, this._detuneAlpha);
    if (this._hz.length !== n) this._hz = new Float64Array(n);
    const { _hz: hz, _minFrequency: min, _maxFrequency: max } = this;
    let antes = NaN;
    let veces = 1;
    for (let i = 0; i < n; i++) {
      if (cents[i] !== antes) veces = Math.pow(2, (antes = cents[i]) / 1200);
      const v = mando[i] * veces;
      hz[i] = v > max ? Math.max(min, max) : (v < min ? min : v);
    }
    return hz;
  }

  /** Una onda sola, a ±1. Solo para pruebas y medidas. */
  processSingle(outputs, inputs, parameters, numSamples) {
    const output = outputs[0];
    const syncInput = inputs[0]?.[0];
    const hz = this._frequencies(parameters, numSamples);
    const width = this._smooth('_smoothedPulseWidth', parameters.pulseWidth, numSamples, this._pulseAlpha);
    const symmetry = this._girar('_smoothedSymmetry', parameters.symmetry, numSamples);
    const gain = this._girar('_smoothedGain', parameters.gain, numSamples);
    for (let i = 0; i < numSamples; i++) {
      if (syncInput && syncInput.length > i) this._sync(syncInput[i]);

      const dt = this._phaseIncrement(hz[i]);
      let sample;
      switch (this.waveform) {
        case 'sine':
          sample = this.generateSine(this.generateTriangle(this.phase), symmetry[i]) / (SENO_TOPE * Math.tanh(SENO_K));
          break;
        case 'triangle': sample = this.generateTriangle(this.phase); break;
        case 'sawtooth': sample = this.generateSawtooth(this.phase, dt); break;
        default: sample = this.generatePulseFromPhase(this.phase, width[i], dt);
      }
      sample *= gain[i];
      for (let channel = 0; channel < output.length; channel++) output[channel][i] = sample;

      this.phase += dt;
      if (this.phase >= 1) this.phase -= 1;
    }
  }

  /** Las cuatro ondas y las dos salidas: A = seno + sierra, B = triángulo + pulso. La que tiene el nivel a cero no se calcula. */
  processMulti(outputs, inputs, parameters, numSamples) {
    const n = numSamples;
    const salidaA = outputs[0]?.[0];
    const salidaB = outputs[1]?.[0];
    const syncInput = inputs[0]?.[0];
    const hz = this._frequencies(parameters, n);
    const width = this._smooth('_smoothedPulseWidth', parameters.pulseWidth, n, this._pulseAlpha);
    const symmetry = this._girar('_smoothedSymmetry', parameters.symmetry, n);
    const sineLevel = this._girar('_smoothedSineLevel', parameters.sineLevel, n);
    const sawLevel = this._girar('_smoothedSawLevel', parameters.sawLevel, n);
    const triLevel = this._girar('_smoothedTriLevel', parameters.triLevel, n);
    const pulseLevel = this._girar('_smoothedPulseLevel', parameters.pulseLevel, n);
    const suena = (nivel) => nivel[0] !== 0 || nivel[n - 1] !== 0;
    const haySeno = salidaA && suena(sineLevel);
    const haySierra = salidaA && suena(sawLevel);
    const hayTriangulo = salidaB && suena(triLevel);
    const hayPulso = salidaB && suena(pulseLevel);
    const { _sineAlpha: aSeno } = this;
    let sineOut = haySeno ? this._sineOut : null;
    let phase = this.phase;

    for (let i = 0; i < n; i++) {
      if (syncInput && syncInput.length > i) {
        this.phase = phase;
        this._sync(syncInput[i]);
        phase = this.phase;
      }

      const dt = this._phaseIncrement(hz[i]);
      const tri = this.generateTriangle(phase);

      let a = 0;
      if (haySeno) {
        const seno = this.generateSine(tri, symmetry[i]);
        sineOut = sineOut === null ? seno : sineOut + aSeno * (seno - sineOut);
        a = sineOut * sineLevel[i];
      }
      if (haySierra) a += this.generateSawtooth(phase, dt) * SIERRA * sawLevel[i];
      if (salidaA) salidaA[i] = a;

      let b = 0;
      if (hayTriangulo) b = tri * TRIANGULO * triLevel[i];
      if (hayPulso) b += this.generatePulseFromPhase(phase, width[i], dt) * PULSO * pulseLevel[i];
      if (salidaB) salidaB[i] = b;

      phase += dt;
      if (phase >= 1) phase -= 1;
    }
    this.phase = phase;
    this._sineOut = sineOut;
  }

  /**
   * Iguala cada _smoothed* al valor actual de su AudioParam: en el primer
   * process() y al despertar. A partir de ahí solo se suavizan los cambios.
   */
  _initSmoothedFromParams(parameters) {
    const saltar = (campo, param) => { if (param?.length > 0) this._saltar(campo, param[param.length - 1]); };
    // Estos dos pueden traer una tensión: se empieza por la primera muestra
    if (parameters.detune?.length > 0) this._smoothedDetune = parameters.detune[0];
    if (parameters.pulseWidth?.length > 0) this._smoothedPulseWidth = parameters.pulseWidth[0];
    saltar('_smoothedFreq', parameters.frequency);
    saltar('_smoothedGain', parameters.gain);
    saltar('_smoothedSymmetry', parameters.symmetry);
    saltar('_smoothedSineLevel', parameters.sineLevel);
    saltar('_smoothedSawLevel', parameters.sawLevel);
    saltar('_smoothedTriLevel', parameters.triLevel);
    saltar('_smoothedPulseLevel', parameters.pulseLevel);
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
    this._ahora += numSamples;

    if (!this._smoothInitialized || this._sinSuavizar > 0) {
      if (this._sinSuavizar > 0) this._sinSuavizar--;
      this._initSmoothedFromParams(parameters);
    }

    // Cambiar de margen cambia el suelo, y es un conmutador: la frecuencia salta,
    // no se desliza de una a otra.
    const suelo = parameters.minFrequency?.[0] ?? 0;
    if (suelo !== this._minFrequency) {
      if (this._minFrequency >= 0) this._saltar('_smoothedFreq', parameters.frequency[parameters.frequency.length - 1]);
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
