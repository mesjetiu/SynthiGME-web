/**
 * Con dos dedos la página no crece: lo impide `touch-action` en el `html` (main.css). Pero si ya está agrandada
 * (Safari lo hace al escribir en una casilla de letra pequeña, y el navegador guarda la escala al recargar),
 * hay que poder devolverla a su sitio con los dedos: mientras tanto, se les deja.
 *
 * @module navigation/paginaAgrandada
 */

/** Por debajo de esto, la escala es la suya: los navegadores no siempre vuelven a 1 justo. */
const AGRANDADA = 1.01;

/** @returns {() => void} para dejar de mirar */
export function vigilarPaginaAgrandada(vista = globalThis.visualViewport, raiz = globalThis.document?.documentElement) {
  if (!vista) return () => {};
  const mirar = () => raiz.classList.toggle('pagina-agrandada', vista.scale > AGRANDADA);
  mirar();
  vista.addEventListener('resize', mirar);
  return () => vista.removeEventListener('resize', mirar);
}
