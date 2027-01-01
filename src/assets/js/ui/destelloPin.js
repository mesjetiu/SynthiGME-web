/**
 * El destello de un pin que se pone o se quita, en la vista general de cerca.
 *
 * El destello de siempre (pin-glow-flash, main.css) es una sombra que se encoge: animarla en el propio pin vuelve a pintar su
 * trozo del panel en cada fotograma, y va a saltos (design/coste/LEEME.md, «De cerca»). Aquí, como en ui/brilloMando.js, la
 * sombra se pinta una vez, en una pieza encima de la vista, y lo que cambia es su opacidad y su escala. Nunca dentro del pin:
 * animar la escala de un pin daba un fotograma negro en Android.
 *
 * La pieza lleva un recorte, quieto: el hueco del pin y los de los que van pintados detrás de él, que tapan la luz, y el
 * borde de la matriz, que la corta. Donde no se pueda, la clase de siempre.
 *
 * @module ui/destelloPin
 */

import { alDestellarPin, getDestello } from './glowManager.js';
import { hibridaActiva, getVistaHibrida } from './vistaHibrida.js';
import { isMueblePlano } from '../utils/muebleState.js';

/** Los que puede haber a la vez, y los que pueden llegar en un fotograma: con más es un patch, y van con la clase todos. */
export const TOPE = 12;
/** La lleva el pin mientras su destello va aparte: así la matriz no lo retira antes de tiempo (largeMatrix, _enUso). */
export const APARTE = 'destello-aparte';

const n = (x) => +x.toFixed(2);
const circulo = ({ x, y, r }) => `M${n(x - r)} ${n(y)}a${n(r)} ${n(r)} 0 1 0 ${n(2 * r)} 0a${n(r)} ${n(r)} 0 1 0 ${n(-2 * r)} 0Z`;

/** Lo que comparten dos pines que se pisan; vacío si no se tocan. */
function lente(a, b) {
  const dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy);
  if (!d || d >= a.r + b.r || d <= Math.abs(a.r - b.r)) return '';
  const k = (d * d + a.r * a.r - b.r * b.r) / (2 * d), h = Math.sqrt(a.r * a.r - k * k);
  const x = a.x + k * dx / d, y = a.y + k * dy / d, ox = h * dy / d, oy = h * dx / d;
  return `M${n(x + ox)} ${n(y - oy)}A${n(a.r)} ${n(a.r)} 0 0 1 ${n(x - ox)} ${n(y + oy)}A${n(b.r)} ${n(b.r)} 0 0 1 ${n(x + ox)} ${n(y - oy)}Z`;
}

/**
 * Por dónde se ve la luz: la ventana menos los huecos. Con «evenodd», donde se pisan dos huecos habría luz otra vez:
 * se quita volviendo a contar lo que comparten.
 * @param {{x0:number, y0:number, x1:number, y1:number}} v
 * @param {Array<{x:number, y:number, r:number}>} huecos
 */
export function recorte({ x0, y0, x1, y1 }, huecos) {
  let p = `M${n(x0)} ${n(y0)}H${n(x1)}V${n(y1)}H${n(x0)}Z`;
  huecos.forEach((a, i) => {
    p += circulo(a);
    for (const b of huecos.slice(i + 1)) p += lente(a, b);
  });
  return p;
}

export class DestelloPin {
  /** @param {{ doc?: Document, vista?: Function, plano?: Function, pedir?: Function }} [deps] para los tests */
  constructor({ doc = document, vista = () => (hibridaActiva() ? getVistaHibrida() : null), plano = isMueblePlano, pedir = (f) => requestAnimationFrame(f) } = {}) {
    Object.assign(this, { _doc: doc, _vista: vista, _plano: plano, _pedir: pedir });
    /** Los de este fotograma: pin → cómo destella con la clase. @type {Map<Element, () => void>} */
    this._pedidos = new Map();
    /** @type {Map<Element, {pieza: HTMLElement, animacion: Animation}>} */
    this._puestos = new Map();
    this._muchos = false;
    this._dejar = null;
  }

  get encendidos() { return this._puestos.size; }

  /**
   * @param {Element} pin
   * @param {() => void} conClase el destello de siempre, por si al final no se puede
   * @returns {boolean} si se encarga de él
   */
  coger(pin, conClase) {
    this.quitar(pin);
    if (this._muchos || this._puestos.size >= TOPE || !this._puede(pin)) return false;
    if (this._pedidos.size >= TOPE) {
      this._muchos = true;
      const todos = [...this._pedidos];
      this._pedidos.clear();
      for (const [p, f] of todos) this._devolver(p, f);
      return false;
    }
    pin.classList.add(APARTE);
    this._pedidos.set(pin, conClase);
    if (this._pedidos.size === 1) this._pedir(() => this._pintar());
    return true;
  }

  quitar(pin) {
    const p = this._puestos.get(pin);
    if (!p && !this._pedidos.delete(pin)) return;
    pin.classList.remove(APARTE);
    if (!p) return;
    this._puestos.delete(pin);
    p.animacion.onfinish = null;
    p.animacion.cancel();
    p.pieza.remove();
    if (!this._puestos.size) { this._dejar?.(); this._dejar = null; }
  }

  quitarTodos() {
    for (const pin of [...this._puestos.keys()]) this.quitar(pin);
  }

  /** La clase, antes de soltarlo: sin ninguna de las dos la matriz retira el que se acaba de quitar. */
  _devolver(pin, conClase) {
    conClase();
    pin.classList.remove(APARTE);
  }

  _puede(pin) {
    const vista = this._vista();
    if (!vista || vista.enMovimiento() || !this._plano() || this._doc.hidden || !pin.animate) return false;
    if (this._doc.body.classList.contains('render-performance')) return false;
    const panel = pin.closest('.panel'), fuera = panel?.closest('#viewportOuter');
    return !!fuera && !fuera.classList.contains('con-telon') && !panel.classList.contains('en-lienzo') && !panel.classList.contains('en-pausa');
  }

  _pintar() {
    const pedidos = [...this._pedidos];
    this._pedidos.clear();
    this._muchos = false;
    // Primero se mide todo y luego se crea: alternar obliga a recolocar la página en cada uno
    const medidas = pedidos.map(([pin]) => (this._puede(pin) ? this._medir(pin) : null));
    pedidos.forEach(([pin, conClase], i) => { if (medidas[i]) this._poner(pin, medidas[i]); else this._devolver(pin, conClase); });
  }

  /** Todo en px del pin sin ampliar, desde su esquina: así la sombra crece con él. */
  _medir(pin) {
    const caja = pin.getBoundingClientRect(), lado = pin.offsetWidth;
    if (!caja.width || !lado) return null;
    const fuera = pin.closest('#viewportOuter'), marco = fuera.getBoundingClientRect();
    const { sale, difumina, dura } = getDestello();
    const escala = caja.width / lado, r = lado / 2, alcance = sale + difumina;
    const ventana = { x0: -alcance, y0: -alcance, x1: lado + alcance, y1: lado + alcance };
    const aqui = (x, y) => ({ x: (x - caja.left) / escala, y: (y - caja.top) / escala });
    const matriz = pin.closest('.matrix-container')?.getBoundingClientRect();
    if (matriz) {
      const a = aqui(matriz.left, matriz.top), b = aqui(matriz.right, matriz.bottom);
      Object.assign(ventana, { x0: Math.max(ventana.x0, a.x), y0: Math.max(ventana.y0, a.y), x1: Math.min(ventana.x1, b.x), y1: Math.min(ventana.y1, b.y) });
    }
    // Las cabeceras fijas van encima de los pines, y de su luz
    const fijas = pin.closest('.panel').querySelector('.matriz-cabeceras.is-fijas');
    const arriba = fijas?.querySelector('.matriz-cabecera--arriba')?.getBoundingClientRect();
    const izquierda = fijas?.querySelector('.matriz-cabecera--izquierda')?.getBoundingClientRect();
    if (arriba) ventana.y0 = Math.max(ventana.y0, aqui(0, arriba.bottom).y);
    if (izquierda) ventana.x0 = Math.max(ventana.x0, aqui(izquierda.right, 0).x);
    if (ventana.x0 >= ventana.x1 || ventana.y0 >= ventana.y1) return null;
    const huecos = [{ x: r, y: r, r }];
    if (pin.parentElement.classList.contains('matrix-pines')) {
      for (let otro = pin.nextElementSibling; otro; otro = otro.nextElementSibling) {
        const c = otro.getBoundingClientRect(), { x, y } = aqui(c.left + c.width / 2, c.top + c.height / 2), suyo = c.width / 2 / escala;
        if (suyo && Math.hypot(x - r, y - r) < r + alcance + suyo) huecos.push({ x, y, r: suyo });
      }
    }
    return { fuera, lado, escala, x: caja.left - marco.left, y: caja.top - marco.top, camino: recorte(ventana, huecos), acaba: r / (r + sale), dura };
  }

  _poner(pin, { fuera, lado, escala, x, y, camino, acaba, dura }) {
    const pieza = this._doc.createElement('div'), luz = this._doc.createElement('div');
    pieza.className = 'destello-pin';
    pieza.setAttribute('aria-hidden', 'true');
    Object.assign(pieza.style, { width: `${lado}px`, height: `${lado}px`, transform: `translate(${x}px, ${y}px) scale(${escala})`, clipPath: `path(evenodd, "${camino}")` });
    luz.className = 'destello-pin__luz';
    pieza.append(luz);
    fuera.append(pieza);
    // Acaba del tamaño del pin: el borde de la luz va por donde iba el de la sombra
    const animacion = luz.animate([{ opacity: 1, transform: 'scale(1)' }, { opacity: 0, transform: `scale(${acaba})` }], { duration: dura, easing: 'ease-out', fill: 'forwards' });
    animacion.onfinish = () => this.quitar(pin);
    // La vista que se mueve no se la lleva detrás
    this._dejar ??= this._vista().escuchar('empezar', () => this.quitarTodos());
    this._puestos.set(pin, { pieza, animacion });
  }
}

let actual = null;

/** El pin enseña su cartelito: manda su brillo. */
export const quitarDestello = (el) => actual?.quitar(el);

export function iniciarDestelloPin() {
  actual = new DestelloPin();
  alDestellarPin((pin, conClase) => actual.coger(pin, conClase));
  return actual;
}
