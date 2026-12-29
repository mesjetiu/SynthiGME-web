/**
 * El teclado superior, tocado por el programa que suena (nativo/) en vez de por la web. Solo en la aplicación de
 * escritorio, con el puente de electron/sonidoNativo.cjs; no se enciende solo.
 *
 * El altavoz, la llave y el motor quitado actúan sobre los nodos de la web, y el programa no pasa por ellos: aquí se
 * le baja el nivel para que calle con los tres.
 *
 * @see /nativo/LEEME.md, «Tocarla desde la ventana»
 */

/** El nivel de fábrica del programa. */
export const NIVEL = 0.2;

export class SonidoNativo {
  /**
   * @param {Object} de
   * @param {import('./modules/keyboard.js').KeyboardModule} de.teclado - El superior
   * @param {Object} de.engine
   * @param {(motivo: string) => void} [de.alCaer] - Se ha quedado sin programa, o no ha llegado a arrancar
   */
  constructor({ teclado, engine, alCaer = () => {}, api = window.sonidoNativoAPI }) {
    Object.assign(this, { teclado, engine, api });
    this.posible = !!api?.posible;
    this.activo = false;
    this._nivel = null;
    if (!this.posible) return;
    api.alCaer((motivo) => {
      this._dejar();
      alCaer(motivo);
    });
    for (const aviso of ['synth:muteChanged', 'synth:encendidoChange', 'synth:dspChanged']) {
      document.addEventListener(aviso, () => this._seguirNivel());
    }
  }

  /** Contesta si ha quedado en marcha. Si no ha podido, el motivo va por alCaer. */
  async encender() {
    if (!this.posible) return false;
    this._pedido = true;
    const enMarcha = await this.api.encender();
    // Pudo apagarse mientras arrancaba
    if (!enMarcha || !this._pedido) return false;
    if (!this.activo) {
      this.activo = true;
      this._seguirNivel();
      this.teclado.desviar((orden) => {
        // Por si algo lo ha callado sin avisar
        this._seguirNivel();
        this.api.ordenar(orden);
      });
    }
    return true;
  }

  apagar() {
    if (!this.posible) return;
    this._dejar();
    this.api.apagar();
  }

  _dejar() {
    this._pedido = false;
    this.teclado.desviar(null);
    this.activo = false;
    this._nivel = null;
  }

  _seguirNivel() {
    if (!this.activo) return;
    const nivel = this.engine.puedeSonar && !this.engine.muted ? NIVEL : 0;
    if (nivel === this._nivel) return;
    this._nivel = nivel;
    this.api.ordenar(`nivel ${nivel}`);
  }
}
