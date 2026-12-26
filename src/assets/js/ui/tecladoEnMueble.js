/**
 * El teclado doble en su sitio del mueble, delante del pie (module_research/mueble/estudio.md, «El
 * teclado»). Aquí, su caja en #viewportInner: con todo plano, la ocupa el mismo SVG de la ventana
 * flotante (ui/keyboardWindow.js lo trae y lo lleva), con las patas debajo; en perspectiva va en
 * volumen y lo pinta un lienzo WebGL, el del mueble entero (ui/vistaHibrida.js) o, sin él (modo
 * Ventanas), uno propio, que en los equipos sin WebGL es 2D. Entonces la caja solo recibe los toques.
 *
 * - Modo zoom: de lejos, un toque lo acerca. Plano y con las teclas de un tamaño que se pueda tocar,
 *   suena, y los dedos que empiezan en una tecla no mueven la vista: se pueden hacer acordes. En la
 *   madera y el cuero, el doble toque vuelve a la vista general, como en los paneles.
 * - Modo Ventanas: un toque lo saca a su ventana, y otro en su hueco lo devuelve.
 */

import { geometriaVista, isModoZoom, isMueblePlano, isVistaMueble } from '../utils/muebleState.js';
import { volumenDelTeclado } from '../utils/escenaMueble.js';
import { TECLADO } from '../utils/volumenTeclado.js';
import { crearDetectorToque } from '../utils/toqueSimple.js';
import { getBloqueoVista } from '../navigation/bloqueoVista.js';
import { isKeyboardOpen, ponerSitioDelTeclado, toggleKeyboard } from './keyboardWindow.js';
import { crearPintorTeclado } from './pintorTeclado.js';
import { crearPintorTeclado2D } from './pintorTeclado2D.js';
import { createLogger } from '../utils/logger.js';

const log = createLogger('TecladoEnMueble');

export const ID_TECLADO = 'tecladoEnMueble';
/** Lo que tiene que medir en pantalla (px CSS) para que suene: lo menos que mide su ventana. */
export const VIVO_MIN_PX = 300;
/** Tras acercarlo o sacarlo, un momento sin hacer caso: el segundo toque de un doble toque no es otro. */
const PAUSA_MS = 700;
const DOBLE_TOQUE_MS = 300;
const DOBLE_TOQUE_PX = 50;
/** Px del lienzo por px del mueble, como mucho: en 2D lo pinta el procesador, y de más cerca ya está el SVG. */
const TOPE = { webgl: 1, plano: .6 };
const PULSADA = '.key-pressed, .key-pressed-ajena';

let caja = null;
let sitio = null;

/** ¿Suenan ahora las teclas en el mueble? Plano, sin sacar, y de un tamaño que se pueda tocar. */
export const tecladoVivo = () => !!sitio?.firstElementChild && isVistaMueble() && isMueblePlano()
  && caja.getBoundingClientRect().width >= VIVO_MIN_PX;

/** ¿Es de una tecla que suena? Entonces el dedo es suyo, y la vista no se entera. */
export const esDeTeclaViva = (el) => !!el?.closest?.(`#${ID_TECLADO} :is(#keyboard-upper, #keyboard-lower)`) && tecladoVivo();

/**
 * @param {Object} o
 * @param {string} o.url la imagen del teclado, para la textura del lienzo propio
 * @param {() => boolean} o.hibrida si lo pinta el lienzo del mueble entero
 * @param {() => void} o.alPulsar han cambiado las teclas pulsadas, o se ha sacado o devuelto
 */
export function crearTecladoEnMueble({ url, hibrida, alPulsar = () => {}, doc = document }) {
  const div = (clase) => Object.assign(doc.createElement('div'), { className: clase });
  caja = div('mueble-pieza mueble-teclado');
  caja.id = ID_TECLADO;
  const patas = div('mueble-teclado__patas');
  patas.setAttribute('aria-hidden', 'true');
  sitio = div('mueble-teclado__sitio');
  caja.append(patas, sitio);
  ponerSitioDelTeclado(sitio, { vivo: tecladoVivo });

  let estado = { pulsadas: [], fuera: false };
  const propio = crearLienzoPropio({ url, doc, estado: () => estado });

  const leer = () => {
    const pulsadas = [...sitio.querySelectorAll(PULSADA)].map(k => k.id);
    const fuera = isKeyboardOpen();
    if (fuera === estado.fuera && pulsadas.join() === estado.pulsadas.join()) return;
    estado = { pulsadas, fuera };
    caja.classList.toggle('fuera', fuera);
    if (!hibrida()) propio.pintar();
    alPulsar();
  };
  new MutationObserver(leer).observe(sitio, { subtree: true, childList: true, attributes: true, attributeFilter: ['class'] });
  doc.addEventListener('synth:keyboardToggle', leer);
  escucharToques();

  return {
    caja,
    lienzo: propio.lienzo,
    estado: () => estado,
    /** La hoja del mueble acaba de ponerse: en plano, el dibujo y sus patas; si no, el lienzo. */
    colocar() {
      const plano = isMueblePlano();
      caja.classList.toggle('en-volumen', !plano);
      const { arribaPlano } = geometriaVista().g.teclado;
      patas.style.height = `${(arribaPlano / TECLADO.alto - 1) * 100}%`;
      propio.ensenar(isVistaMueble() && !hibrida() && !plano);
    },
    /** Sin el lienzo del mueble entero, aplana el suyo: en cada fotograma, con el aplanado que le toque. */
    animar(aplanadoEn, hasta) {
      if (hibrida()) return;
      propio.ensenar(true);
      // Al volver de cerca, el SVG se quita ya: si no, se verían los dos hasta que se acaba (lo repone `colocar`)
      if (propio.listo()) caja.classList.add('en-volumen');
      const paso = () => {
        propio.pintar(geometriaVista({ aplanado: aplanadoEn(performance.now()) }).g);
        if (performance.now() < hasta) requestAnimationFrame(paso);
      };
      paso();
    }
  };
}

function escucharToques() {
  const detector = crearDetectorToque();
  let pausaHasta = 0;
  let antes = null;
  caja.addEventListener('pointerdown', (e) => {
    if (esDeTeclaViva(e.target)) detector.cancel(); else detector.down(e);
  });
  caja.addEventListener('pointermove', (e) => detector.move(e));
  caja.addEventListener('pointercancel', (e) => detector.cancel(e));
  // El que se suelta fuera (encima del menú que acaba de abrir) también se ha soltado
  caja.ownerDocument.addEventListener('pointerup', (e) => { if (!caja.contains(e.target)) detector.cancel(e); }, true);
  caja.addEventListener('pointerup', (e) => {
    if (!detector.up(e) || !isVistaMueble() || performance.now() < pausaHasta) return;
    const hacer = (que) => { antes = null; pausaHasta = performance.now() + PAUSA_MS; que(); };
    if (!isModoZoom()) { hacer(toggleKeyboard); return; }
    const candado = getBloqueoVista();
    if (isKeyboardOpen() || candado.panLocked || candado.zoomLocked) return;
    const ir = (adonde) => hacer(() => window.__synthAnimateToPanel?.(adonde));
    if (!tecladoVivo()) { ir(ID_TECLADO); return; }
    const doble = antes && e.timeStamp - antes.t < DOBLE_TOQUE_MS && Math.hypot(e.clientX - antes.x, e.clientY - antes.y) < DOBLE_TOQUE_PX;
    if (doble) ir(null); else antes = { t: e.timeStamp, x: e.clientX, y: e.clientY };
  });
}

/** El lienzo del teclado solo, para cuando no está el del mueble entero. No se crea hasta que hace falta. */
function crearLienzoPropio({ url, doc, estado }) {
  const lienzo = doc.createElement('canvas');
  lienzo.className = 'mueble-pieza mueble-teclado-lienzo';
  lienzo.setAttribute('aria-hidden', 'true');
  let gl = null;
  let pintor = null;
  let lista = null;
  let puesto = false;

  function preparar(img) {
    const c = doc.createElement('canvas');
    // Potencia de dos: WebGL 1 no hace reducciones de otra cosa
    c.width = 2048;
    c.height = 1024;
    const cx = c.getContext('2d');
    cx.imageSmoothingQuality = 'high';
    cx.drawImage(img, 0, 0, c.width, c.height);
    gl = lienzo.getContext('webgl2', { depth: false }) || lienzo.getContext('webgl', { depth: false });
    if (!gl) {
      // El que ha dicho que no a WebGL todavía puede dar uno 2D
      const plano = lienzo.getContext('2d');
      if (!plano) throw new Error('este navegador no da ni WebGL ni 2D');
      pintor = crearPintorTeclado2D(plano, c);
      log.info('Sin WebGL: el teclado del mueble, en 2D');
      return;
    }
    pintor = crearPintorTeclado(gl);
    gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, c);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  }
  function cargar() {
    lista ??= new Promise((bien, mal) => {
      const img = new Image();
      img.onload = () => bien(img);
      img.onerror = () => mal(new Error(`no se pudo cargar ${url}`));
      img.src = url;
    }).then((img) => {
      preparar(img);
      lienzo.addEventListener('webglcontextlost', (ev) => { ev.preventDefault(); pintor = null; });
      lienzo.addEventListener('webglcontextrestored', () => { preparar(img); pintar(); });
      pintar();
    }).catch((err) => log.error(`El teclado no se ve en el mueble: ${err?.message || err}`));
  }
  function pintar(g = geometriaVista().g) {
    if (!puesto || !pintor) return;
    const centro = g.margenX + g.ancho / 2;
    // Siempre la misma caja, para que no cambie al aplanar: desde donde empieza a asomar hasta los pies
    const c = { x: centro - 1700, y: g.yPupitre + 450, ancho: 3400, alto: g.sueloPlano * 1.15 - 450 };
    const padre = lienzo.parentElement;
    const enPantalla = padre.getBoundingClientRect().width / (padre.offsetWidth || 1) * (window.devicePixelRatio || 1);
    const s = Math.min(gl ? TOPE.webgl : TOPE.plano, Math.max(.2, enPantalla * 1.3));
    const [w, h] = [Math.round(c.ancho * s), Math.round(c.alto * s)];
    if (lienzo.width !== w || lienzo.height !== h) { lienzo.width = w; lienzo.height = h; }
    Object.assign(lienzo.style, { left: `${c.x}px`, top: `${c.y}px`, width: `${c.ancho}px`, height: `${c.alto}px` });
    if (gl) {
      gl.viewport(0, 0, w, h);
      gl.clear(gl.COLOR_BUFFER_BIT);
    }
    pintor.pintar(g, { s, x: -c.x * s, y: -c.y * s, w, h }, volumenDelTeclado(g, estado()));
  }
  return {
    lienzo,
    pintar,
    listo: () => !!pintor,
    ensenar(si) {
      puesto = si;
      lienzo.classList.toggle('escondido', !si);
      if (!si) return;
      cargar();
      pintar();
    }
  };
}
