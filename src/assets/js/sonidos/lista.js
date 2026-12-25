/**
 * La lista de los sonidos de ejemplo, para la ventana de Patches: por clases, y cada uno con lo que se oye. Tocar uno lo
 * abre; el botón de al lado copia su dirección, para mandarla.
 *
 * @module sonidos/lista
 */

import { rotular, t } from '../i18n/index.js';
import { showToast } from '../ui/toast.js';
import { SONIDOS, PARA, textoDe } from './catalogo.js';

const PUBLICADO = 'https://mesjetiu.github.io/SynthiGME-web/';

/** La dirección de un sonido: la de aquí, si es una que se pueda mandar (la de la aplicación de Android es https://localhost). */
export function enlaceDe(id, { protocol, hostname, origin, pathname } = globalThis.location) {
  return `${protocol === 'https:' && hostname !== 'localhost' ? origin + pathname : PUBLICADO}?sonido=${id}`;
}

async function copiar(id) {
  const enlace = enlaceDe(id);
  try {
    await navigator.clipboard.writeText(enlace);
    showToast(t('sounds.linkCopied'));
  } catch {
    // Sin permiso para copiar: que al menos se vea
    showToast(enlace, { duration: 10000 });
  }
}

const crear = (etiqueta, clase, clave) => {
  const el = document.createElement(etiqueta);
  if (etiqueta === 'button') el.type = 'button';
  el.className = clase;
  if (clave) rotular(el, clave);
  return el;
};

export function crearLista() {
  const todo = document.createDocumentFragment();
  todo.append(crear('p', 'sonidos__aviso', 'sounds.undoHint'));
  for (const clase of PARA) {
    const lista = crear('ul', 'sonidos__lista');
    for (const { id } of SONIDOS.filter(s => s.para === clase)) {
      const li = crear('li', 'sonidos__uno');
      const abrir = crear('button', 'sonidos__abrir');
      abrir.dataset.sonido = id;
      abrir.append(crear('span', 'sonidos__nombre', textoDe(id, 'name')), crear('span', 'sonidos__oye', textoDe(id, 'hear')));
      abrir.addEventListener('click', () => document.dispatchEvent(new CustomEvent('synth:sonidos', { detail: { id } })));
      const enlace = crear('button', 'sonidos__enlace');
      enlace.innerHTML = '<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" focusable="false" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><use href="./assets/icons/ui-sprite.svg#ti-link"></use></svg>';
      rotular(enlace, 'sounds.link', 'aria-label');
      rotular(enlace, 'sounds.link', 'title');
      enlace.addEventListener('click', () => copiar(id));
      li.append(abrir, enlace);
      lista.append(li);
    }
    todo.append(crear('h3', 'sonidos__clase', `sounds.for.${clase}`), lista);
  }
  return todo;
}
