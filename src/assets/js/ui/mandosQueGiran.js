/**
 * Los mandos redondos que están girando, en la vista general, donde los paneles son fotos
 * (ui/vistaHibrida.js). Antes, cada vez que uno se movía se rehacía la foto de su trozo: con una pieza
 * sonando, unos 700 ms de cada segundo de la página (design/coste/LEEME.md, «IMG1» e «IMG2»).
 *
 * Lo mismo que las agujas (ui/capasVivas.js), pero solo mientras giran:
 * - Cada dibujo está una vez en una lámina, derecho: lo que gira y, aparte, lo que no (el capuchón y su
 *   luz; en los de diez vueltas, el aro y la cifra).
 * - Con ellos se compone el mando en la tarjeta, sobre su trozo de chapa, al tamaño de la foto y en su misma
 *   rejilla; y se reduce después, ya junto. Reducidos por separado los bordes no salían como en la foto.
 * - El primer cambio rehace la foto, como siempre. Al segundo seguido, el mando está girando: se compone
 *   sobre SU chapa, la de debajo de él, hecha de antemano en un rato libre, y se pinta encima de la foto que
 *   haya, que lo lleva donde estaba y queda tapada. Desde ahí, ni una foto más, ni la que ya estaba pedida.
 * - Si su chapa aún no está, o ya no vale (ha cambiado algo debajo), espera a una foto sin él.
 * - Cuando para, una foto con él, y deja de pintarse aparte.
 * Así un patch que se carga, que cambia cada mando una vez, sigue costando una foto y no dos.
 *
 * Se entera por el giro que lleva el mando en la página, lo mueva quien lo mueva: la mano, MIDI, OSC, la
 * sala o una pieza. Los del panel 7 no: allí la foto es también la piel del relieve (utils/relievePanel7.js).
 *
 * Si la lámina no se puede hacer, todo queda como antes.
 */

import { createLogger } from '../utils/logger.js';

const log = createLogger('MandosQueGiran');

/** Los nombres, en la tarjeta, de su lámina y de los mandos ya compuestos. */
export const LAMINA_MANDOS = 'lamina-mandos';
export const COMPUESTOS = 'mandos-compuestos';
/** Y el de las chapas de un panel: lo que hay debajo de cada mando. */
export const chapasDe = (id) => `chapas-${id}`;
/** Sin moverse este rato, ha parado. Y dos cambios más separados que esto no son girar. */
export const REPOSO_MS = 1500;
/** De cuántos en cuántos vuelven a la foto: con más, saldría a cuenta la del panel entero. */
export const A_LA_VEZ = 4;
/** Mientras otro espera su trozo de foto, los que ya giran se pintan cada tanto (ms): cada fotograma lo retrasa. */
export const ENTRE_PINTADOS_MS = 300;
/** Aire alrededor de cada pieza, para que no se mezclen al reducir la lámina (px). */
const AIRE = 6;
const ANCHO_LAMINA = 1024;
/** La rejilla de los compuestos (px del panel): a 2 píxeles por px, cuatro reducciones caen donde las de la foto. */
const REJILLA = 8;
const POR_FILA = 10;
/** La chapa de un mando: su caja y este borde (px); el dibujo sale de ella 1 px como mucho, medido. */
const BORDE_CHAPA = 1;
/** Tras cambiar algo debajo de un mando, lo que se espera para rehacer las chapas de su panel (ms). */
export const CHAPA_VIEJA_MS = 4000;
const aRejilla = (v, como = Math.floor) => como(v / REJILLA) * REJILLA;

const MARCA = 'data-gira';
const GIRA = '.knob-inner, .vernier-rotor';
const CIFRA = '.vernier-counter';
const FIJO = '.knob-center, .vernier-ring, .vernier-counter';

export const giroDelMando = (el) => parseFloat(/rotate\(\s*(-?[\d.eE+-]+)deg/.exec(el.style.transform)?.[1] ?? 0);

/** La copia, dentro de unos antecesores como los suyos pero sin caja: hay dibujos que dependen de ellos (`.gould-knob`). */
function conLosSuyos(copia, el, hasta) {
  let dentro = copia;
  for (let a = el.parentElement; a; a = a === hasta ? null : a.parentElement) {
    const igual = a.cloneNode(false);
    igual.style.setProperty('display', 'contents', 'important');
    igual.appendChild(dentro);
    dentro = igual;
  }
  return dentro;
}

/** Lo que distingue un dibujo de otro: todo menos los nombres de dentro, que cada copia lleva los suyos. */
const huella = (el) => (el.tagName === 'IMG' ? el.getAttribute('src') : el.innerHTML.replace(/(id="|#)[^")]*/g, '$1'));

/**
 * @param {Object} o
 * @param {(id: string) => HTMLElement|null} o.panel
 * @param {{fotografiarLamina: Function}} o.fotografo
 * @param {number} o.escala la de las fotos de los paneles
 * @param {(id: string) => boolean} o.deLejos ¿lo que se ve de ese panel es su foto?
 * @param {(id: string) => void} o.alGirar hay que volver a pintar lo de ese panel
 * @param {(id: string, mandos: Element[]) => void} o.rehacer esos mandos, a la foto
 * @param {() => boolean} [o.enTanda] ¿se están haciendo trozos de foto ahora mismo?
 * @param {Object} [o.chapas] sin esto no las hay, y los mandos esperan siempre a su foto
 * @param {() => Promise<boolean>} o.chapas.ratoLibre cuándo se puede hacer una; `false`: ya no hacen falta
 * @param {(id: string, quitar: (clon: Element) => void) => Promise<HTMLCanvasElement>} o.chapas.fotografiar el panel, tras quitar eso
 * @param {(nombre: string, lienzo: HTMLCanvasElement) => void} o.chapas.subir a la tarjeta
 * @param {(nombre: string) => boolean} o.chapas.tiene
 * @param {(id: string, mando: Element) => void} o.chapas.olvidar lo que ha cambiado de él ya no pide foto
 */
export function crearMandosQueGiran({ panel, fotografo, escala, deLejos, alGirar, rehacer, enTanda = () => false, chapas = null, doc = document, ahora = () => performance.now() }) {
  /**
   * Cada mando por su elemento. `fuera`: las fotos que se hagan, sin él. `suelto`: se pinta aparte.
   * `limpia`: la foto que se ve no lo lleva; si lo lleva, se compone sobre su chapa
   */
  const mandos = new Map();
  const sitios = new Map();
  const piezas = [];
  let lamina = null;
  /** Los compuestos: el lado de cada hueco y cuántas filas hay (px del panel), y cómo está hecho cada uno */
  let lado = 0;
  let filas = 0;
  const hechos = new Map();
  const fotos = new Map();
  let reloj = null;
  /** Cuándo se pintó por última vez, y de qué paneles se ha callado que han girado desde entonces */
  let pintado = -Infinity;
  const callados = new Set();
  let relojCallados = null;

  /** Lo callado sale a su hora pase lo que pase con la tanda: que acabe mal, que se quede a medias o que espere a un dedo. */
  function avisarDeGiro(id) {
    const falta = pintado + ENTRE_PINTADOS_MS - ahora();
    if (falta <= 0 || !enTanda() || ![...mandos.values()].some(c => c.fuera && !c.suelto)) { alGirar(id); return; }
    callados.add(id);
    relojCallados ??= setTimeout(() => {
      relojCallados = null;
      const ids = [...callados];
      callados.clear();
      for (const suyo of ids) alGirar(suyo);
    }, falta);
  }
  function olvidarCallados() {
    clearTimeout(relojCallados);
    relojCallados = null;
    callados.clear();
  }

  /** Lo de debajo de cada mando de ese panel, en una lámina. Los que tienen debajo lo mismo, la misma. */
  function recortarChapas(foto, suyos) {
    const q = escala;
    const de = doc.createElement('canvas');
    Object.assign(de, { width: foto.width, height: foto.height });
    const ctx = de.getContext('2d', { willReadFrequently: true });
    ctx.drawImage(foto, 0, 0);
    const distintas = new Map();
    for (const c of suyos) {
      const { x, y, ancho, alto } = c.chapa;
      const datos = ctx.getImageData(x * q, y * q, ancho * q, alto * q);
      const px = new Uint32Array(datos.data.buffer);
      let suma = ancho;
      for (let i = 0; i < px.length; i++) suma = Math.imul(suma, 33) ^ px[i];
      const clave = `${ancho}x${alto} ${suma}`;
      const iguales = distintas.get(clave) || distintas.set(clave, []).get(clave);
      let una = iguales.find(u => u.px.every((v, i) => v === px[i]));
      if (!una) iguales.push(una = { datos, px, w: datos.width, h: datos.height, de: [] });
      una.de.push(c);
    }
    de.width = 0;
    const lista = [...distintas.values()].flat().sort((a, b) => b.h - a.h || b.w - a.w);
    // El ancho con que menos sobra
    const colocar = (w) => {
      let [x, y, fila] = [0, 0, 0];
      const sitio = lista.map((u) => {
        if (x + u.w > w) { x = 0; y += fila; fila = 0; }
        const s = [x, y];
        x += u.w;
        fila = Math.max(fila, u.h);
        return s;
      });
      return { w, h: y + fila, sitio };
    };
    const mayor = lista.reduce((m, u) => Math.max(m, u.w), 0);
    let mejor = null;
    for (let w = Math.max(mayor, 512); w <= 2048; w += 8) {
      const esta = colocar(w);
      if (!mejor || esta.w * esta.h < mejor.w * mejor.h) mejor = esta;
    }
    const lienzo = doc.createElement('canvas');
    Object.assign(lienzo, { width: mejor.w, height: mejor.h });
    const pone = lienzo.getContext('2d');
    lista.forEach((u, i) => {
      const [x, y] = mejor.sitio[i];
      pone.putImageData(u.datos, x, y);
      for (const c of u.de) c.chapa.trozo = { x: x / mejor.w, y: y / mejor.h, w: u.w / mejor.w, h: u.h / mejor.h };
    });
    return lienzo;
  }

  /** ¿Se puede componer este sobre su chapa? */
  const conChapa = (c) => c.chapa.vale && chapas.tiene(chapasDe(c.id));

  let haciendoChapas = false;
  let relojChapas = null;
  async function hacerChapas() {
    if (!chapas || haciendoChapas || !lamina) return;
    haciendoChapas = true;
    let falla = false;
    try {
      for (const id of new Set([...mandos.values()].map(c => c.id))) {
        const suyos = () => [...mandos.values()].filter(c => c.id === id);
        if (suyos().every(conChapa)) continue;
        if (!await chapas.ratoLibre()) return;
        // Desde la copia, que se hace en el acto: lo que cambie debajo después la deja vieja
        for (const c of suyos()) c.chapa.tocada = false;
        const foto = await chapas.fotografiar(id, (clon) => {
          for (const q of clon.querySelectorAll(`[${MARCA}] :is(${GIRA}, ${FIJO})`)) q.style.visibility = 'hidden';
        });
        const estos = suyos();
        const lienzo = recortarChapas(foto, estos);
        foto.width = 0;
        chapas.subir(chapasDe(id), lienzo);
        pesan.set(id, lienzo.width * lienzo.height * 4);
        lienzo.width = 0;
        vez++;
        for (const c of estos) c.chapa.vale = !c.chapa.tocada;
      }
    } catch (err) {
      falla = true;
      log.error(`Los mandos tardarán algo más en empezar a girar: ${err?.message || err}`);
    } finally {
      haciendoChapas = false;
    }
    if (!falla && [...mandos.values()].some(c => c.chapa.tocada)) pedirChapas();
  }
  function pedirChapas() {
    clearTimeout(relojChapas);
    relojChapas = setTimeout(hacerChapas, CHAPA_VIEJA_MS);
  }
  const pesan = new Map();
  let vez = 0;

  /** Algo de ese panel ha cambiado (null: no se sabe qué): las chapas a las que llega ya no valen. */
  function tocado(id, donde) {
    if (!chapas) return;
    const suyos = [...mandos.values()].filter(c => c.id === id);
    if (!suyos.length) return;
    const p = panel(id);
    let de = null;
    const viejas = new Set();
    for (const el of donde) {
      if (el?.closest(`[${MARCA}]`)) continue;
      if (!el || !p.contains(el)) { suyos.forEach(c => viejas.add(c)); break; }
      de ??= p.getBoundingClientRect();
      const k = p.offsetWidth / de.width;
      // Y de donde venía: lo que lo contiene, si no contiene también mandos (un marco entero)
      for (const q of [el, el.parentElement]) {
        if (q !== el && q.querySelector(`[${MARCA}]`)) continue;
        const r = q.getBoundingClientRect();
        if (!r.width && !r.height) continue;
        const [x, y, x2, y2] = [(r.left - de.left) * k, (r.top - de.top) * k, (r.right - de.left) * k, (r.bottom - de.top) * k];
        for (const c of suyos) if (x < c.chapa.x + c.chapa.ancho && x2 > c.chapa.x && y < c.chapa.y + c.chapa.alto && y2 > c.chapa.y) viejas.add(c);
      }
    }
    if (!viejas.size) return;
    for (const c of viejas) {
      c.chapa.vale = false;
      c.chapa.tocada = true;
      // El que se estaba pintando sobre ella, a una foto sin él
      if (c.fuera && c.suelto && !c.limpia) rehacer(id, [c.el]);
    }
    pedirChapas();
  }

  function pieza(nombre, { ancho, alto, fx, fy }, copiar, colgar) {
    if (sitios.has(nombre)) return nombre;
    sitios.set(nombre, { ancho: Math.ceil(ancho + fx) + 2 * AIRE, alto: Math.ceil(alto + fy) + 2 * AIRE });
    piezas.push({
      nombre, hacer: () => {
        const copia = copiar();
        copia.removeAttribute(MARCA);
        copia.classList.remove('en-su-capa', 'is-tooltip-active', 'glow-flash');
        Object.assign(copia.style, { position: 'absolute', left: `${AIRE + fx}px`, top: `${AIRE + fy}px`, width: `${ancho}px`, height: `${alto}px`, margin: '0', transform: 'none', background: 'none', boxShadow: 'none', zIndex: '' });
        return colgar(copia);
      }
    });
    return nombre;
  }

  function buscar(id) {
    const p = panel(id);
    if (!p) return;
    const de = p.getBoundingClientRect();
    if (!de.width) throw new Error(`${id} no se puede medir`);
    const k = p.offsetWidth / de.width;
    for (const el of p.querySelectorAll('.knob')) {
      const gira = el.querySelector(GIRA);
      const c = el.getBoundingClientRect();
      // Sin dibujo aún (o con el de la hoja de estilos), va en la foto
      if (!gira || !c.width || !(gira.tagName === 'IMG' || gira.firstElementChild)) continue;
      const caja = { x: (c.left - de.left) * k, y: (c.top - de.top) * k, ancho: c.width * k, alto: c.height * k };
      // Su fracción de px va también en la lámina: el navegador no la pinta igual en otro sitio
      [caja.x, caja.y] = [caja.x, caja.y].map(v => Math.round(v * 64) / 64);
      [caja.fx, caja.fy] = [caja.x % 1, caja.y % 1];
      const talla = `${caja.ancho.toFixed(2)}x${caja.alto.toFixed(2)}+${caja.fx}+${caja.fy}`;
      const colgar = (copia) => conLosSuyos(copia, el, p);
      const cifra = el.querySelector(CIFRA);
      const centro = el.querySelector('.knob-center');
      const estilo = getComputedStyle(centro || el);
      const fijo = `${talla} ${centro ? `${estilo.width}${estilo.backgroundColor}${estilo.backgroundImage}${estilo.boxShadow}` : huella(el.querySelector('.vernier-ring') || el)}`;
      const sin = (cual, hecho = () => {}) => () => {
        const copia = el.cloneNode(true);
        for (const q of copia.querySelectorAll(cual)) q.remove();
        hecho(copia);
        return copia;
      };
      const rotor = pieza(`gira ${talla} ${huella(gira)}`, caja, sin(FIJO, (copia) => { copia.querySelector(GIRA).style.transform = 'rotate(0deg)'; }), colgar);
      const encima = (n) => `fijo ${fijo} ${n}`;
      const numeros = cifra ? Array.from({ length: 11 }, (_, n) => String(n)) : [''];
      for (const n of numeros) pieza(encima(n), caja, sin(GIRA, (copia) => { if (cifra) copia.querySelector(CIFRA).textContent = n; }), colgar);
      // Lo que se pinta, y el hueco en que se compone, con una casilla de chapa alrededor
      const sitio = { x: Math.floor(caja.x) - AIRE, y: Math.floor(caja.y) - AIRE, ...(({ ancho, alto }) => ({ ancho, alto }))(sitios.get(rotor)) };
      const de0 = { x: aRejilla(sitio.x) - REJILLA, y: aRejilla(sitio.y) - REJILLA };
      lado = Math.max(lado, aRejilla(Math.max(sitio.x + sitio.ancho - de0.x, sitio.y + sitio.alto - de0.y), Math.ceil) + REJILLA);
      const mando = { sitio, de0, alto: p.offsetHeight || p.offsetWidth, lado: p.offsetWidth, hueco: -1, el, id, gira, cifra, caja, rotor, encima, giro: giroDelMando(gira), ultimo: -Infinity, fuera: false, suelto: false, limpia: false };
      const [x, y] = [Math.floor(caja.x) - BORDE_CHAPA, Math.floor(caja.y) - BORDE_CHAPA];
      mando.chapa = { x, y, ancho: Math.ceil(caja.x + caja.ancho) + BORDE_CHAPA - x, alto: Math.ceil(caja.y + caja.alto) + BORDE_CHAPA - y, trozo: null, vale: false, tocada: false };
      el.setAttribute(MARCA, '');
      mandos.set(el, mando);
    }
    apartarChapas([...mandos.values()].filter(c => c.id === id));
  }

  /**
   * Las chapas se hacen sin ningún mando: la que entrase en la caja de otro le borraría el canto al ponerse. Entre dos
   * que casi se tocan, las dos acaban a medio camino. Si ahí no empieza un píxel, en el siguiente: lo que un dibujo
   * sale de su caja, a la derecha y abajo, es hasta uno (medido, design/coste/LEEME.md, «IMG5»).
   */
  function apartarChapas(suyos) {
    const medio = (a, b) => Math.ceil((a + b) / 2 * escala - 0.1) / escala;
    for (const c of suyos) {
      const h = c.chapa;
      let [x, y, x2, y2] = [h.x, h.y, h.x + h.ancho, h.y + h.alto];
      const [a, b, a2, b2] = [c.caja.x, c.caja.y, c.caja.x + c.caja.ancho, c.caja.y + c.caja.alto];
      for (const { caja: o } of suyos) {
        const [ox2, oy2] = [o.x + o.ancho, o.y + o.alto];
        if (o === c.caja || o.x >= x2 || ox2 <= x || o.y >= y2 || oy2 <= y) continue;
        if (ox2 <= a) x = Math.max(x, medio(ox2, a));
        else if (o.x >= a2) x2 = Math.min(x2, medio(a2, o.x));
        else if (oy2 <= b) y = Math.max(y, medio(oy2, b));
        else if (o.y >= b2) y2 = Math.min(y2, medio(b2, o.y));
      }
      Object.assign(h, { x, y, ancho: x2 - x, alto: y2 - y });
    }
  }

  async function hacerLamina() {
    let [x, y, fila, ancho] = [0, 0, 0, 0];
    for (const { nombre } of piezas) {
      const s = sitios.get(nombre);
      if (x + s.ancho > ANCHO_LAMINA) { x = 0; y += fila; fila = 0; }
      Object.assign(s, { x, y });
      x += s.ancho;
      fila = Math.max(fila, s.alto);
      ancho = Math.max(ancho, x);
    }
    const alto = aRejilla(y + fila, Math.ceil);
    ancho = aRejilla(ancho, Math.ceil);
    const copias = piezas.map(({ nombre, hacer }) => ({ nodo: hacer(), ...sitios.get(nombre) }));
    lamina = await fotografo.fotografiarLamina(copias, { ancho, alto, escala });
    for (const s of sitios.values()) s.trozo = { x: s.x / ancho, y: s.y / alto, w: s.ancho / ancho, h: s.alto / alto };
  }

  const delCambio = (m) => {
    const el = (m.target.nodeType === 1 ? m.target : m.target.parentElement)?.closest?.(`[${MARCA}]`);
    return el ? mandos.get(el) : null;
  };
  /** ¿Es su giro, o su cifra? Lo demás (un color, una clase) cambia el dibujo y va en la foto. */
  const esGirar = (c, m) => (m.type === 'attributes' ? m.target === c.gira && m.attributeName === 'style' : !!c.cifra?.contains(m.target));

  /** Los que han parado, a la foto, de unos pocos en unos pocos. */
  function recoger() {
    reloj = null;
    const porPanel = new Map();
    for (const c of mandos.values()) {
      if (!c.fuera || ahora() - c.ultimo < REPOSO_MS) continue;
      const suyos = porPanel.get(c.id) || porPanel.set(c.id, []).get(c.id);
      // De cerca, o sin verse, rehacer la foto no corre prisa
      if (suyos.length < A_LA_VEZ && deLejos(c.id)) suyos.push(c);
    }
    for (const [id, suyos] of porPanel) {
      // Hasta que la foto de los anteriores no esté puesta, los siguientes esperan
      if (!suyos.length || [...mandos.values()].some(c => c.id === id && c.suelto && !c.fuera)) continue;
      for (const c of suyos) c.fuera = false;
      rehacer(id, suyos.map(c => c.el));
    }
    vigilar();
  }
  function vigilar() {
    if (reloj || ![...mandos.values()].some(c => c.fuera)) return;
    reloj = setTimeout(recoger, REPOSO_MS / 3);
  }

  return {
    async preparar(ids) {
      try {
        for (const id of ids) buscar(id);
        if (piezas.length) await hacerLamina();
      } catch (err) {
        lamina = null;
        for (const c of mandos.values()) c.el.removeAttribute(MARCA);
        mandos.clear();
        log.error(`Los mandos que giran irán en la foto de su panel, y despacio: ${err?.message || err}`);
      }
      hacerChapas();
    },
    get lamina() { return lamina; },

    /** ¿Este cambio es de un mando que ya se pinta aparte? Entonces la foto sigue valiendo. */
    esSuyo(m) {
      if (m.type === 'attributes' && m.attributeName === MARCA) return true;
      const c = lamina && delCambio(m);
      if (!c || !esGirar(c, m)) return false;
      const t = ahora();
      const seguido = t - c.ultimo < REPOSO_MS;
      c.ultimo = t;
      c.giro = giroDelMando(c.gira);
      if (c.fuera) return true;
      if (!c.suelto && !(seguido && deLejos(c.id))) return false;
      c.fuera = true;
      vigilar();
      // Sin su chapa, este cambio aún pide foto, que saldrá ya sin él
      if (!chapas || !conChapa(c)) return false;
      c.suelto = true;
      chapas.olvidar(c.id, c.el);
      return true;
    },
    tocado,
    /** Han girado: otro fotograma, si alguno de los de esos cambios se pinta aparte. */
    cambio(id, cambios) { if (cambios.some(m => delCambio(m)?.suelto)) avisarDeGiro(id); },

    /** La copia que se va a fotografiar, sin los que giran. */
    limpiar(clon) {
      const suyos = [...clon.querySelectorAll(`[${MARCA}="fuera"]`)];
      for (const el of suyos) for (const q of el.querySelectorAll(`${GIRA}, ${FIJO}`)) q.style.visibility = 'hidden';
    },
    /** Justo antes de copiar ese panel: cuáles no van a salir. */
    leer(id) {
      const fuera = new Set();
      for (const c of mandos.values()) {
        if (c.id !== id) continue;
        if (c.fuera) fuera.add(c);
        const marca = c.fuera ? 'fuera' : '';
        if (c.el.hasAttribute(MARCA) && c.el.getAttribute(MARCA) !== marca) c.el.setAttribute(MARCA, marca);
      }
      return fuera;
    },
    /** Esa foto, o ese trozo, ya es lo que se ve. */
    puesta(id, fuera, trozo = null) {
      fotos.set(id, (fotos.get(id) ?? 0) + 1);
      for (const c of mandos.values()) {
        if (c.id !== id || (trozo && !dentro(c.caja, trozo))) continue;
        // Si ha vuelto a girar mientras se hacía, sigue encima: la siguiente ya saldrá sin él
        c.limpia = !!fuera?.has(c);
        c.suelto = c.limpia || (c.suelto && c.fuera);
      }
    },

    /**
     * Antes de pintar el mueble: compone en la tarjeta los que han girado, o cuya chapa es ya otra.
     * @param {Object} pintor ui/pintorMueble.js
     * @param {(id: string) => boolean} [seVe]
     */
    componer(pintor, seVe = () => true) {
      pintado = ahora();
      olvidarCallados();
      const suyos = [];
      for (const c of mandos.values()) if (c.suelto) suyos.push(c); else c.hueco = -1;
      if (!suyos.length) {
        if (filas) { pintor.borrar(COMPUESTOS); filas = 0; hechos.clear(); }
        return;
      }
      const ocupados = new Set(suyos.map(c => c.hueco));
      let libre = 0;
      for (const c of suyos) {
        if (c.hueco >= 0) continue;
        while (ocupados.has(libre)) libre++;
        ocupados.add(c.hueco = libre);
      }
      const hacenFalta = Math.ceil((Math.max(...ocupados) + 1) / POR_FILA);
      if (hacenFalta > filas || !pintor.tiene(COMPUESTOS)) { filas = Math.max(filas, hacenFalta); hechos.clear(); }
      const lista = [];
      for (const c of suyos) {
        if (!seVe(c.id)) continue;
        const cifra = c.cifra?.textContent ?? '';
        const como = `${c.hueco} ${c.giro} ${cifra} ${fotos.get(c.id)} ${c.limpia || vez}`;
        if (hechos.get(c) === como) continue;
        hechos.set(c, como);
        const [x, y] = [(c.hueco % POR_FILA) * lado, Math.floor(c.hueco / POR_FILA) * lado];
        lista.push({ de: c.id, fondo: true, x, y, ancho: lado, alto: lado, trozo: { x: c.de0.x / c.lado, y: c.de0.y / c.alto, w: lado / c.lado, h: lado / c.alto } });
        const [dx, dy] = [x - c.de0.x, y - c.de0.y];
        if (!c.limpia && c.chapa.trozo) lista.push({ de: chapasDe(c.id), fondo: true, x: c.chapa.x + dx, y: c.chapa.y + dy, ancho: c.chapa.ancho, alto: c.chapa.alto, trozo: c.chapa.trozo });
        for (const nombre of [c.rotor, c.encima(cifra)]) {
          const s = sitios.get(nombre);
          if (!s) continue;
          lista.push({
            de: LAMINA_MANDOS, x: c.sitio.x + dx, y: c.sitio.y + dy, ancho: s.ancho, alto: s.alto, trozo: s.trozo,
            ...(nombre === c.rotor && { giro: { grados: c.giro, x: c.caja.x + c.caja.ancho / 2 + dx, y: c.caja.y + c.caja.alto / 2 + dy } })
          });
        }
      }
      if (!lista.length) return;
      if (!pintor.tiene(LAMINA_MANDOS)) pintor.subir(LAMINA_MANDOS, lamina);
      pintor.componer(COMPUESTOS, { ancho: POR_FILA * lado, alto: filas * lado, escala }, lista);
    },

    /** Lo que hay que pintar de ese panel, en px suyos (como capasVivas.loDe): ya compuesto, derecho. */
    loDe(id) {
      const salida = [];
      for (const c of mandos.values()) {
        if (!c.suelto || c.id !== id || !hechos.has(c)) continue;
        const [x, y] = [(c.hueco % POR_FILA) * lado + c.sitio.x - c.de0.x, Math.floor(c.hueco / POR_FILA) * lado + c.sitio.y - c.de0.y];
        const [w, h] = [POR_FILA * lado, filas * lado];
        salida.push({ de: COMPUESTOS, ...c.sitio, trozo: { x: x / w, y: y / h, w: c.sitio.ancho / w, h: c.sitio.alto / h } });
      }
      return salida;
    },
    /** Cuántos se pintan aparte ahora, y lo que ocupa la lámina (para las medidas). */
    cuantos: () => ({ fuera: [...mandos.values()].filter(c => c.fuera).length, sueltos: [...mandos.values()].filter(c => c.suelto).length, mandos: mandos.size, dibujos: piezas.length, lamina: lamina && [lamina.width, lamina.height], chapas: chapas ? [...mandos.values()].filter(conChapa).length : 0, bytesChapas: [...pesan.values()].reduce((a, b) => a + b, 0) }),
    destruir() { clearTimeout(reloj); clearTimeout(relojChapas); olvidarCallados(); for (const c of mandos.values()) c.el.removeAttribute(MARCA); mandos.clear(); }
  };
}

const dentro = (a, b) => a.x >= b.x - 1 && a.y >= b.y - 1 && a.x + a.ancho <= b.x + b.ancho + 1 && a.y + a.alto <= b.y + b.alto + 1;
