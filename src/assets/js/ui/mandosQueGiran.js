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
 * - El primer cambio rehace la foto, como siempre. Al segundo seguido, el mando está girando: la foto que
 *   ya estaba pedida sale sin él, y en cuanto se pone se pinta él encima. Desde ahí, ni una foto más.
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
 */
export function crearMandosQueGiran({ panel, fotografo, escala, deLejos, alGirar, rehacer, enTanda = () => false, doc = document, ahora = () => performance.now() }) {
  /** Cada mando por su elemento. `fuera`: las fotos que se hagan, sin él. `suelto`: la que se ve no lo lleva */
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
      const mando = { sitio, de0, alto: p.offsetHeight || p.offsetWidth, lado: p.offsetWidth, hueco: -1, el, id, gira, cifra, caja, rotor, encima, giro: giroDelMando(gira), ultimo: -Infinity, fuera: false, suelto: false };
      el.setAttribute(MARCA, '');
      mandos.set(el, mando);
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
      // Este cambio aún pide foto, que saldrá ya sin él
      if (c.suelto || (seguido && deLejos(c.id))) { c.fuera = true; vigilar(); }
      return false;
    },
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
        c.suelto = !!fuera?.has(c) || (c.suelto && c.fuera);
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
        const como = `${c.hueco} ${c.giro} ${cifra} ${fotos.get(c.id)}`;
        if (hechos.get(c) === como) continue;
        hechos.set(c, como);
        const [x, y] = [(c.hueco % POR_FILA) * lado, Math.floor(c.hueco / POR_FILA) * lado];
        lista.push({ de: c.id, fondo: true, x, y, ancho: lado, alto: lado, trozo: { x: c.de0.x / c.lado, y: c.de0.y / c.alto, w: lado / c.lado, h: lado / c.alto } });
        const [dx, dy] = [x - c.de0.x, y - c.de0.y];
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
    cuantos: () => ({ sueltos: [...mandos.values()].filter(c => c.suelto).length, mandos: mandos.size, dibujos: piezas.length, lamina: lamina && [lamina.width, lamina.height] }),
    destruir() { clearTimeout(reloj); olvidarCallados(); for (const c of mandos.values()) c.el.removeAttribute(MARCA); mandos.clear(); }
  };
}

const dentro = (a, b) => a.x >= b.x - 1 && a.y >= b.y - 1 && a.x + a.ancho <= b.x + b.ancho + 1 && a.y + a.alto <= b.y + b.alto + 1;
