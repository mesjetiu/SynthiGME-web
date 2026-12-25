/**
 * La luz que le llega a cada panel (utils/corriente.js), cuando se ve en HTML: un velo negro encima de todo lo suyo, con
 * agujeros donde hay algo que luce solo —los voltímetros, las cifras, el tubo, los pilotos—. En la vista general lo hace
 * el lienzo (utils/escenaMueble.js y ui/capasVivas.js), con las mismas cuentas.
 *
 * Con toda la luz no hay velo: no se pinta nada de más. El velo va dentro del panel, así que lo acompaña a su ventana, y
 * no cuenta como un cambio suyo (ui/instantaneasPaneles.js, `esDeLaVista`) ni sale en su foto.
 */

import { isEncendido, luces } from '../utils/corriente.js';
import { IDS_DE_PANEL, panelDe } from '../utils/paneles.js';

/** Lo que tiene luz por dentro, siempre que haya corriente: ventanas enteras. */
export const VENTANAS = '.voltmeter__window, .freq-meter-display, .seq-event-time-display__bezel, .gould-screen';
/** Y los pilotos, solo si están encendidos. */
const PILOTOS = '.envelope-shaper__led--active, .gould-led.is-on, .regleta-piloto.esta-viva';
/** Por debajo de esto no se nota. */
const MINIMO = 0.004;

/** Cuánto se ve de un panel con las luces de ahora. */
export const luzDelPanel = (id) => luces()[panelDe(id)?.zona] ?? 1;

/** @returns {{x:number, y:number, ancho:number, alto:number}|null} en px del panel, que va siempre de frente */
export function cajaEn(panel, el) {
  const de = panel.getBoundingClientRect();
  const c = el.getBoundingClientRect();
  if (!de.width || !c.width) return null;
  const k = panel.offsetWidth / de.width;
  return { x: (c.left - de.left) * k, y: (c.top - de.top) * k, ancho: c.width * k, alto: c.height * k };
}

const n = (v) => Math.round(v * 10) / 10;
const rectangulo = ({ x, y, ancho, alto }) => `M${n(x)} ${n(y)}h${n(ancho)}v${n(alto)}h${n(-ancho)}Z`;
const circulo = ({ x, y, ancho, alto }) => {
  const r = Math.max(ancho, alto) / 2 + 1;
  return `M${n(x + ancho / 2 - r)} ${n(y + alto / 2)}a${n(r)} ${n(r)} 0 1 0 ${n(2 * r)} 0a${n(r)} ${n(r)} 0 1 0 ${n(-2 * r)} 0Z`;
};

/** Por elemento, su caja: no se mueven de su sitio. */
const cajas = new WeakMap();
const cajaGuardada = (panel, el) => {
  if (!cajas.has(el)) {
    const caja = cajaEn(panel, el);
    if (!caja) return null;
    cajas.set(el, caja);
  }
  return cajas.get(el);
};

/** Los agujeros del velo de un panel, como un trazado que empieza en `x, y`; '' si no tiene nada que luzca. */
export function agujerosDe(panel, { x = 0, y = 0 } = {}) {
  if (!isEncendido()) return '';
  const de = (selector, trazar) => [...panel.querySelectorAll(selector)]
    .map(el => cajaGuardada(panel, el)).filter(Boolean).map(c => trazar({ ...c, x: c.x + x, y: c.y + y }));
  return [...de(VENTANAS, rectangulo), ...de(PILOTOS, circulo)].join('');
}

function ponerVelo(panel, factor) {
  const velo = panel.querySelector(':scope > .panel-velo');
  if (!velo) return;
  const oscuro = 1 - factor;
  const hay = oscuro > MINIMO;
  if (velo.hidden === hay) velo.hidden = !hay;
  if (!hay) return;
  const opacidad = oscuro.toFixed(3);
  if (velo.style.opacity !== opacidad) velo.style.opacity = opacidad;
  const { ancho, alto } = panelDe(panel.id);
  const agujeros = agujerosDe(panel);
  const recorte = agujeros ? `path(evenodd, "M0 0H${ancho}V${alto}H0Z${agujeros}")` : '';
  if (velo.dataset.recorte !== recorte) {
    velo.dataset.recorte = recorte;
    velo.style.clipPath = recorte;
  }
}

let factorDe = luzDelPanel;

/** Pone al día los velos. */
export function aplicarVelos(ids = IDS_DE_PANEL) {
  for (const id of ids) {
    const panel = document.getElementById(id);
    if (panel) ponerVelo(panel, factorDe(id, panel));
  }
}

/**
 * Un velo por panel, ya montados. Se pone al cambiar las luces, al sacar un panel o devolverlo, y cuando se enciende o se
 * apaga un piloto.
 * @param {(id: string, panel: HTMLElement) => number} factor cuánto se ve de ese panel: de 0 a 1
 */
export function iniciarVelos(factor = luzDelPanel) {
  factorDe = factor;
  const deLosPilotos = new MutationObserver((cambios) => {
    const ids = new Set(cambios.map(m => m.target.closest('.panel')?.id).filter(Boolean));
    aplicarVelos([...ids]);
  });
  for (const id of IDS_DE_PANEL) {
    const panel = document.getElementById(id);
    if (!panel || panel.querySelector(':scope > .panel-velo')) continue;
    const velo = document.createElement('div');
    velo.className = 'panel-velo';
    velo.setAttribute('aria-hidden', 'true');
    velo.hidden = true;
    panel.appendChild(velo);
    for (const piloto of panel.querySelectorAll('.envelope-shaper__led, .gould-led, .regleta-piloto')) {
      deLosPilotos.observe(piloto, { attributes: true, attributeFilter: ['class'] });
    }
  }
  const poner = () => aplicarVelos();
  // Las luces las sigue el mueble (ui/muebleView.js); aquí, lo que cambia al ir un panel a su ventana y volver
  for (const que of ['pip:open', 'pip:close']) window.addEventListener(que, poner);
  poner();
}
