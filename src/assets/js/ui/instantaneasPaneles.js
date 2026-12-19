/**
 * Instantáneas de unos paneles vivos, siempre al día (lo común del lienzo del
 * pupitre, ui/pupitreLienzo.js, y del armario, ui/armarioLienzo.js).
 *
 * - Cada panel tiene su instantánea (utils/instantaneaPanel.js) y una marca de
 *   «sucio». Cualquier cambio dentro del panel (mandos, pines, interruptores;
 *   desde una PiP, un patch, MIDI u OSC) lo marca y su instantánea se rehace
 *   poco después (DEMORA_MS), nunca más de una vez cada INTERVALO_MIN_MS.
 * - Solo se trabaja mientras `activo()`: inactivo, un cambio solo marca y
 *   tira la instantánea vieja, que ya no vale (al volver a activarse, ese
 *   panel se ve vivo hasta tener la nueva; los que no cambiaron siguen
 *   pintados sin rehacer nada).
 * - Un panel desplegado en su PiP no está en su sitio y no se fotografía; al
 *   volver, vivo hasta rehacerlo.
 * - El resaltado del flujo de señal no entra en la instantánea (se pinta
 *   aparte): sus cambios no la rehacen, solo avisan con `alResaltado`.
 *
 * Quien lo usa pinta: `alPintar` se llama cada vez que cambia lo que hay.
 */

import { crearFotografo } from '../utils/instantaneaPanel.js';
import { esSoloResaltado, quitarResaltado } from './pupitreHalo.js';
import { esPinDePaso } from './largeMatrix.js';
import { destaparPanel, esSoloRecorte } from '../utils/bandasPanel.js';
import { createLogger } from '../utils/logger.js';

const log = createLogger('InstantaneasPaneles');

/** Espera tras un cambio antes de rehacer la instantánea (agrupa los cambios seguidos). */
export const DEMORA_MS = 120;
/** Mínimo entre dos instantáneas del mismo panel (un LED que parpadea no lo rehace sin parar). */
export const INTERVALO_MIN_MS = 400;
/** Si una instantánea falla, cuántas veces y cada cuánto se reintenta antes de darlo por error. */
export const REINTENTOS = 2;
const REINTENTO_MS = 1000;
/** Lo que se añade alrededor de lo que ha cambiado (px del panel): sombras y bordes que se salen. */
const MARGEN_PX = 6;

/**
 * ¿Escribió lo que ya había? Las agujas de los voltímetros reescriben su
 * transform 80 veces por segundo aunque no se muevan: sin esto, la instantánea
 * del panel 4 se rehacía sin parar (medido, 18-dic-2026).
 * @param {MutationRecord} m con attributeOldValue
 */
export function esSinCambio(m) {
  return m.type === 'attributes' && m.oldValue !== null && m.oldValue !== undefined
    && m.oldValue === m.target.getAttribute?.(m.attributeName);
}

/**
 * ¿Es un cambio que solo sigue a la vista y no al estado del panel? Las
 * cabeceras fijas de las matrices (ui/cabecerasMatriz.js) se mueven con cada
 * paso del zoom; con todo a la vista vuelven a su sitio, que es el de la
 * instantánea. Sin esto, cada ampliación rehacía las de las dos matrices. Y
 * la tapa de mirar sin manejar, que lleva la luz del armario.
 * @param {MutationRecord} m
 */
export function esDeLaVista(m) {
  return m.type === 'attributes' && typeof m.target?.closest === 'function'
    && !!m.target.closest('.matriz-cabeceras, .panel-solo-mirar');
}

/** Lo que se enciende un momento en un mando (el cartelito, el destello): ni es su estado ni sale en la foto. */
const CLASES_DE_PASO = ['is-tooltip-active', 'is-tooltip-target', 'brillo-aparte', 'tooltip-visible', 'glow-flash', 'glow-flash-pin'];
const clasesDe = (texto) => (texto || '').split(/\s+/).filter(c => c && !CLASES_DE_PASO.includes(c)).sort().join(' ');

/**
 * ¿Es solo el dedo o el ratón pasando por encima? Un pellizco sobre los mandos
 * enciende y apaga su cartelito, y sobre una matriz crea y quita el pin que hay
 * debajo: nada de eso cambia el estado. Sin esto, cada pellizco a mano rehacía
 * la textura de los paneles que tocaba y el gesto siguiente se comía ese
 * trabajo (medido en el móvil y aquí, 18-dic-2026).
 * @param {MutationRecord} m
 */
export function esDePaso(m) {
  if (m.type === 'attributes') {
    if (m.attributeName === 'data-prevent-pan') return true;
    return m.attributeName === 'class' && clasesDe(m.oldValue) === clasesDe(m.target.getAttribute?.('class'));
  }
  if (m.type !== 'childList' || !m.target.classList?.contains('matrix-pines')) return false;
  return [...m.addedNodes, ...m.removedNodes].every(esPinDePaso);
}

/** Con más cambios sin fotografiar que estos (un patch entero), se da por cambiado todo. */
const MAX_CAMBIOS = 60;

/**
 * Qué trozo del panel toca un cambio: el elemento que lo enseña, o null si no se sabe (lo que se
 * ha quitado ya no tiene sitio).
 * @param {MutationRecord} m
 * @returns {Element|null}
 */
export function dondeCambia(m) {
  if (m.type === 'attributes') return m.target;
  if (m.type === 'characterData') return m.target.parentElement;
  const elementos = [...m.addedNodes, ...m.removedNodes].filter(n => n.nodeType === 1);
  return elementos.length ? null : m.target;
}

/** El clon que se fotografía, sin nada de eso. */
function limpiarClon(clon) {
  quitarResaltado(clon);
  destaparPanel(clon);
  for (const el of clon.querySelectorAll(CLASES_DE_PASO.map(c => `.${c}`).join())) el.classList.remove(...CLASES_DE_PASO);
}

/**
 * @param {Object} opciones
 * @param {string[]} opciones.ids los paneles
 * @param {HTMLElement} opciones.inner #viewportInner (un panel está en su sitio si es hijo suyo)
 * @param {() => boolean} opciones.activo
 * @param {() => void} opciones.alPintar
 * @param {() => void} [opciones.alResaltado]
 * @param {number} [opciones.escala] resolución de las instantáneas respecto a los px de la web
 * @param {{fotografiar: Function}} [opciones.fotografo]
 * @param {Document} [opciones.doc]
 * @param {boolean} [opciones.paraTextura] las instantáneas van a WebGL (utils/instantaneaPanel.js)
 * @param {() => (Promise<void>|void)} [opciones.esperar] entre paso y paso de una instantánea, si
 *   hay que parar (una promesa) y seguir luego
 * @param {(m: MutationRecord) => boolean} [opciones.esLeve] cambios que se hacen solos (agujas,
 *   displays): ensucian, pero el estado lleva `leve` mientras no haya otros
 * @param {(id: string, leve: boolean) => void} [opciones.alCambiar] en cuanto un panel se ensucia
 * @param {(id: string, e: Object) => number} [opciones.cuando] cuántos ms faltan para poder
 *   rehacer esa (0, ya; Infinity, no hasta que se llame a continuar())
 */
export function crearInstantaneas({
  ids, inner, activo, alPintar, alResaltado = () => {},
  escala = 1, fotografo = null, doc = document,
  paraTextura = false, esperar = null, esLeve = () => false, cuando = () => 0, alCambiar = () => {}
}) {
  const foto = fotografo || crearFotografo({ doc });
  /** Por panel: su instantánea, si está sucia y cuándo se hizo la última. */
  const estado = new Map(ids.map(id => [id, {
    imagen: null, sucio: true, leve: false, haciendose: false, ultimaLeve: false,
    cambio: -Infinity, ultima: -Infinity, fallos: 0,
    /** Qué ha cambiado y cuándo, desde la última que se enseña (null: no se sabe, o todo) */
    cambiado: new Map([[null, 0]]), deCuando: -Infinity
  }]));
  let temporizador = null;
  let vence = Infinity;
  let trabajando = false;
  let observadores = [];

  const panel = (id) => doc.getElementById(id);
  const enSitio = (id) => panel(id)?.parentElement === inner;

  function marcar(id, leve = false, donde = [null]) {
    const e = estado.get(id);
    if (!e) return;
    if (!leve) {
      for (const el of donde) e.cambiado.set(el, performance.now());
      if (e.cambiado.size > MAX_CAMBIOS) e.cambiado = new Map([[null, performance.now()]]);
    }
    // «Leve» mientras lo único que haya cambiado se mueva solo
    e.leve = leve && (!e.sucio || e.leve);
    e.sucio = true;
    if (!leve) e.cambio = performance.now();
    alCambiar(id, leve);
    // Sin enseñarla, la vieja ya no vale: al volver, mejor vivo que con un estado falso
    if (!activo()) { e.imagen = null; return; }
    programar(DEMORA_MS);
  }

  /** Procesa dentro de `ms`, o antes si ya había algo programado antes. */
  function programar(ms) {
    if (!activo()) return;
    const hora = performance.now() + ms;
    if (temporizador && vence <= hora) return;
    clearTimeout(temporizador);
    vence = hora;
    temporizador = setTimeout(() => { temporizador = null; vence = Infinity; procesar(); }, ms);
  }

  async function procesar() {
    if (!activo()) return;
    if (trabajando) { programar(DEMORA_MS); return; }
    trabajando = true;
    let espera = null;
    try {
      for (const [id, e] of estado) {
        if (!e.sucio || !enSitio(id)) continue;
        // Se pudo desactivar mientras se hacía la anterior: lo que queda, para luego
        if (!activo()) break;
        const ahora = performance.now();
        const falta = Math.max(e.ultima + INTERVALO_MIN_MS - ahora, cuando(id, e));
        // Sin fecha: la pedirá continuar()
        if (falta === Infinity) continue;
        if (falta > 0) { espera = Math.min(espera ?? falta, falta); continue; }
        // De un cambio leve: mientras se hace, la de antes sigue valiendo
        e.ultimaLeve = e.leve;
        e.sucio = false;
        e.leve = false;
        e.ultima = ahora;
        e.haciendose = true;
        try {
          e.imagen = await foto.fotografiar(panel(id), escala, { limpiar: limpiarClon, ...(paraTextura ? { paraTextura } : {}), ...(esperar ? { esperar } : {}) });
          e.deCuando = ahora;
          e.fallos = 0;
        } catch (err) {
          // Sin instantánea se ve el panel vivo: no se rompe nada, pero se dice.
          // Al arrancar, la página aborta algunas peticiones: se reintenta antes.
          e.imagen = null;
          e.fallos += 1;
          const msg = `No se pudo hacer la instantánea de ${id}: ${err?.message || err}`;
          if (e.fallos <= REINTENTOS) {
            log.warn(`${msg} (reintento ${e.fallos} de ${REINTENTOS})`);
            e.sucio = true;
            espera = Math.min(espera ?? REINTENTO_MS, REINTENTO_MS);
          } else {
            log.error(msg);
          }
        }
        e.haciendose = false;
      }
    } finally {
      trabajando = false;
    }
    alPintar();
    if (espera !== null) programar(espera);
    // Lo que cambió mientras se procesaba (un panel fuera, en su PiP, espera a volver)
    else if ([...estado].some(([id, e]) => e.sucio && enSitio(id) && cuando(id, e) < Infinity)) programar(DEMORA_MS);
  }

  function observar() {
    if (typeof MutationObserver === 'undefined') return;
    for (const id of estado.keys()) {
      const p = panel(id);
      if (!p) continue;
      const o = new MutationObserver((cambios) => {
        // Lo que se le hace al propio panel (su clase, su sitio) no cambia lo que se ve dentro.
        // El resaltado no entra en la instantánea: solo se avisa.
        const dentro = cambios.filter(c => c.target !== p && !esSinCambio(c) && !esDeLaVista(c) && !esDePaso(c) && !esSoloRecorte(c));
        const suyos = dentro.filter(c => !esSoloResaltado(c));
        if (suyos.length) marcar(id, suyos.every(esLeve), new Set(suyos.filter(c => !esLeve(c)).map(dondeCambia)));
        if (dentro.some(esSoloResaltado)) alResaltado();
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
    e.leve = false;
    e.cambiado.set(null, performance.now());
    e.ultima = -Infinity;
    // La instantánea de antes de sacarlo ya no vale: vivo hasta rehacerla
    e.imagen = null;
    panel(id)?.classList.remove('en-lienzo');
    alPintar();
    programar(0);
  };
  // openPip avisa justo antes de sacar el panel: se repinta cuando ya está fuera
  const alSalir = (ev) => {
    if (estado.has(ev.detail?.panelId)) setTimeout(alPintar, 0);
  };

  // Al empezar a guardarse ya vuelve a su sitio (y se anima en él): se ve vivo
  window.addEventListener('pip:closing', alVolver);
  window.addEventListener('pip:close', alVolver);
  window.addEventListener('pip:opening', alSalir);
  observar();

  return {
    estado,
    panel,
    enSitio,
    /** ¿Se puede enseñar la instantánea de este panel? (la hay, está en su sitio y se está activo) */
    pintable: (id) => !!estado.get(id)?.imagen && enSitio(id) && activo(),
    /** Rehacerlas todas (al pasar a la vista de mueble en el modo PiP). */
    rehacerTodas() {
      for (const e of estado.values()) { e.sucio = true; e.leve = false; e.cambiado.set(null, performance.now()); }
      alPintar();
      programar(0);
    },
    /** Volver a enseñar lo que está al día y rehacer solo lo que cambió mientras no se enseñaba. */
    reanudar() {
      // Lo que quedó pendiente al dejar de enseñarlas ya no vale: vivo hasta rehacerlo
      for (const e of estado.values()) if (e.sucio) e.imagen = null;
      alPintar();
      if ([...estado.values()].some(e => e.sucio)) programar(0);
    },
    /** Retomar lo que quedó sucio (lo que `cuando` dejó sin fecha). */
    continuar() {
      if ([...estado.values()].some(e => e.sucio)) programar(0);
    },
    /** La de ese instante ya se enseña: lo que cambió antes sale en ella. */
    yaSeEnsena(id, cuando) {
      const { cambiado } = estado.get(id);
      for (const [el, t] of cambiado) if (t < cuando) cambiado.delete(el);
    },
    /**
     * El rectángulo del panel que la instantánea que se enseña tiene viejo, en px del panel.
     * @returns {{x: number, y: number, ancho: number, alto: number}|null} null si no se sabe, o es todo
     */
    trozoCambiado(id) {
      const p = panel(id);
      const { cambiado } = estado.get(id);
      if (!p || !cambiado.size || cambiado.has(null)) return null;
      const de = p.getBoundingClientRect();
      const k = p.offsetWidth / de.width;
      if (!(k > 0 && Number.isFinite(k))) return null;
      let [x0, y0, x1, y1] = [Infinity, Infinity, -Infinity, -Infinity];
      for (const el of cambiado.keys()) {
        if (!p.contains(el)) return null;
        // Y lo que lo contiene: lo que se mueve (una palanca, un cursor) deja un hueco donde estaba
        for (const q of el.parentElement === p ? [el] : [el, el.parentElement]) {
          const c = q.getBoundingClientRect();
          if (!c.width && !c.height) continue;
          x0 = Math.min(x0, c.left); x1 = Math.max(x1, c.right);
          y0 = Math.min(y0, c.top); y1 = Math.max(y1, c.bottom);
        }
      }
      if (x1 < x0) return null;
      return {
        x: (x0 - de.left) * k - MARGEN_PX, y: (y0 - de.top) * k - MARGEN_PX,
        ancho: (x1 - x0) * k + 2 * MARGEN_PX, alto: (y1 - y0) * k + 2 * MARGEN_PX
      };
    },
    /** Cuántas hay al día. */
    pintados: () => [...estado.values()].filter(e => e.imagen && !e.sucio).length,
    destruir() {
      clearTimeout(temporizador);
      for (const o of observadores) o.disconnect();
      observadores = [];
      window.removeEventListener('pip:closing', alVolver);
      window.removeEventListener('pip:close', alVolver);
      window.removeEventListener('pip:opening', alSalir);
    }
  };
}
