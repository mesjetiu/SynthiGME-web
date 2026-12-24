/**
 * Ajustes → Manejo → Atajos de teclado: una fila por acción. Se toca la casilla y se pulsa la
 * combinación nueva; si es de otra acción o está reservada, lo dice y se queda la de antes.
 *
 * @module ui/ajustes/atajos
 */

import { t, rotular } from '../../i18n/index.js';
import { keyboardShortcuts } from '../keyboardShortcuts.js';
import { el, texto, boton, parrafo, detalleDe, escribir, fila } from './piezas.js';

const SUELTA = { shift: false, ctrl: false, alt: false };

/** Las que son una tecla que se mantiene pulsada: solo valen estas dos. */
const MANTENIDAS = {
  showPanelHints: { deSerie: 'Alt' },
  signalFlow: { deSerie: 'Control', suceso: 'synth:signalFlowKeyChanged' }
};

/** Lo que se está capturando, si algo. */
let captura = null;

function pintar(casilla) {
  const atajo = keyboardShortcuts.get(casilla.dataset.actionId);
  casilla.value = atajo ? keyboardShortcuts.formatBinding(atajo) : t('settings.shortcuts.none');
  casilla.classList.toggle('empty', !atajo);
}

/** Deja de esperar una tecla y vuelve a enseñar el atajo que hay. @returns {boolean} si esperaba */
export function cancelarCaptura() {
  if (!captura) return false;
  const { casilla, alPulsar } = captura;
  captura = null;
  document.removeEventListener('keydown', alPulsar, true);
  casilla.removeEventListener('blur', cancelarCaptura);
  casilla.classList.remove('recording');
  pintar(casilla);
  return true;
}

function capturar(casilla, aviso) {
  cancelarCaptura();
  escribir(aviso, '');
  casilla.classList.add('recording');
  casilla.value = t('settings.shortcuts.press');

  const alPulsar = (e) => {
    if (['Shift', 'Control', 'Alt', 'Meta', 'Escape'].includes(e.key)) return; // Escape lo atiende la ventana
    e.preventDefault();
    e.stopPropagation();
    const key = e.key.toUpperCase();
    if (keyboardShortcuts.isReservedKey(key)) {
      rotular(aviso, 'settings.shortcuts.reserved');
    } else {
      const { conflict } = keyboardShortcuts.set(casilla.dataset.actionId, { key, shift: e.shiftKey, ctrl: e.ctrlKey, alt: e.altKey });
      if (conflict) escribir(aviso, t('settings.shortcuts.conflict', { action: t(`settings.shortcuts.${conflict}`) }));
    }
    cancelarCaptura();
  };
  captura = { casilla, alPulsar };
  document.addEventListener('keydown', alPulsar, true);
  casilla.addEventListener('blur', cancelarCaptura);
}

function filaDeAtajo(actionId) {
  const nombre = `settings.shortcuts.${actionId}`;
  const mantenida = MANTENIDAS[actionId];
  if (mantenida) {
    const lista = el('select', 'settings-select');
    lista.dataset.actionId = actionId;
    for (const [valor, rotulo] of [['Alt', 'Alt'], ['Control', 'Ctrl']]) {
      const opcion = el('option', '', rotulo);
      opcion.value = valor;
      lista.append(opcion);
    }
    lista.value = keyboardShortcuts.get(actionId)?.key || mantenida.deSerie;
    lista.addEventListener('change', () => {
      keyboardShortcuts.set(actionId, { key: lista.value, ...SUELTA });
      if (mantenida.suceso) document.dispatchEvent(new CustomEvent(mantenida.suceso, { detail: { key: lista.value } }));
    });
    return fila({ nombre, control: [lista], etiqueta: 'label', clase: 'settings-row--select' });
  }

  const casilla = el('input', 'settings-shortcut-input');
  casilla.type = 'text';
  casilla.readOnly = true;
  casilla.dataset.actionId = actionId;
  pintar(casilla);

  const quitar = el('button', 'settings-shortcut-clear', '×');
  quitar.type = 'button';
  rotular(quitar, 'settings.shortcuts.clear', 'title');
  rotular(quitar, 'settings.shortcuts.clear', 'aria-label');

  const f = fila({ nombre, control: [casilla, quitar] });
  const aviso = detalleDe(f);
  aviso.classList.add('settings-row__detail--warning');
  rotular(casilla, nombre, 'aria-label');
  casilla.addEventListener('click', () => capturar(casilla, aviso));
  quitar.addEventListener('click', () => {
    cancelarCaptura();
    keyboardShortcuts.clear(actionId);
    escribir(aviso, '');
    pintar(casilla);
  });
  return f;
}

/** Los atajos que hay, después de volver a los de serie o de cambiar de idioma. */
export function refrescarAtajos(raiz) {
  if (captura) return;
  for (const casilla of raiz.querySelectorAll('.settings-shortcut-input')) pintar(casilla);
}

/** Todo lo que lleva la página. */
export function crearAtajos() {
  const actionIds = keyboardShortcuts.getActionIds();
  const filas = el('div', 'settings-group__box settings-shortcuts-list', ...actionIds.map(filaDeAtajo));
  const restaurar = boton('settings.shortcuts.resetDefaults', () => {
    keyboardShortcuts.resetToDefaults();
    refrescarAtajos(filas);
    for (const aviso of filas.querySelectorAll('.settings-row__detail--warning')) escribir(aviso, '');
    for (const lista of filas.querySelectorAll('select')) {
      lista.value = keyboardShortcuts.get(lista.dataset.actionId)?.key;
      lista.dispatchEvent(new Event('change'));
    }
  }, 'settings-shortcuts-reset');
  return [
    parrafo('settings.shortcuts.description'),
    filas,
    texto('p', 'settings-note', 'settings.shortcuts.knobModifiers'),
    texto('p', 'settings-note', 'settings.shortcuts.knobKeys'),
    el('div', 'settings-actions', restaurar)
  ];
}
