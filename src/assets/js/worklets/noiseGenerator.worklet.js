/**
 * Un generador de ruido del Synthi 100 de Cuenca, entero: plano D100-01 C1, con los mandos de D100-01 W.
 *
 *   unión de Q2 ─→ Q3 ─ C3 ─→ A1 ×46 ─ C4 ─→ Colour ─┬─→ A2 ─→ Level ─ C7 ─→ A3 ×4,3 ─→ matriz
 *        ↑                                           │
 *        └── Q1 (FET) ←── C2 ←── D1, R9 ─────────────┘   control automático de ganancia
 *
 * El control de ganancia mide detrás de Colour: por eso el ruido oscuro y el silbante salen igual de
 * fuertes. Aquí la ganancia se aplica a la salida del filtro, que es lo mismo, porque el filtro es lineal.
 *
 * Tensiones en voltios; a la matriz, en unidades de la página (1 = 4 V). Los números, con sus piezas:
 * configs/modules/noise.config.js, y resueltos aparte en design/ruido/circuito.mjs.
 * module_research/noise/comprobacion_2026-12.md
 */

const V_UNIDAD = 4;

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
      y = x > techo ? techo : (x < -techo ? -techo : x);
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

  sanear() {
    if (!Number.isFinite(this.crudo) || !Number.isFinite(this.sale)) this.crudo = this.sale = 0;
  }
}

/**
 * La red de Colour (R6-R8, C5, C6 y el mando de 10K con el cursor a masa), nudo a nudo y con
 * los condensadores por trapecios. El estado son los condensadores: mover el mando no da chasquidos.
 *
 *   N ─ R6 ─ X ─ C5 ─ S         X y Y: los extremos del mando
 *   N ─ R7 ─ Y ─ R8 ─ S         Y ─ C6 ─ 0V          S ─→ A2
 */
class Colour {
  constructor({ resistencia, condensador, mando }) {
    this.G = 1 / resistencia;
    this.gc = 2 * condensador * sampleRate;
    this.mando = mando;
    this.j1 = 0;
    this.j2 = 0;
    this.poner(0);
  }

  /** @param {number} p - de −1 (paso bajo) a +1 (paso alto) */
  poner(p) {
    const { G, gc, mando } = this;
    const giro = (Math.max(-1, Math.min(1, p)) + 1) / 2;
    const gx = 1 / Math.max(1, mando * giro);
    const gy = 1 / Math.max(1, mando * (1 - giro));
    this.A = 1 / (G + gx + gc);
    this.B = 1 / (2 * G + gy + gc);
    const D = 1 / (gc + G - gc * gc * this.A - G * G * this.B);
    this.su = D * G * (gc * this.A + G * this.B);
    this.s1 = D * (gc * this.A - 1);
    this.s2 = D * G * this.B;
    this.posicion = p;
  }

  pasar(u) {
    const { G, gc, j1, j2 } = this;
    const S = this.su * u + this.s1 * j1 + this.s2 * j2;
    const X = this.A * (G * u + j1 + gc * S);
    const Y = this.B * (G * u + j2 + G * S);
    this.j1 = 2 * gc * (X - S) - j1;
    this.j2 = 2 * gc * Y - j2;
    return S;
  }

  /** Lo que ve C4 en continua: los dos caminos a masa, cada uno con su trozo de mando. */
  get entrada() {
    const R = 1 / this.G;
    const x = R + this.mando * (this.posicion + 1) / 2;
    const y = R + this.mando * (1 - this.posicion) / 2;
    return x * y / (x + y);
  }
}

/** Fracción que avanza en una muestra un paso bajo de un polo. */
const paso = (tau) => 1 - Math.exp(-1 / (tau * sampleRate));

/** Ruido blanco: tres sorteos por muestra, que sumados ya son casi una campana de desviación 1. */
class Union {
  constructor() {
    this.x = (Math.random() * 0x7fffffff) | 1;      // cada generador, el suyo
  }

  pasar() {
    let { x } = this;
    let suma = 0;
    for (let i = 0; i < 3; i++) {
      x ^= x << 13;
      x ^= x >>> 17;
      x ^= x << 5;
      suma += x;
    }
    this.x = x;
    return suma / 0x80000000;
  }
}

class NoiseGeneratorProcessor extends AudioWorkletProcessor {
  static get parameterDescriptors() {
    return [
      // De −1 (paso bajo) a +1 (paso alto)
      { name: 'colour', defaultValue: 0, minValue: -1, maxValue: 1, automationRate: 'k-rate' },
      // Fracción del cursor de Level
      { name: 'level', defaultValue: 0, minValue: 0, maxValue: 1, automationRate: 'a-rate' }
    ];
  }

  constructor({ processorOptions: { circuito: c } }) {
    super();
    this.c = c;
    this.union = new Union();
    this.filtro = new Colour(c.colour);
    this.tope = new Tope(c.salida.tope);
    this.aC3 = paso(c.acoplos.c3);
    this.aC7 = paso(c.acoplos.c7);
    this.aCarga = paso(c.agc.carga);
    this.aDescarga = paso(c.agc.descarga);
    this.c3 = this.c4 = this.c7 = 0;
    this.c2 = c.agc.arranque;           // lo que guarda la puerta del FET, medido antes de su ganancia
    this.ponerColour(0);
    this.dormido = false;
    this.parado = false;
    this.port.onmessage = ({ data }) => {
      if (data.type === 'setDormant') this.dormido = !!data.dormant;
      else if (data.type === 'stop') this.parado = true;
    };
  }

  ponerColour(p) {
    this.filtro.poner(p);
    this.aC4 = paso(this.c.acoplos.c4 * this.filtro.entrada);
  }

  process(_, outputs, parameters) {
    if (this.parado) return false;
    const sale = outputs[0]?.[0];
    if (!sale || this.dormido) return true;
    if (Math.abs(parameters.colour[0] - this.filtro.posicion) > 1e-5) this.ponerColour(parameters.colour[0]);

    const { union, filtro, tope, aC3, aC4, aC7, aCarga, aDescarga } = this;
    const { agc, salida } = this.c;
    const { level } = parameters;
    let { c2, c3, c4, c7 } = this;
    for (let i = 0; i < sale.length; i++) {
      const q3 = union.pasar();
      c3 += aC3 * (q3 - c3);
      const a1 = q3 - c3;
      c4 += aC4 * (a1 - c4);
      const crudo = filtro.pasar(a1 - c4);

      // D1 solo carga con los picos de un lado; C2 los suelta despacio
      c2 += crudo > c2 ? aCarga * (crudo - c2) : -aDescarga * c2;
      const cursor = crudo * agc.nivel / c2 * (level.length > 1 ? level[i] : level[0]);
      c7 += aC7 * (cursor - c7);
      sale[i] = tope.pasar((cursor - c7) * salida.ganancia) / V_UNIDAD;
    }
    Object.assign(this, { c2, c3, c4, c7 });
    return true;
  }
}

registerProcessor('noise-generator', NoiseGeneratorProcessor);
