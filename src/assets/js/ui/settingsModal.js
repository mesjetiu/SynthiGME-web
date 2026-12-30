/**
 * La ventana de Ajustes: a la izquierda las secciones y a la derecha lo de cada una, en filas.
 *
 * Aquí está la ventana: abrirla, ir de una página a otra y tener los controles al día. Qué
 * ajustes hay y qué hace cada uno, en `ajustes/catalogo.js`; lo que no es una lista de filas
 * (atajos, OSC, MIDI, acerca de), en su fichero de `ajustes/`; las tarjetas y las conexiones, en
 * `audioSettingsModal.js`, y la grabadora, en `recordingSettingsModal.js`.
 *
 * En el móvil ocupa la pantalla. De pie se ve o la lista de secciones o una de ellas; tumbado,
 * las dos. Lo reparte el CSS con `data-nivel`, para que girarlo con ella abierta no pierda nada:
 * - `indice`: abierta sin pedir ninguna sección
 * - `pagina`: una sección
 * - `subpagina`: lo que abre una fila con flecha (las conexiones, los atajos)
 */

import { t, rotular, onLocaleChange } from '../i18n/index.js';
import { enAndroid } from '../utils/entorno.js';
import { checkForUpdates, applyUpdate, hasWaitingUpdate, onUpdateAvailable } from '../utils/serviceWorker.js';
import { STORAGE_KEYS, AUTOSAVE_INTERVALS } from '../utils/constants.js';
import { guardarAjuste, leerSiNo } from '../utils/almacen.js';
import { sessionManager } from '../state/sessionManager.js';
import { ConfirmDialog } from './confirmDialog.js';
import { abrirDialogo, cerrarDialogo } from './dialogos.js';
import { crearCierre } from './cierre.js';
import { CATALOGO, aplicarEstiloDeMandos, intervaloDeAutoguardado } from './ajustes/catalogo.js';
import {
  el, texto, grupo, interruptor, desplegable, deslizador, filaBoton, filaSigue, subpagina, detalleDe, escribir
} from './ajustes/piezas.js';
import { crearAtajos, cancelarCaptura, refrescarAtajos } from './ajustes/atajos.js';
import { crearPaginaOsc, hayOsc } from './ajustes/paginaOsc.js';
import { crearPaginaMidi } from './ajustes/paginaMidi.js';
import { crearAcercaDe, version } from './ajustes/acercaDe.js';

/** Las secciones, en el orden en que salen. OSC, solo donde hay OSC. */
const PESTANAS = ['general', 'interface', 'controls', 'audio', 'midi', 'osc', 'advanced', 'about'];

const PIEZAS = { interruptor, desplegable, deslizador };

const ICONOS = {
  general: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
    <circle cx="12" cy="12" r="3"/>
    <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1 0 2.83 2 2 0 0 1-2.83 0l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-2 2 2 2 0 0 1-2-2v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83 0 2 2 0 0 1 0-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1-2-2 2 2 0 0 1 2-2h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 0-2.83 2 2 0 0 1 2.83 0l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 2-2 2 2 0 0 1 2 2v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 0 2 2 0 0 1 0 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 2 2 2 2 0 0 1-2 2h-.09a1.65 1.65 0 0 0-1.51 1z"/>
  </svg>`,
  interface: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
    <rect x="2" y="3" width="20" height="14" rx="2" ry="2"/>
    <line x1="8" y1="21" x2="16" y2="21"/>
    <line x1="12" y1="17" x2="12" y2="21"/>
  </svg>`,
  audio: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
    <polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/>
    <path d="M19.07 4.93a10 10 0 0 1 0 14.14"/>
    <path d="M15.54 8.46a5 5 0 0 1 0 7.07"/>
  </svg>`,
  controls: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
    <path d="M8 13V5.5a1.5 1.5 0 0 1 3 0V12"/>
    <path d="M11 11.5v-2a1.5 1.5 0 0 1 3 0V12"/>
    <path d="M14 10.5a1.5 1.5 0 0 1 3 0V12"/>
    <path d="M17 11.5a1.5 1.5 0 0 1 3 0V16a6 6 0 0 1-6 6h-1.8a6 6 0 0 1-5-2.7L4 14.5a1.5 1.5 0 0 1 2.6-1.5L8 14.5"/>
  </svg>`,
  advanced: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
    <line x1="4" y1="21" x2="4" y2="14"/>
    <line x1="4" y1="10" x2="4" y2="3"/>
    <line x1="12" y1="21" x2="12" y2="12"/>
    <line x1="12" y1="8" x2="12" y2="3"/>
    <line x1="20" y1="21" x2="20" y2="16"/>
    <line x1="20" y1="12" x2="20" y2="3"/>
    <line x1="1" y1="14" x2="7" y2="14"/>
    <line x1="9" y1="8" x2="15" y2="8"/>
    <line x1="17" y1="16" x2="23" y2="16"/>
  </svg>`,
  osc: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
    <path d="M22 12h-4l-3 9L9 3l-3 9H2"/>
  </svg>`,
  midi: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">
    <circle cx="12" cy="12" r="10"/>
    <circle cx="8" cy="9" r="1.2" fill="currentColor"/>
    <circle cx="16" cy="9" r="1.2" fill="currentColor"/>
    <circle cx="6" cy="13" r="1.2" fill="currentColor"/>
    <circle cx="18" cy="13" r="1.2" fill="currentColor"/>
    <circle cx="12" cy="15" r="1.2" fill="currentColor"/>
  </svg>`,
  about: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
    <circle cx="12" cy="12" r="10"/>
    <line x1="12" y1="16" x2="12" y2="12"/>
    <line x1="12" y1="8" x2="12.01" y2="8"/>
  </svg>`
};

const valorDe = (control) => control.type === 'checkbox' ? control.checked : control.value;

export class SettingsModal {
  /**
   * @param {Object} options
   * @param {Function} [options.onAutoSaveIntervalChange] - Ha cambiado el intervalo de autoguardado
   * @param {Function} [options.onSaveOnExitChange]
   * @param {Function} [options.onRestoreOnStartChange]
   * @param {Function} [options.onWakeLockChange]
   * @param {import('./audioSettingsModal.js').AudioSettingsModal} [options.audioSettingsModal]
   * @param {import('./recordingSettingsModal.js').RecordingSettingsModal} [options.recordingSettingsModal]
   */
  constructor(options = {}) {
    this.onAutoSaveIntervalChange = options.onAutoSaveIntervalChange;
    this.onSaveOnExitChange = options.onSaveOnExitChange;
    this.onRestoreOnStartChange = options.onRestoreOnStartChange;
    this.onWakeLockChange = options.onWakeLockChange;
    this.audioSettingsModal = options.audioSettingsModal;
    this.recordingSettingsModal = options.recordingSettingsModal;

    this.isOpen = false;
    this.activeTab = 'general';
    /** Página de cada sección, según se van haciendo */
    this.tabContents = {};
    this.tabButtons = {};
    /** id → { def, fila, control, pintar }, de lo que sale del catálogo */
    this._ajustes = new Map();

    aplicarEstiloDeMandos();
    this._create();

    this._soltar = [
      onLocaleChange(() => this._refrescar()),
      onUpdateAvailable((hay) => { if (hay) this._pintarActualizacion('pendingInstall'); })
    ];
    this._alCambiarDSP = (e) => {
      const casilla = this._ajustes.get('dspEnabledCheckbox')?.control;
      if (casilla) casilla.checked = e.detail?.enabled ?? true;
    };
    this._ponerAlDia = () => { if (this.isOpen) this._refrescar(); };
    document.addEventListener('synth:dspChanged', this._alCambiarDSP);
    // Todos se pueden cambiar desde fuera con la ventana abierta
    document.addEventListener('synth:cabecerasFijasChange', this._ponerAlDia);
    document.addEventListener('synth:minimapaChange', this._ponerAlDia);
    document.addEventListener('synth:lucesPuestas', this._ponerAlDia);
    document.addEventListener('midi:enabledChanged', this._ponerAlDia);
  }

  // ─────────────────────────────────────────────────────────────────────────
  // La ventana
  // ─────────────────────────────────────────────────────────────────────────

  /**
   * Abre la ventana.
   * @param {string} [tabId] - Sección a la que ir
   * @param {string} [subpagina]
   * @param {string} [control] - `id` de lo que se quiere tener delante
   */
  open(tabId, subpagina = null, control = null) {
    this._abrir(tabId);
    if (subpagina) this._abrirSubpagina(subpagina);
    const destino = control && this.modal.querySelector(`[id="${control}"]`);
    // Detrás del foco que pone `_abrir`
    if (destino) requestAnimationFrame(() => {
      destino.focus({ preventScroll: true });
      destino.scrollIntoView?.({ block: 'center' });
    });
  }

  _abrir(tabId) {
    const pedida = Object.hasOwn(this.tabButtons, tabId ?? '') ? tabId : null;
    if (this.isOpen) {
      // Ya abierta y piden una sección (menú de Electron): se lleva ahí
      if (pedida) this._switchTab(pedida);
      return;
    }
    this.isOpen = true;
    this._refrescar();
    this._switchTab(pedida ?? this.activeTab);
    if (!pedida) this._nivel('indice');

    this.overlay.classList.add('settings-overlay--visible');
    this.overlay.setAttribute('aria-hidden', 'false');
    abrirDialogo('ajustes', this.overlay, () => this._atras());
    requestAnimationFrame(() => this.cerrarBtn.focus({ preventScroll: true }));
  }

  close() {
    if (!this.isOpen) return;
    this.isOpen = false;
    cancelarCaptura();
    this.audioSettingsModal?.cancelarPrueba();
    this.overlay.classList.remove('settings-overlay--visible');
    cerrarDialogo(this.overlay);
    this.overlay.setAttribute('aria-hidden', 'true');
  }

  toggle() {
    if (this.isOpen) this.close();
    else this.open();
  }

  /** Escape y el atrás del móvil: un paso atrás, y desde lo primero que se vio, cerrar. */
  _atras() {
    // Esperando la tecla de un atajo, deja el que había
    if (cancelarCaptura()) return;
    if (this.modal.dataset.nivel === 'subpagina') this._cerrarSubpagina();
    // Solo hay índice al que volver si la flecha se ve: de pie en el móvil
    else if (this.modal.dataset.nivel === 'pagina' && this.atrasBtn.offsetParent) this._nivel('indice');
    else this.close();
  }

  _nivel(nivel) {
    this.modal.dataset.nivel = nivel;
  }

  _create() {
    this.overlay = el('div', 'settings-overlay');
    this.overlay.setAttribute('aria-hidden', 'true');
    this.overlay.addEventListener('click', (e) => { if (e.target === this.overlay) this.close(); });

    const titulo = texto('h2', 'settings-modal__title', 'settings.title');
    titulo.id = 'settingsTitle';
    const secciones = el('div', 'settings-modal__tabs');
    secciones.setAttribute('role', 'tablist');
    secciones.setAttribute('aria-labelledby', 'settingsTitle');
    for (const id of PESTANAS) {
      if (id === 'osc' && !hayOsc()) continue;
      const icono = el('span', 'settings-modal__tab-icon');
      icono.innerHTML = ICONOS[id];
      const b = el('button', 'settings-modal__tab', icono, texto('span', 'settings-modal__tab-label', `settings.tab.${id}`));
      b.type = 'button';
      b.dataset.tab = id;
      b.setAttribute('role', 'tab');
      b.addEventListener('click', () => this._switchTab(id));
      this.tabButtons[id] = b;
      secciones.append(b);
    }

    this.atrasBtn = el('button', 'settings-modal__back');
    this.atrasBtn.type = 'button';
    rotular(this.atrasBtn, 'settings.back', 'aria-label');
    this.atrasBtn.addEventListener('click', () => this._atras());
    this.tituloPagina = el('h3', 'settings-modal__content-title');
    this.bodyElement = el('div', 'settings-modal__body');
    this.bodyElement.addEventListener('click', (e) => {
      const sigue = e.target.closest?.('[data-abre]');
      if (sigue) this._abrirSubpagina(sigue.dataset.abre);
    });

    this.cerrarBtn = crearCierre('settings-modal__close', 'settings.close', () => this.close());

    this.modal = el('div', 'settings-modal',
      el('nav', 'settings-modal__nav', titulo, secciones),
      el('div', 'settings-modal__page',
        el('div', 'settings-modal__content-header', this.atrasBtn, this.tituloPagina),
        this.bodyElement),
      this.cerrarBtn);
    this.modal.setAttribute('role', 'dialog');
    this.modal.setAttribute('aria-labelledby', 'settingsTitle');
    this.modal.setAttribute('aria-modal', 'true');

    this._switchTab('general');
    this._nivel('indice');
    this.overlay.append(this.modal);
    document.body.append(this.overlay);
  }

  // ─────────────────────────────────────────────────────────────────────────
  // Las páginas
  // ─────────────────────────────────────────────────────────────────────────

  /** Hace la página de una sección la primera vez que hace falta. */
  _asegurarPestana(tabId) {
    if (this.tabContents[tabId]) return true;
    if (!Object.hasOwn(this.tabButtons, tabId)) return false;
    const pagina = el('div', 'settings-page', ...this._contenido(tabId));
    const contenido = el('div', 'settings-tab-content', pagina, ...pagina.querySelectorAll('.settings-subpage'));
    contenido.dataset.tab = tabId;
    contenido.setAttribute('role', 'tabpanel');
    this.tabContents[tabId] = contenido;
    this.bodyElement.append(contenido);
    this._refrescar();
    return true;
  }

  _contenido(tabId) {
    const deCatalogo = (CATALOGO[tabId] ?? []).map(g => this._grupo(g)).filter(Boolean);
    switch (tabId) {
      case 'audio':
        return [
          ...deCatalogo,
          this.audioSettingsModal?.createEmbeddableContent(),
          this.recordingSettingsModal?.createEmbeddableContent()
        ];
      case 'osc': return crearPaginaOsc();
      case 'midi': {
        this._midi = crearPaginaMidi();
        return [...deCatalogo, ...this._midi.nodos];
      }
      case 'about': return crearAcercaDe();
      default: return deCatalogo;
    }
  }

  _grupo({ titulo, filas }) {
    return grupo(titulo, ...filas
      .filter(def => def.existe?.() ?? true)
      .flatMap(def => def.propia ? this[def.propia]() : this._fila(def)));
  }

  /** Una fila del catálogo, con su control enlazado. */
  _fila(def) {
    const { fila, control, pintar } = PIEZAS[def.tipo]({ ...def, opciones: def.opciones?.() });
    const poner = async () => {
      // Si falla, el control vuelve a decir lo que hay
      try { await def.poner(valorDe(control), this); } finally { this._refrescar(); }
    };
    control.addEventListener('change', poner);
    if (def.vivo) control.addEventListener('input', () => def.poner(valorDe(control), this));
    this._ajustes.set(def.id, { def, fila, control, pintar });
    return fila;
  }

  /** Pone todos los controles como está lo guardado, y enseña o esconde lo que toque. */
  _refrescar() {
    for (const { def, fila, control, pintar } of this._ajustes.values()) {
      const valor = def.leer();
      if (control.type === 'checkbox') control.checked = valor;
      else control.value = String(valor);
      pintar?.();
      control.disabled = !(def.activo?.() ?? true);
      fila.hidden = !(def.visible?.() ?? true);
      if (def.compuesto) escribir(detalleDe(fila), def.compuesto());
    }
    if (this.tabContents.controls) refrescarAtajos(this.tabContents.controls);
    if (this._actualizacion) this._pintarActualizacion();
  }

  _switchTab(tabId) {
    if (!this._asegurarPestana(tabId)) return;
    cancelarCaptura();
    this.activeTab = tabId;
    for (const [id, b] of Object.entries(this.tabButtons)) {
      b.classList.toggle('settings-modal__tab--active', id === tabId);
      b.setAttribute('aria-selected', String(id === tabId));
    }
    for (const [id, contenido] of Object.entries(this.tabContents)) {
      contenido.classList.toggle('settings-tab-content--active', id === tabId);
    }
    this._ensenarPagina();
    this.bodyElement.scrollTop = 0;

    if (tabId === 'audio') this.audioSettingsModal?.refreshDevices();
    if (tabId === 'midi') this._midi.alEnsenar();
  }

  /** La página de la sección, sin ninguna de las suyas de dentro abierta. */
  _ensenarPagina() {
    for (const s of this.tabContents[this.activeTab].children) s.hidden = s.matches('.settings-subpage');
    rotular(this.tituloPagina, `settings.tab.${this.activeTab}`);
    this._nivel('pagina');
  }

  _abrirSubpagina(nombre) {
    const contenido = this.tabContents[this.activeTab];
    const destino = contenido.querySelector(`[data-subpagina="${nombre}"]`);
    if (!destino) return;
    this._volverA = { fila: contenido.querySelector(`[data-abre="${nombre}"]`), altura: this.bodyElement.scrollTop };
    for (const s of contenido.children) s.hidden = s !== destino;
    rotular(this.tituloPagina, destino.dataset.titulo);
    this._nivel('subpagina');
    this.bodyElement.scrollTop = 0;
    this.atrasBtn.focus({ preventScroll: true });
  }

  _cerrarSubpagina() {
    cancelarCaptura();
    this._ensenarPagina();
    // Donde se estaba
    this.bodyElement.scrollTop = this._volverA?.altura ?? 0;
    this._volverA?.fila?.focus({ preventScroll: true });
  }

  // ─────────────────────────────────────────────────────────────────────────
  // Filas que no son un control del catálogo
  // ─────────────────────────────────────────────────────────────────────────

  filaDeAtajos() {
    return [
      filaSigue({ nombre: 'settings.shortcuts', subpagina: 'atajos' }),
      subpagina('atajos', 'settings.shortcuts', ...crearAtajos())
    ];
  }

  filaDeRestaurar() {
    return filaBoton({
      nombre: 'settings.reset',
      detalle: 'settings.reset.description',
      boton: 'settings.reset.button',
      claseBoton: 'settings-button--danger settings-reset-btn--danger',
      alPulsar: () => this._handleReset()
    }).fila;
  }

  async _handleReset() {
    const { confirmed } = await ConfirmDialog.show({
      title: t('settings.reset.confirm'),
      confirmText: t('common.yes'),
      cancelText: t('common.no')
    });
    if (!confirmed) return;
    // Lo que se ha asignado a mano no es un ajuste: cuesta hacerlo, y cada cosa tiene su botón para borrarlo
    const seQueda = [STORAGE_KEYS.MIDI_MAPPINGS, STORAGE_KEYS.KEYBOARD_SHORTCUTS];
    const claves = Array.from({ length: localStorage.length }, (_, i) => localStorage.key(i));
    // Con dos puntos hay dos: cómo se toca el teclado y dónde está el registro de OSC
    claves.filter(clave => /^synthigme[-:]/.test(clave) && !seQueda.includes(clave)).forEach(clave => localStorage.removeItem(clave));
    // Que al recargar no se guarde otra vez lo último que había
    sessionManager.markClean();
    window.location.reload();
  }

  filaDeActualizaciones() {
    const { fila, control } = filaBoton({
      boton: 'settings.updates.check',
      claseBoton: 'settings-update-btn',
      alPulsar: () => this._handleCheckUpdate()
    });
    this._actualizacion = { fila, control, estado: '' };
    this._pintarActualizacion(hasWaitingUpdate() ? 'pendingInstall' : '');
    return fila;
  }

  /** @param {string} [estado] - Final de la clave `settings.updates.…`; sin él, el que había */
  _pintarActualizacion(estado = this._actualizacion?.estado) {
    if (!this._actualizacion) return;
    const { fila, control } = this._actualizacion;
    this._actualizacion.estado = estado;
    // En Android no se instala sola: se enseña dónde bajarla
    const apk = estado === 'pendingInstall' && enAndroid();
    const ocupado = estado === 'checking' || estado === 'installing';
    escribir(fila.querySelector('.settings-row__label'), `${t('settings.updates.version')} ${version()}`);
    escribir(detalleDe(fila), estado && !ocupado ? t(`settings.updates.${apk ? 'available' : estado}`) : '');
    detalleDe(fila).classList.toggle('settings-row__detail--warning', estado === 'error' || estado === 'pendingInstall');
    rotular(control, `settings.updates.${ocupado ? estado : apk ? 'download' : estado === 'pendingInstall' ? 'installAndReload' : 'check'}`);
    control.disabled = ocupado;
  }

  async _handleCheckUpdate() {
    // En el escritorio no hay service worker: se mira en las versiones publicadas
    if (hayOsc()) {
      window.open('https://github.com/mesjetiu/SynthiGME-web/releases', '_blank');
      return;
    }
    if (this._actualizacion.estado === 'pendingInstall' || hasWaitingUpdate()) {
      this._pintarActualizacion(enAndroid() ? 'pendingInstall' : 'installing');
      applyUpdate();
      return;
    }
    this._pintarActualizacion('checking');
    let estado = 'error';
    try {
      const { error, found } = await checkForUpdates();
      if (!error) estado = found ? 'pendingInstall' : 'upToDate';
    } catch { /* se queda en error */ }
    this._pintarActualizacion(estado);
  }

  // ─────────────────────────────────────────────────────────────────────────
  // Para el menú de Electron (electronMenuBridge.js), que mueve estos mismos controles
  // ─────────────────────────────────────────────────────────────────────────

  /** Hace las páginas de los ajustes que están en el menú y avisa de cualquier cambio. */
  enlazarMenu(alCambiar) {
    for (const tab of ['interface', 'controls', 'audio', 'midi', 'osc', 'advanced']) this._asegurarPestana(tab);
    this.modal.addEventListener('change', alCambiar);
  }

  /**
   * Cambia un ajuste como si se hubiera tocado aquí.
   * @param {string} id - El del control
   * @returns {boolean} false si no existe, no se puede tocar ahora o no admite ese valor
   */
  ponerAjuste(id, valor) {
    const control = this.modal.querySelector(`[id="${id}"]`);
    if (!control || control.disabled) return false;
    if (control.type === 'checkbox') {
      control.checked = Boolean(valor);
    } else {
      const antes = control.value;
      control.value = String(valor);
      if (control.value !== String(valor)) {
        control.value = antes;
        return false;
      }
      control.dispatchEvent(new Event('input', { bubbles: true }));
    }
    control.dispatchEvent(new Event('change', { bubbles: true }));
    return true;
  }

  /** Cómo está todo ahora: id del control → valor. */
  leerAjustes() {
    this._refrescar();
    return Object.fromEntries([...this.modal.querySelectorAll('input[id], select[id]')].map(c => [c.id, valorDe(c)]));
  }

  // ─────────────────────────────────────────────────────────────────────────
  // Lo que preguntan otros
  // ─────────────────────────────────────────────────────────────────────────

  getAutoSaveIntervalMs() { return AUTOSAVE_INTERVALS[intervaloDeAutoguardado()] || 0; }
  getSaveOnExit() { return leerSiNo(STORAGE_KEYS.SAVE_ON_EXIT, true); }
  getRestoreOnStart() { return leerSiNo(STORAGE_KEYS.RESTORE_ON_START, true); }
  getAskBeforeRestore() { return leerSiNo(STORAGE_KEYS.ASK_BEFORE_RESTORE, true); }

  /** La pregunta de restaurar tiene su «no volver a preguntar»: la respuesta llega aquí. */
  setAskBeforeRestore(si) {
    guardarAjuste(STORAGE_KEYS.ASK_BEFORE_RESTORE, si);
    this._refrescar();
  }

  destroy() {
    this._soltar.forEach(f => f?.());
    document.removeEventListener('synth:dspChanged', this._alCambiarDSP);
    document.removeEventListener('synth:cabecerasFijasChange', this._ponerAlDia);
    document.removeEventListener('synth:minimapaChange', this._ponerAlDia);
    document.removeEventListener('synth:lucesPuestas', this._ponerAlDia);
    document.removeEventListener('midi:enabledChanged', this._ponerAlDia);
    this.overlay.remove();
  }
}
