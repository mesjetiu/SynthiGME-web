/**
 * El sonido que pasa por cada clavija: su piloto luce más o menos según el nivel. Solo se mide lo que tiene clavija, con el
 * Synthi encendido y la página a la vista, y diez veces por segundo: es una luz, no un voltímetro.
 *
 * De lo que sale se mide el enchufe del Synthi; de lo que entra, los canales de la tarjeta (o las tomas) que le llegan.
 */

import { isEncendido } from '../utils/corriente.js';
import { cruceDe, tablaDe } from './enchufes.js';

const CADA_MS = 100;
/** Muestras que se miran cada vez: unos 40 ms. */
const VENTANA = 2048;
/** De un escalón de luz al siguiente, dB por debajo del tope de la tarjeta. */
export const ESCALONES = [-60, -36, -20, -8];

/** De un pico (1 es el tope) a la luz, de 0 a 4. */
export function luzDeUnPico(pico) {
  const db = 20 * Math.log10(pico);
  return ESCALONES.filter(e => db >= e).length;
}

export class Niveles {
  /**
   * @param {Object} o
   * @param {Object} o.app el Synthi: su motor y sus entradas
   * @param {import('./conexiones.js').Conexiones} o.conexiones
   * @param {() => Object[]} o.puestos los enchufes con clavija
   * @param {(enchufe: Object, luz: number) => void} o.alCambiar
   */
  constructor({ app, conexiones, puestos, alCambiar }) {
    Object.assign(this, { app, conexiones, puestos, alCambiar });
    /** Por lo que se mide (un nodo y su salida), su medidor */
    this._medidores = new Map();
    this._luces = new Map();
    this._muestras = new Float32Array(VENTANA);
    this._reloj = null;
    const mirar = () => this.actualizar();
    document.addEventListener('synth:encendidoChange', mirar);
    document.addEventListener('visibilitychange', mirar);
    conexiones.escuchar(mirar);
    mirar();
  }

  actualizar() {
    const toca = isEncendido() && !document.hidden && this.puestos().length > 0;
    if (toca && !this._reloj) this._reloj = setInterval(() => this.medir(), CADA_MS);
    if (toca || !this._reloj) return;
    clearInterval(this._reloj);
    this._reloj = null;
    this._soltar(new Set());
    for (const [enchufe] of this._luces) this._poner(enchufe, 0);
  }

  /** Los nodos por los que pasa lo de un enchufe: [nodo, salida]. */
  _fuentes(enchufe) {
    const { engine } = this.app;
    const { clase, indice } = enchufe;
    if (clase === 'pan') {
      const grupo = engine.stereoBuses?.[indice < 2 ? 'A' : 'B'];
      return [[indice % 2 ? grupo?.outputR : grupo?.outputL, 0]];
    }
    if (clase === 'out') return [[engine.outputBuses?.[indice]?.outputNode, 0]];
    if (clase === 'send') return [[engine.getTreatmentSendOutputNode?.(indice), 0]];
    const { multi, modal } = this.conexiones;
    const reparto = multi ? this.app._multichannelInputSplitter : this.app._systemAudioSplitter;
    const tabla = modal[tablaDe(enchufe, multi)];
    return tabla.flatMap((_, canal) => {
      const [f, c] = cruceDe(enchufe, canal);
      return tabla[f][c] ? [[reparto, canal]] : [];
    });
  }

  medir() {
    const usados = new Set();
    for (const enchufe of this.puestos()) {
      let pico = 0;
      for (const [nodo, salida] of this._fuentes(enchufe)) {
        if (!nodo) continue;
        const medidor = this._medidor(nodo, salida);
        if (usados.has(medidor)) { pico = Math.max(pico, medidor.pico); continue; }
        usados.add(medidor);
        medidor.pico = this._picoDe(medidor.nodo);
        pico = Math.max(pico, medidor.pico);
      }
      const antes = this._luces.get(enchufe) ?? 0;
      // Se apaga poco a poco: un golpe seco también se ve
      this._poner(enchufe, Math.max(luzDeUnPico(pico), antes - 1));
    }
    for (const [enchufe, luz] of this._luces) if (luz && !this.puestos().includes(enchufe)) this._poner(enchufe, 0);
    this._soltar(usados);
  }

  _medidor(fuente, salida) {
    let suyos = this._medidores.get(fuente);
    if (!suyos) this._medidores.set(fuente, suyos = new Map());
    if (!suyos.has(salida)) {
      const nodo = this.app.engine.audioCtx.createAnalyser();
      nodo.fftSize = VENTANA;
      fuente.connect(nodo, salida);
      suyos.set(salida, { nodo, pico: 0 });
    }
    return suyos.get(salida);
  }

  _picoDe(analizador) {
    analizador.getFloatTimeDomainData(this._muestras);
    let pico = 0;
    for (const v of this._muestras) {
      const a = v < 0 ? -v : v;
      if (a > pico) pico = a;
    }
    return pico;
  }

  /** Lo que ya no se mira, fuera. */
  _soltar(usados) {
    for (const [fuente, suyos] of this._medidores) {
      for (const [salida, medidor] of suyos) {
        if (usados.has(medidor)) continue;
        // El nodo de antes puede no estar ya conectado: se ha rehecho la salida
        try { fuente.disconnect(medidor.nodo, salida); } catch { /* ya estaba suelto */ }
        suyos.delete(salida);
      }
      if (!suyos.size) this._medidores.delete(fuente);
    }
  }

  _poner(enchufe, luz) {
    if ((this._luces.get(enchufe) ?? 0) === luz) return;
    this._luces.set(enchufe, luz);
    this.alCambiar(enchufe, luz);
  }
}
