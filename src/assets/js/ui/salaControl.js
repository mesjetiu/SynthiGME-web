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

/*
 * Lo que piden los demás (barra rápida, menú de Electron): sala:abrir (el diálogo), sala:salir,
 * sala:maestro (pasar a serlo) y sala:candado { candado }. Lo que se cuenta: sala:estado.
 */

/** @returns {Sala} */
export function initSala(app, opciones) {
  const sala = new Sala(app, opciones);
  let dialogo = null;
  let avisado = null;
  document.addEventListener('sala:abrir', () => {
    dialogo ??= new SalaDialog(sala);
    dialogo.abrir();
  });
  document.addEventListener('sala:salir', () => sala.salir());
  document.addEventListener('sala:maestro', () => sala.tomarMaestro());
  document.addEventListener('sala:candado', (e) => sala.ponerCandado(!!e.detail?.candado));
  sala.alCambiar(() => {
    const maestro = sala.maestro();
    document.dispatchEvent(new CustomEvent('sala:estado', {
      detail: {
        estado: sala.estado, sala: sala.nombre, n: sala.aparatos().length + 1, aviso: sala.aviso,
        maestro: maestro?.soy ?? false, candado: maestro?.candado ?? false
      }
    }));
    if (sala.aviso && sala.aviso !== avisado && !dialogo?.abierto) {
      showToast(t(`sala.warn.${sala.aviso}`), { level: 'warning', duration: 7000 });
    }
    avisado = sala.aviso;
  });
  return sala;
}
