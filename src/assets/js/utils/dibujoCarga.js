/**
 * El Synthi a línea de la pantalla de carga (ui/pantallaCarga.js): el mueble, los paneles y sus mandos, como un
 * plano. Sale de la misma geometría que la escena (muebleGeometry.js) y se encuadra igual (cajaDeAbrir), así que
 * cae encima de lo que hay detrás y al quitarse no salta.
 *
 * Tiene que verse antes de que llegue ningún módulo: va escrito dentro de index.html, y lo pone
 * `node design/primera-visita/dibujo_carga.mjs`. Aquí se vuelve a hacer solo con otra inclinación en Ajustes.
 *
 * Módulo puro: sin DOM.
 */

import { PANELES_ARMARIO, PANELES_PUPITRE, PANELES_REGLETA, cajaDeAbrir, esquinasProyectadas, proyectarPupitre } from './muebleGeometry.js';

const n = (v) => String(Math.round(v));
const cerrado = (puntos) => `M${puntos.map(p => `${n(p.x)} ${n(p.y)}`).join('L')}z`;
const fila = (desde, paso, cuantos) => Array.from({ length: cuantos }, (_, i) => desde + paso * i);

/** Lo que se reconoce de cada panel, en partes de su lado: [mandos (x, y), cajas (x, y, ancho, alto), rayas (x, y, x, y)]. */
export function detallesDelPanel(id) {
  const mandos = (xs, ys) => ys.flatMap(y => xs.map(x => [x, y]));
  const ocho = fila(0.065, 0.122, 8);
  const matriz = [[], [[0.09, 0.08, 0.84, 0.84]], [
    ...fila(0.15, 0.07, 11).map(x => [x, 0.08, x, 0.92]), ...fila(0.15, 0.07, 11).map(y => [0.09, y, 0.93, y])]];
  // En el orden de los del armario y los del pupitre; la regleta, sin nada
  return [
    [[...mandos(ocho, [0.155, 0.27, 0.385]), ...mandos(ocho.slice(0, 6), [0.52, 0.655, 0.79]), ...mandos(ocho, [0.92])], [], []],
    [mandos(ocho, [0.68, 0.81, 0.93]), [[0.16, 0.04, 0.69, 0.29], [0.19, 0.075, 0.27, 0.2], [0.11, 0.44, 0.42, 0.07]], [[0, 0.39, 1, 0.39]]],
    [[...mandos([...fila(0.05, 0.07, 6), ...fila(0.54, 0.07, 6)], fila(0.115, 0.135, 6)), ...mandos(ocho, [0.92])], [], []],
    [[...mandos(fila(0.11, 0.124, 7), [0.57, 0.68, 0.79]), ...mandos(fila(0.48, 0.124, 4), [0.92])],
      [[0.385, 0.4, 0.215, 0.07], ...fila(0.06, 0.11, 8).map(x => [x, 0.23, 0.1, 0.13])], [[0, 0.18, 1, 0.18]]],
    matriz,
    matriz,
    [mandos(fila(0.12, 0.11, 8), [0.38]), [], fila(0.12, 0.11, 8).map(x => [x, 0.52, x, 0.92])]
  ][[...PANELES_ARMARIO, ...PANELES_PUPITRE].indexOf(id)] || [[], [], []];
}

/** Un punto de un panel, en partes de su lado, puesto en el dibujo (los del pupitre, con su perspectiva). */
export function puntoDelPanel(g, id) {
  const h = g.huecos[id];
  return (u, v) => {
    const p = { x: h.x + h.ancho * u, y: h.y + h.alto * v };
    return h.pupitre ? proyectarPupitre(g, p.x, p.y) : p;
  };
}

/**
 * @param {ReturnType<import('./muebleGeometry.js').calcularMueble>} g
 * @returns {string} lo de dentro del <svg>: un <g data-pieza> por cada cosa que se carga
 */
export function dibujoDeCarga(g) {
  const { piezas: z, huecos } = g;
  const colgada = (pieza, escala) => {
    const y = g.origen.y + g.altoPupitre * Math.cos(g.inclinacion * Math.PI / 180) * escala + (pieza.y - z.reposabrazos.y) * escala;
    const x = g.origen.x + (pieza.x - g.origen.x) * escala;
    return [{ x, y }, { x: x + pieza.ancho * escala, y }, { x: x + pieza.ancho * escala, y: y + pieza.alto * escala }, { x, y: y + pieza.alto * escala }];
  };
  // El cuero, entre las dos matrices
  const [m5, m6] = [huecos['panel-5'], huecos['panel-6']];
  const cuero = `<path class="c" d="${cerrado(esquinasProyectadas(g, { ...m5, x: m5.x + m5.ancho, ancho: m6.x - m5.x - m5.ancho }))}"/>`;
  const mueble = [
    ['pie', colgada(z.pie, g.ensanchePie)], ['armario', esquinasProyectadas(g, z.armario)],
    ['pupitre', esquinasProyectadas(g, z.pupitre)], ['reposabrazos', colgada(z.reposabrazos, g.ensanche)]
  ].map(([id, esquinas]) => `<g data-pieza="${id}"><path d="${cerrado(esquinas)}"/>${id === 'pupitre' ? cuero : ''}</g>`);
  const paneles = [...PANELES_ARMARIO, ...PANELES_REGLETA, ...PANELES_PUPITRE].map(id => {
    const h = huecos[id];
    const en = puntoDelPanel(g, id);
    const [mandos, cajas, rayas] = detallesDelPanel(id);
    const lineas = cajas.map(([x, y, w, k]) => cerrado([en(x, y), en(x + w, y), en(x + w, y + k), en(x, y + k)])).join('')
      + rayas.map(([a, b, c, d]) => { const p = en(a, b); const q = en(c, d); return `M${n(p.x)} ${n(p.y)}L${n(q.x)} ${n(q.y)}`; }).join('');
    // Cada mando, una raya de nada con las puntas redondas
    const puntos = mandos.map(([u, v]) => { const p = en(u, v); return `M${n(p.x)} ${n(p.y)}h1`; }).join('');
    return `<g data-pieza="${id}"><path d="${cerrado(esquinasProyectadas(g, h))}"/>${lineas && `<path class="l" d="${lineas}"/>`}${puntos && `<path class="m" d="${puntos}"/>`}</g>`;
  });
  return [...mueble, ...paneles].join('\n');
}

/** Lo que mide el dibujo y dónde está su centro en la ventana, para main.css (.splash__escena). */
export function medidasDeCarga(g) {
  const pie = cajaDeAbrir(g, false);
  const tumbada = cajaDeAbrir(g, true);
  return {
    ancho: n(g.anchoTotal), alto: n(g.altoConPie),
    // De pie el encuadre depende de la inclinación; con el margen ya dentro
    pieAncho: n(pie.ancho / pie.margen), pieAlto: n(pie.alto / pie.margen), pieCentro: n(pie.arriba + pie.alto / 2),
    tumbadaAncho: n(tumbada.ancho), tumbadaAlto: n(tumbada.alto), tumbadaCentro: n(tumbada.arriba + tumbada.alto / 2),
    // Debajo del reposabrazos, sobre el pie: ahí van el nombre y lo que está haciendo
    texto: n(g.altoTotal)
  };
}

/** Las medidas como propiedades del estilo del dibujo. */
export const estiloDeCarga = (g) => Object.entries(medidasDeCarga(g)).map(([k, v]) => `--${k}:${v}`).join(';');
