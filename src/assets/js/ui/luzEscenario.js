/**
 * La luz de lo que se toca, para que se vea de lejos.
 *
 * El brillo de siempre (ui/glowManager.js) es una sombra del mando, en px de su panel: con el Synthi entero en una pantalla
 * grande mide tres o cuatro px, y en la vista general los paneles van en un lienzo, que ni lo enseña. Aquí cada mando que
 * cambia lleva una luz encima, colocada con la cuenta del lienzo (ui/proyeccionPanel.js) y con un tamaño mínimo que es una
 * parte del alto de la ventana. Sigue encendida mientras el mando se mueve, y se apaga despacio.
 *
 * Un pin que se pone es un fogonazo que se abre; uno que se quita, un aro que se cierra. Ninguna tapa el mando: la luz va
 * alrededor. Si cambia medio Synthi a la vez (un patch), no se enciende nada.
 *
 * Lo que late y lo que se apaga es opacidad y escala: no se vuelve a pintar nada, y sin luces no queda nada en marcha.
 *
 * @module ui/luzEscenario
 */

import { alBrillar, getLuz } from './glowManager.js';
import { hibridaActiva, getVistaHibrida } from './vistaHibrida.js';
import { proyeccionDe } from './proyeccionPanel.js';
import { cajaDe, cajaEnPanel } from '../tutoriales/sitio.js';
import { suelto } from '../tutoriales/aparte.js';

/**
 * Los mandos que pueden ir encendidos a la vez: más de los que se mueven juntos en la demo más cargada. El que llega con todo
 * ocupado no echa a nadie, que se quitarían el sitio unos a otros varias veces por segundo: espera a que una se apague sola.
 */
export const TOPE = 24;
/** Y los pines, aparte, que son un momento: con más, el más viejo se va, deprisa pero sin saltar. */
export const TOPE_PINES = 12;
const PRISA_MS = 250;
/** Si en un fotograma se ponen a cambiar más que estos, no es alguien tocando: es un patch que se pone. */
export const BULTO = 12;
/** Y lo que llega pegado detrás es del mismo (ms). */
export const TRAS_BULTO_MS = 400;
/** Lo que sigue encendida del todo después del último cambio (ms). Más que lo que va de un destello al siguiente (sala/puenteSynthi.js). */
export const QUIETA_MS = 600;
/** Lo que tarda en encenderse, para que la que vuelve a medio apagar suba y no salte (ms) */
export const SUBE_MS = 100;
/** Con los cambios seguidos de un mando, cada cuánto se vuelve a empezar la cuenta (ms) */
export const REPASO_MS = 100;
/** Lo que asoma por lo menos alrededor del mando, px de la ventana, y el lado más corto de una luz en una ventana pequeña. */
const ASOMA = 8;
const LADO_MIN = 26;

/**
 * La luz de un mando: su caja, y cuánto sale de ella.
 * @param {{x:number, y:number, w:number, h:number}} caja la del mando, px de la ventana
 * @param {number} lado lo menos que ha de medir lo encendido, por su lado corto
 */
export function medidasDeLaLuz({ x, y, w, h }, lado) {
  const sale = Math.max(ASOMA, (lado - Math.min(w, h)) / 2);
  return { x, y, w, h, sale, radio: Math.min(w, h) / 2 };
}

/** ¿Se ve ya de sobra el brillo del propio mando? De cerca, sí: entonces la luz no hace falta. */
export const yaSeVe = ({ w, h }, escala, { propio }, lado) => Math.min(w, h) + 2 * propio * escala >= lado;

/**
 * Por dónde sigue la luz de un mando que se ha vuelto a mover.
 * @param {number} t por dónde va (ms) @param {number} dura lo que tarda en apagarse (ms)
 * @returns {number|null} null, si acaba de empezar y no hace falta tocarla
 */
export function porDondeSigue(t, dura) {
  if (t < SUBE_MS + REPASO_MS) return null;
  const apagada = Math.max(0, t - SUBE_MS - QUIETA_MS) / dura;
  return SUBE_MS * (1 - Math.min(1, apagada));
}

/** La curva de cada pieza de luz. Encendida del todo va de `sube` a `baja`, en partes de lo que dura. */
const CURVAS = {
  foco: (sube, baja) => [{ opacity: 0 }, { opacity: 1, offset: sube }, { opacity: 1, offset: baja }, { opacity: 0 }],
  onda: () => [{ opacity: 1, transform: 'scale(0.3)' }, { opacity: 0.9, transform: 'scale(1)', offset: 0.5 }, { opacity: 0, transform: 'scale(1.5)' }],
  aro: () => [{ opacity: 1, transform: 'scale(1.7)' }, { opacity: 1, transform: 'scale(1)', offset: 0.65 }, { opacity: 0, transform: 'scale(0.35)' }]
};
const PIEZAS = { mueve: ['foco'], pone: ['foco', 'onda'], quita: ['aro'] };
/** La onda del pin se abre deprisa; lo demás dura lo que la luz. */
const ONDA_MS = 900;

export class LuzEscenario {
  /** @param {{ doc?: Document, proyectar?: Function, medir?: Function, pedir?: Function, reloj?: Function }} [deps] para los tests */
  constructor({ doc = document, proyectar = proyeccionDe, medir = cajaEnPanel, pedir = (f) => requestAnimationFrame(f), reloj = () => performance.now() } = {}) {
    Object.assign(this, { _doc: doc, _proyectar: proyectar, _medir: medir, _pedir: pedir, _reloj: reloj });
    /** Lo que ha cambiado desde el último fotograma: mando → qué ha hecho */
    this._pedidas = new Map();
    /** Las que hay, por orden de llegada. @type {Map<Element, object>} */
    this._luces = new Map();
    /** Cuándo cambió cada mando por última vez. @type {WeakMap<Element, number>} */
    this._movido = new WeakMap();
    /** Dónde está cada mando en su panel, que no cambia. @type {WeakMap<Element, object>} */
    this._zonas = new WeakMap();
    this._bulto = -Infinity;
    this._capa = null;
  }

  /** @param {Element} el @param {'mueve'|'pone'|'quita'} que */
  encender(el, que = 'mueve') {
    if (!getLuz() || this._doc.hidden) return;
    this._pedidas.set(el, que);
    if (this._pedidas.size === 1) this._pedir(() => this._pintar());
  }

  get encendidas() { return this._luces.size; }

  _pintar() {
    const pedidas = [...this._pedidas];
    this._pedidas.clear();
    const luz = getLuz();
    if (!luz) return;
    const ahora = this._reloj();
    const nuevas = [];
    let deGolpe = 0;
    for (const [el, que] of pedidas) {
      const mueve = que === 'mueve';
      // El que ya se venía moviendo y espera sitio no es un patch que se pone
      if (!mueve || !(ahora - this._movido.get(el) <= QUIETA_MS)) deGolpe++;
      this._movido.set(el, ahora);
      const ya = this._luces.get(el);
      if (ya && mueve) this._reavivar(ya);
      else nuevas.push([el, que]);
    }
    if (deGolpe > BULTO) this._bulto = ahora;
    if (ahora - this._bulto < TRAS_BULTO_MS) return;
    for (const [el, que] of nuevas) this._poner(el, que, luz);
  }

  _reavivar({ animaciones, luz }) {
    for (const a of animaciones) {
      const t = porDondeSigue(a.currentTime, luz.dura);
      if (t !== null) a.currentTime = t;
    }
  }

  /** ¿Cabe otra? Los mandos esperan; los pines hacen sitio. */
  _hayaSitio(que) {
    const mueve = que === 'mueve';
    const suyas = [...this._luces].filter(([, l]) => (l.que === 'mueve') === mueve && !l.seVa);
    if (mueve) return suyas.length < TOPE;
    if (suyas.length >= TOPE_PINES) this._despedir(...suyas[0]);
    return true;
  }

  _despedir(el, suya) {
    suya.seVa = true;
    const a = suya.raiz.animate?.([{ opacity: 1 }, { opacity: 0 }], { duration: PRISA_MS, fill: 'forwards' });
    if (!a) { this._quitar(el); return; }
    suya.animaciones.push(a);
    a.onfinish = () => { if (this._luces.get(el) === suya) this._quitar(el); };
  }

  _poner(el, que, luz) {
    this._quitar(el);
    const panel = el.closest?.('.panel');
    // El de una ventana flotante ya se ve de cerca
    if (!panel || suelto(panel.id)) return;
    let zona = this._zonas.get(el);
    if (!zona) {
      zona = this._medir(panel, el);
      if (!zona) return;
      this._zonas.set(el, zona);
    }
    const suya = { que, panel, zona, luz, animaciones: [] };
    suya.raiz = this._doc.createElement('div');
    suya.raiz.className = `luz-escenario luz-escenario--${que}`;
    if (!this._colocarUna(suya)) return;
    if (!this._hayaSitio(que)) return;
    this._abrirCapa();
    const dura = SUBE_MS + QUIETA_MS + luz.dura;
    for (const pieza of PIEZAS[que]) {
      const i = this._doc.createElement('i');
      i.className = `luz-escenario__${pieza}`;
      suya.raiz.append(i);
      const a = i.animate?.(CURVAS[pieza](SUBE_MS / dura, (SUBE_MS + QUIETA_MS) / dura), { duration: pieza === 'onda' ? ONDA_MS : dura, easing: 'linear', fill: 'forwards' });
      if (!a) continue;
      suya.animaciones.push(a);
      if (pieza !== 'onda') a.onfinish = () => { if (this._luces.get(el) === suya) this._quitar(el); };
    }
    this._capa.append(suya.raiz);
    this._luces.set(el, suya);
  }

  /** @returns {boolean} si tiene sitio */
  _colocarUna({ raiz, panel, zona, luz }) {
    const p = this._proyectar(panel.id);
    const caja = p && cajaDe(p.objeto(zona));
    const lado = Math.max(LADO_MIN, luz.lado * (this._doc.defaultView?.innerHeight || 0));
    const vivo = !(hibridaActiva() && panel.classList.contains('en-lienzo'));
    const va = !!caja && !(vivo && !luz.siempre && yaSeVe(caja, p.escala, luz, lado));
    raiz.hidden = !va;
    if (!va) return false;
    const m = medidasDeLaLuz(caja, lado);
    const { style } = raiz;
    style.width = `${m.w.toFixed(1)}px`;
    style.height = `${m.h.toFixed(1)}px`;
    style.transform = `translate(${m.x.toFixed(1)}px, ${m.y.toFixed(1)}px)`;
    style.setProperty('--luz-sale', `${m.sale.toFixed(1)}px`);
    style.setProperty('--luz-radio', `${m.radio.toFixed(1)}px`);
    return true;
  }

  _abrirCapa() {
    if (this._capa) return;
    this._capa = this._doc.createElement('div');
    this._capa.className = 'luces-escenario';
    this._capa.setAttribute('aria-hidden', 'true');
    this._doc.body.append(this._capa);
    const colocar = () => { for (const suya of this._luces.values()) this._colocarUna(suya); };
    const dejar = getVistaHibrida()?.escuchar('cambio', colocar);
    const ventana = this._doc.defaultView;
    ventana?.addEventListener('resize', colocar);
    // Fuera del lienzo nadie avisa de que la vista se ha movido
    let sigue = true;
    const mirar = () => { if (!sigue) return; colocar(); this._pedir(mirar); };
    if (!hibridaActiva()) this._pedir(mirar);
    this._dejar = () => { sigue = false; dejar?.(); ventana?.removeEventListener('resize', colocar); };
  }

  _quitar(el) {
    const suya = this._luces.get(el);
    if (!suya) return;
    this._luces.delete(el);
    for (const a of suya.animaciones) { a.onfinish = null; a.cancel(); }
    suya.raiz.remove();
    if (!this._luces.size) this._cerrar();
  }

  _cerrar() {
    this._dejar?.();
    this._capa?.remove();
    this._capa = this._dejar = null;
  }

  apagarTodo() {
    this._pedidas.clear();
    for (const el of [...this._luces.keys()]) this._quitar(el);
  }
}

/** Pone en marcha la luz: se entera de lo que cambia por glowManager. */
export function iniciarLuzEscenario() {
  const luz = new LuzEscenario();
  alBrillar((el, que) => luz.encender(el, que));
  document.addEventListener('synth:settingChanged', (e) => { if (e.detail?.key === 'glowPreset') luz.apagarTodo(); });
  return luz;
}
