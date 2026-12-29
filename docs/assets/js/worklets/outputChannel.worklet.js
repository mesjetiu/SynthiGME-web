/**
 * Un canal de salida del Synthi 100 de Cuenca, entero: planos D100-08 C1 (el VCA doble, con su
 * filtro y su salida), D100-08 W1 (el cableado de fader, filtro y silencio), D100-20 C1 (el
 * panorama) y D100-13 C1 (el medidor).
 *
 *   matriz ─→ CEM 3330 ─→ IC5 ─┬─→ de vuelta a la matriz (salida 0) y al medidor
 *               ↑              └─ C10 ─→ filtro ─→ silencio ─→ IC6 ×2 ─ C14 ─┬─→ su salida (1)
 *      fader + control ─→ IC9                                               └─→ panorama (2 y 3)
 *
 * Las tensiones van en voltios. Las señales entran y vuelven a la matriz en unidades de la página
 * (1 = 4 V); las que salen a los altavoces, con el tope de IC6 (10 V) en 1.
 *
 * Los números y de dónde sale cada uno: configs/modules/outputChannel.config.js, y resueltos aparte
 * en design/salidas/circuito.mjs. module_research/output_channels/comprobacion_2026-12.md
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
 * La red del filtro (R17-R19, C11, C12 y el mando de 10K con el cursor a masa), nudo a nudo y con
 * los condensadores por trapecios. El estado son los condensadores: mover el mando no da chasquidos.
 *
 *   N ─ R17 ─ X ─ C12 ─ S        X y Y: los extremos del mando
 *   N ─ R18 ─ Y ─ R19 ─ S        Y ─ C11 ─ 0V        S ─→ IC6
 */
class Filtro {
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

  /** Lo que ve C10 en continua: los dos caminos a masa, cada uno con su trozo de mando. */
  get entrada() {
    const R = 1 / this.G;
    const x = R + this.mando * (this.posicion + 1) / 2;
    const y = R + this.mando * (1 - this.posicion) / 2;
    return x * y / (x + y);
  }

  sanear() {
    this.j1 = limpio(this.j1);
    this.j2 = limpio(this.j2);
  }
}

/** Lo que ya no se oye, a cero: un número diminuto que no acaba de apagarse cuesta mucha más CPU; y un NaN no se iría nunca. */
const limpio = (x) => (Math.abs(x) > 1e-20 && Number.isFinite(x) ? x : 0);

/** Fracción que avanza en una muestra un paso bajo de un polo. */
const paso = (tau) => 1 - Math.exp(-1 / (tau * sampleRate));

class OutputChannelProcessor extends AudioWorkletProcessor {
  static get parameterDescriptors() {
    const k = 'k-rate';     // los mandos; el control por tensión va por la entrada 1, muestra a muestra
    return [
      { name: 'fader', defaultValue: -12, minValue: -12, maxValue: 0, automationRate: k },
      { name: 'filtro', defaultValue: 0, minValue: -1, maxValue: 1, automationRate: k },
      { name: 'abierto', defaultValue: 1, minValue: 0, maxValue: 1, automationRate: k },
      { name: 'pan', defaultValue: 0, minValue: -1, maxValue: 1, automationRate: k }
    ];
  }

  constructor({ processorOptions: c }) {
    super();
    this.c = c;
    // El VCA
    this.ganancia = c.vca.ganancia;
    this.k = c.vca.dbPorVoltio * Math.LN10 / 20;
    this.aControl = paso(c.vca.tauControl);
    this.control = NaN;          // la tensión, ya filtrada; NaN: por estrenar
    this.fader = NaN;            // donde acabó el fader en el bloque anterior
    this.ic5 = new Tope(c.topes.ic5);
    // El filtro y la salida
    this.filtro = new Filtro(c.filtro);
    this.ic6 = new Tope(c.topes.ic6);
    this.c10 = 0;
    this.c14 = 0;
    this.aC14 = paso(c.salida.c14 * c.salida.carga);
    this.ponerFiltro(0);
    this.abierto = NaN;
    this.pan = NaN;
    this.izq = 0;
    this.der = 0;
    // El medidor
    const m = c.medidor;
    this.mide = false;
    this.cadaCuanto = Math.round(sampleRate * m.cada);
    this.fijador = 0;            // la tensión de C1
    this.aFijador = paso(m.c1 * m.carga);
    this.vaciarMedida();
    this.port.onmessage = (e) => {
      if (e.data?.type === 'enableMeter') this.mide = true;
      if (e.data?.type === 'stop') this.parado = true;
      if (e.data?.type === 'avisaQuieto') {
        this.turno = e.data.turno;
        this.enSilencio = 0;
      }
    };
    this.parado = false;
    this.turno = 0;              // la pregunta por contestar (utils/latido.js)
    this.enSilencio = 0;         // muestras que lleva vacío desde que se le preguntó
  }

  ponerFiltro(p) {
    this.filtro.poner(p);
    this.aC10 = paso(this.c.salida.c10 * this.filtro.entrada);
  }

  /** Ganancia de cada lado del panorama: el trozo de mando, a masa entre las dos de 10K. */
  lado(giro) {
    const { rama, mando, realimentacion } = this.c.pan;
    const r = mando * giro;
    const p = r * rama / (r + rama);
    return realimentacion * p / ((rama + p) * rama);
  }

  vaciarMedida() {
    this.cuantas = 0;
    this.sumaSenal = 0;
    this.suma = 0;
    this.suma2 = 0;
    this.pico = 0;
  }

  /** Lee lo que vuelve a la matriz, que es donde está el medidor: delante del filtro y del silencio. */
  medir(bloque, n) {
    if (!this.mide) return;
    if (bloque) {
      const umbral = this.c.medidor.diodo / V_UNIDAD;
      const a = this.aFijador;
      let { fijador, sumaSenal, suma, suma2, pico } = this;
      for (let i = 0; i < n; i++) {
        const s = bloque[i];
        suma += s;
        suma2 += s * s;
        const abs = s < 0 ? -s : s;
        if (abs > pico) pico = abs;
        // D2 no deja bajar de su umbral: C1 se carga con el pico de abajo, y la aguja ve la onda subida
        if (s + fijador < -umbral) fijador = -umbral - s;
        const v = s + fijador;
        fijador -= a * v;
        sumaSenal += v;
      }
      this.fijador = limpio(fijador);
      this.sumaSenal = sumaSenal;
      this.suma = suma;
      this.suma2 = suma2;
      this.pico = pico;
    } else {
      this.fijador = 0;
    }
    this.cuantas += n;
    if (this.cuantas < this.cadaCuanto) return;
    // Una medida rota no se cuenta: la aguja, que va suavizada, no volvería a moverse
    if (!Number.isFinite(this.suma2 + this.sumaSenal)) this.vaciarMedida();
    if (!this.cuantas) return;
    this.port.postMessage({
      type: 'meter',
      peak: this.pico,
      rms: Math.sqrt(this.suma2 / this.cuantas),
      signal: Math.max(0, this.sumaSenal / this.cuantas),
      dc: this.suma / this.cuantas
    });
    this.vaciarMedida();
  }

  process(inputs, outputs, parameters) {
    if (this.parado) return false;
    const vuelta = outputs[0][0];
    if (!vuelta) return true;
    const n = vuelta.length;
    const entrada = inputs[0]?.[0];
    const cv = inputs[1]?.[0];

    const fader = parameters.fader[0];
    const { min, max } = this.c.vca;
    if (!entrada && Math.abs(this.c10) + Math.abs(this.c14) < 1e-6) {
      // Dormido y ya vaciado: nada que hacer, salvo dejar la aguja a cero
      this.control = this.fader = NaN;
      this.medir(null, n);
      // Dos medidas enteras del medidor sin nada: la última ya ha dejado la aguja a cero
      if (this.turno && (this.enSilencio += n) >= 2 * this.cadaCuanto) {
        this.port.postMessage({ type: 'quieto', turno: this.turno });
        this.turno = 0;
      }
      return true;
    }
    this.enSilencio = 0;

    const salida = outputs[1][0];
    const izq = outputs[2][0];
    const der = outputs[3][0];

    // El filtro, girando: muestra a muestra. De bloque en bloque, el nudo S salta con cada giro y se oye
    const vaFiltro = parameters.filtro[0];
    let gira = Math.abs(vaFiltro - this.filtro.posicion) > 1e-5;
    if (gira && Number.isNaN(this.fader)) { this.ponerFiltro(vaFiltro); gira = false; }   // recién despierto: de golpe
    const dFiltro = (vaFiltro - this.filtro.posicion) / n;
    const pan = parameters.pan[0];
    let gI = this.izq;
    let gD = this.der;
    if (pan !== this.pan) {
      // A la derecha se pone a masa la rama izquierda
      this.izq = this.lado((1 - pan) / 2);
      this.der = this.lado((1 + pan) / 2);
      if (Number.isNaN(this.pan)) { gI = this.izq; gD = this.der; }
      this.pan = pan;
    }
    const dI = (this.izq - gI) / n;
    const dD = (this.der - gD) / n;
    let abierto = Number.isNaN(this.abierto) ? parameters.abierto[0] : this.abierto;
    this.abierto = parameters.abierto[0];
    const dAbierto = (this.abierto - abierto) / n;

    // El control: fader y matriz se suman en IC9, y de ahí al chip
    let vFader = Number.isNaN(this.fader) ? fader : this.fader;
    const dFader = (fader - vFader) / n;
    this.fader = fader;
    let control = this.control;
    if (Number.isNaN(control)) {
      control = Math.max(min, Math.min(max, vFader + (cv ? cv[0] * V_UNIDAD : 0)));
    }
    const { aControl, k, ganancia, ic5, ic6, filtro, aC10, aC14 } = this;
    const quieto = !cv && dFader === 0 && Math.abs(control - fader) < 1e-6;
    let g = ganancia * Math.exp(k * control);
    const aSalida = 1 / this.c.topes.ic6;
    let { c10, c14 } = this;

    for (let i = 0; i < n; i++) {
      if (!quieto) {
        vFader += dFader;
        let v = vFader + (cv ? cv[i] * V_UNIDAD : 0);
        v = v > max ? max : (v < min ? min : v);
        control += aControl * (v - control);
        g = ganancia * Math.exp(k * control);
      }
      const v5 = ic5.pasar(entrada ? entrada[i] * V_UNIDAD * g : 0);
      vuelta[i] = v5 / V_UNIDAD;

      c10 += aC10 * (v5 - c10);
      abierto += dAbierto;
      if (gira) filtro.poner(i === n - 1 ? vaFiltro : filtro.posicion + dFiltro);
      const v6 = ic6.pasar(2 * abierto * filtro.pasar(v5 - c10));
      c14 += aC14 * (v6 - c14);
      const s = (v6 - c14) * aSalida;
      salida[i] = s;
      gI += dI;
      gD += dD;
      izq[i] = s * gI;
      der[i] = s * gD;
    }

    this.control = Number.isFinite(control) ? control : NaN;
    this.c10 = limpio(c10);
    this.c14 = limpio(c14);
    ic5.sanear();
    ic6.sanear();
    filtro.sanear();
    if (gira) this.ponerFiltro(vaFiltro);
    this.medir(vuelta, n);
    return true;
  }
}

registerProcessor('output-channel', OutputChannelProcessor);
