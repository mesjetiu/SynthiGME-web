/**
 * El generador de tensión aleatoria del Synthi 100 de Cuenca: plano D100-21 C1, con los mandos de
 * D100-21 W1 y la salida Key por la placa de operacionales (D100-15 C1).
 *
 *   Mean, Variance ─→ par Q11/Q12 ─→ C4 ─→ unijuntura Q13 ─→ monoestable ─┬─→ Key Voltage ─→ salida 2
 *                          ↑                                              │
 *        rampa parada al azar (otro sorteo en cada disparo) ←─────────────┤
 *        otras dos rampas paradas al azar ←───────────────────────────────┘
 *              └─→ V1, V2 ─→ salidas de subida limitada ─→ salidas 0 y 1
 *
 * El par reparte su corriente en exponencial, así que Mean cambia el tempo por octavas y el azar de
 * Variance se reparte por igual en octavas: el ritmo medio no se mueve.
 *
 * Tensiones en voltios; a la matriz, en unidades de la página (1 = 4 V). Los números, con sus piezas:
 * configs/modules/randomVoltage.config.js, y resueltos aparte en design/aleatorio/circuito.mjs.
 * module_research/random_voltage/comprobacion_2026-12.md
 */

const V_UNIDAD = 4;

/** Un sorteo entre −1 y +1, todos igual de probables. */
const sorteo = () => 2 * Math.random() - 1;

/** «SLEW LIMITED BUFFER»: no salta, resbala. Sube por R45 y R44 desde +12 V y baja por R44 hacia −12 V. */
class Resbala {
  constructor({ vcc, tauSube, tauBaja }) {
    this.vcc = vcc;
    this.sube = 1 / (tauSube * sampleRate);
    this.baja = 1 / (tauBaja * sampleRate);
    this.v = 0;
  }

  pasar(meta) {
    const { v, vcc } = this;
    if (v === meta) return v;
    this.v = v < meta
      ? Math.min(meta, v + (vcc - v) * this.sube)
      : Math.max(meta, v - (vcc + v) * this.baja);
    return this.v;
  }
}

class RandomCVProcessor extends AudioWorkletProcessor {
  static get parameterDescriptors() {
    const k = 'k-rate';
    return [
      // Los mandos, en voltios de su cursor o en fracción de su giro
      { name: 'mean', defaultValue: 0, minValue: -12, maxValue: 12, automationRate: k },
      { name: 'variance', defaultValue: 0, minValue: 0, maxValue: 1, automationRate: k },
      { name: 'voltage1', defaultValue: 0, minValue: 0, maxValue: 1, automationRate: k },
      { name: 'voltage2', defaultValue: 0, minValue: 0, maxValue: 1, automationRate: k },
      { name: 'key', defaultValue: 0, minValue: -1, maxValue: 1, automationRate: 'a-rate' }
    ];
  }

  constructor({ processorOptions: { circuito: c } }) {
    super();
    this.c = c;
    this.fase = 0;               // la carga de C4, de 0 a 1
    this.azar = sorteo();        // la rampa de Variance
    this.v1 = sorteo();
    this.v2 = sorteo();
    this.sale1 = new Resbala(c.tensiones);
    this.sale2 = new Resbala(c.tensiones);
    this.pulso = 0;              // muestras que le quedan
    this.falta = 0;              // lo que le falta al pulso para llegar arriba
    this.muestras = Math.round(c.key.dura * sampleRate);
    this.eFalta = Math.exp(-1 / (c.key.tau * sampleRate));
    this.dormido = false;
    this.parado = false;
    this.port.onmessage = ({ data }) => {
      if (data.type === 'setDormant') this.dormido = !!data.dormant;
      else if (data.type === 'stop') this.parado = true;
    };
  }

  /** Lo que se carga C4 en una muestra. */
  ritmo(mean, variance) {
    const { maximo, minimo, centro, porMean, porVariance, vt } = this.c.reloj;
    const v = centro + porMean * mean + porVariance * variance * this.azar;
    return Math.max(minimo, maximo / (1 + Math.exp(-v / vt))) / sampleRate;
  }

  /** Lo que hay en la pata 26 en reposo: la de 27K a −12 V contra el mando y la entrada de IC1. */
  reposo(key) {
    const { corriente, fija, r } = this.c.key.reposo;
    return corriente / (fija + (1 - key) / (2 * r));
  }

  process(_, outputs, parameters) {
    if (this.parado) return false;
    const [uno, dos, tres] = outputs;
    if (!tres?.[0] || this.dormido) return true;
    const { tensiones, key: k } = this.c;
    const { key } = parameters;
    const mean = parameters.mean[0];
    const variance = parameters.variance[0];
    const nivel1 = parameters.voltage1[0] * tensiones.maxima;
    const nivel2 = parameters.voltage2[0] * tensiones.maxima;
    const n = uno[0].length;
    let avance = this.ritmo(mean, variance);

    for (let i = 0; i < n; i++) {
      this.fase += avance;
      if (this.fase >= 1) {
        this.fase %= 1;
        this.azar = sorteo();
        this.v1 = sorteo();
        this.v2 = sorteo();
        this.pulso = this.muestras;
        this.falta = k.falta;
        avance = this.ritmo(mean, variance);
      }
      uno[0][i] = this.sale1.pasar(this.v1 * nivel1) / V_UNIDAD;
      dos[0][i] = this.sale2.pasar(this.v2 * nivel2) / V_UNIDAD;

      const giro = key.length > 1 ? key[i] : key[0];
      let pata26;
      if (this.pulso > 0) {
        pata26 = k.alto - this.falta;
        this.falta *= this.eFalta;
        this.pulso--;
      } else {
        pata26 = this.reposo(giro);
      }
      tres[0][i] = Math.max(-k.tope, Math.min(k.tope, giro * pata26)) / V_UNIDAD;
    }
    return true;
  }
}

registerProcessor('random-cv', RandomCVProcessor);
