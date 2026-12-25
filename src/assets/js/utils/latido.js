/**
 * El latido de un worklet: si el navegador entra en él en cada bloque o no.
 *
 * Recién abierto casi todo duerme, y aun así el hilo del sonido gastaba más de un tercio de un
 * núcleo de un móvil en entrar en worklets que no hacían nada (design/coste/LEEME.md). Un nodo solo
 * se libra si nada tira de él hacia la salida, y con los worklets hay dos trampas:
 *
 *  - El navegador entra por su cuenta en los que no van **a ninguna parte**. Así que al apartarlo no se
 *    le quitan todos los cables: se le deja uno a un nodo que no sigue.
 *  - Que process() devuelva `false` no sirve: el navegador lo da por muerto, y no vuelve.
 *
 * Algunos siguen con algo entre manos al quedarse sin pines: el canal de salida suelta lo que
 * guardan sus condensadores, la envolvente acaba su ciclo. A esos se les pregunta (`avisaQuieto`), y
 * no se apartan hasta que contestan (`quieto`). Si entretanto se les manda algo, vuelven y se les pregunta otra vez.
 */

/** @type {WeakMap<AudioWorkletNode, Latido>} */
const latidos = new WeakMap();

export class Latido {
  /**
   * @param {AudioWorkletNode} nodo
   * @param {Object} cables
   * @param {() => void} cables.poner - lo une a lo que tira de él. Se llama ya
   * @param {() => void} cables.quitar - lo separa; ha de quedarle alguno a un nodo que no siga
   * @param {boolean} [cables.pregunta] - si hay que esperar a que diga que está quieto
   */
  constructor(nodo, { poner, quitar, pregunta = false }) {
    Object.assign(this, { nodo, poner, quitar, pregunta });
    this.late = true;
    this.duerme = false;
    this.turno = 0;
    poner();
    latidos.set(nodo, this);
    if (!pregunta) return;
    nodo.port.addEventListener?.('message', ({ data }) => {
      if (data?.type === 'quieto' && data.turno === this.turno && this.duerme) this._parar();
    });
    nodo.port.start?.();
  }

  dormir() {
    if (this.duerme) return;
    this.duerme = true;
    if (this.pregunta) this._preguntar();
    else this._parar();
  }

  despertar() {
    this.duerme = false;
    this.turno++;           // lo que conteste a la pregunta de antes ya no vale
    this._seguir();
  }

  /** Se le ha mandado algo: si dormía, que lo atienda, y se le vuelve a preguntar. */
  tocar() {
    if (!this.duerme || !this.pregunta) return;
    this._seguir();
    this._preguntar();
  }

  _preguntar() {
    this.nodo.port.postMessage({ type: 'avisaQuieto', turno: ++this.turno });
  }

  _seguir() {
    if (this.late) return;
    this.late = true;
    this.poner();
  }

  _parar() {
    if (!this.late) return;
    this.late = false;
    this.quitar();
  }
}

/**
 * Tiene vivo un worklet cuyo trabajo no es solo lo que sale por él (un piloto, un contador, una
 * pantalla): lo une a la salida por una ganancia a cero. La ganancia se queda siempre puesta, y es
 * el nodo que no sigue cuando duerme.
 * @param {AudioContext} ctx
 * @param {AudioWorkletNode} nodo
 * @param {{pregunta?: boolean}} [opciones]
 * @returns {{latido: Latido, ganancia: GainNode}}
 */
export function mantenerVivo(ctx, nodo, { pregunta = false } = {}) {
  const ganancia = ctx.createGain();
  ganancia.gain.value = 0;
  nodo.connect(ganancia);
  const latido = new Latido(nodo, {
    poner: () => ganancia.connect(ctx.destination),
    quitar: () => ganancia.disconnect(),
    pregunta
  });
  return { latido, ganancia };
}

/** @param {AudioWorkletNode} nodo - al que se le acaba de mandar algo */
export function tocarLatido(nodo) {
  latidos.get(nodo)?.tocar();
}
