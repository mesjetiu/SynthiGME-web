/**
 * Un filtro del Synthi 100 de 1982: cuatro etapas de un CEM 3320, de 24 dB por octava.
 *
 * Paso bajo (D100-03 C1): cada etapa invierte y su condensador va a masa.
 * Paso alto (D100-04 C1): el condensador de cada etapa cuelga de la anterior.
 * En los dos, la resonancia vuelve a la primera etapa por un amplificador de
 * transconductancia: por eso el paso alto oscila 2,41 veces por encima de sus polos.
 *
 * Entra la señal; `cutoffControl` es la suma del mando de frecuencia y de la matriz
 * (unidades de 4 V, cero con el mando a 5), `response` el dial y `level` la ganancia
 * del mando de nivel. Los números y de dónde sale cada uno:
 * configs/modules/filter.config.js, y resueltos aparte en design/filtros/circuito.mjs.
 * module_research/filters/comprobacion_2026-12.md
 */

const V_UNIDAD = 4;

// ─── Paso de 1x a 2x y vuelta ──────────────────────────────────────────────
// Lo que topa crea armónicos por encima de lo que cabe a la frecuencia de
// muestreo. Se calculan al doble, pero hay que quitarlos antes de quedarse con
// una muestra de cada dos: si no, se pliegan y suenan como notas ajenas.
// Media banda de dos ramas de pasa-todos (6 coeficientes, ~80 dB de rechazo):
// retrasa menos de dos muestras, así que la señal filtrada se puede seguir
// sumando a la directa sin que hagan peine.
// Cada rama son tres pasa-todos de primer orden en serie, y = x[n−1] + k·(x − y[n−1]). Lo que entró en uno es lo que salió
// del anterior: con cuatro números por rama (lo que entró en el primero y lo que salió de cada uno) basta.
const [A0, A1, A2] = [0.06029739095712437, 0.4125907203610563, 0.7727156537429234];
const [B0, B1, B2] = [0.21597144456092948, 0.6043586264658363, 0.9238861386532906];

/**
 * Oscilando muy agudo, la onda choca con los topes del chip y sus armónicos no caben ni a 2x:
 * se doblarían en notas falsas. No se oirían de todos modos, así que de 8 a 12 kHz la resonancia se
 * recoge hasta aquí (veces lo justo para oscilar), donde la onda aún no choca. Baja unos 3 dB.
 */
const EXCESO_EN_LO_AGUDO = 1.2;

/** Fracción del tope de cada etapa desde la que empieza a frenar. Un tope en seco mete más notas falsas. */
const CODO = 0.85;

/** Puntos por voltio de la tabla de frecuencias: entre punto y punto, la cúbica se desvía menos de una millonésima. */
const PUNTOS_POR_VOLTIO = 64;

/**
 * La tangente hiperbólica, de una tabla: Math.tanh cuesta unos 30 ns, y aquí hacen falta cinco o seis por muestra.
 * Entre punto y punto, una cúbica: se desvía menos de una cienmillonésima.
 */
const TANH_PUNTOS = 64;
const TANH_HASTA = 10;
const TANH = Float64Array.from({ length: TANH_PUNTOS * TANH_HASTA + 4 }, (_, i) => Math.tanh((i - 1) / TANH_PUNTOS));
function tanh(x) {
  const a = x < 0 ? -x : x;
  if (!(a < TANH_HASTA)) return x > 0 ? 1 : (x < 0 ? -1 : x);
  const p = a * TANH_PUNTOS + 1;
  const k = p | 0;
  const t = p - k;
  const u = t - 1;
  const v = t - 2;
  const y = u * v * ((t + 1) * TANH[k] / 2 - t * TANH[k - 1] / 6) + t * (t + 1) * (u * TANH[k + 2] / 6 - v * TANH[k + 1] / 2);
  return x < 0 ? -y : y;
}

/** Cada cuántas muestras, mientras alguien lo mira, cuenta por dónde anda el corte: un fotograma. */
const CADA_VISTAZO = 768;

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

class SynthiFilterProcessor extends AudioWorkletProcessor {
  static get parameterDescriptors() {
    return [
      { name: 'cutoffControl', defaultValue: 0, minValue: -8, maxValue: 8, automationRate: 'a-rate' },
      { name: 'response', defaultValue: 0, minValue: 0, maxValue: 10, automationRate: 'k-rate' },
      { name: 'level', defaultValue: 0, minValue: 0, maxValue: 1, automationRate: 'a-rate' }
    ];
  }

  constructor({ processorOptions }) {
    super();
    const { circuito, mode, resistenciaDeResponse, entradaDeEtapa, oscila, realimentacionCritica, reposo } = processorOptions;
    this.c = circuito;
    this.celda = circuito.chip.celda;   // lo más que carga una celda, y hasta dónde llega la salida de una etapa
    this.etapa = circuito.chip.etapa;
    this.pasoAlto = mode === 'highpass';
    this.resistenciaDeResponse = resistenciaDeResponse;
    this.r = entradaDeEtapa;
    this.oscila = oscila;
    this.reposo = reposo;
    // La corriente de resonancia con la que oscila holgado y sin tocar los topes
    const { pendiente, divisor, resistencia, codo } = circuito.resonancia;
    const pedida = EXCESO_EN_LO_AGUDO * realimentacionCritica;
    this.corrienteEnLoAgudo = pedida / (pendiente * divisor * resistencia - pedida / codo);

    this.corriente = NaN;               // para la que están hechos `vuelta` y `sensible`
    this._tabular();

    this.tope = new Tope(circuito.tope.alto);
    this.kChip = 1 - Math.exp(-1 / (circuito.salida.tauChip * sampleRate * 2));
    this.kNivel = 1 - Math.exp(-1 / (circuito.salida.tauNivel * sampleRate));
    this._vaciar();

    this._dormant = false;
    this._stopped = false;
    this.mirado = false;
    this.port.onmessage = ({ data = {} }) => {
      if (data.type === 'setDormant') {
        this._dormant = !!data.dormant;
        if (this._dormant) this._vaciar();
        if (this.mirado) this.mirar(true);
      } else if (data.type === 'mirar') {
        this.mirar(data.value);
      } else if (data.type === 'stop') {
        this._stopped = true;
      }
    };
  }

  /** Condensadores a cero. */
  _vaciar() {
    this.s = new Float64Array(4);     // los cuatro de las etapas
    this.luego = new Float64Array(4); // y cómo quedarían tras el medio paso que se está probando
    this.sigue = 0;
    this.y4 = 0;                      // salida del chip (patilla 10)
    this.c11 = 0;
    this.c5 = 0;
    this.ramas = new Float64Array(16); // cuatro por rama: entrada (1x → 2x) A y B, y salida (2x → 1x) A y B
    this.tope.crudo = this.tope.sale = 0;
  }

  /**
   * La frecuencia de cada tensión de control, hecha una vez: con una tensión que se mueve hace falta a cada muestra, y son
   * varias potencias y una tangente. El primer punto y el último sobran por los lados: los pide la cúbica.
   */
  _tabular() {
    const { frecuencia: f, tope } = this.c;
    const puntos = Math.ceil((tope.alto + tope.bajo) * PUNTOS_POR_VOLTIO) + 4;
    this.tablaG = new Float64Array(puntos);
    this.tablaSuena = new Float64Array(puntos);
    for (let i = 0; i < puntos; i++) {
      const ic2 = (i - 1) / PUNTOS_POR_VOLTIO - tope.bajo;
      const celda = f.gananciaEnCero * Math.pow(2, -ic2 / f.voltiosPorOctava);
      const hz = f.poloUnidad * celda / Math.pow(1 + Math.pow(celda / f.gananciaMaxima, f.codo), 1 / f.codo);
      // La corrección de la bilineal se hace donde oscila, que es donde se oye la afinación;
      // por encima de 20 kHz ya no se oye, y se sigue en línea recta
      const suena = Math.min(hz * this.oscila, 20000);
      this.tablaSuena[i] = suena;
      this.tablaG[i] = Math.tan(Math.PI * suena / (2 * sampleRate)) * hz / suena;
    }
  }

  /**
   * Lo que depende de la frecuencia y de la resonancia.
   * @param {number} voltios los que manda el control (mando a 5 y sin matriz: 0)
   * @param {number} corriente la de la patilla 9, que pone la transconductancia y también su tope
   */
  _ajustar(voltios, corriente) {
    const { tope } = this.c;
    // IC2 invierte: cuanto más bajo, más agudo
    const p = (entre(this.reposo - voltios, -tope.bajo, tope.alto) + tope.bajo) * PUNTOS_POR_VOLTIO + 1;
    const k = Math.floor(p);
    const t = p - k;
    const a = -t * (t - 1) * (t - 2) / 6;
    const b = (t + 1) * (t - 1) * (t - 2) / 2;
    const c = -(t + 1) * t * (t - 2) / 2;
    const d = (t + 1) * t * (t - 1) / 6;
    const T = this.tablaG;
    const g = this.g = a * T[k - 1] + b * T[k] + c * T[k + 1] + d * T[k + 2];

    if (corriente > this.corrienteEnLoAgudo) {
      const S = this.tablaSuena;
      const suena = a * S[k - 1] + b * S[k] + c * S[k + 1] + d * S[k + 2];
      if (suena > 8000) corriente += (this.corrienteEnLoAgudo - corriente) * Math.min(1, (suena - 8000) / 4000);
    }
    if (corriente !== this.corriente) {      // casi siempre se mueve la frecuencia sola
      const { resonancia } = this.c;
      this.corriente = corriente;
      this.vuelta = corriente * resonancia.resistencia;            // lo más que vuelve a la entrada (V)
      this.sensible = resonancia.pendiente / (1 + corriente / resonancia.codo) * resonancia.divisor; // por voltio de salida
    }
    // Lo que da la vuelta entera al lazo en un paso, para Newton
    const polo = this.polo = 1 / (1 + g);
    const etapa = this.pasoAlto ? polo : this.r * g * polo;
    const etapas = this.pasoAlto ? g * etapa * etapa * etapa * etapa : -etapa * etapa * etapa * etapa / this.r;
    this.lazo = etapas * this.vuelta * this.sensible;
  }

  /**
   * Una etapa que va hacia fuera y ya está cerca de su tope: frena según el hueco que le quede. Devuelve dónde se
   * queda a medio paso, y en `this.sigue`, lo que le falta para el entero.
   * @param {number} esta salida de la etapa si no se moviera el condensador
   * @param {number} va adonde iría sin tope
   */
  _frenar(esta, va) {
    const { etapa } = this;
    const lejos = va < 0 ? -va : va;
    const desde = Math.max(CODO * etapa, esta < 0 ? -esta : esta);
    const mas = lejos - desde;
    this.sigue = va - esta;
    if (mas <= 0) return va;
    const hueco = Math.max(0, etapa - desde);
    const freno = hueco / (hueco + mas);
    const llega = desde + mas * freno;
    const y = va < 0 ? -llega : llega;
    this.sigue = (y - esta) * freno;
    return y;
  }

  process(inputs, outputs, parameters) {
    if (this._stopped) return false;

    const sale = outputs[0]?.[0];
    if (!sale) return true;

    // Dormido no calcula: son ocho filtros y casi nunca se usan todos
    if (this._dormant) {
      sale.fill(0);
      return true;
    }

    const { resonancia, salida, chip, tope } = this.c;
    const entra = inputs[0]?.[0];
    const control = parameters.cutoffControl;
    const nivel = parameters.level;
    if (this.mirado) this.contar(control, sale.length);
    const corriente = resonancia.mando * parameters.response[0] / 10 / this.resistenciaDeResponse;
    this._ajustar(control[0] * V_UNIDAD, corriente);

    // Todo lo de cada muestra, en variables de aquí y en un solo bucle: repartido en funciones y guardado en `this` cuesta
    // el doble. Las cuentas y su orden son los de siempre: lo vigila tests/worklets/suenaIgual.test.js, sin tolerancia.
    const { pasoAlto, kChip, kNivel, celda, etapa, r, ramas, tope: ic4Tope } = this;
    const { ruido } = chip;
    const { ganancia } = salida;
    const { alto } = tope;
    const codo = CODO * etapa;
    const seMueve = control.length > 1;
    const nivelSeMueve = nivel.length > 1;
    let { s, luego, y4, c11, c5, g, polo, vuelta, sensible, lazo } = this;
    let nivelAhora = nivel[0];
    let [a, a0, a1, a2, b, b0, b1, b2, p, p0, p1, p2, q, q0, q1, q2] = ramas;

    for (let i = 0; i < sale.length; i++) {
      if (seMueve && i > 0 && control[i] !== control[i - 1]) {
        this._ajustar(control[i] * V_UNIDAD, corriente);
        ({ g, polo, vuelta, sensible, lazo } = this);
      }
      // IC1 invierte, y topa como los demás
      const x1 = entre(entra ? -entra[i] * V_UNIDAD : 0, -alto, alto) + (Math.random() * 2 - 1) * ruido;

      // De 1x a 2x: una muestra de cada rama
      const na0 = a + A0 * (x1 - a0), na1 = a0 + A1 * (na0 - a1), na2 = a1 + A2 * (na1 - a2);
      const nb0 = b + B0 * (x1 - b0), nb1 = b0 + B1 * (nb0 - b1), nb2 = b1 + B2 * (nb1 - b2);
      a = b = x1; a0 = na0; a1 = na1; a2 = na2; b0 = nb0; b1 = nb1; b2 = nb2;

      let primera = 0, y = 0;
      for (let os = 0; os < 2; os++) {
        primera = y;
        const x = os === 0 ? a2 : b2;

        // Lo que sale vuelve a la entrada en el mismo instante: se resuelve por Newton. En cada vuelta, las cuatro etapas,
        // medio paso, suponiendo que lo que vuelve por la resonancia vale `e` voltios. La celda no puede dar menos de cero
        // corriente: por un lado carga su condensador hasta `celda` y por el otro, lo que haga falta. De ahí los armónicos
        // pares. En `luego`, cómo quedarían los condensadores: si la suposición era buena, basta con darlos por hechos.
        let v = y4;
        for (let n = 0; ; n++) {
          const th = vuelta > 0 ? tanh(sensible * (v - c11)) : 0;
          let e = -vuelta * th;
          if (pasoAlto) {
            let llega = x;
            for (let k = 0; k < 4; k++) {
              const esta = llega + s[k];
              const pide = -(esta + e) * polo;
              let sigue = g * (pide > celda ? celda : pide);
              y4 = esta + sigue;
              if ((y4 > codo && sigue > 0) || (y4 < -codo && sigue < 0)) {
                y4 = this._frenar(esta, y4);
                sigue = this.sigue;
              }
              luego[k] = y4 + sigue - llega;
              llega = y4;
              e = 0;
            }
          } else {
            let llega = r * x + e;
            for (let k = 0; k < 4; k++) {
              const esta = s[k];
              const pide = -(esta + llega) * polo;
              let sigue = g * (pide > celda ? celda : pide);
              y4 = esta + sigue;
              if ((y4 > codo && sigue > 0) || (y4 < -codo && sigue < 0)) {
                y4 = this._frenar(esta, y4);
                sigue = this.sigue;
              }
              const queda = y4 + sigue;
              luego[k] = queda > etapa ? etapa : (queda < -etapa ? -etapa : queda);
              llega = r * y4;
            }
          }
          const falta = y4 - v;
          if (n === 4 || !(vuelta > 0) || (falta < 1e-5 && falta > -1e-5)) break;
          v += falta / (1 - lazo * (1 - th * th));
        }
        const eran = s;
        s = luego;
        luego = eran;
        y = y4 - c11;
        c11 += y * kChip;
      }

      // Y de 2x a 1x: la primera por la rama B y la segunda por la A
      const nq0 = q + B0 * (primera - q0), nq1 = q0 + B1 * (nq0 - q1), nq2 = q1 + B2 * (nq1 - q2);
      const np0 = p + A0 * (y - p0), np1 = p0 + A1 * (np0 - p1), np2 = p1 + A2 * (np1 - p2);
      q = primera; p = y; q0 = nq0; q1 = nq1; q2 = nq2; p0 = np0; p1 = np1; p2 = np2;

      if (nivelSeMueve) nivelAhora = nivel[i];
      const ic4 = (q2 + p2) / 2 * nivelAhora - c5;
      c5 += ic4 * kNivel;
      sale[i] = ic4Tope.pasar(ic4 * ganancia) / V_UNIDAD;
    }

    this.s = s; this.luego = luego; this.y4 = y4; this.c11 = c11; this.c5 = c5;
    ramas[0] = a; ramas[1] = a0; ramas[2] = a1; ramas[3] = a2;
    ramas[4] = b; ramas[5] = b0; ramas[6] = b1; ramas[7] = b2;
    ramas[8] = p; ramas[9] = p0; ramas[10] = p1; ramas[11] = p2;
    ramas[12] = q; ramas[13] = q0; ramas[14] = q1; ramas[15] = q2;

    // Una muestra rota de otro módulo no puede dejarlo mudo para siempre
    if (!Number.isFinite(this.y4 + this.c5 + this.tope.crudo)) this._vaciar();
    return true;
  }

  // POR DÓNDE ANDA EL CORTE, PARA QUIEN LO MIRA (utils/mirilla.js). Solo lee: no toca nada de lo que suena

  /** Dormido no corre, y no se sabe. */
  mirar(value) {
    this.mirado = !!value;
    if (!this.mirado) return;
    this.min = Infinity;
    this.max = -Infinity;
    this.dicho = {};
    this.sinContar = CADA_VISTAZO;      // la primera vez, en cuanto corra y aunque esté quieto
    if (this._dormant) this.port.postMessage({ type: 'aqui', min: null, max: null });
  }

  /** Los voltios del control, que ya llevan sumados el mando y los cables: lo más bajo y lo más alto de cada rato. Si no han cambiado, calla. */
  contar(control, n) {
    for (let i = 0; i < control.length; i++) {
      const v = control[i];
      if (v < this.min) this.min = v;
      if (v > this.max) this.max = v;
    }
    if ((this.sinContar += n) < CADA_VISTAZO) return;
    this.sinContar = 0;
    const { min, max, dicho } = this;
    this.min = Infinity;
    this.max = -Infinity;
    if (min > max || (min === dicho.min && max === dicho.max)) return;
    this.dicho = { min, max };
    this.port.postMessage({ type: 'aqui', min: min * V_UNIDAD, max: max * V_UNIDAD });
  }
}

registerProcessor('synthi-filter', SynthiFilterProcessor);
