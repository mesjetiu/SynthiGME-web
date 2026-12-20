/**
 * La pantalla de carga (#splash en index.html): el icono, el nombre y una barra que avanza con lo
 * cargado de verdad. Se quita cuando detrás está todo (la sala, el mueble, los siete paneles y los
 * mandos en relieve del 7), no a un tiempo fijo: lo que lleva cargado lo dice la vista general
 * (`carga()` de ui/vistaHibrida.js). Sin WebGL, o en el modo de ventanas, al acabar el arranque.
 *
 * Si algo se atasca, se quita igual y se enseña lo que haya: cuenta el tiempo SIN AVANZAR y no el
 * total, para que un equipo o una red lentos no la pierdan a medias.
 *
 * Al quitarse avisa con el suceso `synth:escenaLista` en `document` y deja `window.synthEscenaLista`
 * con el motivo, para quien llegue después: es lo que tiene que esperar un envoltorio con su propia
 * pantalla de arranque (Capacitor) para quitar la suya.
 */

import { createLogger } from '../utils/logger.js';

const log = createLogger('PantallaCarga');

/**
 * Sin que avance nada en este tiempo, algo ha fallado: se enseña lo que haya. Un equipo seis veces
 * más lento llega a estar 4 s sin avanzar (design/primera-visita/escena_lista.mjs).
 */
export const ATASCO_MS = 12000;
/** Lo que dura el fundido; el mismo que en main.css (.splash). */
export const FUNDIDO_MS = 250;
/** Cada cuánto se mira lo cargado. */
const CADA_MS = 40;
/** La parte de la barra que es del arranque; el resto, de la escena. */
export const PARTE_ARRANQUE = 0.2;

/**
 * @param {Object} o
 * @param {() => ({carga: Function, tarjetaAlDia: Function, activa: Function}|null)} o.escena la vista general, si la hay
 * @param {Document} [o.doc]
 * @param {number} [o.atascoMs]
 */
export function crearPantallaCarga({ escena, doc = document, atascoMs = ATASCO_MS }) {
  const splash = doc.getElementById('splash');
  const barra = splash?.querySelector('.splash__barra');
  const ventana = doc.defaultView;
  let hecho = 0;
  let quitada = null;

  /** @param {number} parte de 0 a 1; nunca retrocede */
  function poner(parte) {
    if (!(parte > hecho)) return false;
    hecho = Math.min(1, parte);
    barra?.setAttribute('aria-valuenow', String(Math.round(hecho * 100)));
    if (barra?.firstElementChild) barra.firstElementChild.style.transform = `scaleX(${hecho.toFixed(3)})`;
    return true;
  }

  const espera = (ms) => new Promise(r => setTimeout(r, ms));
  /** Dos fotogramas: lo último que se ha pintado, ya en pantalla. */
  const fotogramas = () => new Promise(r => ventana.requestAnimationFrame(() => ventana.requestAnimationFrame(r)));

  /** @returns {Promise<string>} por qué se puede quitar ya */
  async function esperarLaEscena() {
    let ultimoAvance = performance.now();
    let asentando = false;
    let asentada = false;
    while (true) {
      const vista = escena();
      if (!vista?.activa()) return 'sin-escena';
      const { hechas, total, entera } = vista.carga();
      if (poner(PARTE_ARRANQUE + (1 - PARTE_ARRANQUE) * (hechas / total))) ultimoAvance = performance.now();
      if (!entera) asentada = false;
      else if (asentada) return 'lista';
      else if (!asentando) {
        // Está todo mandado: falta que la tarjeta acabe con ello y se vea
        asentando = true;
        vista.tarjetaAlDia().then(fotogramas).then(() => { asentada = true; asentando = false; });
      }
      if (performance.now() - ultimoAvance > atascoMs) {
        log.error(`La escena no avanza (${hechas} de ${total}): se enseña lo que hay`);
        return 'atasco';
      }
      await espera(CADA_MS);
    }
  }

  /** @returns {Promise<string>} cuando ya no está */
  function quitar(motivo) {
    quitada ??= (async () => {
      if (splash) {
        poner(1);
        splash.classList.add('splash--hidden');
        await espera(FUNDIDO_MS);
        splash.remove();
      }
      ventana.synthEscenaLista = motivo;
      doc.dispatchEvent(new ventana.CustomEvent('synth:escenaLista', { detail: { motivo } }));
      log.info(`Escena a la vista (${motivo})`);
      return motivo;
    })();
    return quitada;
  }

  return {
    /** El arranque, de 0 a 1. */
    arrancando: (parte) => { poner(parte * PARTE_ARRANQUE); },
    /** El arranque ha acabado: se quita en cuanto la escena esté entera. */
    quitarCuandoEste: async () => quitar(await esperarLaEscena()),
    /** Ya, sin esperar a nada (el arranque ha fallado). */
    quitar
  };
}
