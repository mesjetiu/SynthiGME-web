/**
 * Un panel, por bandas que se puedan pintar por separado (ui/vistaHibrida.js, lo nítido tras un
 * zoom). Por bandas y no por capas: la tarjeta pinta por azulejos, y añadir algo a uno es volver a
 * pintar todo lo que tiene debajo. Recortar los hijos del panel deja sin pintar el resto.
 */

/** Azulejos de Chrome por alto de ventana: la mitad si el panel ocupa menos de media ventana de ancho. */
const POR_VENTANA = 4;

/**
 * Las bandas de un panel, en su orden: las que se ven, de arriba abajo; luego lo que queda por
 * debajo de la ventana, y lo de por encima.
 * @param {{x: number, y: number, ancho: number, alto: number}} hueco el panel, en px del mueble
 * @param {{s: number, x: number, y: number, w: number, h: number}} vista
 * @param {number} [lado] lo que mide el panel por dentro: en el mueble va ampliado
 * @returns {{desde: number, hasta: number, seVe: boolean}[]} el trozo descubierto tras cada banda, en px del panel
 */
export function bandasDePanel(hueco, vista, lado = hueco.alto) {
  const { ancho, alto } = hueco;
  const aqui = (yPantalla) => Math.min(alto, Math.max(0, (yPantalla - vista.y) / vista.s - hueco.y));
  const arriba = aqui(0);
  const abajo = aqui(vista.h);
  const paso = vista.h / vista.s / (ancho * vista.s > vista.w / 2 ? POR_VENTANA : POR_VENTANA / 2);
  const bandas = [];
  const trocear = (largo, hacer) => {
    const n = Math.ceil(largo / paso - 1e-6);
    for (let i = 1; i <= n; i++) bandas.push(hacer((largo * i) / n));
  };
  trocear(abajo - arriba, (d) => ({ desde: arriba, hasta: arriba + d, seVe: true }));
  trocear(alto - abajo, (d) => ({ desde: arriba, hasta: abajo + d, seVe: false }));
  trocear(arriba, (d) => ({ desde: arriba - d, hasta: alto, seVe: false }));
  const k = lado / alto;
  return bandas.map(b => ({ ...b, desde: b.desde * k, hasta: b.hasta * k }));
}

const esDeCabeceras = (el) => !!el.classList?.contains('matriz-cabeceras');
/** Lo que sobresale la sombra de una franja (px del panel): sin contarla, el recorte se la comería. */
const SOMBRA_PX = 20;
/** Lo que corre una pieza su `translate`, que offsetTop no cuenta. */
const corrida = (el) => Number(/translate\([^,]+,\s*(-?[\d.]+)/.exec(el.style.transform)?.[1]) || 0;

/**
 * Deja a la vista solo ese trozo del panel. De las cabeceras de una matriz (ui/cabecerasMatriz.js) se
 * recortan las piezas y no la caja: recortada, la caja se apila aparte, y las franjas quedaban debajo de
 * los pines, a la vista y para el dedo.
 */
export function recortarPanel(panel, { desde, hasta }) {
  for (const el of panel.children) {
    if (esDeCabeceras(el)) {
      for (const pieza of el.children) {
        const arriba = el.offsetTop + pieza.offsetTop + corrida(pieza);
        const [falta, sobra] = [desde - arriba, arriba + pieza.offsetHeight - hasta].map(v => (v > 0 ? v : -SOMBRA_PX).toFixed(1));
        pieza.style.clipPath = pieza.offsetHeight ? `inset(${falta}px -${SOMBRA_PX}px ${sobra}px -${SOMBRA_PX}px)` : '';
      }
      continue;
    }
    const bajo = el.offsetTop + el.offsetHeight - hasta;
    el.style.clipPath = `inset(${Math.max(0, desde - el.offsetTop).toFixed(1)}px 0 ${Math.max(0, bajo).toFixed(1)}px 0)`;
  }
}

/** Lo contrario: el panel (o su copia), entero. */
export function destaparPanel(panel) {
  for (const hijo of panel.children) {
    for (const el of esDeCabeceras(hijo) ? hijo.children : [hijo]) if (el.style?.clipPath) el.style.clipPath = '';
  }
}

/**
 * El panel, vivo solo en un rectángulo (px del panel); null, entero. Aquí se recorta el propio
 * panel y no sus hijos: su fondo taparía lo que hay debajo.
 * @param {HTMLElement} panel
 * @param {{x: number, y: number, ancho: number, alto: number}|null} trozo
 */
export function dejarSoloTrozo(panel, trozo) {
  if (!trozo) { panel.style.clipPath = ''; return; }
  const { x, y, ancho, alto } = trozo;
  const px = (v) => `${Math.max(0, v).toFixed(1)}px`;
  panel.style.clipPath = `inset(${px(y)} ${px(panel.offsetWidth - x - ancho)} ${px(panel.offsetHeight - y - alto)} ${px(x)})`;
}

const sinRecorte = (estilo) => (estilo || '').replace(/(^|;)\s*clip-path:[^;]*/g, '').replace(/[;\s]+/g, '');
/** ¿Es solo este recorte lo que ha cambiado? No es un cambio del panel. */
export const esSoloRecorte = (m) => m.type === 'attributes' && m.attributeName === 'style'
  && !!m.target.parentElement?.classList.contains('panel') && sinRecorte(m.oldValue) === sinRecorte(m.target.getAttribute('style'));

/**
 * Cuántas bandas se mandan de una vez a la tarjeta, según lo que tarde con las anteriores: no se
 * sabe de antemano lo que cuesta cada una, ni en qué aparato.
 * @param {{holgada: number, larga: number}} o ms: por debajo se manda el doble; por encima, la mitad
 */
export function crearRitmo({ holgada, larga }) {
  let cuantas = 1;
  return {
    get cuantas() { return cuantas; },
    anotar(ms) {
      if (ms > larga) cuantas = Math.max(1, cuantas >> 1);
      else if (ms < holgada) cuantas *= 2;
    }
  };
}
