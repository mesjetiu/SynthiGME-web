/**
 * La `meta` de un paso, sobre el Synthi de verdad: qué hay que tocar, si está hecho y cómo se hace.
 * Sin DOM: se prueba en Node.
 *
 * @module tutoriales/metas
 */

import { mandosDe } from '../sala/mandos.js';
import { celdaDe, numerosDe } from './filas.js';
import { moduloDe } from './modulos.js';
import { isFaderLinearResponseEnabled } from '../utils/voltageConstants.js';

/** Holgura al comparar valores de mandos, que vienen de sumar arrastres. */
const HOLGURA = 1e-6;
const CUANTO = 0.5;

/** De qué matriz de la app es cada una. */
const MATRICES = { audio: (app) => app.largeMatrixAudio, control: (app) => app.largeMatrixControl };

/** ¿Hay que avisar si deja de estar como pide? Mirar y jugar, no; lo montado sin `entre`, tampoco. */
export const seVigila = (meta) => !!(meta.pin || meta.entre || 'es' in meta);

/** Las metas de los tutoriales, sobre este Synthi. */
export class Metas {
  constructor(app) {
    this._app = app;
    this._mandos = mandosDe(app);
  }

  /** La meta tal como toca aquí y ahora (la respuesta de los faders). */
  _afinar(meta) {
    return meta.log && !isFaderLinearResponseEnabled() ? { ...meta, ...meta.log } : meta;
  }

  /** @returns {import('../sala/mandos.js').Mando|undefined} */
  mando(meta) {
    return this._mandos.get(meta.mando ?? meta.mover);
  }

  matriz(nombre) {
    return MATRICES[nombre](this._app);
  }

  /** De qué trata: dos pasos sobre lo mismo dan la misma clave. */
  clave(meta) {
    if (meta.mira) return `mira/${meta.mira}`;
    if (meta.pin) {
      const p = celdaDe(meta.pin);
      return `pin/${p?.matriz}/${p?.r}:${p?.c}`;
    }
    return meta.mando ?? meta.mover;
  }

  /** ¿Hay en este Synthi lo que pide? */
  existe(meta) {
    if (meta.mira) return !!moduloDe(meta.mira);
    if (!meta.pin) return !!this.mando(meta);
    return !!celdaDe(meta.pin) && !!this.matriz(meta.pin[0]);
  }

  /** Cómo está ahora el mando, para saber luego si se ha movido. */
  leer(meta) {
    return meta.pin || meta.mira ? null : this.mando(meta).leer();
  }

  /** @param {*} [base] en las de mover, el valor de cuando empezó el paso */
  hecho(meta, base) {
    const m = this._afinar(meta);
    if (m.mira) return true;
    if (m.pin) {
      const { matriz, r, c } = celdaDe(m.pin);
      return this.matriz(matriz).pinesPuestos().some(([x, y]) => x === r && y === c);
    }
    const v = this.mando(m).leer();
    if (m.mover) return Math.abs(v - base) >= (m.cuanto ?? CUANTO) - HOLGURA;
    if (m.entre) return v >= m.entre[0] - HOLGURA && v <= m.entre[1] + HOLGURA;
    return 'es' in m ? v === m.es : Math.abs(v - m.poner) <= HOLGURA;
  }

  /** El valor en que «Hazlo por mí» deja el mando (nada, si es un pin). */
  destino(meta) {
    const m = this._afinar(meta);
    if (m.pin) return undefined;
    if (!m.mover) return m.poner ?? m.es;
    const lejos = (v) => Math.abs(v - this.leer(m));
    return lejos(m.a) >= lejos(m.de) ? m.a : m.de;
  }

  /** Deja hecho el paso, de golpe. */
  hacer(meta) {
    if (meta.mira) return;
    if (meta.pin) {
      const { matriz, r, c } = celdaDe(meta.pin);
      this.matriz(matriz).ponerPin(r, c);
      return;
    }
    this.mando(meta).poner(this.destino(meta));
  }

  /**
   * Un pin puesto donde no era, mientras no esté el bueno.
   * @returns {{fila:number, columna:number}|null}
   */
  pinPerdido(meta, antes = []) {
    if (!meta.pin || this.hecho(meta)) return null;
    const { matriz } = celdaDe(meta.pin);
    const estaban = new Set(antes.map(([r, c]) => `${r}:${c}`));
    const otro = this.matriz(matriz).pinesPuestos().filter(([r, c]) => !estaban.has(`${r}:${c}`)).at(-1);
    return otro ? numerosDe(matriz, otro[0], otro[1]) : null;
  }

  /** Los pines que hay al empezar un paso de poner un pin. */
  pines(meta) {
    return meta.pin ? this.matriz(meta.pin[0]).pinesPuestos() : [];
  }
}
