/**
 * Qué módulos han de esperar a un pin que aún no está puesto: lo que se les entregue antes de su hora (reproductor.js) sonaría sin él.
 * @module sesion/cables
 */
import { moduloDe } from '../core/lazos.js';

const FAMILIA = { osc: 'osc', salida: 'salida', lp: 'filterLP', hp: 'filterHP', anillo: 'ringMod', env: 'envelopeShaper', gate: 'envelopeShaper', ruido: 'noiseGen' };

/** El módulo de una fila o una columna; también los que solo dan, que en los lazos no cuentan. */
const moduloDelCable = (x) => x && (moduloDe(x) ?? (x.index === undefined ? x.kind : `${x.kind}/${x.index}`));

/** El módulo de una clave de la sesión. */
export function moduloDeClave(clave) {
  const [tipo, cual] = clave.split('/');
  if (tipo === 'tecla') return cual === 'upper' ? 'keyboardUpper' : 'keyboardLower';
  if (tipo === 'octava') return 'octaveFilterBank/0';
  return FAMILIA[tipo] ? `${FAMILIA[tipo]}/${cual - 1}` : null;
}

/** Cómo los llama el que los duerme (core/dormancyManager.js); los osciladores los cuenta desde 0. Los demás no llevan nada al despertar, y las teclas se ponen al día solas. */
const DORMIDO = { osc: 'osc', lp: 'filter-lp', hp: 'filter-hp', anillo: 'ring-mod', ruido: 'noise' };

/** El módulo de una clave, por su nombre para dormirlo; null, si no hace falta. */
export function dormidoDeClave(clave) {
  const [tipo, cual] = clave.split('/');
  if (tipo === 'octava') return 'panel2-octave-filter-bank';
  return DORMIDO[tipo] ? `${DORMIDO[tipo]}-${tipo === 'osc' ? cual - 1 : cual}` : null;
}

/** Lo que está por poner, y quién ha de esperarlo. */
export class Espera {
  /** @param {{ audio?: object, control?: object }} matrices - sus mapas de filas y columnas, y los pines puestos (panelRouting.js) */
  constructor(matrices) {
    this._matrices = matrices;
    /** De qué módulo a cuál va cada cable, puesto o por poner */
    this._cables = null;
    this._esperan = new Set();
  }

  espera(modulo) { return this._esperan.has(modulo); }

  /** Un pin por poner o por quitar. */
  pin({ matriz, r, c }) {
    const m = this._matrices[matriz], destino = m?.destMap?.get(c);
    const de = moduloDelCable(m?.sourceMap?.get(r)), a = moduloDelCable(destino);
    if (!de || !a) return;
    this._puestos().push([de, a]);
    this.modulo(de);
    // A una salida se le suma algo más: la nota que ya va a ella no lo necesita, pero su nivel sí espera
    if (destino.kind === 'outputBus') this._esperan.add(a);
    else this.modulo(a);
  }

  /** Algo de un módulo que no admite hora: esperan él y los que llegan a él. */
  modulo(cual) {
    const llegan = new Set([cual]);
    for (const m of llegan) for (const [de, a] of this._puestos()) if (a === m && de) llegan.add(de);
    for (const m of llegan) this._esperan.add(m);
  }

  _puestos() {
    return this._cables ??= Object.values(this._matrices).flatMap(({ sourceMap, destMap, connections } = {}) => Object.keys(connections ?? {}).map((clave) => {
      const [r, c] = clave.split(':').map(Number);
      return [moduloDelCable(sourceMap?.get(r)), moduloDelCable(destMap?.get(c))];
    }));
  }
}
