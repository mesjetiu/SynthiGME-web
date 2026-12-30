/**
 * La llave del Synthi (panel D, MAINS): encenderlo y apagarlo.
 *
 * Se abre siempre apagado, salvo que en Ajustes se pida otra cosa: todo se monta —la sesión, los pines, los mandos— y se
 * puede mover, pero el motor está parado y no gasta. Encenderlo es un gesto de alguien, y el navegador lo acepta para
 * dejar sonar. Al apagarlo no se pierde nada: al volver a girar la llave está todo como estaba.
 *
 * Solo lo encienden la llave, el menú y su tecla. Lo que llega de fuera (OSC, MIDI, la sala) mueve los mandos de un
 * Synthi apagado, pero no lo enciende.
 *
 * El botón del altavoz es otra cosa: silencia un Synthi encendido. Y el motor de Ajustes, otra: con él quitado, el Synthi
 * se enciende y hace de mando a distancia, sin sonar.
 */

import { guardarAjuste } from './utils/almacen.js';
import { adelantoDeLaLlave } from './core/engine.js';
import { calentarCuando, dejarDeCalentar } from './utils/calentar.js';
import { isEncendido, setEncendido } from './utils/corriente.js';
import { STORAGE_KEYS } from './utils/constants.js';
import { createLogger } from './utils/logger.js';

const log = createLogger('Encendido');

/** Lo que tarda en irse el sonido antes de parar el motor (ms). */
const BAJAR_MS = 260;

let app = null;

export const getEncenderAlAbrir = () => localStorage.getItem(STORAGE_KEYS.ENCENDER_AL_ABRIR) === 'true';
export const setEncenderAlAbrir = (si) => guardarAjuste(STORAGE_KEYS.ENCENDER_AL_ABRIR, !!si);

/** Antes de crear la aplicación: que nada nazca con luz ni sonando. */
export function abrirApagado() {
  setEncendido(getEncenderAlAbrir(), { alMomento: true });
}

/** @param {object} laApp - con su motor y sus paneles ya montados */
export function iniciarEncendido(laApp) {
  app = laApp;
  document.addEventListener('synth:alternarEncendido', (e) => {
    const quiere = e.detail?.encendido ?? !isEncendido();
    (quiere ? encender() : apagar()).catch(err => log.error('La llave:', err));
  });
}

/** Gira la llave. Se llama dentro del toque que la gira: si no, el navegador no deja sonar. */
export async function encender() {
  if (!app || isEncendido()) return;
  const { engine } = app;
  setEncendido(true);
  engine.despertar();
  app._multicanal?.otro.resume().catch(() => {});
  engine.seguirLaLlave();
  // Puede quedar en marcha el arranque de cuando estaba apagado, que no pasa de montar
  const listo = Promise.resolve(app._ensureAudioPromise).then(() => app.ensureAudio());
  calentarAlSonar(listo);
  await listo;
}

/**
 * Que el primer sonido no se atasque (utils/calentar.js). También al abrir, si se abre encendido: entonces `listo` llega con
 * el primer toque. No se espera: el Synthi ya está encendido.
 *
 * Con pines puestos, no: hay un montaje listo para tocar, y calentar deja al sonido con retraso, que en un aparato justo cae
 * encima de la primera nota (design/coste/LEEME.md, «La primera tecla no se atasca»). Se mira al ir a empezar, que la sesión
 * se recupera mientras tanto. No se da por hecho: sin pines, la próxima vez que se gire la llave sí se calienta.
 * @param {Promise} listo - el arranque del sonido
 */
export function calentarAlSonar(listo) {
  if (!app || !isEncendido()) return;
  const { engine } = app;
  calentarCuando(listo, () => (isEncendido() && engine.workletReady && !hayPines() ? engine.audioCtx : null));
}

const hayPines = () => [app.largeMatrixAudio, app.largeMatrixControl].some(m => m?.pinesPuestos().length);

export async function apagar() {
  if (!app || !isEncendido()) return;
  const { engine } = app;
  dejarDeCalentar();
  if (app._recordingEngine?.isRecording) await app._recordingEngine.toggle();
  setEncendido(false);
  engine.seguirLaLlave();
  for (const v of Object.values(app._panel4Data?.voltmeters ?? {})) v?.disconnect?.();
  window.powerAPI?.allowSleep();
  await new Promise(r => { setTimeout(r, BAJAR_MS + 1000 * adelantoDeLaLlave()); });
  if (isEncendido()) return;
  for (const ctx of [engine.audioCtx, app._multicanal?.otro]) {
    if (ctx?.state === 'running') await ctx.suspend().catch(err => log.warn('No se para el motor:', err));
  }
  // La han vuelto a girar mientras se paraba
  if (isEncendido()) {
    engine.despertar();
    app._multicanal?.otro.resume().catch(() => {});
  }
}
