/**
 * El cruce: dieciséis canales por dos tarjetas de ocho, sin que se separen ni una muestra.
 *
 * La salida de Chromium en Linux no pasa de ocho canales por tarjeta y el Synthi saca dieciséis:
 * hacen falta dos tarjetas y, con ellas, dos AudioContext. «cruce-sale» va en el del Synthi:
 * recibe los dieciséis, saca los ocho primeros y deja los otros ocho en memoria compartida.
 * «cruce-entra», en el otro contexto, los recoge.
 *
 * Las dos tarjetas son virtuales, del mismo grupo de PipeWire, y llevan el mismo reloj: lo que
 * entra es copia de lo que sale. Los dos contextos piden el sonido a tirones, a la vez pero sin
 * orden fijo entre ellos, así que el segundo lee un tirón (y un bloque) por detrás: siempre
 * encuentra lo suyo, aunque el Synthi vaya cargado. Y el primero retrasa sus ocho canales lo mismo.
 * Si aun así falta sonido más de una vez, los dos se retrasan otro tirón, con tope.
 *
 * Lo que hay que saber es por dónde iba uno cuando el otro iba por aquí. «cruce-sale» apunta la hora
 * de cada bloque; «cruce-entra», al empezar un tirón, busca el que va a la par y mira cuánto había
 * escrito antes de él. Son muestras contadas, no una estimación.
 *
 * Con un tirón de varios bloques del sistema, las dos tarjetas pueden pedirlo cada una en un bloque distinto, según
 * cuándo se abrieron, y así se quedan: la que pide después suena después. Ese rato se mide y se descuenta. Es siempre un número
 * entero de bloques si el tirón también lo es, y de eso se ocupa `comoLatencyHint()`.
 *
 * Tras medio minuto de silencio, Chromium suelta la tarjeta y sigue con un reloj suyo; al volver a
 * sonar, el cruce tardaba medio segundo en colocarse otra vez, y la segunda tarjeta callaba. Por eso
 * nunca sale silencio del todo: una gota que ninguna tarjeta llega a sacar.
 *
 * Memoria: [0] Int32, muestras escritas; [4] Int32, el retraso acordado; a los 8 bytes, la hora de
 * los últimos bloques, y detrás un anillo por canal.
 */

const BLOQUE = 128;   // cada cuánto se apunta la hora. El navegador puede pedir bloques más largos, múltiplos de este
const ANILLO = 32768; // muestras por canal; potencia de dos
const HORAS = ANILLO / BLOQUE;
const SONIDO = 8 + HORAS * 8;
const CANALES = 8;    // por tarjeta
const PAUSA = 3;      // ms sin pedir nada: lo que separa dos tirones
const TIRONES = 12;   // los que se miran antes de colocarse
const TANDAS = 3;     // las que se miran sin que ninguna medida gane, antes de colocarse como se pueda
const TROPIEZOS = 2;  // los que se aguantan antes de retrasarse más; uno suelto le pasa a cualquiera
const APARTE = 1000;  // ms entre dos tropiezos para que sean dos
const TOPE = 4;       // tirones de retraso, como mucho
const PASO = 512;    // el rato entre las dos tarjetas se cuenta de tanto en tanto: menos es que el ordenador ha tardado
const GOTA = 1e-10;   // -200 dB: el paso más pequeño de una tarjeta de 24 bits es mil veces mayor

/** Copia un bloque de un anillo, que puede dar la vuelta. */
function leer(anillo, canal, desde, salida) {
  const i = desde & (ANILLO - 1);
  const s = canal * ANILLO;
  const n = salida.length;
  const cabe = Math.min(n, ANILLO - i);
  salida.set(anillo.subarray(s + i, s + i + cabe));
  if (cabe < n) salida.set(anillo.subarray(s, s + n - cabe), cabe);
}

class CruceSale extends AudioWorkletProcessor {
  /** `orden`: qué entrada va a cada toma; las ocho primeras, las de esta tarjeta. */
  constructor({ processorOptions: { memoria, orden } }) {
    super();
    this.cuenta = new Int32Array(memoria, 0, 2);
    this.horas = new Float64Array(memoria, 8, HORAS);
    this.anillo = new Float32Array(memoria, SONIDO);
    this.orden = orden;
    this.propio = new Float32Array(CANALES * ANILLO);
    this.n = 0;
    this.vive = true;
    this.port.onmessage = ({ data }) => { if (data === 'parar') this.vive = false; };
  }

  process([entrada], [salida]) {
    if (!this.vive) return false;
    const n = salida[0].length;
    const i = this.n & (ANILLO - 1);
    for (let c = 0; c < 2 * CANALES; c++) {
      const anillo = c < CANALES ? this.propio : this.anillo;
      const s = (c % CANALES) * ANILLO + i;
      const canal = entrada[this.orden[c]];
      if (canal) anillo.set(canal, s);
      else anillo.fill(0, s, s + n);
    }
    const desde = this.n - Atomics.load(this.cuenta, 1);
    for (let c = 0; c < salida.length; c++) leer(this.propio, c, desde, salida[c]);
    salida[0][0] += GOTA;
    this.horas.fill(Date.now(), i / BLOQUE, (i + n) / BLOQUE);
    // Da la vuelta a las doce horas y pico: todas las cuentas, en 32 bits
    this.n = (this.n + n) | 0;
    Atomics.store(this.cuenta, 0, this.n);
    return true;
  }
}

class CruceEntra extends AudioWorkletProcessor {
  constructor({ processorOptions: { memoria } }) {
    super();
    this.cuenta = new Int32Array(memoria, 0, 2);
    this.horas = new Float64Array(memoria, 8, HORAS);
    this.anillo = new Float32Array(memoria, SONIDO);
    this.leida = 0;
    this.colocado = false; // hasta entonces, silencio
    this.sospecha = 0;
    this.faltas = 0;       // bloques que no estaban a tiempo
    this.recolocadas = 0;
    this.seguidas = 0;     // faltas en el rato que va
    this.tropiezos = 0;    // ratos cortos con faltas desde que se fijó el retraso
    this.tropiezo = 0;     // hora del último
    this.antes = 0;        // hora del bloque anterior
    this.tiron = 0;        // muestras del tirón que va
    this.tirones = [];
    this.vistos = [];
    this.tandas = 0;
    this.vive = true;
    this.port.onmessage = ({ data }) => {
      if (data === 'parar') this.vive = false;
      else if (data === 'estado') {
        const { colocado, faltas, recolocadas } = this;
        this.port.postMessage({ colocado, faltas, recolocadas, retraso: Atomics.load(this.cuenta, 1) });
      }
    };
  }

  process(_entradas, [salida]) {
    if (!this.vive) return false;
    const n = this.bloque = salida[0].length;
    const escritas = Atomics.load(this.cuenta, 0);
    const ahora = Date.now();
    if (ahora - this.antes >= PAUSA) this.empezarTiron(escritas, ahora);
    this.antes = ahora;
    this.tiron += n;

    if (this.colocado) {
      const quedan = (escritas - this.leida) | 0;
      if (quedan < n || quedan > ANILLO - n) {
        this.faltas++;
        this.seguidas++;
      } else {
        if (this.seguidas) this.tropezar(ahora);
        for (let c = 0; c < salida.length; c++) leer(this.anillo, c, this.leida, salida[c]);
      }
    }
    salida[0][0] += GOTA;
    this.leida = (this.leida + n) | 0;
    return true;
  }

  /** Se acaba un rato con faltas. Si ha sido largo, es que el Synthi estaba parado: no cuenta. */
  tropezar(ahora) {
    const corto = this.seguidas * this.bloque <= 2 * Atomics.load(this.cuenta, 1);
    this.seguidas = 0;
    if (!corto) return;
    if (ahora - this.tropiezo > APARTE) this.tropiezos++;
    this.tropiezo = ahora;
  }

  empezarTiron(escritas, ahora) {
    this.tirones.push(this.tiron);
    this.tiron = 0;
    const { antes, tarde } = this.antesDelTiron(escritas, ahora);
    this.vistos.push((antes + tarde - this.leida) | 0);
    if (this.vistos.length < TIRONES) return;
    // El que más se repite: si un tirón llega tarde, ese no cuenta
    const veces = new Map();
    for (const v of this.vistos) veces.set(v, (veces.get(v) ?? 0) + 1);
    const [detras, cuantas] = [...veces].sort((a, b) => b[1] - a[1])[0];
    // Uno doble suelto, al arrancar o tras un tropiezo, no obliga a retrasarlo todo para siempre
    const repetidos = this.tirones.filter((t, i, todos) => todos.indexOf(t) !== i);
    const mayor = Math.max(...(repetidos.length ? repetidos : this.tirones));
    const menor = Math.min(...this.vistos);
    this.vistos = [];
    this.tirones = [];
    if (cuantas > TIRONES / 2) {
      if (this.escribe(escritas)) this.colocar(detras, mayor);
    } else if (!this.colocado && this.escribe(escritas) && ++this.tandas >= TANDAS) {
      // Con un tirón que no casa con el del sistema (480 y 512), puede no ganar ninguna nunca: medio Synthi callado
      // hasta cerrar. Mejor unas muestras de desfase; la menor, para que no falte sonido
      this.colocar(menor, mayor);
    }
  }

  /**
   * Lo que había escrito «cruce-sale» `antes` de empezar el tirón que va a la par de este, y cuántas muestras más
   * `tarde` ha empezado este (menos de cero, si antes).
   */
  antesDelTiron(escritas, ahora) {
    const hora = (n) => this.horas[((n - BLOQUE) & (ANILLO - 1)) / BLOQUE];
    const principio = (n) => {
      for (let k = 1; k < HORAS / 2; k++) {
        if (hora(n) - hora((n - BLOQUE) | 0) >= PAUSA) break;
        n = (n - BLOQUE) | 0;
      }
      return n;
    };
    const ultimo = principio(escritas);
    const anterior = principio((ultimo - BLOQUE) | 0);
    // ¿Es el de ahora, que ya ha empezado, o el de antes, y el de ahora está por empezar?
    const hace = ahora - hora(ultimo);
    const cada = hora(ultimo) - hora(anterior);
    const esEste = hace < cada / 2;
    const ms = esEste ? hace : hace - cada;
    return { antes: esEste ? (ultimo - BLOQUE) | 0 : escritas, tarde: PASO * Math.round(ms * sampleRate / 1000 / PASO) };
  }

  /** ¿Sigue llegando sonido del otro contexto? */
  escribe(escritas) {
    const sigue = escritas !== this.ultimas;
    this.ultimas = escritas;
    return sigue;
  }

  /**
   * @param {number} detras - Muestras que va por detrás de «cruce-sale»
   * @param {number} mayor - Las del mayor tirón
   */
  colocar(detras, mayor) {
    let retraso = Math.max(Atomics.load(this.cuenta, 1), mayor + this.bloque);
    if (this.tropiezos >= TROPIEZOS && retraso < TOPE * mayor && retraso + 2 * mayor < ANILLO) retraso += mayor;
    const aparte = detras - retraso;
    // Ya colocado, una medida sola no basta para dar un salto
    if (this.colocado && aparte !== this.sospecha) {
      this.sospecha = aparte;
      return;
    }
    if (aparte && this.colocado) this.recolocadas++;
    Atomics.store(this.cuenta, 1, retraso);
    this.leida = (this.leida + aparte) | 0;
    this.sospecha = 0;
    if (aparte) this.tropiezos = 0;
    this.colocado = true;
  }
}

registerProcessor('cruce-sale', CruceSale);
registerProcessor('cruce-entra', CruceEntra);
