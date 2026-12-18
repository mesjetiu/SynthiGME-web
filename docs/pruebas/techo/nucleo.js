// Las cuentas de las páginas de prueba de techo, sin DOM: el encaje, los
// límites, el zoom en un punto, qué nivel de detalle pide cada pieza y el
// resumen de los fotogramas de un gesto. Las fija tests/tools/pruebasTecho.test.js.
//
// Coordenadas: la «vista» es la ventana en px CSS ({ w, h }); el «estado» es
// { x, y, s }: un punto (mx, my) del mueble cae en (x + mx·s, y + my·s).

/** Como la aplicación: con todo a la vista, el mueble ocupa el 95 % de la ventana. */
export const MARGEN = 0.95;
/** Hasta cuánto se amplía, en veces la escala de encaje. */
export const ZOOM_MAX = 6;
/** Un fotograma «largo»: el que tarda más de esto, en veces el periodo de la pantalla. */
export const LARGO = 1.5;

/** La escala con la que cabe el mueble entero. */
export function encaje(vista, escena) {
  return Math.min((vista.w * MARGEN) / escena.ancho, (vista.h * MARGEN) / escena.alto);
}

/** El estado dentro de sus límites: escala entre el encaje y ×6, y el mueble sin salirse (centrado si cabe). */
export function limitar(est, vista, escena) {
  const min = encaje(vista, escena);
  const s = Math.min(min * ZOOM_MAX, Math.max(min, est.s));
  const eje = (pos, largo, ventana) => {
    const ocupa = largo * s;
    if (ocupa <= ventana) return (ventana - ocupa) / 2;
    return Math.min(0, Math.max(ventana - ocupa, pos));
  };
  return { x: eje(est.x, escena.ancho, vista.w), y: eje(est.y, escena.alto, vista.h), s };
}

/** Todo el mueble a la vista, centrado: el encuadre de partida. */
export function estadoDeEncaje(vista, escena) {
  return limitar({ x: 0, y: 0, s: 0 }, vista, escena);
}

/** Cambia la escala dejando quieto lo que hay bajo el punto (px, py) de la ventana. */
export function zoomEnPunto(est, px, py, escala) {
  const k = escala / est.s;
  return { x: px - (px - est.x) * k, y: py - (py - est.y) * k, s: escala };
}

/** El estado que deja el punto (mx, my) del mueble en el centro de la ventana, a `veces` el encaje. */
export function estadoCentrado(vista, escena, mx, my, veces) {
  const s = encaje(vista, escena) * veces;
  return limitar({ x: vista.w / 2 - mx * s, y: vista.h / 2 - my * s, s }, vista, escena);
}

/** Entre dos estados, a una fracción t: la escala en progresión geométrica y el punto del centro de la ventana en línea recta. */
export function estadoIntermedio(a, b, t, vista) {
  const s = a.s * Math.pow(b.s / a.s, t);
  const centro = (e, eje, ventana) => (ventana / 2 - e[eje]) / e.s;
  const mx = centro(a, 'x', vista.w) + (centro(b, 'x', vista.w) - centro(a, 'x', vista.w)) * t;
  const my = centro(a, 'y', vista.h) + (centro(b, 'y', vista.h) - centro(a, 'y', vista.h)) * t;
  return { x: vista.w / 2 - mx * s, y: vista.h / 2 - my * s, s };
}

/** Dónde cae en el mueble (ya proyectado) un punto del pupitre desplegado: la cuenta de perspective() rotateX(). */
export function proyectar(escena, x, y) {
  const p = escena.pupitre;
  const a = (p.grados * Math.PI) / 180;
  const v = y - p.oy;
  const k = p.perspectiva / (p.perspectiva - v * Math.sin(a));
  return { x: p.ox + (x - p.ox) * k, y: p.oy + v * Math.cos(a) * k };
}

/** Las cuatro esquinas de una pieza en el mueble: [arriba-izq, arriba-der, abajo-der, abajo-izq]. */
export function esquinas(escena, pieza) {
  const e = [[pieza.x, pieza.y], [pieza.x + pieza.w, pieza.y], [pieza.x + pieza.w, pieza.y + pieza.h], [pieza.x, pieza.y + pieza.h]];
  if (pieza.plano !== 'pupitre') return e.map(([x, y]) => ({ x, y }));
  return e.map(([x, y]) => proyectar(escena, x, y));
}

/** El centro de una pieza en el mueble, ya proyectado. */
export function centro(escena, pieza) {
  const x = pieza.x + pieza.w / 2;
  const y = pieza.y + pieza.h / 2;
  return pieza.plano === 'pupitre' ? proyectar(escena, x, y) : { x, y };
}

/** ¿Se ve algo de la pieza en la ventana? (por su caja alineada con los ejes) */
export function seVe(escena, pieza, est, vista) {
  const e = esquinas(escena, pieza);
  const xs = e.map(p => est.x + p.x * est.s);
  const ys = e.map(p => est.y + p.y * est.s);
  return Math.max(...xs) > 0 && Math.min(...xs) < vista.w && Math.max(...ys) > 0 && Math.min(...ys) < vista.h;
}

/**
 * Qué nivel de detalle pide una pieza: el más pequeño cuya imagen llegue (con
 * una tolerancia: estirar un 25 % no se nota) a los píxeles de pantalla que
 * ocupa su ancho; si ninguno llega, el mayor. Lo que no se ve, el más pequeño.
 */
export function nivelPara(escena, pieza, est, vista, dpr, tolerancia = 0.8) {
  if (!seVe(escena, pieza, est, vista)) return 0;
  const ensanche = pieza.plano === 'pupitre' ? escena.pupitre.ensanche : 1;
  const pide = pieza.w * est.s * dpr * ensanche * tolerancia;
  const i = pieza.niveles.findIndex(n => n.px >= pide);
  return i === -1 ? pieza.niveles.length - 1 : i;
}

/** La mediana de una lista de números (0 si está vacía). */
export function mediana(lista) {
  if (!lista.length) return 0;
  const o = [...lista].sort((a, b) => a - b);
  const m = o.length >> 1;
  return o.length % 2 ? o[m] : (o[m - 1] + o[m]) / 2;
}

/**
 * Resumen de un gesto a partir de los instantes (ms) de sus fotogramas.
 * @param {number[]} tiempos instantes de requestAnimationFrame mientras duró
 * @param {number} periodo el de la pantalla, medido en reposo (ms); si falta, la mediana del gesto
 * @returns {{n:number, dur:number, fps:number, peor:number, p95:number, largos:number, periodo:number}|null}
 */
export function resumirFotogramas(tiempos, periodo = 0) {
  if (!tiempos || tiempos.length < 3) return null;
  const d = [];
  for (let i = 1; i < tiempos.length; i++) d.push(tiempos[i] - tiempos[i - 1]);
  const dur = tiempos[tiempos.length - 1] - tiempos[0];
  if (!(dur > 0)) return null;
  const o = [...d].sort((a, b) => a - b);
  // El periodo de referencia: el más corto entre el de reposo y el del propio gesto
  const med = mediana(d);
  const ref = periodo > 0 ? Math.min(periodo, med) : med;
  return {
    n: d.length,
    dur,
    fps: (d.length * 1000) / dur,
    peor: o[o.length - 1],
    p95: o[Math.min(o.length - 1, Math.floor(o.length * 0.95))],
    largos: d.filter(v => v > ref * LARGO).length,
    periodo: ref
  };
}

/** Una línea legible del resumen de un gesto, para la pantalla y para copiar. */
export function lineaDeResumen(r) {
  const n1 = (v) => v.toFixed(1).replace('.', ',');
  const veces = (v) => `×${n1(v)}`;
  return `${r.tipo} ${veces(r.de)}→${veces(r.a)} · ${Math.round(r.fps)} fps · peor ${Math.round(r.peor)} ms`
    + ` · largos ${r.largos}/${r.n} · ${n1(r.dur / 1000)} s`;
}
