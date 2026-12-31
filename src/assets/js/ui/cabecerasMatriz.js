/**
 * Cabeceras fijas de las matrices de los paneles 5 y 6 (TODO.md, «Matrices:
 * cabeceras siempre visibles»; design/cabeceras-matrices/ESTUDIO.md).
 *
 * Con miles de pines cuesta seguir a qué fila y columna corresponde cada uno.
 * En este modo, al ampliar o desplazar una matriz, los rótulos de las
 * columnas (arriba) y de las filas (izquierda) se quedan pegados al borde
 * visible, siempre dentro de la matriz, como las cabeceras fijas de una hoja
 * de cálculo. Funciona igual en una PiP que en la vista general con zoom: se
 * mide dónde queda el panel en pantalla y qué parte de él se ve.
 *
 * Los rótulos van a trazos en el fondo vectorial del panel (panel5_bg.svg,
 * panel6_bg.svg). Cada franja es una ventana recortada a ese mismo SVG: la de
 * arriba, la de la izquierda y la esquina, que tapa el cruce de las dos. Solo
 * se mueven con transform, así que no se toca ningún pin. Las franjas tapan
 * los pines que quedan debajo y no dejan tocarlos: es el precio del modo
 * (decidido por Carlos, 13-dic-2026).
 *
 * Además, con el modo puesto o sin él, se iluminan la fila y la columna del
 * pin que está bajo el puntero o el dedo: por la rejilla, en ángulo desde las
 * cabeceras hasta el pin, y en las franjas abriéndose por niveles, casilla a
 * casilla, desde su número hasta el módulo (ui/nivelesCabeceras.js).
 *
 * Y tocar la casilla de una fila o de una columna la deja encendida entera, de punta a punta de la
 * matriz, hasta tocarla otra vez (ui/toqueCabeceras.js); la de un rótulo de grupo, todas las suyas.
 * Una casilla de cada eje como mucho, y con las dos, su cruce señalado. No pone ningún pin ni se guarda en los patches. Aparte de la luz de paso, que
 * sigue yendo por donde va el puntero.
 *
 * @module ui/cabecerasMatriz
 */

import { guardarAjuste } from '../utils/almacen.js';
import { STORAGE_KEYS } from '../utils/constants.js';
import { onLocaleChange } from '../i18n/index.js';
import { NIVELES, TONOS, caminoDeCasilla, casillaDeCabecera, mismaCasilla, siluetaDeCabecera, tinteDeLuz, trozosDeCasilla } from './nivelesCabeceras.js';
import { escucharToqueEnCabeceras } from './toqueCabeceras.js';

/** Lado del panel en px (--panel-width) y del viewBox de su fondo, en mm. */
export const PANEL_PX = 760;
export const FONDO_MM = 210;
/** Por debajo de esta escala del panel, los números de las cabeceras no se leen (ni se tocan). */
export const ESCALA_LEGIBLE = 0.75;

/**
 * Bordes de las franjas en mm del fondo, medidos sobre panel5_bg.svg y
 * panel6_bg.svg (son iguales). Cada uno es el borde exterior del trazo de su
 * línea, para que la línea quede dentro de la franja.
 * - arriba: la horizontal bajo los números de columna (y 23,89; trazo 0,26)
 * - izquierda: la vertical tras los números de fila (x 24,44; trazo 0,26)
 * - abajo: la horizontal que cierra la última fila (y 192,24; trazo 0,37)
 * - derecha: donde acaban las horizontales de las filas, con los números
 *   de fila de la derecha (x 196,06; trazo 0,26)
 */
export const BORDES_FONDO_MM = Object.freeze({
  arriba: 23.89 + 0.13,
  izquierda: 24.44 + 0.13,
  abajo: 192.24 + 0.185,
  derecha: 196.06 + 0.13
});

/**
 * Las tres franjas en px del panel y hasta dónde pueden bajar o correrse sin
 * salirse de la matriz.
 * @param {typeof BORDES_FONDO_MM} [bordes]
 */
export function geometriaCabeceras(bordes = BORDES_FONDO_MM) {
  const k = PANEL_PX / FONDO_MM;
  const arriba = bordes.arriba * k;
  const izquierda = bordes.izquierda * k;
  const abajo = bordes.abajo * k;
  const derecha = bordes.derecha * k;
  return {
    arriba: { x: izquierda, y: 0, w: derecha - izquierda, h: arriba },
    izquierda: { x: 0, y: arriba, w: izquierda, h: abajo - arriba },
    esquina: { x: 0, y: 0, w: izquierda, h: arriba },
    // La franja de arriba baja hasta que su borde inferior llega al final de
    // la rejilla; la de la izquierda se corre hasta el final por la derecha.
    maxY: abajo - arriba,
    maxX: derecha - izquierda
  };
}

/**
 * Lo que se ve del panel, en px del panel: la esquina superior izquierda del
 * recorte (la ventana, la PiP) llevada a las coordenadas del panel.
 * @param {{left:number, top:number, width:number}} cajaPanel - getBoundingClientRect del panel
 * @param {{left:number, top:number}} recorte - caja de lo visible, en px de pantalla
 * @param {number} [anchoPanel]
 * @returns {{left:number, top:number, escala:number}|null}
 */
export function visibleEnPanel(cajaPanel, recorte, anchoPanel = PANEL_PX) {
  if (!cajaPanel || !recorte || !(cajaPanel.width > 0) || !(anchoPanel > 0)) return null;
  const escala = cajaPanel.width / anchoPanel;
  return {
    left: (recorte.left - cajaPanel.left) / escala,
    top: (recorte.top - cajaPanel.top) / escala,
    escala
  };
}

/**
 * Cuánto se mueven las franjas: lo que se haya salido el panel por arriba y
 * por la izquierda, sin bajar de su sitio ni salirse de la matriz.
 * @param {{left:number, top:number}|null} visible - de visibleEnPanel
 * @param {{maxX:number, maxY:number}} geo - de geometriaCabeceras
 * @returns {{tx:number, ty:number}}
 */
export function desplazamientoCabeceras(visible, geo) {
  if (!visible) return { tx: 0, ty: 0 };
  const sujetar = (v, max) => (Number.isFinite(v) ? Math.min(Math.max(v, 0), max) : 0);
  return { tx: sujetar(visible.left, geo.maxX), ty: sujetar(visible.top, geo.maxY) };
}

/**
 * Las franjas de una matriz cuando no se ve su panel sino su textura (la vista en movimiento,
 * ui/vistaHibrida.js): qué trozo de la textura va en qué sitio. Los rótulos ya están en ella, y en
 * su sitio (cabecerasEnSuSitio), así que basta con volver a dibujar esos trozos donde toca.
 * @param {{x:number, y:number, w:number, h:number}} panel dónde está el panel (px del mueble)
 * @param {{s:number, x:number, y:number, w:number, h:number}} vista escala, desplazamiento y ventana (px CSS)
 * @param {ReturnType<CabecerasMatriz['luzFija']>} [luz] la fila y la columna que se han dejado encendidas
 * @returns {{x:number, y:number, w:number, h:number, trozo?:{x:number, y:number, w:number, h:number}, luz?:number, alfa?:number, tinte?:number[]}[]}
 *   por orden de pintado, en px del mueble; los trozos, de 0 a 1 de la textura. Las sombras, sin luz
 */
export function franjasEnTextura(panel, vista, geo = GEO, luz = null) {
  const caja = { left: vista.x + panel.x * vista.s, top: vista.y + panel.y * vista.s, width: panel.w * vista.s };
  if (caja.left >= vista.w || caja.top >= vista.h || caja.left + caja.width <= 0 || caja.top + panel.h * vista.s <= 0) return [];
  const visible = visibleEnPanel(caja, { left: 0, top: 0 });
  const { tx, ty } = desplazamientoCabeceras(visible, geo);
  const k = panel.w / PANEL_PX;
  const poner = (de, a) => ({
    x: panel.x + a.x * k, y: panel.y + a.y * k, w: a.w * k, h: a.h * k,
    trozo: { x: de.x / PANEL_PX, y: de.y / PANEL_PX, w: de.w / PANEL_PX, h: de.h / PANEL_PX }
  });
  const correr = (f, dx, dy) => poner(f, { ...f, x: f.x + dx, y: f.y + dy });
  // Lo encendido: por la rejilla, debajo de las franjas, y en cada una lo suyo
  const encender = (lista, dx, dy) => (lista || []).map(({ tinte, ...r }) => ({
    x: panel.x + (r.x + dx) * k, y: panel.y + (r.y + dy) * k, w: r.w * k, h: r.h * k, tinte
  }));
  const piezas = encender(luz?.rejilla, 0, 0);
  if (!tx && !ty) return [...piezas, ...encender(luz?.izquierda, 0, 0), ...encender(luz?.arriba, 0, 0)];
  /** La sombra que las separa de los pines: negro, en tiras que se van aclarando. */
  const sombra = ({ corrida, sigma, fuerza }, f, dx, dy, lados) => {
    const paso = sigma / 4;
    for (let d = 0; d < corrida + 2 * sigma; d += paso) {
      const alfa = fuerza / (1 + Math.exp(1.7 * (d + paso / 2 - corrida) / sigma));
      const [x, y] = [f.x + dx, f.y + dy];
      if (lados.derecha) piezas.push({ ...poner(ESQUINA_LISA, { x: x + f.w + d, y, w: paso, h: f.h }), luz: 0, alfa });
      if (lados.abajo) piezas.push({ ...poner(ESQUINA_LISA, { x, y: y + f.h + d, w: f.w, h: paso }), luz: 0, alfa });
    }
  };
  if (tx) { piezas.push(correr(geo.izquierda, tx, 0)); sombra(SOMBRA_FRANJA, geo.izquierda, tx, 0, { derecha: true }); }
  piezas.push(...encender(luz?.izquierda, tx, 0));
  if (ty) { piezas.push(correr(geo.arriba, 0, ty)); sombra(SOMBRA_FRANJA, geo.arriba, 0, ty, { abajo: true }); }
  piezas.push(...encender(luz?.arriba, 0, ty));
  piezas.push(correr(geo.esquina, tx, ty));
  sombra(SOMBRA_ESQUINA, geo.esquina, tx, ty, { derecha: true, abajo: true });
  // En la textura el botón tiene su tamaño mayor; muy ampliado es más pequeño: se tapa con un
  // trozo liso de la esquina y se pone del suyo
  const lado = tamBoton(visible?.escala);
  if (lado < BOTON_MAX_PX) {
    const boton = (l) => ({ x: tx + l * BOTON_BORDE, y: ty + l * BOTON_BORDE, w: l, h: l });
    const tapa = boton(BOTON_MAX_PX);
    piezas.push(poner(ESQUINA_LISA, { x: tapa.x - 1, y: tapa.y - 1, w: tapa.w + 2, h: tapa.h + 2 }));
    piezas.push(poner({ ...tapa, x: tapa.x - tx, y: tapa.y - ty }, boton(lado)));
  }
  return piezas;
}

/**
 * Lo de las cabeceras que el lienzo pone encima de la textura de un panel (ui/vistaHibrida.js): las
 * franjas, si están fijas y el mueble plano, y la fila y la columna que se han dejado encendidas,
 * también de lejos.
 * @param {{id:string, x:number, y:number, w:number, h:number}} panel la pieza del panel
 * @param {object} vista
 * @param {boolean} plano
 */
export function cabecerasEnTextura(panel, vista, plano) {
  const luz = instancias.find((c) => c.panel.id === panel.id)?.luzFija() ?? null;
  if (plano && getCabecerasFijas()) return franjasEnTextura(panel, vista, GEO, luz);
  return luz ? franjasEnTextura(panel, vista, SIN_CORRER, luz) : [];
}

/**
 * En la foto de un panel, las franjas y el botón van en su sitio, esté como esté la vista al
 * hacerla: lo que siguen es a la vista, no al estado del panel. Si no, se quedaban pegadas en la
 * textura donde estuvieran en ese momento.
 * @param {HTMLElement} clon la copia del panel que se va a fotografiar
 */
export function cabecerasEnSuSitio(clon) {
  for (const host of clon.querySelectorAll('.matriz-cabeceras')) {
    host.classList.remove('is-iluminada', 'con-columna', 'con-fila');
    for (const el of host.querySelectorAll('.is-fija')) el.classList.remove('is-fija');
    host.style.setProperty('--matriz-cabeceras-boton', `${BOTON_MAX_PX}px`);
    for (const el of host.querySelectorAll('.matriz-cabecera, .matriz-cabeceras__boton')) {
      el.style.transform = '';
      el.classList.remove('is-despegada');
    }
  }
}

/** Intersección de dos cajas de pantalla (o la primera, si falta la segunda). */
function cortar(a, b) {
  if (!b) return a;
  return {
    left: Math.max(a.left, b.left),
    top: Math.max(a.top, b.top),
    right: Math.min(a.right, b.right),
    bottom: Math.min(a.bottom, b.bottom)
  };
}

const NOMBRES = ['izquierda', 'arriba', 'esquina'];

/** El botón: su lado mayor (px del panel) y, en lados, lo que se separa de la esquina (main.css). */
const BOTON_MAX_PX = 22;
const BOTON_BORDE = 0.3;
/** Un trozo de la esquina sin nada escrito, en los dos fondos (px del panel). */
const ESQUINA_LISA = { x: 8, y: 62, w: 16, h: 16 };
/** Las sombras de main.css (.is-despegada y la esquina): corrida, media del desenfoque y opacidad. */
const SOMBRA_FRANJA = { corrida: 2, sigma: 2, fuerza: 0.35 };
const SOMBRA_ESQUINA = { corrida: 1, sigma: 1.5, fuerza: 0.25 };
const GEO = geometriaCabeceras();
/** Para las cabeceras sin fijar: se quedan en su sitio. */
const SIN_CORRER = { ...GEO, maxX: 0, maxY: 0 };

/** La luz a lo largo de la rejilla, y el recuadro del cruce (main.css, .matriz-cabeceras__linea y __cruce). */
const TONO_LINEA = 0.3;
const TINTE_LINEA = tinteDeLuz(TONO_LINEA);
const TINTE_CRUCE = [0.8, 0.16, 0.02];
/** El recuadro: su grueso y lo que se separa de la casilla (px del panel). */
const CRUCE_PX = 1.5;

/**
 * Deja sin luz el hueco de la matriz que cruza un grupo. Lo normal es que no haya ninguno, y vale el
 * fondo de main.css. Con el fondo y no con un recorte, que encarece el panel entero (siluetaDeCabecera).
 */
function fondoDeTrozos({ ini, trozos }, esFila) {
  if (trozos.length < 2) return '';
  const paradas = trozos.flatMap((t, i) => [
    ...(i ? [`transparent ${trozos[i - 1].fin - ini}px ${t.ini - ini}px`] : []),
    `rgba(255, 166, 0, ${TONO_LINEA}) ${t.ini - ini}px ${t.fin - ini}px`
  ]);
  return `linear-gradient(to ${esFila ? 'bottom' : 'right'}, ${paradas.join(', ')})`;
}

/** Lado del botón del modo en px del panel, para que mida unos 28 px en pantalla. */
export function tamBoton(escala) {
  if (!(escala > 0)) return 14;
  return Math.round(Math.min(BOTON_MAX_PX, Math.max(8, 28 / escala)) * 4) / 4;
}

/**
 * Las franjas de una matriz: un contenedor en el panel con las tres ventanas
 * al fondo, la luz de la fila y la de la columna, y el botón del modo.
 */
export class CabecerasMatriz {
  /**
   * @param {object} opts
   * @param {HTMLElement} opts.panel - el panel (#panel-5, #panel-6)
   * @param {object} opts.niveles - las casillas de sus cabeceras (NIVELES, ui/nivelesCabeceras.js)
   * @param {string} opts.urlFondo - el SVG del fondo del panel
   * @param {Function} [opts.alPulsarBoton] - el botón del modo
   * @param {Function} [opts.textos] - () => ({ activar, desactivar })
   */
  constructor({ panel, niveles, urlFondo, alPulsarBoton = null, textos = null }) {
    this.panel = panel;
    this.niveles = niveles;
    this.urlFondo = urlFondo;
    this.geo = geometriaCabeceras();
    this.fijas = false;
    this.tx = 0;
    this.ty = 0;
    this._alPulsarBoton = alPulsarBoton;
    this._textos = textos;
    this._luces = { columnas: new Map(), filas: new Map() };
    this._iluminadas = { columnas: null, filas: null };
    /** La columna y la fila que se han dejado encendidas (de 0 en adelante; un grupo, [primera, última]), o null. */
    this.fijadas = { columnas: null, filas: null };
    this._montar();
  }

  /** @private */
  _montar() {
    const host = document.createElement('div');
    host.className = 'matriz-cabeceras';
    host.setAttribute('aria-hidden', 'true');
    // La luz por la rejilla, en ángulo: la columna del pin desde las
    // cabeceras de arriba hasta él y su fila desde las de la izquierda hasta
    // él (no la cruz entera: Carlos, 13-dic-2026). Van antes que las franjas:
    // con el modo puesto, las franjas las tapan donde están.
    this.cruzColumna = document.createElement('div');
    this.cruzColumna.className = 'matriz-cabeceras__cruz matriz-cabeceras__cruz--columna';
    this.cruzFila = document.createElement('div');
    this.cruzFila.className = 'matriz-cabeceras__cruz matriz-cabeceras__cruz--fila';
    host.appendChild(this.cruzColumna);
    host.appendChild(this.cruzFila);
    // Las que se dejan encendidas, de punta a punta, y su cruce
    this.lineas = {};
    for (const [cual, clase] of [['columnas', 'linea matriz-cabeceras__linea--columna'], ['filas', 'linea matriz-cabeceras__linea--fila'], ['cruce', 'cruce']]) {
      const el = document.createElement('div');
      el.className = `matriz-cabeceras__${clase}`;
      host.appendChild(el);
      this.lineas[cual] = el;
    }
    this.franjas = {};
    for (const nombre of NOMBRES) {
      const f = this.geo[nombre];
      const franja = document.createElement('div');
      franja.className = `matriz-cabecera matriz-cabecera--${nombre}`;
      franja.style.left = `${f.x}px`;
      franja.style.top = `${f.y}px`;
      franja.style.width = `${f.w}px`;
      franja.style.height = `${f.h}px`;
      // El fondo entero, corrido para que por la ventana se vea su trozo. La
      // imagen se carga al poner el modo por primera vez.
      const img = document.createElement('img');
      img.className = 'matriz-cabecera__fondo';
      img.alt = '';
      img.draggable = false;
      img.decoding = 'async';
      img.style.left = `${-f.x}px`;
      img.style.top = `${-f.y}px`;
      franja.appendChild(img);
      host.appendChild(franja);
      this.franjas[nombre] = { franja, img };
    }

    // El botón del modo: siempre en la esquina visible de la matriz, con el
    // modo puesto o sin él, para poder ponerlo ya ampliada y desplazada.
    const boton = document.createElement('button');
    boton.type = 'button';
    boton.className = 'matriz-cabeceras__boton';
    boton.dataset.preventPan = 'true';
    boton.innerHTML = `<svg viewBox="0 0 24 24" width="100%" height="100%" aria-hidden="true">
      <rect x="3" y="3" width="18" height="18" rx="2" fill="none" stroke="currentColor" stroke-width="2"/>
      <path d="M3 9h18M9 3v18" stroke="currentColor" stroke-width="2"/>
      <path class="matriz-cabeceras__boton-relleno" d="M4 4h16v4H8v12H4z" fill="currentColor"/>
    </svg>`;
    boton.addEventListener('click', (ev) => {
      ev.preventDefault();
      ev.stopPropagation();
      this._alPulsarBoton?.();
    });
    // Que el doble clic o el doble toque en el botón no amplíen la vista.
    boton.addEventListener('dblclick', (ev) => ev.stopPropagation());
    host.appendChild(boton);
    this.boton = boton;
    this.bx = 0;
    this.by = 0;

    this.host = host;
    this.panel.appendChild(host);
    this._ponerTextoBoton();
  }

  /** @private */
  _ponerTextoBoton() {
    const textos = this._textos?.() || {};
    const texto = this.fijas ? textos.desactivar : textos.activar;
    if (texto) {
      this.boton.setAttribute('aria-label', texto);
      this.boton.title = texto;
    }
    this.boton.setAttribute('aria-pressed', String(this.fijas));
  }

  /** Pone o quita el modo en esta matriz. */
  setFijas(fijas) {
    this.fijas = !!fijas;
    if (this.fijas) {
      for (const { img } of Object.values(this.franjas)) {
        if (!img.getAttribute('src')) img.src = this.urlFondo;
      }
    }
    this.host.classList.toggle('is-fijas', this.fijas);
    this._ponerTextoBoton();
    if (!this.fijas) this.colocar(0, 0);
  }

  /**
   * Mueve el botón (en px del panel), aparte de las franjas: va pegado a la
   * esquina visible aunque el modo esté quitado.
   * @returns {boolean} si se ha movido
   */
  colocarBoton(bx, by) {
    if (Math.abs(bx - this.bx) < 0.01 && Math.abs(by - this.by) < 0.01) return false;
    this.bx = bx;
    this.by = by;
    this.boton.style.transform = bx || by ? `translate(${bx}px, ${by}px)` : '';
    return true;
  }

  /**
   * Mueve las franjas (en px del panel).
   * @returns {boolean} si se han movido
   */
  colocar(tx, ty) {
    if (Math.abs(tx - this.tx) < 0.01 && Math.abs(ty - this.ty) < 0.01) return false;
    this.tx = tx;
    this.ty = ty;
    const { izquierda, arriba, esquina } = this.franjas;
    izquierda.franja.style.transform = tx ? `translate(${tx}px, 0)` : '';
    arriba.franja.style.transform = ty ? `translate(0, ${ty}px)` : '';
    esquina.franja.style.transform = tx || ty ? `translate(${tx}px, ${ty}px)` : '';
    izquierda.franja.classList.toggle('is-despegada', tx > 0);
    arriba.franja.classList.toggle('is-despegada', ty > 0);
    return true;
  }

  /**
   * La parte del panel que se ve: la ventana y, si el panel está en una PiP,
   * su ventana. En la vista general, solo cuando se maneja con zoom y el
   * mueble ya está plano: en perspectiva (mueble-en-perspectiva, con todo
   * alejado) los paneles llevan rotateX, su caja en pantalla no sirve para
   * medir, y además se ven enteros. Si no, las franjas no se mueven.
   * @returns {{left:number, top:number, right:number, bottom:number}|null}
   */
  _recorte() {
    if (typeof window === 'undefined') return null;
    const pip = this.panel.closest?.('.pip-viewport');
    const cuerpo = document.body?.classList;
    if (!pip && (!cuerpo?.contains('modo-zoom') || cuerpo.contains('mueble-en-perspectiva'))) return null;
    const ventana = { left: 0, top: 0, right: window.innerWidth, bottom: window.innerHeight };
    const marco = pip || document.getElementById('viewportOuter');
    return cortar(ventana, marco?.getBoundingClientRect?.());
  }

  /**
   * Recoloca el botón y, con el modo puesto, las franjas, donde toca según lo
   * que se ve ahora del panel.
   * @returns {boolean} si se ha movido algo
   */
  actualizar() {
    const recorte = this._recorte();
    if (!recorte) {
      const b = this.colocarBoton(0, 0);
      return this.colocar(0, 0) || b;
    }
    const caja = this.panel.getBoundingClientRect();
    if (!(caja.width > 0)) return false;
    const visible = visibleEnPanel(caja, recorte, this.panel.offsetWidth || PANEL_PX);
    this._ajustarBoton(visible.escala);
    const { tx, ty } = desplazamientoCabeceras(visible, this.geo);
    const movido = this.colocarBoton(tx, ty);
    return (this.fijas ? this.colocar(tx, ty) : false) || movido;
  }

  /**
   * El botón va en la esquina, que crece con el zoom: se mantiene de unos
   * 28 px en pantalla (entre 8 y 22 px del panel).
   * @private
   */
  _ajustarBoton(escala) {
    const lado = tamBoton(escala);
    if (lado === this._ladoBoton) return;
    this._ladoBoton = lado;
    this.host.style.setProperty('--matriz-cabeceras-boton', `${lado}px`);
  }

  /**
   * La luz de una fila, de una columna o de un grupo de ellas: su silueta, ya puesta y apagada en su franja
   * (la de la columna, en la de arriba; la de la fila, en la izquierda), y su
   * casilla en la rejilla, en px del panel. Se hace la primera vez que hace
   * falta y se queda: pasar de un pin a otro es apagar una y encender otra.
   * Null en los huecos.
   * @private
   */
  _luz(cual, indice) {
    const hechas = this._luces[cual];
    const clave = Array.isArray(indice) ? indice.join('-') : indice;
    let luz = hechas.get(clave);
    if (luz === undefined) {
      const k = PANEL_PX / FONDO_MM;
      const eje = this.niveles[cual];
      const camino = caminoDeCasilla(eje, indice);
      const esFila = cual === 'filas';
      const franja = esFila ? 'izquierda' : 'arriba';
      luz = camino && {
        el: document.createElement('div'),
        niveles: camino.niveles,
        ini: camino.niveles.at(-1).ini * k,
        fin: camino.niveles.at(-1).fin * k,
        trozos: trozosDeCasilla(eje, camino.niveles.at(-1)).map((t) => ({ ini: t.ini * k, fin: t.fin * k }))
      };
      if (luz) {
        luz.el.className = `matriz-cabecera__luz matriz-cabecera__luz--${esFila ? 'fila' : 'columna'}`;
        const { caja, piezas } = siluetaDeCabecera(camino, k, this.geo[franja], esFila);
        Object.assign(luz.el.style, caja);
        for (const pieza of piezas) Object.assign(luz.el.appendChild(document.createElement('div')).style, pieza);
        this.franjas[franja].franja.appendChild(luz.el);
      }
      hechas.set(clave, luz);
    }
    return luz;
  }

  /**
   * Ilumina la columna y la fila de un pin (o nada, con null).
   * @param {{r:number, c:number}|null} pin
   */
  iluminar(pin) {
    const columna = pin ? this._luz('columnas', pin.c) : null;
    const fila = pin ? this._luz('filas', pin.r) : null;
    if (!columna || !fila) {
      this.host.classList.remove('is-iluminada');
      return;
    }
    const { arriba, izquierda } = this.geo;
    const antes = this._iluminadas;
    const nuevaColumna = antes.columnas !== columna;
    const nuevaFila = antes.filas !== fila;
    // El ángulo: la columna baja hasta la casilla del pin (incluida) y la fila
    // llega hasta ella (sin incluirla, para no iluminarla dos veces). Con el
    // ancho de su casilla en el dibujo, para seguir a la silueta sin escalón.
    if (nuevaColumna) {
      antes.columnas?.el.classList.remove('is-encendida');
      columna.el.classList.add('is-encendida');
      this.cruzColumna.style.left = `${columna.ini}px`;
      this.cruzColumna.style.width = `${columna.fin - columna.ini}px`;
      this.cruzColumna.style.top = `${izquierda.y}px`;
      this.cruzFila.style.left = `${arriba.x}px`;
      this.cruzFila.style.width = `${Math.max(0, columna.ini - arriba.x)}px`;
    }
    if (nuevaFila) {
      antes.filas?.el.classList.remove('is-encendida');
      fila.el.classList.add('is-encendida');
      this.cruzFila.style.top = `${fila.ini}px`;
      this.cruzFila.style.height = `${fila.fin - fila.ini}px`;
      this.cruzColumna.style.height = `${Math.max(0, fila.fin - izquierda.y)}px`;
    }
    antes.columnas = columna;
    antes.filas = fila;
    this.host.classList.add('is-iluminada');
  }

  /**
   * La casilla de cabecera que hay en un punto de la pantalla, donde estén ahora las franjas, por pequeña
   * que se vea: desde donde responden los pines. Ninguna bajo la esquina.
   * @returns {{cual:'columnas'|'filas', indice:number|number[]}|null} un grupo, [primera, última]
   */
  casillaEn(clientX, clientY) {
    // En perspectiva el panel solo se mira, los pines también (muebleView.js), y su caja no sirve para medir
    if (!this.panel.closest('.pip-viewport') && document.body.classList.contains('mueble-en-perspectiva')) return null;
    const caja = this.panel.getBoundingClientRect();
    const escala = caja.width / PANEL_PX;
    if (!(escala > 0)) return null;
    // En px del panel, contando desde donde está la esquina
    const x = (clientX - caja.left) / escala - this.tx;
    const y = (clientY - caja.top) / escala - this.ty;
    const { w, h } = this.geo.esquina;
    const mm = FONDO_MM / PANEL_PX;
    const [cual, indice] = y < h && x >= w
      ? ['columnas', casillaDeCabecera(this.niveles.columnas, (x + this.tx) * mm, y * mm)]
      : x < w && y >= h ? ['filas', casillaDeCabecera(this.niveles.filas, (y + this.ty) * mm, x * mm)] : ['', null];
    return indice === null ? null : { cual, indice };
  }

  /**
   * Deja encendidas una columna y una fila, enteras, o un grupo de ellas ([primera, última]); null
   * apaga, y lo que no se diga se queda.
   * @param {{columnas?:number|number[]|null, filas?:number|number[]|null}} que
   */
  fijar(que) {
    const { arriba, izquierda } = this.geo;
    let cambia = false;
    for (const cual of ['columnas', 'filas']) {
      const antes = this.fijadas[cual];
      const luz = que[cual] === undefined ? undefined : que[cual] === null ? null : this._luz(cual, que[cual]);
      const nueva = luz ? que[cual] : null;
      if (luz === undefined || mismaCasilla(nueva, antes)) continue;
      cambia = true;
      if (antes !== null) this._luz(cual, antes).el.classList.remove('is-fija');
      this.fijadas[cual] = nueva;
      this.host.classList.toggle(cual === 'columnas' ? 'con-columna' : 'con-fila', !!luz);
      if (!luz) continue;
      luz.el.classList.add('is-fija');
      const [x, y, w, h] = cual === 'columnas'
        ? [luz.ini, izquierda.y, luz.fin - luz.ini, izquierda.h] : [arriba.x, luz.ini, arriba.w, luz.fin - luz.ini];
      Object.assign(this.lineas[cual].style, { left: `${x}px`, top: `${y}px`, width: `${w}px`, height: `${h}px`, background: fondoDeTrozos(luz, cual === 'filas') });
    }
    if (!cambia) return;
    const { columna, fila } = this._fijas();
    if (columna && fila) {
      const m = CRUCE_PX;
      Object.assign(this.lineas.cruce.style, {
        left: `${columna.ini - m}px`, top: `${fila.ini - m}px`,
        width: `${columna.fin - columna.ini + 2 * m}px`, height: `${fila.fin - fila.ini + 2 * m}px`
      });
    }
    document.dispatchEvent(new CustomEvent('synth:luzDeMatriz', { detail: { panel: this.panel.id } }));
  }

  /** @private */
  _fijas() {
    const { columnas, filas } = this.fijadas;
    return {
      columna: columnas === null ? null : this._luz('columnas', columnas),
      fila: filas === null ? null : this._luz('filas', filas)
    };
  }

  /**
   * Lo encendido, en rectángulos con su tinte (px del panel), para quien lo pinta en un lienzo: lo
   * que va por la rejilla y lo que va en cada franja.
   * @returns {{rejilla:object[], arriba:object[], izquierda:object[]}|null}
   */
  luzFija() {
    const { columna, fila } = this._fijas();
    if (!columna && !fila) return null;
    const { arriba, izquierda } = this.geo;
    const k = PANEL_PX / FONDO_MM;
    const deNiveles = (luz, esFila) => (luz ? luz.niveles.map((n, i, todos) => {
      const largo = [n.desde * k, (n.hasta - n.desde) * k];
      const ancho = [n.ini * k, (n.fin - n.ini) * k];
      const [[x, w], [y, h]] = esFila ? [largo, ancho] : [ancho, largo];
      return { x, y, w, h, tinte: tinteDeLuz(TONOS[Math.min(todos.length - 1 - i, TONOS.length - 1)]) };
    }) : []);
    const rejilla = [];
    for (const t of columna?.trozos ?? []) rejilla.push({ x: t.ini, y: izquierda.y, w: t.fin - t.ini, h: izquierda.h, tinte: TINTE_LINEA });
    for (const t of fila?.trozos ?? []) rejilla.push({ x: arriba.x, y: t.ini, w: arriba.w, h: t.fin - t.ini, tinte: TINTE_LINEA });
    if (columna && fila) {
      const m = CRUCE_PX;
      const [x, y, w, h] = [columna.ini - m, fila.ini - m, columna.fin - columna.ini + 2 * m, fila.fin - fila.ini + 2 * m];
      for (const r of [{ x, y, w, h: m }, { x, y: y + h - m, w, h: m }, { x, y: y + m, w: m, h: h - 2 * m }, { x: x + w - m, y: y + m, w: m, h: h - 2 * m }]) {
        rejilla.push({ ...r, tinte: TINTE_CRUCE });
      }
    }
    return { rejilla, arriba: deNiveles(columna, false), izquierda: deNiveles(fila, true) };
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// El modo, para todas las matrices
// ─────────────────────────────────────────────────────────────────────────────

const instancias = [];
let fijas = null;
let apartadas = false;
let rafPendiente = null;
let escuchando = false;
let dejarDeOirToques = null;

/** ¿Está puesto el modo de cabeceras fijas? De serie, sí (Carlos, 25-dic-2026); si alguien lo quita, queda guardado. */
export function getCabecerasFijas() {
  if (fijas === null) {
    try { fijas = localStorage.getItem(STORAGE_KEYS.CABECERAS_FIJAS) !== 'false'; } catch { fijas = true; }
  }
  return fijas && !apartadas;
}

/** Pone o quita el modo en todas las matrices y lo guarda. */
export function setCabecerasFijas(valor) {
  const v = !!valor;
  const antes = getCabecerasFijas();
  fijas = v;
  apartadas = false;
  guardarAjuste(STORAGE_KEYS.CABECERAS_FIJAS, v);
  aplicar(antes);
  return v;
}

/** Lleva a las matrices el modo que toca ahora, y avisa si ha cambiado. */
function aplicar(antes) {
  const ahora = getCabecerasFijas();
  for (const c of instancias) c.setFijas(ahora);
  actualizarCabeceras();
  if (antes !== ahora && typeof document !== 'undefined') {
    document.dispatchEvent(new CustomEvent('synth:cabecerasFijasChange', { detail: { fijas: ahora } }));
  }
}

/**
 * Las quita de en medio mientras algo las estorba, sin tocar lo guardado: un tutorial acerca la vista justo al pin que
 * pide, y lo taparían; ya rotula él la fila y la columna. Si alguien las pone a mano entretanto, manda.
 */
export function apartarCabeceras(si) {
  const antes = getCabecerasFijas();
  apartadas = !!si;
  if (apartadas) apagarFilasYColumnas();
  aplicar(antes);
}

/** Apaga las filas y columnas que se hayan dejado encendidas: eran para lo que había puesto. */
export function apagarFilasYColumnas() {
  for (const c of instancias) c.fijar({ columnas: null, filas: null });
}

export function toggleCabecerasFijas() {
  return setCabecerasFijas(!getCabecerasFijas());
}

/**
 * Recoloca las franjas ya, en este mismo fotograma (la vista general lo pide
 * al dibujarse, para que no vayan un fotograma por detrás). Si algo se ha
 * movido, vuelve a mirar en el siguiente, hasta que la vista se quede quieta:
 * así sigue también las animaciones (la de la PiP al soltarla, el viaje a un
 * panel) y lo que se mueve después del aviso.
 */
export function actualizarCabeceras() {
  // También sin el modo: el botón sigue a la esquina visible.
  if (!instancias.length) return;
  let movidas = false;
  for (const c of instancias) movidas = c.actualizar() || movidas;
  if (movidas) programarCabeceras();
}

/** Recoloca las franjas en el próximo fotograma (una vez, aunque se pida muchas). */
export function programarCabeceras() {
  if (rafPendiente !== null || !instancias.length) return;
  if (typeof requestAnimationFrame !== 'function') return;
  rafPendiente = requestAnimationFrame(() => {
    rafPendiente = null;
    actualizarCabeceras();
  });
}

/**
 * La vista se mueve por muchos caminos (arrastre, pellizco, rueda, teclado,
 * animaciones de la PiP). Además de los avisos explícitos (render de la vista
 * general y escala de la PiP), cualquier gesto de estos pide recolocar.
 */
function escucharMovimientos() {
  if (escuchando || typeof window === 'undefined') return;
  escuchando = true;
  const pedir = () => programarCabeceras();
  const opciones = { capture: true, passive: true };
  window.addEventListener('pointermove', (ev) => { if (ev.buttons || ev.pointerType === 'touch') pedir(); }, opciones);
  for (const tipo of ['pointerup', 'touchmove', 'touchend', 'wheel', 'keydown', 'keyup', 'resize', 'transitionend', 'animationend']) {
    window.addEventListener(tipo, pedir, opciones);
  }
  for (const tipo of ['pip:open', 'pip:close', 'synth:modoTrabajoChange']) window.addEventListener(tipo, pedir);
  // El mueble se aplana al ampliar (aviso en cada fotograma): una vez por fotograma.
  for (const tipo of ['synth:modoTrabajoChange', 'synth:aplanadoChange']) document.addEventListener(tipo, pedir);
}

/**
 * Monta las cabeceras en las matrices.
 * @param {Array<{panel:HTMLElement, matriz:object, numero:5|6, urlFondo:string}>} matrices
 * @param {{textos?: Function}} [opts]
 * @returns {CabecerasMatriz[]}
 */
export function iniciarCabecerasMatrices(matrices, { textos = null } = {}) {
  const puestas = getCabecerasFijas();
  for (const m of matrices) {
    if (!m?.panel || !m?.matriz) continue;
    const c = new CabecerasMatriz({ panel: m.panel, niveles: NIVELES[m.numero], urlFondo: m.urlFondo, textos, alPulsarBoton: toggleCabecerasFijas });
    c.setFijas(puestas);
    instancias.push(c);
    // La luz sigue al pin bajo el puntero o el dedo.
    m.matriz.alCambiarSonda = (pin) => c.iluminar(pin);
  }
  escucharMovimientos();
  if (!dejarDeOirToques) {
    dejarDeOirToques = escucharToqueEnCabeceras(() => instancias);
    // Otro patch, o el Synthi reiniciado
    document.addEventListener('synth:patchPuesto', apagarFilasYColumnas);
  }
  programarCabeceras();
  onLocaleChange(() => { for (const c of instancias) c._ponerTextoBoton(); });
  return instancias.slice();
}

/** Para los tests: olvida las matrices montadas y el estado leído. */
export function _reiniciarCabecerasParaTests() {
  instancias.length = 0;
  dejarDeOirToques?.();
  dejarDeOirToques = null;
  document.removeEventListener('synth:patchPuesto', apagarFilasYColumnas);
  fijas = null;
  apartadas = false;
  if (rafPendiente !== null && typeof cancelAnimationFrame === 'function') cancelAnimationFrame(rafPendiente);
  rafPendiente = null;
}
