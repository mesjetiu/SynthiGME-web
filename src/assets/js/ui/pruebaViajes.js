/**
 * Para elegir cómo viaja la vista sola (doble toque, tutoriales, minimapa…): con `?viajes=1` en la
 * dirección sale una tira con las maneras de utils/viajeVista.js, y la que se toque vale desde el
 * viaje siguiente y se queda en ese aparato, también sin la tira. `?viajes=0` lo olvida todo.
 * Quien entra sin eso no ve nada. Es de quita y pon: al elegir una, se borra este fichero, sus dos
 * llamadas y las maneras que sobren.
 */
import { MANERAS, MANERA_DE_SERIE } from '../utils/viajeVista.js';

const CLAVE = 'synthigme-viajes';
const ROTULOS = { a: 'A · frena despacio', b: 'B · tranquila', c: 'C · ligera' };

let elegida = null;

function leer() {
  try { return localStorage.getItem(CLAVE); } catch { return null; }
}

function cualEs() {
  elegida ??= leer();
  return Object.hasOwn(MANERAS, elegida ?? '') ? elegida : MANERA_DE_SERIE;
}

/** La manera de viajar de este aparato. */
export const maneraDeViajar = () => MANERAS[cualEs()];

function elegir(cual) {
  elegida = cual ?? MANERA_DE_SERIE;
  try {
    if (cual) localStorage.setItem(CLAVE, cual);
    else localStorage.removeItem(CLAVE);
  } catch { /* sin almacén vale para esta vez */ }
}

/** Pone la tira si la dirección la pide. */
export function iniciarPruebaViajes(busqueda = globalThis.location?.search || '') {
  const pedido = new URLSearchParams(busqueda).get('viajes');
  if (pedido === '0') elegir(null);
  if (pedido !== '1' || document.getElementById('pruebaViajes')) return null;
  const tira = document.createElement('div');
  tira.id = 'pruebaViajes';
  tira.style.cssText = 'position:fixed;left:50%;bottom:calc(8px + env(safe-area-inset-bottom));transform:translateX(-50%);'
    + 'z-index:99999;display:flex;gap:6px;padding:6px;border-radius:12px;background:#111d;font:600 14px system-ui,sans-serif';
  const botones = Object.keys(MANERAS).map((id) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.textContent = ROTULOS[id];
    b.dataset.manera = id;
    b.addEventListener('click', () => { elegir(id); pintar(); });
    return b;
  });
  function pintar() {
    for (const b of botones) {
      const es = b.dataset.manera === cualEs();
      b.setAttribute('aria-pressed', String(es));
      b.style.cssText = 'min-height:44px;padding:0 12px;border:0;border-radius:8px;font:inherit;white-space:nowrap;'
        + (es ? 'background:#f0b429;color:#111' : 'background:#333;color:#eee');
    }
  }
  pintar();
  tira.append(...botones);
  document.body.append(tira);
  return tira;
}
