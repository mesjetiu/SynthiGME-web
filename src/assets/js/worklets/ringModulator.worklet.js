/**
 * Un modulador de anillo del Synthi 100 de 1982 (D100-05 C1): un multiplicador, sin diodos ni transformador.
 *
 * Cada entrada pasa por su operacional y por dos condensadores en serie: lo que multiplica es lo que se
 * mueve, nunca una tensión fija. El producto se divide entre diez, pasa por el mando y sale ×4,3 con tope.
 * Los números y de dónde sale cada uno: configs/modules/ringModulator.config.js, y resueltos aparte en
 * design/anillo/circuito.mjs. module_research/ring_modulators/comprobacion_2026-12.md
 */

const V_UNIDAD = 4;

// Una pizca de continua que nadie oye: sin ella, en el silencio los condensadores bajan hasta números tan
// pequeños que el procesador los calcula muy despacio.
const PIZCA = 1e-18;

// ─── Paso de 1x a 2x y vuelta ──────────────────────────────────────────────
// Las sumas de un producto llegan al doble de agudo que las entradas. Se multiplica
// al doble de velocidad, donde caben, y se quitan antes de volver: si no, se doblan y
// suenan como notas ajenas. La misma media banda que synthiFilter.worklet.js.
const HALF_BAND_A = [0.06029739095712437, 0.4125907203610563, 0.7727156537429234];
const HALF_BAND_B = [0.21597144456092948, 0.6043586264658363, 0.9238861386532906];

/** Una rama: pasa-todos de primer orden en serie. `z` guarda x[n−1] e y[n−1]. */
function allpassChain(coefficients, z, x) {
  for (let k = 0; k < 3; k++) {
    const y = z[2 * k] + coefficients[k] * (x - z[2 * k + 1]);
    z[2 * k] = x;
    z[2 * k + 1] = y;
    x = y;
  }
  return x;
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

/** Una entrada: el tope de su operacional, los condensadores y el paso a 2x. */
class Entrada {
  constructor(c, tau) {
    this.c = c;
    this.k = 1 - Math.exp(-1 / (tau * sampleRate));
    this.carga = 0;                   // lo que llevan los dos condensadores
    this.upA = new Float64Array(6);
    this.upB = new Float64Array(6);
    this.par = 0;                     // las dos muestras de 2x
    this.impar = 0;
  }

  pasar(voltios) {
    const v = entre(voltios, -this.c.tope, this.c.tope) - this.carga;
    this.carga += v * this.k;
    const x = v * this.c.divisor;
    this.par = allpassChain(HALF_BAND_A, this.upA, x);
    this.impar = allpassChain(HALF_BAND_B, this.upB, x);
  }
}

class RingModulatorProcessor extends AudioWorkletProcessor {
  static get parameterDescriptors() {
    return [{ name: 'level', defaultValue: 0, minValue: 0, maxValue: 1, automationRate: 'a-rate' }];
  }

  constructor({ processorOptions }) {
    super();
    this.c = processorOptions.circuito;
    this.kNivel = 1 - Math.exp(-1 / (this.c.salida.tau * sampleRate));
    this._vaciar();
    this._dormant = false;
    this._stopped = false;
    this.port.onmessage = ({ data = {} }) => {
      if (data.type === 'setDormant') {
        this._dormant = !!data.dormant;
        if (this._dormant) this._vaciar();
      } else if (data.type === 'stop') {
        this._stopped = true;
      }
    };
  }

  _vaciar() {
    const { entrada, salida } = this.c;
    this.a = new Entrada(entrada, entrada.tau);
    this.b = new Entrada(entrada, entrada.tau);
    this.downA = new Float64Array(6);
    this.downB = new Float64Array(6);
    this.c7 = 0;
    this.tope = new Tope(salida.tope);
  }

  process(inputs, outputs, parameters) {
    if (this._stopped) return false;
    const sale = outputs[0]?.[0];
    if (!sale) return true;
    if (this._dormant) {
      sale.fill(0);
      return true;
    }

    const { a, b, kNivel } = this;
    const { multiplicador, salida } = this.c;
    const { escala, fuga } = multiplicador;
    const entraA = inputs[0]?.[0];
    const entraB = inputs[1]?.[0];
    const nivel = parameters.level;

    for (let i = 0; i < sale.length; i++) {
      // IC1 e IC2 invierten; las dos vueltas se anulan en el producto
      a.pasar(entraA ? PIZCA - entraA[i] * V_UNIDAD : PIZCA);
      b.pasar(entraB ? PIZCA - entraB[i] * V_UNIDAD : PIZCA);
      const par = a.par * b.par / escala + (a.par + b.par) * fuga;
      const impar = a.impar * b.impar / escala + (a.impar + b.impar) * fuga;
      const producto = (allpassChain(HALF_BAND_B, this.downB, par) + allpassChain(HALF_BAND_A, this.downA, impar)) / 2;

      const cursor = producto * (nivel.length > 1 ? nivel[i] : nivel[0]);
      const ic4 = cursor - this.c7;
      this.c7 += ic4 * kNivel;
      sale[i] = this.tope.pasar(ic4 * salida.ganancia) / V_UNIDAD;
    }

    // Una muestra rota de otro módulo no puede dejarlo mudo para siempre
    if (!Number.isFinite(this.c7 + a.carga + b.carga + this.tope.crudo)) this._vaciar();
    return true;
  }
}

registerProcessor('ring-modulator', RingModulatorProcessor);
