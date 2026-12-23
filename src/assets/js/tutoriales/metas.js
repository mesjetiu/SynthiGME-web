/**
 * La `meta` de un paso, sobre el Synthi de verdad: qué hay que tocar, si está hecho y cómo se hace.
 * Sin DOM: se prueba en Node.
 *
 * @module tutoriales/metas
 */

import { mandosDe } from '../sala/mandos.js';
import { compilePanelBlueprintMappings } from '../core/blueprintMapper.js';
import panel5 from '../panelBlueprints/panel5.audio.blueprint.js';
import panel6 from '../panelBlueprints/panel6.control.blueprint.js';
import { isFaderLinearResponseEnabled } from '../utils/voltageConstants.js';

/** Holgura al comparar valores de mandos, que vienen de sumar arrastres. */
const HOLGURA = 1e-6;
const CUANTO = 0.5;

/** De lo que dice un tutorial a lo que dicen los blueprints de las matrices. */
const casa = {
  origen: ({ osc, salida }) => (s) => s.kind === 'panel3Osc' && s.oscIndex === osc - 1 && s.channelId === salida,
  destino: ({ canal }) => (d) => d.kind === 'outputBus' && d.bus === canal
};

const MATRICES = {
  audio: { panel: 'panel-5', blueprint: panel5, de: (app) => app.largeMatrixAudio },
  control: { panel: 'panel-6', blueprint: panel6, de: (app) => app.largeMatrixControl }
};
for (const m of Object.values(MATRICES)) m.mapas = compilePanelBlueprintMappings(m.blueprint);

/**
 * El pin de una meta: su celda (índices de la matriz) y sus números, los de la serigrafía.
 * @returns {{matriz:string, panel:string, r:number, c:number, fila:number, columna:number}|null} null si no existe
 */
export function celdaDe([matriz, origen, destino]) {
  const m = MATRICES[matriz];
  if (!m) return null;
  const [o, d] = [casa.origen(origen), casa.destino(destino)];
  const r = [...m.mapas.sourceMap].find(([, s]) => o(s))?.[0];
  const c = [...m.mapas.destMap].find(([, x]) => d(x))?.[0];
  if (r === undefined || c === undefined) return null;
  return {
    matriz, panel: m.panel, r, c,
    fila: m.blueprint.sources.find(s => o(s.source)).rowSynth,
    columna: m.blueprint.destinations.find(x => d(x.dest)).colSynth
  };
}

/** Los números de la serigrafía de una celda, o null si ahí no hay nada escrito. */
export function numerosDe(matriz, r, c) {
  const { blueprint, mapas } = MATRICES[matriz];
  const [s, d] = [mapas.sourceMap.get(r), mapas.destMap.get(c)];
  const fila = blueprint.sources.find(x => x.source === s)?.rowSynth;
  const columna = blueprint.destinations.find(x => x.dest === d)?.colSynth;
  return fila === undefined || columna === undefined ? null : { fila, columna };
}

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
    return MATRICES[nombre].de(this._app);
  }

  /** De qué trata: dos pasos sobre lo mismo dan la misma clave. */
  clave(meta) {
    if (meta.pin) {
      const p = celdaDe(meta.pin);
      return `pin/${p?.matriz}/${p?.r}:${p?.c}`;
    }
    return meta.mando ?? meta.mover;
  }

  /** ¿Hay en este Synthi lo que pide? */
  existe(meta) {
    if (!meta.pin) return !!this.mando(meta);
    return !!celdaDe(meta.pin) && !!this.matriz(meta.pin[0]);
  }

  /** Cómo está ahora el mando, para saber luego si se ha movido. */
  leer(meta) {
    return meta.pin ? null : this.mando(meta).leer();
  }

  /** @param {*} [base] en las de mover, el valor de cuando empezó el paso */
  hecho(meta, base) {
    const m = this._afinar(meta);
    if (m.pin) {
      const { matriz, r, c } = celdaDe(m.pin);
      return this.matriz(matriz).pinesPuestos().some(([x, y]) => x === r && y === c);
    }
    const v = this.mando(m).leer();
    if (m.mover) return Math.abs(v - base) >= (m.cuanto ?? CUANTO) - HOLGURA;
    if (m.entre) return v >= m.entre[0] - HOLGURA && v <= m.entre[1] + HOLGURA;
    return v === m.es;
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
