/**
 * Los once paneles del Synthi, y lo que hay que saber de cada uno: el único sitio donde se escriben.
 *
 * De aquí leen las ventanas (ui/pipManager.js), la navegación, los atajos de teclado, el mueble (utils/muebleGeometry.js y
 * utils/escenaMueble.js), la barra rápida, los tutoriales y app.js, que los crea. Lo que no puede leerlo —el menú de
 * escritorio, el CSS y los textos— lo compara con esto tests/utils/paneles.test.js.
 *
 * Los cuatro de la regleta de enchufes (A, B, C y D, uno bajo cada panel del armario) son como los demás en todo, salvo en
 * la forma: anchos y bajos. La máquina no lleva escritas esas letras: solo salen en los menús y en los avisos.
 *
 * Módulo puro, sin DOM.
 */

import { PROPORCIONES_MUEBLE } from './muebleProporciones.js';

/** El lado de un panel (px de la web); los de la regleta, así de anchos. */
export const LADO = PROPORCIONES_MUEBLE.panel;
/** Lo que miden de alto los de la regleta. */
export const ALTO_REGLETA = PROPORCIONES_MUEBLE.regleta;

/**
 * - `rotulo`: el número o la letra que se dice («panel 7», «panel A») y va delante de su nombre, y la tecla de fábrica;
 * - `zona`: dónde está en el mueble, y `col` y `fila`, en la vista plana y al sacarlo;
 * - `accion`: su atajo (ui/keyboardShortcuts.js);
 * - `fondo`: su dibujo.
 */
const definir = (id, rotulo, zona, col, accion, fondo) => Object.freeze({
  id, rotulo, zona, col, fila: { armario: 0, regleta: 1, pupitre: 2 }[zona], accion, fondo: `./assets/panels/${fondo}.svg`,
  ancho: LADO, alto: zona === 'regleta' ? ALTO_REGLETA : LADO
});

/** En el orden en que se cuentan y se listan: los del 1 al 7, y los de la regleta. */
export const TODOS_LOS_PANELES = Object.freeze([
  definir('panel-1', '1', 'armario', 0, 'panel1', 'panel1_bg'),
  definir('panel-2', '2', 'armario', 1, 'panel2', 'panel2_bg'),
  definir('panel-3', '3', 'armario', 2, 'panel3', 'panel3_bg'),
  definir('panel-4', '4', 'armario', 3, 'panel4', 'panel4_bg'),
  definir('panel-5', '5', 'pupitre', 0, 'panel5', 'panel5_bg'),
  definir('panel-6', '6', 'pupitre', 2, 'panel6', 'panel6_bg'),
  definir('panel-output', '7', 'pupitre', 3, 'panelOutput', 'panel7_bg'),
  definir('panel-a', 'A', 'regleta', 0, 'panelA', 'regleta_a'),
  definir('panel-b', 'B', 'regleta', 1, 'panelB', 'regleta_b'),
  definir('panel-c', 'C', 'regleta', 2, 'panelC', 'regleta_c'),
  definir('panel-d', 'D', 'regleta', 3, 'panelD', 'regleta_d')
]);

const porId = new Map(TODOS_LOS_PANELES.map(p => [p.id, p]));
const deZona = (zona) => Object.freeze(TODOS_LOS_PANELES.filter(p => p.zona === zona).map(p => p.id));

export const IDS_DE_PANEL = Object.freeze(TODOS_LOS_PANELES.map(p => p.id));
/** De frente, por columnas. */
export const PANELES_ARMARIO = deZona('armario');
/** Los enchufes, debajo de cada uno de esos: hundidos en la vista general. */
export const PANELES_REGLETA = deZona('regleta');
/** Inclinados. */
export const PANELES_PUPITRE = deZona('pupitre');

/** Lo que se sabe de un panel, o undefined. */
export const panelDe = (id) => porId.get(id);

/**
 * La clave de su nombre entero, «3 · Osciladores», en i18n/translations.yaml: la única que hay, la misma de su atajo.
 * Para escribirlo en la página, ui/nombrePanel.js.
 */
export const claveDePanel = (id) => (porId.has(id) ? `settings.shortcuts.${porId.get(id).accion}` : undefined);

export const esDeLaRegleta = (id) => porId.get(id)?.zona === 'regleta';
