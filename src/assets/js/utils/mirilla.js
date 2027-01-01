/**
 * Por dónde va de verdad lo que hace un worklet, mientras alguien lo mira (el punto del rótulo de una envolvente, el corte de un filtro con sus cables). Sin nadie mirando, el
 * worklet no manda nada ni aquí corre nada.
 *
 *   página → worklet   { type: 'mirar', value: true | false }
 *   worklet → página   { type: 'aqui', … }      cuando cambia, unas sesenta veces por segundo; y una vez al empezar a mirar, aunque esté quieto
 *
 * Lo que lleva `aqui` es cosa de cada worklet; para otro que quiera contar lo suyo basta con que atienda a `mirar`, y que su módulo tenga
 * una de estas. No pasa por `sendWorkletMessage`: mirar no despierta a nadie, y el que duerme contesta igual desde donde se quedó.
 *
 * Con el sonido parado no se sabe por dónde va, y no se dice nada: `lo` es null.
 *
 * @module utils/mirilla
 */
export class Mirilla {
  constructor() {
    /** Lo último que ha contado; null si no se sabe. */
    this.lo = null;
    this._avisa = null;
    this._ctx = null;
    this._nodo = null;
    this._recibir = ({ data }) => {
      if (data?.type !== 'aqui' || !this._avisa || this._ctx.state !== 'running') return;
      this.lo = data;
      this._avisa();
    };
    this._alCambiarElSonido = () => {
      if (!this._avisa) return;
      if (this._ctx.state === 'running') this._pedir(true);
      else if (this.lo) {
        this.lo = null;
        this._avisa();
      }
    };
  }

  /** El worklet ya está hecho. Si ya se estaba mirando, empieza a contar. */
  enchufar(ctx, nodo) {
    Object.assign(this, { _ctx: ctx, _nodo: nodo });
    nodo.port.addEventListener?.('message', this._recibir);
    nodo.port.start?.();
    ctx.addEventListener?.('statechange', this._alCambiarElSonido);
    if (this._avisa) this._pedir(true);
  }

  desenchufar() {
    this._nodo?.port.removeEventListener?.('message', this._recibir);
    this._ctx?.removeEventListener?.('statechange', this._alCambiarElSonido);
    this._nodo = this._ctx = this.lo = null;
  }

  /** @param {() => void} avisa cada vez que cambia `lo` */
  mirar(avisa) {
    this._avisa = avisa;
    this.lo = null;
    this._pedir(true);
  }

  dejar() {
    if (!this._avisa) return;
    this._avisa = this.lo = null;
    this._pedir(false);
  }

  _pedir(value) {
    this._nodo?.port.postMessage({ type: 'mirar', value });
  }
}
