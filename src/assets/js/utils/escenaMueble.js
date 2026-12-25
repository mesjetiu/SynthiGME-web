/**
 * La escena que pinta el lienzo WebGL de la vista híbrida (ui/vistaHibrida.js):
 * qué rectángulos de la sala y del mueble, en qué orden, en qué plano, con qué luz y con qué
 * opacidad, para un momento del aplanado. Puro, sin DOM: las mismas cuentas que
 * la hoja de estilos del mueble (utils/muebleGeometry.js).
 */

import { PANEL_EN_RELIEVE } from './relievePanel7.js';
import { MM, TECLADO } from './volumenTeclado.js';
import { PANELES_ARMARIO, PANELES_PUPITRE, PANELES_REGLETA, cajaColgada, cajaDelRotulo, cajaProyectada, cajasDeLaSala, cajasDeLosGenelec, filaDelSuelo } from './muebleGeometry.js';

export const PANELES = [...PANELES_ARMARIO, ...PANELES_REGLETA, ...PANELES_PUPITRE];
/** Las piezas del mueble que son textura propia, en el orden en que se cargan (el de pintado lo pone escenaMueble). */
export const FONDOS = ['armario', 'armario-plano', 'regleta-sombra', 'pupitre', 'reposabrazos', 'pie', 'teclado'];
/**
 * Las texturas de la sala, por orden de carga. Las de mosaico se repiten. Son pequeñas y van antes que
 * las del mueble: en el lienzo no hay otro fondo.
 */
export const SALA = ['sala-pared', 'sala-luz', 'sala-moqueta', 'sala-suelo', 'sala-sombra', 'sala-genelec', 'sala-rotulo-izq', 'sala-rotulo-der'];
export const MOSAICOS = ['sala-pared', 'sala-moqueta'];

/**
 * Una caja sin el trozo que tapa algo opaco: las franjas de encima, de debajo y de los lados del
 * `hueco` ({ x0, x1, y0, y1 }), cada una con su trozo de la textura. Con `solape`, las de encima y
 * de debajo pisan un poco a las de los lados, para que no quede una rendija entre ellas.
 */
export function sinLoTapado(caja, hueco, { trozo = { x: 0, y: 0, w: 1, h: 1 }, solape = 0 } = {}) {
  const [X0, X1, Y0, Y1] = [caja.x, caja.x + caja.ancho, caja.y, caja.y + caja.alto];
  const recorte = (x0, x1, y0, y1) => ({
    x: x0, y: y0, ancho: x1 - x0, alto: y1 - y0,
    trozo: {
      x: trozo.x + trozo.w * (x0 - X0) / caja.ancho, y: trozo.y + trozo.h * (y0 - Y0) / caja.alto,
      w: trozo.w * (x1 - x0) / caja.ancho, h: trozo.h * (y1 - y0) / caja.alto
    }
  });
  const x0 = Math.max(X0, hueco.x0);
  const x1 = Math.min(X1, hueco.x1);
  const y0 = Math.max(Y0, hueco.y0);
  const y1 = Math.min(Y1, hueco.y1);
  if (x1 <= x0 || y1 <= y0) return [recorte(X0, X1, Y0, Y1)];
  return [
    [X0, X1, Y0, Math.min(y1, y0 + (y0 > Y0 ? solape : 0))],
    [X0, x0, y0, y1],
    [x1, X1, y0, y1],
    [X0, X1, Math.max(y0, y1 - (y1 < Y1 ? solape : 0)), Y1]
  ].filter(([a, b, c, d]) => b > a && d > c).map(r => recorte(...r));
}

/**
 * La sala: la pared, hasta el rincón, el suelo, con su luz y sus sombras, y los altavoces. Pintarla también
 * detrás del mueble costaba casi tanto como todo lo demás, porque de cerca llena la ventana entera.
 * @param {boolean} tapa si el mueble está ya pintado encima (si no, la sala va entera)
 */
function piezasDeLaSala(g, tapa) {
  const { pared, suelo, sombra, w } = cajasDeLaSala(g);
  const { sala, origen, perspectiva: P } = g;
  const ar = g.piezas.armario;
  const pie = cajaColgada(g, 'pie');
  const nada = { x0: 0, x1: 0, y0: 0, y1: 0 };
  const rincon = filaDelSuelo(g, 0);
  // De frente, la columna que tapan a la vez el armario y el pie (entre los dos, el pupitre, que es
  // más ancho), sin las esquinas redondeadas de la tapa
  const x0 = Math.max(ar.x, pie.x) + 8;
  const x1 = Math.min(ar.x + ar.ancho, pie.x + pie.ancho) - 8;
  const detras = tapa ? { x0, x1, y0: 8, y1: rincon + 1 } : nada;
  // En el suelo, lo que queda por detrás del pie, hasta el hueco de las ruedas, que deja ver. A cada
  // profundidad la columna es otra: la que vale para todas
  const alto = pie.y + pie.alto * (1 - sala.ruedas / g.piezas.pie.alto) - 2;
  const v = P * (w - g.suelo / (alto - origen.y));
  const aEsaProfundidad = (x) => [w, w - v / P].map(q => origen.x + (x - origen.x) * q);
  const debajo = tapa && v > 0
    ? { x0: Math.max(...aEsaProfundidad(x0)), x1: Math.min(...aEsaProfundidad(x1)), y0: origen.y - 1, y1: origen.y + v } : nada;

  const salida = [];
  const poner = (id, caja, hueco, plano, o) => {
    for (const r of sinLoTapado(caja, hueco, o)) salida.push({ id, plano, ...r });
  };
  // La pared acaba en el rincón, que tapa el suelo
  const altoPared = rincon + 2 - pared.y;
  const hastaElRincon = { ...pared, alto: altoPared };
  const parte = altoPared / pared.alto;
  poner('sala-pared', hastaElRincon, detras, 'frente', {
    solape: 2,
    // De junta a junta, con la junta en el centro; el mosaico es ocho veces más ancho que alto
    trozo: {
      x: 0.5 - (sala.alcance + sala.primera) / sala.junta, y: 0,
      w: sala.alcance * 2 / sala.junta, h: (sala.arriba + sala.abajo) * 8 / sala.junta * parte
    }
  });
  poner('sala-luz', hastaElRincon, detras, 'frente', { trozo: { x: 0, y: 0, w: 1, h: parte } });
  const enElSuelo = (c) => ({ x: c.x, y: origen.y + c.v, ancho: c.ancho, alto: c.alto });
  poner('sala-moqueta', enElSuelo(suelo), debajo, 'suelo', {
    solape: 2, trozo: { x: 0, y: 0, w: suelo.ancho / sala.moqueta, h: suelo.alto / sala.moqueta }
  });
  poner('sala-suelo', enElSuelo(suelo), debajo, 'suelo');
  // La mancha ocupa la mitad central de su imagen; lo demás es el borde blando
  poner('sala-sombra', enElSuelo({
    x: sombra.x - sombra.ancho / 2, v: sombra.v - sombra.alto / 2, ancho: sombra.ancho * 2, alto: sombra.alto * 2
  }), debajo, 'suelo');
  // Los altavoces, con sus sombras en la misma lámina, y encima el rótulo de su cajón
  for (const c of cajasDeLosGenelec(g)) {
    const trozo = c.reves ? { x: 1, y: 0, w: -1, h: 1 } : { x: 0, y: 0, w: 1, h: 1 };
    salida.push({ id: 'sala-genelec', plano: 'frente', ...c, trozo });
    salida.push({ id: c.reves ? 'sala-rotulo-izq' : 'sala-rotulo-der', plano: 'frente', ...cajaDelRotulo(g, c), trozo });
  }
  return salida;
}

/** Los planos del mueble de ahora: lo que hace falta para saber dónde cae un punto suyo (enVentana). */
export function planosDe(g) {
  const a = (g.inclinacion * Math.PI) / 180;
  return {
    origen: { ...g.origen },
    planos: {
      frente: [0, 1, 1, 0],
      pupitre: [0, Math.cos(a), 1, Math.sin(a) / g.perspectiva],
      suelo: [g.suelo, 0, cajasDeLaSala(g).w, 1 / g.perspectiva]
    },
    alzado: [Math.sin(a), Math.cos(a) / g.perspectiva]
  };
}

const CON_TODA_LA_LUZ = { armario: 1, regleta: 1, pupitre: 1, mueble: 1, sala: 1 };

/**
 * @param {ReturnType<import('./muebleGeometry.js').calcularMueble>} g el mueble de ahora
 * @param {Object} o
 * @param {number} o.aplanado 0 = perspectiva, 1 = plano: cuánto tapa el armario plano al hundido
 * @param {number} o.velo el del armario (muebleGeometry.veloDeLuz), de 0 a 1
 * @param {Object} [o.luces] cuánto se ve de cada sitio (utils/corriente.js)
 * @param {(id: string) => boolean} o.hay si esa pieza tiene textura
 * @param {{pulsadas?: string[], fuera?: boolean}} [o.teclado] las teclas pulsadas, y si está en su ventana
 * @returns {{origen:{x:number,y:number}, planos:Record<'frente'|'pupitre'|'suelo', number[]>, alzado:number[],
 *   piezas:Array<{id:string, plano:string, x:number, y:number, w:number, h:number, luz:number, alfa:number, trozo?:Object, relieve?:number, volumen?:Object}>}}
 *   `planos`: los cuatro números de cada uno (enVentana); `trozo`, el de su textura, de 0 a 1 (en un
 *   mosaico, en veces su lado). `alzado`: lo que sube y lo que se acerca lo que sobresale del pupitre,
 *   por px; `relieve`, cuánto sobresalen los mandos de ese panel (1 = lo que miden, 0 = plano);
 *   `volumen`, lo que le hace falta a ui/pintorTeclado.js, que es quien pinta esa pieza
 */
export function escenaMueble(g, { aplanado = 0, velo = 0, luces = CON_TODA_LA_LUZ, hay = () => true, teclado = {} } = {}) {
  const luz = (1 - velo) * luces.armario;
  const luzRegleta = (1 - velo) * luces.regleta;
  const piezas = [];
  const poner = (id, r, { plano = 'frente', luz: l = 1, alfa = 1, trozo, relieve } = {}) => {
    if (alfa > 0 && hay(id)) piezas.push({ id, plano, x: r.x, y: r.y, w: r.ancho, h: r.alto, luz: l, alfa, ...(trozo && { trozo }), ...(relieve && { relieve }) });
  };
  // La sala, debajo de todo, y solo lo que asoma por detrás del mueble
  for (const p of piezasDeLaSala(g, hay('pie') && hay('armario') && hay('armario-plano'))) poner(p.id, p, { ...p, luz: luces.sala });
  // Del mueble, el pie, lo primero: el reposabrazos, que vuela por delante, le tapa el borde de arriba
  poner('pie', cajaColgada(g, 'pie'), { luz: luces.mueble });
  if (aplanado < 1) poner('armario', g.piezas.armario, { luz });
  poner('armario-plano', g.piezas.armario, { luz, alfa: aplanado });
  for (const id of PANELES_ARMARIO) poner(id, g.huecos[id], { luz });
  for (const id of PANELES_REGLETA) poner(id, g.huecos[id], { luz: luzRegleta });
  // Hundida bajo el riel, la regleta está en sombra; de frente, no
  poner('regleta-sombra', g.piezas['regleta-sombra'], { luz, alfa: 1 - aplanado });
  poner('pupitre', g.piezas.pupitre, { plano: 'pupitre', luz: luces.pupitre });
  for (const id of PANELES_PUPITRE) poner(id, g.huecos[id], { plano: 'pupitre', luz: luces.pupitre, relieve: id === PANEL_EN_RELIEVE ? 1 - aplanado : 0 });
  if (hay('teclado')) piezas.push({ id: 'teclado', plano: 'frente', ...enCaja(g.piezas.teclado), luz: luces.mueble, alfa: 1, volumen: volumenDelTeclado(g, teclado) });
  // El reposabrazos cuelga del borde de delante: solo se agranda (transformReposabrazosPlano)
  poner('reposabrazos', cajaColgada(g, 'reposabrazos'), { luz: luces.mueble });
  return { ...planosDe(g), piezas };
}

const enCaja = ({ x, y, ancho, alto }) => ({ x, y, w: ancho, h: alto });

/** Lo que hace falta para pintar el teclado (ui/pintorTeclado.js): px del mueble, menos lo de la malla, que va en mm. */
export function volumenDelTeclado(g, { pulsadas = [], fuera = false } = {}) {
  const centro = g.margenX + g.ancho / 2;
  return {
    centro, suelo: g.suelo, perspectiva: g.perspectiva, plano: g.teclado.plano, mm: MM, z: TECLADO.z * MM,
    malla: { arribaPlano: g.teclado.arribaPlano, ojo: (g.origen.x - centro) / MM, zPie: g.zPie / MM, pulsadas, fuera }
  };
}

/**
 * Dónde cae en la ventana (de -1 a 1 en cada eje, con la w de la perspectiva)
 * un punto del mueble. Es, término a término, lo que hace el sombreador de
 * vértices de ui/pintorMueble.js: aquí, para poder comprobarlo.
 *
 * Un plano son cuatro números: la fila que está a `v` por debajo del origen cae a la altura
 * `y0 + v·cos`, y se divide por `w0 − v·senP`. De frente, tal cual; el pupitre, inclinado; el
 * suelo, siempre a la misma altura y cada vez más cerca.
 * Con `alto`, un punto que sobresale eso del pupitre (ui/pintorRelieve.js): sube y se acerca.
 */
export function enVentana(escena, plano, x, y, vista, alto = 0) {
  const [y0, cos, w0, senP] = escena.planos[plano];
  const rx = x - escena.origen.x;
  const ry = y - escena.origen.y;
  const w = w0 - ry * senP - alto * escena.alzado[1];
  const mx = rx + escena.origen.x * w;
  const my = y0 + ry * cos - alto * escena.alzado[0] + escena.origen.y * w;
  return {
    x: (vista.x * w + vista.s * mx) / w,
    y: (vista.y * w + vista.s * my) / w
  };
}

/**
 * Los paneles que asoman a la ventana, el que más sitio ocupa primero.
 * @param {{s:number, x:number, y:number, w:number, h:number}} vista escala, desplazamiento y ventana (px CSS)
 * @returns {string[]}
 */
export function panelesALaVista(g, vista, ids = PANELES) {
  const area = (id) => {
    const c = cajaProyectada(g, g.huecos[id]);
    const x0 = Math.max(0, vista.x + c.x * vista.s);
    const y0 = Math.max(0, vista.y + c.y * vista.s);
    const x1 = Math.min(vista.w, vista.x + (c.x + c.ancho) * vista.s);
    const y1 = Math.min(vista.h, vista.y + (c.y + c.alto) * vista.s);
    return x1 > x0 && y1 > y0 ? (x1 - x0) * (y1 - y0) : 0;
  };
  return ids.map(id => ({ id, a: area(id) })).filter(p => p.a > 0).sort((p, q) => q.a - p.a).map(p => p.id);
}
