/**
 * El lienzo de lo que se mueve en la pantalla de carga (utils/vidaDeCarga.js), encima del dibujo a línea. Lo pinta un
 * worker (workers/cargaViva.worker.js), y la página solo le dice qué panel ha llegado: así la animación no alarga
 * la carga. Sin worker, o con «reducir movimiento», lo pinta la página, ya quieto y solo cuando cambia.
 */

import { crearVida } from '../utils/vidaDeCarga.js';
import { dibujoDeCarga, estiloDeCarga } from '../utils/dibujoCarga.js';
import { calcularMueble } from '../utils/muebleGeometry.js';
import { getInclinacionPupitre, INCLINACION_POR_DEFECTO } from '../utils/muebleState.js';
import { STORAGE_KEYS } from '../utils/constants.js';
import { createLogger } from '../utils/logger.js';

const log = createLogger('LienzoDeCarga');
/** Más puntos por px no se notan en líneas que se mueven, y en un móvil cuestan el doble. */
const ESCALA_MAX = 2;
/** Lo que se cuenta que dura la carga la primera vez (de más: de menos, un aparato lento se queda parado con todo dibujado), y entre qué topes se cree lo que duró la última. */
export const ESPERADA_MS = 8000;
const ESPERADA_TOPES = [1500, 20000];
/** Lo más que se espera a que el worker pinte: suele tardar menos de 0,1 s; más, solo con el equipo ahogado. */
export const TOPE_LISTO_MS = 800;

/** Lo que queda de carga, en segundos, si dura como la última: solo da el paso de la animación. */
function loQueQueda(ventana) {
  let ultima = 0;
  try { ultima = Number(ventana.localStorage.getItem(STORAGE_KEYS.LOAD_MS)); } catch { /* sin permiso para guardar */ }
  const [menos, mas] = ESPERADA_TOPES;
  const entera = ultima > 0 ? Math.min(mas, Math.max(menos, ultima)) : ESPERADA_MS;
  return Math.max(menos / 2, entera - performance.now()) / 1000;
}

/**
 * Pone en marcha lo que se mueve. Lo llama carga.js, antes de que app.js empiece a trabajar: en un móvil, si no, no se
 * movía nada hasta que estaba leído el programa entero.
 * @param {Document} doc
 */
export function prepararCarga(doc) {
  const splash = doc.getElementById('splash');
  const dibujo = splash?.querySelector('.splash__dibujo');
  const barra = splash?.querySelector('.splash__barra');
  if (!dibujo || !barra) return null;
  // El de index.html lleva la inclinación de fábrica: con otra en Ajustes no caería encima de la escena
  const g = calcularMueble({ inclinacion: getInclinacionPupitre() });
  if (getInclinacionPupitre() !== INCLINACION_POR_DEFECTO) {
    dibujo.setAttribute('viewBox', `0 0 ${Math.round(g.anchoTotal)} ${Math.round(g.altoConPie)}`);
    dibujo.innerHTML = dibujoDeCarga(g);
    dibujo.parentElement.setAttribute('style', estiloDeCarga(g));
  }
  return crearLienzoDeCarga({ dibujo, barra, g, dura: loQueQueda(doc.defaultView) });
}

/**
 * @param {Object} o
 * @param {SVGElement} o.dibujo
 * @param {HTMLElement} o.barra la línea
 * @param {Object} o.g la geometría del mueble
 * @param {number} o.dura lo que se espera que quede de carga, en segundos
 */
export function crearLienzoDeCarga({ dibujo, barra, g, dura }) {
  const doc = dibujo.ownerDocument;
  const ventana = doc.defaultView;
  const marco = dibujo.parentElement;
  const splash = dibujo.closest('.splash');
  const paneles = [];
  let parte = 0;
  let medidas = null;
  let sitio = {};
  let lienzo = null;
  let obrero = null;
  let quieta = null;
  let pedido = false;
  let yaPinta = null;
  // El worker necesita a la página libre para nacer y para recibir el lienzo: quien venga a ocuparla, que espere a esto
  const lista = new Promise(r => {
    yaPinta = r;
    ventana.setTimeout(r, TOPE_LISTO_MS);
  });

  function nuevoLienzo() {
    lienzo?.remove();
    lienzo = doc.createElement('canvas');
    lienzo.className = 'splash__lienzo';
    lienzo.setAttribute('aria-hidden', 'true');
    Object.assign(lienzo.style, sitio);
    dibujo.after(lienzo);
  }

  function animarse() {
    if (typeof ventana.Worker !== 'function' || !lienzo.transferControlToOffscreen) return false;
    if (ventana.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return false;
    try {
      obrero = new ventana.Worker('./assets/js/workers/cargaViva.worker.js', { type: 'module' });
      const suelto = lienzo.transferControlToOffscreen();
      obrero.postMessage({ lienzo: suelto, inclinacion: getInclinacionPupitre(), dura }, [suelto]);
    } catch (error) {
      aquietarse(error);
      return true;
    }
    obrero.onmessage = () => {
      splash?.classList.add('splash--viva');
      // El lienzo no se ve hasta que la página manda el fotograma que lo coloca con su tamaño nuevo: con uno solo, a veces no bastaba
      ventana.requestAnimationFrame(() => ventana.requestAnimationFrame(() => ventana.setTimeout(yaPinta, 0)));
    };
    obrero.onerror = (suceso) => { suceso.preventDefault?.(); aquietarse(suceso.message); };
    return true;
  }

  /** El worker no ha podido: un lienzo cedido no se recupera, así que otro, y quieto. */
  function aquietarse(motivo) {
    log.warn('La pantalla de carga, quieta:', motivo);
    obrero?.terminate();
    obrero = null;
    nuevoLienzo();
    quedarseQuieta();
  }

  function quedarseQuieta() {
    splash?.classList.add('splash--viva');
    yaPinta();
    quieta = crearVida(g, { quieta: true });
    paneles.forEach(id => quieta.llegar(id));
    quieta.avanzar(parte);
    if (medidas) quieta.medir(medidas);
    repintar();
  }

  function repintar() {
    if (pedido || !medidas) return;
    pedido = true;
    ventana.requestAnimationFrame(() => {
      pedido = false;
      const ctx = lienzo.getContext('2d');
      if (!ctx) return;
      if (lienzo.width !== medidas.ancho) lienzo.width = medidas.ancho;
      if (lienzo.height !== medidas.alto) lienzo.height = medidas.alto;
      quieta?.pintar(ctx);
    });
  }

  /** @param {Object} cosa lo que se le dice al worker, o a la quieta */
  function contar(cosa) {
    if (obrero) return obrero.postMessage(cosa);
    if (!quieta) return undefined;
    if (cosa.medidas) quieta.medir(cosa.medidas);
    if (cosa.panel) quieta.llegar(cosa.panel);
    if (cosa.parte !== undefined) quieta.avanzar(cosa.parte);
    return repintar();
  }

  function medir() {
    const [m, d, b] = [marco, dibujo, barra].map(el => el.getBoundingClientRect());
    if (!(m.width > 0 && d.width > 0)) return;
    const escala = Math.min(ESCALA_MAX, ventana.devicePixelRatio || 1);
    // Solo lo que ocupan los paneles y la línea, dentro de lo que se ve: componer lo vacío también cuesta
    const izquierda = Math.floor(Math.max(m.left, d.left));
    const arriba = Math.floor(Math.max(m.top, d.top));
    const ancho = Math.ceil(Math.min(m.right, d.right)) - izquierda;
    const alto = Math.ceil(Math.min(m.bottom, b.bottom)) - arriba;
    if (!(ancho > 0 && alto > 0)) return;
    sitio = { left: `${izquierda - m.left}px`, top: `${arriba - m.top}px`, width: `${ancho}px`, height: `${alto}px` };
    Object.assign(lienzo.style, sitio);
    medidas = {
      ancho: Math.round(ancho * escala), alto: Math.round(alto * escala), escala,
      u: d.width / g.anchoTotal, x: d.left - izquierda, y: d.top - arriba,
      linea: { x: b.left - izquierda, y: b.top - arriba, w: b.width, h: b.height }
    };
    contar({ medidas });
  }

  nuevoLienzo();
  if (!animarse()) quedarseQuieta();
  medir();
  // Avisa ya colocado, así que medir no cuesta; y otra vez si la ventana cambia, o el texto pasa a dos líneas
  const vigia = ventana.ResizeObserver ? new ventana.ResizeObserver(medir) : null;
  vigia?.observe(marco);
  vigia?.observe(barra.parentElement);

  return {
    /** Se cumple cuando ya se mueve sin la página, o al pasar el tope: antes no hay que ocuparla. */
    lista,
    llegar(panel) { paneles.push(panel); contar({ panel }); },
    /** @param {number} hasta de 0 a 1 */
    avanzar(hasta) { parte = hasta; contar({ parte }); },
    cerrar() { obrero?.postMessage({ cierra: true }); },
    quitar() { vigia?.disconnect(); obrero?.terminate(); obrero = null; quieta = null; }
  };
}
