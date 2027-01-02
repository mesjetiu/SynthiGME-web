/**
 * El menú de los tutoriales: los cursos y, de cada tutorial, si está hecho, a medias o sin empezar. Con el
 * aspecto de la portada de la tarjeta (main.css). Solo pinta lo que le dan y avisa de los botones.
 *
 * @module tutoriales/menu
 */

import { crear, boton, marcarTutorial } from './tarjeta.js';
import { crearCierre } from '../ui/cierre.js';

const SENAL = { hecho: '✓', medias: '', ahora: '', nuevo: '' };

export class Menu {
  /**
   * @param {{aprender:string, eligeUno:string, borrar:string}} ui
   * @param {object} que
   * @param {{titulo:string, cuantos:string, completo:boolean, tutoriales:{id:string, titulo:string, dato:string,
   *   estado:'nuevo'|'medias'|'ahora'|'hecho', avance:number, hacer:Function}[]}[]} que.cursos
   * @param {Function} que.cerrar
   * @param {string} [que.aviso] lo que hay que saber antes de elegir
   * @param {Function} [que.borrar] si hay algo que olvidar
   */
  constructor(ui, { cursos, cerrar, aviso, borrar }) {
    const el = this.el = document.createElement('section');
    el.className = 'tutorial-tarjeta es-portada es-menu';
    el.setAttribute('role', 'dialog');
    el.setAttribute('aria-label', ui.aprender);
    el.dataset.preventPan = 'true';

    const cabecera = crear('header', 'cabecera');
    cabecera.append(crear('span', 'ante', ui.eligeUno), crear('span', 'nombre', ui.aprender),
      crearCierre('tutorial-tarjeta__cerrar', 'common.close', cerrar));

    const medio = crear('div', 'medio');
    if (aviso) medio.append(crear('p', 'texto texto--aviso', aviso));
    for (const curso of cursos) {
      const titulo = crear('h3', 'curso', curso.titulo);
      titulo.append(crear('span', `cuantos${curso.completo ? ' esta-hecho' : ''}`, curso.cuantos));
      const lista = crear('ul', 'tutoriales');
      lista.append(...curso.tutoriales.map((t) => {
        const li = document.createElement('li');
        const b = boton('', `esta-${t.estado}`, t.hacer);
        b.classList.replace('tutorial-tarjeta__boton', 'tutorial-tarjeta__tutorial');
        b.dataset.tutorial = t.id;
        const senal = crear('span', 'senal', SENAL[t.estado]);
        senal.style.setProperty('--avance', `${Math.round(t.avance * 100)}%`);
        senal.setAttribute('aria-hidden', 'true');
        b.append(senal, crear('span', 'que', t.titulo), crear('span', 'cuanto', t.dato));
        li.append(b);
        return li;
      }));
      medio.append(titulo, lista);
    }
    if (borrar) medio.append(boton(ui.borrar, 'tutorial-tarjeta__boton--borrar', borrar));

    el.append(cabecera, medio);
    this._alTeclear = (e) => { if (e.key === 'Escape') cerrar(); };
    document.addEventListener('keydown', this._alTeclear);
    document.body.append(el);
    marcarTutorial();
  }

  quitar() {
    document.removeEventListener('keydown', this._alTeclear);
    this.el.remove();
    marcarTutorial();
  }
}
