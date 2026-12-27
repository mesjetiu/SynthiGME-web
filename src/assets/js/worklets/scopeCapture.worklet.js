/**
 * scope-capture — la electrónica del Gould OS300 del panel 2
 *
 * Entradas: 0 = CH1, 1 = CH2. Sin salidas: manda por el puerto los trazos que
 * dibujaría el haz, ya en centímetros de pantalla.
 *
 *   señal → acoplo → VOLTS/CM ─┬─ INV ─ posición ──────────────→ Y del haz
 *                              └─ fuente → acoplo → Schmitt ─┐
 *                        ARMADO → BARRIDO → ESPERA → ARMADO …└→ X del haz
 *
 * La base de tiempos corre en tiempo continuo, no de muestra en muestra: a
 * 0,5 µs/cm un barrido entero dura menos de un tercio de muestra, y sin afinar
 * el instante del disparo el trazo temblaría. Por eso todo va LAG muestras por
 * detrás de la entrada, para poder interpolar (sinc con ventana de Blackman).
 *
 * Recibe { type: 'settings', settings } (modules/oscilloscopeModel.js),
 * 'setDormant' y 'stop'. Manda { type: 'traces', vertices, strokes }:
 * vertices, ternas x, y (cm desde el centro) y brillo (0 a 1); strokes, ternas
 * canal, primer vértice y número de vértices.
 */

const RING = 512;
const MASK = RING - 1;
const HALF_TAPS = 8;
const TAPS = 2 * HALF_TAPS;
const PHASES = 256;
const LAG = HALF_TAPS + 1;

const VISIBLE_X = 5.2;        // cm a cada lado del centro
const MAX_Y = 12;             // más allá, el amplificador ya está en el tope
const SWEEPS_PER_FRAME = 6;   // los que se dibujan de cada canal en cada envío
const BUCKETS_PER_CM = 100;   // barridos lentos: mínimo y máximo por columna
const POINTS_PER_CM = 40;     // barridos rápidos: puntos interpolados
const MAX_SUBDIVISION = 16;
const XY_STEP_CM = 0.12;
const XY_MAX_POINTS = 8;
const MIN_WEIGHT = 0.12;

const SINC = (() => {
  const table = new Float32Array((PHASES + 1) * TAPS);
  for (let p = 0; p <= PHASES; p++) {
    let sum = 0;
    for (let k = 0; k < TAPS; k++) {
      const d = k - (HALF_TAPS - 1) - p / PHASES;
      const w = 0.42 + 0.5 * Math.cos(Math.PI * d / HALF_TAPS) + 0.08 * Math.cos(2 * Math.PI * d / HALF_TAPS);
      const v = Math.abs(d) < 1e-9 ? 1 : Math.abs(d) >= HALF_TAPS ? 0 : w * Math.sin(Math.PI * d) / (Math.PI * d);
      table[p * TAPS + k] = v;
      sum += v;
    }
    for (let k = 0; k < TAPS; k++) table[p * TAPS + k] /= sum; // continua exacta
  }
  return table;
})();

/** Valor de un anillo en el instante `t` (en muestras). */
function interpolate(ring, t) {
  const n = Math.floor(t);
  const row = Math.round((t - n) * PHASES) * TAPS;
  const first = n - HALF_TAPS + 1;
  let sum = 0;
  for (let k = 0; k < TAPS; k++) sum += ring[(first + k) & MASK] * SINC[row + k];
  return sum;
}

const onePole = (hz) => 1 - Math.exp(-2 * Math.PI * hz / sampleRate);
const limitY = (y) => (y > MAX_Y ? MAX_Y : y < -MAX_Y ? -MAX_Y : y);

/** Vértices de los trazos de un envío, en un búfer que crece si hace falta. */
class TraceBuffer {
  constructor() {
    this.data = new Float32Array(3 * 4096);
    this.length = 0;
    this.strokes = [];
  }

  /** Abre un trazo y devuelve su índice. */
  open(channel) {
    this.strokes.push(channel, this.length / 3, 0);
    return this.strokes.length - 3;
  }
}

/**
 * Un trazo en marcha. Como los dos canales troceados se dibujan a la vez, cada
 * uno junta sus vértices aparte y se vuelcan al cerrar o al enviar.
 */
class Stroke {
  constructor() {
    this.points = new Float32Array(3 * 2048);
    this.begin(0);
    this.active = false;
  }

  begin(channel) {
    this.channel = channel;
    this.active = true;
    this.count = 0;
    this.bucket = NaN;
    this.hasBucket = false;
    this.low = 0;
    this.top = 0;
    this.rising = true;
  }

  push(x, y, weight) {
    const i = this.count * 3;
    if (i + 3 > this.points.length) {
      const bigger = new Float32Array(this.points.length * 2);
      bigger.set(this.points);
      this.points = bigger;
    }
    this.points[i] = x;
    this.points[i + 1] = y;
    this.points[i + 2] = weight;
    this.count++;
  }

  /** Pasa al envío lo que lleva. Si sigue, se queda con el último vértice. */
  flush(out, keep) {
    const usable = this.count >= 2;
    if (usable) {
      const needed = out.length + this.count * 3;
      if (needed > out.data.length) {
        const bigger = new Float32Array(Math.max(needed, out.data.length * 2));
        bigger.set(out.data.subarray(0, out.length));
        out.data = bigger;
      }
      const stroke = out.open(this.channel);
      out.data.set(this.points.subarray(0, this.count * 3), out.length);
      out.length += this.count * 3;
      out.strokes[stroke + 2] = this.count;
    }
    if (keep && this.count > 0) {
      if (usable) {
        this.points.copyWithin(0, (this.count - 1) * 3, this.count * 3);
        this.count = 1;
      }
    } else {
      this.count = 0;
    }
  }
}

class ScopeCaptureProcessor extends AudioWorkletProcessor {
  constructor(options) {
    super();
    const o = options?.processorOptions || {};
    this.options = {
      acCouplingHz: 1.6,
      framesPerSecond: 60,
      sweepCm: 11.7,
      hysteresisCm: 0.17,
      triggerAcHz: 7.2,
      brightLineSeconds: 0.05,
      tvSliceCm: 0.3,
      tvPeakSeconds: 0.05,
      tvFieldSeconds: 0.27e-3,
      ...o
    };
    const p = this.options;
    this.inputPole = onePole(p.acCouplingHz);
    this.triggerPole = onePole(p.triggerAcHz);
    this.fieldPole = 1 - Math.exp(-1 / (p.tvFieldSeconds * sampleRate));
    this.peakDecay = Math.exp(-1 / (p.tvPeakSeconds * sampleRate));
    this.brightLine = p.brightLineSeconds * sampleRate;
    this.frame = sampleRate / p.framesPerSecond;
    this.halfHysteresis = p.hysteresisCm / 2;

    // Señales tras VOLTS/CM, y lo que le llega al Schmitt
    this.ring1 = new Float32Array(RING);
    this.ring2 = new Float32Array(RING);
    this.ringT = new Float32Array(RING);
    this.time = 0;            // muestra que se escribe
    this.dc1 = 0;
    this.dc2 = 0;
    this.triggerDc = 0;
    this.tvPeak = 0;
    this.tvField = 0;

    this.high = false;        // salida del Schmitt
    this.lastEdge = -Infinity;
    this.state = 'armed';
    this.armedAt = 0;
    this.sweepStart = 0;
    this.sweepEnd = 0;
    this.channel = 1;         // en alternado, a quién le toca
    this.lastDrawn = [-Infinity, -Infinity, -Infinity];

    this.out = new TraceBuffer();
    this.strokes = [new Stroke(), new Stroke()];
    this.drawing = null;      // ventana visible del barrido que se dibuja
    this.nextFlush = this.frame;
    this.xyX = 0;
    this.xyY = 0;

    this.settings = null;
    this.active = true;
    this.dormant = false;
    if (p.settings) this._applySettings(p.settings);

    this.port.onmessage = (event) => {
      const { type } = event.data || {};
      if (type === 'settings') this._applySettings(event.data.settings);
      else if (type === 'setDormant') this._setDormant(event.data.dormant);
      else if (type === 'stop') this.active = false;
    };
  }

  _applySettings(s) {
    const before = this.settings;
    this.settings = s;
    this.samplesPerCm = s.secondsPerCm * sampleRate;
    this.holdoff = s.holdoff * sampleRate;
    // Cambiar la base de tiempos, el modo o lo que se ve del barrido corta el
    // trazo: lo dibujado hasta ahí no casa con lo que sigue
    if (before && (before.mode !== s.mode || before.secondsPerCm !== s.secondsPerCm
        || before.positionX !== s.positionX || before.magnification !== s.magnification
        || before.power !== s.power || before.chopped !== s.chopped)) {
      this._restart();
    }
  }

  _setDormant(dormant) {
    this.dormant = !!dormant;
    if (!this.dormant) this._restart();
  }

  _restart() {
    for (const stroke of this.strokes) {
      stroke.active = false;
      stroke.count = 0;
    }
    this.drawing = null;
    this.state = 'armed';
    this.armedAt = Math.max(0, this.time - LAG);
    this.lastDrawn.fill(-Infinity);
  }

  process(inputs, outputs) {
    if (!this.active) return false;
    if (this.dormant || !this.settings?.power) return true;
    const in1 = inputs[0]?.[0];
    const in2 = inputs[1]?.[0];
    const length = in1?.length || in2?.length || outputs?.[0]?.[0]?.length || 128;   // sin nada enchufado, el tiempo corre igual
    for (let i = 0; i < length; i++) {
      this._write(in1 ? in1[i] : 0, in2 ? in2[i] : 0);
      this._advance();
      this.time++;
    }
    if (this.time >= this.nextFlush) {
      this._flush();
      this.nextFlush = Math.max(this.nextFlush + this.frame, this.time);
    }
    return true;
  }

  /** Amplificadores: de la entrada a los anillos. */
  _write(u1, u2) {
    const { ch1, ch2, trigger } = this.settings;
    this.dc1 += this.inputPole * (u1 - this.dc1);
    this.dc2 += this.inputPole * (u2 - this.dc2);
    const v1 = ch1.coupling === 'gnd' ? 0 : ch1.gain * (ch1.coupling === 'ac' ? u1 - this.dc1 : u1);
    const v2 = ch2.coupling === 'gnd' ? 0 : ch2.gain * (ch2.coupling === 'ac' ? u2 - this.dc2 : u2);
    const i = this.time & MASK;
    this.ring1[i] = v1;
    this.ring2[i] = v2;

    let g = trigger.source === 'ch1' ? v1 : trigger.source === 'ch2' ? v2 : 0;
    this.triggerDc += this.triggerPole * (g - this.triggerDc);
    if (trigger.ac) g -= this.triggerDc;
    if (trigger.tv) {
      // Separador de sincronismos: solo las puntas, contra un detector de pico
      const tip = trigger.slope * g;
      this.tvPeak = Math.max(tip, this.tvPeak * this.peakDecay);
      const pulse = tip > this.tvPeak - this.options.tvSliceCm ? 1 : 0;
      this.tvField += this.fieldPole * (pulse - this.tvField);
      this.ringT[i] = (trigger.tvField ? this.tvField : pulse) - 0.5;
    } else {
      this.ringT[i] = trigger.slope * (g - trigger.level);
    }
  }

  /** El aparato, entre la muestra anterior y la que toca. */
  _advance() {
    const end = this.time - LAG;
    if (end < HALF_TAPS) return;
    const { settings } = this;
    const start = end - 1;
    if (settings.mode === 'xy') {
      this._drawXY(start, end);
      return;
    }

    const edge = this._findEdge(start, end);
    let now = start;
    // En cada vuelta pasa algo: un disparo, el fin del barrido o el de la espera
    for (;;) {
      if (this.state === 'armed') {
        const from = Math.max(now, this.armedAt);
        let fire = Infinity;
        if (edge >= from) fire = edge;
        if (settings.brightLine) {
          const quietSince = edge < from ? edge : this.lastEdge;
          const free = Math.max(from, quietSince + this.brightLine);
          if (free < fire) fire = free;
        }
        if (fire > end) break;
        this._startSweep(fire);
        now = fire;
      } else if (this.state === 'sweep') {
        this._draw(Math.min(end, this.sweepEnd));
        if (this.sweepEnd > end) break;
        now = this.sweepEnd;
        this._endSweep();
      } else {
        if (this.armedAt > end) break;
        now = this.armedAt;
        this.state = 'armed';
      }
    }
    if (edge <= end) this.lastEdge = edge;
  }

  /** Flanco de subida del Schmitt en el tramo, o Infinity. */
  _findEdge(start, end) {
    const b = this.ringT[end & MASK];
    const h = this.halfHysteresis;
    if (this.high) {
      if (b < -h) this.high = false;
      return Infinity;
    }
    if (b <= h) return Infinity;
    this.high = true;
    const a = this.ringT[start & MASK];
    if (a >= h) return end;
    if (this.settings.trigger.tv || this.samplesPerCm > 400) {
      return start + (h - a) / (b - a);
    }
    let lo = start;
    let hi = end;
    for (let i = 0; i < 10; i++) {
      const mid = (lo + hi) / 2;
      if (interpolate(this.ringT, mid) > h) hi = mid; else lo = mid;
    }
    return (lo + hi) / 2;
  }

  _startSweep(t) {
    const { settings: s, samplesPerCm } = this;
    this.state = 'sweep';
    this.sweepStart = t;
    this.sweepEnd = t + this.options.sweepCm * samplesPerCm;
    this.drawing = null;

    const dual = s.mode === 'dual';
    const first = dual && !s.chopped ? this.channel : s.mode === 'ch2' ? 2 : 1;
    // De los barridos más cortos que un fotograma, unos cuantos por canal
    if (t - this.lastDrawn[first] < this.frame / SWEEPS_PER_FRAME) return;

    // Trozo que cae dentro de la pantalla
    const at = (x) => t + (x / s.magnification + 5 - s.positionX) * samplesPerCm;
    const from = Math.max(t, at(-VISIBLE_X));
    const to = Math.min(this.sweepEnd, at(VISIBLE_X));
    if (to <= from) return;
    this.lastDrawn[first] = t;

    const perCm = samplesPerCm / s.magnification;
    const slow = perCm > BUCKETS_PER_CM;
    const ideal = Math.min(1, Math.max(1 / MAX_SUBDIVISION, perCm / POINTS_PER_CM));
    const steps = Math.max(8, Math.ceil((to - from) / ideal));
    this.drawing = {
      from, to, slow, perCm, steps,
      step: (to - from) / steps,
      next: slow ? Math.ceil(from) : 0,
      origin: t + (5 - s.positionX) * samplesPerCm // instante del centro
    };
    this.strokes[0].begin(first);
    if (dual && s.chopped) this.strokes[1].begin(2);
  }

  _endSweep() {
    this._closeStrokes();
    this.state = 'holdoff';
    this.armedAt = this.sweepEnd + this.holdoff;
    if (this.settings.mode === 'dual') this.channel = 3 - this.channel;
  }

  _closeStrokes() {
    for (const stroke of this.strokes) {
      if (!stroke.active) continue;
      if (this.drawing?.slow) this._emitBucket(stroke);
      stroke.flush(this.out, false);
      stroke.active = false;
    }
    this.drawing = null;
  }

  /** Dibuja el barrido en curso hasta el instante `until`. */
  _draw(until) {
    const d = this.drawing;
    if (!d) return;
    if (d.slow) {
      const last = Math.min(until, d.to);
      while (d.next <= last) {
        const x = (d.next - d.origin) / d.perCm;
        for (const stroke of this.strokes) {
          if (stroke.active) this._addToBucket(stroke, x, this._beam(stroke.channel, d.next, true));
        }
        d.next++;
      }
      return;
    }
    while (d.next <= d.steps) {
      const t = d.from + d.next * d.step;
      if (t > until + 1e-9) break;
      const x = (t - d.origin) / d.perCm;
      for (const stroke of this.strokes) {
        if (stroke.active) this._pushYT(stroke, x, this._beam(stroke.channel, t, false));
      }
      d.next++;
    }
  }

  /** Altura del haz para un canal, en cm. */
  _beam(channel, t, onSample) {
    const { mode, ch1, ch2, invert } = this.settings;
    let y = 0;
    if (channel === 1) {
      y = (onSample ? this.ring1[t & MASK] : interpolate(this.ring1, t)) + ch1.position;
    }
    // ADD suma también los dos desplazamientos
    if (channel === 2 || mode === 'add') {
      const y2 = onSample ? this.ring2[t & MASK] : interpolate(this.ring2, t);
      y += (invert ? -y2 : y2) + ch2.position;
    }
    return limitY(y);
  }

  /** El haz da menos luz donde corre más. */
  _pushYT(stroke, x, y) {
    let weight = 1;
    if (stroke.count > 0) {
      const i = (stroke.count - 1) * 3;
      const dx = Math.max(1e-6, Math.abs(x - stroke.points[i]));
      const dy = y - stroke.points[i + 1];
      weight = Math.max(MIN_WEIGHT, Math.sqrt(dx / Math.hypot(dx, dy)));
    }
    stroke.push(x, y, weight);
  }

  _addToBucket(stroke, x, y) {
    const bucket = Math.floor(x * BUCKETS_PER_CM);
    if (bucket !== stroke.bucket) {
      this._emitBucket(stroke);
      stroke.bucket = bucket;
      stroke.low = y;
      stroke.top = y;
      stroke.rising = true;
      stroke.hasBucket = true;
      return;
    }
    if (y < stroke.low) {
      stroke.low = y;
      stroke.rising = false;
    } else if (y > stroke.top) {
      stroke.top = y;
      stroke.rising = true;
    }
  }

  _emitBucket(stroke) {
    if (!stroke.hasBucket) return;
    const x = stroke.bucket / BUCKETS_PER_CM;
    const [a, b] = stroke.rising ? [stroke.low, stroke.top] : [stroke.top, stroke.low];
    this._pushYT(stroke, x, a);
    this._pushYT(stroke, x + 0.5 / BUCKETS_PER_CM, b);
    stroke.hasBucket = false;
  }

  /** X-Y: CH1 mueve el haz a lo ancho y CH2 a lo alto, siempre encendido. */
  _drawXY(start, end) {
    const { positionX, ch2, invert } = this.settings;
    const stroke = this.strokes[0];
    const sign = invert ? -1 : 1;
    if (!stroke.active) {
      stroke.begin(2);
      this.xyX = this.ring1[start & MASK] + positionX;
      this.xyY = limitY(sign * this.ring2[start & MASK] + ch2.position);
      stroke.push(this.xyX, this.xyY, 1);
    }
    const x1 = this.ring1[end & MASK] + positionX;
    const y1 = sign * this.ring2[end & MASK] + ch2.position;
    const distance = Math.hypot(x1 - this.xyX, y1 - this.xyY);
    if (distance < 0.004) return; // quieto: lo cubre el último vértice
    const n = Math.min(XY_MAX_POINTS, Math.max(1, Math.ceil(distance / XY_STEP_CM)));
    const weight = Math.max(MIN_WEIGHT, Math.min(1, Math.sqrt(0.05 * 48000 / sampleRate / distance)));
    for (let k = 1; k <= n; k++) {
      const t = start + k / n;
      const last = k === n;
      const x = last ? x1 : interpolate(this.ring1, t) + positionX;
      const y = last ? y1 : sign * interpolate(this.ring2, t) + ch2.position;
      stroke.push(limitY(x), limitY(y), weight);
    }
    this.xyX = x1;
    this.xyY = y1;
  }

  _flush() {
    const xy = this.settings.mode === 'xy';
    for (const stroke of this.strokes) {
      if (!stroke.active) continue;
      // El punto quieto del X-Y también se ve
      if (xy && stroke.count === 1) stroke.push(stroke.points[0], stroke.points[1], 1);
      stroke.flush(this.out, true);
    }
    const { out } = this;
    if (out.strokes.length === 0) return;
    const vertices = out.data.slice(0, out.length);
    const strokes = Int32Array.from(out.strokes);
    this.port.postMessage({ type: 'traces', vertices, strokes }, [vertices.buffer, strokes.buffer]);
    out.length = 0;
    out.strokes.length = 0;
  }
}

registerProcessor('scope-capture', ScopeCaptureProcessor);
