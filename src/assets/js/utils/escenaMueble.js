/**
 * La escena que pinta el lienzo WebGL de la vista híbrida (ui/vistaHibrida.js):
 * qué rectángulos del mueble, en qué orden, en qué plano, con qué luz y con qué
 * opacidad, para un momento del aplanado. Puro, sin DOM: las mismas cuentas que
 * la hoja de estilos del mueble (utils/muebleGeometry.js).
 */

import { PANELES_ARMARIO, PANELES_PUPITRE, cajaProyectada } from './muebleGeometry.js';

export const PANELES = [...PANELES_ARMARIO, ...PANELES_PUPITRE];
/** Las piezas del mueble que son textura propia, en orden de pintado. */
export const FONDOS = ['armario', 'armario-plano', 'pupitre', 'reposabrazos'];

/**
 * @param {ReturnType<import('./muebleGeometry.js').calcularMueble>} g el mueble de ahora
 * @param {Object} o
 * @param {number} o.aplanado 0 = perspectiva, 1 = plano: cuánto tapa el armario plano al hundido
 * @param {number} o.velo el del armario (muebleGeometry.veloDeLuz), de 0 a 1
 * @param {(id: string) => boolean} o.hay si esa pieza tiene textura
 * @returns {{origen:{x:number,y:number}, cos:number, senP:number,
 *   piezas:Array<{id:string, pupitre:boolean, x:number, y:number, w:number, h:number, luz:number, alfa:number}>}}
 */
export function escenaMueble(g, { aplanado = 0, velo = 0, hay = () => true } = {}) {
  const a = (g.inclinacion * Math.PI) / 180;
  const luz = 1 - velo;
  const piezas = [];
  const poner = (id, r, { pupitre = false, luz: l = 1, alfa = 1 } = {}) => {
    if (alfa > 0 && hay(id)) piezas.push({ id, pupitre, x: r.x, y: r.y, w: r.ancho, h: r.alto, luz: l, alfa });
  };
  if (aplanado < 1) poner('armario', g.piezas.armario, { luz });
  poner('armario-plano', g.piezas.armario, { luz, alfa: aplanado });
  for (const id of PANELES_ARMARIO) poner(id, g.huecos[id], { luz });
  poner('pupitre', g.piezas.pupitre, { pupitre: true });
  for (const id of PANELES_PUPITRE) poner(id, g.huecos[id], { pupitre: true });
  // El reposabrazos cuelga del borde de delante: solo se agranda (transformReposabrazosPlano)
  const rb = g.piezas.reposabrazos;
  const k = g.ensanche;
  const dy = g.altoPupitre * (Math.cos(a) - 1);
  poner('reposabrazos', {
    x: g.origen.x + (rb.x - g.origen.x) * k,
    y: g.origen.y + (rb.y - g.origen.y + dy) * k,
    ancho: rb.ancho * k,
    alto: rb.alto * k
  });
  return { origen: { ...g.origen }, cos: Math.cos(a), senP: Math.sin(a) / g.perspectiva, piezas };
}

/**
 * Dónde cae en la ventana (de -1 a 1 en cada eje, con la w de la perspectiva)
 * un punto del mueble. Es, término a término, lo que hace el sombreador de
 * vértices de ui/pintorMueble.js: aquí, para poder comprobarlo.
 */
export function enVentana(escena, pupitre, x, y, vista) {
  const cos = pupitre ? escena.cos : 1;
  const senP = pupitre ? escena.senP : 0;
  const rx = x - escena.origen.x;
  const ry = y - escena.origen.y;
  const w = 1 - ry * senP;
  const mx = rx + escena.origen.x * w;
  const my = ry * cos + escena.origen.y * w;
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
