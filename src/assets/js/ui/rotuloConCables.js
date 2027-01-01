/**
 * Lo que hacen los cables, en el rótulo de un mando: al lado de lo que marca el mando, lo que de verdad está pasando, en otro color y vivo.
 * Va en el dibujo, si está puesto, y en las cifras que lo estén. Se quita en Ajustes, con los demás rótulos.
 *
 * Si ningún cable lo mueve, el rótulo es el de siempre. Solo hay uno a la vez, y sin rótulo a la vista no corre nada ni el worklet cuenta nada.
 *
 * @module ui/rotuloConCables
 */

import { showAudioTooltip, showCablesTooltip, showDrawingTooltip, showVoltageTooltip } from '../utils/tooltipUtils.js';
import { LoDeVerdad } from '../utils/loDeVerdad.js';
import { contarAdemas } from './rotuloDibujado.js';

const SVG = 'http://www.w3.org/2000/svg';
/** Cada cuánto cambian las cifras: más deprisa no se leen. */
const CIFRAS_MS = 120;
/** Y cada cuánto se pinta: cada fotograma que se pide cuesta diez veces lo que nuestras cuentas, y a unas veinte veces por segundo la curva se sigue igual. */
const PINTA_MS = 40;
/** Y lo que oye quien no ve, que no ha de cambiar a cada paso. */
const LEIDO_MS = 2000;

/**
 * Lo que da cada mando que lo quiera:
 * @typedef {Object} Cables
 * @property {import('../utils/mirilla.js').Mirilla} mirilla
 * @property {() => number} marca lo que dice el mando, en las unidades de la mirilla
 * @property {(desde: number, hasta: number) => Object[]} [dibujo] las piezas que se añaden al dibujo
 * @property {(desde: number, hasta: number) => { dice: string, ancho: string }[]} [cifras] un renglón por cada una; `ancho`, el más largo que
 *   puede salir, para que el rótulo no baile
 * @property {(desde: number, hasta: number) => string} texto lo mismo, para el lector de pantalla
 */

/** @type {{ rotulo: HTMLElement, mando: HTMLElement, cables: Cables, recolocar: () => void, sabe: LoDeVerdad, piezas: Object[] }|null} */
let aLaVista = null;

/**
 * @param {HTMLElement} rotulo ya con sus cifras y su dibujo
 * @param {HTMLElement} mando
 * @param {Cables|null} cables
 * @param {() => void} recolocar el rótulo ha cambiado de tamaño
 */
export function seguirCables(rotulo, mando, cables, recolocar) {
  if (!cables) return;
  dejarCables();
  if (!showCablesTooltip()) return;
  const conDibujo = !!cables.dibujo && showDrawingTooltip();
  const conCifras = !!cables.cifras && (showAudioTooltip() || showVoltageTooltip());
  if (!conDibujo && !conCifras) return;
  const esta = aLaVista = { rotulo, mando, cables, recolocar, conDibujo, conCifras, sabe: new LoDeVerdad(performance.now()), piezas: [], pintado: -Infinity, dichas: 0, leido: 0 };
  esta.sabe.ver(cables.marca(), performance.now());
  cables.mirilla.mirar(() => {
    esta.sabe.anotar(cables.mirilla.lo, performance.now());
    pedirCables();
  });
}

/**
 * Algo se ha movido: un cable, este mando u otro del mismo módulo. Hasta que toque pintar no se pide el fotograma: pedirlo ya cuesta, aunque
 * luego no se haga nada en él. Lo último que se mueva se pinta siempre.
 */
export function pedirCables() {
  const esta = aLaVista;
  if (!esta || esta.pedido || esta.espera) return;
  const falta = PINTA_MS - (performance.now() - esta.pintado);
  if (falta > 0) esta.espera = setTimeout(pedirFotograma, falta, esta);
  else pedirFotograma(esta);
}

function pedirFotograma(esta) {
  esta.espera = 0;
  esta.pedido = requestAnimationFrame(() => {
    esta.pedido = 0;
    if (aLaVista !== esta) return;
    esta.pintado = performance.now();
    pintar(esta.pintado);
  });
}

/** Al rótulo le han cambiado lo de dentro: lo nuestro, otra vez en su sitio. */
export function reponerCables() {
  if (aLaVista?.linea) ponerLinea();
}

const ponerLinea = () => aLaVista.rotulo.insertBefore(aLaVista.linea, aLaVista.rotulo.querySelector('svg'));

function pintar(ahora) {
  const { sabe, cables, conDibujo, conCifras } = aLaVista;
  const visto = sabe.ver(cables.marca(), ahora);
  clearTimeout(aLaVista.cuenta);
  const vuelve = sabe.vuelve(ahora);
  if (vuelve) aLaVista.cuenta = setTimeout(pedirCables, vuelve);
  if (!visto) {
    quitarLoPuesto();
    return;
  }
  if (conDibujo) dibujar(cables.dibujo(visto.desde, visto.hasta));
  if (conCifras) escribir(cables.cifras(visto.desde, visto.hasta), ahora);
  if (ahora - aLaVista.leido >= LEIDO_MS || !aLaVista.leido) {
    aLaVista.leido = ahora;
    leer(cables.texto(...visto.lee));
  }
}

/** Siempre las mismas piezas y en el mismo orden: solo se toca lo que cambia. */
function dibujar(piezas) {
  const { rotulo, piezas: puestas } = aLaVista;
  if (!aLaVista.grupo) {
    aLaVista.grupo = document.createElementNS(SVG, 'g');
    aLaVista.grupo.setAttribute('class', 'de-verdad');
    rotulo.querySelector('svg')?.appendChild(aLaVista.grupo);
  }
  piezas.forEach(([etiqueta, clase, atributos], i) => {
    const pieza = puestas[i] ??= { el: aLaVista.grupo.appendChild(document.createElementNS(SVG, etiqueta)) };
    if (pieza.clase !== clase) pieza.el.setAttribute('class', pieza.clase = clase);
    for (const a in atributos) if (pieza[a] !== atributos[a]) pieza.el.setAttribute(a, pieza[a] = atributos[a]);
  });
}

function escribir(renglones, ahora) {
  const nueva = !aLaVista.linea;
  if (!nueva && ahora - aLaVista.dichas < CIFRAS_MS) return;
  aLaVista.dichas = ahora;
  if (nueva) {
    aLaVista.linea = document.createElement('div');
    aLaVista.linea.className = 'knob-tooltip__cables';
    renglones.forEach(({ ancho }) => {
      const renglon = aLaVista.linea.appendChild(document.createElement('div'));
      renglon.dataset.ancho = ancho;
    });
  }
  renglones.forEach(({ dice }, i) => {
    const el = aLaVista.linea.children[i];
    if (el.textContent !== dice) el.textContent = dice;
  });
  if (nueva) {
    ponerLinea();
    aLaVista.recolocar();
  }
}

function leer(texto) {
  if (texto === (aLaVista.texto ?? '')) return;
  aLaVista.texto = texto;
  if (contarAdemas(aLaVista.mando, texto)) return;
  if (texto) aLaVista.mando.setAttribute('aria-description', texto);
  else aLaVista.mando.removeAttribute('aria-description');
}

/** El rótulo, como si no hubiera cables. */
function quitarLoPuesto() {
  const { grupo, linea, texto, recolocar } = aLaVista;
  grupo?.remove();
  linea?.remove();
  if (texto) leer('');
  Object.assign(aLaVista, { grupo: null, linea: null, piezas: [], leido: 0 });
  if (linea) recolocar();
}

/** El rótulo se va. Lo puesto se queda dentro de él, quieto, mientras se desvanece. */
export function dejarCables(mando = aLaVista?.mando) {
  if (!aLaVista || aLaVista.mando !== mando) return;
  cancelAnimationFrame(aLaVista.pedido);
  clearTimeout(aLaVista.cuenta);
  clearTimeout(aLaVista.espera);
  aLaVista.cables.mirilla.dejar();
  leer('');
  aLaVista = null;
}
