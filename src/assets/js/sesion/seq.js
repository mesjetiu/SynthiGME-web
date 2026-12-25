/**
 * Los ficheros .seq de la grabadora de eventos del SynthiGME de SuperCollider: una línea por evento, con lo que ha
 * pasado desde el anterior (s), la dirección OSC y su valor. No dicen cómo estaba el Synthi al empezar.
 *
 * Se convierten en una sesión de mensajes OSC, que entran por donde entrarían por la red (osc/oscBridge.js).
 * Lo único que cambia son los nombres que aquí se escriben de otra manera.
 *
 * @module sesion/seq
 */

import { Apuntador, SesionInvalida, comprobar, FORMATO, VERSION, MAX_EVENTOS } from './fichero.js';

const LINEA = /^(\d+(?:\.\d+)?(?:e-?\d+)?)\s+(\/\S+)\s+(.+?)\s*$/i;

export const pareceSeq = (texto) => LINEA.test(texto.slice(0, 400).split('\n').find(l => l.trim()) ?? '');

/** @returns {[string, *]|null} la dirección y el valor de aquí; null si no dice nada */
function traducir(direccion, valor) {
  const teclado = /^\/keyboard\/([12])\/midiEvent$/.exec(direccion);
  if (teclado) {
    const [nota, fuerza, baja] = valor;
    if (!Number.isFinite(nota)) return null;
    const lado = teclado[1] === '1' ? 'upper' : 'lower';
    return baja ? [`/keyboard/${lado}/noteOn`, [nota, fuerza]] : [`/keyboard/${lado}/noteOff`, nota];
  }
  return [direccion
    .replace(/^(\/osc\/\d+\/)(pulse|sine|triangle|sawtooth)\/(level|shape|symmetry)$/, '$1$2$3')
    .replace(/^\/patchA\//, '/audio/').replace(/^\/patchV\//, '/cv/'), valor.length === 1 ? valor[0] : valor];
}

/** @param {string} texto @returns {object} una sesión @throws {SesionInvalida} */
export function leerSeq(texto) {
  const cinta = new Apuntador();
  let s = 0;
  for (const linea of texto.split(/\r?\n/)) {
    if (!linea.trim()) continue;
    const m = LINEA.exec(linea);
    const valor = m?.[3].replace(/[[\]]/g, '').split(/[\s,]+/).filter(Boolean).map(Number);
    if (!m || valor.some(Number.isNaN) || cinta.eventos.length >= MAX_EVENTOS) throw new SesionInvalida('roto');
    s += Number(m[1]);
    const suyo = valor.length || /midiEvent$/.test(m[2]) ? traducir(m[2], valor) : null;
    if (suyo) cinta.apuntar(Math.round(s * 1000), ...suyo, 'osc');
  }
  return comprobar({
    formato: FORMATO, version: VERSION, duracion: Math.round(s * 1000), inicio: null, claves: cinta.claves, eventos: cinta.eventos
  });
}
