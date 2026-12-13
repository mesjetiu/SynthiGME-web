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
 * pin que está bajo el puntero o el dedo: en las franjas y, por la rejilla,
 * en ángulo desde las cabeceras hasta el pin.
 *
 * @module ui/cabecerasMatriz
 */

import { STORAGE_KEYS } from '../utils/constants.js';

/** Lado del panel en px (--panel-width) y del viewBox de su fondo, en mm. */
export const PANEL_PX = 760;
export const FONDO_MM = 210;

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

/** Lado del botón del modo en px del panel, para que mida unos 28 px en pantalla. */
export function tamBoton(escala) {
  if (!(escala > 0)) return 14;
  return Math.round(Math.min(22, Math.max(8, 28 / escala)) * 4) / 4;
}

/**
 * Las franjas de una matriz: un contenedor en el panel con las tres ventanas
 * al fondo, la luz de la fila y la de la columna, y el botón del modo.
 */
export class CabecerasMatriz {
  /**
   * @param {object} opts
   * @param {HTMLElement} opts.panel - el panel (#panel-5, #panel-6)
   * @param {object} opts.matriz - su LargeMatrix (para la caja de cada celda)
   * @param {string} opts.urlFondo - el SVG del fondo del panel
   * @param {Function} [opts.alPulsarBoton] - el botón del modo
   * @param {Function} [opts.textos] - () => ({ activar, desactivar })
   */
  constructor({ panel, matriz, urlFondo, alPulsarBoton = null, textos = null }) {
    this.panel = panel;
    this.matriz = matriz;
    this.urlFondo = urlFondo;
    this.geo = geometriaCabeceras();
    this.fijas = false;
    this.tx = 0;
    this.ty = 0;
    this._alPulsarBoton = alPulsarBoton;
    this._textos = textos;
    this._celda = null;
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
    // La luz de la columna va en la franja de arriba; la de la fila, en la izquierda.
    this.luzColumna = document.createElement('div');
    this.luzColumna.className = 'matriz-cabecera__luz matriz-cabecera__luz--columna';
    this.franjas.arriba.franja.appendChild(this.luzColumna);
    this.luzFila = document.createElement('div');
    this.luzFila.className = 'matriz-cabecera__luz matriz-cabecera__luz--fila';
    this.franjas.izquierda.franja.appendChild(this.luzFila);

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
   * Ilumina la columna y la fila de un pin (o nada, con null).
   * @param {{r:number, c:number}|null} pin
   */
  iluminar(pin) {
    const celda = pin ? this.matriz?.celdaEnPanel?.(pin.r, pin.c) : null;
    this._celda = celda;
    if (!celda) {
      this.host.classList.remove('is-iluminada');
      return;
    }
    const { arriba, izquierda } = this.geo;
    this.luzColumna.style.left = `${celda.x - arriba.x}px`;
    this.luzColumna.style.width = `${celda.w}px`;
    this.luzFila.style.top = `${celda.y - izquierda.y}px`;
    this.luzFila.style.height = `${celda.h}px`;
    // El ángulo: la columna baja hasta la celda del pin (incluida) y la fila
    // llega hasta ella (sin incluirla, para no iluminarla dos veces).
    this.cruzColumna.style.left = `${celda.x}px`;
    this.cruzColumna.style.width = `${celda.w}px`;
    this.cruzColumna.style.top = `${izquierda.y}px`;
    this.cruzColumna.style.height = `${Math.max(0, celda.y + celda.h - izquierda.y)}px`;
    this.cruzFila.style.top = `${celda.y}px`;
    this.cruzFila.style.height = `${celda.h}px`;
    this.cruzFila.style.left = `${arriba.x}px`;
    this.cruzFila.style.width = `${Math.max(0, celda.x - arriba.x)}px`;
    this.host.classList.add('is-iluminada');
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// El modo, para todas las matrices
// ─────────────────────────────────────────────────────────────────────────────

const instancias = [];
let fijas = null;
let rafPendiente = null;
let escuchando = false;

/** ¿Está puesto el modo de cabeceras fijas? (guardado entre sesiones) */
export function getCabecerasFijas() {
  if (fijas === null) {
    try { fijas = localStorage.getItem(STORAGE_KEYS.CABECERAS_FIJAS) === 'true'; } catch { fijas = false; }
  }
  return fijas;
}

/** Pone o quita el modo en todas las matrices y lo guarda. */
export function setCabecerasFijas(valor) {
  const v = !!valor;
  const antes = getCabecerasFijas();
  fijas = v;
  try { localStorage.setItem(STORAGE_KEYS.CABECERAS_FIJAS, String(v)); } catch { /* sin almacenamiento */ }
  for (const c of instancias) c.setFijas(v);
  actualizarCabeceras();
  if (antes !== v && typeof document !== 'undefined') {
    document.dispatchEvent(new CustomEvent('synth:cabecerasFijasChange', { detail: { fijas: v } }));
  }
  return v;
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
 * @param {Array<{panel:HTMLElement, matriz:object, urlFondo:string}>} matrices
 * @param {{textos?: Function}} [opts]
 * @returns {CabecerasMatriz[]}
 */
export function iniciarCabecerasMatrices(matrices, { textos = null } = {}) {
  const puestas = getCabecerasFijas();
  for (const m of matrices) {
    if (!m?.panel || !m?.matriz) continue;
    const c = new CabecerasMatriz({ ...m, textos, alPulsarBoton: toggleCabecerasFijas });
    c.setFijas(puestas);
    instancias.push(c);
    // La luz sigue al pin bajo el puntero o el dedo.
    m.matriz.alCambiarSonda = (pin) => c.iluminar(pin);
  }
  escucharMovimientos();
  programarCabeceras();
  return instancias.slice();
}

/** Para los tests: olvida las matrices montadas y el estado leído. */
export function _reiniciarCabecerasParaTests() {
  instancias.length = 0;
  fijas = null;
  if (rafPendiente !== null && typeof cancelAnimationFrame === 'function') cancelAnimationFrame(rafPendiente);
  rafPendiente = null;
}
