/**
 * El pupitre como una sola imagen (vista de mueble).
 *
 * Por qué (ESTRATEGIA-PLATAFORMAS.md, «La vista de mueble en Firefox» y
 * «Arreglo 3»): Firefox vuelve a componer en cada fotograma, con su
 * perspectiva, todo lo que lleva una transformación 3D cuando una PiP pasa
 * por encima: primero eran los cientos de nodos de los paneles, y con ellos
 * ya en un mapa de bits, el propio mapa de bits. Así que aquí no hay 3D: la
 * perspectiva se pinta en el lienzo, una vez, fila a fila.
 *
 * Cómo:
 * - Un lienzo oculto lleva el pupitre plano (desplegado): el fondo (madera,
 *   cuero, huecos), la instantánea de cada panel del pupitre
 *   (utils/instantaneaPanel.js) en su hueco y, en el hueco de un panel
 *   desplegado, su nombre tenue.
 * - El lienzo visible (la pieza del pupitre, un <canvas> plano en su caja
 *   proyectada) recibe ese pupitre en perspectiva: una inclinación sobre el
 *   eje horizontal lleva cada fila a una fila de la pantalla, agrandada en
 *   horizontal hacia el centro (muebleGeometry: filaDelPupitre y
 *   escalaDeFila). Es exacto: la misma cuenta que hace el navegador.
 * - El panel vivo sigue en su sitio (recibe el toque que lo despliega), pero
 *   con la clase `en-lienzo` no se pinta (content-visibility: hidden) mientras
 *   su instantánea esté pintada. Si aún no la hay, se ve el panel vivo, como
 *   antes.
 * - El estado sigue siendo el real: cualquier cambio dentro de un panel
 *   (mandos, pines, interruptores, desde la PiP, un patch, MIDI u OSC) lo
 *   marca y su instantánea se rehace poco después.
 * - Un panel desplegado no está en el pupitre: se pinta su hueco (el del
 *   fondo) y, al volver, su instantánea se rehace antes de ocultarlo.
 * - El resaltado del flujo de señal no entra en las instantáneas: va en unas
 *   capas encima, que laten (ui/pupitreHalo.js). Encenderlo o apagarlo no
 *   rehace ninguna.
 */

import { PANELES_PUPITRE, cajaProyectada, filaDelPupitre, escalaDeFila } from '../utils/muebleGeometry.js';
import { crearFotografo } from '../utils/instantaneaPanel.js';
import {
  CAPAS, esSoloResaltado, quitarResaltado, formasDelPanel, formasDeCapa,
  filasDeFormas, pintarFormas, coloresDelResaltado
} from './pupitreHalo.js';
import { createLogger } from '../utils/logger.js';

const log = createLogger('PupitreLienzo');

/** Espera tras un cambio antes de rehacer la instantánea (agrupa los cambios seguidos). */
export const DEMORA_MS = 120;
/** Mínimo entre dos instantáneas del mismo panel (un LED que parpadea no lo rehace sin parar). */
export const INTERVALO_MIN_MS = 400;
/** Si una instantánea falla, cuántas veces y cada cuánto se reintenta antes de darlo por error. */
export const REINTENTOS = 2;
const REINTENTO_MS = 1000;

/**
 * @param {Object} opciones
 * @param {HTMLElement} opciones.inner #viewportInner
 * @param {string} opciones.fondoUrl imagen del pupitre sin paneles
 * @param {() => any} opciones.getGeometria la de muebleGeometry.calcularMueble
 * @param {() => boolean} opciones.activo si la vista de mueble está puesta
 * @param {number} [opciones.escala] resolución del lienzo respecto a los px de la web
 * @param {{fotografiar: Function}} [opciones.fotografo]
 * @param {Document} [opciones.doc]
 */
export function crearLienzoPupitre({
  inner, fondoUrl, getGeometria, activo,
  escala = 1, fotografo = null, doc = document
}) {
  const lienzo = doc.createElement('canvas');
  lienzo.className = 'mueble-pieza mueble-pupitre';
  lienzo.setAttribute('aria-hidden', 'true');
  const ctx = safeContext(lienzo);
  const plano = doc.createElement('canvas');
  const ctxPlano = safeContext(plano);
  const foto = fotografo || crearFotografo({ doc });
  // Las capas del resaltado, encima del lienzo (muebleView las pone detrás de él)
  const halos = CAPAS.map(capa => {
    const c = doc.createElement('canvas');
    c.className = `mueble-pieza mueble-pupitre mueble-halo mueble-halo--${capa} vacio`;
    c.setAttribute('aria-hidden', 'true');
    c.width = 1;
    c.height = 1;
    return { capa, lienzo: c, ctx: safeContext(c) };
  });
  const halo = doc.createElement('canvas');
  const ctxHalo = safeContext(halo);

  const fondo = doc.createElement('img');
  fondo.decoding = 'async';
  fondo.src = fondoUrl;
  let fondoListo = false;
  fondo.addEventListener('load', () => { fondoListo = true; pintar(); });

  /** Por panel: su instantánea, si está sucia y cuándo se hizo la última. */
  const estado = new Map(PANELES_PUPITRE.map(id => [id, { imagen: null, sucio: true, ultima: -Infinity }]));
  let temporizador = null;
  let trabajando = false;
  /** Las reducciones del plano (se rehacen al repintarlo) y la resolución de la última proyección. */
  let reducciones = null;
  let resolucion = escala;
  let observadores = [];

  const panel = (id) => doc.getElementById(id);
  const enPupitre = (id) => panel(id)?.parentElement === inner;

  function marcar(id) {
    const e = estado.get(id);
    if (!e) return;
    e.sucio = true;
    programar(DEMORA_MS);
  }

  let vence = Infinity;
  /** Procesa dentro de `ms`, o antes si ya había algo programado antes. */
  function programar(ms) {
    if (!activo()) return;
    const cuando = performance.now() + ms;
    if (temporizador && vence <= cuando) return;
    clearTimeout(temporizador);
    vence = cuando;
    temporizador = setTimeout(() => { temporizador = null; vence = Infinity; procesar(); }, ms);
  }

  async function procesar() {
    if (!activo()) return;
    if (trabajando) { programar(DEMORA_MS); return; }
    trabajando = true;
    let espera = null;
    try {
      for (const [id, e] of estado) {
        if (!e.sucio || !enPupitre(id)) continue;
        const ahora = performance.now();
        const falta = e.ultima + INTERVALO_MIN_MS - ahora;
        if (falta > 0) { espera = Math.min(espera ?? falta, falta); continue; }
        e.sucio = false;
        e.ultima = ahora;
        try {
          e.imagen = await foto.fotografiar(panel(id), escala, { limpiar: quitarResaltado });
          e.fallos = 0;
        } catch (err) {
          // Sin instantánea se ve el panel vivo: no se rompe nada, pero se dice.
          // Al arrancar, la página aborta algunas peticiones: se reintenta antes.
          e.imagen = null;
          e.fallos = (e.fallos || 0) + 1;
          const msg = `No se pudo hacer la instantánea de ${id}: ${err?.message || err}`;
          if (e.fallos <= REINTENTOS) {
            log.warn(`${msg} (reintento ${e.fallos} de ${REINTENTOS})`);
            e.sucio = true;
            espera = Math.min(espera ?? REINTENTO_MS, REINTENTO_MS);
          } else {
            log.error(msg);
          }
        }
      }
    } finally {
      trabajando = false;
    }
    pintar();
    if (espera !== null) programar(espera);
    // Lo que cambió mientras se procesaba (un panel fuera, en su PiP, espera a volver)
    else if ([...estado].some(([id, e]) => e.sucio && enPupitre(id))) programar(DEMORA_MS);
  }

  /**
   * Pinta el pupitre plano (fondo, instantáneas y nombres de los huecos), lo
   * pasa a perspectiva en el lienzo visible y oculta los paneles vivos que ya
   * están en él.
   */
  function pintar() {
    const g = getGeometria();
    if (!g) return;
    const pz = g.piezas.pupitre;
    const w = Math.round(pz.ancho * escala);
    const h = Math.round(pz.alto * escala);
    if (plano.width !== w || plano.height !== h) { plano.width = w; plano.height = h; }
    const pintados = new Set();
    if (ctxPlano) {
      ctxPlano.clearRect(0, 0, w, h);
      if (fondoListo) ctxPlano.drawImage(fondo, 0, 0, w, h);
      for (const [id, e] of estado) {
        const hueco = g.huecos[id];
        const x = (hueco.x - pz.x) * escala;
        const y = (hueco.y - pz.y) * escala;
        if (!enPupitre(id)) {
          nombreDelHueco(id, x, y, hueco.ancho * escala, hueco.alto * escala);
        } else if (e.imagen && activo()) {
          // Sucio también: la instantánea anterior se queda hasta tener la nueva.
          // Pasar al panel vivo mientras tanto lo hacía saltar entre los dos
          // (otro dibujo, otra nitidez) a cada cambio: el parpadeo al girar una
          // perilla con módulos conectados que destellan en el pupitre.
          ctxPlano.drawImage(e.imagen, x, y, hueco.ancho * escala, hueco.alto * escala);
          pintados.add(id);
        }
      }
    }
    reducciones = null;
    proyectar(g);
    for (const id of estado.keys()) {
      // Sin instantánea (al arrancar, al volver de la PiP), el panel vivo
      if (enPupitre(id)) panel(id)?.classList.toggle('en-lienzo', pintados.has(id));
    }
    pintarHalo();
  }

  /**
   * Píxeles de la pantalla por px de la web a los que se ve ahora el pupitre
   * (zoom de la vista general por la densidad de la pantalla), entre 1/16 y
   * la resolución del plano: más no aporta nada.
   */
  function resolucionEnPantalla(caja) {
    const ancho = lienzo.getBoundingClientRect?.().width || 0;
    if (!ancho) return resolucion || escala;
    const r = (ancho * (window.devicePixelRatio || 1)) / caja.ancho;
    return Math.min(escala, Math.max(1 / 16, r));
  }

  /**
   * El plano y sus reducciones a la mitad, a la cuarta parte… Encoger de una
   * vez, como hace drawImage, se salta filas y columnas, y la rejilla de pines
   * de las matrices se vuelve un muaré; a la mitad cada vez, no.
   */
  function reduccion(r) {
    if (!reducciones) reducciones = [{ lienzo: plano, escala }];
    let ultima = reducciones[reducciones.length - 1];
    while (ultima.escala / 2 >= r && ultima.lienzo.width > 2) {
      const c = doc.createElement('canvas');
      c.width = Math.max(1, Math.round(ultima.lienzo.width / 2));
      c.height = Math.max(1, Math.round(ultima.lienzo.height / 2));
      const cx = safeContext(c);
      if (!cx) break;
      cx.imageSmoothingQuality = 'high';
      cx.drawImage(ultima.lienzo, 0, 0, c.width, c.height);
      ultima = { lienzo: c, escala: ultima.escala / 2 };
      reducciones.push(ultima);
    }
    // La más pequeña que aún tiene al menos la resolución pedida
    return [...reducciones].reverse().find(n => n.escala >= r) || reducciones[0];
  }

  /** El pupitre plano, en perspectiva, fila a fila de la pantalla. */
  function proyectar(g) {
    if (!ctx) return;
    const pz = g.piezas.pupitre;
    const caja = cajaProyectada(g, pz);
    const r = resolucionEnPantalla(caja);
    resolucion = r;
    const w = Math.max(1, Math.round(caja.ancho * r));
    const h = Math.max(1, Math.round(caja.alto * r));
    if (lienzo.width !== w || lienzo.height !== h) { lienzo.width = w; lienzo.height = h; }
    ctx.clearRect(0, 0, w, h);
    if (!ctxPlano) return;
    const fuente = reduccion(r);
    proyectarEn(ctx, fuente.lienzo, fuente.escala, g, caja, r);
  }

  /**
   * Pasa un pupitre plano (`fuente`, a `e` px por px del pupitre) a perspectiva
   * en `destino`, del tamaño de la caja proyectada a `r`. Solo las filas del
   * plano entre `desde` y `hasta`, si se dan.
   */
  function proyectarEn(destino, fuente, e, g, caja, r, desde = -Infinity, hasta = Infinity) {
    const pz = g.piezas.pupitre;
    const h = destino.canvas?.height ?? Math.round(caja.alto * r);
    destino.imageSmoothingQuality = 'high';
    // Del borde de atrás (y = yPupitre) hacia delante, en px de la pantalla
    const y0 = g.origen.y - caja.y;
    for (let j = 0; j < h; j++) {
      const v0 = filaDelPupitre(g, j / r - y0);
      const v1 = Math.min(pz.alto, filaDelPupitre(g, (j + 1) / r - y0));
      if (v1 <= v0 || v1 < desde) continue;
      if (v0 > hasta) break;
      const s = escalaDeFila(g, (v0 + v1) / 2);
      const x = (g.origen.x + (pz.x - g.origen.x) * s - caja.x) * r;
      destino.drawImage(fuente, 0, v0 * e, fuente.width, (v1 - v0) * e, x, j, pz.ancho * s * r, 1);
    }
  }

  /** Lo resaltado de los paneles que están en el lienzo, en px del pupitre plano. */
  function formasResaltadas(g) {
    const pz = g.piezas.pupitre;
    const formas = [];
    for (const [id, e] of estado) {
      const p = panel(id);
      if (!e.imagen || !enPupitre(id) || !p?.classList.contains('en-lienzo')) continue;
      formas.push(...formasDelPanel(p, g.huecos[id], pz));
    }
    return formas;
  }

  let haloPendiente = false;
  /** Rehace las capas del resaltado en el siguiente fotograma (los cambios de clase llegan en ráfaga). */
  function programarHalo() {
    if (haloPendiente) return;
    haloPendiente = true;
    const siguiente = doc.defaultView?.requestAnimationFrame?.bind(doc.defaultView) || ((f) => setTimeout(f, 16));
    siguiente(() => { haloPendiente = false; pintarHalo(); });
  }

  /** Las capas del resaltado: cada una, sus formas en perspectiva; vacía, oculta. */
  function pintarHalo() {
    const g = getGeometria();
    const formas = g && activo() ? formasResaltadas(g) : [];
    const rendimiento = !!doc.body?.classList.contains('render-performance');
    const colores = formas.length ? coloresDelResaltado(doc) : null;
    const pz = g?.piezas.pupitre;
    const caja = g ? cajaProyectada(g, pz) : null;
    for (const { capa, lienzo: c, ctx: cx } of halos) {
      const suyas = formasDeCapa(formas, capa, rendimiento);
      c.classList.toggle('vacio', !suyas.length);
      if (!suyas.length || !cx || !ctxHalo) {
        // Vacía no ocupa memoria
        if (c.width !== 1) { c.width = 1; c.height = 1; }
        continue;
      }
      const r = resolucion;
      if (c.width !== lienzo.width || c.height !== lienzo.height) { c.width = lienzo.width; c.height = lienzo.height; }
      cx.clearRect(0, 0, c.width, c.height);
      const w = Math.max(1, Math.round(pz.ancho * r));
      const h = Math.max(1, Math.round(pz.alto * r));
      if (halo.width !== w || halo.height !== h) { halo.width = w; halo.height = h; }
      ctxHalo.clearRect(0, 0, w, h);
      pintarFormas(ctxHalo, suyas, r, { rendimiento, colores });
      const [desde, hasta] = filasDeFormas(suyas);
      proyectarEn(cx, halo, r, g, caja, r, desde, hasta);
    }
  }

  /**
   * Si el zoom de la vista general ha cambiado y ya está quieto, vuelve a
   * proyectar a la nueva resolución (la web no avisa del final de un zoom:
   * se mira su escala cuatro veces por segundo, que es leer un número).
   */
  let escalaVista = null;
  function vigilarZoom() {
    if (!activo()) return;
    const actual = window.__synthViewTransform?.scale ?? 1;
    const quieto = actual === escalaVista;
    escalaVista = actual;
    if (!quieto) return;
    const g = getGeometria();
    if (!g) return;
    const r = resolucionEnPantalla(cajaProyectada(g, g.piezas.pupitre));
    if (Math.abs(r - resolucion) / resolucion > 0.1) { proyectar(g); pintarHalo(); }
  }
  const vigilante = setInterval(vigilarZoom, 250);

  /** El nombre del panel desplegado, tenue, en su hueco (como .pip-placeholder__title). */
  function nombreDelHueco(id, x, y, w, h) {
    const texto = doc.querySelector(`#pip-placeholder-${id} .pip-placeholder__title`)?.textContent?.trim();
    if (!texto || typeof ctxPlano.fillText !== 'function') return;
    const familia = getComputedStyle(doc.body).getPropertyValue('--font-synthi').trim() || 'sans-serif';
    ctxPlano.save();
    ctxPlano.font = `bold ${44 * escala}px ${familia}`;
    if ('letterSpacing' in ctxPlano) ctxPlano.letterSpacing = `${0.12 * 44 * escala}px`;
    ctxPlano.fillStyle = 'rgba(255, 255, 255, 0.16)';
    ctxPlano.textAlign = 'center';
    ctxPlano.textBaseline = 'middle';
    ctxPlano.fillText(texto, x + w / 2, y + h / 2);
    ctxPlano.restore();
  }

  function observar() {
    for (const o of observadores) o.disconnect();
    observadores = [];
    if (typeof MutationObserver === 'undefined') return;
    for (const id of estado.keys()) {
      const p = panel(id);
      if (!p) continue;
      const o = new MutationObserver((cambios) => {
        // Lo que se le hace al propio panel (su clase, su sitio) no cambia lo que se ve dentro.
        // El resaltado no entra en la instantánea: solo se rehacen sus capas.
        const dentro = cambios.filter(c => c.target !== p);
        if (dentro.some(c => !esSoloResaltado(c))) marcar(id);
        if (dentro.some(esSoloResaltado)) programarHalo();
      });
      o.observe(p, { subtree: true, childList: true, attributes: true, attributeOldValue: true, characterData: true });
      observadores.push(o);
    }
  }

  // Un panel que vuelve de la PiP trae su estado nuevo: se ve vivo hasta rehacerlo
  const alVolver = (ev) => {
    const id = ev.detail?.panelId;
    const e = estado.get(id);
    if (!e) return;
    e.sucio = true;
    e.ultima = -Infinity;
    // La instantánea de antes de sacarlo ya no vale: vivo hasta rehacerla
    e.imagen = null;
    panel(id)?.classList.remove('en-lienzo');
    pintar();
    programar(0);
  };
  // openPip avisa justo antes de sacar el panel: se repinta cuando ya está fuera
  const alSalir = (ev) => {
    if (estado.has(ev.detail?.panelId)) setTimeout(pintar, 0);
  };

  function activar() {
    for (const e of estado.values()) e.sucio = true;
    pintar();
    programar(0);
  }

  // Al empezar a guardarse ya vuelve al pupitre (y se anima en él): se ve vivo
  window.addEventListener('pip:closing', alVolver);
  window.addEventListener('pip:close', alVolver);
  window.addEventListener('pip:opening', alSalir);
  observar();

  return {
    lienzo,
    /** Las capas del resaltado, para ponerlas justo encima del lienzo. */
    halos: halos.map(h => h.lienzo),
    /** Rehacer todo (al pasar a la vista de mueble). */
    activar,
    /** Volver a pintar con lo que hay (al cambiar la inclinación). */
    pintar,
    /** Para las pruebas: cuántas instantáneas hay pintadas. */
    pintados: () => [...estado.values()].filter(e => e.imagen && !e.sucio).length,
    destruir() {
      clearTimeout(temporizador);
      clearInterval(vigilante);
      for (const o of observadores) o.disconnect();
      window.removeEventListener('pip:closing', alVolver);
      window.removeEventListener('pip:close', alVolver);
      window.removeEventListener('pip:opening', alSalir);
    }
  };
}

function safeContext(canvas) {
  if (typeof canvas.getContext !== 'function') return null;
  try {
    return canvas.getContext('2d');
  } catch {
    return null;
  }
}
