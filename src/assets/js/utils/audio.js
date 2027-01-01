/**
 * Utilidades de audio genéricas
 * @module utils/audio
 */

import { conHora, estaCallado } from './aSuHora.js';
import { deGolpe } from './deGolpe.js';
import { tocarLatido } from './latido.js';
import { createLogger } from './logger.js';
import { reportError } from './errorHandler.js';
import { trackEvent as telemetryTrackEvent } from './telemetry.js';
import { STORAGE_KEYS, isMobileDevice } from './constants.js';

const log = createLogger('Audio');

/**
 * Desconecta un nodo de audio de forma segura, ignorando errores
 * si el nodo ya fue desconectado o es inválido.
 * 
 * @param {AudioNode|null|undefined} node - Nodo a desconectar
 * @returns {boolean} true si se desconectó, false si no había nada que desconectar
 */
export function safeDisconnect(node) {
  if (!node || typeof node.disconnect !== 'function') {
    return false;
  }
  try {
    node.disconnect();
    return true;
  } catch {
    // El nodo ya estaba desconectado o hubo un error esperado
    return false;
  }
}

/**
 * Desconecta múltiples nodos de audio de forma segura.
 * 
 * @param {...(AudioNode|null|undefined)} nodes - Nodos a desconectar
 * @returns {number} Cantidad de nodos que se desconectaron exitosamente
 */
export function safeDisconnectAll(...nodes) {
  return nodes.reduce((count, node) => count + (safeDisconnect(node) ? 1 : 0), 0);
}

/**
 * Envía un mensaje al port de un AudioWorkletNode de forma segura.
 * No hace nada si el nodo o su port no están disponibles.
 *
 * @param {AudioWorkletNode|null|undefined} node    - Nodo worklet destino
 * @param {object}                          message - Mensaje a enviar
 */
export function sendWorkletMessage(node, message) {
  if (!node?.port || estaCallado()) return;
  // El que suaviza por su cuenta ha de saber que esta vez no lo mueve una mano
  node.port.postMessage(conHora(node, deGolpe() ? { ...message, deGolpe: deGolpe() } : message));
  tocarLatido(node);
}

/**
 * Añade un handler `processorerror` a un AudioWorkletNode para detectar
 * fallos en tiempo de ejecución del worklet processor.
 * 
 * Cuando un worklet lanza una excepción en su método process(), el navegador
 * deja de invocarlo silenciosamente. Este handler captura ese evento,
 * lo loguea y lo reporta al errorHandler global.
 * 
 * @param {AudioWorkletNode} node - Nodo al que añadir el handler
 * @param {string} processorName - Nombre descriptivo del procesador (para logs)
 * @returns {AudioWorkletNode} El mismo nodo (para encadenar)
 */
export function attachProcessorErrorHandler(node, processorName) {
  if (!node || typeof node.addEventListener !== 'function') return node;
  
  node.addEventListener('processorerror', (event) => {
    const message = `AudioWorklet "${processorName}" falló en runtime`;
    log.error(message, event);
    reportError(message, {
      source: `worklet:${processorName}`,
      type: 'processorerror'
    });
    telemetryTrackEvent('worklet_crash', { processor: processorName });
  });
  
  return node;
}

/**
 * ¿Está el contexto parado pero se puede reanudar? Safari usa además «interrupted»
 * (una llamada, los auriculares, otra app con el sonido): mirando sólo «suspended»,
 * el Synthi se quedaba mudo hasta recargar.
 * @param {AudioContext|null|undefined} ctx
 * @returns {boolean}
 */
export function estaParado(ctx) {
  return ctx?.state === 'suspended' || ctx?.state === 'interrupted';
}

/** Lo que se le da al sonido para arrancar tras el primer gesto: a un altavoz Bluetooth dormido le cuesta. */
const ARRANCAR_MS = 4000;
const sinSalida = new WeakSet();

/** ¿Se ha intentado que suene, con gesto y todo, y no ha arrancado? */
export function noHayPorDonde(ctx) {
  return estaParado(ctx) && sinSalida.has(ctx);
}

/**
 * Reanuda el sonido sin quedarse esperando para siempre. Antes del primer gesto se espera, que el navegador no
 * deja sonar; pero en un ordenador sin tarjeta, `resume()` en Firefox ni se cumple ni falla, y todo lo que
 * esperaba detrás (cargar un sonido, empezar un tutorial) no llegaba nunca. Avisa con `synth:sinSalida` y, si
 * después arranca, con `synth:conSalida`.
 * @param {AudioContext} ctx
 * @returns {Promise<boolean>} si ha arrancado
 */
export async function reanudar(ctx) {
  let acabado = false;
  const reanudado = Promise.resolve(ctx.resume()).catch(() => {}).finally(() => { acabado = true; });
  if (sinSalida.has(ctx)) return !estaParado(ctx);
  const rendirse = (async () => {
    for (let queda = ARRANCAR_MS; queda > 0 && !acabado;) {
      await new Promise(r => setTimeout(r, 100));
      if (globalThis.navigator?.userActivation?.hasBeenActive) queda -= 100;
    }
  })();
  await Promise.race([reanudado, rendirse]);
  if (acabado || ctx.state !== 'suspended' || sinSalida.has(ctx)) return !estaParado(ctx);
  sinSalida.add(ctx);
  log.warn('El sonido no arranca: no hay por dónde sacarlo');
  document.dispatchEvent(new CustomEvent('synth:sinSalida'));
  ctx.addEventListener('statechange', function alArrancar() {
    if (ctx.state !== 'running') return;
    ctx.removeEventListener('statechange', alArrancar);
    sinSalida.delete(ctx);
    document.dispatchEvent(new CustomEvent('synth:conSalida'));
  });
  return false;
}

/**
 * Latencia con la que se crea el AudioContext: la guardada en Ajustes o, si no se ha
 * elegido ninguna, la que toca al aparato. En un móvil, 100 ms: «playback» son allí 20, y con
 * el secuenciador en marcha se oía a saltos (design/coste/LEEME.md).
 * Es el texto que se guarda; al contexto se le da con `comoLatencyHint()`.
 * @returns {string}
 */
export function latenciaElegida() {
  return localStorage.getItem(STORAGE_KEYS.LATENCY_MODE)
    || (isMobileDevice() ? '0.1' : 'interactive');
}

/**
 * Lo guardado, como lo admite `new AudioContext()`: los segundos, en número. Un '0.1' tal cual es un error, no 100 ms.
 * @param {string|number} valor
 * @returns {string|number}
 */
export function comoLatencyHint(valor) {
  const segundos = Number(valor);
  // Con los 16 canales, en bloques enteros del sistema: si no, las dos tarjetas no piden a compás y una suena antes que la otra.
  // Los nombres también: «balanced» eran 480 muestras. Van a 48000 por segundo, las de las tarjetas que pone la aplicación;
  // a otra frecuencia no salen enteros, y el cruce se coloca como puede, sin callar
  if (globalThis.window?.multicanalAPI?.activo) {
    const muestras = segundos * 48000 || { balanced: 1024, playback: 2048 }[valor];
    if (muestras) return (muestras <= 1024 ? 1024 : 2048 * Math.ceil(muestras / 2048)) / 48000;
  }
  return segundos || (['balanced', 'playback'].includes(valor) ? valor : 'interactive');
}
