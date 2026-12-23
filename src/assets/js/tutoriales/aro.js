/**
 * El aro de luz sobre lo que hay que tocar y, si es un pin, su fila y su columna, con un rótulo cada una
 * por si las cabeceras de la matriz no se ven.
 *
 * Va encima de todo el Synthi, sin estorbar al ratón ni al dedo. En la vista del mueble se coloca con la
 * cuenta del lienzo (tutoriales/sitio.js), en el mismo fotograma en que se pinta; en una ventana flotante
 * o en la vista plana, por la caja del panel. Solo se mueve con transform y el latido es solo de opacidad:
 * lo hace la tarjeta gráfica.
 *
 * @module tutoriales/aro
 */

import { hibridaActiva, getVistaHibrida } from '../ui/vistaHibrida.js';
import { isPipped } from '../ui/pipManager.js';
import { geometriaVista, getAplanado, isVistaMueble } from '../utils/muebleState.js';
import { geometriaCabeceras } from '../ui/cabecerasMatriz.js';
import { PERFILES_MANDOS } from '../utils/perfilesMandos.js';
import { LADO, cajaDe, cajaEnPanel, conSuRelieve, esquinasEnElLienzo } from './sitio.js';

/** Lo menos que mide el aro, y lo que se separa de lo que señala (px). */
const MINIMO = 26;
const AIRE = 5;
/** El lado de las tiras de luz antes de estirarlas. */
const TIRA = 100;
/** Por debajo de esta escala del panel, los números de las cabeceras no se leen. */
const LEGIBLE = 0.75;

const alturaDe = (perfil) => PERFILES_MANDOS[perfil].at(-1).h;
/** Lo que sobresale cada clase de mando del panel 7 (px del panel). */
const ALTO = { level: alturaDe('asa'), power: alturaDe('interruptor'), filter: alturaDe('perilla'), pan: alturaDe('perilla') };

const CABECERAS = geometriaCabeceras();

function crear(clase, padre) {
  const el = document.createElement('div');
  el.className = clase;
  padre.append(el);
  return el;
}

/** Lleva un cuadrado de lado TIRA a las esquinas dadas (una tira es tan fina que basta un paralelogramo). */
function estirar(el, [a, b, , d]) {
  const m = [b.x - a.x, b.y - a.y, d.x - a.x, d.y - a.y].map(v => v / TIRA);
  el.style.transform = `matrix(${[...m, a.x, a.y].map(v => v.toFixed(5)).join(',')})`;
}

export class Aro {
  constructor() {
    this.el = document.createElement('div');
    this.el.className = 'tutorial-luz';
    this.el.setAttribute('aria-hidden', 'true');
    this._fila = crear('tutorial-luz__tira', this.el);
    this._columna = crear('tutorial-luz__tira', this.el);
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
  }

  /**
   * @param {object|null} que
   * @param {string} que.panel
   * @param {HTMLElement} [que.el] un mando
   * @param {string} [que.clave] su clave (sala/mandos.js), para saber lo que sobresale
   * @param {{x,y,w,h}} [que.celda] un pin, en px del panel
   * @param {string} [que.fila] rótulo de su fila, y `columna`, de su columna
   */
  senalar(que) {
    this._que = que;
    this._zona = null;
    this.el.classList.toggle('es-pin', !!que?.celda);
    this._rotuloFila.textContent = que?.fila ?? '';
    this._rotuloColumna.textContent = que?.columna ?? '';
    this.colocar();
    this.seguir();
  }

  /** El panel en el que está lo señalado. */
  get panel() { return this._que?.panel ?? null; }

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
    if (!this._que) return null;
    this._zona ??= this._que.celda ?? cajaEnPanel(document.getElementById(this._que.panel), this._que.el);
    return this._zona;
  }

  quitar() {
    cancelAnimationFrame(this._raf);
    this._dejar?.();
    window.removeEventListener('resize', this._alCambiarDeTamano);
    this.el.remove();
  }

  /** Fuera del lienzo nadie avisa de que algo se mueve: hay que mirar en cada fotograma. */
  seguir() {
    cancelAnimationFrame(this._raf);
    const mirar = () => {
      if (!this._que) return;
      if (!hibridaActiva() || isPipped(this._que.panel)) this.colocar();
      this._raf = requestAnimationFrame(mirar);
    };
    if (this._que && (!hibridaActiva() || isPipped(this._que.panel))) this._raf = requestAnimationFrame(mirar);
  }

  /** Cómo pasar de px del panel a esquinas en la ventana, según dónde esté el panel. */
  _proyeccion() {
    const { panel, clave } = this._que;
    if (isVistaMueble() && !isPipped(panel)) {
      const t = window.__synthViewTransform;
      if (!t) return null;
      const vista = { s: t.scale, x: t.offsetX, y: t.offsetY };
      const { g } = geometriaVista();
      const alto = hibridaActiva() ? ALTO[clave?.split('/').at(-1)] ?? 0 : 0;
      return {
        escala: g.huecos[panel].ancho * vista.s / LADO,
        de: (caja) => esquinasEnElLienzo(g, panel, caja, vista),
        objeto: (caja) => conSuRelieve(g, panel, caja, vista, { alto, aplanado: getAplanado() })
      };
    }
    const r = document.getElementById(panel).getBoundingClientRect();
    if (!(r.width > 0)) return null;
    const k = r.width / LADO;
    const de = (c) => [[c.x, c.y], [c.x + c.w, c.y], [c.x + c.w, c.y + c.h], [c.x, c.y + c.h]]
      .map(([x, y]) => ({ x: r.left + x * k, y: r.top + y * k }));
    return { escala: k, de, objeto: de };
  }

  colocar() {
    const zona = this.zona();
    const p = zona && this._proyeccion();
    this.el.hidden = !p;
    if (!p) { this.caja = null; return; }
    const caja = this.caja = cajaDe(p.objeto(zona));
    const [w, h] = [caja.w, caja.h].map(v => Math.max(MINIMO, v + 2 * AIRE));
    const [x, y] = [caja.x + caja.w / 2 - w / 2, caja.y + caja.h / 2 - h / 2];
    const { style } = this._aro;
    style.width = `${w.toFixed(1)}px`;
    style.height = `${h.toFixed(1)}px`;
    style.borderRadius = Math.abs(w - h) < 0.25 * Math.max(w, h) ? '50%' : '10px';
    style.transform = `translate(${x.toFixed(2)}px, ${y.toFixed(2)}px)`;
    if (this._que.celda) this._cruz(p, zona);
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
    const M = 6;
    const izquierda = Math.max(fila[0].x, libre.x + M);
    const arriba = Math.max(columna[0].y, libre.y + M);
    this._rotulo(this._rotuloFila, pequeña || cabecera[2].x < libre.x + M, izquierda, fila[0].y - 4, 'translateY(-100%)');
    this._rotulo(this._rotuloColumna, pequeña || cabecera[2].y < libre.y + M, columna[1].x + 4, arriba, '');
  }

  _rotulo(el, si, x, y, suyo) {
    el.hidden = !si;
    if (si) el.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) ${suyo}`;
  }
}
