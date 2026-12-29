/**
 * La reverberación de muelle del Synthi 100 de 1982 (D100-16 C1).
 *
 *   entrada ─ IC1 y transistores ─┬─ ÷455 ─ IC3 (3080, directa) ──────────┐
 *             (×0,68, invierte)   └─ C3 ─ muelles ─ IC5 (3080) ─ IC6 ─────┴─ IC7 (39K) ─ mando ─ IC8 (×4,3)
 *
 * El mando y la matriz se suman en IC2, y esa tensión abre un 3080 y cierra el otro.
 * Los números del circuito y los de los muelles (que no están en el plano):
 * configs/modules/reverberation.config.js, y resueltos aparte en design/reverb/circuito.mjs.
 * module_research/spring_reverb/comprobacion_2026-12.md
 */

const V_UNIDAD = 4;

// Una pizca de continua que nadie oye. Sin ella, en el silencio la cola baja hasta números tan pequeños
// que el procesador los calcula muy despacio: medio núcleo entero para no sonar.
const PIZCA = 1e-18;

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

/** Paso bajo de Butterworth de 8 polos: quita lo que no cabe en los muelles, a la ida y a la vuelta. */
class PasoBajo8 {
  constructor(hz) {
    this.f = [];
    const k = Math.tan(Math.PI * hz / sampleRate);
    for (let n = 0; n < 4; n++) {
      const q = 1 / (2 * Math.cos(Math.PI * (2 * n + 1) / 16));
      const norma = 1 / (1 + k / q + k * k);
      this.f.push({ b: k * k * norma, a1: 2 * (k * k - 1) * norma, a2: (1 - k / q + k * k) * norma, z1: 0, z2: 0 });
    }
  }

  pasar(x) {
    for (let n = 0; n < 4; n++) {
      const f = this.f[n];
      const y = f.b * x + f.z1;
      f.z1 = 2 * f.b * x - f.a1 * y + f.z2;
      f.z2 = f.b * x - f.a2 * y;
      x = y;
    }
    return x;
  }
}

/** Un viaje de punta a punta del muelle: un retardo y una fila de pasa-todos, que atrasa más lo agudo. */
class Viaje {
  constructor(muestras, celdas, a) {
    this.linea = new Float64Array(Math.max(1, Math.round(muestras)));
    this.n = 0;
    this.z = new Float64Array(celdas);
    this.a = a;
  }

  pasar(x) {
    const { linea, z, a } = this;
    let v = linea[this.n];
    linea[this.n] = x;
    if (++this.n === linea.length) this.n = 0;
    for (let k = 0; k < z.length; k++) {
      const y = a * v + z[k];
      z[k] = v - a * y;
      v = y;
    }
    return v;
  }
}

/** Un muelle: la onda va, se oye al llegar, vuelve perdiendo un poco, y otra vez. */
class Muelle {
  constructor(m, segundos, fs, latencia) {
    const { celdas, coeficiente } = m.dispersion;
    const enCero = celdas * (1 - coeficiente) / (1 + coeficiente);  // lo que ya atrasan los pasa-todos a lo grave
    const viaje = segundos * fs - enCero;
    this.ida = new Viaje(viaje - latencia * fs, celdas, coeficiente);
    this.vuelta = new Viaje(viaje + latencia * fs, celdas, coeficiente);
    this.pierde = Math.pow(10, -3 * 2 * segundos / m.caida);
    this.kAgudos = 1 - Math.exp(-2 * Math.PI * m.agudos / fs);
    this.agudos = 0;
    this.llega = 0;
  }

  pasar(x) {
    const lejos = this.ida.pasar(x - this.llega);
    this.agudos += this.kAgudos * (this.vuelta.pasar(lejos) - this.agudos);
    this.llega = this.agudos * this.pierde;
    return lejos;
  }
}

class SpringReverbProcessor extends AudioWorkletProcessor {
  static get parameterDescriptors() {
    return [
      { name: 'mixControl', defaultValue: 0, minValue: -8, maxValue: 8, automationRate: 'a-rate' },
      { name: 'level', defaultValue: 0, minValue: 0, maxValue: 1, automationRate: 'a-rate' }
    ];
  }

  constructor({ processorOptions }) {
    super();
    const c = this.c = processorOptions.circuito;
    const polo = (tau) => 1 - Math.exp(-1 / (tau * sampleRate));
    this.kC3 = polo(c.excitacion.tau);
    this.kC8 = polo(c.suma.tau);
    this.kC12 = polo(c.salida.tau);
    this._vaciar();
    this._dormant = false;
    this._stopped = false;
    this.port.onmessage = ({ data = {} }) => {
      if (data.type === 'setDormant') {
        this._dormant = !!data.dormant;
        if (this._dormant) this._vaciar();   // si no, la cola se queda congelada y suena al despertar
      } else if (data.type === 'stop') {
        this._stopped = true;
      }
    };
  }

  _vaciar() {
    const { muelles, excitacion, salida } = this.c;
    // Los muelles no llevan nada por encima de unos 5 kHz: se calculan a la cuarta parte
    this.cada = Math.max(1, Math.round(sampleRate / 12000));
    const fs = sampleRate / this.cada;
    this.baja = new PasoBajo8(muelles.corte);
    this.sube = new PasoBajo8(muelles.corte);
    const latencia = 2 * 5.126 / (2 * Math.PI * muelles.corte);     // la de los dos filtros
    this.muelles = muelles.viajes.map((s) => new Muelle(muelles, s, fs, latencia));
    this.fase = 0;
    this.c3 = 0;
    this.c8 = 0;
    this.c12 = 0;
    this.excita = new Tope(excitacion.tope);
    this.tope = new Tope(salida.tope);
  }

  /** Las corrientes de los dos 3080 para los voltios que suman el mando y la matriz. */
  _mezclar(voltios) {
    const { suma, directa, muelle, corrienteMaxima, emisor } = this.c.mezcla;
    const ic2 = entre(-voltios, -suma.bajo, suma.alto);
    const ic4 = entre(-ic2 * suma.inversor, -suma.bajo, suma.alto);
    this.iDirecta = entre((ic2 - emisor) / directa.resistencia + directa.reposo, 0, corrienteMaxima);
    this.iMuelle = entre((ic4 - emisor) / muelle.resistencia + muelle.reposo, 0, corrienteMaxima);
  }

  process(inputs, outputs, parameters) {
    if (this._stopped) return false;
    const sale = outputs[0]?.[0];
    if (!sale) return true;
    if (this._dormant) {
      sale.fill(0);
      return true;
    }

    const { excitacion, muelles, ota, suma, salida } = this.c;
    const { mixControl: mezcla, level: nivel } = parameters;
    const { kC3, kC8, kC12, cada } = this;
    const entra = inputs[0]?.[0];
    this._mezclar(mezcla[0] * V_UNIDAD);

    for (let i = 0; i < sale.length; i++) {
      if (i > 0 && mezcla.length > 1 && mezcla[i] !== mezcla[i - 1]) this._mezclar(mezcla[i] * V_UNIDAD);

      // IC1 y los transistores, y de ahí a los dos caminos
      const v1 = this.excita.pasar(entra ? -entra[i] * V_UNIDAD * excitacion.ganancia : 0) + PIZCA;
      const empuja = v1 - this.c3;
      this.c3 += empuja * kC3;

      const cabe = this.baja.pasar(empuja + PIZCA);
      let vibra = 0;
      if (this.fase === 0) {
        for (const m of this.muelles) vibra += m.pasar(cabe);
        vibra *= cada;
      }
      if (++this.fase === cada) this.fase = 0;
      const muelle = this.sube.pasar(vibra) * muelles.ganancia;

      // Los dos 3080 dan corriente, y se suman en IC7. La directa entra por la patilla que invierte
      const corriente = this.iMuelle * Math.tanh(muelle / ota.divisor / ota.dosVt)
        - this.iDirecta * Math.tanh(v1 / ota.divisor / ota.dosVt);
      this.c8 += (entre(-corriente * suma.resistencia, -salida.tope, salida.tope) - this.c8) * kC8;

      const cursor = this.c8 * (nivel.length > 1 ? nivel[i] : nivel[0]);
      const ic8 = cursor - this.c12;
      this.c12 += ic8 * kC12;
      sale[i] = this.tope.pasar(ic8 * salida.ganancia) / V_UNIDAD;
    }

    // Una muestra rota de otro módulo no puede dejarla muda para siempre
    if (!Number.isFinite(this.c12 + this.c3 + this.muelles[0].agudos + this.muelles[1].agudos)) this._vaciar();
    return true;
  }
}

registerProcessor('spring-reverb', SpringReverbProcessor);
