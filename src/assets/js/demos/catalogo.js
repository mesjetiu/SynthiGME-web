/**
 * Las demos: patches que se abren y se escuchan solos. Cada una es una sesión (sesion/fichero.js) en
 * assets/demos/<id>.sesion.json, que se pide al abrirla, y la hace un guion de design/demos.
 *
 * Los textos: demos.<id>.name, .hear (qué es) y .1, .2… (lo que se oye en cada parte), con el id sin guiones: delPulsoALaNota.
 *
 * @module demos/catalogo
 */

export const DEMOS = Object.freeze([
  { id: 'del-pulso-a-la-nota', partes: 6, segundos: 108 },
  { id: 'sobre-un-bajo-de-bach', partes: 8, segundos: 148 },
  { id: 'ich-ruf-zu-dir', partes: 8, segundos: 180 },
  { id: 'tocata-en-re', partes: 8, segundos: 182 }
]);

export const demoDe = (id) => DEMOS.find(d => d.id === id) ?? null;
export const textoDe = (id, que) => `demos.${id.replace(/-(.)/g, (_, letra) => letra.toUpperCase())}.${que}`;
