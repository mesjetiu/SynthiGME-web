/**
 * Geometría del mueble del Synthi 100 (vista general «mueble»).
 *
 * Módulo puro: sin DOM. Dadas las proporciones (muebleProporciones.js, que
 * genera design/mueble/generar_mueble.py desde design/mueble/proporciones.json)
 * y la inclinación del pupitre, calcula dónde va cada pieza y cada panel, y la
 * transformación CSS que pone el pupitre en perspectiva.
 *
 * Coordenadas: px de la web a escala 1 (un panel = 760 de ancho; su alto, el
 * de su placa: `altos` de las proporciones), origen arriba a la izquierda del
 * mueble. Cada fila (armario, pupitre) mide lo que su panel más alto, y los
 * paneles van arrimados arriba: al riel del armario y al fondo del pupitre. El pupitre se da «desplegado» (como si estuviera
 * vertical, debajo de la regleta) y se inclina con una sola transformación,
 * la misma para todas sus piezas: perspective(P) rotateX(a) con el origen en
 * el centro de su borde de arriba. Así las matrices, el cuero y el panel 7
 * son un único plano con un único punto de fuga, como en la foto.
 *
 * El borde de delante del pupitre, al acercarse, se ensancha: el mueble
 * proyectado es más ancho que el armario. `margenX` es lo que sobresale por
 * cada lado; todo se desplaza eso a la derecha para que nada quede en x < 0.
 *
 * Estudio: module_research/mueble/estudio.md
 */

import { PROPORCIONES_MUEBLE } from './muebleProporciones.js';

/** Paneles del armario (de frente) y del pupitre (inclinados), por columna. */
export const PANELES_ARMARIO = ['panel-1', 'panel-2', 'panel-3', 'panel-4'];
export const PANELES_PUPITRE = { 'panel-5': 0, 'panel-6': 2, 'panel-output': 3 };

const RAD = Math.PI / 180;

/** Recorta la inclinación al intervalo permitido; si no es un número, la de por defecto. */
export function normalizarInclinacion(grados, prop = PROPORCIONES_MUEBLE) {
  const { porDefecto, min, max } = prop.inclinacion;
  const g = Number(grados);
  if (!Number.isFinite(g)) return porDefecto;
  return Math.min(max, Math.max(min, Math.round(g)));
}

/**
 * Calcula el mueble entero para una inclinación.
 * @param {Object} [opciones]
 * @param {number} [opciones.inclinacion] grados (0 = pupitre vertical)
 * @param {Object} [opciones.proporciones] tabla de proporciones (por defecto, la generada)
 */
export function calcularMueble({ inclinacion, proporciones = PROPORCIONES_MUEBLE } = {}) {
  const p = proporciones;
  const a = normalizarInclinacion(inclinacion ?? p.inclinacion.porDefecto, p) * RAD;
  const P = p.perspectiva;
  const sep = p.separador.madera * 2 + p.separador.canal;
  const paso = p.panel + sep;
  const ancho = p.costado * 2 + p.panel * 4 + sep * 3;
  const alto = (id) => p.altos?.[id] ?? p.panel;
  const filaArmario = Math.max(...PANELES_ARMARIO.map(alto));
  const filaPupitre = Math.max(...Object.keys(PANELES_PUPITRE).map(alto));

  // Armario, de arriba abajo
  const yFranja = p.tapa;
  const yPaneles = yFranja + p.franja;
  const yRiel = yPaneles + filaArmario;
  const yRegleta = yRiel + p.riel;
  const yPupitre = yRegleta + p.regleta;
  const altoPupitre = p.pupitre.bordeFondo + filaPupitre + p.pupitre.bordeFrente;

  // Lo que se acerca el borde de delante y cuánto se agranda
  const zFrente = altoPupitre * Math.sin(a);
  const k = P / (P - zFrente);
  const margenX = Math.max(0, (ancho / 2) * (k - 1));
  const anchoTotal = ancho + margenX * 2;
  const yFrenteProyectado = yPupitre + altoPupitre * Math.cos(a) * k;
  const altoTotal = yFrenteProyectado + p.reposabrazos * k;

  const origen = { x: margenX + ancho / 2, y: yPupitre };
  const columnaX = (col) => margenX + p.costado + col * paso;

  const huecos = {};
  PANELES_ARMARIO.forEach((id, col) => {
    huecos[id] = { x: columnaX(col), y: yPaneles, ancho: p.panel, alto: alto(id), pupitre: false };
  });
  for (const [id, col] of Object.entries(PANELES_PUPITRE)) {
    huecos[id] = {
      x: columnaX(col), y: yPupitre + p.pupitre.bordeFondo,
      ancho: p.panel, alto: alto(id), pupitre: true
    };
  }

  const piezas = {
    armario: { x: margenX, y: 0, ancho, alto: yPupitre },
    pupitre: { x: margenX, y: yPupitre, ancho, alto: altoPupitre, pupitre: true },
    reposabrazos: { x: margenX, y: yPupitre + altoPupitre, ancho, alto: p.reposabrazos }
  };

  const grados = a / RAD;
  return {
    inclinacion: grados,
    perspectiva: P,
    ancho, anchoTotal, altoTotal, margenX,
    yPupitre, altoPupitre, ensanche: k,
    origen, huecos, piezas,
    /** Transformación CSS de una pieza del plano del pupitre colocada en (x, y). */
    transformPupitre(x, y) {
      return {
        origin: `${fmt(origen.x - x)}px ${fmt(origen.y - y)}px`,
        transform: grados === 0 ? 'none' : `perspective(${fmt(P)}px) rotateX(${fmt(grados)}deg)`
      };
    },
    /** El reposabrazos cuelga vertical del borde de delante del pupitre. */
    transformReposabrazos() {
      const { x, y } = piezas.reposabrazos;
      const dy = altoPupitre * (Math.cos(a) - 1);
      return {
        origin: `${fmt(origen.x - x)}px ${fmt(origen.y - y)}px`,
        transform: grados === 0 ? 'none'
          : `perspective(${fmt(P)}px) translate3d(0px, ${fmt(dy)}px, ${fmt(zFrente)}px)`
      };
    }
  };
}

/**
 * Dónde cae en pantalla (a escala 1, en coordenadas del mueble) un punto del
 * pupitre desplegado. Es la misma cuenta que hace el navegador con
 * transformPupitre(), y sirve para los tests y para saber qué ocupa el pupitre.
 */
export function proyectarPupitre(mueble, x, y) {
  const a = mueble.inclinacion * RAD;
  const v = y - mueble.origen.y;
  const z = v * Math.sin(a);
  const s = mueble.perspectiva / (mueble.perspectiva - z);
  return {
    x: mueble.origen.x + (x - mueble.origen.x) * s,
    y: mueble.origen.y + v * Math.cos(a) * s
  };
}

/** Las cuatro esquinas proyectadas de un hueco o pieza: [arriba-izq, arriba-der, abajo-der, abajo-izq]. */
export function esquinasProyectadas(mueble, r) {
  const esq = [[r.x, r.y], [r.x + r.ancho, r.y], [r.x + r.ancho, r.y + r.alto], [r.x, r.y + r.alto]];
  if (!r.pupitre) return esq.map(([x, y]) => ({ x, y }));
  return esq.map(([x, y]) => proyectarPupitre(mueble, x, y));
}

/**
 * Hoja de estilos de la vista de mueble: coloca cada panel (y su hueco cuando
 * está desplegado, `#pip-placeholder-<id>`) y le pone la perspectiva si va en
 * el pupitre. Se regenera al cambiar la inclinación.
 * @param {ReturnType<typeof calcularMueble>} mueble
 * @param {string} [ambito] selector que limita las reglas a la vista de mueble
 */
export function cssDelMueble(mueble, ambito = 'body.vista-mueble #viewportInner') {
  const reglas = [
    `${ambito} { width: ${fmt(mueble.anchoTotal)}px; height: ${fmt(mueble.altoTotal)}px; }`
  ];
  for (const [id, h] of Object.entries(mueble.huecos)) {
    const t = h.pupitre ? mueble.transformPupitre(h.x, h.y) : null;
    reglas.push(
      `${ambito} > #${id}, ${ambito} > #pip-placeholder-${id} { left: ${fmt(h.x)}px; top: ${fmt(h.y)}px;`
      + (t ? ` transform-origin: ${t.origin}; transform: ${t.transform};` : '')
      + ' }'
    );
  }
  for (const [nombre, pz] of Object.entries(mueble.piezas)) {
    const t = nombre === 'pupitre' ? mueble.transformPupitre(pz.x, pz.y)
      : nombre === 'reposabrazos' ? mueble.transformReposabrazos() : null;
    reglas.push(
      `${ambito} > .mueble-${nombre} { left: ${fmt(pz.x)}px; top: ${fmt(pz.y)}px; width: ${fmt(pz.ancho)}px; height: ${fmt(pz.alto)}px;`
      + (t ? ` transform-origin: ${t.origin}; transform: ${t.transform};` : '')
      + ' }'
    );
  }
  return reglas.join('\n');
}

/**
 * Tamaño y sitio de un panel desplegado desde el mueble: centrado, lo más
 * grande que quepa con su marco y un margen, sin pasar de `escalaMax`, y con
 * la proporción del panel (no todos son cuadrados: utils/panelBox.js).
 * @param {{ancho:number, alto:number}} ventana tamaño de la ventana (CSS px)
 * @param {{izq:number, der:number, arriba:number, abajo:number}} marco lo que ocupa el marco por fuera
 * @param {Object} [opciones]
 * @param {number} [opciones.panel] ancho del panel (px a escala 1)
 * @param {number} [opciones.altoPanel] alto del panel; por defecto, el ancho
 * @returns {{x:number, y:number, width:number, height:number, scale:number}}
 */
export function tamanoDesplegado(ventana, marco, { panel = 760, altoPanel = panel, margen = 16, escalaMax = 1.4, minimo = 150 } = {}) {
  const libreAncho = ventana.ancho - marco.izq - marco.der - margen * 2;
  const libreAlto = ventana.alto - marco.arriba - marco.abajo - margen * 2;
  // El ancho lo pone el lado que antes se queda sin sitio (el alto, pasado a
  // ancho con la proporción del panel); el lado menor no baja de `minimo`.
  const proporcion = altoPanel / panel;
  const anchoMinimo = Math.ceil(minimo / Math.min(1, proporcion));
  const width = Math.max(anchoMinimo, Math.floor(Math.min(libreAncho, libreAlto / proporcion, panel * escalaMax)));
  const height = Math.floor(width * proporcion + 1e-9);
  const x = Math.round(marco.izq + (ventana.ancho - marco.izq - marco.der - width) / 2);
  const y = Math.round(marco.arriba + (ventana.alto - marco.arriba - marco.abajo - height) / 2);
  return { x, y, width, height, scale: width / panel };
}

function fmt(v) {
  const s = (Math.round(v * 1000) / 1000).toString();
  return s === '-0' ? '0' : s;
}
