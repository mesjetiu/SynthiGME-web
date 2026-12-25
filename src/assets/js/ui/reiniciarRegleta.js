/**
 * «Reiniciar panel» en los de la regleta: los enchufes de A, B y C vuelven a estar conectados con la tarjeta de sonido como
 * de serie. No son parte del patch —son de la instalación, y no se deshacen—, así que se pregunta antes. En el D no hay
 * nada que perder: se sube la palanca PANEL LIGHTS, y la llave se queda como esté.
 */

import { t } from '../i18n/index.js';
import { setPanelLights } from '../utils/corriente.js';
import { nombreDePanel } from '../utils/paneles.js';
import { ConfirmDialog } from './confirmDialog.js';

const CON_CONEXIONES = ['panel-a', 'panel-b', 'panel-c'];

/** @returns {Promise<boolean>} si se ha hecho */
export async function reiniciarRegleta(panelId, { audioSettingsModal }) {
  if (panelId === 'panel-d') {
    setPanelLights(true);
    return true;
  }
  if (!CON_CONEXIONES.includes(panelId) || !audioSettingsModal) return false;
  const { confirmed } = await ConfirmDialog.show({
    title: t('contextMenu.resetSockets', { panel: nombreDePanel(panelId) }),
    message: t('contextMenu.resetSockets.message'),
    confirmText: t('common.yes'),
    cancelText: t('common.no')
  });
  if (confirmed) audioSettingsModal.resetPanelRoutingToDefaults(panelId);
  return confirmed;
}
