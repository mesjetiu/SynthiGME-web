/**
 * Por dónde va un tutorial: el paso, si está hecho, lo que se ha estropeado de los anteriores, y volver
 * atrás. Ni pinta ni guarda nada: avisa (`alCambiar`) y da lo que hay que recordar (`apunte`).
 *
 * De cada paso guarda una foto del Synthi al empezarlo: *Atrás* y *Repetir el paso* vuelven a ella. Si no
 * la hay (se sigue otro día por la mitad), se rehace: de fábrica, y los pasos de antes hechos.
 *
 * @module tutoriales/guia
 */

export class Guia {
  /**
   * @param {object} opciones
   * @param {object} opciones.tutorial de tutoriales/catalogo.js
   * @param {import('./metas.js').Metas} opciones.metas
   * @param {() => object} opciones.leer el estado del Synthi
   * @param {(estado: object) => Promise<void>} opciones.poner volver a un estado
   * @param {object} opciones.fabrica el Synthi recién abierto
   * @param {() => void} [opciones.alCambiar] hay que volver a pintar
   */
  constructor({ tutorial, metas, leer, poner, fabrica, alCambiar = () => {} }) {
    Object.assign(this, { tutorial, metas, fabrica, alCambiar });
    this._leer = leer;
    this._poner = poner;
    this.i = 0;
    /** El paso de ahora se ha llegado a hacer (aunque después se haya estropeado). */
    this.cumplido = false;
    /** Todos los pasos dados. */
    this.fin = false;
    /** Los pasos cuyo mando o pin ya no está como se dejó. */
    this.rotos = [];
    /** Cambiando el Synthi: mientras, ni se comprueba ni se puede pedir otra cosa. */
    this.ocupada = false;
    this._fotos = [];
    this._base = null;
    this._pines = [];
  }

  get paso() { return this.tutorial.pasos[this.i]; }
  get pasos() { return this.tutorial.pasos.length; }

  /**
   * Empieza, o sigue donde se dejó.
   * @param {{paso:string, version:number, foto?:object}} [apunte] de apunte(), de otro día
   */
  async empezar(apunte = null) {
    const i = apunte ? this.tutorial.pasos.findIndex(p => p.id === apunte.paso) : 0;
    if (i <= 0) return this._cambiar(0, this.fabrica);
    return this._cambiar(i, apunte.version === this.tutorial.version && apunte.foto ? apunte.foto : null, { hacerFoto: false });
  }

  async siguiente() {
    if (this.ocupada) return;
    if (this.i === this.pasos - 1) {
      this.fin = true;
      this.alCambiar();
      return;
    }
    this._entrar(this.i + 1);
    this._fotos[this.i] = this._leer();
    this.alCambiar();
  }

  async atras() {
    if (this.ocupada) return undefined;
    if (this.fin) {
      this.fin = false;
      this.alCambiar();
      return undefined;
    }
    return this.i > 0 ? this._cambiar(this.i - 1, this._fotos[this.i - 1]) : undefined;
  }

  async repetir() {
    if (this.ocupada) return undefined;
    return this._cambiar(this.i, this._fotos[this.i] ?? (this.i ? null : this.fabrica));
  }

  /** Vuelve a dejar como estaba lo que se ha estropeado. */
  reponer() {
    for (const paso of this.rotos) this.metas.hacer(paso.meta);
    this.comprobar();
  }

  /** Mira el Synthi. @returns {boolean} si ha cambiado algo de lo que se cuenta */
  comprobar() {
    if (this.ocupada || this.fin) return false;
    const antes = [this.cumplido, ...this.rotos.map(p => p.id)].join();
    const hecho = this.metas.hecho(this.paso.meta, this._base);
    if (hecho) this.cumplido = true;
    this.rotos = this._rotos(hecho);
    const cambia = antes !== [this.cumplido, ...this.rotos.map(p => p.id)].join();
    if (cambia) this.alCambiar();
    return cambia;
  }

  /** Un pin puesto en este paso donde no era. */
  pinPerdido() {
    return this.ocupada || this.fin ? null : this.metas.pinPerdido(this.paso.meta, this._pines);
  }

  /** Lo que hay que recordar para seguir otro día. */
  apunte() {
    return { version: this.tutorial.version, paso: this.paso.id, foto: this._leer() };
  }

  /** De cada mando o pin solo cuenta el último paso que lo toca. */
  _rotos(hecho) {
    const vistos = new Set([this.metas.clave(this.paso.meta)]);
    const rotos = this.cumplido && !hecho && !this.paso.meta.mover ? [this.paso] : [];
    for (let i = this.i - 1; i >= 0; i--) {
      const paso = this.tutorial.pasos[i];
      const clave = this.metas.clave(paso.meta);
      if (vistos.has(clave)) continue;
      vistos.add(clave);
      if (!paso.meta.mover && !this.metas.hecho(paso.meta)) rotos.push(paso);
    }
    return rotos;
  }

  /** Pone el Synthi en un estado (sin él, lo rehace) y entra en el paso. */
  async _cambiar(i, estado, { hacerFoto = true } = {}) {
    this.ocupada = true;
    this.alCambiar();
    try {
      await this._poner(estado ?? this.fabrica);
      if (!estado) for (const paso of this.tutorial.pasos.slice(0, i)) this.metas.hacer(paso.meta);
    } finally {
      this.ocupada = false;
    }
    this._entrar(i);
    if (hacerFoto) this._fotos[i] = this._leer();
    this.comprobar();
    this.alCambiar();
  }

  _entrar(i) {
    this.i = i;
    this.fin = false;
    this.cumplido = false;
    this.rotos = [];
    const { meta } = this.paso;
    this._base = this.metas.leer(meta);
    this._pines = this.metas.pines(meta);
  }
}
