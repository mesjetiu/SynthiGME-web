/**
 * Un pin que no se ha podido conectar (ui/largeMatrix.js ya lo ha quitado): lo
 * borra también del historial de deshacer y dice qué ha fallado.
 *
 * @module ui/pinRechazado
 */

import { t } from '../i18n/index.js';
import { getLabelForSource, getLabelForDest } from './matrixTooltip.js';
import { showToast } from './toast.js';
import { undoRedoManager } from '../state/undoRedoManager.js';
import { ponerPinEnEstado } from '../state/pinEnEstado.js';

/** Un patch entero rechazado se dice una vez, no pin a pin. */
const MS_JUNTAR = 250;

let rechazados = [];
let aviso = null;

/** @param {{ sourceMap: Map, destMap: Map, fallos?: Map }} routing */
function porQue(routing, row, col) {
  const fallo = routing.fallos?.get(`${row}:${col}`);
  const origen = getLabelForSource(routing.sourceMap?.get(row));
  const destino = getLabelForDest(routing.destMap?.get(col));
  return {
    pin: `${origen} → ${destino}`,
    motivo: fallo === 'origen' || fallo === 'destino'
      ? t('toast.pinReason.module', { module: fallo === 'origen' ? origen : destino })
      : t('toast.pinReason.engine')
  };
}

/**
 * @param {'audio'|'control'} matriz
 * @param {object} routing - app._panel3Routing o app._panel6Routing
 */
export function pinRechazado(matriz, routing, row, col) {
  undoRedoManager.corregir(`rechazado:${matriz}:${row}:${col}`, (estado) => ponerPinEnEstado(estado, { matriz, r: row, c: col }, null));
  rechazados.push(porQue(routing, row, col));
  aviso ??= setTimeout(() => {
    const [{ pin, motivo }] = rechazados;
    const n = rechazados.length;
    rechazados = [];
    aviso = null;
    showToast(n === 1 ? t('toast.pinRejected', { pin, reason: motivo }) : t('toast.pinsRejected', { n, reason: motivo }),
      { level: 'warning', duration: 6000 });
  }, MS_JUNTAR);
}
