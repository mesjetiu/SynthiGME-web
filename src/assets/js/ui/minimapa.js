/**
 * El minimapa: de cerca, el Synthi entero en pequeño en la esquina de abajo a la derecha, con un recuadro sobre lo que se
 * ve. Al pulsar en una parte, la vista va allí, y arrastrando el recuadro va con él (Carlos, 25-dic-2026).
 *
 * - Sale solo en el modo zoom y con los paneles ya de frente (la misma señal que los aplana, utils/muebleState.js).
 *   Con el desplazamiento bloqueado no sale: la vista no se mueve, y en un concierto taparía mandos.
 * - De serie, siempre a la vista, también en el móvil (Carlos, 26-dic-2026). Se puede dejar solo mientras la vista se
 *   mueve y un momento después, o quitar. Sin verse, no recibe toques.
 * - El dibujo es una imagen hecha de antemano (design/minimapa/dibujar.mjs): nada se repinta con las luces.
 * - El recuadro va en el mismo fotograma que la vista (navigation/viewportNavigation.js llama a `seguir`), y solo con
 *   `transform`: un velo claro y cuatro rayas que se estiran, sin medir nada del DOM.
 * - Al salir no se hace nada que cueste: lo medido, la imagen y el dibujo se preparan de lejos, en un rato libre, y
 *   sin verse sigue pintado. Así el primer arrastre no espera por él.
 *
 * Lo que brilla en un tutorial es lo que hay que tocar: si cae debajo, el minimapa se quita mientras siga ahí.
 *
 * Va fuera de #viewportOuter: lo que se hace encima no es un gesto de la vista.
 */

import { guardarAjuste } from '../utils/almacen.js';
import { getAplanadoObjetivo, geometriaVista, isModoZoom, isVistaMueble } from '../utils/muebleState.js';
import { planoSegunEscala } from '../utils/muebleGeometry.js';
import {
  IMAGEN, alcanzar, cajaDelMueble, cajaQueAbarca, enElRecuadro, medioDeLaVista, puntoDelMapa, recuadroDeLaVista, tamanoDelMinimapa, vistaConElMedioEn
} from '../utils/minimapaGeometria.js';
import { STORAGE_KEYS } from '../utils/constants.js';
import { IDS_DE_PANEL } from '../utils/paneles.js';
import { getBloqueoVista } from '../navigation/bloqueoVista.js';
import { loLibre } from '../navigation/detalle.js';
import { onLocaleChange, t } from '../i18n/index.js';

/** Lo que aguanta tras pararse la vista, si solo sale mientras se mueve. */
export const AGUANTE_MS = 1400;
/** Por debajo de esto, la ventana es pequeña, y el minimapa también. */
const VENTANA_PEQUENA = 500;
/** Separación de los bordes. */
const MARGEN = 10;
/** Lo que se deja libre alrededor de lo que brilla en un tutorial: el dedo no apunta al medio. */
const AIRE_DE_LA_LUZ = 12;
/** Grosor de las rayas del recuadro. */
const RAYA = 2;
/** Con el dedo: lo que se mueve sin dejar de ser un toque, y lo que vale por fuera del recuadro para cogerlo. */
const DEDO = Object.freeze({ quieto: 8, aire: 10 });
const RATON = Object.freeze({ quieto: 3, aire: 0 });

const CAMBIAN_EL_DIBUJO = ['synth:vistaChange', 'synth:inclinacionChange', 'synth:modoTrabajoChange'];

/** Cuándo se ve; la primera, la de serie. */
export const OPCIONES_MINIMAPA = Object.freeze(['siempre', 'movimiento', 'no']);

let elegida = null;

/** @returns {'siempre'|'movimiento'|'no'} */
export function getMinimapa() {
  if (elegida === null) {
    let guardada = null;
    try { guardada = localStorage.getItem(STORAGE_KEYS.MINIMAPA); } catch { /* sin almacenamiento */ }
    // Hasta el 26-dic-2026 era un sí o un no: a quien lo quitó no le vuelve
    if (guardada === 'false') guardada = 'no';
    elegida = OPCIONES_MINIMAPA.includes(guardada) ? guardada : OPCIONES_MINIMAPA[0];
  }
  return elegida;
}

export function setMinimapa(opcion) {
  if (!OPCIONES_MINIMAPA.includes(opcion) || opcion === getMinimapa()) return;
  elegida = opcion;
  guardarAjuste(STORAGE_KEYS.MINIMAPA, opcion);
  document.dispatchEvent(new CustomEvent('synth:minimapaChange', { detail: { opcion } }));
}

/**
 * @param {Object} opciones
 * @param {(punto: {x:number, y:number}) => void} opciones.irA lleva la vista a un sitio (px de la vista)
 * @param {(vista: {offsetX:number, offsetY:number}) => void} opciones.moverA pone la vista ahí, sin viaje
 * @param {() => number} opciones.escalaDeEncaje la escala a la que se ve el Synthi entero
 */
export function crearMinimapa({ irA, moverA, escalaDeEncaje, doc = document, ventana = window }) {
  const el = doc.createElement('div');
  el.className = 'minimapa';
  el.setAttribute('role', 'img');
  const lienzo = doc.createElement('canvas');
  lienzo.className = 'minimapa__dibujo';
  const piezas = ['dentro', 'arriba', 'abajo', 'izquierda', 'derecha'].map((lado) => {
    const pieza = doc.createElement('i');
    pieza.className = `minimapa__${lado}`;
    return pieza;
  });
  el.append(lienzo, ...piezas);
  doc.body.appendChild(el);
  const rotular = () => el.setAttribute('aria-label', t('minimapa.etiqueta'));
  rotular();
  onLocaleChange(rotular);

  let imagen = null;       // se pide al prepararlo
  let descodificada = false;
  let caja = null;         // lo dibujado, en px de la vista; null, hay que volver a medirlo
  let mapa = null;         // lo que mide en pantalla
  let medidoCon = '';      // la ventana con la que se midió
  let deCerca = false;
  let cabeSacarlo = false; // de cerca y sin el candado
  let listo = false;       // de lejos también: pintado, se vea o no, mientras pueda llegar a salir
  let preparando = false;
  let visible = false;
  let ultima = null;
  let ultimoSitio = '';
  let enPantalla = null;   // dónde está, en px de la ventana; null, hay que volver a mirarlo
  let luz = null;          // el aro del tutorial en marcha (tutoriales/aro.js)
  let apartado = false;    // le estaría tapando lo que brilla
  let reloj = null;
  let cogido = null;       // el puntero que lo tiene; con `separacion` (del dedo al medio del recuadro), ya se arrastra

  /** Los paneles de la vista plana, donde los pone el CSS. */
  const cajasPlanas = () => IDS_DE_PANEL.map(id => ({ id, p: doc.getElementById(id) })).filter(({ p }) => p?.offsetWidth)
    .map(({ id, p }) => ({ id, x: p.offsetLeft, y: p.offsetTop, w: p.offsetWidth, h: p.offsetHeight }));

  function dibujar() {
    const densidad = Math.min(3, ventana.devicePixelRatio || 1);
    lienzo.width = Math.round(mapa.w * densidad);
    lienzo.height = Math.round(mapa.h * densidad);
    if (!imagen) {
      imagen = new ventana.Image();
      imagen.src = IMAGEN.ruta;
      // Descodificada fuera del hilo de la página: si no, lo haría el primer fotograma que la pintase
      const cargada = imagen.decode ? imagen.decode() : new Promise((si, no) => { imagen.onload = si; imagen.onerror = no; });
      cargada.then(() => { descodificada = true; if (caja) dibujar(); }, () => { imagen = null; });
    }
    if (!descodificada) return;
    const pincel = lienzo.getContext('2d');
    pincel.imageSmoothingQuality = 'high';
    if (isVistaMueble()) {
      pincel.drawImage(imagen, 0, 0, lienzo.width, lienzo.height);
      return;
    }
    // La vista plana son los mismos paneles, sin mueble: cada uno, recortado de la imagen
    const { huecos, piezas: { armario } } = geometriaVista({ aplanado: 1 }).g;
    const k = lienzo.width / caja.w;
    const deImagen = imagen.naturalWidth / armario.ancho;
    for (const { id, x, y, w, h } of cajasPlanas()) {
      const hueco = huecos[id];
      if (!hueco) continue;
      pincel.drawImage(imagen, (hueco.x - armario.x) * deImagen, (hueco.y - armario.y) * deImagen, hueco.ancho * deImagen, hueco.alto * deImagen,
        (x - caja.x) * k, (y - caja.y) * k, w * k, h * k);
    }
  }

  function medir(vista) {
    medidoCon = `${vista.w}x${vista.h}`;
    caja = isVistaMueble() ? cajaDelMueble(geometriaVista({ aplanado: 1 }).g) : cajaQueAbarca(cajasPlanas());
    if (!caja) return false;
    const pequena = Math.min(vista.w, vista.h) < VENTANA_PEQUENA;
    mapa = tamanoDelMinimapa(caja, vista, pequena);
    el.style.width = `${mapa.w}px`;
    el.style.height = `${mapa.h}px`;
    enPantalla = null;
    dibujar();
    return true;
  }

  const sinMedir = vista => !caja || medidoCon !== `${vista.w}x${vista.h}`;

  /** Antes de que haga falta, cuando la página no tenga otra cosa que hacer. */
  function preparar() {
    if (preparando) return;
    preparando = true;
    const hacerlo = () => {
      preparando = false;
      if (listo && ultima && sinMedir(ultima)) medir(ultima);
    };
    if (ventana.requestIdleCallback) ventana.requestIdleCallback(hacerlo, { timeout: 4000 });
    else ventana.setTimeout(hacerlo, 600);
  }

  /** Abajo a la derecha; con la tarjeta de un tutorial abajo, encima de ella. */
  function colocar(vista) {
    const libre = loLibre();
    const abajo = libre ? Math.max(0, vista.h - libre.y - libre.h) : 0;
    const sitio = `${MARGEN + abajo}px`;
    if (sitio === ultimoSitio) return;
    ultimoSitio = sitio;
    el.style.setProperty('--minimapa-abajo', sitio);
    enPantalla = null;
  }

  const pintarVisible = () => el.classList.toggle('es-visible', visible && !apartado);

  /** ¿Cae debajo lo que brilla? De lo que el aro escribe en su estilo, sin medirlo. */
  function apartar() {
    let tapa = false;
    if (visible && luz?.isConnected && !luz.hidden) {
      const { style } = luz.querySelector('.tutorial-luz__aro');
      const [x, y] = (style.transform.match(/-?[\d.]+(?=px)/g) || []).map(Number);
      const [w, h] = [parseFloat(style.width), parseFloat(style.height)];
      enPantalla ??= el.getBoundingClientRect();
      const r = enPantalla;
      tapa = x + w + AIRE_DE_LA_LUZ > r.left && x - AIRE_DE_LA_LUZ < r.right && y + h + AIRE_DE_LA_LUZ > r.top && y - AIRE_DE_LA_LUZ < r.bottom;
    }
    // Con el dedo puesto en él, manda el dedo
    if (tapa === apartado || cogido) return;
    apartado = tapa;
    pintarVisible();
  }

  /** El tutorial pone su luz en la página al empezar y la quita al acabar. */
  if (ventana.MutationObserver) {
    const alMoverseLaLuz = new ventana.MutationObserver(apartar);
    new ventana.MutationObserver(() => {
      if (luz?.isConnected) return;
      const nueva = [...doc.body.children].find(e => e.classList.contains('tutorial-luz')) || null;
      if (nueva === luz) return;
      luz = nueva;
      alMoverseLaLuz.disconnect();
      if (luz) alMoverseLaLuz.observe(luz, { attributes: true, attributeFilter: ['style', 'hidden'], subtree: true });
      apartar();
    }).observe(doc.body, { childList: true });
  }

  function enseñar(si) {
    clearTimeout(reloj);
    reloj = null;
    if (si !== visible) {
      visible = si;
      pintarVisible();
      apartar();
    }
    if (!si) soltar();
    if (si && !cogido && getMinimapa() === 'movimiento') reloj = setTimeout(() => enseñar(false), AGUANTE_MS);
  }

  /** Se acabó el arrastre, lo haya soltado quien lo llevaba o no (se ha ido el minimapa). */
  function soltar() {
    if (!cogido) return;
    const { id } = cogido;
    cogido = null;
    el.classList.remove('se-arrastra');
    apartar();
    if (el.hasPointerCapture?.(id)) el.releasePointerCapture(id);
  }

  /** Dónde cae el puntero, en px del dibujo. */
  function enElDibujo(ev) {
    const r = el.getBoundingClientRect();
    return { x: ev.clientX - r.left - el.clientLeft, y: ev.clientY - r.top - el.clientTop };
  }

  function ponerRecuadro(vista) {
    const { x, y, w, h } = recuadroDeLaVista(vista, caja, mapa);
    const [dentro, arriba, abajo, izquierda, derecha] = piezas;
    const poner = (pieza, px, py, sx, sy) => { pieza.style.transform = `translate(${px}px, ${py}px) scale(${sx}, ${sy})`; };
    const alto = Math.max(RAYA, h);
    const ancho = Math.max(RAYA, w);
    const x0 = Math.min(x, mapa.w - ancho);
    const y0 = Math.min(y, mapa.h - alto);
    poner(dentro, x0, y0, ancho, alto);
    poner(arriba, x0, y0, ancho, RAYA);
    poner(abajo, x0, y0 + alto - RAYA, ancho, RAYA);
    poner(izquierda, x0, y0, RAYA, alto);
    poner(derecha, x0 + ancho - RAYA, y0, RAYA, alto);
  }

  /**
   * La vista está aquí: lo llama la navegación en cada fotograma en que pinta.
   * @param {{s:number, x:number, y:number, w:number, h:number}} vista
   */
  function seguir(vista) {
    const antes = ultima;
    ultima = vista;
    if (isModoZoom()) deCerca = isVistaMueble() ? getAplanadoObjetivo() === 1 : planoSegunEscala(vista.s / escalaDeEncaje(), deCerca);
    else deCerca = false;
    const puede = isModoZoom() && getMinimapa() !== 'no' && !getBloqueoVista().panLocked;
    if (puede !== listo) {
      listo = puede;
      el.classList.toggle('esta-listo', puede);
    }
    const sale = cabeSacarlo = deCerca && puede;
    if (!sale) {
      if (visible) enseñar(false);
      if (puede && sinMedir(vista)) preparar();
      return;
    }
    const igual = antes && antes.s === vista.s && antes.x === vista.x && antes.y === vista.y;
    if (sinMedir(vista) && !medir(vista)) return;
    colocar(vista);
    apartar();
    ponerRecuadro(vista);
    if (!igual || (!visible && getMinimapa() === 'siempre')) enseñar(true);
  }

  const otraVez = () => { if (ultima) seguir(ultima); };
  for (const que of CAMBIAN_EL_DIBUJO) doc.addEventListener(que, () => { caja = null; });
  doc.addEventListener('synth:bloqueoVistaChange', otraVez);
  doc.addEventListener('synth:minimapaChange', () => {
    otraVez();
    // Al elegirlo se ve, aunque la vista esté quieta; y si solo es al moverse, empieza a contar
    if (cabeSacarlo) enseñar(true);
  });

  el.addEventListener('pointerdown', (ev) => {
    ev.preventDefault();
    if (ev.button || ev.isPrimary === false || !visible || cogido) return;
    const manera = ev.pointerType === 'mouse' ? RATON : DEDO;
    const aqui = enElDibujo(ev);
    const porFuera = !enElRecuadro(aqui, recuadroDeLaVista(ultima, caja, mapa), manera.aire);
    cogido = { id: ev.pointerId, manera, desde: aqui, ultimo: aqui, porFuera, separacion: null };
    // Fuera de él, el arrastre sigue; si el navegador no deja, solo mientras se esté encima
    try { el.setPointerCapture(ev.pointerId); } catch { /* ya no está */ }
    enseñar(true);
    if (porFuera) irA(puntoDelMapa(aqui, caja, mapa));
  });
  el.addEventListener('pointermove', (ev) => {
    if (cogido?.id !== ev.pointerId) return;
    const aqui = enElDibujo(ev);
    if (!cogido.separacion) {
      if (Math.hypot(aqui.x - cogido.desde.x, aqui.y - cogido.desde.y) < cogido.manera.quieto) return;
      const medio = medioDeLaVista(ultima, caja, mapa);
      // Cogido por dentro, cuenta desde donde se cogió; por fuera, desde donde haya llegado el viaje
      const dedo = cogido.porFuera ? aqui : cogido.desde;
      cogido.alCoger = cogido.separacion = { x: dedo.x - medio.x, y: dedo.y - medio.y };
      cogido.recorrido = 0;
      el.classList.add('se-arrastra');
    } else if (cogido.porFuera) {
      cogido.recorrido += Math.hypot(aqui.x - cogido.ultimo.x, aqui.y - cogido.ultimo.y);
      cogido.separacion = alcanzar(cogido.alCoger, cogido.recorrido);
    }
    cogido.ultimo = aqui;
    moverA(vistaConElMedioEn({ x: aqui.x - cogido.separacion.x, y: aqui.y - cogido.separacion.y }, ultima, caja, mapa));
  });
  el.addEventListener('pointerup', (ev) => {
    if (cogido?.id !== ev.pointerId) return;
    const { porFuera, separacion, desde } = cogido;
    soltar();
    enseñar(true);
    // Un toque dentro del recuadro, sin moverlo, también lleva allí
    if (!porFuera && !separacion) irA(puntoDelMapa(desde, caja, mapa));
  });
  for (const que of ['pointercancel', 'lostpointercapture']) {
    el.addEventListener(que, (ev) => {
      if (cogido?.id !== ev.pointerId) return;
      soltar();
      enseñar(true);
    });
  }
  // Ni la página se amplía con la rueda, ni sale el menú del navegador sobre la imagen
  el.addEventListener('wheel', ev => ev.preventDefault(), { passive: false });
  el.addEventListener('contextmenu', ev => ev.preventDefault());

  return { el, seguir };
}
