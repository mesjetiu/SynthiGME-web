/**
 * Por dónde va un tutorial: el paso, si está hecho, lo que se ha estropeado de los anteriores, y volver
 * atrás. Ni pinta ni guarda nada: avisa (`alCambiar`) y da lo que hay que recordar (`apunte`).
 *
 * De cada paso guarda una foto del Synthi al empezarlo: *Atrás* y *Repetir el paso* vuelven a ella. Si no
 * la hay (se sigue otro día por la mitad), se rehace: de fábrica, lo que venga montado y los pasos de antes hechos.
 *
 * @module tutoriales/guia
 */

import { seVigila } from './metas.js';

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
    /** Lo que ya no está como se dejó: pasos, o { id: null, meta } si venía montado. */
    this.rotos = [];
    /** Cambiando el Synthi: mientras, ni se comprueba ni se puede pedir otra cosa. */
    this.ocupada = false;
    this._fotos = [];
    this._base = null;
    this._pines = [];
    /** Comparando: cómo estaba cada mando antes de volver atrás. */
    this._ahora = null;
  }

  get paso() { return this.tutorial.pasos[this.i]; }
  get pasos() { return this.tutorial.pasos.length; }

  /**
   * Empieza, o sigue donde se dejó.
   * @param {{paso:string, version:number, foto?:object}} [apunte] de apunte(), de otro día
   */
  async empezar(apunte = null) {
    const i = apunte ? this.tutorial.pasos.findIndex(p => p.id === apunte.paso) : 0;
    if (i <= 0) return this._cambiar(0, null);
    return this._cambiar(i, apunte.version === this.tutorial.version && apunte.foto ? apunte.foto : null, { hacerFoto: false });
  }

  async siguiente() {
    if (this.ocupada) return;
    this._volver();
    if (this.i === this.pasos - 1) {
      this.fin = true;
      this.alCambiar();
      return;
    }
    for (const meta of this.tutorial.pasos[this.i + 1].monta ?? []) this.metas.hacer(meta);
    this._entrar(this.i + 1);
    this._fotos[this.i] = this._leer();
    this.alCambiar();
  }

  async atras() {
    if (this.ocupada) return undefined;
    this._volver();
    if (this.fin) {
      this.fin = false;
      this.alCambiar();
      return undefined;
    }
    return this.i > 0 ? this._cambiar(this.i - 1, this._fotos[this.i - 1]) : undefined;
  }

  async repetir() {
    if (this.ocupada) return undefined;
    return this._cambiar(this.i, this._fotos[this.i]);
  }

  /** Vuelve a dejar como estaba lo que se ha estropeado. */
  reponer() {
    for (const paso of this.rotos) this.metas.hacer(paso.meta);
    this.comprobar();
  }

  /** ¿Se está oyendo lo de antes? */
  get comparando() { return this._ahora !== null; }

  /** Ir y venir entre como estaba antes (`compara` del paso) y como está ahora. */
  comparar() {
    if (this.ocupada || !this.paso.compara) return;
    if (!this._volver()) {
      this._ahora = this.paso.compara.map(meta => ({ mando: this.metas.mando(meta), valor: this.metas.leer(meta) }));
      for (const meta of this.paso.compara) this.metas.hacer(meta);
    }
    this.alCambiar();
  }

  /** Deja de comparar. @returns {boolean} si se estaba comparando */
  _volver() {
    if (!this._ahora) return false;
    for (const { mando, valor } of this._ahora) mando.poner(valor);
    this._ahora = null;
    return true;
  }

  /** Mira el Synthi. @returns {boolean} si ha cambiado algo de lo que se cuenta */
  comprobar() {
    if (this.ocupada || this.fin || this.comparando) return false;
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
    this._volver();
    return { version: this.tutorial.version, paso: this.paso.id, foto: this._leer() };
  }

  /** Lo que lleva hecho el Synthi hasta el paso `i`, por orden: lo que venía montado y los pasos de antes. */
  _hasta(i) {
    const montado = (de) => (de.monta ?? []).map(meta => ({ id: null, meta }));
    const { pasos } = this.tutorial;
    return [...montado(this.tutorial), ...pasos.slice(0, i).flatMap(p => [...montado(p), p]), ...montado(pasos[i])];
  }

  /** De cada mando o pin solo cuenta lo último que lo toca. */
  _rotos(hecho) {
    const vistos = new Set([this.metas.clave(this.paso.meta)]);
    const rotos = this.cumplido && !hecho && seVigila(this.paso.meta) ? [this.paso] : [];
    for (const que of this._hasta(this.i).reverse()) {
      const clave = this.metas.clave(que.meta);
      if (vistos.has(clave)) continue;
      vistos.add(clave);
      if (seVigila(que.meta) && !this.metas.hecho(que.meta)) rotos.push(que);
    }
    return rotos;
  }

  /** Pone el Synthi en un estado (sin él, lo rehace) y entra en el paso. */
  async _cambiar(i, estado, { hacerFoto = true } = {}) {
    this._ahora = null;
    this.ocupada = true;
    this.alCambiar();
    try {
      await this._poner(estado ?? this.fabrica);
      if (!estado) for (const { meta } of this._hasta(i)) this.metas.hacer(meta);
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
    const { meta } = this.paso;
    // Mirar no pide nada: se puede seguir desde el principio
    this.cumplido = !!meta.mira;
    this.rotos = [];
    this._base = this.metas.leer(meta);
    this._pines = this.metas.pines(meta);
  }
}
