// La escena de las páginas de prueba de techo: dónde va cada pieza del mueble
// y cada panel, con la misma cuenta que la aplicación (utils/muebleGeometry.js)
// y la inclinación y la luz por defecto. Módulo puro: lo usa generar.mjs para
// escribir src/pruebas/techo/escena.json y lo fija tests/tools/pruebasTecho.test.js.
import { calcularMueble, veloDeLuz } from '../../../src/assets/js/utils/muebleGeometry.js';
import { PROPORCIONES_MUEBLE } from '../../../src/assets/js/utils/muebleProporciones.js';

/** Lado, en px, de cada nivel de detalle de un panel (cuadrado). */
export const NIVELES_PANEL = [512, 1024, 2048];
/** Ancho, en px, de cada nivel de las piezas del mueble (armario, pupitre, reposabrazos). */
export const NIVELES_MUEBLE = [2048, 4096];

const r3 = (v) => Math.round(v * 1000) / 1000;

/**
 * @returns {{ancho:number, alto:number, luz:number, pupitre:Object, piezas:Array}}
 *   `piezas`, en el orden en que se pintan. Cada una: su caja (x, y, w, h, en
 *   px del mueble a escala 1), `plano` ('frente': tal cual; 'pupitre': la caja
 *   es la del pupitre desplegado y se inclina con `pupitre`) y sus `niveles`
 *   ({ px: ancho de la imagen, f: fichero }).
 */
export function describirEscena({ proporciones = PROPORCIONES_MUEBLE } = {}) {
  const m = calcularMueble({ proporciones });
  const a = m.inclinacion * Math.PI / 180;
  const luz = proporciones.luzArmario.porDefecto;
  const niveles = (id, lista) => lista.map(px => ({ px, f: `img/${id}-${px}.webp` }));
  const piezas = [];
  const pieza = (id, c, plano, lista, velo = false) => piezas.push({
    id, plano, velo, x: r3(c.x), y: r3(c.y), w: r3(c.ancho), h: r3(c.alto), niveles: niveles(id, lista)
  });

  pieza('armario', m.piezas.armario, 'frente', NIVELES_MUEBLE, true);
  for (const [id, h] of Object.entries(m.huecos)) if (!h.pupitre) pieza(id, h, 'frente', NIVELES_PANEL, true);
  pieza('pupitre', m.piezas.pupitre, 'pupitre', NIVELES_MUEBLE);
  for (const [id, h] of Object.entries(m.huecos)) if (h.pupitre) pieza(id, h, 'pupitre', NIVELES_PANEL);
  // El reposabrazos cuelga vertical del borde de delante del pupitre: de frente,
  // agrandado k hacia el origen (transformReposabrazosPlano, ya aplicada aquí)
  const re = m.piezas.reposabrazos;
  const k = m.ensanche;
  const dy = m.altoPupitre * (Math.cos(a) - 1);
  pieza('reposabrazos', {
    x: m.origen.x + (re.x - m.origen.x) * k,
    y: m.origen.y + (re.y - m.origen.y) * k + dy * k,
    ancho: re.ancho * k,
    alto: re.alto * k
  }, 'frente', NIVELES_MUEBLE);

  return {
    ancho: r3(m.anchoTotal),
    alto: r3(m.altoTotal),
    luz,
    velo: Math.round(veloDeLuz(luz) * 1e4) / 1e4,
    // perspective(P) rotateX(grados) con el origen en (ox, oy): la del pupitre
    pupitre: { ox: r3(m.origen.x), oy: r3(m.origen.y), grados: m.inclinacion, perspectiva: m.perspectiva, ensanche: r3(k) },
    piezas
  };
}
