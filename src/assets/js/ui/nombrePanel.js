/**
 * El nombre de un panel, con su número delante: «3 · Osciladores», «A · Salidas». Lo que dicen las ventanas, los menús y
 * los avisos; el texto, en i18n/translations.yaml (utils/paneles.js, claveDePanel).
 *
 * @module ui/nombrePanel
 */

import { t, onLocaleChange } from '../i18n/index.js';
import { claveDePanel, panelDe } from '../utils/paneles.js';

/** Entero, para meterlo en una frase. */
export const nombreDePanel = (id) => (panelDe(id) ? t(claveDePanel(id)) : id);

function escribir(el) {
  const id = el.dataset.nombrePanel;
  const { rotulo } = panelDe(id);
  const trozo = (clase, texto) => {
    const span = document.createElement('span');
    span.className = clase;
    span.textContent = texto;
    return span;
  };
  // El número va aparte: donde el nombre no cabe se queda él solo (main.css, .nombre-panel)
  const nombre = trozo('nombre-panel', '');
  nombre.append(trozo('nombre-panel__numero', rotulo), trozo('nombre-panel__resto', nombreDePanel(id).slice(rotulo.length)));
  el.replaceChildren(nombre);
}

/** Lo escribe en el elemento, y lo deja apuntado para que siga al idioma. */
export function rotularPanel(el, id) {
  el.dataset.nombrePanel = id;
  escribir(el);
}

onLocaleChange(() => document.querySelectorAll('[data-nombre-panel]').forEach(escribir));
