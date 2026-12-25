/**
 * El aro de luz sobre lo que hay que tocar, con ondas que salen de él, y, si es un pin, su fila y su
 * columna, con un rótulo cada una por si las cabeceras de la matriz no se ven.
 *
 * Va encima de todo el Synthi, sin estorbar al ratón ni al dedo. En la vista del mueble se coloca con la
 * cuenta del lienzo (tutoriales/sitio.js), en el mismo fotograma en que se pinta; en una ventana flotante
 * o en la vista plana, por la caja del panel. Todo se mueve solo con transform y opacity: lo hace la
 * tarjeta gráfica. Mientras se toca el Synthi, las ondas se quitan: tapan lo que se está moviendo.
 *
 * @module tutoriales/aro
 */

import { hibridaActiva, getVistaHibrida } from '../ui/vistaHibrida.js';
import { proyeccionDe } from '../ui/proyeccionPanel.js';
import { geometriaCabeceras } from '../ui/cabecerasMatriz.js';
import { PERFILES_MANDOS } from '../utils/perfilesMandos.js';
import { cajaDe, cajaEnPanel } from './sitio.js';
import { suelto } from './aparte.js';
import { getAplanado } from '../utils/muebleState.js';

/** Lo menos que mide el aro, y lo que se separa de lo que señala (px). */
const MINIMO = 26;
const AIRE = 5;
/** Las esquinas del aro si lo que señala es alargado. */
const RADIO = 12;
/** Cuántas ondas hay a la vez, y lo que se alejan del aro: una parte del lado corto de la ventana, en px. */
const ONDAS = 3;
const ALCANCE = { parte: 0.1, min: 44, max: 96 };
/** El lado de las tiras de luz antes de estirarlas. */
const TIRA = 100;
/** Por debajo de esta escala del panel, los números de las cabeceras no se leen. */
const LEGIBLE = 0.75;
/** Y por debajo de esta, con el Synthi entero a la vista, los rótulos solo estorban. */
const DE_LEJOS = 0.3;

const alturaDe = (perfil) => PERFILES_MANDOS[perfil].at(-1).h;
/** Lo que sobresale cada clase de mando del panel 7 (px del panel). */
const ALTO = [
  [/^salida\/\d\/level$/, 'asa'], [/^(salida\/\d\/power|secuenciador\/palanca\/\w+)$/, 'interruptor'], [/^(salida\/\d\/(filter|pan)|joystick\/\w+\/range[XY])$/, 'perilla'],
  [/^secuenciador\/clockRate$/, 'reloj'], [/^boton\//, 'tecla'], [/^joystick\/\w+\/[xy]$/, 'joystick']
].map(([cual, perfil]) => [cual, alturaDe(perfil)]);
/** Lo que sobresale un mando o un botón; en los demás paneles, nada. */
export const sobresale = (clave = '') => ALTO.find(([cual]) => cual.test(clave))?.[1] ?? 0;

const TOQUES = ['pointerdown', 'pointerup', 'pointercancel'];
const CABECERAS = geometriaCabeceras();

function crear(clase, padre) {
  const el = document.createElement('div');
  el.className = clase;
  padre.append(el);
  return el;
}

/** Lo que se alejan las ondas en una ventana de `w` por `h`. */
export const alcanceDe = (w, h) => Math.round(Math.max(ALCANCE.min, Math.min(ALCANCE.max, Math.min(w, h) * ALCANCE.parte)));

/** Un mando o un pin, con un círculo; lo alargado y los aparatos y paneles enteros, con un marco. */
export const esRedondo = (w, h, entero) => !entero && Math.abs(w - h) < 0.25 * Math.max(w, h);

/** Lleva un cuadrado de lado TIRA a las esquinas dadas (una tira es tan fina que basta un paralelogramo). */
function estirar(el, [a, b, , d]) {
  const m = [b.x - a.x, b.y - a.y, d.x - a.x, d.y - a.y].map(v => v / TIRA);
  el.style.transform = `matrix(${[...m, a.x, a.y].map(v => v.toFixed(5)).join(',')})`;
}

/** Parada la vista este rato, se vuelve a medir lo señalado. */
const REPOSO_MS = 300;

export class Aro {
  constructor() {
    this.el = document.createElement('div');
    this.el.className = 'tutorial-luz';
    this.el.setAttribute('aria-hidden', 'true');
    this._fila = crear('tutorial-luz__tira tutorial-luz__tira--fila', this.el);
    this._columna = crear('tutorial-luz__tira tutorial-luz__tira--columna', this.el);
    this._ondas = crear('tutorial-luz__ondas', this.el);
    for (let i = 0; i < ONDAS; i++) crear('tutorial-luz__onda', this._ondas);
    this._aro = crear('tutorial-luz__aro', this.el);
    this._rotuloFila = crear('tutorial-luz__rotulo', this.el);
    this._rotuloColumna = crear('tutorial-luz__rotulo', this.el);
    document.body.append(this.el);
    this._que = null;
    this._zona = null;
    this._raf = 0;
    /** Dónde ha quedado (px de la ventana), o null si no se puede colocar. */
    this.caja = null;
    this._dejar = getVistaHibrida()?.escuchar('cambio', () => this.colocar()) ?? null;
    this._alCambiarDeTamano = () => this.colocar();
    window.addEventListener('resize', this._alCambiarDeTamano);
    this._alTocar = (e) => {
      this.el.classList.toggle('esta-tocando', e.type === 'pointerdown' && !e.target?.closest?.('.tutorial-tarjeta'));
    };
    for (const que of TOQUES) window.addEventListener(que, this._alTocar, { capture: true, passive: true });
  }

  /**
   * @param {object|null} que
   * @param {string} que.panel o el teclado doble (tutoriales/aparte.js)
   * @param {HTMLElement} [que.el] un mando
   * @param {string} [que.clave] su clave (sala/mandos.js), para saber lo que sobresale
   * @param {{x,y,w,h}} [que.celda] un pin, en px del panel
   * @param {{x,y,w,h}} [que.zona] un aparato, un panel entero o unas teclas, en px del panel
   * @param {() => HTMLElement|null} [que.fuera] un botón del programa: va en la ventana, no en un panel, y puede cambiar
   * @param {string} [que.fila] rótulo de su fila, y `columna`, de su columna
   */
  senalar(que) {
    this._que = que;
    this._zona = null;
    this._vista = null;
    this.el.classList.toggle('es-pin', !!que?.celda);
    this.el.classList.toggle('es-zona', !!que?.zona);
    this.el.classList.toggle('es-fuera', !!que?.fuera);
    this._rotuloFila.textContent = que?.fila ?? '';
    this._rotuloColumna.textContent = que?.columna ?? '';
    this.colocar();
    this.seguir();
  }

  /** El panel en el que está lo señalado. */
  get panel() { return this._que?.panel ?? null; }

  /** ¿Es un botón del programa? */
  get fuera() { return !!this._que?.fuera; }

  /** ¿Se mueve sin que el lienzo avise? */
  get _aSuAire() { return !!this._que && (!hibridaActiva() || !!this._que.fuera || suelto(this._que.panel)); }

  /** @param {'pide'|'hecho'} estado */
  poner(estado) {
    this.el.classList.toggle('esta-hecho', estado === 'hecho');
  }

  /** Lo libre de la ventana, para que los rótulos no caigan debajo de la tarjeta. */
  libre(caja) {
    this._libre = caja;
    this.colocar();
  }

  /** Lo que se señala, en px del panel. @returns {{x,y,w,h}|null} */
  zona() {
    if (!this._que || this._que.fuera) return null;
    this._zona ??= this._que.celda ?? this._que.zona ?? cajaEnPanel(document.getElementById(this._que.panel), this._que.el);
    return this._zona;
  }

  quitar() {
    cancelAnimationFrame(this._raf);
    this._dejar?.();
    window.removeEventListener('resize', this._alCambiarDeTamano);
    for (const que of TOQUES) window.removeEventListener(que, this._alTocar, { capture: true });
    this.el.remove();
  }

  /**
   * El lienzo avisa en el mismo fotograma en que se mueve, pero no se depende de él: puede perderse (la tarjeta de una tablet se lo
   * quita a la página) o callarse, y el aro se quedaría donde estaba. En cada fotograma se mira si la vista es la de la última vez,
   * sin medir nada; y al pararse, se vuelve a medir dónde está el mando.
   */
  seguir() {
    cancelAnimationFrame(this._raf);
    if (!this._que) return;
    const mirar = (ahora) => {
      if (!this._que) return;
      const firma = this._firma();
      if (firma !== this._vista) {
        this._vista = firma;
        this._parada = ahora;
        this.colocar();
      } else if (this._aSuAire) {
        this.colocar();
      } else if (this._parada && ahora - this._parada > REPOSO_MS) {
        this._parada = 0;
        this._zona = null;
        this.colocar();
      }
      this._raf = requestAnimationFrame(mirar);
    };
    this._raf = requestAnimationFrame(mirar);
  }

  /** De lo que depende dónde se ve algo de un panel. */
  _firma() {
    const { scale, offsetX, offsetY } = window.__synthViewTransform ?? {};
    return `${scale} ${offsetX} ${offsetY} ${getAplanado()} ${hibridaActiva()} ${window.innerWidth}x${window.innerHeight}`;
  }

  colocar() {
    if (this._que?.fuera) {
      const c = this._que.fuera()?.getBoundingClientRect();
      this.el.hidden = !c;
      this.caja = null;
      if (c) this._rodear({ x: c.x, y: c.y, w: c.width, h: c.height });
      return;
    }
    const zona = this.zona();
    const p = zona && proyeccionDe(this._que.panel, sobresale(this._que.clave));
    this.el.hidden = !p;
    if (!p) { this.caja = null; return; }
    this.caja = cajaDe(p.objeto(zona));
    this._rodear(this.caja);
    if (this._que.celda) this._cruz(p, zona);
  }

  /** El aro y sus ondas alrededor de una caja de la ventana. */
  _rodear(caja) {
    const [w, h] = [caja.w, caja.h].map(v => Math.max(MINIMO, v + 2 * AIRE));
    const [x, y] = [caja.x + caja.w / 2 - w / 2, caja.y + caja.h / 2 - h / 2];
    const { style } = this._aro;
    style.width = `${w.toFixed(1)}px`;
    style.height = `${h.toFixed(1)}px`;
    const redondo = esRedondo(w, h, !!this._que.zona);
    style.borderRadius = redondo ? '50%' : `${RADIO}px`;
    style.transform = `translate(${x.toFixed(2)}px, ${y.toFixed(2)}px)`;
    this._ondear(x, y, w, h, redondo);
  }

  /**
   * Las ondas miden lo que al acabar y nacen encogidas hasta el aro: así se ven nítidas, y la de un mando
   * alargado se aleja lo mismo por los cuatro lados.
   */
  _ondear(x, y, w, h, redondo) {
    const lejos = alcanceDe(window.innerWidth, window.innerHeight);
    const [ancho, alto] = [w + 2 * lejos, h + 2 * lejos];
    const { style } = this._ondas;
    style.width = `${ancho.toFixed(1)}px`;
    style.height = `${alto.toFixed(1)}px`;
    style.transform = `translate(${(x - lejos).toFixed(2)}px, ${(y - lejos).toFixed(2)}px)`;
    style.setProperty('--radio', redondo ? '50%' : `${RADIO + lejos / 2}px`);
    style.setProperty('--nace', `${(w / ancho).toFixed(3)}, ${(h / alto).toFixed(3)}`);
  }

  /** La fila, desde el borde del panel hasta el pin, y la columna, desde arriba. */
  _cruz(p, z) {
    const fila = p.de({ x: 0, y: z.y, w: z.x, h: z.h });
    const columna = p.de({ x: z.x, y: 0, w: z.w, h: z.y });
    estirar(this._fila, fila);
    estirar(this._columna, columna);
    // Los rótulos hacen falta si la cabecera no está a la vista o es tan pequeña que no se lee
    const libre = this._libre ?? { x: 0, y: 0, w: window.innerWidth, h: window.innerHeight };
    const cabecera = p.de({ x: 0, y: 0, w: CABECERAS.esquina.w, h: CABECERAS.esquina.h });
    const pequeña = p.escala < LEGIBLE;
    const lejos = p.escala < DE_LEJOS;
    const M = 6;
    const izquierda = Math.max(fila[0].x, libre.x + M);
    const arriba = Math.max(columna[0].y, libre.y + M);
    this._rotulo(this._rotuloFila, !lejos && (pequeña || cabecera[2].x < libre.x + M), izquierda, fila[0].y - 4, 'translateY(-100%)');
    this._rotulo(this._rotuloColumna, !lejos && (pequeña || cabecera[2].y < libre.y + M), columna[1].x + 4, arriba, '');
  }

  _rotulo(el, si, x, y, suyo) {
    el.hidden = !si;
    if (si) el.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) ${suyo}`;
  }
}
