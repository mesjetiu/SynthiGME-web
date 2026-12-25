/**
 * Una ventana pequeña que flota sobre el Synthi sin quitarle el sitio: se arrastra por donde no haya un botón,
 * con el ratón o con el dedo, se queda siempre dentro de la pantalla y recuerda dónde se dejó.
 * El aspecto, en main.css (`.ventana`). Quien la crea pone dentro lo suyo.
 *
 * @module ui/ventanaFlotante
 */

import { rotular, t } from '../i18n/index.js';
import { apuntarAbierto } from './dialogos.js';
import { STORAGE_PREFIX } from '../utils/constants.js';
import { alCambiarLoLibre, dentroDeLoLibre } from '../utils/zonaLibre.js';

/** Lo que se toca, y no arrastra */
const SE_TOCA = 'button, select, input, a, [data-no-arrastra]';

/**
 * @param {{ id: string, titulo: string, alCambiar?: (abierta: boolean) => void }} opciones - `titulo`, clave del texto
 */
export function crearVentana({ id, titulo, alCambiar = () => {} }) {
  const clave = `${STORAGE_PREFIX}ventana-${id}`;
  const el = document.createElement('section');
  el.className = `ventana ventana--${id}`;
  el.setAttribute('data-prevent-pan', 'true');
  el.setAttribute('aria-label', t(titulo));
  el.hidden = true;

  const cabecera = document.createElement('div');
  cabecera.className = 'ventana__cabecera';
  const rotulo = document.createElement('span');
  rotulo.className = 'ventana__titulo';
  rotular(rotulo, titulo);
  const cerrarla = document.createElement('button');
  cerrarla.type = 'button';
  cerrarla.className = 'ventana__cerrar';
  cerrarla.textContent = '×';
  cerrarla.setAttribute('aria-label', t('common.close'));
  cabecera.append(rotulo, cerrarla);
  const cuerpo = document.createElement('div');
  cuerpo.className = 'ventana__cuerpo';
  el.append(cabecera, cuerpo);
  document.body.append(el);

  /** Dónde la han dejado, o null: donde diga la hoja de estilos */
  let sitio = null;
  try {
    const { x, y } = JSON.parse(localStorage.getItem(clave)) ?? {};
    if (Number.isFinite(x) && Number.isFinite(y)) sitio = { x, y };
  } catch { /* lo guardado no vale: en su sitio de siempre */ }

  function colocar() {
    if (!sitio || el.hidden) return;
    const { width, height } = el.getBoundingClientRect();
    el.classList.add('esta-movida');
    const { x, y } = dentroDeLoLibre(sitio.x, sitio.y, width, height);
    el.style.left = `${x}px`;
    el.style.top = `${y}px`;
  }

  let agarre = null;
  el.addEventListener('pointerdown', (e) => {
    if (agarre || e.button || e.target.closest(SE_TOCA)) return;
    const { left, top } = el.getBoundingClientRect();
    agarre = { dedo: e.pointerId, x: e.clientX - left, y: e.clientY - top };
    el.setPointerCapture?.(e.pointerId);
  });
  el.addEventListener('pointermove', (e) => {
    if (e.pointerId !== agarre?.dedo) return;
    sitio = { x: e.clientX - agarre.x, y: e.clientY - agarre.y };
    colocar();
  });
  const soltar = (e) => {
    if (e.pointerId !== agarre?.dedo) return;
    agarre = null;
    if (!sitio) return;
    // Lo que se ve, no a dónde llegó el dedo
    sitio = { x: parseFloat(el.style.left), y: parseFloat(el.style.top) };
    try { localStorage.setItem(clave, JSON.stringify(sitio)); } catch { /* sin almacén */ }
  };
  el.addEventListener('pointerup', soltar);
  el.addEventListener('pointercancel', soltar);
  alCambiarLoLibre(colocar);

  const ventana = {
    el,
    cuerpo,
    get abierta() { return !el.hidden; },
    abrir() {
      if (!el.hidden) return;
      el.hidden = false;
      apuntarAbierto(ventana, () => !el.hidden, ventana.cerrar);
      colocar();
      alCambiar(true);
    },
    cerrar() {
      if (el.hidden) return;
      el.hidden = true;
      alCambiar(false);
    }
  };
  cerrarla.addEventListener('click', ventana.cerrar);
  return ventana;
}
