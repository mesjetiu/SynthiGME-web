/**
 * Por dónde va un tutorial: el paso, si está hecho, lo que se ha estropeado de los anteriores, y volver
 * atrás. Ni pinta ni guarda nada: avisa (`alCambiar`) y da lo que hay que recordar (`apunte`).
 *
 * De cada paso guarda una foto del Synthi al empezarlo: *Atrás* y *Repetir el paso* vuelven a ella. Si no
 * la hay (se sigue otro día por la mitad), se rehace: de fábrica, lo que venga montado y los pasos de antes hechos.
 *
 * Un paso puede pedir varias cosas: está hecho cuando lo están todas a la vez, y mientras tanto manda la primera
 * que falta (`meta`, `parte`). Lo que se toca o se mueve cuenta en cuanto se hace; un mando o un pin, mientras siga ahí.
 *
 * @module tutoriales/guia
 */

import { celdaDe } from './filas.js';
import { dejaAlgo, metasDe, seVigila } from './metas.js';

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
    /** Lo que ya no está como se dejó: { id, meta, parte }, del paso `id` o, sin él, de lo que venía montado. */
    this.rotos = [];
    /** Cambiando el Synthi: mientras, ni se comprueba ni se puede pedir otra cosa. */
    this.ocupada = false;
    this._fotos = [];
    this._bases = [];
    this._pines = [];
    /** De cada cosa que pide el paso, si se ha llegado a hacer. */
    this._llegadas = [];
    /** Cuál de ellas toca ahora. */
    this.parte = 0;
    /** Comparando: cómo dejar cada cosa igual que estaba antes de volver atrás. */
    this._ahora = null;
  }

  get paso() { return this.tutorial.pasos[this.i]; }
  get pasos() { return this.tutorial.pasos.length; }
  /** Las cosas que pide el paso, y la que toca ahora. */
  get metasDelPaso() { return metasDe(this.paso); }
  get meta() { return this.metasDelPaso[this.parte]; }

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
    for (const { meta } of this.rotos) this.metas.hacer(meta);
    if (!this.fin) {
      this.comprobar();
      return;
    }
    // Acabado ya no se vigila nada, pero lo que se dijo al acabar hay que quitarlo
    this.rotos = this.rotos.filter(({ meta }) => !this.metas.hecho(meta));
    this.alCambiar();
  }

  /** ¿Se está oyendo lo de antes? */
  get comparando() { return this._ahora !== null; }

  /** Ir y venir entre como estaba antes (`compara` del paso) y como está ahora. */
  comparar() {
    if (this.ocupada || !this.paso.compara) return;
    if (!this._volver()) {
      this._ahora = this.paso.compara.map(meta => this.metas.recordar(meta));
      for (const meta of this.paso.compara) this.metas.hacer(meta);
    }
    this.alCambiar();
  }

  /** Deja de comparar. @returns {boolean} si se estaba comparando */
  _volver() {
    if (!this._ahora) return false;
    for (const volver of this._ahora) volver();
    this._ahora = null;
    return true;
  }

  /** Mira el Synthi. @returns {boolean} si ha cambiado algo de lo que se cuenta */
  comprobar() {
    if (this.ocupada || this.fin || this.comparando) return false;
    const comoVa = () => [this.cumplido, this.parte, ...this.rotos.map(p => `${p.id}/${p.parte}`)].join();
    const antes = comoVa();
    const hechas = this.metasDelPaso.map((meta, i) => {
      const hecho = this.metas.hecho(meta, this._bases[i]);
      if (hecho) this._llegadas[i] = true;
      // Que esté parado cuenta al final, no haberlo estado al empezar
      return hecho || (this._llegadas[i] && !seVigila(meta) && !meta.marcha);
    });
    const falta = hechas.indexOf(false);
    if (falta < 0) this.cumplido = true;
    else if (!this.cumplido) this.parte = falta;
    this.rotos = this._rotos(hechas);
    const cambia = antes !== comoVa();
    if (cambia) this.alCambiar();
    return cambia;
  }

  /** Un pin puesto en este paso donde no era. */
  pinPerdido() {
    if (this.ocupada || this.fin) return null;
    const delPaso = this.metasDelPaso.filter(m => m.pin).map(m => celdaDe(m.pin)).map(({ r, c }) => [r, c]);
    return this.metas.pinPerdido(this.meta, [...this._pines[this.parte], ...delPaso]);
  }

  /** Lo que hay que recordar para seguir otro día. */
  apunte() {
    this._volver();
    return { version: this.tutorial.version, paso: this.paso.id, foto: this._leer() };
  }

  /** Lo que lleva hecho el Synthi hasta el paso `i`, por orden: lo que venía montado y los pasos de antes. */
  _hasta(i) {
    const montado = (de) => (de.monta ?? []).map(meta => ({ id: null, meta, parte: 0 }));
    const { pasos } = this.tutorial;
    return [...montado(this.tutorial), ...pasos.slice(0, i).flatMap(p => [...montado(p), ...this._partes(p)]), ...montado(pasos[i])];
  }

  _partes(paso) {
    return metasDe(paso).map((meta, parte) => ({ id: paso.id, meta, parte }));
  }

  /** De cada mando o pin solo cuenta lo último que lo toca. */
  _rotos(hechas) {
    const deEste = this._partes(this.paso);
    const vistos = new Set(deEste.map(({ meta }) => this.metas.clave(meta)));
    const rotos = this.cumplido ? deEste.filter(({ meta }, i) => !hechas[i] && seVigila(meta)) : [];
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
      if (!estado) for (const { meta } of this._hasta(i)) if (dejaAlgo(meta)) this.metas.hacer(meta);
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
    const metas = this.metasDelPaso;
    // Mirar no pide nada: se puede seguir desde el principio
    this.cumplido = !!metas[0].mira;
    this.rotos = [];
    this.parte = 0;
    this._llegadas = metas.map(() => false);
    this._bases = metas.map(meta => this.metas.leer(meta));
    this._pines = metas.map(meta => this.metas.pines(meta));
  }
}
