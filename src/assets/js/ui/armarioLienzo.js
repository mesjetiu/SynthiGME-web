/**
 * El armario como una sola imagen (vista de mueble del modo zoom, con todo a
 * la vista: design/zoom-general/ESTUDIO.md, «el paso 1 de la opción A»).
 *
 * Por qué: con todo el Synthi a la vista, cada cambio de escala de un gesto
 * obligaba al navegador a volver a pasar a píxeles los vectores de los paneles
 * vivos y del armario (cientos de teselas por pellizco). Un mapa de bits ya
 * pintado se amplía en el compositor sin rehacer nada.
 *
 * Cómo (como el pupitre, ui/pupitreLienzo.js, pero sin perspectiva):
 * - Un lienzo en la caja del armario lleva su fondo (el SVG del armario,
 *   pasado a píxeles una vez) y la instantánea de cada panel del armario en
 *   su hueco, a la resolución que se le pida (la de la pantalla con todo a la
 *   vista, con margen hasta el umbral del aplanado).
 * - El panel vivo sigue en su sitio, con la clase `en-lienzo` (no se pinta)
 *   mientras su instantánea esté pintada; sin ella, se ve vivo.
 * - La imagen SVG del armario, que el lienzo ya lleva, se tapa (`tapado`):
 *   así tampoco se vuelve a rasterizar al ampliar.
 * - El estado sigue siendo el real (ui/instantaneasPaneles.js).
 * - El resaltado del flujo de señal va en unas capas encima, que laten
 *   (ui/pupitreHalo.js), como en el pupitre.
 */

import { PANELES_ARMARIO, PANELES_REGLETA } from '../utils/muebleGeometry.js';
import {
  CAPAS, formasDelPanel, formasDeCapa, pintarFormas, coloresDelResaltado
} from './pupitreHalo.js';
import { crearInstantaneas } from './instantaneasPaneles.js';
import { LADO, crearCapasVivas, enUnLienzo } from './capasVivas.js';
import { crearFotografo } from '../utils/instantaneaPanel.js';

/**
 * @param {Object} opciones
 * @param {HTMLElement} opciones.inner #viewportInner
 * @param {string} opciones.fondoUrl imagen del armario sin paneles
 * @param {string} [opciones.sombraUrl] la sombra que lleva encima la regleta, hundida
 * @param {() => any} opciones.getGeometria la de muebleGeometry.calcularMueble
 * @param {() => boolean} opciones.activo
 * @param {() => number|null} [opciones.resolucion] píxeles del lienzo por px de la web
 *   (sin ella, o si da null, los de la pantalla con el zoom de ahora)
 * @param {HTMLElement[]} [opciones.tapar] lo que el lienzo ya pinta y no hace falta pintar debajo
 * @param {{fotografiar: Function}} [opciones.fotografo]
 * @param {Document} [opciones.doc]
 */
export function crearLienzoArmario({
  inner, fondoUrl, sombraUrl = null, getGeometria, activo, resolucion = () => null,
  tapar = [], fotografo = null, doc = document
}) {
  const lienzo = doc.createElement('canvas');
  lienzo.className = 'mueble-pieza mueble-armario mueble-armario-lienzo';
  lienzo.setAttribute('aria-hidden', 'true');
  lienzo.width = 1;
  lienzo.height = 1;
  const ctx = contexto(lienzo);
  const halos = CAPAS.map(capa => {
    const c = doc.createElement('canvas');
    c.className = `mueble-pieza mueble-armario mueble-armario-lienzo mueble-halo mueble-halo--${capa} vacio`;
    c.setAttribute('aria-hidden', 'true');
    c.width = 1;
    c.height = 1;
    return { capa, lienzo: c, ctx: contexto(c) };
  });

  const fondo = doc.createElement('img');
  fondo.decoding = 'async';
  fondo.src = fondoUrl;
  let fondoListo = false;
  fondo.addEventListener('load', () => { fondoListo = true; pintar(); });

  const sombra = doc.createElement('img');
  let sombraLista = false;
  if (sombraUrl) {
    sombra.decoding = 'async';
    sombra.src = sombraUrl;
    sombra.addEventListener('load', () => { sombraLista = true; pintar(); });
  }

  /**
   * El fondo SVG ya pasado a píxeles a un tamaño: se rasteriza una vez y se
   * reutiliza (volver a pasar el SVG a píxeles en cada repintado costaba cientos
   * de ms en una tablet, justo al volver a la vista general).
   */
  let fondoPintado = null;
  function fondoA(w, h) {
    if (!fondoPintado || fondoPintado.width !== w || fondoPintado.height !== h) {
      const c = doc.createElement('canvas');
      c.width = w;
      c.height = h;
      const cx = contexto(c);
      if (!cx) return fondo;
      cx.imageSmoothingQuality = 'high';
      cx.drawImage(fondo, 0, 0, w, h);
      fondoPintado = c;
    }
    return fondoPintado;
  }

  // Lo que se mueve solo, en su propio lienzo: el del armario no se rehace por una aguja
  const vivo = doc.createElement('canvas');
  vivo.className = 'mueble-pieza mueble-armario mueble-armario-lienzo';
  vivo.setAttribute('aria-hidden', 'true');
  vivo.width = 1;
  vivo.height = 1;
  const ctxVivo = contexto(vivo);
  const foto = fotografo || crearFotografo({ doc });
  const capas = foto.fotografiarLamina ? crearCapasVivas({
    panel: (id) => doc.getElementById(id), fotografo: foto, doc, alCambiar: () => programarLoVivo(), alFallar: () => inst.rehacerTodas()
  }) : null;

  const inst = crearInstantaneas({
    ids: [...PANELES_ARMARIO, ...PANELES_REGLETA], inner, activo, fotografo: foto, doc, aparte: capas,
    alPintar: () => pintar(),
    alResaltado: () => programarHalo()
  });
  const { estado, panel } = inst;
  /** Los paneles que ha dejado sin pintar este lienzo (la vista híbrida, ui/vistaHibrida.js, lleva los suyos). */
  const ocultados = new Set();
  /** Píxeles del lienzo por px de la web en el último pintado. */
  let r = 1;

  function resolucionAhora(g) {
    const pedida = resolucion();
    if (pedida) return Math.min(1, Math.max(1 / 16, pedida));
    const ancho = lienzo.getBoundingClientRect?.().width || 0;
    if (!ancho) return r;
    return Math.min(1, Math.max(1 / 16, (ancho * (window.devicePixelRatio || 1)) / g.piezas.armario.ancho));
  }

  /**
   * Pinta el fondo y las instantáneas y oculta los paneles vivos que ya están
   * en él. Inactivo, libera la memoria del lienzo y deja todo vivo. El SVG del
   * armario solo se tapa cuando el lienzo ya lleva su fondo.
   */
  function pintar() {
    const g = getGeometria();
    const listo = !!g && activo() && !!ctx;
    for (const el of tapar) el?.classList.toggle('tapado', listo && fondoListo);
    const pintados = new Set();
    if (!listo) {
      if (lienzo.width !== 1) { lienzo.width = 1; lienzo.height = 1; }
    } else {
      const ar = g.piezas.armario;
      r = resolucionAhora(g);
      const w = Math.max(1, Math.round(ar.ancho * r));
      const h = Math.max(1, Math.round(ar.alto * r));
      if (lienzo.width !== w || lienzo.height !== h) { lienzo.width = w; lienzo.height = h; }
      ctx.clearRect(0, 0, w, h);
      ctx.imageSmoothingQuality = 'high';
      if (fondoListo) ctx.drawImage(fondoA(w, h), 0, 0, w, h);
      for (const [id, e] of estado) {
        if (!inst.pintable(id)) continue;
        const hueco = g.huecos[id];
        ctx.drawImage(e.imagen, (hueco.x - ar.x) * r, (hueco.y - ar.y) * r, hueco.ancho * r, hueco.alto * r);
        pintados.add(id);
      }
      // Encima de los de la regleta, su sombra: aquí el mueble está siempre en perspectiva
      const so = g.piezas['regleta-sombra'];
      if (so && sombraLista) ctx.drawImage(sombra, (so.x - ar.x) * r, (so.y - ar.y) * r, so.ancho * r, so.alto * r);
    }
    for (const id of estado.keys()) {
      if (!inst.enSitio(id)) continue;
      if (pintados.has(id)) { ocultados.add(id); panel(id)?.classList.add('en-lienzo'); }
      else if (ocultados.delete(id)) panel(id)?.classList.remove('en-lienzo');
    }
    pintarLoVivo();
    pintarHalo();
  }

  const fotograma = doc.defaultView?.requestAnimationFrame?.bind(doc.defaultView) || ((f) => setTimeout(f, 16));
  let vivoPendiente = false;
  function programarLoVivo() {
    if (vivoPendiente || !activo()) return;
    vivoPendiente = true;
    fotograma(() => { vivoPendiente = false; pintarLoVivo(); });
  }

  /** Las agujas, las cifras, las luces y el tubo de los paneles que están en el lienzo. */
  function pintarLoVivo() {
    const g = getGeometria();
    if (!capas || !ctxVivo) return;
    if (!g || !activo()) {
      if (vivo.width !== 1) { vivo.width = 1; vivo.height = 1; }
      return;
    }
    if (vivo.width !== lienzo.width || vivo.height !== lienzo.height) { vivo.width = lienzo.width; vivo.height = lienzo.height; }
    ctxVivo.clearRect(0, 0, vivo.width, vivo.height);
    ctxVivo.imageSmoothingQuality = 'high';
    const ar = g.piezas.armario;
    for (const id of capas.ids()) {
      if (!panel(id)?.classList.contains('en-lienzo')) continue;
      const hueco = g.huecos[id];
      const tubo = capas.tubos(id)[0];
      enUnLienzo(ctxVivo, capas.loDe(id).filter(c => !c.fondo), {
        x0: (hueco.x - ar.x) * r, y0: (hueco.y - ar.y) * r, k: hueco.ancho * r / LADO,
        fuente: (de) => (de === 'panel' ? estado.get(id).imagen : de === 'lamina' ? capas.lamina : tubo?.el)
      });
    }
  }

  let haloPendiente = false;
  /** Rehace las capas del resaltado en el siguiente fotograma (los cambios de clase llegan en ráfaga). */
  function programarHalo() {
    if (haloPendiente) return;
    haloPendiente = true;
    fotograma(() => { haloPendiente = false; pintarHalo(); });
  }

  /** Las capas del resaltado de los paneles que están en el lienzo; vacías, ocultas y sin memoria. */
  function pintarHalo() {
    const g = getGeometria();
    const formas = [];
    if (g && activo()) {
      for (const id of estado.keys()) {
        const p = panel(id);
        if (p?.classList.contains('en-lienzo')) formas.push(...formasDelPanel(p, g.huecos[id], g.piezas.armario));
      }
    }
    const rendimiento = !!doc.body?.classList.contains('render-performance');
    const colores = formas.length ? coloresDelResaltado(doc) : null;
    for (const { capa, lienzo: c, ctx: cx } of halos) {
      const suyas = formasDeCapa(formas, capa, rendimiento);
      c.classList.toggle('vacio', !suyas.length);
      if (!suyas.length || !cx) {
        if (c.width !== 1) { c.width = 1; c.height = 1; }
        continue;
      }
      if (c.width !== lienzo.width || c.height !== lienzo.height) { c.width = lienzo.width; c.height = lienzo.height; }
      cx.clearRect(0, 0, c.width, c.height);
      pintarFormas(cx, suyas, r, { rendimiento, colores });
    }
  }

  return {
    lienzo,
    /** Lo que se mueve solo, justo encima. */
    vivo,
    /** Las capas del resaltado, para ponerlas justo encima del lienzo. */
    halos: halos.map(h => h.lienzo),
    /** Enseñar lo que está al día y rehacer lo que cambió (al quedar todo a la vista). */
    reanudar() {
      // Con los paneles ya montados, que al arrancar todavía no lo están
      setTimeout(() => { if (activo()) capas?.preparar([...PANELES_ARMARIO, ...PANELES_REGLETA]); }, 0);
      inst.reanudar();
    },
    /** Volver a pintar con lo que hay (al dejar de estar activo: todo vivo). */
    pintar,
    /** Lo que luce, otra vez (al encender o apagar el Synthi). */
    pintarLoVivo: programarLoVivo,
    /** Para las pruebas: cuántas instantáneas hay al día. */
    pintados: inst.pintados,
    destruir() { inst.destruir(); capas?.destruir(); }
  };
}

function contexto(canvas) {
  if (typeof canvas.getContext !== 'function') return null;
  try {
    return canvas.getContext('2d');
  } catch {
    return null;
  }
}
