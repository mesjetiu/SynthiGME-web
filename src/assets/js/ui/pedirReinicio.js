/**
 * Reiniciar el Synthi entero, preguntando antes si así está puesto en Ajustes. Lo usan la barra
 * rápida, el atajo de teclado y el menú de Electron.
 */

import { guardarAjuste } from '../utils/almacen.js';
import { t } from '../i18n/index.js';
import { ConfirmDialog } from './confirmDialog.js';
import { STORAGE_KEYS } from '../utils/constants.js';

const reiniciar = () => document.dispatchEvent(new CustomEvent('synth:resetToDefaults'));

export async function pedirReinicio() {
  if (localStorage.getItem(STORAGE_KEYS.CONFIRM_SYNTH_RESET) === 'false') {
    reiniciar();
    return;
  }
  const result = await ConfirmDialog.show({
    title: t('synth.reset.confirm'),
    confirmText: t('common.yes'),
    cancelText: t('common.no'),
    rememberKey: 'skip-reset-confirm',
    rememberText: t('common.dontAskAgain')
  });
  if (result.confirmed) {
    // «No volver a preguntar» es el mismo ajuste que el de Ajustes → General
    if (result.remember) {
      guardarAjuste(STORAGE_KEYS.CONFIRM_SYNTH_RESET, false);
      document.dispatchEvent(new CustomEvent('synth:settingChanged', { detail: { key: 'confirmReset', value: false } }));
    }
    reiniciar();
  }
  ConfirmDialog.clearRememberedChoice('skip-reset-confirm');
}
