/**
 * Instantáneas de unos paneles vivos, siempre al día (lo común del lienzo del
 * pupitre, ui/pupitreLienzo.js, y del armario, ui/armarioLienzo.js).
 *
 * - Cada panel tiene su instantánea (utils/instantaneaPanel.js) y una marca de
 *   «sucio». Cualquier cambio dentro del panel (mandos, pines, interruptores;
 *   desde una PiP, un patch, MIDI u OSC) lo marca y su instantánea se rehace
 *   poco después (DEMORA_MS), nunca más de una vez cada INTERVALO_MIN_MS.
 * - Si se sabe en qué rectángulo está lo que ha cambiado, y quien las usa sabe poner un trozo
 *   (`trozos`), no se rehace la foto entera: solo ese trozo, que cuesta veinte veces menos y puede
 *   hacerse casi en el acto.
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
import { cabecerasEnSuSitio } from './cabecerasMatriz.js';
import { destaparPanel, esSoloRecorte } from '../utils/bandasPanel.js';
import { EN_SU_CAPA, esSoloOrden } from '../utils/capaDeMando.js';
import { createLogger } from '../utils/logger.js';

const log = createLogger('InstantaneasPaneles');

/** Espera tras un cambio antes de rehacer la instantánea (agrupa los cambios seguidos). */
export const DEMORA_MS = 120;
/** Cada cuánto se mira, como mucho, si lo que se mueve solo se ha quedado quieto. */
const DEMORA_LEVE_MS = 1000;
/** Mínimo entre dos instantáneas del mismo panel (un LED que parpadea no lo rehace sin parar). */
export const INTERVALO_MIN_MS = 400;
/** Si una instantánea falla, cuántas veces y cada cuánto se reintenta antes de darlo por error. */
export const REINTENTOS = 2;
const REINTENTO_MS = 1000;
/** Lo que se añade alrededor de lo que ha cambiado (px del panel): sombras y bordes que se salen. */
const MARGEN_PX = 6;
/** Con más trozos que estos, o si entre todos ocupan más que esta parte del panel, sale a cuenta la foto entera. */
const MAX_TROZOS = 6;
const MAX_PARTE = 0.3;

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
 * instantánea. Sin esto, cada ampliación rehacía las de las dos matrices.
 * Poner o quitar el modo sí cuenta: se ve en su botón (aria-pressed). Y la
 * tapa de mirar sin manejar, y el velo de la luz que hay (ui/velosPaneles.js).
 * @param {MutationRecord} m
 */
export function esDeLaVista(m) {
  // Las luces de las cabeceras se hacen la primera vez que se encienden: no salen en la foto
  if (m.type === 'childList') return !!m.target?.closest?.('.matriz-cabeceras');
  return m.type === 'attributes' && m.attributeName !== 'aria-pressed' && typeof m.target?.closest === 'function'
    && !!m.target.closest('.matriz-cabeceras, .panel-solo-mirar, .panel-velo');
}

/** Lo que se enciende un momento en un mando (el cartelito, el destello): ni es su estado ni sale en la foto. */
const CLASES_DE_PASO = ['is-tooltip-active', 'is-tooltip-target', 'brillo-aparte', 'tooltip-visible', 'glow-flash', 'glow-flash-pin', 'destello-aparte', EN_SU_CAPA];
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
    if (m.attributeName === 'data-prevent-pan' || m.attributeName === 'tabindex') return true;
    return m.attributeName === 'class' && clasesDe(m.oldValue) === clasesDe(m.target.getAttribute?.('class'));
  }
  if (m.type !== 'childList' || !m.target.classList?.contains('matrix-pines')) return false;
  return [...m.addedNodes, ...m.removedNodes].every(esPinDePaso);
}

/** Los números de los mandos, y si están escondidos: lo dice la hoja de estilos, y se mira una vez. */
const escondidos = new WeakMap();
function estaEscondido(el) {
  // En su ventana flotante se esconden aunque en el panel se vean: eso no vale para luego
  if (el.closest('.panel--pipped')) return false;
  if (!escondidos.has(el)) escondidos.set(el, getComputedStyle(el).display === 'none');
  return escondidos.get(el);
}

/**
 * ¿Cambia algo que no se ve? Cada mando que gira escribe también lo que marca para los lectores de pantalla y
 * su número, que en casi todos los paneles está escondido. Sin esto, los que se pintan aparte
 * (ui/mandosQueGiran.js) seguían pidiendo foto en cada paso (medido, 2-ene-2027).
 * @param {MutationRecord} m
 */
export function esSinVerse(m) {
  if (m.type === 'attributes') return m.attributeName.startsWith('aria-value');
  const numero = (m.target.nodeType === 1 ? m.target : m.target.parentElement)?.closest('.knob-value');
  return !!numero && estaEscondido(numero);
}

/** Con más cambios sin fotografiar que estos (un patch entero), se da por cambiado todo. */
const MAX_CAMBIOS = 60;

/**
 * Qué trozo del panel toca un cambio: el elemento que lo enseña, o null si no se sabe (lo que se
 * ha quitado ya no tiene sitio). Un pin de matriz sí: lleva escrito dónde está, aunque se quite.
 * @param {MutationRecord} m
 * @returns {Element|null}
 */
export function dondeCambia(m) {
  if (m.type === 'attributes') return m.target;
  if (m.type === 'characterData') return m.target.parentElement;
  const elementos = [...m.addedNodes, ...m.removedNodes].filter(n => n.nodeType === 1);
  if (elementos.length === 1 && esPin(elementos[0])) return elementos[0];
  return elementos.length ? null : m.target;
}

const esPin = (el) => !!el.classList?.contains('pin-btn');
/** Lo que mide un pin, como poco (px del panel): cuando ya no está, no se le puede preguntar. */
const PIN_PX = 14;

/** El rectángulo que cubre a todos esos. */
function elQueCubre(lista) {
  const x = Math.min(...lista.map(r => r.x));
  const y = Math.min(...lista.map(r => r.y));
  return { x, y, ancho: Math.max(...lista.map(r => r.x + r.ancho)) - x, alto: Math.max(...lista.map(r => r.y + r.alto)) - y };
}
const sePisan = (a, b) => a.x < b.x + b.ancho && b.x < a.x + a.ancho && a.y < b.y + b.alto && b.y < a.y + a.alto;
/** Lo de ese rectángulo que cae dentro del panel. */
function alPanel(r, ancho, alto) {
  const x = Math.max(0, r.x);
  const y = Math.max(0, r.y);
  return { x, y, ancho: Math.min(ancho, r.x + r.ancho) - x, alto: Math.min(alto, r.y + r.alto) - y };
}

/** El clon que se fotografía, sin nada de eso. */
function limpiarClon(clon) {
  quitarResaltado(clon);
  destaparPanel(clon);
  clon.querySelector(':scope > .panel-velo')?.remove();
  cabecerasEnSuSitio(clon);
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
 * @param {Object} [opciones.trozos] si lo que cambia se puede rehacer por trozos
 * @param {(id: string, e: Object) => number|null} opciones.trozos.cuando como `cuando`; null, por
 *   trozos no puede ser y va entera
 * @param {(id: string, foto: Object) => void} opciones.trozos.poner el trozo, a su sitio
 * @param {(id: string, cuentas: Object) => void} opciones.trozos.puesto ese panel ya está al día
 * @param {() => (Promise<void>|void)} opciones.trozos.esperar como `esperar`
 * @param {(id: string) => any} [opciones.leer] lo que haya que saber del panel en el momento de
 *   copiarlo: queda en su estado (`leido`) con su instantánea, y cada trozo lleva el suyo
 * @param {(id: string, hacer: () => any) => any} [opciones.trozos.dePlano] mide o copia ese panel sin la
 *   perspectiva con que esté puesto
 * @param {Object} [opciones.aparte] lo que no va en la foto, sino pintado encima (ui/capasVivas.js): sus
 *   cambios no la ensucian (`esSuyo`), se le cuentan (`cambio`), y de la copia se quita (`limpiar`)
 * @param {Object} [opciones.borrador] la primera de cada panel, a menos resolución, para que se vea antes
 * @param {number} opciones.borrador.escala
 * @param {() => boolean} opciones.borrador.vale si la que se va a hacer puede serlo
 * @param {(id: string) => number} opciones.borrador.cuando como `cuando`, para hacer la buena
 * @param {(id: string, e: Object) => number} [opciones.cuando] cuántos ms faltan para poder
 *   rehacer esa (0, ya; Infinity, no hasta que se llame a continuar())
 */
export function crearInstantaneas({
  ids, inner, activo, alPintar, alResaltado = () => {},
  escala = 1, fotografo = null, doc = document,
  paraTextura = false, esperar = null, esLeve = () => false, cuando = () => 0, alCambiar = () => {}, leer = () => null, trozos: porTrozo = null,
  aparte = null, borrador = null
}) {
  const foto = fotografo || crearFotografo({ doc });
  const limpiar = (clon) => { limpiarClon(clon); aparte?.limpiar(clon); };
  const trozos = foto.fotografiarTrozo ? porTrozo : null;
  const dePlano = trozos?.dePlano || ((_, hacer) => hacer());
  /** Por panel: su instantánea, si está sucia y cuándo se hizo la última. */
  const estado = new Map(ids.map(id => [id, {
    imagen: null, sucio: true, leve: false, haciendose: false, ultimaLeve: false,
    cambio: -Infinity, ultima: -Infinity, fallos: 0,
    /** Resolución de la que se enseña, y si es la primera, a medias: está al día, pero falta la buena */
    escala, borrador: false,
    /** Qué ha cambiado y cuándo, desde la última que se enseña (null: no se sabe, o todo) */
    cambiado: new Map([[null, 0]]), deCuando: -Infinity, leido: null,
    /** Lo mismo, de lo que se mueve solo, y cuándo fue lo último */
    leves: new Map(), cambioLeve: -Infinity,
    /** Cuándo se le puso el último trozo */
    parcheado: -Infinity
  }]));
  let relojTrozos = null;
  let venceTrozos = Infinity;
  let conTrozos = false;
  let fallosTrozos = 0;
  let preparados = !foto.prepararTrozos;
  let temporizador = null;
  let vence = Infinity;
  let trabajando = false;
  let observadores = [];

  const panel = (id) => doc.getElementById(id);
  const enSitio = (id) => panel(id)?.parentElement === inner;

  function marcar(id, leve = false, donde = [null], leves = []) {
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
    for (const el of leves) e.leves.set(el, e.cambioLeve = performance.now());
    alCambiar(id, leve, [...donde, ...leves]);
    // Sin enseñarla, la vieja ya no vale: al volver, mejor vivo que con un estado falso
    if (!activo()) { e.imagen = null; return; }
    programar(DEMORA_MS);
    programarTrozos(leve ? DEMORA_LEVE_MS : DEMORA_MS);
  }

  function programarTrozos(ms) {
    if (!trozos || !activo()) return;
    const hora = performance.now() + ms;
    if (relojTrozos && venceTrozos <= hora) return;
    clearTimeout(relojTrozos);
    venceTrozos = hora;
    relojTrozos = setTimeout(() => { relojTrozos = null; venceTrozos = Infinity; procesarTrozos(); }, ms);
  }

  /** Los rectángulos que bastaría rehacer de ese panel, o null si tiene que ir entero. */
  function porTrozos(id, e) {
    if (!trozos || fallosTrozos > REINTENTOS || !e.sucio || !enSitio(id) || trozos.cuando(id, e) === null) return null;
    const p = panel(id);
    let lista = dePlano(id, () => rectangulosCambiados(id, e.leve ? e.leves : e.cambiado));
    if (!lista) return null;
    // Los que se pisan, en uno
    for (let i = 0; i < lista.length; i++) {
      for (let j = i + 1; j < lista.length; j++) {
        if (!sePisan(lista[i], lista[j])) continue;
        lista[i] = elQueCubre([lista[i], lista[j]]);
        lista.splice(j, 1);
        [i, j] = [-1, lista.length];
      }
    }
    lista = lista.map(r => alPanel(r, p.offsetWidth, p.offsetHeight)).filter(r => r.ancho > 0 && r.alto > 0);
    const parte = lista.reduce((s, r) => s + r.ancho * r.alto, 0) / (p.offsetWidth * p.offsetHeight);
    return lista.length && lista.length <= MAX_TROZOS && parte <= MAX_PARTE ? lista : null;
  }

  async function procesarTrozos() {
    if (!activo() || conTrozos) return;
    conTrozos = true;
    let espera = null;
    try {
      for (const [id, e] of estado) {
        if (!e.sucio || !enSitio(id)) continue;
        const falta = trozos.cuando(id, e);
        if (falta === null || falta === Infinity) continue;
        if (falta > 0) { espera = Math.min(espera ?? falta, falta); continue; }
        const lista = porTrozos(id, e);
        if (!lista) continue;
        await ponerAlDia(id, e, lista);
        // Lo que haya cambiado mientras tanto
        if (e.sucio) espera = Math.min(espera ?? DEMORA_MS, DEMORA_MS);
      }
    } finally {
      conTrozos = false;
    }
    if (espera !== null) programarTrozos(espera);
  }

  async function ponerAlDia(id, e, lista) {
    const empieza = performance.now();
    const { deCuando, leve } = e;
    const cambios = leve ? e.leves : e.cambiado;
    const pasos = [];
    try {
      for (const trozo of lista) {
        // Se copia en el acto: lo leído es del mismo momento
        const leido = leer(id);
        const f = await dePlano(id, () => foto.fotografiarTrozo(panel(id), e.escala, trozo, { limpiar, esperar: trozos.esperar }));
        await trozos.esperar();
        // La entera de ahora es otra, o ya no hay dónde ponerlo
        if (!activo() || !enSitio(id) || e.deCuando !== deCuando || trozos.cuando(id, e) === null) return;
        const t = performance.now();
        trozos.poner(id, { ...f, trozo, leido });
        pasos.push(...f.pasos, performance.now() - t);
        f.lienzo.width = 0;
      }
    } catch (err) {
      // Con la entera se ve igual, solo que más tarde: no se rompe nada, pero se dice
      fallosTrozos++;
      log.error(`No se pudo rehacer un trozo de ${id}, va entero${fallosTrozos > REINTENTOS ? ', y desde ahora siempre' : ''}: ${err?.message || err}`);
      cambios.set(null, performance.now());
      programar(DEMORA_MS);
      return;
    }
    fallosTrozos = 0;
    e.parcheado = performance.now();
    for (const [el, t] of cambios) if (t < empieza) cambios.delete(el);
    if (!e.cambiado.size) e.sucio = e.leve = e.leves.size > 0;
    trozos.puesto(id, { leve, trozos: lista.length, mayor: Math.max(...pasos) });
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
        if (!(e.sucio || e.borrador) || !enSitio(id)) continue;
        // Está al día: solo le falta resolución
        const afina = !e.sucio;
        // Se pudo desactivar mientras se hacía la anterior: lo que queda, para luego
        if (!activo()) break;
        const ahora = performance.now();
        const falta = Math.max(e.ultima + INTERVALO_MIN_MS - ahora, afina ? borrador.cuando(id) : cuando(id, e));
        // Sin fecha: la pedirá continuar()
        if (falta === Infinity) continue;
        if (falta > 0) { espera = Math.min(espera ?? falta, falta); continue; }
        // Va por trozos, que es otra cola. Salvo una aguja que no se está quieta: esa, en la entera
        if (porTrozos(id, e) && !(e.leve && trozos.cuando(id, e) > 0)) { programarTrozos(0); continue; }
        // De un cambio leve, o a falta de resolución: mientras se hace, la de antes sigue valiendo
        e.ultimaLeve = e.leve || afina;
        e.sucio = false;
        e.leve = false;
        e.ultima = ahora;
        e.haciendose = true;
        try {
          const leido = leer(id);
          const aMedias = !!borrador && e.deCuando === -Infinity && borrador.vale();
          const suEscala = aMedias ? borrador.escala : escala;
          const nueva = await foto.fotografiar(panel(id), suEscala, { limpiar, ...(paraTextura ? { paraTextura } : {}), ...(esperar ? { esperar } : {}) });
          if (e.parcheado > ahora) {
            // Mientras se hacía se le ha puesto un trozo a la de antes: esta ya es más vieja
            nueva.width = 0;
            if (!e.sucio) e.sucio = e.leve = true;
          } else {
            e.imagen = nueva;
            e.deCuando = ahora;
            e.leido = leido;
            e.escala = suEscala;
            e.borrador = aMedias;
          }
          e.fallos = 0;
        } catch (err) {
          // Sin instantánea se ve el panel vivo: no se rompe nada, pero se dice.
          // Al arrancar, la página aborta algunas peticiones: se reintenta antes.
          if (!afina) e.imagen = null;
          e.fallos += 1;
          const msg = `No se pudo hacer la instantánea de ${id}: ${err?.message || err}`;
          if (e.fallos <= REINTENTOS) {
            log.warn(`${msg} (reintento ${e.fallos} de ${REINTENTOS})`);
            if (!afina) e.sucio = true;
            espera = Math.min(espera ?? REINTENTO_MS, REINTENTO_MS);
          } else {
            e.borrador = false;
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
    else if ([...estado].some(([id, e]) => enSitio(id) && (e.sucio ? cuando(id, e) < Infinity : e.borrador && borrador.cuando(id) < Infinity))) programar(DEMORA_MS);
    else if (trozos && !preparados) {
      // Leer la hoja para escoger de ella, una vez y sin que moleste: el primer trozo ya la tiene
      preparados = true;
      Promise.resolve(esperar?.()).then(() => foto.prepararTrozos())
        .catch(err => log.warn(`Los trozos, sin preparar: ${err?.message || err}`));
    }
  }

  /**
   * Por cada cosa que ha cambiado desde la que se enseña, su rectángulo, en px del panel.
   * @returns {{x: number, y: number, ancho: number, alto: number}[]|null} null si no se sabe, o es todo
   */
  function rectangulosCambiados(id, cambiado = estado.get(id).cambiado) {
    const p = panel(id);
    if (!p || !cambiado.size || cambiado.has(null)) return null;
    const de = p.getBoundingClientRect();
    const k = p.offsetWidth / de.width;
    if (!(k > 0 && Number.isFinite(k))) return null;
    const lista = [];
    for (const el of cambiado.keys()) {
      const pin = esPin(el);
      if (pin && !p.contains(el)) {
        // Un pin quitado ya no es un elemento (largeMatrix.js): queda su sitio en la capa
        const capa = p.querySelector('.matrix-pines')?.getBoundingClientRect();
        const [x, y] = [parseFloat(el.style.left), parseFloat(el.style.top)];
        if (!capa || !Number.isFinite(x + y)) return null;
        lista.push({ x: (capa.left - de.left) * k + x - MARGEN_PX, y: (capa.top - de.top) * k + y - MARGEN_PX, ancho: PIN_PX + 2 * MARGEN_PX, alto: PIN_PX + 2 * MARGEN_PX });
        continue;
      }
      if (!p.contains(el)) return null;
      // Y lo que lo contiene: lo que se mueve (una palanca, un cursor) deja un hueco donde estaba.
      // Un pin no se mueve, y lo que lo contiene es la matriz entera
      const cajas = (pin || el.parentElement === p ? [el] : [el, el.parentElement]).map(q => q.getBoundingClientRect())
        .filter(c => c.width || c.height)
        .map(c => ({ x: (c.left - de.left) * k, y: (c.top - de.top) * k, ancho: (c.right - c.left) * k, alto: (c.bottom - c.top) * k }));
      if (!cajas.length) continue;
      const r = elQueCubre(cajas);
      lista.push({ x: r.x - MARGEN_PX, y: r.y - MARGEN_PX, ancho: r.ancho + 2 * MARGEN_PX, alto: r.alto + 2 * MARGEN_PX });
    }
    return lista.length ? lista : null;
  }

  function observar() {
    if (typeof MutationObserver === 'undefined') return;
    for (const id of estado.keys()) {
      const p = panel(id);
      if (!p) continue;
      const o = new MutationObserver((cambios) => {
        // Lo que se le hace al propio panel (su clase, su sitio) no cambia lo que se ve dentro.
        // El resaltado no entra en la instantánea: solo se avisa.
        const dentro = cambios.filter(c => c.target !== p && !esSinCambio(c) && !esSinVerse(c) && !esDeLaVista(c) && !esDePaso(c) && !esSoloRecorte(c) && !esSoloOrden(c));
        const deAparte = aparte ? dentro.filter(aparte.esSuyo) : [];
        if (deAparte.length) aparte.cambio(id, deAparte);
        const suyos = dentro.filter(c => !esSoloResaltado(c) && !deAparte.includes(c));
        if (suyos.length) {
          marcar(id, suyos.every(esLeve), new Set(suyos.filter(c => !esLeve(c)).map(dondeCambia)), new Set(suyos.filter(esLeve).map(dondeCambia)));
        }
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
    /** ¿Se están haciendo trozos ahora? */
    enTanda: () => conTrozos,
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
      if ([...estado.values()].some(e => e.sucio || e.borrador)) programar(0);
    },
    /** Retomar lo que quedó sucio (lo que `cuando` dejó sin fecha). */
    continuar() {
      if ([...estado.values()].some(e => e.sucio || e.borrador)) { programar(0); programarTrozos(0); }
    },
    /** Esas cosas de un panel han dejado de pintarse aparte: a su foto. */
    rehacerEsos: (id, cosas) => marcar(id, false, cosas),
    /** Eso ya se pinta aparte: lo que había cambiado de ello no pide foto. */
    olvidar(id, cosa) {
      const e = estado.get(id);
      for (const el of e.cambiado.keys()) if (el && cosa.contains(el)) e.cambiado.delete(el);
      if (e.sucio && !e.cambiado.size) e.sucio = e.leve = e.leves.size > 0;
    },
    /** Lo que se le quita a la copia antes de fotografiarla. */
    limpiar,
    /** La de ese instante ya se enseña: lo que cambió antes sale en ella. */
    yaSeEnsena(id, cuando) {
      const { cambiado, leves } = estado.get(id);
      for (const cambios of [cambiado, leves]) for (const [el, t] of cambios) if (t < cuando) cambios.delete(el);
    },
    /**
     * El rectángulo del panel que la instantánea que se enseña tiene viejo, en px del panel.
     * @returns {{x: number, y: number, ancho: number, alto: number}|null} null si no se sabe, o es todo
     */
    trozoCambiado(id) {
      const lista = rectangulosCambiados(id);
      return lista && elQueCubre(lista);
    },
    /** Cuántas hay al día. */
    pintados: () => [...estado.values()].filter(e => e.imagen && !e.sucio).length,
    destruir() {
      clearTimeout(temporizador);
      clearTimeout(relojTrozos);
      for (const o of observadores) o.disconnect();
      observadores = [];
      window.removeEventListener('pip:closing', alVolver);
      window.removeEventListener('pip:close', alVolver);
      window.removeEventListener('pip:opening', alSalir);
    }
  };
}
