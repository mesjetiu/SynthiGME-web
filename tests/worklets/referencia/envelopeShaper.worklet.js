// CONGELADO: el worklet tal como era el 27-dic-2026, antes de que gastara menos. No se toca ni se usa en el Synthi:
// es la vara de tests/worklets/suenaIgual.test.js. Si algún día se cambia el SONIDO a propósito, se copia aquí el nuevo.
/**
 * Un formador de envolvente del Synthi 100 de Cuenca, entero: planos D100-17 C1 (el generador,
 * con un CEM 3310) y D100-08 C1 y W1/2 (su VCA, la misma placa que la de los canales de salida).
 *
 *   panel 5 ─ C1 ─ rectificador ─┐
 *   panel 6 ─────────────────────┴→ IC3 ─→ línea ─→ biestable del Delay ─→ biestable de puerta ─┬─→ piloto
 *                                    selector ┘                      botón GATE ────────────────┤
 *                                                                                               ↓
 *   Attack, Decay, Sustain, Release (mando + panel 6) ───────────────────────────────→ CEM 3310 ─→ IC17
 *                                                          Envelope Level ─→ panel 6 ←──────────┤
 *   señal ─→ CEM 3330 ─→ IC5 ─→ Signal Level ─→ IC6 ×2 ─→ panel 5                               │
 *                ↑──────────────────────────────────────────────────────────────────────────────┘
 *
 * Entradas (mono): 0 señal, 1 disparo de señal, 2 puerta de control, 3 Delay, 4 Attack, 5 Decay,
 * 6 Sustain, 7 Release. Salidas: 0 envolvente, 1 señal. En unidades de la página (1 = 4 V); por
 * dentro, voltios.
 *
 * Los números y de dónde sale cada uno: configs/modules/envelopeShaper.config.js, y resueltos
 * aparte en design/envolventes/circuito.mjs. module_research/envelope_shapers/comprobacion_2026-12.md
 */

const V_UNIDAD = 4;

const [GATED_FR, FREE_RUN, GATED, TRIGGERED] = [0, 1, 2, 3];   // y 4, HOLD

/** Lo que dura como poco una pulsación del botón: pulsar y soltar pueden llegar juntos entre dos bloques. */
const PULSACION_MINIMA = 256;
/** Cada cuántas muestras se mira si hay que avisar del piloto. */
const CADA_AVISO = 1024;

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

/** Fracción que avanza en una muestra un paso bajo de un polo. */
const paso = (tau) => 1 - Math.exp(-1 / (tau * sampleRate));

const entre = (x, min, max) => (x < min ? min : (x > max ? max : x));

/** Lo que llega por una entrada; o nada, si es silencio: una toma de la matriz sin pin llega así, a ceros. */
const conAlgo = (x) => {
  if (x) for (let i = 0; i < x.length; i++) if (x[i] !== 0) return x;
  return null;
};

class EnvelopeShaperProcessor extends AudioWorkletProcessor {
  constructor({ processorOptions }) {
    super();
    const { circuito: c, logBase, ramps } = processorOptions;
    this.c = c;
    this.logBase = logBase;

    // Los mandos, en voltios de su cursor, y los niveles
    this.modo = GATED;
    this.vDelay = -c.vcc;
    this.vAttack = 0;
    this.vDecay = 0;
    this.vSustain = 0;
    this.vRelease = 0;
    this.nivelEnv = 0;           // −1 a +1
    this.nivelSenal = 0;         // 0 a 1, con su curva
    this.nivelEnvYa = NaN;       // lo que se aplica, suavizado; NaN: por estrenar
    this.nivelSenalYa = NaN;
    this.aNivelEnv = paso(ramps.envelope);
    this.aNivelSenal = paso(ramps.level);

    // El detector de puerta
    this.aAcoplo = paso(c.puerta.tauAcoplo);
    this.aCarga = paso(c.puerta.tauCarga);
    this.aDescarga = paso(c.puerta.tauDescarga);
    this.c1 = 0;
    this.c2 = 0;
    this.externa = false;        // la salida de IC3

    // Los biestables y la lógica del selector
    this.enDelay = false;
    this.q = false;
    this.lineaAntes = false;
    this.bajoAntes = false;      // IC18, tras su conmutador
    this.boton = false;
    this.botonMinimo = 0;
    this.nudo = false;           // la puerta que ve el chip; de ahí cuelga el piloto
    this.integrador = c.delay.reposo;
    this.umbralDelay = 0;

    // El chip: su condensador, y si está subiendo
    this.v = 0;
    this.subiendo = false;
    this.meta = 0;               // el sustain, en voltios del condensador
    this.v18 = 0;                // el umbral de IC18, en lo mismo
    this.v19 = c.salida.reposo / c.salida.ganancia;
    // Lo que avanza en una muestra cada fase, en constantes de tiempo; y la tensión de la que salió
    this.fases = [{ v: NaN, x: 0, e: 1 }, { v: NaN, x: 0, e: 1 }, { v: NaN, x: 0, e: 1 }];

    // El VCA
    this.k = c.vca.dbPorVoltio * Math.LN10 / 20;
    this.aControl = paso(c.vca.tauControl);
    this.control = 0;
    this.gDe = NaN;              // el control del que salió `g`
    this.g = 0;
    this.ic5 = new Tope(c.vca.ic5);
    this.ic6 = new Tope(c.vca.ic6);

    // El piloto
    this.piloto = false;
    this.encendidoAlgo = false;
    this.sinAvisar = 0;

    this.parado = false;
    this.quieta = false;         // en reposo y sin nada enchufado: el bloque que viene sería igual que este
    this.turno = 0;              // la pregunta por contestar (utils/latido.js)
    this.port.onmessage = (e) => {
      if (e.data.type === 'avisaQuieto') this.turno = e.data.turno;
      else this.mensaje(e.data);
    };
  }

  mensaje({ type, value }) {
    this.quieta = false;
    const { vcc, delay } = this.c;
    const dial = () => entre(value, 0, 10) / 10;
    switch (type) {
      case 'setMode':
        if (value === this.modo) break;
        this.modo = value;
        // Entre dos posiciones el selector no toca nada: la línea cae y vuelve a subir
        this.lineaAntes = false;
        this.bajoAntes = false;
        break;
      case 'setDelay': this.vDelay = -vcc + delay.mando * dial(); break;
      case 'setAttack': this.vAttack = vcc * dial(); break;
      case 'setDecay': this.vDecay = vcc * dial(); break;
      case 'setSustain': this.vSustain = vcc * dial(); break;
      case 'setRelease': this.vRelease = vcc * dial(); break;
      case 'setEnvelopeLevel': this.nivelEnv = entre(value, -5, 5) / 5; break;
      case 'setSignalLevel':
        this.nivelSenal = (Math.pow(this.logBase, dial()) - 1) / (this.logBase - 1);
        break;
      case 'gate':
        if (value && !this.boton) {
          if (!this.q) this.nudo = false;       // cada pulsación es un flanco nuevo
          this.botonMinimo = PULSACION_MINIMA;
        }
        this.boton = !!value;
        break;
      case 'stop': this.parado = true; break;
    }
  }

  // ─────────────────────────────────────────────────────────────────────────
  // LA PUERTA Y EL SELECTOR
  // ─────────────────────────────────────────────────────────────────────────

  /** IC1 a IC3: la señal del panel 5, rectificada y alisada, más la tensión del panel 6. */
  detectar(alterna, continua) {
    const p = this.c.puerta;
    this.c1 += this.aAcoplo * (alterna - this.c1);
    const rectificada = this.c1 - alterna;       // IC1 da la mitad de abajo, del derecho
    this.c2 += rectificada > this.c2
      ? this.aCarga * (rectificada - this.c2)
      : this.aDescarga * ((this.externa ? p.fondoAbierta : p.fondoCerrada) - this.c2);
    if (this.c2 < 0) this.c2 = 0;
    this.externa = continua + p.pesoAlterna * this.c2 > (this.externa ? p.cierra : p.abre);
  }

  /** Los dos biestables y los detectores automáticos, tal como los une el selector. */
  logica() {
    const { modo } = this;
    const enReposo = this.v <= this.v19;
    const linea = modo === FREE_RUN ? enReposo
      : (modo === GATED_FR ? enReposo && this.externa : this.externa);

    if (linea && !this.lineaAntes && this.integrador > this.umbralDelay) this.enDelay = true;
    this.lineaAntes = linea;
    if (modo === GATED && !linea) this.q = false;

    // Los modos que se cierran solos: al bajar hasta cerca del sustain, IC18 suelta la puerta
    const bajo = modo <= TRIGGERED && modo !== GATED && this.v <= this.v18;
    if (bajo && !this.bajoAntes) this.q = false;
    this.bajoAntes = bajo;

    const nudo = this.q || this.boton || this.botonMinimo > 0;
    if (nudo && !this.nudo) this.subiendo = true;
    if (!nudo) this.subiendo = false;
    this.nudo = nudo;
    if (nudo) this.encendidoAlgo = true;
  }

  // ─────────────────────────────────────────────────────────────────────────
  // LAS TENSIONES DE CONTROL
  // ─────────────────────────────────────────────────────────────────────────

  /** Lo que avanza una fase en una muestra, con `v` voltios entre mando y matriz. */
  ritmo(fase, v) {
    const f = this.fases[fase];
    if (v === f.v) return f;
    const { rc, decadasPorVoltio, diodo } = this.c.tiempos;
    f.v = v;
    const control = entre(v, -diodo, this.c.tope.bajo);
    f.x = Math.exp(-Math.LN10 * decadasPorVoltio * control) / (rc * sampleRate);
    f.e = Math.exp(-f.x);
    return f;
  }

  /** IC11: el sustain, y de él el umbral de IC18. Una tensión positiva por la matriz lo baja. */
  ponerSustain(cv) {
    const { sustain: s, salida, tope, chip, tiempos } = this.c;
    const auto = this.modo <= TRIGGERED && this.modo !== GATED;
    const pide = (auto ? s.gananciaAuto : s.ganancia) * (this.vSustain - cv) + (auto ? s.sumaAuto : 0);
    const ic11 = entre(pide, -tiempos.diodo, tope.alto);
    this.meta = entre(ic11 * s.divisor, 0, chip.pico);
    const suelta = ic11 * salida.sueltaAuto;
    this.v18 = suelta < tope.alto ? suelta / salida.ganancia : Infinity;
  }

  /** IC4: hasta dónde ha de bajar el integrador. */
  ponerDelay(cv) {
    const { delay: d, tope } = this.c;
    const ic4 = entre(-(this.vDelay + cv), -tope.bajo, tope.alto);
    this.umbralDelay = Math.min(ic4 * d.divisor, d.reposo - d.pendiente * d.minimo);
  }

  // ─────────────────────────────────────────────────────────────────────────
  // UNA MUESTRA
  // ─────────────────────────────────────────────────────────────────────────

  /**
   * Avanza una muestra. Lo que pasa a mitad de ella (llegar al pico, bajar del umbral de un detector,
   * acabar el Delay) se hace en su sitio: en Free Run el ciclo es corto, y redondearlo desafina.
   */
  avanzar(cvAttack, cvDecay, cvRelease) {
    const { chip, delay, tiempos } = this.c;
    let resta = 1;
    for (let vueltas = 0; resta > 0 && vueltas < 8; vueltas++) {
      const { nudo, subiendo, v } = this;
      if (!this.enDelay && !nudo && v === 0) break;

      const fase = subiendo ? 0 : (nudo ? 1 : 2);
      const meta = subiendo ? chip.techo : (nudo ? this.meta : 0);
      const f = this.ritmo(fase, fase === 0 ? this.vAttack - tiempos.menosEnAttack + cvAttack
        : (fase === 1 ? this.vDecay + cvDecay : this.vRelease + cvRelease));
      let nueva = meta + (v - meta) * (resta === 1 ? f.e : Math.exp(-f.x * resta));

      // ¿Pasa algo antes de que acabe la muestra?
      let dura = resta;
      let hasta = 0;              // 1: llega a un umbral; 2: acaba el Delay
      let umbral = 0;
      if (subiendo) {
        if (nueva >= chip.pico) umbral = chip.pico;
      } else if (nueva < v) {
        if (v > this.v18 && nueva <= this.v18 && this.q) umbral = this.v18;
        else if (v > this.v19 && nueva <= this.v19) umbral = this.v19;
      }
      if (umbral > 0) {
        dura = entre(Math.log((v - meta) / (umbral - meta)) / f.x, 0, resta);
        hasta = 1;
      }
      if (this.enDelay) {
        const baja = delay.pendiente / sampleRate;
        const falta = Math.max(0, (this.integrador - this.umbralDelay) / baja);
        if (falta <= dura) {
          dura = falta;
          hasta = 2;
        }
        this.integrador -= baja * dura;
      }

      if (hasta === 1) nueva = umbral;
      else if (hasta === 2) nueva = meta + (v - meta) * Math.exp(-f.x * dura);
      this.v = nueva < 1e-9 && !nudo ? 0 : nueva;
      resta -= dura;
      if (hasta === 0) break;

      if (hasta === 2) {
        this.enDelay = false;
        this.q = this.lineaAntes;   // el biestable de puerta copia la línea: si el disparo se ha ido, nada
      } else if (subiendo) {
        this.subiendo = false;
      }
      this.logica();
    }
    if (!this.enDelay && this.integrador < delay.reposo) {
      this.integrador = Math.min(delay.reposo, this.integrador + delay.vuelta / sampleRate);
    }
  }

  process(inputs, outputs) {
    if (this.parado) return false;
    const env = outputs[0]?.[0];
    const sale = outputs[1]?.[0];
    if (!env || !sale) return true;
    const n = env.length;
    const de = (i) => conAlgo(inputs[i]?.[0]);
    const senal = de(0);
    const alterna = de(1);
    const puerta = de(2);
    const cvDelay = de(3);
    const cvAttack = de(4);
    const cvDecay = de(5);
    const cvSustain = de(6);
    const cvRelease = de(7);
    const suelta = !(senal || alterna || puerta || cvDelay || cvAttack || cvDecay || cvSustain || cvRelease);
    if (suelta && this.quieta) {
      this.avisarPiloto(n);
      if (this.turno && !this.piloto && !this.encendidoAlgo) {
        this.port.postMessage({ type: 'quieto', turno: this.turno });
        this.turno = 0;
      }
      return true;
    }

    if (Number.isNaN(this.nivelEnvYa)) {
      this.nivelEnvYa = this.nivelEnv;
      this.nivelSenalYa = this.nivelSenal;
    }
    if (!Number.isFinite(this.c1 + this.c2) || !(alterna || this.c2 > 0)) this.c1 = this.c2 = 0;
    this.ponerDelay(0);
    this.ponerSustain(0);

    const { salida, tope, vca } = this.c;
    const { ic5, ic6, aControl, k } = this;
    const hayDetector = alterna || puerta || this.externa || this.c2 > 0;

    for (let i = 0; i < n; i++) {
      if (hayDetector) this.detectar(alterna ? alterna[i] * V_UNIDAD : 0, puerta ? puerta[i] * V_UNIDAD : 0);
      if (cvDelay) this.ponerDelay(cvDelay[i] * V_UNIDAD);
      if (cvSustain) this.ponerSustain(cvSustain[i] * V_UNIDAD);
      this.logica();
      if (this.botonMinimo > 0) this.botonMinimo--;
      this.avanzar(
        cvAttack ? cvAttack[i] * V_UNIDAD : 0,
        cvDecay ? cvDecay[i] * V_UNIDAD : 0,
        cvRelease ? cvRelease[i] * V_UNIDAD : 0
      );

      const e = Math.min(tope.alto, this.v * salida.ganancia);
      this.nivelEnvYa += this.aNivelEnv * (this.nivelEnv - this.nivelEnvYa);
      env[i] = e * this.nivelEnvYa / V_UNIDAD;

      this.nivelSenalYa += this.aNivelSenal * (this.nivelSenal - this.nivelSenalYa);
      this.control += aControl * (e - this.control);
      if (Math.abs(this.control - e) < 1e-6) this.control = e;
      if (senal) {
        if (this.control !== this.gDe) {
          this.gDe = this.control;
          this.g = vca.ganancia * Math.exp(k * (this.control - tope.alto));
        }
        const v5 = ic5.pasar(senal[i] * V_UNIDAD * this.g);
        sale[i] = ic6.pasar(v5 * this.nivelSenalYa * vca.trasElMando) / V_UNIDAD;
      }
    }

    // Un NaN que llegue por la matriz no se queda dentro
    if (!Number.isFinite(this.v)) this.v = 0;
    if (!Number.isFinite(this.integrador)) this.integrador = this.c.delay.reposo;
    if (!Number.isFinite(this.control)) this.control = 0;
    ic5.sanear();
    ic6.sanear();
    this.quieta = suelta && this.enReposo();
    this.avisarPiloto(n);
    return true;
  }

  /** ¿Está todo parado, sin nada a medias que otro bloque movería? */
  enReposo() {
    return this.v === 0 && this.control === 0 && this.c2 === 0 && !this.externa && !this.nudo && !this.enDelay
      && this.integrador >= this.c.delay.reposo
      && Math.abs(this.nivelEnvYa - this.nivelEnv) < 1e-6 && Math.abs(this.nivelSenalYa - this.nivelSenal) < 1e-6;
  }

  /** El piloto cuelga del nudo de puerta. Se avisa cada 21 ms; un destello más corto, también se ve. */
  avisarPiloto(n) {
    if ((this.sinAvisar += n) < CADA_AVISO) return;
    this.sinAvisar = 0;
    const encendido = this.nudo || this.encendidoAlgo;
    this.encendidoAlgo = false;
    if (encendido !== this.piloto) {
      this.piloto = encendido;
      this.port.postMessage({ type: 'active', value: encendido });
    }
  }
}

registerProcessor('envelope-shaper', EnvelopeShaperProcessor);
