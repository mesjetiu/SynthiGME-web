/**
 * Lo que se toca del panel D de la regleta: la llave (MAINS), la palanca PANEL LIGHTS y la caja del teclado, que lleva a él.
 * Van encima del dibujo de la placa, en los sitios que dice utils/regletaMedidas.js. De lejos salen en su foto, como los
 * mandos de los demás paneles; la llave, además, se puede girar desde allí (ui/llave.js).
 */

import { rotular } from '../i18n/index.js';
import { getPanelLights, isEncendido, setPanelLights } from '../utils/corriente.js';
import { isModoZoom, isVistaMueble } from '../utils/muebleState.js';
import { PIEZAS_REGLETA } from '../utils/regletaMedidas.js';
import { openKeyboard } from './keyboardWindow.js';
import { ID_TECLADO } from './tecladoEnMueble.js';

export const DIBUJO_LLAVE = './assets/panels/regleta_llave.svg';
const DIBUJO_PALANCA = './assets/panels/regleta_palanca.svg';

/** Al teclado: acercándose a él si está en el mueble, o a su ventana. */
function irAlTeclado() {
  if (isModoZoom() && isVistaMueble() && window.__synthAnimateToPanel) window.__synthAnimateToPanel(ID_TECLADO, 600);
  else openKeyboard();
}

function pieza(cual, clase, clave, dibujo, hacer) {
  const { x, y, ancho, alto } = PIEZAS_REGLETA[cual];
  const boton = document.createElement('button');
  boton.type = 'button';
  boton.className = `regleta-pieza ${clase}`;
  boton.dataset.preventPan = 'true';
  boton.style.cssText = `left:${x}px;top:${y}px;width:${ancho}px;height:${alto}px`;
  rotular(boton, clave, 'aria-label');
  rotular(boton, clave, 'title');
  if (dibujo) {
    const img = document.createElement('img');
    img.src = dibujo;
    img.alt = '';
    img.draggable = false;
    boton.append(img);
  }
  boton.addEventListener('click', hacer);
  return boton;
}

/** @param {HTMLElement} panel */
export function montarPanelD(panel) {
  const llave = pieza('llave', 'regleta-llave', 'llave.nombre', DIBUJO_LLAVE,
    () => document.dispatchEvent(new CustomEvent('synth:alternarEncendido')));
  const palanca = pieza('palanca', 'regleta-palanca', 'settings.display.panelLights', DIBUJO_PALANCA,
    () => setPanelLights(!getPanelLights()));
  const caja = pieza('caja', 'regleta-caja', 'llave.teclado', null, irAlTeclado);

  const ponerLlave = () => {
    llave.classList.toggle('esta-girada', isEncendido());
    llave.setAttribute('aria-pressed', String(isEncendido()));
  };
  const ponerPalanca = () => {
    palanca.classList.toggle('esta-bajada', !getPanelLights());
    palanca.setAttribute('aria-pressed', String(getPanelLights()));
  };
  document.addEventListener('synth:encendidoChange', ponerLlave);
  document.addEventListener('synth:lucesPuestas', ponerPalanca);
  ponerLlave();
  ponerPalanca();
  panel.append(caja, palanca, llave);
}
