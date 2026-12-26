/**
 * La pantalla de carga (#splash en index.html): el Synthi a línea, donde se enciende cada pieza y cada
 * panel cuando ya está hecho, con lo que él es (utils/vidaDeCarga.js, que pinta ui/lienzoDeCarga.js); y debajo, el
 * nombre, lo que está haciendo y la línea, con lo cargado de verdad: empieza plana y cada panel le suma su armónico.
 * Se quita cuando detrás está todo (la sala, el mueble, los siete paneles y los mandos en relieve del 7), no a un tiempo fijo: lo que lleva cargado lo dice la vista general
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
import { dibujoDeCarga, estiloDeCarga } from '../utils/dibujoCarga.js';
import { crearLienzoDeCarga } from './lienzoDeCarga.js';
import { getInclinacionPupitre, INCLINACION_POR_DEFECTO } from '../utils/muebleState.js';
import { calcularMueble } from '../utils/muebleGeometry.js';

const log = createLogger('PantallaCarga');

/**
 * Sin que avance nada en este tiempo, algo ha fallado: se enseña lo que haya. Un equipo seis veces
 * más lento llega a estar 4 s sin avanzar (design/primera-visita/escena_lista.mjs).
 */
export const ATASCO_MS = 12000;
/** Y en este, se dice que tarda (menos que el tope, más que lo que un equipo lento está parado). */
export const TARDA_MS = 6000;
/** Lo que dura el fundido; el mismo que en main.css (.splash). */
export const FUNDIDO_MS = 250;
/** Cada cuánto se mira lo cargado. */
const CADA_MS = 50;
/** La parte de la barra que es del arranque; el resto, de la escena. */
export const PARTE_ARRANQUE = 0.2;

/**
 * @param {Object} o
 * @param {() => ({carga: Function, tarjetaAlDia: Function, activa: Function}|null)} o.escena la vista general, si la hay
 * @param {Document} [o.doc]
 * @param {(clave: string, datos?: Object) => string} [o.t] los rótulos
 * @param {number} [o.atascoMs]
 * @param {number} [o.tardaMs]
 */
export function crearPantallaCarga({ escena, doc = document, t = (clave) => clave, atascoMs = ATASCO_MS, tardaMs = TARDA_MS }) {
  const splash = doc.getElementById('splash');
  const barra = splash?.querySelector('.splash__barra');
  const ventana = doc.defaultView;
  const linea = splash?.querySelector('.splash__paso');
  const dibujo = splash?.querySelector('.splash__dibujo');
  let hecho = 0;
  let quitada = null;

  // El de index.html lleva la inclinación de fábrica: con otra en Ajustes no caería encima de la escena
  const g = calcularMueble({ inclinacion: getInclinacionPupitre() });
  if (dibujo && getInclinacionPupitre() !== INCLINACION_POR_DEFECTO) {
    dibujo.setAttribute('viewBox', `0 0 ${Math.round(g.anchoTotal)} ${Math.round(g.altoConPie)}`);
    dibujo.innerHTML = dibujoDeCarga(g);
    dibujo.parentElement.setAttribute('style', estiloDeCarga(g));
  }
  const piezas = new Map([...dibujo?.querySelectorAll('[data-pieza]') ?? []].map(el => [el.dataset.pieza, el]));

  // Lo vivo, encima del dibujo
  const vida = dibujo && barra ? crearLienzoDeCarga({ dibujo, barra, g }) : null;

  const encender = (ids, clase = 'lista') => {
    for (const id of ids) {
      const pieza = piezas.get(id);
      if (!pieza || pieza.classList.contains(clase)) continue;
      pieza.classList.add(clase);
      if (clase === 'lista') vida?.llegar(id);
    }
  };

  function decir(texto) { if (linea && linea.textContent !== texto) linea.textContent = texto; }

  /** Lo que está haciendo la escena: lo primero que falte. */
  function pasoDeLaEscena({ paneles, fondosAcabados, perdidas }, parada) {
    let texto = t('splash.controls');
    if (!fondosAcabados && (paneles.n === 0 || paneles.n === paneles.total)) texto = t('splash.room');
    else if (paneles.n < paneles.total) texto = t('splash.photos', paneles);
    if (parada) return `${texto}. ${t('splash.slow')}`;
    return perdidas.length ? `${texto}. ${t('splash.lost')}` : texto;
  }

  /** @param {number} parte de 0 a 1; nunca retrocede */
  function poner(parte) {
    if (!(parte > hecho)) return false;
    hecho = Math.min(1, parte);
    barra?.setAttribute('aria-valuenow', String(Math.round(hecho * 100)));
    vida?.avanzar(hecho);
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
    let alAsentar = null;
    while (true) {
      const vista = escena();
      if (!vista?.activa()) {
        // Sin escena que esperar, los paneles ya están montados en la página
        for (const pieza of piezas.values()) pieza.classList.add('lista');
        return 'sin-escena';
      }
      const estado = vista.carga();
      const { hechas, total, entera } = estado;
      encender(estado.listas);
      encender(estado.perdidas, 'perdida');
      if (poner(PARTE_ARRANQUE + (1 - PARTE_ARRANQUE) * (hechas / total))) ultimoAvance = performance.now();
      decir(pasoDeLaEscena(estado, performance.now() - ultimoAvance > tardaMs));
      if (!entera) asentada = false;
      else if (asentada) return 'lista';
      else if (!asentando) {
        // Está todo mandado: falta que la tarjeta acabe con ello y se vea
        asentando = true;
        alAsentar = vista.tarjetaAlDia().then(fotogramas).then(() => { asentada = true; asentando = false; });
      }
      if (performance.now() - ultimoAvance > atascoMs) {
        log.error(`La escena no avanza (${hechas} de ${total}): se enseña lo que hay`);
        return 'atasco';
      }
      // Asentada, se mira ya: sin esperar a la vuelta siguiente
      await Promise.race([espera(CADA_MS), asentando ? alAsentar : null].filter(Boolean));
    }
  }

  /** @returns {Promise<string>} cuando ya no está */
  function quitar(motivo) {
    quitada ??= (async () => {
      if (splash) {
        poner(1);
        splash.classList.add('splash--hidden');
        vida?.cerrar();
        await espera(FUNDIDO_MS);
        splash.remove();
        vida?.quitar();
      }
      ventana.synthEscenaLista = motivo;
      doc.dispatchEvent(new ventana.CustomEvent('synth:escenaLista', { detail: { motivo } }));
      log.info(`Escena a la vista (${motivo})`);
      return motivo;
    })();
    return quitada;
  }

  return {
    /** El arranque, de 0 a 1, y lo que se pone a hacer. */
    arrancando: (parte, paso) => { poner(parte * PARTE_ARRANQUE); if (paso) decir(t(paso)); },
    /** El arranque ha acabado: se quita en cuanto la escena esté entera. */
    quitarCuandoEste: async () => quitar(await esperarLaEscena()),
    /** Ya, sin esperar a nada (el arranque ha fallado). */
    quitar
  };
}
