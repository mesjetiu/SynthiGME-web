/**
 * Matriz de conexión grande (63×67) para audio y control.
 * Implementa el contrato Serializable para persistencia de estado.
 *
 * Matriz ligera (dic-2026): la rejilla de pines vacíos es UNA imagen SVG,
 * pintada una vez, y solo son elementos los pines que hacen falta: los
 * puestos (activos) y, mientras se usan, el que está bajo el puntero, el que
 * tiene el foco del teclado o el que lleva un efecto (tooltip, glow,
 * resaltado de flujo). Antes cada pin era un <button> con su celda: 8.442
 * botones entre las dos matrices, el 58 % de los nodos de la página, y
 * Firefox los recorría todos en cada fotograma al mover una PiP
 * (ESTRATEGIA-PLATAFORMAS.md, «Dónde se va el tiempo en Firefox»).
 *
 * Lo demás va por coordenadas: el toque, el clic, el menú de color, el
 * tooltip y el resaltado reciben un <button class="pin-btn"> real, creado al
 * vuelo bajo el puntero (getPinElement / pinFromEvent), así que el resto de
 * la app sigue viendo los mismos botones, con las mismas clases y el mismo
 * data-row/data-col. Un pin creado al vuelo que deja de usarse (sin clase
 * propia de nadie, sin foco y sin el puntero encima) se quita solo.
 *
 * @module ui/largeMatrix
 * @see state/schema.js para definición de MatrixState
 */

import { getPinColorMenu, PIN_CSS_COLORS } from './pinColorMenu.js';
import { flashPinGlow } from './glowManager.js';
import { applyBox, requireBox } from '../utils/panelBox.js';
import { pulsacionLarga } from '../utils/pulsacionLarga.js';
import { enConcierto, calladoEnConcierto } from '../utils/modoConcierto.js';
import { mandaLaVista, TOQUE_PX } from '../utils/mandosAlTacto.js';
import { createLogger } from '../utils/logger.js';

const log = createLogger('Matriz');

/** Tiempo en ms para detectar pulsación larga (touch) */
const LONG_PRESS_DURATION = 500;

/**
 * Geometría de la rejilla, en px de la matriz (antes del escalado). Las filas
 * miden CELL_PX. Las columnas, lo que dé el ancho real de la tabla: es un
 * elemento flexible que se estrecha a su marco (en el panel 5, 780 px para 69
 * columnas), como hacían las celdas de antes. Los pines se colocan donde los
 * pintaba Chrome dentro de su <td> (ver posicionesPines).
 */
const CELL_PX = 12;
const PIN_PX = 7;
const PIN_RADIO = PIN_PX / 2;
/** Unidades de maquetación de Chrome por px (LayoutUnit, 1/64 px). */
const LU = 64;

/**
 * Esquina de cada pin en px enteros de la tabla, la misma en que Chrome
 * pintaba el botón de 7 px centrado en su celda: la tabla de ancho fijo
 * reparte su ancho en 1/64 px, floor(ancho/columnas) por columna y el resto a
 * la última; el botón se centra con floor((celda - pin) / 2), y su caja se
 * redondea a px enteros al pintarla. Así la rejilla cae píxel a píxel donde
 * estaban los botones (tests/visual/).
 * @param {number} ancho - ancho real de la tabla en px (getComputedStyle)
 * @param {number} cols
 * @param {number} rows
 * @returns {{ xs: number[], ys: number[], pasoX: number }}
 */
export function posicionesPines(ancho, cols, rows) {
  const total = Math.round(ancho * LU);
  const celda = Math.floor(total / cols);
  const ultima = total - celda * (cols - 1);
  const pin = PIN_PX * LU;
  const redondear = (lu) => Math.floor((lu + LU / 2) / LU);
  const xs = [];
  for (let c = 0; c < cols; c++) {
    const w = c === cols - 1 ? ultima : celda;
    xs.push(redondear(c * celda + Math.floor((w - pin) / 2)));
  }
  const fila = CELL_PX * LU;
  const ys = [];
  for (let r = 0; r < rows; r++) ys.push(redondear(r * fila + Math.floor((fila - pin) / 2)));
  return { xs, ys, pasoX: celda / LU };
}

/** Color de los pines vacíos: el de .pin-btn, y el de la vista lejana (is-low-zoom). */
const COLOR_PIN = '#000';
const COLOR_PIN_LEJOS = '#111';
/** Opacidad de los pines inactivos (.is-inactive-pin). */
const OPACIDAD_INACTIVO = 0.2;

const PIN_COLOR_CLASSES = ['pin-white', 'pin-grey', 'pin-green', 'pin-red', 'pin-blue', 'pin-yellow', 'pin-cyan', 'pin-purple'];
/** Clases propias del pin: cualquier otra la ha puesto alguien que lo está usando. */
const CLASES_BASE = new Set(['pin-btn', 'is-hidden-pin', 'is-inactive-pin', ...PIN_COLOR_CLASSES]);

/**
 * ¿Es un pin creado solo porque el dedo o el ratón pasan por encima? No se
 * distingue del de la rejilla: ponerlo o quitarlo no cambia lo que se ve.
 */
export const esPinDePaso = (nodo) => !!nodo?.classList?.contains('pin-btn')
  && [...nodo.classList].every(c => CLASES_BASE.has(c));

const FLECHAS = { ArrowUp: [-1, 0], ArrowDown: [1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1] };

/** Toque o lápiz. Lo demás (también un pointerType vacío) es ratón. */
const esTactil = (ev) => ev.pointerType === 'touch' || ev.pointerType === 'pen';

/** Capa de pines → su matriz, para resolver eventos por coordenadas. */
const REGISTRO = new WeakMap();
/** Matriz que tiene ahora un pin bajo el puntero. */
let matrizConSonda = null;
let escuchaGlobal = false;
/** El dedo apoyado en un pin que aún puede ser un arrastre de la vista: {m, id, x, y}. */
let dedoSinDecidir = null;

/**
 * El pin de matriz de un evento: el botón si el evento cae en uno; si cae en
 * la rejilla, el pin que hay en ese punto, creado al vuelo. Null si no hay pin.
 * @param {Event} ev
 * @param {{ tactil?: boolean }} [opts] - tactil: toda la celda cuenta como el
 *   pin (como el ajuste de toque del navegador a los botones cercanos).
 * @returns {HTMLButtonElement|null}
 */
export function pinFromEvent(ev, opts) {
  const t = ev?.target;
  if (!t || typeof t.closest !== 'function') return null;
  const capa = t.closest('.matrix-pines');
  const m = capa ? REGISTRO.get(capa) : null;
  if (m) return m._pinFromEvent(ev, opts);
  return t.closest('button.pin-btn');
}

/**
 * ¿Es un toque? Un PointerEvent de dedo o lápiz, o un TouchEvent.
 *
 * Al tacto, el elemento del evento no dice qué pin se ha tocado: Chrome lleva
 * el toque al botón más cercano que quepa bajo el dedo (ajuste de toque, en el
 * pointerdown, los touch* y el click), y en la matriz ligera los únicos
 * botones son los pines puestos. Tocar al lado de un pin conectado daba en él.
 * Las coordenadas, en cambio, son las del dedo.
 */
const esToque = (ev) => esTactil(ev) || (!!ev && 'touches' in ev);

/**
 * Crea al vuelo pines al azar de todas las matrices montadas (para quien
 * necesite muestras de pines como elementos, p. ej. el easter egg). Se quitan
 * solos en cuanto nadie los usa.
 * @param {number} n - pines por matriz
 */
export function materializarMuestraDePines(n) {
  if (typeof document === 'undefined') return;
  for (const capa of document.querySelectorAll('.matrix-pines')) {
    const m = REGISTRO.get(capa);
    if (!m) continue;
    for (let i = 0; i < n; i++) {
      const r = Math.floor(Math.random() * m.rows);
      const c = Math.floor(Math.random() * m.cols);
      if (!m._esOculto(r, c)) m.getPinElement(r, c);
    }
  }
}

/** Puntero (ratón, toque, lápiz) en captura de window: va antes que nadie. */
function escucharPunteroGlobal() {
  if (escuchaGlobal || typeof window === 'undefined') return;
  escuchaGlobal = true;
  const alPuntero = (ev) => {
    const t = ev.target;
    let capa = t?.classList?.contains('matrix-pines') ? t : null;
    // Al tacto, también si Chrome ha llevado el toque a un botón de la capa (ver esToque).
    if (!capa && esTactil(ev)) capa = t?.closest?.('.matrix-pines') ?? null;
    const m = capa ? REGISTRO.get(capa) : null;
    if (matrizConSonda && matrizConSonda !== m) {
      // Fuera de la rejilla. Si es sobre el propio pin, la sonda sigue.
      if (!(t && matrizConSonda._sonda && t === matrizConSonda._sonda)) {
        matrizConSonda._ponerSonda(null);
        matrizConSonda = null;
      }
    }
    if (ev.type === 'pointerdown') decidirDedo(false);
    if (!m) return;
    m._alPuntero(ev);
    matrizConSonda = m._sonda ? m : null;
  };
  // Quien necesite pines como elementos sin importar este módulo (el easter
  // egg, que es autocontenido) los pide con este evento.
  document.addEventListener('synth:muestraDePines', (ev) => materializarMuestraDePines(ev.detail?.n ?? 50));
  window.addEventListener('pointerdown', alPuntero, { capture: true, passive: true });
  window.addEventListener('pointermove', alPuntero, { capture: true, passive: true });
  window.addEventListener('pointerup', (ev) => {
    const d = dedoSinDecidir;
    if (d && ev.pointerId === d.id) decidirDedo(Math.hypot(ev.clientX - d.x, ev.clientY - d.y) <= TOQUE_PX);
  }, { capture: true, passive: true });
  window.addEventListener('pointercancel', () => decidirDedo(false), { capture: true, passive: true });
}

/**
 * Ya se sabe qué era el dedo apoyado en un pin. Hasta ahora no se ha tocado la página: poner
 * el pin como elemento e iluminar sus cabeceras repinta el panel, y la vista tardaría en
 * seguir al dedo (design/zoom-general/ESTUDIO.md, «El tirón del arranque»).
 */
function decidirDedo(esUnToque) {
  const m = dedoSinDecidir?.m;
  dedoSinDecidir = null;
  m?._soltarPin(esUnToque);
}

/**
 * La rejilla de pines vacíos como SVG: un círculo por pin, los inactivos
 * atenuados y los ocultos sin pintar.
 * @returns {string}
 */
export function svgRejillaPines({ rows, cols, estado, color = COLOR_PIN, ancho = cols * CELL_PX }) {
  // Sin viewBox: la imagen se pinta al tamaño de la tabla, sin escalar, y
  // cada px del SVG es un px de la tabla.
  const { xs, ys } = posicionesPines(ancho, cols, rows);
  const llenos = [];
  const tenues = [];
  for (let r = 0; r < rows; r++) {
    const cy = ys[r] + PIN_RADIO;
    for (let c = 0; c < cols; c++) {
      const e = estado(r, c);
      if (!e) continue;
      (e === 'tenue' ? tenues : llenos).push(`<circle cx="${xs[c] + PIN_RADIO}" cy="${cy}" r="${PIN_RADIO}"/>`);
    }
  }
  return '<svg xmlns="http://www.w3.org/2000/svg" width="100%" height="100%">'
    + `<g fill="${color}">${llenos.join('')}</g>`
    + (tenues.length ? `<g fill="${color}" opacity="${OPACIDAD_INACTIVO}">${tenues.join('')}</g>` : '')
    + '</svg>';
}

export class LargeMatrix {
  constructor(tableElement, { rows = 63, cols = 67, box = null, hiddenRows = [], hiddenCols = [], sourceMap = null, destMap = null, onToggle = null, panelId = null, defaultPinColor = null, getDefaultPinColor = null } = {}) {
    this.table = tableElement;
    this.rows = rows;
    this.cols = cols;
    this.hiddenRows = new Set(hiddenRows || []);
    this.hiddenCols = new Set(hiddenCols || []);
    this.sourceMap = sourceMap instanceof Map ? sourceMap : new Map();
    this.destMap = destMap instanceof Map ? destMap : new Map();
    this._layoutRaf = null;
    this._baseTableSize = null;
    this._built = false;
    this._onTableClick = null;
    this._onContextMenu = null;
    this._onTouchStart = null;
    this._onTouchEnd = null;
    this._onTouchStartSecondFinger = null;  // Para cancelar long press en pinch
    this._anularPulsacionLarga = null;
    this._longPressTarget = null;
    // Caja del marco en px del panel (utils/panelBox.js): la tabla se
    // centra y se escala dentro sin deformar los pines (resizeToFit).
    this.box = box;
    this.onToggle = typeof onToggle === 'function' ? onToggle : null;

    // Matriz ligera: pines creados como elementos ("r:c" → botón), la capa
    // que los contiene, las imágenes de la rejilla y el pin bajo el puntero.
    this._pins = new Map();
    this._capa = null;
    this._rejillas = null;
    this._urlsRejilla = [];
    this._sonda = null;
    this._pinEnEspera = null;
    this._ultimoPuntero = null;
    this._barridoPendiente = false;
    this._showInactive = false;
    this._anchoTabla = 0;
    // Escala de la tabla en su marco (resizeToFit), para celdaEnPanel.
    this._escalaTabla = 0;

    // Configuración de colores de pines
    this.panelId = panelId;
    this.defaultPinColor = defaultPinColor;  // Color por defecto estático
    this.getDefaultPinColor = getDefaultPinColor;  // Función para color dinámico (ej: osciloscopio)

    // Mapa de colores de pines: "row:col" -> pinType (o null para default)
    this._pinColors = new Map();

    // Callback cuando cambia el color de un pin
    this.onPinColorChange = null;
    /** Pines a medio conectar: 'fila:columna' → promesa (_enTurno) */
    this._turnos = new Map();
    /** El último encargo de cada pin que aún no ha contestado (_avisarPin) */
    this._encargos = new Map();
    /** Un pin que no se ha podido conectar, ya quitado: (fila, columna) */
    this.onPinRechazado = null;

    // Función para determinar el contexto de un pin (audio, control, oscilloscope)
    // Se configura desde app.js para detectar conexiones al osciloscopio
    this.getPinContext = null;

    if (this.table) {
      this.table.classList.add('matrix-large');
      this._applyMatrixStyling();
      this._applyLayoutOffsets();
    }
  }

  _applyMatrixStyling() {
    if (!this.table) return;
    this.table.style.setProperty('--matrix-large-pin-size', `${PIN_PX}px`);
    this.table.style.setProperty('--matrix-large-cell-size', `${CELL_PX}px`);
    this.table.style.background = 'transparent';
  }

  _applyLayoutOffsets() {
    const container = this.table.closest('.matrix-container');
    if (!container) return;
    applyBox(container, requireBox(this.box, `${this.panelId || 'matriz'}: marco`));
    this._applyContainerStyling(container);
  }

  /** Estilo del marco: sin topes de tamaño, tabla centrada, sin recortar a la vista. */
  _applyContainerStyling(container) {
    container.style.maxWidth = 'none';
    container.style.maxHeight = 'none';
    container.style.display = 'flex';
    container.style.alignItems = 'center';
    container.style.justifyContent = 'center';
    container.style.overflow = 'hidden';
    container.style.background = 'transparent';
  }

  build() {
    const table = this.table;
    if (!table) return;

    // Evita reconstrucciones accidentales.
    if (this._built) {
      this.resizeToFit();
      return;
    }

    table.innerHTML = '';
    table.classList.add('matrix-ligera');
    // La tabla mide lo que medían sus celdas: CELL_PX por fila y por columna.
    table.style.width = `${this.cols * CELL_PX}px`;
    table.style.height = `${this.rows * CELL_PX}px`;

    // La rejilla: dos imágenes (de cerca y de lejos, is-low-zoom) que el CSS alterna.
    const cerca = document.createElement('img');
    const lejos = document.createElement('img');
    for (const [img, clase] of [[cerca, 'matrix-rejilla--cerca'], [lejos, 'matrix-rejilla--lejos']]) {
      img.className = `matrix-rejilla ${clase}`;
      img.alt = '';
      img.draggable = false;
      img.decoding = 'sync';
      img.setAttribute('aria-hidden', 'true');
      table.appendChild(img);
    }
    this._rejillas = { cerca, lejos };
    this._pintarRejilla();

    // La capa de los pines: recibe el puntero y contiene los botones.
    const capa = document.createElement('div');
    capa.className = 'matrix-pines';
    capa.tabIndex = 0;
    table.appendChild(capa);
    this._capa = capa;
    REGISTRO.set(capa, this);
    escucharPunteroGlobal();
    this._escucharTeclado(capa);
    if (typeof MutationObserver === 'function') {
      // Cuando alguien quita su clase de un pin creado al vuelo, se barre.
      this._observador = new MutationObserver(() => this._programarBarrido());
      this._observador.observe(capa, { subtree: true, attributes: true, attributeFilter: ['class'] });
    }

    // Delegación de eventos: 1 listener para todos los pines.
    this._onTableClick = ev => {
      const tactil = ev.pointerType ? esTactil(ev) : !!this._ultimoPuntero?.tactil;
      const btn = this._pinFromEvent(ev, { tactil });
      if (!btn) return;
      if (btn.disabled || btn.classList.contains('is-hidden-pin')) return;

      // Si hay longpress activo, cancelar click
      if (this._longPressTriggered) {
        this._longPressTriggered = false;
        ev.preventDefault();
        ev.stopPropagation();
        return;
      }

      const rowIndex = Number(btn.dataset.row);
      const colIndex = Number(btn.dataset.col);
      const nextActive = !btn.classList.contains('active');

      // Obtener color a usar para esta conexión
      // Si activamos, usar el próximo color del menú para el contexto
      let pinColor;
      if (nextActive) {
        const context = this._getPinContext(rowIndex, colIndex);
        pinColor = getPinColorMenu().getNextColor(context);
        // Guardar el color seleccionado
        this._pinColors.set(`${rowIndex}:${colIndex}`, pinColor);
      } else {
        pinColor = this._getEffectivePinColor(rowIndex, colIndex);
      }

      if (this._avisarPin(rowIndex, colIndex, nextActive, btn, pinColor) === false) return;
      btn.classList.toggle('active', nextActive);

      // Aplicar clase de color si se activa
      if (nextActive) {
        this._applyPinColorClass(btn, pinColor);
        flashPinGlow(btn);
      } else {
        this._removePinColorClasses(btn);
        flashPinGlow(btn);
        // Limpiar color guardado al desactivar
        this._pinColors.delete(`${rowIndex}:${colIndex}`);
      }
      this._programarBarrido();

      // Notificar que hay cambios sin guardar
      document.dispatchEvent(new CustomEvent('synth:userInteraction'));
    };
    table.addEventListener('click', this._onTableClick);

    // Contextmenu (click derecho) para selección de color
    this._onContextMenu = ev => {
      const btn = this._pinFromEvent(ev);
      if (!btn) return;
      if (btn.disabled || btn.classList.contains('is-hidden-pin')) return;

      ev.preventDefault();
      ev.stopPropagation();
      if (calladoEnConcierto(ev)) return;

      this._showColorMenu(btn, ev.clientX, ev.clientY);
    };
    table.addEventListener('contextmenu', this._onContextMenu);

    // Long press para táctil
    this._onTouchStart = ev => {
      if (ev.touches.length !== 1 || enConcierto(table)) return;

      const btn = this._pinFromEvent(ev);
      if (!btn) return;
      if (btn.disabled || btn.classList.contains('is-hidden-pin')) return;

      this._longPressTarget = btn;
      this._longPressStartPos = { x: ev.touches[0].clientX, y: ev.touches[0].clientY };
      this._longPressTriggered = false;

      this._anularPulsacionLarga = pulsacionLarga(LONG_PRESS_DURATION, () => {
        this._longPressTriggered = true;
        if (dedoSinDecidir?.m === this) decidirDedo(true);
        const touch = ev.touches[0] || this._longPressStartPos;
        this._showColorMenu(btn, touch.clientX || this._longPressStartPos.x, touch.clientY || this._longPressStartPos.y);
      });
    };
    table.addEventListener('touchstart', this._onTouchStart, { passive: true });

    this._onTouchEnd = ev => {
      // Tras una larga, el clic que se inventa el navegador cerraría el menú recién abierto
      if (this._longPressTriggered && ev.cancelable) ev.preventDefault();
      this._cancelLongPress();
    };
    table.addEventListener('touchend', this._onTouchEnd);
    table.addEventListener('touchcancel', this._onTouchEnd);

    // Cancelar long press si se detecta un segundo dedo (pinch/zoom)
    this._onTouchStartSecondFinger = ev => {
      if (ev.touches.length > 1 && this._anularPulsacionLarga) {
        this._cancelLongPress();
      }
    };
    // Usar capture para detectar antes que otros handlers
    document.addEventListener('touchstart', this._onTouchStartSecondFinger, { passive: true, capture: true });

    table.addEventListener('touchmove', ev => {
      // Cancelar si hay más de un dedo (pinch) o si se mueve demasiado
      if (ev.touches.length > 1) {
        this._cancelLongPress();
        return;
      }
      if (this._longPressStartPos && ev.touches.length === 1) {
        const dx = ev.touches[0].clientX - this._longPressStartPos.x;
        const dy = ev.touches[0].clientY - this._longPressStartPos.y;
        if (Math.hypot(dx, dy) > 10) {
          this._cancelLongPress();
        }
      }
    }, { passive: true });

    this._built = true;

    this.resizeToFit();
  }

  // ─────────────────────────────────────────────────────────────────────────
  // Matriz ligera: estado por coordenadas, pines al vuelo y la rejilla
  // ─────────────────────────────────────────────────────────────────────────

  /** Posiciones de los pines para el ancho actual de la tabla. @private */
  _posiciones() {
    const ancho = this._anchoTabla || this.cols * CELL_PX;
    if (this._cachePos?.ancho !== ancho) {
      this._cachePos = { ancho, ...posicionesPines(ancho, this.cols, this.rows) };
    }
    return this._cachePos;
  }

  /** El ancho real de la tabla cambió: rejilla y botones a su nuevo sitio. @private */
  _alCambiarAncho(ancho) {
    if (!(ancho > 0) || Math.abs(ancho - this._anchoTabla) < 1e-6) return;
    this._anchoTabla = ancho;
    this._pintarRejilla();
    const { xs } = this._posiciones();
    for (const btn of this._pins.values()) btn.style.left = `${xs[Number(btn.dataset.col)]}px`;
  }

  /** @private */
  _esOculto(r, c) {
    return this.hiddenRows.has(r) || this.hiddenCols.has(c);
  }

  /** Un pin es inactivo si su fila no tiene fuente o su columna no tiene destino. @private */
  _esInactivo(r, c) {
    return !this.sourceMap.has(r) || !this.destMap.has(c);
  }

  /** Se puede tocar: ni oculto ni (con los inactivos atenuados) inactivo. @private */
  _esUsable(r, c) {
    if (r < 0 || c < 0 || r >= this.rows || c >= this.cols) return false;
    if (this._esOculto(r, c)) return false;
    return this._showInactive || !this._esInactivo(r, c);
  }

  /** Pinta (o repinta) las dos imágenes de la rejilla. @private */
  _pintarRejilla() {
    if (!this._rejillas) return;
    const estado = (r, c) => {
      if (this._esOculto(r, c)) return null;
      return (!this._showInactive && this._esInactivo(r, c)) ? 'tenue' : 'lleno';
    };
    for (const url of this._urlsRejilla) {
      try { URL.revokeObjectURL(url); } catch { /* sin Blob URL */ }
    }
    this._urlsRejilla = [];
    this._svgRejilla = {};
    for (const [nombre, color] of [['cerca', COLOR_PIN], ['lejos', COLOR_PIN_LEJOS]]) {
      const svg = svgRejillaPines({ rows: this.rows, cols: this.cols, estado, color, ancho: this._posiciones().ancho });
      this._svgRejilla[nombre] = svg;
      this._rejillas[nombre].src = this._urlDeSvg(svg);
    }
  }

  /** @private */
  _urlDeSvg(svg) {
    if (typeof Blob === 'function' && typeof URL?.createObjectURL === 'function') {
      try {
        const url = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' }));
        this._urlsRejilla.push(url);
        return url;
      } catch { /* sigue con data: */ }
    }
    return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
  }

  /** Pone en un botón el estado que le toca por su sitio (oculto, inactivo). @private */
  _aplicarEstadoPin(btn, r, c) {
    const oculto = this._esOculto(r, c);
    const inactivo = !oculto && !this._showInactive && this._esInactivo(r, c);
    btn.classList.toggle('is-hidden-pin', oculto);
    btn.classList.toggle('is-inactive-pin', inactivo);
    btn.disabled = oculto || inactivo;
    if (oculto) btn.setAttribute('aria-hidden', 'true');
    else btn.removeAttribute('aria-hidden');
    if (btn.disabled) btn.tabIndex = -1;
    else if (btn.tabIndex !== 0) btn.tabIndex = -1;
  }

  /**
   * El botón del pin (fila, columna), creado si aún no existe. Con la
   * matriz sin construir, el que haya en la tabla (o null).
   * @param {number} row
   * @param {number} col
   * @returns {HTMLButtonElement|null}
   */
  getPinElement(row, col) {
    if (!this._capa) {
      return this.table?.querySelector?.(`button.pin-btn[data-row="${row}"][data-col="${col}"]`) ?? null;
    }
    if (!Number.isInteger(row) || !Number.isInteger(col)) return null;
    if (row < 0 || col < 0 || row >= this.rows || col >= this.cols) return null;
    const key = `${row}:${col}`;
    let btn = this._pins.get(key);
    if (btn) return btn;
    btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'pin-btn';
    btn.dataset.row = String(row);
    btn.dataset.col = String(col);
    const { xs, ys } = this._posiciones();
    btn.style.left = `${xs[col]}px`;
    btn.style.top = `${ys[row]}px`;
    btn.tabIndex = -1;
    this._aplicarEstadoPin(btn, row, col);
    if (key !== this._pinEnEspera) this._capa.appendChild(btn);
    this._pins.set(key, btn);
    this._programarBarrido();
    return btn;
  }

  /** Pines que existen ahora como elementos (para tests y medidas). */
  get pinesCreados() {
    return this._pins.size;
  }

  /** ¿Lo está usando alguien? Activo, bajo el puntero, con foco o con una clase ajena. @private */
  _enUso(btn) {
    if (btn.classList.contains('active')) return true;
    if (btn === this._sonda) return true;
    if (typeof document !== 'undefined' && document.activeElement === btn) return true;
    for (const cls of btn.classList) if (!CLASES_BASE.has(cls)) return true;
    return false;
  }

  /** @private */
  _programarBarrido() {
    if (this._barridoPendiente) return;
    this._barridoPendiente = true;
    const barrer = () => { this._barridoPendiente = false; this._barrer(); };
    if (typeof queueMicrotask === 'function') queueMicrotask(barrer);
    else Promise.resolve().then(barrer);
  }

  /** Quita los pines creados al vuelo que ya nadie usa. @private */
  _barrer() {
    for (const [key, btn] of this._pins) {
      if (this._enUso(btn)) continue;
      btn.remove();
      this._pins.delete(key);
    }
  }

  /** El pin bajo el puntero (o ninguno). @private */
  _ponerSonda(btn, { avisar = true } = {}) {
    if (this._sonda === btn) return;
    this._sonda = btn;
    this._programarBarrido();
    if (avisar) this._avisarSonda();
  }

  /** El dedo que esperaba era un toque (o una pulsación larga), o no lo era. @private */
  _soltarPin(esUnToque) {
    if (this._pinEnEspera === null) return;
    const btn = this._pins.get(this._pinEnEspera);
    this._pinEnEspera = null;
    if (!btn) return;
    if (!esUnToque && btn === this._sonda) this._ponerSonda(null);
    if (!btn.isConnected && this._enUso(btn)) this._capa.appendChild(btn);
    if (esUnToque) this._avisarSonda();
  }

  /** @private */
  _avisarSonda() {
    const btn = this._sonda;
    // Quien siga el pin bajo el puntero (la luz de las cabeceras, ui/cabecerasMatriz.js).
    if (typeof this.alCambiarSonda === 'function') {
      this.alCambiarSonda(btn ? { r: Number(btn.dataset.row), c: Number(btn.dataset.col) } : null);
    }
  }

  /**
   * La caja de la celda (fila, columna) en px del panel: el marco (su caja),
   * la tabla centrada en él y escalada (resizeToFit). Null si no se puede
   * saber aún (sin caja o sin escala).
   * @param {number} r
   * @param {number} c
   * @returns {{x:number, y:number, w:number, h:number}|null}
   */
  celdaEnPanel(r, c) {
    if (!this.box || !(this._escalaTabla > 0)) return null;
    if (!Number.isInteger(r) || !Number.isInteger(c)) return null;
    if (r < 0 || c < 0 || r >= this.rows || c >= this.cols) return null;
    const s = this._escalaTabla;
    const { pasoX, ancho } = this._posiciones();
    const alto = this.rows * CELL_PX;
    const x0 = this.box.x + this.box.w / 2 - (ancho * s) / 2;
    const y0 = this.box.y + this.box.h / 2 - (alto * s) / 2;
    return { x: x0 + c * pasoX * s, y: y0 + r * CELL_PX * s, w: pasoX * s, h: CELL_PX * s };
  }

  /**
   * Celda en el punto (x, y) de la matriz, en px sin escalar. Con tactil,
   * toda la celda; si no, solo el círculo del pin, como el botón de antes.
   * @private
   */
  _celdaEn(x, y, tactil = false) {
    if (!Number.isFinite(x) || !Number.isFinite(y)) return null;
    const { xs, ys, pasoX } = this._posiciones();
    const c = Math.min(this.cols - 1, Math.floor(x / pasoX));
    const r = Math.floor(y / CELL_PX);
    if (r < 0 || c < 0 || r >= this.rows || c >= this.cols || x < 0) return null;
    if (!tactil) {
      const dx = x - (xs[c] + PIN_RADIO);
      const dy = y - (ys[r] + PIN_RADIO);
      if (dx * dx + dy * dy > PIN_RADIO * PIN_RADIO) return null;
    }
    return { r, c };
  }

  /**
   * El pin de un evento sobre esta matriz (ver pinFromEvent).
   * @private
   */
  _pinFromEvent(ev, { tactil = false } = {}) {
    const t = ev?.target;
    if (!t) return null;
    const btn = typeof t.closest === 'function' ? t.closest('button.pin-btn') : null;
    if (btn && !this.table?.contains?.(btn)) return null;
    const toque = esToque(ev);
    // Con ratón, el botón es el pin. Al tacto, el botón puede ser un vecino
    // (ver esToque): manda el punto del dedo, y toda la celda cuenta.
    if (btn && !toque) return btn;
    if (!this._capa || (t !== this._capa && !btn)) return null;
    let punto;
    if ('touches' in ev) {
      // Los TouchEvent no traen offsetX: el pointerdown que los precede, sí.
      punto = this._ultimoPuntero;
    } else {
      punto = this._puntoEnCapa(ev);
    }
    if (!punto) return btn;
    const celda = this._celdaEn(punto.x, punto.y, tactil || toque);
    if (!celda || this._esOculto(celda.r, celda.c)) return null;
    return this.getPinElement(celda.r, celda.c);
  }

  /**
   * El punto de un evento en px de la matriz, sin escalar. Sobre la capa, su
   * offsetX; sobre un botón (un toque llevado a él), desde clientX con la
   * caja de la capa, que las PiP y la vista escalan.
   * @private
   */
  _puntoEnCapa(ev) {
    // Siempre desde clientX y la caja de la capa: en la tablet (Chrome y
    // Samsung Internet en Android, con la PiP ampliada) el offsetX de la capa
    // salía unas tres veces mayor que el punto real, caía fuera de la matriz y
    // el toque no hacía nada. offsetX solo queda para cuando no hay caja (jsdom).
    if (Number.isFinite(ev.clientX) && Number.isFinite(ev.clientY)) {
      const caja = this._capa.getBoundingClientRect();
      const ancho = this._capa.offsetWidth;
      const alto = this._capa.offsetHeight;
      if (caja.width > 0 && caja.height > 0 && ancho > 0 && alto > 0) {
        return {
          x: (ev.clientX - caja.left) * ancho / caja.width,
          y: (ev.clientY - caja.top) * alto / caja.height
        };
      }
    }
    if (ev.target === this._capa && typeof ev.offsetX === 'number') return { x: ev.offsetX, y: ev.offsetY };
    return null;
  }

  /**
   * Puntero sobre la rejilla (desde la captura de window, antes que nadie):
   * pone el pin bajo el puntero como elemento, para que el hover, el tooltip
   * y el clic lo encuentren, y marca la capa como interactiva
   * (data-prevent-pan) solo si hay un pin, como antes el botón.
   * @private
   */
  _alPuntero(ev) {
    const tactil = esTactil(ev);
    const punto = this._puntoEnCapa(ev);
    const x = punto?.x;
    const y = punto?.y;
    this._ultimoPuntero = { x, y, tactil };
    // Al tacto, toda la celda es el pin: el botón de antes lo era, porque el
    // ajuste de toque de Chrome llevaba el dedo a él (ver esToque).
    const celda = this._celdaEn(x, y, tactil);
    const usable = !!celda && this._esUsable(celda.r, celda.c);
    if (usable) this._capa.dataset.preventPan = 'true';
    else delete this._capa.dataset.preventPan;
    // Al tacto, solo al apoyar el dedo; con ratón, al pasar sin botones
    // (no durante un arrastre, que no es pasar por encima).
    if (ev.type === 'pointerdown' || (!tactil && !ev.buttons)) {
      // Si el dedo puede ir a mover la vista, el pin espera fuera de la página (ver decidirDedo)
      const espera = usable && tactil && mandaLaVista(ev.target);
      if (espera) {
        dedoSinDecidir = { m: this, id: ev.pointerId, x: ev.clientX, y: ev.clientY };
        this._pinEnEspera = `${celda.r}:${celda.c}`;
      }
      this._ponerSonda(usable ? this.getPinElement(celda.r, celda.c) : null, { avisar: !espera });
    }
  }

  /**
   * Teclado: Tab entra en la matriz por un solo pin (el último usado) y las
   * flechas mueven el foco de pin en pin, saltando los ocultos y los
   * inactivos. Intro y espacio pulsan el botón, como siempre.
   * @private
   */
  _escucharTeclado(capa) {
    capa.addEventListener('focus', () => {
      // Solo si llega con el teclado: un clic en un hueco no mueve el foco a un pin.
      try { if (!capa.matches(':focus-visible')) return; } catch { /* sin :focus-visible */ }
      const [r, c] = this._cursor || this._primerUsable() || [];
      if (r === undefined) return;
      this._enfocarPin(r, c);
    });
    capa.addEventListener('focusin', (ev) => {
      const btn = ev.target?.closest?.('button.pin-btn');
      if (!btn) return;
      this._cursor = [Number(btn.dataset.row), Number(btn.dataset.col)];
      capa.tabIndex = -1;
    });
    capa.addEventListener('focusout', (ev) => {
      const btn = ev.target?.closest?.('button.pin-btn');
      if (btn) btn.tabIndex = -1;
      if (!capa.contains(ev.relatedTarget)) capa.tabIndex = 0;
      this._programarBarrido();
    });
    capa.addEventListener('keydown', (ev) => {
      const paso = FLECHAS[ev.key];
      const btn = ev.target?.closest?.('button.pin-btn');
      if (!paso || !btn) return;
      ev.preventDefault();
      ev.stopPropagation();
      let r = Number(btn.dataset.row);
      let c = Number(btn.dataset.col);
      for (;;) {
        r += paso[0];
        c += paso[1];
        if (r < 0 || c < 0 || r >= this.rows || c >= this.cols) return;
        if (this._esUsable(r, c)) break;
      }
      this._enfocarPin(r, c);
    });
  }

  /** @private */
  _primerUsable() {
    for (let r = 0; r < this.rows; r++) {
      for (let c = 0; c < this.cols; c++) if (this._esUsable(r, c)) return [r, c];
    }
    return null;
  }

  /** @private */
  _enfocarPin(r, c) {
    const btn = this.getPinElement(r, c);
    if (!btn || btn.disabled) return;
    btn.tabIndex = 0;
    btn.focus({ preventScroll: true });
  }

  /**
   * Cancela el timer de longpress.
   * @private
   */
  _cancelLongPress() {
    this._anularPulsacionLarga?.();
    this._anularPulsacionLarga = null;
    this._longPressTarget = null;
    this._longPressStartPos = null;
  }

  /**
   * Muestra el menú de colores para un pin.
   * @private
   */
  _showColorMenu(btn, x, y) {
    const rowIndex = Number(btn.dataset.row);
    const colIndex = Number(btn.dataset.col);
    const isActive = btn.classList.contains('active');
    const currentColor = isActive ? this._getEffectivePinColor(rowIndex, colIndex) : null;
    const context = this._getPinContext(rowIndex, colIndex);

    const menu = getPinColorMenu();
    menu.show(x, y, btn, {
      context: context,
      currentColor: currentColor,
      isActive: isActive,
      onSelect: (selectedColor, shouldActivate) => {
        // El botón pudo quitarse mientras el menú estaba abierto: se busca por su sitio.
        const actual = this.getPinElement(rowIndex, colIndex) || btn;
        this._handleColorSelection(rowIndex, colIndex, selectedColor, shouldActivate, actual);
      }
    });
  }

  /**
   * Determina el contexto de un pin.
   * @private
   */
  _getPinContext(row, col) {
    // Si hay función externa para determinar contexto, usarla
    if (this.getPinContext) {
      return this.getPinContext(row, col);
    }
    // Fallback basado en panelId
    if (this.panelId === 'panel-5') return 'audio';
    if (this.panelId === 'panel-6') return 'control';
    return 'audio';
  }

  /**
   * Maneja la selección de color desde el menú.
   * @private
   */
  _handleColorSelection(row, col, selectedColor, shouldActivate, btn) {
    const key = `${row}:${col}`;
    const wasActive = btn.classList.contains('active');

    // Guardar el color seleccionado
    this._pinColors.set(key, selectedColor);

    if (wasActive) {
      // Pin ya activo: solo cambiar color
      this._applyPinColorClass(btn, selectedColor);

      // Notificar cambio de color (para actualizar ganancia)
      if (this.onPinColorChange) {
        this._enTurno(row, col, () => this.onPinColorChange(row, col, selectedColor, btn));
      }

      document.dispatchEvent(new CustomEvent('synth:userInteraction'));
    } else if (shouldActivate) {
      // Pin inactivo: activarlo con el color seleccionado
      if (this._avisarPin(row, col, true, btn, selectedColor) !== false) {
        btn.classList.add('active');
        this._applyPinColorClass(btn, selectedColor);
        document.dispatchEvent(new CustomEvent('synth:userInteraction'));
      }
    }
  }

  /**
   * Establece el color de un pin.
   * @private
   */
  _setPinColor(row, col, color, btn) {
    const key = `${row}:${col}`;
    const isActive = btn?.classList.contains('active');

    if (color === null) {
      this._pinColors.delete(key);
    } else {
      this._pinColors.set(key, color);
    }

    // Si el pin está activo, actualizar la clase visual y reconectar con nuevo color
    if (isActive && btn) {
      const effectiveColor = this._getEffectivePinColor(row, col);
      this._applyPinColorClass(btn, effectiveColor);

      // Notificar cambio de color (para reconectar audio si es necesario)
      if (this.onPinColorChange) {
        this._enTurno(row, col, () => this.onPinColorChange(row, col, effectiveColor, btn));
      }

      document.dispatchEvent(new CustomEvent('synth:userInteraction'));
    }
  }

  /**
   * Obtiene el color efectivo para un pin (considerando default dinámico).
   * @private
   */
  _getEffectivePinColor(row, col) {
    const key = `${row}:${col}`;
    const storedColor = this._pinColors.get(key);

    if (storedColor) return storedColor;

    // Usar función dinámica si existe (para osciloscopio)
    if (this.getDefaultPinColor) {
      const dynamicDefault = this.getDefaultPinColor(row, col);
      if (dynamicDefault) return dynamicDefault;
    }

    // Usar default estático del panel
    return this.defaultPinColor || 'WHITE';
  }

  /**
   * Aplica la clase CSS de color a un pin.
   * @private
   */
  _applyPinColorClass(btn, color) {
    this._removePinColorClasses(btn);
    if (color) {
      btn.classList.add(`pin-${color.toLowerCase()}`);
    }
  }

  /**
   * Elimina todas las clases de color de un pin.
   * @private
   */
  _removePinColorClasses(btn) {
    btn.classList.remove(...PIN_COLOR_CLASSES);
  }

  /**
   * Obtiene el color actual de un pin.
   * @param {number} row
   * @param {number} col
   * @returns {string|null}
   */
  getPinColor(row, col) {
    return this._pinColors.get(`${row}:${col}`) || null;
  }

  resizeToFit() {
    const table = this.table;
    if (!table) return;

    const container = table.closest('.matrix-container');
    if (!container) return;
    if (this._layoutRaf) {
      cancelAnimationFrame(this._layoutRaf);
    }

    this._layoutRaf = requestAnimationFrame(() => {
      this._layoutRaf = null;

      // offsetWidth/Height son inmunes a CSS transforms (canvas zoom,
      // PiP scale…). getBoundingClientRect() incluye los transforms de
      // padres, lo que contamina _baseTableSize si el zoom del canvas
      // cambia entre la primera medición y una posterior (fullscreen, PiP).
      const availableWidth = container.offsetWidth;
      const availableHeight = container.offsetHeight;
      let baseWidth = this._baseTableSize?.width || 0;
      let baseHeight = this._baseTableSize?.height || 0;

      if (!baseWidth || !baseHeight) {
        // offsetWidth no incluye el propio transform:scale() de la tabla,
        // así que siempre refleja el tamaño natural del layout.
        baseWidth = table.offsetWidth;
        baseHeight = table.offsetHeight;
        if (baseWidth && baseHeight) {
          this._baseTableSize = { width: baseWidth, height: baseHeight };
        }
      }

      // Ancho real de la tabla (sin redondear ni transformar), para pasar
      // del punto del puntero a la columna.
      if (this._capa && typeof getComputedStyle === 'function') {
        this._alCambiarAncho(parseFloat(getComputedStyle(table).width));
      }

      if (!availableWidth || !availableHeight || !baseWidth || !baseHeight) return;

      // Importante: el marco (su caja) no tiene la proporción de la tabla, y
      // eso no debe deformar los pines. Escalar X/Y por separado convierte
      // círculos en elipses, así que usamos un escalado uniforme (mismas
      // proporciones siempre) que quepa en ambos ejes.
      const widthScale = availableWidth / baseWidth;
      const heightScale = availableHeight / baseHeight;

      const EPS_SCALE = 0.999;
      const fitScale = Math.min(widthScale, heightScale);
      const scale = fitScale < 1 ? fitScale * EPS_SCALE : 1;

      this._escalaTabla = scale;
      table.style.transformOrigin = 'center center';
      table.style.transform = `scale(${scale})`;
    });
  }

  /**
   * Conectar un pin puede ser asíncrono (espera al audio). Lo que se le haga
   * entretanto va detrás: si se quitara antes de acabar de conectarse, la
   * conexión quedaría sonando sin pin. Sin nada pendiente, se hace al momento.
   */
  _enTurno(row, col, fn) {
    const key = `${row}:${col}`;
    const antes = this._turnos.get(key);
    const r = antes ? antes.then(fn) : fn();
    if (typeof r?.then === 'function') {
      const turno = r.then(() => {}, () => {}).then(() => {
        if (this._turnos.get(key) === turno) this._turnos.delete(key);
      });
      this._turnos.set(key, turno);
    }
    return r;
  }

  /**
   * Conecta o desconecta un pin. Si no se puede conectar, se quita: dibujado
   * parecería que suena. La respuesta suele llegar más tarde (una promesa), y
   * solo cuenta si entretanto no se le ha pedido otra cosa.
   * @param {boolean} [ajeno] - lo ha puesto otro aparato de la sala: allí sí
   *   puede sonar, y quitarlo aquí se lo quitaría a todos
   */
  _avisarPin(row, col, activo, btn, color, ajeno = false) {
    if (!this.onToggle) return true;
    const key = `${row}:${col}`;
    const encargo = {};
    this._encargos.set(key, encargo);
    const contestar = (ok) => {
      if (this._encargos.get(key) !== encargo) return;
      this._encargos.delete(key);
      if (activo && !ajeno && ok === false) this._quitarRechazado(row, col);
    };
    const r = this._enTurno(row, col, () => (activo ? this.onToggle(row, col, true, btn, color) : this.onToggle(row, col, false, btn)));
    if (typeof r?.then === 'function') r.then(contestar, (e) => { log.error(`Pin ${key}:`, e); contestar(false); });
    else contestar(r);
    return r;
  }

  /** @private */
  _quitarRechazado(row, col) {
    this._pinColors.delete(`${row}:${col}`);
    const btn = this._pins.get(`${row}:${col}`);
    if (btn) {
      btn.classList.remove('active');
      this._removePinColorClasses(btn);
      this._programarBarrido();
    }
    this.onPinRechazado?.(row, col);
  }

  setToggleHandler(handler) {
    this.onToggle = typeof handler === 'function' ? handler : null;
  }

  /**
   * Serializa el estado de la matriz para guardarlo en un patch.
   * Guarda solo las conexiones activas como array de [row, col], por filas.
   * @returns {import('../state/schema.js').MatrixState} Estado serializado
   */
  serialize() {
    const connections = [];
    if (!this.table || !this._built) return { connections };

    const buttons = this.table.querySelectorAll('button.pin-btn.active');
    buttons.forEach(btn => {
      const row = parseInt(btn.dataset.row, 10);
      const col = parseInt(btn.dataset.col, 10);
      if (!isNaN(row) && !isNaN(col)) {
        const pinColor = this._pinColors.get(`${row}:${col}`);
        // Formato: [row, col] o [row, col, pinType] si hay color específico
        if (pinColor) {
          connections.push([row, col, pinColor]);
        } else {
          connections.push([row, col]);
        }
      }
    });

    // Por filas y columnas, como cuando cada pin tenía su celda en la tabla:
    // ahora los botones están en el orden en que se pusieron.
    connections.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
    return { connections };
  }

  /**
   * Restaura el estado de la matriz desde un patch.
   * @param {Partial<import('../state/schema.js').MatrixState>} data - Estado serializado
   * @param {{ soloDiferencias?: boolean }} [opciones] - no tocar los pines que ya
   *   están como dice `data`. Por defecto se quitan y se ponen todos, que es lo
   *   que rehace las conexiones cuando se ha encendido el audio
   */
  deserialize(data, { soloDiferencias = false } = {}) {
    if (!data || !Array.isArray(data.connections)) return;
    if (!this.table || !this._built) return;

    const colorValido = (color) => (typeof color === 'string' && PIN_COLOR_CLASSES.includes(`pin-${color.toLowerCase()}`) ? color : null);
    if (soloDiferencias) {
      const pedidos = new Map(data.connections.map(([row, col, color]) => [`${row}:${col}`, colorValido(color)]));
      for (const [row, col] of this.pinesPuestos()) {
        if (!pedidos.has(`${row}:${col}`)) this.ponerPin(row, col, null);
      }
      for (const [key, color] of pedidos) {
        const [row, col] = key.split(':').map(Number);
        if (color) {
          this.ponerPin(row, col, color);
          continue;
        }
        // Sin color propio: el que le toque por defecto, y que siga sin tenerlo
        const elSuyo = this._pinColors.get(key);
        this._pinColors.delete(key);
        const porDefecto = this._getEffectivePinColor(row, col);
        if (elSuyo) this._pinColors.set(key, elSuyo);
        this.ponerPin(row, col, porDefecto);
        this._pinColors.delete(key);
      }
      return;
    }

    // Limpiar colores previos
    this._pinColors.clear();

    // Recordar qué pins estaban activos antes del cambio
    const previouslyActive = new Set();
    const activeButtons = this.table.querySelectorAll('button.pin-btn.active');
    activeButtons.forEach(btn => {
      previouslyActive.add(`${btn.dataset.row}:${btn.dataset.col}`);
    });

    // Desactivar todas las conexiones existentes
    activeButtons.forEach(btn => {
      const row = parseInt(btn.dataset.row, 10);
      const col = parseInt(btn.dataset.col, 10);
      // Notificar al handler si existe (para desconectar audio)
      this._avisarPin(row, col, false, btn);
      btn.classList.remove('active');
      this._removePinColorClasses(btn);
    });

    // Activar las conexiones del nuevo patch
    const newlyActive = new Set();
    data.connections.forEach((conn) => {
      // Soporta formato antiguo [row, col] y nuevo [row, col, pinType]
      const row = conn[0];
      const col = conn[1];
      const pinType = colorValido(conn[2]);  // Tercer elemento opcional

      const btn = this.getPinElement(row, col);
      if (btn && !btn.disabled && !btn.classList.contains('is-hidden-pin')) {
        // Guardar color si se especificó
        if (pinType) {
          this._pinColors.set(`${row}:${col}`, pinType);
        }

        const effectiveColor = this._getEffectivePinColor(row, col);

        // Notificar al handler (para conectar audio)
        if (this.onToggle) {
          const allow = this._avisarPin(row, col, true, btn, effectiveColor) !== false;
          if (allow) {
            btn.classList.add('active');
            this._applyPinColorClass(btn, effectiveColor);
            newlyActive.add(`${row}:${col}`);
          }
        } else {
          btn.classList.add('active');
          this._applyPinColorClass(btn, effectiveColor);
          newlyActive.add(`${row}:${col}`);
        }
      }
    });

    // Flash solo en pins cuyo estado cambió (activo→inactivo o inactivo→activo)
    for (const key of previouslyActive) {
      if (!newlyActive.has(key)) {
        const [r, c] = key.split(':').map(Number);
        const btn = this.getPinElement(r, c);
        if (btn) flashPinGlow(btn);
      }
    }
    for (const key of newlyActive) {
      if (!previouslyActive.has(key)) {
        const [r, c] = key.split(':').map(Number);
        const btn = this.getPinElement(r, c);
        if (btn) flashPinGlow(btn);
      }
    }
    if (this._capa) this._programarBarrido();
  }

  /**
   * Los pines puestos, con el color con que suenan.
   * @returns {Array<[number, number, string]>} [[fila, columna, color], …]
   */
  pinesPuestos() {
    const pines = [];
    for (const btn of this._pins.values()) {
      if (!btn.classList.contains('active')) continue;
      const r = Number(btn.dataset.row);
      const c = Number(btn.dataset.col);
      pines.push([r, c, this._getEffectivePinColor(r, c)]);
    }
    return pines;
  }

  /**
   * Pone, quita o cambia de color un solo pin sin tocar los demás (deserialize
   * los quita y los vuelve a poner todos, y se oye).
   * @param {number} row
   * @param {number} col
   * @param {string|null} [color] - null para quitarlo; sin decirlo, el que le toca de por sí
   * @param {{ ejecutar?: (fn: () => *) => *, ajeno?: boolean }} [opciones] - quién lanza la
   *   conexión de audio, por si hay que ponerlas en fila (son asíncronas), y si el pin
   *   lo ha puesto otro aparato (ver _avisarPin)
   * @returns {string|null} cómo ha quedado el pin
   */
  ponerPin(row, col, color, { ejecutar = (fn) => fn(), ajeno = false } = {}) {
    if (!this._built) return null;
    const btn = this.getPinElement(row, col);
    if (!btn || btn.disabled || btn.classList.contains('is-hidden-pin')) return null;
    const key = `${row}:${col}`;
    const puesto = btn.classList.contains('active');
    if (color === undefined) color = this._getEffectivePinColor(row, col);
    if (color === null) {
      if (puesto) {
        btn.classList.remove('active');
        this._removePinColorClasses(btn);
        this._pinColors.delete(key);
        ejecutar(() => this._avisarPin(row, col, false, btn));
        flashPinGlow(btn);
      }
      this._programarBarrido();
      return null;
    }
    const antes = puesto ? this._getEffectivePinColor(row, col) : null;
    this._pinColors.set(key, color);
    if (antes !== color) {
      btn.classList.add('active');
      this._applyPinColorClass(btn, color);
      ejecutar(() => (puesto
        ? this._enTurno(row, col, () => this.onPinColorChange?.(row, col, color, btn))
        : this._avisarPin(row, col, true, btn, color, ajeno)));
      flashPinGlow(btn);
    }
    return btn.classList.contains('active') ? color : null;
  }

  /**
   * Limpia todas las conexiones de la matriz.
   */
  clearAll() {
    if (!this.table || !this._built) return;

    // Limpiar colores
    this._pinColors.clear();

    const activeButtons = this.table.querySelectorAll('button.pin-btn.active');
    activeButtons.forEach(btn => {
      const row = parseInt(btn.dataset.row, 10);
      const col = parseInt(btn.dataset.col, 10);
      this._avisarPin(row, col, false, btn);
      btn.classList.remove('active');
      this._removePinColorClasses(btn);
      flashPinGlow(btn);
    });
    if (this._capa) this._programarBarrido();
  }

  /**
   * Actualiza la visibilidad de pines inactivos.
   * @param {boolean} showInactive - true = mostrar todos, false = atenuar inactivos
   */
  setShowInactivePins(showInactive) {
    if (!this.table || !this._built) return;
    this._showInactive = !!showInactive;
    this._pintarRejilla();
    for (const btn of this._pins.values()) {
      this._aplicarEstadoPin(btn, Number(btn.dataset.row), Number(btn.dataset.col));
    }
    this._programarBarrido();
  }
}
