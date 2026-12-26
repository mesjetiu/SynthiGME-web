/**
 * Dibuja lo que se mueve en la pantalla de carga (utils/vidaDeCarga.js) sin la página, que está ocupada cargando:
 * ella solo dice qué panel ha llegado y hasta dónde va la carga (ui/pantallaCarga.js). Se acaba con ella.
 *
 * Recibe {lienzo, inclinacion, dura}, {medidas}, {panel}, {parte} y {cierra}, juntos o sueltos; y dice 'listo' con el
 * primer fotograma pintado. Lo compila scripts/build.mjs en un solo fichero.
 */

import { crearVida } from '../utils/vidaDeCarga.js';
import { calcularMueble } from '../utils/muebleGeometry.js';

const ahora = () => performance.now() / 1000;
const siguiente = self.requestAnimationFrame ? (f) => self.requestAnimationFrame(f) : (f) => setTimeout(f, 16);
let vida = null;
let ctx = null;
let andando = false;
let ultimo = -1;

/**
 * Treinta por segundo, que en pantallas de 120 serían ciento veinte: la página no lo nota, pero el equipo sí, y con
 * dos núcleos y sin gráfica, a sesenta la espera se alargaba un 3 % (design/primera-visita/coste_carga.mjs).
 */
const CADA = 1 / 30;

function fotograma() {
  const t = ahora();
  // Con algo de manga: el turno no llega nunca clavado
  if (t - ultimo > CADA - 0.005) {
    vida.pintar(ctx, t);
    ultimo = t;
  }
  siguiente(fotograma);
}

self.onmessage = ({ data }) => {
  const { lienzo, inclinacion, dura, medidas, panel, parte, cierra } = data;
  if (lienzo) {
    ctx = lienzo.getContext('2d');
    vida = crearVida(calcularMueble({ inclinacion }));
    vida.calentar(ahora(), dura);
  }
  if (medidas) {
    // Cambiar el tamaño lo borra: solo si es otro
    if (ctx.canvas.width !== medidas.ancho) ctx.canvas.width = medidas.ancho;
    if (ctx.canvas.height !== medidas.alto) ctx.canvas.height = medidas.alto;
    vida.medir(medidas);
  }
  if (panel) vida.llegar(panel, ahora());
  if (parte !== undefined) vida.avanzar(parte);
  if (cierra) vida.cerrar(ahora());
  if (medidas && !andando) {
    andando = true;
    fotograma();
    self.postMessage('listo');
  }
};
