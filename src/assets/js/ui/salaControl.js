/**
 * Une la sala con la pantalla: el botón de la barra rápida, el diálogo y los
 * avisos cuando el diálogo está cerrado.
 *
 * @module ui/salaControl
 */

import { t } from '../i18n/index.js';
import { Sala } from '../sala/sala.js';
import { SalaDialog } from './salaDialog.js';
import { showToast } from './toast.js';

/** @returns {Sala} */
export function initSala(app, opciones) {
  const sala = new Sala(app, opciones);
  let dialogo = null;
  let avisado = null;
  document.addEventListener('sala:abrir', () => {
    dialogo ??= new SalaDialog(sala);
    dialogo.abrir();
  });
  sala.alCambiar(() => {
    document.dispatchEvent(new CustomEvent('sala:estado', {
      detail: {
        estado: sala.estado, sala: sala.nombre, n: sala.aparatos().length + 1, aviso: sala.aviso,
        maestro: sala.maestro()?.soy ?? false
      }
    }));
    if (sala.aviso && sala.aviso !== avisado && !dialogo?.abierto) {
      showToast(t(`sala.warn.${sala.aviso}`), { level: 'warning', duration: 7000 });
    }
    avisado = sala.aviso;
  });
  return sala;
}
