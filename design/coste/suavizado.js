// Maneras de suavizar un mando, muestra a muestra: las usan suavizado.mjs (los números) y suavizado_audio.mjs (para oírlas).
// Un gesto es una lista de [segundo, valor]; al motor le llega al empezar el bloque siguiente, como un AudioParam puesto con setValueAtTime.
import { suavizadoSegunLlegan } from '../../src/assets/js/configs/suavizado.js';
export const FS = 48000, BLOQUE = 128;
/** Lo que pide el gesto en cada bloque. */
export function pedido(gesto, dura) {
  const x = new Float64Array(Math.ceil(dura * FS / BLOQUE)); let i = 0, v = gesto[0][1];
  for (let b = 0; b < x.length; b++) { while (i < gesto.length && gesto[i][0] * FS <= b * BLOQUE) v = gesto[i++][1]; x[b] = v; }
  return x;
}
const cadaMuestra = (x, paso) => { const y = new Float64Array(x.length * BLOQUE); for (let b = 0, n = 0; b < x.length; b++) for (let i = 0; i < BLOQUE; i++) y[n++] = paso(x[b]); return y; };
const polo = (tau, v) => { const a = 1 - Math.exp(-1 / (tau * FS)); return (m) => (v += a * (m - v)); };
/** `T`: segundos hasta el 99 %. */
export const FORMAS = {
  /** Lo de hoy: una rampa de `tau`, y detrás, si lo hay, el polo de 5 Hz del oscilador. */
  hoy: (tau, conPolo) => (x) => { const uno = polo(tau, x[0]), dos = polo(1 / (2 * Math.PI * 5), x[0]); return cadaMuestra(x, conPolo ? (m) => dos(uno(m)) : uno); },
  uno: (T) => (x) => cadaMuestra(x, polo(T / 4.605, x[0])),
  dos: (T) => (x) => { const uno = polo(T / 6.638, x[0]), dos = polo(T / 6.638, x[0]); return cadaMuestra(x, (m) => dos(uno(m))); },
  recta: (T) => (x) => { let v = x[0], meta = v, paso = 0, quedan = 0; const n = Math.round(T * FS);
    return cadaMuestra(x, (m) => { if (m !== meta) { meta = m; quedan = n; paso = (m - v) / n; } if (quedan > 0) v = --quedan ? v + paso : meta; return v; }); },
  /** La recta, que dura lo que ha pasado desde el valor anterior, por `veces`: entre `T` y `tope`, y `T` si pasó más, que ya es otro gesto. */
  rectaQueEspera: (T, tope, veces = 1.1) => (x) => {
    let v = x[0], meta = v, paso = 0, quedan = 0, hace = Infinity; const n = Math.round(T * FS), max = Math.round(tope * FS);
    return cadaMuestra(x, (m) => {
      if (m !== meta) { const espera = Math.ceil(veces * hace); quedan = espera > n && espera <= max ? espera : n; meta = m; paso = (m - v) / quedan; hace = 0; }
      hace++;
      if (quedan > 0) v = --quedan ? v + paso : meta; return v; });
  },
  /** Un polo que se alarga si los valores llegan despacio: el corte de los filtros, con la cuenta del propio programa (configs/suavizado.js). */
  poloQueEspera: () => (x) => {
    let ahora = 0, v = x[0], meta = v, a = 0; const cual = suavizadoSegunLlegan(() => ahora), y = new Float64Array(x.length * BLOQUE);
    for (let b = 0, n = 0; b < x.length; b++) {
      ahora = b * BLOQUE / FS * 1000; if (x[b] !== meta) { meta = x[b]; a = 1 - Math.exp(-1 / (cual() * FS)); }
      for (let i = 0; i < BLOQUE; i++) y[n++] = v += a * (meta - v);
    }
    return y;
  },
  /** Dos polos iguales, resueltos una vez por bloque y con una recta entre bloque y bloque: lo que haría el worklet. */
  dosPorBloque: (T) => (x) => {
    const w = 6.638 / T, h = BLOQUE / FS, e = Math.exp(-w * h), y = new Float64Array(x.length * BLOQUE);
    let v = x[0], vel = 0;
    for (let b = 0, n = 0; b < x.length; b++) {
      const d = v - x[b], c = vel + w * d, fin = x[b] + (d + c * h) * e, paso = (fin - v) / BLOQUE;
      vel = (vel - w * c * h) * e;
      for (let i = 0; i < BLOQUE; i++) y[n++] = v += paso;
      v = fin;
    }
    return y;
  }
};
/** Un tramo a velocidad constante, de `de` a `a`: cada `cada` segundos (una lista: se van turnando), con `pasos` escalones si no es continuo. */
export function gira({ de, a, dura, cada, pasos = 0, empieza = 0.1 }) {
  const g = [[0, de]]; const tiempos = [].concat(cada);
  for (let t = 0, i = 0; t < dura + 1e-9; t += tiempos[i++ % tiempos.length]) {
    const p = Math.min(1, t / dura); g.push([empieza + t, de + (a - de) * (pasos ? Math.round(p * pasos) / pasos : p)]);
  }
  g.push([empieza + dura, a]);
  return g;
}
