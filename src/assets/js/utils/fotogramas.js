/**
 * Las cuentas del contador de fotogramas de la vista general (ui/contadorVista.js),
 * sin DOM. El resumen de un gesto es el mismo de las páginas de prueba de techo
 * (src/pruebas/techo/nucleo.js), para que los números se puedan comparar: lo fija
 * tests/utils/fotogramas.test.js. Está repetido porque esas páginas no van en la
 * aplicación.
 */

/** Un fotograma «largo»: el que tarda más de esto, en veces el periodo de la pantalla. */
export const LARGO = 1.5;
/** Sin dedos y sin que la vista cambie, cuánto se espera para dar el gesto por acabado. */
export const FIN_MS = 140;
/** Un cambio de menos fotogramas que estos no es un gesto (el encaje al arrancar, al girar el móvil). */
export const MINIMO = 5;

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

/** Los tramos de la prueba automática, en una sola línea. */
export function juntarTramos(tramos) {
  if (!tramos.length) return null;
  const n = tramos.reduce((s, r) => s + r.n, 0);
  const dur = tramos.reduce((s, r) => s + r.dur, 0);
  return {
    tipo: 'auto', de: 1, a: Math.max(...tramos.map(r => r.a)), n, dur,
    fps: (n * 1000) / dur,
    peor: Math.max(...tramos.map(r => r.peor)),
    p95: Math.max(...tramos.map(r => r.p95)),
    largos: tramos.reduce((s, r) => s + r.largos, 0),
    periodo: Math.min(...tramos.map(r => r.periodo))
  };
}

/** Una línea legible del resumen de un gesto, para la pantalla y para copiar. */
export function lineaDeResumen(r) {
  const n1 = (v) => v.toFixed(1).replace('.', ',');
  const veces = (v) => `×${n1(v)}`;
  return `${r.tipo} ${veces(r.de)}→${veces(r.a)} · ${Math.round(r.fps)} fps · peor ${Math.round(r.peor)} ms`
    + ` · largos ${r.largos}/${r.n} · ${n1(r.dur / 1000)} s`;
}

/**
 * Parte los fotogramas en gestos mirando solo si la vista cambia, sin saber
 * quién la pinta: vale igual con la vista híbrida y sin ella.
 *
 * Un gesto va desde el fotograma anterior al primer cambio (el trabajo de
 * empezar entra en la cuenta) hasta el siguiente al último. Lo que se hace
 * después, ya parado, no cuenta: va aparte.
 */
export function crearMedidor({ finMs = FIN_MS, muestras = 90 } = {}) {
  const reposo = [];
  let antes = 0;
  let firmaAntes = null;
  let vecesAntes = null;               // la escala en reposo: de dónde parte el gesto
  let gesto = null;                    // { tipo, de, a, tiempos, ultimo: índice del último cambio }

  return {
    /** El periodo de la pantalla: la mediana de los fotogramas en reposo (0 si aún no se sabe). */
    periodo: () => (reposo.length >= 20 ? mediana(reposo) : 0),
    enGesto: () => !!gesto,
    /** Un corte (la pestaña estuvo oculta): lo que iba a medias no vale. */
    cortar() { gesto = null; antes = 0; firmaAntes = null; },
    /**
     * @param {number} t instante del fotograma
     * @param {{firma: string, veces: number, tipo: string, dedos: boolean}} v la vista de ahora
     * @returns {Object|null} el resumen del gesto que acaba de terminar
     */
    fotograma(t, { firma, veces, tipo, dedos }) {
      const previo = antes;
      const cambia = firmaAntes !== null && firma !== firmaAntes;
      antes = t;
      firmaAntes = firma;
      if (cambia && !gesto) gesto = { tipo, de: vecesAntes ?? veces, a: veces, tiempos: previo ? [previo] : [], ultimo: 0 };
      if (!gesto) {
        vecesAntes = veces;
        if (previo) {
          reposo.push(t - previo);
          if (reposo.length > muestras) reposo.shift();
        }
        return null;
      }
      gesto.tiempos.push(t);
      if (cambia) {
        gesto.ultimo = gesto.tiempos.length - 1;
        gesto.a = veces;
        return null;
      }
      if (dedos || t - gesto.tiempos[gesto.ultimo] < finMs) return null;
      const g = gesto;
      gesto = null;
      vecesAntes = veces;
      const r = resumirFotogramas(g.tiempos.slice(0, g.ultimo + 2), this.periodo());
      return r && r.n >= MINIMO ? { ...r, tipo: g.tipo, de: g.de, a: g.a } : null;
    }
  };
}
