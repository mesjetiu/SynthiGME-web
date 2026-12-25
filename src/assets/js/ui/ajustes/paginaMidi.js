/**
 * Ajustes → MIDI: los aparatos que hay y qué mueve cada control. El interruptor sale del catálogo.
 *
 * @module ui/ajustes/paginaMidi
 */

import { t, rotular } from '../../i18n/index.js';
import { midiAccess } from '../../midi/midiAccess.js';
import { midiLearnManager } from '../../midi/midiLearnManager.js';
import { ConfirmDialog } from '../confirmDialog.js';
import { showToast } from '../toast.js';
import { el, grupo, fila, boton, detalleDe, escribir } from './piezas.js';

function filasDeAparatos() {
  if (!midiAccess.supported) return [fila({ detalle: 'midi.notSupported' })];
  const aparatos = midiAccess.getInputs();
  if (!aparatos.length) return [fila({ detalle: 'settings.midi.noDevices' })];
  return aparatos.map(({ name, manufacturer, state }) => {
    const luz = el('span', `midi-device-state midi-device-state--${state}`, state === 'connected' ? '●' : '○');
    luz.title = state;
    const f = fila({ control: [luz] });
    escribir(f.querySelector('.settings-row__label'), name);
    escribir(detalleDe(f), manufacturer);
    return f;
  });
}

function filasDeAsignaciones() {
  const asignaciones = midiLearnManager.getAllMappings();
  if (!asignaciones.length) return [fila({ detalle: 'settings.midi.noMappings' })];
  return asignaciones.map(asignacion => {
    const quitar = el('button', 'settings-shortcut-clear', '×');
    quitar.type = 'button';
    rotular(quitar, 'settings.midi.removeMapping', 'title');
    rotular(quitar, 'settings.midi.removeMapping', 'aria-label');
    quitar.addEventListener('click', () => midiLearnManager.removeMappingByKey(asignacion.midiKey));
    const f = fila({ control: [quitar] });
    escribir(f.querySelector('.settings-row__label'), asignacion.target.label || asignacion.target.moduleId);
    escribir(detalleDe(f), `${midiLearnManager._formatMIDISource(asignacion)} · ${asignacion.deviceName}`);
    return f;
  });
}

/** Con sus avisos y su pregunta. Lo usa también el menú de escritorio (electronMenuBridge.js). */
export const accionesMidi = {
  async exportar() {
    if (await midiLearnManager.downloadMappings()) showToast(t('settings.midi.exported'));
  },
  async importar() {
    const leido = await midiLearnManager.uploadMappings();
    if (!leido) return; // no se ha elegido ninguno
    if (leido.success) showToast(t('settings.midi.imported', { count: leido.count }));
    else showToast(t('settings.midi.importError'), { level: 'error', duration: 4000 });
  },
  async borrarTodas() {
    if (midiLearnManager.mappingCount === 0) return;
    const { confirmed } = await ConfirmDialog.show({
      title: t('settings.midi.clearConfirm'),
      confirmText: t('common.yes'),
      cancelText: t('common.no')
    });
    if (!confirmed) return;
    midiLearnManager.clearAllMappings();
    showToast(t('settings.midi.cleared'));
  }
};

/** Exportar, importar y borrar las asignaciones. */
export function crearAccionesMidi() {
  return el('div', 'settings-actions',
    boton('settings.midi.export', accionesMidi.exportar),
    boton('settings.midi.import', accionesMidi.importar),
    boton('settings.midi.clearAll', accionesMidi.borrarTodas, 'settings-button--danger'));
}

/** @returns {{nodos: HTMLElement[], alEnsenar: () => void}} */
export function crearPaginaMidi() {
  const aparatos = el('div', 'settings-list');
  const asignaciones = el('div', 'settings-list');
  const mirarAparatos = () => aparatos.replaceChildren(...filasDeAparatos());
  const mirarAsignaciones = () => asignaciones.replaceChildren(...filasDeAsignaciones());
  mirarAparatos();
  mirarAsignaciones();
  document.addEventListener('midi:statusChanged', mirarAparatos);
  document.addEventListener('midi:mappingChanged', mirarAsignaciones);
  document.addEventListener('midi:learnComplete', mirarAsignaciones);

  return {
    nodos: [
      grupo('settings.midi.devices', aparatos),
      grupo('settings.midi.mappings', asignaciones),
      crearAccionesMidi()
    ],
    alEnsenar() {
      // El permiso se pide al entrar aquí, no antes
      if (midiAccess.supported && !midiAccess.initialized) midiAccess.init().then(mirarAparatos);
      mirarAsignaciones();
    }
  };
}
