/**
 * Poner los valores sin suavizar cuando no los mueve una mano.
 *
 * El suavizado de los mandos es para la mano. Hay dos marcas, y las dos las miran `setParamSmooth`, los osciladores y los
 * mensajes a los worklets:
 *
 * - `true`, mientras se carga un patch o se reinicia todo: el volumen está bajado y no hay nada que cuidar. La lleva
 *   `conElSonidoBajado` (core/engine.js).
 * - `MOMENTO`, con el sonido puesto: deshacer, rehacer, un paso de un tutorial, reiniciar un mando, un módulo o un panel.
 *   La altura, el corte de un filtro y las tensiones van de golpe; lo que cambia lo fuerte que suena, en `FUNDIDO_S`,
 *   que no se nota y sin él chasca (design/coste/LEEME.md, F1i6).
 */
import { estaCallado, horaDelParametro, tienePedidos } from './aSuHora.js';

export const MOMENTO = 'momento';

/** Lo que dura el fundido de un nivel que no mueve una mano (s), y su constante de tiempo en los que van por ella. */
export const FUNDIDO_S = 0.005;
export const FUNDIDO_TAU_S = 0.0012;

let marca = false;
/** Cuántas veces se ha puesto la marca. */
let veces = 0;
/** Las órdenes de `alMomento` a la espera de que acabe el cambio; null, fuera de él. */
let cola = null;

/**
 * Dentro de `alMomento` guarda la orden para darla con las demás, y dice si la ha guardado. Aplicar un patch entero lleva
 * tiempo, y el sonido sigue mientras: dadas según salen, las bandas del banco llegaban hasta 30 ms unas detrás de otras.
 * @param {() => void} orden
 */
export function aLaVez(orden) {
  if (!cola || marca !== MOMENTO) return false;
  cola.push(orden);
  return true;
}

export const deGolpe = () => marca;
export const setDeGolpe = (si) => { marca = si === MOMENTO ? MOMENTO : !!si; if (marca) veces++; };
/** Cambia cada vez que se hace algo que no es de una mano: para quien solo mira de tanto en tanto (sala/enlaceSynthi.js). */
export const vecesDeGolpe = () => veces;

/**
 * Hace un cambio que no es de una mano, para que llegue ya. `cambiar` ha de ser síncrono: así ningún gesto puede caer en
 * medio y llevarse la marca.
 * @template T
 * @param {() => T} cambiar
 * @returns {T}
 */
export function alMomento(cambiar) {
  if (marca) return cambiar();
  marca = MOMENTO;
  veces++;
  const ordenes = cola = [];
  try {
    return cambiar();
  } finally {
    cola = null;
    marca = MOMENTO;
    try { for (const orden of ordenes) orden(); } finally { marca = false; }
  }
}

/**
 * Los mandos de un módulo que despierta: de golpe, haya o no un cambio en marcha. Dormido no sonaba, y si su mando se movió
 * entretanto, con suavizado se le oiría bajar desde donde estaba (un ruido que se dejó fuerte entraba con un golpe).
 * @param {() => void} poner - síncrono
 */
export function sinSuavizar(poner) {
  const antes = marca;
  marca = true;
  try { poner(); } finally { marca = antes; }
}

/** Deja el parámetro en su valor ya, quitando lo que tuviera pedido. */
export function ponerDeGolpe(param, valor, ctx) {
  if (estaCallado() || aLaVez(() => ponerDeGolpe(param, valor, ctx))) return;
  // Un módulo que despierta se pone al día, y lo que ya tenía entregado para después sigue
  const despierta = marca === true && tienePedidos(param, ctx);
  const cuando = horaDelParametro(param, ctx, { conservar: despierta }) ?? ctx.currentTime;
  if (!despierta) param.cancelScheduledValues(cuando);
  param.setValueAtTime(valor, cuando);
}
