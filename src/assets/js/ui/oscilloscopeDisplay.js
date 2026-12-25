/**
 * El tubo del Gould OS300: un lienzo transparente sobre la retícula, que va
 * dibujada en el fondo del panel.
 *
 * Recibe los trazos ya en centímetros (worklets/scopeCapture.worklet.js): aquí
 * solo hay fósforo. Lo dibujado se apaga poco a poco (persistencia), el haz
 * lleva halo y da menos luz donde corre más; INTENSITY y FOCUS son suyos.
 *
 * Solo pide fotogramas mientras haya luz que apagar. Las líneas en reposo
 * (`still`) se pintan una vez y se quedan puestas, sin gastar nada.
 */

import { oscilloscopeConfig } from '../configs/index.js';

/** Grupos de brillo: un trazo por grupo, en vez de uno por segmento. */
const LEVELS = 5;
/** Con esto ya no queda luz que se note (5 constantes de tiempo). */
const DARK_AFTER = 5;
/** Fotogramas que el haz repasa en el régimen normal: las líneas en reposo se
 *  pintan ya con esa luz, para que no cambie al llegar la señal. */
const STILL_PASSES = 4;

export class OscilloscopeDisplay {
  /**
   * @param {Object} options
   * @param {number} options.widthCm - ancho y alto del cristal
   * @param {number} options.heightCm
   * @param {number} options.centerX - centro de la retícula desde la esquina (cm)
   * @param {number} options.centerY
   */
  constructor({ widthCm, heightCm, centerX, centerY }) {
    const { pixelsPerCm } = oscilloscopeConfig.display;
    this.scale = pixelsPerCm;
    this.originX = centerX * pixelsPerCm;
    this.originY = centerY * pixelsPerCm;
    this.canvas = document.createElement('canvas');
    this.canvas.className = 'gould-screen';
    this.canvas.width = Math.round(widthCm * pixelsPerCm);
    this.canvas.height = Math.round(heightCm * pixelsPerCm);
    this.ctx = this.canvas.getContext('2d');
    this.intensity = 1;
    this.defocus = 0;
    this._pending = [];
    this._still = null;
    this._apagado = false;
    this._raf = null;
    this._lastFrame = 0;
    this._litAt = 0;
  }

  /**
   * Mandos del tubo.
   * @param {number} intensity - 0 (apagado) a 1
   * @param {number} focus - −1 a 1; enfocado, 0
   */
  setBeam(intensity, focus) {
    this.intensity = intensity;
    this.defocus = Math.abs(focus);
    if (intensity === 0) this._clear();
    if (this._still) this._drawStill();
  }

  /** Con el Synthi apagado, el tubo está negro; al encenderlo vuelven las líneas en reposo que hubiera. */
  setPower(encendido) {
    if (this._apagado === !encendido) return;
    this._apagado = !encendido;
    if (this._apagado) this._clear();
    else if (this._still) this._drawStill();
    this.markChanged();
  }

  /**
   * @param {{vertices: Float32Array, strokes: Int32Array}} traces
   * @param {boolean} [still] - líneas en reposo: se quedan como están
   */
  show(traces, still = false) {
    if (still) {
      this._stop();
      this._pending.length = 0;
      this._still = traces;
      this._drawStill();
      this.markChanged();
      return;
    }
    if (this.intensity === 0 || this._apagado) return;
    if (this._still) {
      this._still = null;
      this._litAt = performance.now();
      this.markChanged();
    }
    this._pending.push(traces);
    // Con la pestaña oculta no hay fotogramas y los trazos se amontonarían
    if (this._pending.length > 4) this._pending.shift();
    if (this._raf === null) {
      this._lastFrame = performance.now();
      this._raf = requestAnimationFrame((now) => this._frame(now));
    }
  }

  /**
   * Lo dibujado no se nota en el DOM. Si el mueble no puede pintar el tubo aparte
   * y lo lleva en la foto del panel (ui/instantaneasPaneles.js), con esto se
   * entera de que ya no vale: al llegar o irse la señal y al tocar un mando.
   */
  markChanged() {
    this.canvas.dataset.drawing = Number(this.canvas.dataset.drawing || 0) + 1;
  }

  _frame(now) {
    this._raf = null;
    const { persistenceSeconds } = oscilloscopeConfig.display;
    const elapsed = Math.max(0, now - this._lastFrame) / 1000;
    this._lastFrame = now;
    this._fade(1 - Math.exp(-elapsed / persistenceSeconds));
    if (this._pending.length > 0) {
      for (const traces of this._pending) this._draw(traces);
      this._pending.length = 0;
      this._litAt = now;
    } else if (now - this._litAt > DARK_AFTER * persistenceSeconds * 1000) {
      // El borrado a medias nunca llega a cero: rematar y dejar de pedir
      this._clear();
      return;
    }
    this._drawn();
    this._raf = requestAnimationFrame((t) => this._frame(t));
  }

  /** De lejos, el tubo lo pinta el mueble: que sepa que hay otro dibujo (ui/capasVivas.js). */
  _drawn() {
    const { Event } = this.canvas.ownerDocument.defaultView;
    this.canvas.dispatchEvent(new Event('dibujado'));
  }

  _stop() {
    if (this._raf !== null) cancelAnimationFrame(this._raf);
    this._raf = null;
  }

  _clear() {
    this._stop();
    this._pending.length = 0;
    this.ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
    this._drawn();
  }

  _fade(amount) {
    const { ctx, canvas } = this;
    ctx.globalCompositeOperation = 'destination-out';
    ctx.globalAlpha = amount;
    ctx.fillStyle = '#000';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.globalCompositeOperation = 'source-over';
  }

  _drawStill() {
    if (this._apagado) return;
    this.ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
    for (let i = 0; i < STILL_PASSES; i++) this._draw(this._still);
    this._drawn();
  }

  _draw({ vertices, strokes }) {
    if (this.intensity === 0) return;
    const { ctx, scale, originX, originY } = this;
    const { color, beamCm, haloCm, defocusCm } = oscilloscopeConfig.display;
    const blur = this.defocus * defocusCm;
    const width = (beamCm + blur) * scale;
    // La misma luz repartida en más ancho
    const light = this.intensity * Math.sqrt(beamCm / (beamCm + blur));

    const paths = new Array(LEVELS).fill(null);
    for (let s = 0; s < strokes.length; s += 3) {
      const first = strokes[s + 1];
      const end = first + strokes[s + 2];
      let x = originX + vertices[3 * first] * scale;
      let y = originY - vertices[3 * first + 1] * scale;
      let level = -1;
      for (let i = first + 1; i < end; i++) {
        const nx = originX + vertices[3 * i] * scale;
        const ny = originY - vertices[3 * i + 1] * scale;
        const next = Math.min(LEVELS - 1, Math.floor(vertices[3 * i + 2] * LEVELS));
        const path = (paths[next] ??= new Path2D());
        if (next !== level) {
          path.moveTo(x, y);
          level = next;
        }
        path.lineTo(nx, ny);
        x = nx;
        y = ny;
      }
    }

    ctx.strokeStyle = color;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    paths.forEach((path, level) => {
      if (!path) return;
      const alpha = light * (level + 1) / LEVELS;
      ctx.globalAlpha = alpha * 0.12;
      ctx.lineWidth = width + haloCm * scale;
      ctx.stroke(path);
      ctx.globalAlpha = alpha;
      ctx.lineWidth = width;
      ctx.stroke(path);
    });
    ctx.globalAlpha = 1;
  }

  destroy() {
    this._clear();
    this.canvas.remove();
  }
}

export default OscilloscopeDisplay;
