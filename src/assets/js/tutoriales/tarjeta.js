/**
 * La tarjeta de un tutorial: qué hacer y, al lograrlo, qué ha pasado. Solo pinta lo que le dan (`pintar`)
 * y avisa de los botones.
 *
 * Va a la izquierda de la ventana o, con ella de pie, abajo; la vista se lleva a lo que queda libre
 * (navigation/detalle.js).
 *
 * @module tutoriales/tarjeta
 */

function boton(texto, clase, alPulsar) {
  const b = document.createElement('button');
  b.type = 'button';
  b.className = `tutorial-tarjeta__boton ${clase}`;
  b.textContent = texto;
  b.addEventListener('click', alPulsar);
  return b;
}

export class Tarjeta {
  /** @param {string} nombre para los lectores de pantalla */
  constructor(nombre) {
    const el = document.createElement('section');
    el.className = 'tutorial-tarjeta';
    el.setAttribute('role', 'region');
    el.setAttribute('aria-label', nombre);
    el.dataset.preventPan = 'true';
    el.innerHTML = `<header class="tutorial-tarjeta__cabecera"><span class="tutorial-tarjeta__paso"></span></header>
      <div class="tutorial-tarjeta__cuerpo" aria-live="polite"></div>
      <footer class="tutorial-tarjeta__pie"><div class="tutorial-tarjeta__fila"></div><div class="tutorial-tarjeta__fila tutorial-tarjeta__fila--menor"></div></footer>`;
    this.el = el;
    this._cabecera = el.querySelector('header');
    this._paso = el.querySelector('.tutorial-tarjeta__paso');
    this._cuerpo = el.querySelector('.tutorial-tarjeta__cuerpo');
    [this._fila, this._menores] = el.querySelectorAll('.tutorial-tarjeta__fila');
    this._pintado = null;
    document.body.append(el);
  }

  /**
   * @param {object} que
   * @param {string} que.paso «Paso 2 de 5»
   * @param {string} que.titulo
   * @param {boolean} [que.hecho] en verde
   * @param {{texto:string, clase?:string, boton?:{texto:string, hacer:Function}}[]} que.parrafos
   * @param {{texto:string, hacer:Function, principal?:boolean, menor?:boolean, apagado?:boolean}[]} que.botones
   * @param {{texto:string, hacer:Function}} [que.salir]
   */
  pintar(que) {
    // Si se cuenta lo mismo no se rehace: el foco del teclado y un botón a medio pulsar se perderían
    const clave = JSON.stringify(que);
    if (clave === this._pintado) return;
    this._pintado = clave;
    const enfocado = this.el.contains(document.activeElement) ? document.activeElement.textContent : null;

    this.el.classList.toggle('esta-hecho', !!que.hecho);
    this._paso.textContent = que.paso ?? '';
    this._cabecera.querySelector('button')?.remove();
    if (que.salir) this._cabecera.append(boton(que.salir.texto, 'tutorial-tarjeta__boton--salir', que.salir.hacer));

    const titulo = document.createElement('h2');
    titulo.className = 'tutorial-tarjeta__titulo';
    titulo.textContent = que.titulo;
    this._cuerpo.replaceChildren(titulo, ...que.parrafos.map((p) => {
      const el = document.createElement('p');
      el.className = `tutorial-tarjeta__texto ${p.clase ? `tutorial-tarjeta__texto--${p.clase}` : ''}`;
      el.textContent = p.texto;
      if (p.boton) el.append(' ', boton(p.boton.texto, 'tutorial-tarjeta__boton--enlace', p.boton.hacer));
      return el;
    }));
    this._cuerpo.scrollTop = 0;

    const poner = (fila, botones) => fila.replaceChildren(...botones.map((b) => {
      const el = boton(b.texto, b.principal ? 'tutorial-tarjeta__boton--principal' : '', b.hacer);
      el.disabled = !!b.apagado;
      return el;
    }));
    poner(this._fila, que.botones.filter(b => !b.menor));
    poner(this._menores, que.botones.filter(b => b.menor));
    if (enfocado) [...this.el.querySelectorAll('button:not(:disabled)')].find(b => b.textContent === enfocado)?.focus({ preventScroll: true });
  }

  /** Lo que queda libre de la ventana con la tarjeta puesta. */
  libre() {
    const [w, h] = [window.innerWidth, window.innerHeight];
    const r = this.el.getBoundingClientRect();
    if (h > w) return { x: 0, y: 0, w, h: Math.max(80, r.top) };
    return { x: r.right, y: 0, w: w - r.right, h };
  }

  quitar() {
    this.el.remove();
  }
}
