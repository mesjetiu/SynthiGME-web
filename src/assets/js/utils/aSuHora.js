/**
 * Órdenes al sonido con hora: un cambio que se sabe de antemano (una sesión que se reproduce) se entrega con la hora del
 * reloj del sonido a la que toca, y sale puntual aunque entonces la página esté ocupada dibujando.
 *
 * Lo miran quienes llevan los valores al sonido: `setParamSmooth`, `ponerDeGolpe`, `moverOscilador` y
 * `sendWorkletMessage`. Lo que va a un worklet por mensaje lleva su `hora`, y el worklet lo guarda hasta entonces.
 *
 * @module utils/aSuHora
 */

/** Hora (s) de lo que se está entregando; null, para ya. */
let hora = null;
let callado = false;
/** De cada AudioParam, la última hora que tiene pedida (s). */
const pedidos = new Map();
/** Los worklets a los que se ha entregado algo. */
const nodos = new Set();

/** Hace un cambio para que se oiga a esa hora. `cambiar` ha de ser síncrono. */
export function aSuHora(cuando, cambiar) {
  const antes = hora;
  hora = cuando;
  try { return cambiar(); } finally { hora = antes; }
}

/** Hace un cambio que el sonido ya tiene entregado: se ve y se apunta, y al sonido no se le dice nada. */
export function sinSonar(cambiar) {
  const antes = callado;
  callado = true;
  try { return cambiar(); } finally { callado = antes; }
}

export const estaCallado = () => callado;
export const horaPedida = () => hora;

/**
 * La hora a la que ha de ir este cambio de un parámetro, o null si es para ya. Lo que es para ya manda: quita lo que
 * hubiera entregado para después, salvo al despertar un módulo (`conservar`), que solo lo pone al día.
 */
export function horaDelParametro(param, ctx, { conservar = false } = {}) {
  const ahora = ctx.currentTime;
  if (hora !== null) {
    const cuando = Math.max(hora, ahora);
    pedidos.set(param, cuando);
    return cuando;
  }
  if (!conservar && pedidos.has(param)) {
    if (pedidos.get(param) > ahora) param.cancelScheduledValues(ahora);
    pedidos.delete(param);
  }
  return null;
}

/** ¿Tiene algo entregado para después? */
export const tienePedidos = (param, ctx) => pedidos.get(param) > ctx.currentTime;

/** El mensaje, con su hora si la lleva. */
export function conHora(node, mensaje) {
  if (hora === null) return mensaje;
  nodos.add(node);
  return { ...mensaje, hora };
}

/** Anula todo lo entregado que aún no ha sonado. */
export function anularLoEntregado(ctx) {
  for (const [param, cuando] of pedidos) if (ctx && cuando > ctx.currentTime) param.cancelScheduledValues(ctx.currentTime);
  pedidos.clear();
  for (const node of nodos) node.port?.postMessage({ type: 'anular' });
  nodos.clear();
}
