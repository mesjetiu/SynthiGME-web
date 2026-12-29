/**
 * El convertidor de altura a tensión del Synthi 100 de Cuenca: plano D100-25 C1, con su mando (D100-25 W1).
 *
 *   entrada ─→ A2, logaritmo ─┬─→ filtro en escalera ─→ un disparo por ciclo ─→ rampa logarítmica
 *                             │      ↑          │                                      │
 *                             │      └─ lazo ←──┘                                 A10, 32 Hz
 *                             └─→ A3 ─→ Schmitt: ¿hay señal? ──── deja pasar o retiene ─┤
 *                                                                        40 Hz ─→ Pitch Spread ─→ matriz
 *
 * El lazo mueve el corte del filtro hasta que lo que sale tiene siempre la misma fuerza: así persigue la nota más
 * grave y se quita de encima los armónicos. Cada ciclo devuelve C20 a su sitio, y de ahí cae con el logaritmo del
 * tiempo: su media es el logaritmo de la frecuencia.
 *
 * Tensiones en voltios; a la matriz, en unidades de la página (1 = 4 V). Los números, con sus piezas:
 * configs/modules/pitchToVoltageConverter.config.js, y resueltos aparte en design/altura-tension/circuito.mjs.
 * module_research/pitch_to_voltage_converter/comprobacion_2026-12.md
 */

const V_UNIDAD = 4;
/** Pasos del filtro por muestra */
const PASOS = 4;

/** Fracción que avanza en una muestra un paso bajo de un polo. */
const paso = (tau, fs = sampleRate) => 1 - Math.exp(-1 / (tau * fs));

/** La curva de un par de transistores, a menos de un 2 % de la tangente hiperbólica. */
const par = (x) => {
  if (x > 3) return 1;
  if (x < -3) return -1;
  const x2 = x * x;
  return x * (27 + x2) / (27 + 9 * x2);
};

const real = new Float32Array(1);
const bits = new Int32Array(real.buffer);
/** Logaritmo natural a menos de una milésima, sacado del exponente: el del filtro va cuatro veces por muestra. */
const ln = (x) => {
  real[0] = x;
  const b = bits[0];
  bits[0] = (b & 0x7fffff) | 0x3f800000;           // entre 1 y 2
  const m = real[0];
  return ((b >> 23) - 127) * 0.6931472 - 1.7417939 + (2.8212026 + (-1.4699568 + (0.44717955 - 0.056570851 * m) * m) * m) * m;
};

/** Dos polos (Sallen-Key), en topología que conserva el estado. */
class DosPolos {
  constructor({ w, q }) {
    this.g = Math.tan(Math.min(1.5, w / (2 * sampleRate)));
    this.r = 1 / q;
    this.d = 1 / (1 + this.g * (this.g + this.r));
    this.a = 0;
    this.b = 0;
  }

  pasar(x) {
    const banda = (this.a + this.g * (x - this.b)) * this.d;
    const baja = this.b + this.g * banda;
    this.a = 2 * banda - this.a;
    this.b = 2 * baja - this.b;
    return baja;
  }
}

class PitchToVoltageConverterProcessor extends AudioWorkletProcessor {
  static get parameterDescriptors() {
    // Fracción del cursor de Pitch Spread
    return [{ name: 'spread', defaultValue: 1, minValue: 0, maxValue: 1, automationRate: 'a-rate' }];
  }

  constructor({ processorOptions: { circuito: c } }) {
    super();
    this.c = c;
    const { diodo, entrada, filtro, lazo } = c;
    this.nvt = diodo.n * diodo.vt;

    this.aC1 = paso(entrada.acoplo);
    this.aC3 = paso(entrada.tauC3);
    this.aC4 = paso(entrada.tauC4);
    // Lo que ha de dar el rectificador para que A3 salga de 0: PR1, ajustado «sin señal»
    this.cero = entrada.ganancia * this.log(entrada.minima / entrada.r);

    this.h = 1 / (sampleRate * PASOS);
    this.aC12 = paso(filtro.tauMedia, sampleRate * PASOS);
    this.aC13 = paso(filtro.acoplo, sampleRate * PASOS);
    this.aC17 = paso(lazo.r * lazo.c17);
    this.aC16 = paso(c.tauC16);
    this.vaciar();
    this.aC22 = paso(c.tauSalida);
    this.c22 = this.c23 = 0;      // lo que se retiene: 0 V, 320 Hz

    this.dormido = false;
    this.parado = false;
    this.port.onmessage = ({ data }) => {
      if (data.type === 'setDormant') this.dormido = !!data.dormant;
      else if (data.type === 'stop') this.parado = true;
    };
  }

  /** Como recién encendido, menos la nota que se retiene. */
  vaciar() {
    const { lazo, rampa, a10 } = this.c;
    this.c1 = this.c3 = this.c4 = 0;
    this.hay = false;
    this.d1 = this.d2 = this.d3 = this.d4 = 0;
    this.media = 0;
    this.c13 = 0;
    this.sale = 0;
    this.salePasado = 0;          // lo mismo, detrás de C13
    this.antes = 0;               // la muestra anterior de la entrada
    this.c17 = this.c18 = lazo.arranque;
    this.t = rampa.larga;         // lo que hace del último disparo
    this.integral = this.area(this.t);
    this.a10 = new DosPolos(a10);
    this.c16 = 0;
  }

  /** Lo que cae en un diodo por el que pasan `i` amperios. */
  log(i) {
    return this.nvt * Math.log(1 + i / this.c.diodo.is);
  }

  /** Integral de la rampa logarítmica desde el disparo. Su media en un ciclo es log2(f / 320). */
  area(t) {
    return t > 0 ? -t * Math.log2(this.c.rampa.referencia * t) : 0;
  }

  /** Lo que cae la media de la rampa en un trozo de muestra. */
  correr(dt) {
    const { larga } = this.c.rampa;
    const t = this.t + dt;
    if (t >= larga) {
      // Nadie dispara: se queda abajo
      this.t = larga;
      return dt * this.area(larga) / larga;
    }
    const antes = this.integral;
    this.t = t;
    this.integral = this.area(t);
    return this.integral - antes;
  }

  process(inputs, outputs, parameters) {
    if (this.parado) return false;
    const sale = outputs[0]?.[0];
    if (!sale || this.dormido) return true;
    const entra = inputs[0]?.[0];
    const { spread } = parameters;
    if (!this.hay && this.c4 < 1e-4 && (!entra || entra.every((v) => v === 0))) {
      for (let i = 0; i < sale.length; i++) sale[i] = this.c23 * (spread.length > 1 ? spread[i] : spread[0]) / V_UNIDAD;
      return true;
    }
    const { c, nvt, h } = this;
    const { entrada, filtro, lazo, diodo } = c;
    const { vt } = diodo;
    const T = 1 / sampleRate;

    for (let i = 0; i < sale.length; i++) {
      // ── C1, A2 y A3: el logaritmo de la señal, y lo fuerte que es ──
      // Mil voltios no los hay en la máquina: es para que un número disparatado no tarde medio minuto en irse de C1
      const x = entra ? Math.max(-1000, Math.min(1000, entra[i] * V_UNIDAD)) : 0;
      this.c1 += this.aC1 * (x - this.c1);
      const ahora = (x - this.c1) / entrada.r;                    // la corriente por R6
      this.c3 += this.aC3 * (this.log(Math.abs(ahora)) - this.c3);
      this.c4 += this.aC4 * (this.c3 - this.c4);
      const a3 = entrada.ganancia * this.c4 - this.cero;
      if (a3 > entrada.schmitt) this.hay = true;
      else if (a3 < -entrada.schmitt) this.hay = false;

      // ── El filtro: la corriente de la escalera la decide el lazo ──
      const corriente = filtro.maxima / (1 + Math.exp(this.c18 * filtro.divisor / vt)) + filtro.minima;
      const g = Math.min(0.3, h * corriente / (4 * nvt * filtro.c));
      let disparo = -1;                                            // en qué punto de la muestra cruza hacia arriba
      for (let k = 0; k < PASOS; k++) {
        const j = this.antes + (ahora - this.antes) * (k + 1) / PASOS;
        const m = Math.abs(j);
        const v1 = nvt * ln(1 + m / diodo.is);
        const a2 = v1 + nvt * ln(1 + (m + v1 / entrada.carga) / diodo.is);     // D1 o D4, y D2 o D3
        const bases = filtro.entra * (j < 0 ? -a2 : a2) - this.media - (this.sale - this.media) * filtro.vuelta;
        const { d1, d2, d3, d4 } = this;
        this.d1 = d1 + g * (d2 - d1 - d1 / 3);                     // tres diodos por encima
        this.d2 = d2 + g * (d3 - 2 * d2 + d1);
        this.d3 = d3 + g * (d4 - 2 * d3 + d2);
        this.d4 = d4 + g * (d3 - d4 - 2 * nvt * par(bases / (2 * vt)));
        this.sale = -filtro.amplitud * par(this.d1 / (2 * vt));
        this.media += this.aC12 * (this.sale - this.media);
        const era = this.salePasado;
        this.c13 += this.aC13 * (this.sale - this.c13);
        const es = this.sale - this.c13;
        if (era < 0 && es >= 0) disparo = (k + es / (era - es) + 1) / PASOS;
        this.salePasado = es;
      }
      this.antes = ahora;

      // ── El lazo: A7, Q5 (abierto si no hay señal), C17 y C18 con sus dos diodos ──
      if (this.hay) {
        const a7 = lazo.ganancia * this.log(Math.abs(this.salePasado) / lazo.rEntra) - lazo.ajuste;
        this.c17 += this.aC17 * (Math.max(-lazo.tope, Math.min(lazo.tope, a7)) - this.c17);
        const dif = this.c17 - this.c18;
        const pasa = diodo.is * (Math.exp(Math.min(30, Math.abs(dif) / nvt)) - 1) * T / lazo.c18;
        this.c18 += Math.sign(dif) * Math.min(Math.abs(dif) / 2, pasa);
      }

      // ── La rampa logarítmica, promediada en la muestra ──
      let rampa;
      if (disparo >= 0) {
        rampa = this.correr(disparo * T);
        this.t = this.integral = 0;
        rampa += this.correr((1 - disparo) * T);
      } else {
        rampa = this.correr(T);
      }
      this.c16 += this.aC16 * (this.a10.pasar(rampa * sampleRate * c.voltiosPorOctava) - this.c16);

      // ── Q10: sin señal, C22 y C23 guardan la última nota ──
      if (this.hay) {
        this.c22 += this.aC22 * (this.c16 - this.c22);
        this.c23 += this.aC22 * (this.c22 - this.c23);
      }
      sale[i] = this.c23 * (spread.length > 1 ? spread[i] : spread[0]) / V_UNIDAD;
    }
    // Una muestra rota de otro módulo no puede dejarlo sordo para siempre
    if (!Number.isFinite(this.c1 + this.c4 + this.antes + this.d1 + this.d4 + this.sale + this.c13 + this.c18 + this.c16)) this.vaciar();
    return true;
  }
}

registerProcessor('pitch-to-voltage-converter', PitchToVoltageConverterProcessor);
