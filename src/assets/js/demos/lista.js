/**
 * La lista de las demos, para la ventana de Patches: el nombre, lo que dura y qué es. Tocar una la abre y la hace sonar;
 * el botón de al lado copia su dirección.
 *
 * @module demos/lista
 */

import { encender } from '../encendido.js';
import { crear, crearUno, enlaceDe } from '../sonidos/lista.js';
import { quitarTarjeta } from '../sonidos/tarjeta.js';
import { DEMOS, textoDe } from './catalogo.js';

const minutos = (s) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;

function escuchar(id) {
  // Si está la tarjeta de otra, encender valdría por su botón
  quitarTarjeta();
  // Aquí mismo, y no después de cargar nada: el navegador solo deja con el toque reciente
  encender().catch(() => {});
  document.dispatchEvent(new CustomEvent('synth:demos', { detail: { id } }));
}

export function crearLista() {
  const todo = document.createDocumentFragment();
  const lista = crear('ul', 'sonidos__lista sonidos__lista--demos');
  for (const { id, segundos } of DEMOS) {
    const una = crearUno(id, { textoDe, alAbrir: () => escuchar(id), enlace: () => enlaceDe(id, undefined, 'demo') });
    const dura = crear('span', 'sonidos__dura');
    dura.textContent = minutos(segundos);
    una.querySelector('.sonidos__nombre').after(dura);
    lista.append(una);
  }
  todo.append(crear('p', 'sonidos__aviso', 'demos.hint'), lista);
  return todo;
}
