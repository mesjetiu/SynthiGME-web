/**
 * Esperar, al abrir el primer sonido, a que el motor deje de ir con retraso.
 *
 * La primera vez que suena cada módulo, el navegador tarda en calcularlo mucho más que después. En un aparato justo y con un
 * colchón corto, el motor se queda atrás y el principio sale a trozos. `conElSonidoBajado` (core/engine.js) tiene entonces el
 * volumen bajado: aquí se le dice cuándo ha alcanzado el retraso. Solo el primer sonido de cada contexto, y solo al abrirlo.
 *
 * El retraso se mide mirando cuánto se separa el reloj del sonido, que avanza al calcular, del del ordenador. En hora, la
 * separación sube y baja un colchón; de dos en adelante hay huecos (design/coste/LEEME.md). El contador de huecos del navegador
 * no sirve para esto, que se pone al día una vez por segundo: solo dice que es un Chromium de los que se han medido. En
 * los demás no se espera nada, y en Firefox el reloj se atrasa solo con que la página esté ocupada.
 */

import { SE_TOCA } from './calentar.js';

/** Cada cuánto se mira, ya abierto (ms). */
const MIRAR_MS = 10;
/** Desde cuántos colchones de separación se da por atrasado: antes de los dos en que se pierde algo. */
const ATRASADO = 1.5;
/** Lo que ha de ir en hora: si no se ha atrasado nunca, colchón y medio, y no más de esto (ms); si se ha atrasado, cuatro, y no más de un cuarto de segundo. */
const LIMPIO = 1.5, LIMPIO_MS = 150, TRAS_ATRASARSE = 4, TRAS_ATRASARSE_MS = 250;
/**
 * Con la separación quieta este tiempo (ms), sin moverse más que estos colchones, también está en hora: lo que se había apuntado
 * antes ya no valía. No puede ser mucho menos: un motor que va al límite se queda medio segundo largo igual de atrasado, dando huecos.
 */
const QUIETO_MS = 1000, SE_MUEVE = 1.35;
/** Al llegar aquí el volumen vuelve, vaya como vaya (ms). */
export const TOPE_MS = 2500;
/** Con cuánto adelanto, además de un colchón, se dice que el volumen ya puede volver a su hora (ms). */
const ANTES_MS = 60;
/** Mientras no se abre nada, cuatro miradas por segundo; vale lo visto en los últimos diez a veinte segundos, que los dos relojes no son iguales. */
const DE_FONDO_MS = 250, TANDA = 40;

/** Por contexto: lo menos que se ha separado, en la tanda de antes y en esta. */
const vigilados = new WeakMap();
/** La espera de ahora: cómo acabarla. */
let acabarla = null;

const separacion = (ctx) => performance.now() - 1000 * ctx.currentTime;

/**
 * Empieza a apuntar cuándo va en hora ese contexto, hasta que se abra el primer sonido. Sin con qué medirlo, no hace nada.
 * @param {AudioContext} ctx
 */
export function vigilarElRetraso(ctx) {
  if (!ctx?.playbackStats || !(ctx.baseLatency > 0) || vigilados.has(ctx)) return;
  const v = { antes: Infinity, ahora: Infinity, van: 0, reloj: null };
  vigilados.set(ctx, v);
  const mirar = () => {
    v.ahora = Math.min(v.ahora, separacion(ctx));
    if (++v.van % TANDA === 0) { v.antes = v.ahora; v.ahora = Infinity; }
  };
  const seguir = () => {
    clearInterval(v.reloj);
    // Parado, su reloj no anda y el del ordenador sí: lo de antes no vale
    v.antes = v.ahora = Infinity;
    v.reloj = ctx.state === 'running' ? setInterval(mirar, DE_FONDO_MS) : null;
    v.reloj?.unref?.();
  };
  v.dejar = () => { clearInterval(v.reloj); ctx.removeEventListener('statechange', seguir); };
  ctx.addEventListener('statechange', seguir);
  seguir();
}

/** ¿Es el primer sonido que se abre en ese contexto, y se puede medir? Preguntarlo lo gasta: el siguiente ya no espera. */
export function esElPrimero(ctx) {
  const v = vigilados.get(ctx);
  if (!v?.dejar) return false;
  v.dejar();
  v.dejar = null;
  return true;
}

/**
 * Espera a que el motor vaya en hora. Se llama con el sonido recién puesto, y nunca lanza ni pasa de `TOPE_MS`.
 * Acaba en el acto si se toca una tecla o un mando, si llega algo de fuera (`dejarDeEsperar`), si se para el motor o si se
 * esconde la página, donde los relojes van a saltos.
 *
 * Con `preparar`, en hora ya, se le llama antes de volver: contesta a qué hora del contexto empieza lo que se ha de oír desde el
 * principio, o nada. El volumen lo espera, pero si algo corta la espera, vuelve en el acto. Si se corta antes, no se le llama.
 * @param {AudioContext} ctx
 * @param {() => number|undefined} [preparar]
 * @returns {Promise<number|undefined>} esa hora, si se ha llegado a ella
 */
export function ponerseAlDia(ctx, preparar) {
  acabarla?.();
  return new Promise((acaba) => {
    const { antes, ahora } = vigilados.get(ctx), empieza = performance.now(), colchon = 1000 * ctx.baseLatency, visto = [];
    let enHora = Math.min(antes, ahora), atrasado = null, reloj = null;
    const acabar = (hora) => {
      if (acabarla !== cortar) return;
      acabarla = null;
      clearTimeout(reloj);
      window.removeEventListener('pointerdown', baja, { capture: true });
      window.removeEventListener('keydown', tecla, { capture: true });
      document.removeEventListener('visibilitychange', cortar);
      acaba(hora);
    };
    const cortar = () => acabar();
    const baja = (e) => { if (e.target?.closest?.(SE_TOCA)) acabar(); };
    const tecla = (e) => { if (!e.repeat) acabar(); };
    const quieto = (t) => {
      while (visto.length && visto[0][0] < t - QUIETO_MS) visto.shift();
      if (t < QUIETO_MS || visto.length < 10) return false;
      const s = visto.map(x => x[1]);
      return Math.max(...s) - Math.min(...s) < SE_MUEVE * colchon;
    };
    const mirar = () => {
      const t = performance.now() - empieza, s = separacion(ctx);
      visto.push([t, s]);
      enHora = Math.min(enHora, s);
      if (s - enHora > ATRASADO * colchon) atrasado = t;
      const limpio = atrasado === null ? t >= Math.min(LIMPIO * colchon, LIMPIO_MS) : t - atrasado >= Math.min(TRAS_ATRASARSE * colchon, TRAS_ATRASARSE_MS);
      if (ctx.state !== 'running' || document.hidden) return acabar();
      if (!limpio && t < TOPE_MS && !quieto(t)) { reloj = setTimeout(mirar, MIRAR_MS); return; }
      const hora = preparar?.();
      if (!hora) return acabar();
      // Lo justo para que el volumen se pida antes de que se calcule esa hora
      reloj = setTimeout(() => acabar(hora), 1000 * (hora - ctx.currentTime) - colchon - ANTES_MS);
    };
    acabarla = cortar;
    window.addEventListener('pointerdown', baja, { capture: true });
    window.addEventListener('keydown', tecla, { capture: true });
    document.addEventListener('visibilitychange', cortar);
    mirar();
  });
}

/** Que el volumen vuelva ya. Lo llama lo que llega de fuera (MIDI, OSC, la sala); si no se espera nada, no hace nada. */
export function dejarDeEsperar() {
  acabarla?.();
}
