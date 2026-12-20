/**
 * A qué mandan los dos candados (desplazar y zoom) de la barra rápida y del menú de Electron: a
 * la ventana flotante con el foco y, si no hay ninguna, a la vista general del modo zoom.
 */

import { getFocusedPipLockState, setFocusedPipPanLocked, setFocusedPipZoomLocked } from './pipManager.js';
import { getBloqueoVista, bloquearVista } from '../navigation/bloqueoVista.js';

/**
 * @returns {{ enabled: boolean, vista: boolean, panLocked: boolean, zoomLocked: boolean,
 *   setPan: (v: boolean) => void, setZoom: (v: boolean) => void }} vista: es el de la vista general
 */
export function getCandado() {
  const pip = getFocusedPipLockState();
  if (pip.hasFocusedPip) {
    return {
      enabled: true, vista: false, panLocked: Boolean(pip.panLocked), zoomLocked: Boolean(pip.zoomLocked),
      setPan: setFocusedPipPanLocked, setZoom: setFocusedPipZoomLocked
    };
  }
  const v = getBloqueoVista();
  return {
    enabled: v.sePuede, vista: v.sePuede, panLocked: Boolean(v.panLocked), zoomLocked: Boolean(v.zoomLocked),
    setPan: panLocked => bloquearVista({ panLocked }), setZoom: zoomLocked => bloquearVista({ zoomLocked })
  };
}
