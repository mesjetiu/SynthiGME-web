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
 * mueble. Los paneles del armario van en fila, arrimados arriba (al riel).
 *
 * El pupitre se dibuja en UNIDADES DE MATRIZ (una matriz mide 760, como en el
 * DOM) y se pone a su tamaño real con una escala: una matriz mide
 * `pupitre.escala` placas de arriba (1,20; module_research/mueble/
 * pupitre-foto.md, «Pupitre: el ancho, sin cinta métrica»). Sus huecos van
 * donde se midieron: listón, rendija, matriz 5, cuero, matriz 6, rendija,
 * panel 7 (más pequeño: `escala7`, y enrasado abajo con las matrices),
 * rendija y listón. Se da «desplegado» (como si estuviera vertical, debajo de
 * la regleta y centrado en el armario) y se inclina con una sola
 * transformación, la misma para todas sus piezas: perspective(P) rotateX(a)
 * scale(escala) con el origen en el centro de su borde de arriba. Así las
 * matrices, el cuero y el panel 7 son un único plano con un único punto de
 * fuga, como en la foto. El panel 7 lleva además su propia escala (mide 760 en
 * el DOM, como todos).
 *
 * El borde de delante del pupitre, al acercarse, se ensancha: el mueble
 * proyectado es más ancho que el armario. `margenX` es lo que sobresale por
 * cada lado; todo se desplaza eso a la derecha para que nada quede en x < 0.
 *
 * Estudio: module_research/mueble/estudio.md
 */

import { PROPORCIONES_MUEBLE } from './muebleProporciones.js';

/** Paneles del armario (de frente, por columna) y del pupitre (inclinados, de izquierda a derecha). */
export const PANELES_ARMARIO = ['panel-1', 'panel-2', 'panel-3', 'panel-4'];
export const PANELES_PUPITRE = Object.freeze({ 'panel-5': 0, 'panel-6': 1, 'panel-output': 2 });

const RAD = Math.PI / 180;

/** Recorta la inclinación al intervalo permitido; si no es un número, la de por defecto. */
export function normalizarInclinacion(grados, prop = PROPORCIONES_MUEBLE) {
  const { porDefecto, min, max } = prop.inclinacion;
  const g = Number(grados);
  if (!Number.isFinite(g)) return porDefecto;
  return Math.min(max, Math.max(min, Math.round(g)));
}

/**
 * El pupitre en su plano, en unidades de matriz y con el origen arriba a la
 * izquierda (por fuera del listón izquierdo): cuánto mide y dónde va cada
 * hueco. `escala` de cada hueco: la del panel dentro del pupitre (el 7,
 * `escala7`; las matrices, 1), que el panel mide `panel` × su alto en el DOM.
 * Es lo mismo que dibuja design/mueble/generar_mueble.py.
 * @param {Object} [proporciones]
 */
export function pupitreEnUnidades(proporciones = PROPORCIONES_MUEBLE) {
  const p = proporciones;
  const pp = p.pupitre;
  const alto = (id) => p.altos?.[id] ?? p.panel;
  const escalas = { 'panel-5': 1, 'panel-6': 1, 'panel-output': pp.escala7 ?? 1 };
  // De izquierda a derecha: lo que va antes de cada panel
  const antes = { 'panel-5': pp.liston + pp.rendijaIzq, 'panel-6': pp.cuero, 'panel-output': pp.rendija67 };
  const fila = Math.max(...Object.keys(PANELES_PUPITRE).map(id => alto(id) * escalas[id]));
  const yAbajo = pp.bordeFondo + fila;   // todos enrasados abajo
  const huecos = {};
  let x = 0;
  for (const id of Object.keys(PANELES_PUPITRE)) {
    const e = escalas[id];
    x += antes[id];
    huecos[id] = { x, y: yAbajo - alto(id) * e, ancho: p.panel * e, alto: alto(id) * e, escala: e };
    x += p.panel * e;
  }
  const ancho = x + pp.rendijaDer + pp.liston;
  const cuero = { x: huecos['panel-5'].x + p.panel, ancho: pp.cuero };
  return { ancho, alto: yAbajo + pp.bordeFrente, fila, yAbajo, huecos, cuero, escala: pp.escala ?? 1 };
}

/** Ancho del armario: dos costados con su tramo (canal, madera, rendija), cuatro paneles y tres separadores. */
export function anchoArmario(p = PROPORCIONES_MUEBLE) {
  const t = p.tramoLado ? p.tramoLado.canal + p.tramoLado.madera + p.tramoLado.rendija : 0;
  return (p.costado + t) * 2 + p.panel * 4 + (p.separador.madera * 2 + p.separador.canal) * 3;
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
  const ancho = anchoArmario(p);
  const lado = (ancho - p.panel * 4 - sep * 3) / 2;   // costado + tramo junto a él
  const alto = (id) => p.altos?.[id] ?? p.panel;
  const filaArmario = Math.max(...PANELES_ARMARIO.map(alto));
  const pu = pupitreEnUnidades(p);
  const s = pu.escala;

  // Armario, de arriba abajo
  const yFranja = p.tapa;
  const yPaneles = yFranja + p.franja;
  const yRiel = yPaneles + filaArmario;
  const yRegleta = yRiel + p.riel;
  const yPupitre = yRegleta + p.regleta;
  const altoPupitre = pu.alto;            // en unidades de matriz

  // Lo que se acerca el borde de delante y cuánto se agranda (ya en px de la web)
  const zFrente = altoPupitre * s * Math.sin(a);
  const k = P / (P - zFrente);
  const margenX = Math.max(0, (pu.ancho * s * k - ancho) / 2);
  const anchoTotal = ancho + margenX * 2;
  const yFrenteProyectado = yPupitre + altoPupitre * s * Math.cos(a) * k;
  const altoTotal = yFrenteProyectado + p.reposabrazos * s * k;

  const origen = { x: margenX + ancho / 2, y: yPupitre };
  const xPupitre = origen.x - pu.ancho / 2;   // el pupitre, centrado en el armario
  const columnaX = (col) => margenX + lado + col * paso;

  const huecos = {};
  PANELES_ARMARIO.forEach((id, col) => {
    huecos[id] = { x: columnaX(col), y: yPaneles, ancho: p.panel, alto: alto(id), escala: 1, pupitre: false };
  });
  for (const [id, h] of Object.entries(pu.huecos)) {
    huecos[id] = { ...h, x: xPupitre + h.x, y: yPupitre + h.y, pupitre: true };
  }

  const piezas = {
    armario: { x: margenX, y: 0, ancho, alto: yPupitre },
    pupitre: { x: xPupitre, y: yPupitre, ancho: pu.ancho, alto: altoPupitre, pupitre: true },
    reposabrazos: { x: xPupitre, y: yPupitre + altoPupitre, ancho: pu.ancho, alto: p.reposabrazos }
  };

  const grados = a / RAD;
  return {
    inclinacion: grados,
    perspectiva: P,
    escalaPupitre: s,
    ancho, anchoTotal, altoTotal, margenX,
    yPupitre, altoPupitre, ensanche: k,
    origen, huecos, piezas,
    /**
     * Transformación CSS de una pieza del plano del pupitre cuyo hueco
     * (desplegado, en unidades de matriz) empieza en (x, y). `escala`: la de la
     * pieza dentro del pupitre (el panel 7 mide 760 en el DOM y en el pupitre
     * 703): la pieza no va en (x, y) sino en (left, top), donde esa escala,
     * hecha desde el origen común, la deja en su hueco.
     */
    transformPupitre(x, y, escala = 1) {
      const left = origen.x + (x - origen.x) / escala;
      const top = origen.y + (y - origen.y) / escala;
      const e = s * escala;
      const escalar = Math.abs(e - 1) < 1e-12 ? '' : `scale(${fmt(e)})`;
      return {
        left, top,
        origin: `${fmt(origen.x - left)}px ${fmt(origen.y - top)}px`,
        transform: grados === 0 ? (escalar || 'none')
          : `perspective(${fmt(P)}px) rotateX(${fmt(grados)}deg)${escalar ? ' ' + escalar : ''}`
      };
    },
    /** El reposabrazos cuelga vertical del borde de delante del pupitre, a su escala. */
    transformReposabrazos() {
      const { x, y } = piezas.reposabrazos;
      const dy = altoPupitre * s * (Math.cos(a) - 1);
      const escalar = s === 1 ? '' : ` scale(${fmt(s)})`;
      return {
        origin: `${fmt(origen.x - x)}px ${fmt(origen.y - y)}px`,
        transform: grados === 0 ? (escalar.trim() || 'none')
          : `perspective(${fmt(P)}px) translate3d(0px, ${fmt(dy)}px, ${fmt(altoPupitre * s * Math.sin(a))}px)${escalar}`
      };
    }
  };
}

/**
 * Dónde cae en pantalla (a escala 1, en coordenadas del mueble) un punto del
 * pupitre desplegado (en unidades de matriz, alrededor del origen). Es la
 * misma cuenta que hace el navegador con transformPupitre(), y sirve para los
 * tests y para saber qué ocupa el pupitre.
 */
export function proyectarPupitre(mueble, x, y) {
  const a = mueble.inclinacion * RAD;
  const e = mueble.escalaPupitre ?? 1;
  const v = (y - mueble.origen.y) * e;
  const z = v * Math.sin(a);
  const k = mueble.perspectiva / (mueble.perspectiva - z);
  return {
    x: mueble.origen.x + (x - mueble.origen.x) * e * k,
    y: mueble.origen.y + v * Math.cos(a) * k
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
    const t = h.pupitre ? mueble.transformPupitre(h.x, h.y, h.escala) : null;
    reglas.push(
      `${ambito} > #${id}, ${ambito} > #pip-placeholder-${id} { left: ${fmt(t ? t.left : h.x)}px; top: ${fmt(t ? t.top : h.y)}px;`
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
