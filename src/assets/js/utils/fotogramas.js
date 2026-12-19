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

/** Cuántos fotogramas largos se apuntan de un gesto, por orden de lo que tardaron. */
export const CUANTOS_LARGOS = 4;

/**
 * En qué momento del gesto cae cada fotograma largo, del peor al menos malo. El 1 es el
 * de empezar: lo que tarda el siguiente en llegar desde que la vista se mueve.
 * @param {number[]} tiempos
 * @param {number} ref el periodo con el que se ha resumido el gesto
 * @returns {{n: number, ms: number, desde: number}[]} `desde`: su instante, para cruzarlo con lo que hacía la página
 */
export function cualesLargos(tiempos, ref) {
  const d = [];
  for (let i = 1; i < tiempos.length; i++) d.push({ n: i, ms: tiempos[i] - tiempos[i - 1], desde: tiempos[i - 1] });
  return d.filter(v => v.ms > ref * LARGO).sort((a, b) => b.ms - a.ms).slice(0, CUANTOS_LARGOS);
}

/**
 * En qué se fue un fotograma largo, con lo que dice el navegador (long-animation-frame:
 * solo los de más de 50 ms, y solo Chrome). Lo que no está ahí no es del hilo principal:
 * es pintar los trozos de la página, subirlos y la tarjeta gráfica.
 * @param {{ms: number, desde: number}} largo
 * @param {{startTime: number, duration: number, renderStart: number, styleAndLayoutStart: number}[]} entradas
 * @returns {{js: number, pagina: number, fuera: number, quien?: {que: string, ms: number}, sinScript?: number}|null} ms;
 *   null si el navegador no dice nada de él. `quien`: lo más largo que se ejecutó, con el
 *   nombre que le da el navegador (FileReader.onload, TimerHandler:setTimeout…). `sinScript`: lo
 *   que de «js» no es de ninguno; el hilo estaba esperando a la tarjeta o recogiendo memoria
 */
export function repartoDeLargo({ ms, desde }, entradas) {
  const hasta = desde + ms;
  const dentro = (a, b) => Math.max(0, Math.min(b, hasta) - Math.max(a, desde));
  let js = 0;
  let pagina = 0;
  let quien = null;
  let deScripts = null;
  for (const e of entradas) {
    const fin = e.startTime + e.duration;
    // Sin renderStart no llegó a pintar: todo es JavaScript
    const estilos = e.styleAndLayoutStart || fin;
    js += dentro(e.startTime, estilos);
    pagina += dentro(estilos, fin);
    if (e.scripts) deScripts ??= 0;
    for (const s of e.scripts || []) {
      const suyo = dentro(s.startTime, s.startTime + s.duration);
      deScripts += dentro(s.startTime, Math.min(s.startTime + s.duration, estilos));
      if (suyo > (quien?.ms || 0)) quien = { que: s.invoker || s.invokerType || '?', ms: suyo };
    }
  }
  return js + pagina > 0 ? {
    js, pagina, fuera: Math.max(0, ms - js - pagina), ...(quien && { quien }),
    ...(deScripts !== null && { sinScript: Math.max(0, js - deScripts) })
  } : null;
}

/** Por debajo de esto (ms), lo que no es de ningún script no explica nada. */
const SIN_SCRIPT_MIN = 20;

/** Los fotogramas largos de un gesto, para copiar. */
export function lineaDeLargos({ cuales = [], n }) {
  if (!cuales.length) return '';
  const r = Math.round;
  return `largos: ${cuales.map(c => `el ${c.n} de ${n}, ${r(c.ms)} ms${
    c.reparto ? ` (${r(c.reparto.js)} JS, ${r(c.reparto.pagina)} estilos y pintado, ${r(c.reparto.fuera)} fuera${
      c.reparto.quien ? `; lo más largo, ${c.reparto.quien.que.slice(0, 60)} ${r(c.reparto.quien.ms)}` : ''}${
      c.reparto.sinScript >= SIN_SCRIPT_MIN ? `; ${r(c.reparto.sinScript)} sin script: la tarjeta o la memoria` : ''})` : ''}`).join(' · ')}`;
}

/**
 * Lo que tarda la vista en salir detrás de los dedos, que los fotogramas no dicen: un arrastre que
 * empieza en un mando espera a saber que no es un toque, y un zoom puede encontrarse la tarjeta
 * ocupada. Con dos dedos se cuenta desde que se posa el segundo.
 */
export function crearSalida() {
  const dedos = new Map();             // id → dónde estaba al empezar la cuenta, y dónde está
  let d = null;                        // { en, t, movido: cuándo se movió uno, px: lo que más }
  let salida = null;
  return {
    posar({ id = 0, t, x, y, en, primero }) {
      if (primero) dedos.clear();
      for (const p of dedos.values()) [p.x0, p.y0] = [p.x, p.y];
      dedos.set(id, { x0: x, y0: y, x, y });
      salida = null;
      d = dedos.size > 2 ? null : { en: primero ? en : 'dos dedos', t, movido: 0, px: 0 };
    },
    mover({ id = 0, t, x, y }) {
      const p = dedos.get(id);
      if (!p) return;
      [p.x, p.y] = [x, y];
      if (!d) return;
      d.px = Math.max(d.px, Math.hypot(x - p.x0, y - p.y0));
      if (!d.movido && d.px > 0) d.movido = t;
    },
    levantar(id = 0) { dedos.delete(id); d = null; },
    /** La vista ha cambiado en este fotograma: la primera vez con los dedos puestos, es la salida. */
    vista(t) {
      if (!d?.movido) return;
      salida = { en: d.en, ms: Math.max(0, t - d.t), trasMoverse: Math.max(0, t - d.movido), px: d.px };
      d = null;
    },
    /** La del gesto que acaba; una sola vez. */
    recoger() { const s = salida; salida = null; return s; }
  };
}

/** La salida de un gesto, para copiar. */
export function lineaDeSalida({ salida }) {
  if (!salida) return '';
  const r = Math.round;
  const dos = salida.en === 'dos dedos';
  return `${dos ? 'con dos dedos' : `empieza en ${salida.en}`}: la vista sale a los ${r(salida.ms)} ms del ${dos ? 'segundo toque' : 'toque'}, ${r(salida.trasMoverse)} ms tras moverse el dedo, que ya iba por ${r(salida.px)} px`;
}

/** Los paneles que en el gesto iban vivos y enteros, no en su textura: cuestan mucho más. */
export function lineaDeVivosEnMarcha({ vivos = [] }) {
  return vivos.length ? `en marcha, en vivo: ${vivos.join(', ')}` : '';
}

/** Cómo llegó lo vivo al parar: y, si fue por bandas tras un zoom, en cuántas tandas y la mayor. */
export function lineaDeLoVivo({ paneles, ms, tandas, mayor }) {
  return `al parar: ${paneles} ${paneles === 1 ? 'panel vivo' : 'paneles vivos'} en ${Math.round(ms)} ms`
    + (tandas ? ` (${tandas} tandas, la mayor de ${Math.round(mayor)} ms)` : '');
}

/** La textura de un panel, al día tras mover un mando: cuánto después de soltarlo, y el paso que más paró la página. */
export function lineaDelTrozo({ trozos, ms, mayor, tarjeta }) {
  return `tras el mando: textura al día en ${Math.round(ms)} ms (${trozos > 1 ? `${trozos} trozos, ` : ''}paso mayor ${Math.round(mayor)} ms`
    + `${tarjeta === undefined ? '' : `, tarjeta ${Math.round(tarjeta)} ms`})`;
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
    + (r.cuales?.length ? ` (el ${r.cuales[0].n})` : '')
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
      const tiempos = g.tiempos.slice(0, g.ultimo + 2);
      const r = resumirFotogramas(tiempos, this.periodo());
      return r && r.n >= MINIMO ? { ...r, tipo: g.tipo, de: g.de, a: g.a, cuales: cualesLargos(tiempos, r.periodo) } : null;
    }
  };
}
