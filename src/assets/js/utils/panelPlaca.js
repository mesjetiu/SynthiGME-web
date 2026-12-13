// ═══════════════════════════════════════════════════════════════════════════
// Paneles 3 y 4: del panel dibujado a la placa real
// ═══════════════════════════════════════════════════════════════════════════
//
// Los paneles 3 y 4 se calcaron de fotos recortadas a 760 × 760 que no
// guardaban los márgenes ni el tamaño de lo impreso. Medidos línea a línea
// contra las fotos de cerca enderezadas (design/mueble/foto/lineas.py; el
// cuaderno, module_research/mueble/pupitre-foto.md, «Paneles 3 y 4, línea a
// línea»), todo lo impreso casa a ±1 px con una sola transformación por eje:
//
//   x' = x0 + kx·x,  y' = y0 + ky·y      (px del panel, 760 de ancho)
//
// - Panel 3 (foto 14): lo impreso, 1,8 % más apretado en vertical, con 36 px
//   de margen arriba (la web tenía 19) y 11 abajo. En horizontal, nada.
// - Panel 4 (foto 04): lo impreso, un 3,3 % más ancho y un 1,9 % más alto,
//   con menos margen a los cuatro lados.
//
// Los blueprints conservan lo medido en el panel dibujado y lo pasan por
// aquí; los fondos (design/panels/Panel{3,4}/generar_panel{3,4}.py) llevan
// la misma transformación en cada capa. Lo impreso cambia de tamaño con ella;
// las piezas (mandos, interruptores, tornillos) conservan el suyo y solo
// mueven su centro, como en el panel 7 (utils/panel7Geometry.js).

export const P3 = Object.freeze({ kx: 1, x0: 0, ky: 0.982, y0: 17.24 });
export const P4 = Object.freeze({ kx: 1.0326, x0: -13.4, ky: 1.0186, y0: -6.55 });

// Redondeado a 1/64 px, la unidad de layout del navegador (utils/panelBox.js).
const a64 = (v) => Math.round(v * 64) / 64;

/**
 * Las cuentas de un panel con su transformación P.
 * @param {{kx:number, x0:number, ky:number, y0:number}} P
 */
export function aPlaca(P) {
  const x = (v) => a64(P.x0 + P.kx * v);
  const y = (v) => a64(P.y0 + P.ky * v);
  const w = (v) => a64(P.kx * v);
  const h = (v) => a64(P.ky * v);
  return {
    /** Una x del panel dibujado, en la placa real. */
    x,
    /** Una y del panel dibujado, en la placa real. */
    y,
    /** Un ancho (o una distancia horizontal) en la placa real. */
    w,
    /** Un alto (o una distancia vertical) en la placa real. */
    h,
    /**
     * La caja de un módulo, { x, y, w, h }, en la placa real, por sus dos
     * cantos: dos cajas que se tocaban se siguen tocando, sin solaparse ni
     * separarse por el redondeo.
     */
    caja: (b) => {
      const cx = x(b.x), cy = y(b.y);
      return { x: cx, y: cy, w: x(b.x + b.w) - cx, h: y(b.y + b.h) - cy };
    },
    /**
     * Un desplazamiento vertical `d` de una pieza cuyo centro, sin él, queda a
     * `ancla` px del canto de arriba de su caja (o de lo que la coloca): el
     * desplazamiento nuevo deja su centro donde la transformación lleva el de
     * antes, ky·(d + ancla) − ancla. La pieza no cambia de tamaño.
     */
    dy: (d, ancla) => a64(P.ky * (d + ancla) - ancla),
    /**
     * El centro de una pieza relativo a la caja de su módulo: se mueve con
     * la caja (k·c) y la pieza no cambia de tamaño. Copia el resto de campos.
     */
    centro: (c) => ({ ...c, x: w(c.x), y: h(c.y) })
  };
}
