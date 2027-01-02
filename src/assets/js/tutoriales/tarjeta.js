/**
 * La tarjeta de un tutorial: qué hacer y, al lograrlo, qué ha pasado; por dónde se va, los pasos hechos (al
 * pulsar uno, lo que se aprendió en él) y los que quedan. Solo pinta lo que le dan (`pintar`) y avisa de
 * los botones.
 *
 * La portada va en el centro. Durante los pasos, a la izquierda de la ventana o, con ella de pie, abajo; la
 * vista se lleva a lo que queda libre (navigation/detalle.js). Donde no hay alto para todo (`CORTA`), la
 * lista de pasos está plegada y, al abrirla, se pone en el sitio del texto.
 *
 * @module tutoriales/tarjeta
 */

/** La misma condición que en main.css. */
const CORTA = '(max-height: 480px) and (orientation: landscape), (orientation: portrait)';

import { dibujar } from './dibujos.js';

const SOLTAR = ['pointerup', 'pointercancel'];

export function crear(etiqueta, clase, texto = '') {
  const el = document.createElement(etiqueta);
  el.className = clase.split(' ').map(c => (c.startsWith('es') ? c : `tutorial-tarjeta__${c}`)).join(' ');
  if (texto) el.textContent = texto;
  return el;
}

/** El body lleva `con-tutorial` mientras haya una tarjeta o el menú: para la hoja de estilos, que así no usa :has(). */
export const marcarTutorial = () => document.body.classList.toggle('con-tutorial', !!document.querySelector('.tutorial-tarjeta'));

export function boton(texto, clase, alPulsar) {
  const b = crear('button', 'boton', texto);
  if (clase) b.classList.add(clase);
  b.type = 'button';
  b.addEventListener('click', alPulsar);
  return b;
}

/** Páginas de fuera: en otra pestaña o, en el escritorio, en el navegador del sistema (electron/main.cjs). */
function enlacesFuera({ texto, enlaces }) {
  const el = crear('p', 'texto texto--enlaces', texto);
  for (const { texto: que, url } of enlaces) {
    el.append(' ', Object.assign(crear('a', 'enlace', que), { href: url, target: '_blank', rel: 'noopener noreferrer' }));
  }
  return el;
}

export class Tarjeta {
  /** @param {{tarjeta:string, verPasos:string}} textos */
  constructor(textos) {
    const el = this.el = document.createElement('section');
    el.className = 'tutorial-tarjeta';
    el.setAttribute('role', 'region');
    el.setAttribute('aria-label', textos.tarjeta);
    el.dataset.preventPan = 'true';

    this._cabecera = crear('header', 'cabecera');
    this._ante = crear('span', 'ante');
    this._nombre = crear('span', 'nombre');
    this._salir = crear('span', 'salida');
    this._avance = crear('span', 'avance');
    this._avance.setAttribute('aria-hidden', 'true');
    this._paso = crear('button', 'paso');
    this._paso.type = 'button';
    this._paso.title = textos.verPasos;
    this._paso.addEventListener('click', () => this._plegar(!this._abierta));
    this._quedan = crear('span', 'quedan');
    this._cabecera.append(this._ante, this._nombre, this._salir, this._avance, this._paso, this._quedan);

    this._medio = crear('div', 'medio');
    this._antes = crear('ol', 'pasos');
    this._cuerpo = crear('div', 'cuerpo');
    this._cuerpo.setAttribute('aria-live', 'polite');
    this._rotulo = crear('p', 'rotulo');
    this._despues = crear('ol', 'pasos');
    const luego = crear('div', 'luego');
    luego.append(this._rotulo, this._despues);
    this._medio.append(this._antes, this._cuerpo, luego);

    this._pie = crear('footer', 'pie');
    this._fila = crear('div', 'fila');
    this._menores = crear('div', 'fila fila--menor');
    this._pie.append(this._fila, this._menores);

    el.append(this._cabecera, this._medio, this._pie);
    this._pintado = null;
    /** El paso hecho que se está releyendo. */
    this._releido = null;
    this._corta = window.matchMedia?.(CORTA) ?? null;
    this._alCambiar = () => this._plegar(!this._corta?.matches);
    this._corta?.addEventListener('change', this._alCambiar);
    this._alCambiar();
    // Con un botón apretado no se repinta: cambiaría por otro y el clic se perdería. En captura y en la
    // ventana: antes que quien repinta al pasar del dedo al ratón (index.js)
    this._apretada = false;
    this._pendiente = null;
    this._alApretar = (e) => { this._apretada = el.contains(e.target); };
    // El clic llega después de soltar
    this._alSoltar = () => setTimeout(() => {
      this._apretada = false;
      const que = this._pendiente;
      this._pendiente = null;
      if (que) this.pintar(que);
    });
    window.addEventListener('pointerdown', this._alApretar, { capture: true, passive: true });
    for (const q of SOLTAR) window.addEventListener(q, this._alSoltar, { capture: true, passive: true });
    document.body.append(el);
    marcarTutorial();
  }

  /** Enseña la lista de pasos, o solo el de ahora. */
  _plegar(abierta) {
    this._abierta = abierta;
    this.el.classList.toggle('ve-pasos', abierta);
    this._paso.setAttribute('aria-expanded', String(abierta));
  }

  /**
   * @param {object} que
   * @param {boolean} [que.portada] en el centro
   * @param {boolean} [que.fin]
   * @param {boolean} [que.lectura] solo se lee: en el móvil puede tapar más
   * @param {string} que.ante lo pequeño, encima del nombre
   * @param {string} que.nombre el del tutorial
   * @param {string} [que.paso] «Paso 2 de 5»
   * @param {number} [que.n] su número
   * @param {string} [que.quedan]
   * @param {{hechos:number, de:number, ahora:number|null}} que.avance
   * @param {{id:string, titulo:string, texto:string, roto?:boolean}[]} que.antes los pasos hechos
   * @param {{titulo:string}[]} que.despues los que quedan, y `rotulo`, lo que va encima
   * @param {string} [que.titulo]
   * @param {boolean} [que.hecho] en verde
   * @param {{texto?:string, clase?:string, boton?:{texto:string, hacer:Function}, dibujo?:object, pie?:string, enlaces?:{texto:string, url:string}[]}[]} que.parrafos
   *   un párrafo; con `dibujo` (tutoriales/dibujos.js), un dibujo con su pie, y con `enlaces`, páginas de fuera
   * @param {{texto:string, hacer:Function, principal?:boolean, menor?:boolean, apagado?:boolean}[]} que.botones
   * @param {{texto:string, hacer:Function}} [que.salir]
   */
  pintar(que) {
    if (this._apretada) {
      this._pendiente = que;
      return;
    }
    // Si se cuenta lo mismo no se rehace: el foco del teclado y un botón a medio pulsar se perderían
    const clave = JSON.stringify(que);
    if (clave === this._pintado) return;
    this._pintado = clave;
    const enfocado = this.el.contains(document.activeElement) ? document.activeElement.textContent : null;
    const { classList } = this.el;
    classList.toggle('es-portada', !!que.portada);
    classList.toggle('es-fin', !!que.fin);
    classList.toggle('es-lectura', !!que.lectura);
    classList.toggle('esta-hecho', !!que.hecho);

    // Paso nuevo: con poco sitio, a la vista lo que hay que hacer y no la lista
    const donde = [que.paso, que.titulo].join();
    if (donde !== this._donde) {
      this._donde = donde;
      this._releido = null;
      if (this._corta?.matches) this._plegar(false);
    }

    this._ante.textContent = que.ante;
    this._nombre.textContent = que.nombre;
    this._paso.textContent = que.paso ?? '';
    this._paso.hidden = !que.paso;
    this._quedan.textContent = que.quedan ?? '';
    this._salir.replaceChildren(...(que.salir ? [boton(que.salir.texto, 'tutorial-tarjeta__boton--salir', que.salir.hacer)] : []));
    const { hechos, de, ahora } = que.avance;
    this._avance.replaceChildren(...Array.from({ length: de }, (_, i) =>
      crear('i', `tramo${i < hechos ? ' esta-hecho' : i === ahora ? ' es-ahora' : ''}`)));

    this._antes.replaceChildren(...que.antes.map((p, i) => this._pasoHecho(p, i + 1)));
    this._rotulo.textContent = que.rotulo ?? '';
    this._rotulo.hidden = !que.rotulo;
    const primero = de - que.despues.length + 1;
    this._despues.replaceChildren(...que.despues.map((p, i) => {
      const li = crear('li', 'punto');
      li.append(crear('span', 'numero', String(primero + i)), crear('span', 'que', p.titulo));
      return li;
    }));

    const cuerpo = que.parrafos.map((p) => {
      if (p.dibujo) {
        const figura = crear('figure', 'dibujo');
        figura.innerHTML = dibujar(p.dibujo);
        figura.append(crear('figcaption', 'pie-de-dibujo', p.pie));
        return figura;
      }
      if (p.enlaces) return enlacesFuera(p);
      const el = crear('p', `texto${p.clase ? ` texto--${p.clase}` : ''}`, p.texto);
      if (p.boton) el.append(' ', boton(p.boton.texto, 'tutorial-tarjeta__boton--enlace', p.boton.hacer));
      return el;
    });
    if (que.titulo) {
      const titulo = crear('h2', 'titulo', que.titulo);
      // El número lo pinta el CSS: quien oye la página ya lo tiene en «Paso 2 de 5»
      if (que.n) titulo.dataset.n = que.hecho ? '✓' : que.n;
      cuerpo.unshift(titulo);
    }
    this._cuerpo.replaceChildren(...cuerpo);

    const poner = (fila, botones) => fila.replaceChildren(...botones.map((b) => {
      const el = boton(b.texto, b.principal ? 'tutorial-tarjeta__boton--principal' : '', b.hacer);
      el.disabled = !!b.apagado;
      return el;
    }));
    poner(this._fila, que.botones.filter(b => !b.menor));
    poner(this._menores, que.botones.filter(b => b.menor));
    if (enfocado) [...this.el.querySelectorAll('button:not(:disabled)')].find(b => b.textContent === enfocado)?.focus({ preventScroll: true });
    this._aLaVista();
  }

  /** Un paso hecho: al pulsarlo se vuelve a leer lo que se aprendió en él. */
  _pasoHecho({ id, titulo, texto, roto }, n) {
    const li = crear('li', `punto ${roto ? 'esta-roto' : 'esta-hecho'}`);
    const b = crear('button', 'releer');
    b.type = 'button';
    b.append(crear('span', 'numero', roto ? '!' : '✓'), crear('span', 'que', titulo));
    b.setAttribute('aria-label', `${n}. ${titulo}`);
    const p = crear('p', 'aprendido', texto);
    li.append(b, p);
    li.dataset.paso = id;
    const abrir = () => {
      for (const otro of this._antes.children) {
        const abierto = otro.dataset.paso === this._releido;
        otro.lastChild.hidden = !abierto;
        otro.firstChild.setAttribute('aria-expanded', String(abierto));
      }
    };
    p.hidden = this._releido !== id;
    b.setAttribute('aria-expanded', String(!p.hidden));
    b.addEventListener('click', () => {
      this._releido = this._releido === id ? null : id;
      abrir();
    });
    return li;
  }

  /** Si no cabe todo, que se vea el paso de ahora desde su título. */
  _aLaVista() {
    const { _medio: m, _cuerpo: c } = this;
    if (m.scrollHeight <= m.clientHeight) return;
    const arriba = c.offsetTop - m.offsetTop;
    if (arriba + c.offsetHeight > m.clientHeight) m.scrollTop = arriba;
    else m.scrollTop = 0;
  }

  /** Lo que queda libre de la ventana con la tarjeta puesta. Sin contar la animación con la que entra. */
  libre() {
    const [w, h] = [window.innerWidth, window.innerHeight];
    const { offsetLeft, offsetTop, offsetWidth } = this.el;
    if (h > w) return { x: 0, y: 0, w, h: Math.max(80, offsetTop) };
    const x = offsetLeft + offsetWidth;
    return { x, y: 0, w: w - x, h };
  }

  quitar() {
    this._pendiente = null;
    window.removeEventListener('pointerdown', this._alApretar, { capture: true });
    for (const q of SOLTAR) window.removeEventListener(q, this._alSoltar, { capture: true });
    this._corta?.removeEventListener('change', this._alCambiar);
    this.el.remove();
    marcarTutorial();
  }
}
