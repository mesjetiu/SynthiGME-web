/**
 * Lo que queda libre de la ventana, sin la franja de la cámara. Solo cuenta donde la página pinta debajo de ella
 * (la aplicación de Android y la web instalada a pantalla completa); en lo demás, es la ventana entera.
 *
 * Los márgenes los da el CSS (`--libre-*`, en main.css), que es quien los conoce.
 */
const LADOS = ['top', 'right', 'bottom', 'left'];

/** @returns {{ top: number, right: number, bottom: number, left: number }} en px */
export function margenesDeLaCamara() {
  const estilo = typeof getComputedStyle === 'function' ? getComputedStyle(document.documentElement) : null;
  return Object.fromEntries(LADOS.map((l) => [l, parseFloat(estilo?.getPropertyValue?.(`--libre-${l}`)) || 0]));
}

/** @returns {{ x: number, y: number, x1: number, y1: number, ancho: number, alto: number }} en px de la ventana */
export function zonaLibre() {
  const m = margenesDeLaCamara();
  const [x1, y1] = [window.innerWidth - m.right, window.innerHeight - m.bottom];
  return { x: m.left, y: m.top, x1, y1, ancho: x1 - m.left, alto: y1 - m.top };
}

/** El sitio más cercano al pedido en que algo de ese tamaño cabe entero; si no cabe, contra arriba y la izquierda. */
export function dentroDeLoLibre(x, y, ancho, alto, borde = 0) {
  const z = zonaLibre();
  return {
    x: Math.max(z.x + borde, Math.min(z.x1 - ancho - borde, x)),
    y: Math.max(z.y + borde, Math.min(z.y1 - alto - borde, y))
  };
}

/** Un menú pequeño: hacia el otro lado del dedo si por el suyo no cabe, y siempre entero en lo libre. */
export function sitioDeMenu(x, y, ancho, alto, borde = 0) {
  const z = zonaLibre();
  return dentroDeLoLibre(x + ancho > z.x1 ? x - ancho : x, y + alto > z.y1 ? y - alto : y, ancho, alto, borde);
}

/**
 * Avisa cuando cambia el tamaño de la ventana o el lado de la cámara: al darle media vuelta al móvil, la ventana
 * mide lo mismo y no hay `resize`.
 */
export function alCambiarLoLibre(avisar) {
  window.addEventListener('resize', avisar);
  if (typeof ResizeObserver !== 'function') return;
  const testigo = document.createElement('div');
  testigo.className = 'testigo-de-la-camara';
  testigo.setAttribute('aria-hidden', 'true');
  document.body.append(testigo);
  new ResizeObserver(avisar).observe(testigo);
}
