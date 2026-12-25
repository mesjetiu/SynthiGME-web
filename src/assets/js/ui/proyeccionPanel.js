/**
 * Dónde cae en la ventana algo de un panel: en el lienzo de la vista general, en perspectiva o de cerca, en la vista plana
 * y en su propia ventana. Lo usan el aro de los tutoriales, la llave y la caja de conexiones, que van por encima de todo.
 */

import { hibridaActiva, getVistaHibrida } from './vistaHibrida.js';
import { geometriaVista, getAplanado, isVistaMueble } from '../utils/muebleState.js';
import { LADO, conSuRelieve, esquinasDelTeclado, esquinasEnElLienzo } from '../tutoriales/sitio.js';
import { ID_TECLADO, anchoDe, cajaSuelta, suelto } from '../tutoriales/aparte.js';

/**
 * Cómo pasar de px de un panel a esquinas en la ventana, ahora mismo.
 * @param {string} panel o el teclado doble (tutoriales/aparte.js)
 * @param {number} [sobresale] lo que sobresale lo señalado, px del panel
 * @returns {{escala: number, de: Function, objeto: Function}|null} `objeto`, contando su relieve
 */
export function proyeccionDe(panel, sobresale = 0) {
  if (isVistaMueble() && !suelto(panel)) {
    const t = window.__synthViewTransform;
    if (!t) return null;
    const vista = { s: t.scale, x: t.offsetX, y: t.offsetY };
    const { g } = geometriaVista();
    if (panel === ID_TECLADO) {
      const de = (caja) => esquinasDelTeclado(g, caja, vista);
      return { escala: g.piezas.teclado.ancho * vista.s / anchoDe(panel), de, objeto: de };
    }
    const alto = hibridaActiva() ? sobresale : 0;
    return {
      escala: g.huecos[panel].ancho * vista.s / LADO,
      de: (caja) => esquinasEnElLienzo(g, panel, caja, vista),
      objeto: (caja) => conSuRelieve(g, panel, caja, vista, { alto, aplanado: getAplanado() })
    };
  }
  const r = cajaSuelta(panel);
  if (!(r?.width > 0)) return null;
  const k = r.width / anchoDe(panel);
  const de = (c) => [[c.x, c.y], [c.x + c.w, c.y], [c.x + c.w, c.y + c.h], [c.x, c.y + c.h]]
    .map(([x, y]) => ({ x: r.left + x * k, y: r.top + y * k }));
  return { escala: k, de, objeto: de };
}

/**
 * Llama a `colocar` cada vez que un panel puede haberse movido: el lienzo lo avisa en el mismo fotograma en que se pinta;
 * fuera de él no avisa nadie, y hay que mirar en cada uno.
 * @returns {() => void} para dejar de seguirlo
 */
export function seguirPanel(panel, colocar) {
  const dejar = getVistaHibrida()?.escuchar('cambio', colocar);
  window.addEventListener('resize', colocar);
  let raf = 0;
  const mirar = () => {
    if (!hibridaActiva() || suelto(panel)) colocar();
    raf = requestAnimationFrame(mirar);
  };
  raf = requestAnimationFrame(mirar);
  return () => {
    dejar?.();
    cancelAnimationFrame(raf);
    window.removeEventListener('resize', colocar);
  };
}
