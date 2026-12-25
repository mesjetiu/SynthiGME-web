/**
 * La corriente del Synthi: si está encendido, y las luces que hay. Lo leen el motor de audio, los visores y el mueble.
 *
 * - **Encendido**: lo decide la llave (encendido.js). No se guarda: se abre siempre apagado, salvo que en Ajustes se pida
 *   otra cosa. Aquí vale `true` mientras nadie diga lo contrario, y así cada pieza se puede probar suelta.
 * - **PANEL LIGHTS**, la palanca de al lado: el alumbrado de los paneles. Hace falta que esté encendido.
 * - **La sala**: con luz, o a oscuras, que es como se ven bien los pilotos, las cifras y el tubo.
 *
 * Avisa en document: `synth:encendidoChange` { encendido }, `synth:visoresChange` { lucen } cuando cifras, pilotos y tubo
 * se encienden o se apagan (en el body, la clase `synthi-apagado`), `synth:lucesPuestas` {} al mover una palanca o la luz de la
 * sala, y `synth:lucesChange` {} cada vez que cambia lo que se ve (en cada fotograma mientras suben o bajan).
 *
 * Sin dependencias de la interfaz.
 */

import { STORAGE_KEYS } from './constants.js';

/** Lo que tardan en subir y en bajar las luces de los paneles, y lo que esperan al encender (ms). */
const SUBE_MS = 900;
const BAJA_MS = 350;
const ESPERA_MS = 250;
const SALA_MS = 600;

/**
 * Cuánta luz (lineal, de 0 a 1) le llega a cada sitio, sumando la de la sala y la de los paneles. Con la sala encendida y
 * los paneles sin su luz, el armario se queda en algo más de la mitad; a oscuras, las tiras alumbran lo suyo y se
 * derraman un poco por el pupitre.
 */
const REPARTO = Object.freeze({
  armario: { sala: 0.55, paneles: 0.45, aOscuras: 0.72 },
  regleta: { sala: 0.55, paneles: 0.45, aOscuras: 0.3 },
  pupitre: { sala: 1, paneles: 0, aOscuras: 0.12 },
  mueble: { sala: 1, paneles: 0, aOscuras: 0.07 },
  sala: { sala: 1, paneles: 0, aOscuras: 0.025 }
});
/** Nunca negro del todo: lo que se cuela por la puerta. */
const PENUMBRA = 0.012;

const leer = (clave) => { try { return globalThis.localStorage?.getItem(clave) ?? null; } catch { return null; } };
const escribir = (clave, valor) => { try { globalThis.localStorage?.setItem(clave, String(valor)); } catch { /* sin almacenamiento */ } };
function avisar(nombre, detail = {}) {
  try { globalThis.document?.dispatchEvent(new CustomEvent(nombre, { detail })); } catch { /* sin document */ }
}

let encendido = true;
/** Las cifras y los pilotos tardan un poco más que la luz de los voltímetros (ms). */
const VISORES_MS = 650;
let visores = true;
let esperaVisores = null;
/** Lo que alumbra ahora cada cosa, de 0 a 1. */
const nivel = { paneles: null, sala: null };
const quiere = () => ({ paneles: encendido && getPanelLights() ? 1 : 0, sala: isSalaAOscuras() ? 0 : 1 });

/** Lo que alumbra cada cosa; la primera vez, lo que le toque. */
function deAhora() {
  const q = quiere();
  nivel.paneles ??= q.paneles;
  nivel.sala ??= q.sala;
  return nivel;
}

export const isEncendido = () => encendido;

/** ¿Lucen ya las cifras, los pilotos y el tubo? Medio segundo después de girar la llave. */
export const lucenLosVisores = () => visores;
function ponerVisores(lucen) {
  if (visores === lucen) return;
  visores = lucen;
  globalThis.document?.body?.classList?.toggle('synthi-apagado', !lucen);
  avisar('synth:visoresChange', { lucen });
}

/** @param {boolean} [alMomento] sin que suban ni bajen (al abrir) */
export function setEncendido(valor, { alMomento = false } = {}) {
  const v = !!valor;
  if (v === encendido) return;
  deAhora();
  encendido = v;
  clearTimeout(esperaVisores);
  if (v && !alMomento) esperaVisores = setTimeout(() => ponerVisores(true), VISORES_MS);
  else ponerVisores(v);
  ir('paneles', alMomento ? 0 : v ? SUBE_MS : BAJA_MS, v && !alMomento ? ESPERA_MS : 0);
  avisar('synth:encendidoChange', { encendido: v });
}

/** La palanca PANEL LIGHTS: subida, de serie. */
export const getPanelLights = () => leer(STORAGE_KEYS.PANEL_LIGHTS) !== 'false';
export function setPanelLights(puesta) {
  if (!!puesta === getPanelLights()) return;
  deAhora();
  escribir(STORAGE_KEYS.PANEL_LIGHTS, !!puesta);
  ir('paneles', puesta ? SUBE_MS / 2 : BAJA_MS);
  avisar('synth:lucesPuestas');
}

export const isSalaAOscuras = () => leer(STORAGE_KEYS.SALA_A_OSCURAS) === 'true';
export function setSalaAOscuras(si) {
  if (!!si === isSalaAOscuras()) return;
  deAhora();
  escribir(STORAGE_KEYS.SALA_A_OSCURAS, !!si);
  ir('sala', SALA_MS);
  avisar('synth:lucesPuestas');
}

const enMarcha = {};
/** Lleva una luz adonde le toca, en `ms`. Sin fotogramas (una prueba, la página escondida), de golpe. */
function ir(que, ms, espera = 0) {
  const { requestAnimationFrame: pedir, cancelAnimationFrame: dejar, document: doc } = globalThis;
  if (enMarcha[que]) { dejar?.(enMarcha[que]); enMarcha[que] = 0; }
  const de = nivel[que];
  const a = quiere()[que];
  const quieto = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches;
  if (!ms || quieto || !pedir || doc?.hidden) {
    nivel[que] = a;
    avisar('synth:lucesChange');
    return;
  }
  let empieza = null;
  const paso = (ahora) => {
    empieza ??= ahora + espera;
    const t = Math.min(1, Math.max(0, (ahora - empieza) / ms));
    nivel[que] = de + (a - de) * t * t * (3 - 2 * t);
    enMarcha[que] = t < 1 ? pedir(paso) : 0;
    if (t > 0) avisar('synth:lucesChange');
  };
  enMarcha[que] = pedir(paso);
}

/**
 * Cuánto se ve de cada sitio del Synthi, de 0 a 1: lo que hay que multiplicar a su color. La luz es lineal y el navegador
 * mezcla en sRGB, así que ya va con su curva.
 * @returns {{armario:number, regleta:number, pupitre:number, mueble:number, sala:number}}
 */
export function luces() {
  const { paneles, sala } = deAhora();
  return Object.fromEntries(Object.entries(REPARTO).map(([sitio, r]) => {
    const deLaSala = PENUMBRA + (1 - PENUMBRA) * r.sala * sala;
    const luz = deLaSala + paneles * (r.paneles * sala + r.aOscuras * (1 - sala));
    const factor = Math.min(1, luz) ** (1 / 2.2);
    return [sitio, factor > 0.999 ? 1 : factor];
  }));
}
