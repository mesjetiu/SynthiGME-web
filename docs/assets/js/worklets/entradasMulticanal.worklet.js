/**
 * Las entradas del multicanal: llegan por un puerto, a trozos, desde fuera de Chromium
 * (electron/entradas.cjs), y salen seguidas.
 *
 * El reloj es el mismo que el de la salida, así que nunca sobran ni faltan: basta con guardar lo
 * justo para que siempre haya. Es un trozo de los que llegan, un tirón de los que pide el contexto y
 * una reserva, que crece si alguna vez se queda corta.
 */

const RESERVA = 256;
const RESERVA_MAXIMA = 4096;
const ATASCO = 9600; // lo más que se guarda de más con el contexto parado
const REPASO = 48000; // muestras entre una mirada y otra a lo que sobra: un segundo
const HOLGURA = 384; // lo que puede sobrar sin tocarlo: menos de un trozo, o unas entradas irían por detrás de otras

class EntradasMulticanal extends AudioWorkletProcessor {
  /** `tiron`: muestras que pide el contexto de una vez. */
  constructor({ processorOptions: { canales, tiron } }) {
    super();
    this.canales = canales;
    this.tiron = tiron;
    this.reserva = RESERVA;
    this.trozos = [];
    this.hay = 0;     // muestras por canal en espera
    this.leida = 0;   // por dónde va el primer trozo
    this.trozo = 0;   // el mayor que ha llegado
    this.suena = false;
    this.faltas = 0;
    this.minimo = Infinity; // lo menos que ha quedado en espera desde el último repaso
    this.miradas = 0; // muestras desde entonces
    this.bloque = 0;  // lo que pide el navegador cada vez: 128, o más
    this.toca = 0;    // por dónde ha de ir el contexto en el próximo bloque
    this.vive = true;
    this.port.onmessage = ({ data }) => {
      if (data === 'parar') {
        this.vive = false;
        this.puerto?.close();
      } else if (data === 'estado') {
        const { suena, faltas, hay, reserva, trozo } = this;
        this.port.postMessage({ suena, faltas, hay, reserva, trozo });
      } else {
        this.puerto = data.puerto;
        this.puerto.onmessage = (e) => this.recibir(e.data);
      }
    };
  }

  get suficiente() { return this.trozo + Math.max(this.tiron, this.bloque) + this.reserva; }

  recibir(muestras) {
    const n = muestras.length / this.canales;
    this.trozo = Math.max(this.trozo, Math.min(n, ATASCO / 4));
    this.trozos.push(muestras);
    this.hay += n;
    // Con el contexto parado no lee nadie
    if (this.hay > this.suficiente + ATASCO) this.tirar(this.hay - this.suficiente);
  }

  tirar(n) {
    this.hay -= n;
    this.leida += n;
    while (this.trozos.length && this.leida >= this.trozos[0].length / this.canales) {
      this.leida -= this.trozos.shift().length / this.canales;
    }
  }

  /** Tras un parón del contexto queda sonido en cola, y con él un retraso que no se iría solo. */
  repasar() {
    this.minimo = Math.min(this.minimo, this.hay);
    if ((this.miradas += this.bloque) < REPASO) return;
    if (this.minimo > this.reserva + HOLGURA) this.tirar(this.minimo - this.reserva);
    this.miradas = 0;
    this.minimo = Infinity;
  }

  process(_entradas, [salida]) {
    if (!this.vive) return false;
    const largo = this.bloque = salida[0].length;
    // Sin un pin que use las entradas nadie llama aquí, y lo que llega mientras tanto es viejo
    if (currentFrame !== this.toca) this.suena = false;
    this.toca = currentFrame + largo;
    if (!this.suena) {
      if (this.hay < this.suficiente) return true;
      this.tirar(this.hay - this.suficiente);
      this.suena = true;
    }
    if (this.hay < largo) {
      this.suena = false;
      this.faltas++;
      this.reserva = Math.min(this.reserva + largo, RESERVA_MAXIMA);
      return true;
    }
    for (let i = 0; i < largo;) {
      const [trozo] = this.trozos;
      const n = Math.min(largo - i, trozo.length / this.canales - this.leida);
      for (let c = 0; c < salida.length; c++) {
        for (let k = 0; k < n; k++) salida[c][i + k] = trozo[(this.leida + k) * this.canales + c];
      }
      i += n;
      this.tirar(n);
    }
    this.repasar();
    return true;
  }
}

registerProcessor('entradas-multicanal', EntradasMulticanal);
