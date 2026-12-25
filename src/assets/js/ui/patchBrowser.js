/**
 * ═══════════════════════════════════════════════════════════════════════════
 * PATCH BROWSER - SynthiGME
 * ═══════════════════════════════════════════════════════════════════════════
 * 
 * Ventana flotante arrastrable para navegar, cargar, guardar y gestionar patches.
 * No bloquea la interacción con el canvas ni con las PiP.
 * Diseñado para uso en performances en vivo con interfaz propia
 * (sin diálogos del sistema operativo).
 * 
 * Layout:
 *   ┌──────────────────────────────┐
 *   │  PATCHES                 ✕  │  ← Header arrastrable
 *   ├──────────────────────────────┤
 *   │  Guardados │ Sonidos de ejemplo │  ← Los segundos, de sonidos/lista.js
 *   ├──────────────────────────────┤
 *   │  [nombre_patch__________]   │  ← Input editable (copy/paste)
 *   │  [💾 Nuevo] [💾 Sobrescribir]│  ← Guardar / sobrescribir
 *   ├──────────────────────────────┤
 *   │  [🔍 Buscar...]             │  ← Filtro
 *   │  [Cargar][Export][Ren][🗑]  │  ← Acciones (siempre visibles)
 *   ├──────────────────────────────┤
 *   │  │ ○ Patch 1       fecha │  │
 *   │  │ ● Patch 2       fecha │  │  ← Solo esta zona hace scroll
 *   │  │ ○ Patch 3       fecha │  │
 *   ├──────────────────────────────┤
 *   │  [📥 Importar]              │  ← Importar archivo
 *   └──────────────────────────────┘
 * 
 * ═══════════════════════════════════════════════════════════════════════════
 */

import { t, onLocaleChange, rotular } from '../i18n/index.js';
import { apuntarAbierto } from './dialogos.js';
import { ConfirmDialog } from './confirmDialog.js';
import { InputDialog } from './inputDialog.js';
import { showToast } from './toast.js';
import { createLogger } from '../utils/logger.js';
import { STORAGE_KEYS } from '../utils/constants.js';
import { serializePipState, closeAllPips, openPip } from './pipManager.js';
import { serializeKeyboardState, restoreKeyboardState } from './keyboardWindow.js';
import { serializeNotes, deserializeNotes } from './panelNotes.js';

const log = createLogger('PatchBrowser');
import {
  listPatches,
  loadPatch,
  savePatch,
  deletePatch,
  renamePatch,
  exportPatchToFile,
  importPatchFromFile,
  createEmptyPatch
} from '../state/index.js';
import { dentroDeLoLibre, zonaLibre } from '../utils/zonaLibre.js';

const ICON_SPRITE = './assets/icons/ui-sprite.svg';

/**
 * Genera SVG inline para un icono del sprite.
 * @param {string} symbolId - ID del símbolo en el sprite
 * @returns {string} HTML del SVG
 */
function iconSvg(symbolId) {
  return `
    <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" focusable="false"
      fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
      <use href="${ICON_SPRITE}#${symbolId}"></use>
    </svg>
  `;
}

/**
 * Ventana flotante de navegación de patches.
 */
export class PatchBrowser {
  /**
   * @param {Object} options
   * @param {Function} [options.onLoad] - Callback cuando se carga un patch
   * @param {Function} [options.onSave] - Devuelve el estado actual, para guardarlo
   * @param {Function} [options.onSaved] - Callback cuando ya está guardado
   */
  constructor(options = {}) {
    this.onLoad = options.onLoad;
    this.onSave = options.onSave;
    this.onSaved = options.onSaved;
    /** Pregunta antes de cargar, con el nombre del patch: si dice que no, no se carga (tutoriales/). */
    this.antesDeCargar = null;
    
    /** @type {Array<{id: number, name: string, savedAt: string}>} */
    this.patches = [];
    
    /** @type {number|null} */
    this.selectedPatchId = null;
    
    /** @type {string} */
    this.searchQuery = '';
    
    // Elementos DOM
    this.modal = null;
    this.patchList = null;
    this.searchInput = null;
    this.nameInput = null;
    this.saveNewBtn = null;
    this.overwriteBtn = null;
    this.includeVisualCheckbox = null;
    this.isOpen = false;
    
    // Drag state
    this._isDragging = false;
    this._dragOffset = { x: 0, y: 0 };
    this._dragPointerId = null;
    this._arrastrada = false;
    
    // Crear UI
    this._create();
    
    // Escuchar cambios de idioma
    this._unsubscribeLocale = onLocaleChange(() => this._updateTexts());

    // Al girar el aparato o cambiar el tamaño, la ventana no se queda fuera
    this._alCambiarTamano = () => {
      if (this.isOpen) this._colocar();
    };
    window.addEventListener('resize', this._alCambiarTamano);
  }
  
  /**
   * Abre el modal y carga la lista de patches.
   * @param {{ ver?: 'guardados'|'sonidos'|'demos' }} [opciones] - por qué pestaña
   */
  async open({ ver = 'guardados' } = {}) {
    if (this.isOpen) return this._ver(ver);
    this.isOpen = true;
    apuntarAbierto(this, () => this.isOpen, () => this.close());
    await this._ver(ver);
    
    await this._loadPatches();
    this._render();
    
    this._colocar();
    
    this.modal.classList.add('patch-browser-modal--visible');
    this.modal.setAttribute('aria-hidden', 'false');
    
    document.dispatchEvent(new CustomEvent('synth:patchBrowserChanged', {
      detail: { open: true }
    }));
    
    // Focus en el input de nombre
    if (ver === 'guardados') requestAnimationFrame(() => {
      this.nameInput?.focus();
      this.nameInput?.select();
    });
  }
  
  /**
   * Cierra el modal.
   */
  close() {
    if (!this.isOpen) return;
    this.isOpen = false;
    this.modal.classList.remove('patch-browser-modal--visible');
    this.modal.setAttribute('aria-hidden', 'true');
    this.selectedPatchId = null;
    this._updateActionButtons();
    this._updateSaveButtons();
    
    document.dispatchEvent(new CustomEvent('synth:patchBrowserChanged', {
      detail: { open: false }
    }));
  }
  
  /**
   * Enseña una de las pestañas: lo guardado, los sonidos de ejemplo o las demos, que ni se borran ni se pisan.
   * @param {'guardados'|'sonidos'|'demos'} cual
   */
  async _ver(cual) {
    const lista = this.listas[cual];
    if (lista && !lista.childElementCount) {
      const { crearLista } = await (cual === 'demos' ? import('../demos/lista.js') : import('../sonidos/lista.js'));
      lista.replaceChildren(crearLista());
    }
    this.modal.classList.toggle('patch-browser-modal--ejemplos', !!lista);
    for (const l of Object.values(this.listas)) l.hidden = l !== lista;
    this.pestanas.forEach(p => p.setAttribute('aria-selected', String(p.dataset.ver === cual)));
    if (this.isOpen) this._subirSiNoCabe();
  }
  
  /**
   * Alterna el estado del modal.
   */
  toggle() {
    if (this.isOpen) {
      this.close();
    } else {
      this.open();
    }
  }
  
  /**
   * Carga la lista de patches desde storage.
   */
  async _loadPatches() {
    try {
      this.patches = await listPatches({ sortBy: 'savedAt', descending: true });
    } catch (err) {
      log.error(' Error loading patches:', err);
      this.patches = [];
    }
  }
  
  /**
   * Crea la estructura DOM del modal.
   * 
   * Layout flex-column: header, save-zone, controls, lista (scroll), footer.
   */
  _create() {
    // Floating panel (no blocking overlay)
    this.modal = document.createElement('div');
    this.modal.className = 'patch-browser-modal';
    this.modal.setAttribute('role', 'dialog');
    this.modal.setAttribute('aria-labelledby', 'patchBrowserTitle');
    this.modal.setAttribute('aria-hidden', 'true');
    
    // ─── Header (draggable) ───
    const header = document.createElement('div');
    header.className = 'patch-browser__header';
    this._setupDrag(header);
    
    this.titleElement = document.createElement('h2');
    this.titleElement.id = 'patchBrowserTitle';
    this.titleElement.className = 'patch-browser__title';
    this.titleElement.textContent = t('patches.title');
    
    const closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.className = 'patch-browser__close';
    closeBtn.setAttribute('aria-label', t('patches.close'));
    closeBtn.innerHTML = '&times;';
    closeBtn.addEventListener('click', () => this.close());
    
    header.appendChild(this.titleElement);
    header.appendChild(closeBtn);
    
    // ─── Pestañas: lo guardado, los sonidos de ejemplo y las demos ───
    const pestanas = document.createElement('div');
    pestanas.className = 'patch-browser__pestanas';
    pestanas.setAttribute('role', 'tablist');
    this.pestanas = [['guardados', 'patches.tab.mine'], ['sonidos', 'sounds.title'], ['demos', 'demos.title']].map(([ver, clave], i) => {
      const p = document.createElement('button');
      p.type = 'button';
      p.className = 'patch-browser__pestana';
      p.dataset.ver = ver;
      p.setAttribute('role', 'tab');
      p.setAttribute('aria-selected', String(!i));
      rotular(p, clave);
      p.addEventListener('click', () => this._ver(ver));
      return p;
    });
    pestanas.append(...this.pestanas);
    this.listas = {};
    for (const cual of ['sonidos', 'demos']) {
      this.listas[cual] = document.createElement('div');
      this.listas[cual].className = 'patch-browser__ejemplos';
      this.listas[cual].hidden = true;
    }
    
    // ─── Save zone: name input + save buttons ───
    const saveZone = document.createElement('div');
    saveZone.className = 'patch-browser__save-zone';
    
    // Name input (editable, soporta copy/paste)
    this.nameInput = document.createElement('input');
    this.nameInput.type = 'text';
    this.nameInput.className = 'patch-browser__name-input';
    this.nameInput.placeholder = t('patches.defaultName');
    this.nameInput.value = t('patches.defaultName');
    this.nameInput.autocomplete = 'off';
    this.nameInput.spellcheck = false;
    
    // Actualizar estado de botones cuando cambia el nombre
    this.nameInput.addEventListener('input', () => this._updateSaveButtons());
    
    // Enter para guardar (nuevo o sobrescribir según contexto)
    this.nameInput.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        if (this.selectedPatchId !== null && !this.overwriteBtn.disabled) {
          this._handleOverwrite();
        } else {
          this._handleSaveNew();
        }
      }
    });
    
    // Save buttons row
    const saveBtns = document.createElement('div');
    saveBtns.className = 'patch-browser__save-buttons';
    
    this.saveNewBtn = document.createElement('button');
    this.saveNewBtn.type = 'button';
    this.saveNewBtn.className = 'patch-browser__btn patch-browser__btn--primary';
    this.saveNewBtn.innerHTML = `${iconSvg('ti-device-floppy')} <span>${t('patches.saveNew')}</span>`;
    this.saveNewBtn.addEventListener('click', () => this._handleSaveNew());
    
    this.overwriteBtn = document.createElement('button');
    this.overwriteBtn.type = 'button';
    this.overwriteBtn.className = 'patch-browser__btn patch-browser__btn--overwrite';
    this.overwriteBtn.innerHTML = `${iconSvg('ti-device-floppy')} <span>${t('patches.overwrite')}</span>`;
    this.overwriteBtn.disabled = true;
    this.overwriteBtn.addEventListener('click', () => this._handleOverwrite());
    
    saveBtns.appendChild(this.saveNewBtn);
    saveBtns.appendChild(this.overwriteBtn);
    
    // Visual layout checkbox
    const visualRow = document.createElement('label');
    visualRow.className = 'patch-browser__visual-check';
    
    this.includeVisualCheckbox = document.createElement('input');
    this.includeVisualCheckbox.type = 'checkbox';
    this.includeVisualCheckbox.checked = this._getVisualPref();
    this.includeVisualCheckbox.addEventListener('change', () => {
      this._setVisualPref(this.includeVisualCheckbox.checked);
    });
    
    this.includeVisualLabel = document.createElement('span');
    this.includeVisualLabel.textContent = t('patches.includeVisual');
    
    visualRow.appendChild(this.includeVisualCheckbox);
    visualRow.appendChild(this.includeVisualLabel);
    
    saveZone.appendChild(this.nameInput);
    saveZone.appendChild(saveBtns);
    saveZone.appendChild(visualRow);
    
    // ─── Controls zone: search + action buttons (siempre visible) ───
    const controlsZone = document.createElement('div');
    controlsZone.className = 'patch-browser__controls';
    
    // Search
    const searchWrapper = document.createElement('div');
    searchWrapper.className = 'patch-browser__search';
    searchWrapper.innerHTML = iconSvg('ti-search');
    
    this.searchInput = document.createElement('input');
    this.searchInput.type = 'text';
    this.searchInput.className = 'patch-browser__search-input';
    this.searchInput.placeholder = t('patches.search');
    this.searchInput.addEventListener('input', (e) => {
      this.searchQuery = e.target.value.toLowerCase();
      this._render();
    });
    
    searchWrapper.appendChild(this.searchInput);
    
    // Actions bar (Load, Export, Rename, Delete)
    const actionsBar = document.createElement('div');
    actionsBar.className = 'patch-browser__actions';
    
    this.loadBtn = document.createElement('button');
    this.loadBtn.type = 'button';
    this.loadBtn.className = 'patch-browser__action-btn';
    this.loadBtn.textContent = t('patches.load');
    this.loadBtn.disabled = true;
    this.loadBtn.addEventListener('click', () => this._handleLoad());
    
    this.exportBtn = document.createElement('button');
    this.exportBtn.type = 'button';
    this.exportBtn.className = 'patch-browser__action-btn';
    this.exportBtn.textContent = t('patches.export');
    this.exportBtn.disabled = true;
    this.exportBtn.addEventListener('click', () => this._handleExport());
    
    this.renameBtn = document.createElement('button');
    this.renameBtn.type = 'button';
    this.renameBtn.className = 'patch-browser__action-btn';
    this.renameBtn.textContent = t('patches.rename');
    this.renameBtn.disabled = true;
    this.renameBtn.addEventListener('click', () => this._handleRename());
    
    this.deleteBtn = document.createElement('button');
    this.deleteBtn.type = 'button';
    this.deleteBtn.className = 'patch-browser__action-btn patch-browser__action-btn--danger';
    this.deleteBtn.textContent = t('patches.delete');
    this.deleteBtn.disabled = true;
    this.deleteBtn.addEventListener('click', () => this._handleDelete());
    
    actionsBar.appendChild(this.loadBtn);
    actionsBar.appendChild(this.exportBtn);
    actionsBar.appendChild(this.renameBtn);
    actionsBar.appendChild(this.deleteBtn);
    
    controlsZone.appendChild(searchWrapper);
    controlsZone.appendChild(actionsBar);
    
    // ─── Patch list (solo esta zona hace scroll) ───
    this.patchList = document.createElement('div');
    this.patchList.className = 'patch-browser__list';
    
    // ─── Footer: Import ───
    const footer = document.createElement('div');
    footer.className = 'patch-browser__footer';
    
    this.importBtn = document.createElement('button');
    this.importBtn.type = 'button';
    this.importBtn.className = 'patch-browser__btn';
    this.importBtn.innerHTML = `${iconSvg('ti-upload')} <span>${t('patches.import')}</span>`;
    this.importBtn.addEventListener('click', () => this._handleImport());
    
    footer.appendChild(this.importBtn);
    
    // ─── Ensamblar ───
    this.modal.appendChild(header);
    this.modal.append(pestanas, ...Object.values(this.listas));
    this.modal.appendChild(saveZone);
    this.modal.appendChild(controlsZone);
    this.modal.appendChild(this.patchList);
    this.modal.appendChild(footer);
    
    // Escape para cerrar
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && this.isOpen) this.close();
    });
    
    document.body.appendChild(this.modal);
  }
  
  /**
   * Configura el drag del header para mover la ventana.
   * @param {HTMLElement} header
   */
  _setupDrag(header) {
    header.style.cursor = 'grab';
    header.style.touchAction = 'none';
    
    header.addEventListener('pointerdown', (e) => {
      // Solo botón principal, ignorar clicks en botón de cerrar
      if (e.button !== 0 || e.target.closest('.patch-browser__close')) return;
      
      this._isDragging = true;
      this._dragPointerId = e.pointerId;
      
      const rect = this.modal.getBoundingClientRect();
      this._dragOffset.x = e.clientX - rect.left;
      this._dragOffset.y = e.clientY - rect.top;
      
      this.modal.classList.add('patch-browser-modal--dragging');
      header.style.cursor = 'grabbing';
      header.setPointerCapture(e.pointerId);
      e.preventDefault();
    });
    
    header.addEventListener('pointermove', (e) => {
      if (!this._isDragging || e.pointerId !== this._dragPointerId) return;
      
      // Basta con que asomen 60 × 40 px para volver a cogerla
      const { x, y } = dentroDeLoLibre(e.clientX - this._dragOffset.x, e.clientY - this._dragOffset.y, 60, 40);
      this.modal.style.left = `${x}px`;
      this.modal.style.top = `${y}px`;
      this._arrastrada = true;
    });
    
    header.addEventListener('pointerup', (e) => {
      if (!this._isDragging || e.pointerId !== this._dragPointerId) return;
      
      this._isDragging = false;
      this._dragPointerId = null;
      this.modal.classList.remove('patch-browser-modal--dragging');
      header.style.cursor = 'grab';
      try { header.releasePointerCapture(e.pointerId); } catch (_) { /* ignore */ }
    });
    
    header.addEventListener('pointercancel', (e) => {
      if (!this._isDragging || e.pointerId !== this._dragPointerId) return;
      
      this._isDragging = false;
      this._dragPointerId = null;
      this.modal.classList.remove('patch-browser-modal--dragging');
      header.style.cursor = 'grab';
    });
  }
  
  /**
   * Coloca la ventana flotante: centrada, o donde la dejó quien la arrastró,
   * con el mismo margen a la vista que al arrastrar.
   */
  _colocar() {
    const rect = this.modal.getBoundingClientRect();
    const libre = zonaLibre();
    const { x, y } = this._arrastrada
      ? dentroDeLoLibre(rect.left, rect.top, 60, 40)
      : dentroDeLoLibre(libre.x + (libre.ancho - rect.width) / 2, libre.y + (libre.alto - rect.height) / 2, rect.width, rect.height);

    this.modal.style.left = `${x}px`;
    this.modal.style.top = `${y}px`;
  }

  /**
   * La ventana crece al guardar patches: si lo que crece se sale por abajo,
   * sube lo justo. Si la arrastraron, se queda donde está.
   */
  _subirSiNoCabe() {
    if (!this.isOpen || this._arrastrada) return;
    const rect = this.modal.getBoundingClientRect();
    const libre = zonaLibre();
    const sobra = rect.bottom - libre.y1;
    if (sobra > 0) this.modal.style.top = `${Math.max(libre.y, rect.top - sobra)}px`;
  }
  
  /**
   * Renderiza la lista de patches.
   */
  _render() {
    this.patchList.innerHTML = '';
    
    const filtered = this.patches.filter(p => 
      !this.searchQuery || p.name.toLowerCase().includes(this.searchQuery)
    );
    
    if (filtered.length === 0) {
      const empty = document.createElement('div');
      empty.className = 'patch-browser__empty';
      empty.textContent = this.searchQuery 
        ? t('patches.search') + ': ' + this.searchQuery 
        : t('patches.empty');
      this.patchList.appendChild(empty);
      if (!this.searchQuery) {
        const ver = document.createElement('button');
        ver.type = 'button';
        ver.className = 'patch-browser__btn patch-browser__ver-ejemplos';
        ver.textContent = t('sounds.startHere');
        ver.addEventListener('click', () => this._ver('sonidos'));
        this.patchList.appendChild(ver);
      }
      return;
    }
    
    for (const patch of filtered) {
      const item = this._createPatchItem(patch);
      this.patchList.appendChild(item);
    }
    this._subirSiNoCabe();
  }
  
  /**
   * Crea un elemento de patch para la lista.
   */
  _createPatchItem(patch) {
    const item = document.createElement('div');
    item.className = 'patch-browser__item';
    item.dataset.id = patch.id;
    
    if (patch.id === this.selectedPatchId) {
      item.classList.add('patch-browser__item--selected');
    }
    
    // Radio visual
    const radio = document.createElement('span');
    radio.className = 'patch-browser__radio';
    radio.innerHTML = patch.id === this.selectedPatchId ? '●' : '○';
    
    // Info
    const info = document.createElement('div');
    info.className = 'patch-browser__item-info';
    
    const name = document.createElement('div');
    name.className = 'patch-browser__item-name';
    name.textContent = patch.name;
    
    // Badge de configuración visual incluida
    if (patch.hasVisualState) {
      const visualBadge = document.createElement('span');
      visualBadge.className = 'patch-browser__visual-badge';
      visualBadge.textContent = '🖼';
      visualBadge.title = t('patches.hasVisual');
      name.appendChild(visualBadge);
    }
    
    const date = document.createElement('div');
    date.className = 'patch-browser__item-date';
    date.textContent = this._formatDate(patch.savedAt);
    
    info.appendChild(name);
    info.appendChild(date);
    
    item.appendChild(radio);
    item.appendChild(info);
    
    // Click para seleccionar
    item.addEventListener('click', () => {
      this._selectPatch(patch.id);
    });
    
    // Doble click para cargar directamente (sin confirmar, para performances)
    item.addEventListener('dblclick', () => {
      this._selectPatch(patch.id);
      this._handleLoadDirect();
    });
    
    return item;
  }
  
  /**
   * Selecciona un patch y rellena el input de nombre.
   */
  _selectPatch(id) {
    // Deseleccionar si se hace click en el ya seleccionado
    if (this.selectedPatchId === id) {
      this.selectedPatchId = null;
      this.nameInput.value = t('patches.defaultName');
    } else {
      this.selectedPatchId = id;
      const patch = this.patches.find(p => p.id === id);
      if (patch) {
        this.nameInput.value = patch.name;
      }
    }
    this._render();
    this._updateActionButtons();
    this._updateSaveButtons();
  }
  
  /**
   * Actualiza el estado de los botones de acción (Load, Export, Rename, Delete).
   */
  _updateActionButtons() {
    const hasSelection = this.selectedPatchId !== null;
    this.loadBtn.disabled = !hasSelection;
    this.exportBtn.disabled = !hasSelection;
    this.renameBtn.disabled = !hasSelection;
    this.deleteBtn.disabled = !hasSelection;
  }
  
  /**
   * Actualiza el estado de los botones Save New / Overwrite.
   */
  _updateSaveButtons() {
    const name = this.nameInput.value.trim();
    // Save new: siempre habilitado si hay nombre
    this.saveNewBtn.disabled = !name;
    // Overwrite: solo si hay selección Y hay nombre
    this.overwriteBtn.disabled = !name || this.selectedPatchId === null;
  }
  
  /**
   * Formatea una fecha ISO para mostrar.
   */
  _formatDate(isoString) {
    if (!isoString) return '';
    try {
      const date = new Date(isoString);
      return date.toLocaleDateString(undefined, {
        day: '2-digit',
        month: '2-digit',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit'
      });
    } catch {
      return isoString;
    }
  }
  
  // ═══════════════════════════════════════════════════════════════════════════
  // HANDLERS
  // ═══════════════════════════════════════════════════════════════════════════
  
  /**
   * Lee la preferencia de incluir configuración visual en los patches.
   * @returns {boolean}
   */
  _getVisualPref() {
    return localStorage.getItem(STORAGE_KEYS.PATCH_INCLUDE_VISUAL) !== 'false';
  }
  
  /**
   * Guarda la preferencia de incluir configuración visual.
   * @param {boolean} enabled
   */
  _setVisualPref(enabled) {
    localStorage.setItem(STORAGE_KEYS.PATCH_INCLUDE_VISUAL, String(enabled));
  }
  
  /**
   * Añade la configuración visual (PiPs + viewport) al patch si la opción está activa.
   * @param {Object} patch - Objeto del patch
   * @returns {Object} Patch con o sin estado visual
   */
  _maybeAddVisualState(patch) {
    if (this.includeVisualCheckbox?.checked) {
      patch.pipState = serializePipState();
      patch.keyboardState = serializeKeyboardState();
      if (typeof window.__synthSerializeViewportState === 'function') {
        patch.viewportState = window.__synthSerializeViewportState();
      }
      patch.notesState = serializeNotes();
    }
    return patch;
  }
  
  /**
   * Restaura la configuración visual (PiPs + viewport) de un patch si la opción está activa.
   * @param {Object} patchData - Datos del patch cargado
   */
  _maybeRestoreVisualState(patchData) {
    if (!this.includeVisualCheckbox?.checked) return;
    
    // Restaurar PIPs
    if (patchData?.pipState && Array.isArray(patchData.pipState)) {
      closeAllPips();
      for (const savedState of patchData.pipState) {
        const panelEl = document.getElementById(savedState.panelId);
        if (panelEl) {
          openPip(savedState.panelId, savedState);
        }
      }
      log.info('Visual layout restored:', patchData.pipState.length, 'PIPs');
    }

    if (patchData?.keyboardState) {
      restoreKeyboardState(patchData.keyboardState);
      log.info('Keyboard visual layout restored');
    }
    
    // Restaurar notas post-it
    if (patchData?.notesState && Array.isArray(patchData.notesState)) {
      deserializeNotes(patchData.notesState);
      log.info('Notas restauradas:', patchData.notesState.length);
    }
    
    // Restaurar viewport (después de que las PIPs se asienten en el DOM)
    if (patchData?.viewportState && typeof window.__synthRestoreViewportState === 'function') {
      const viewportState = patchData.viewportState;
      // Doble rAF: esperar a que el reflow de PIPs termine antes de aplicar
      requestAnimationFrame(() => {
        requestAnimationFrame(() => {
          window.__synthRestoreViewportState(viewportState);
          log.info('Viewport state restored');
        });
      });
    }
  }
  
  /**
   * Guarda el estado actual como nuevo patch (siempre crea entrada nueva).
   */
  async _handleSaveNew() {
    const name = this.nameInput.value.trim();
    if (name) await this.guardarComo(name);
  }
  
  /**
   * Guarda lo que suena ahora con ese nombre, también con la ventana cerrada
   * (la tarjeta de un tutorial). Dice cómo ha ido.
   * @param {string} name
   */
  async guardarComo(name) {
    try {
      let patch;
      if (this.onSave) {
        const state = await this.onSave();
        patch = { name, ...state };
      } else {
        patch = createEmptyPatch(name);
      }
      
      this._maybeAddVisualState(patch);
      await savePatch(patch);
      this.onSaved?.();
      document.dispatchEvent(new CustomEvent('synth:patchGuardado'));
      if (this.isOpen) {
        await this._loadPatches();
        this._render();
      }
      showToast(t('patches.saved'), { level: 'success' });
    } catch (err) {
      log.error(' Error saving:', err);
      showToast(t('patches.errorSaving'), { level: 'error' });
    }
  }
  
  /**
   * Sobrescribe el patch seleccionado con el estado actual.
   */
  async _handleOverwrite() {
    if (this.selectedPatchId === null) return;
    const name = this.nameInput.value.trim();
    if (!name) return;
    
    const patch = this.patches.find(p => p.id === this.selectedPatchId);
    if (!patch) return;
    
    // Confirmar sobrescritura
    const result = await ConfirmDialog.show({
      title: t('patches.confirmOverwrite', { name: patch.name }),
      confirmText: t('common.yes'),
      cancelText: t('common.no')
    });
    if (!result.confirmed) return;
    
    try {
      let patchData;
      if (this.onSave) {
        const state = await this.onSave();
        patchData = { name, ...state };
      } else {
        patchData = createEmptyPatch(name);
      }
      
      this._maybeAddVisualState(patchData);
      await savePatch(patchData, patch.id);
      this.onSaved?.();
      await this._loadPatches();
      this._render();
      showToast(t('patches.overwritten'), { level: 'success' });
    } catch (err) {
      log.error(' Error overwriting:', err);
      showToast(t('patches.errorSaving'), { level: 'error' });
    }
  }
  
  /**
   * Guarda el estado actual (legacy — mantiene compatibilidad con atajos de teclado).
   * Si hay un patch seleccionado, sobrescribe; si no, abre diálogo de nombre.
   */
  async _handleSave() {
    if (this.selectedPatchId !== null) {
      await this._handleOverwrite();
    } else {
      // Pedir nombre si no está el browser abierto o no hay nombre en el input
      const name = this.nameInput?.value?.trim();
      if (name && this.isOpen) {
        await this._handleSaveNew();
      } else {
        const result = await InputDialog.show({
          title: t('patches.namePrompt'),
          placeholder: t('patches.defaultName'),
          defaultValue: t('patches.defaultName'),
          confirmText: t('patches.saveCurrent'),
          cancelText: t('common.cancel')
        });
        if (!result.confirmed || !result.value) return;
        
        if (this.nameInput) this.nameInput.value = result.value;
        await this._handleSaveNew();
      }
    }
  }
  
  /**
   * Carga el patch seleccionado (con confirmación).
   */
  async _handleLoad() {
    if (!this.selectedPatchId) return;
    
    const patch = this.patches.find(p => p.id === this.selectedPatchId);
    if (!patch) return;
    
    // Confirmar
    const result = await ConfirmDialog.show({
      title: t('patches.confirmLoad', { name: patch.name }),
      confirmText: t('common.yes'),
      cancelText: t('common.no')
    });
    if (!result.confirmed) return;
    
    await this._loadPatchById(this.selectedPatchId, patch.name);
  }
  
  /**
   * Carga el patch seleccionado directamente (sin confirmación, para performances).
   */
  async _handleLoadDirect() {
    if (!this.selectedPatchId) return;
    
    const patch = this.patches.find(p => p.id === this.selectedPatchId);
    if (!patch) return;
    
    await this._loadPatchById(this.selectedPatchId, patch.name);
  }
  
  /**
   * Carga un patch por su ID.
   * @param {number} id - ID del patch
   * @param {string} name - Nombre del patch (para el toast)
   */
  async _loadPatchById(id, name) {
    try {
      const fullPatch = await loadPatch(id);
      
      if (!fullPatch) throw new Error(`Patch ${id} not found`);
      if (this.antesDeCargar && !(await this.antesDeCargar(name))) return;
      
      if (this.onLoad) {
        await this.onLoad(fullPatch);
      }
      
      // Restaurar configuración visual si la opción está activa
      this._maybeRestoreVisualState(fullPatch);
      
      document.dispatchEvent(new CustomEvent('synth:patchCargado'));
      // La ventana permanece abierta para cambiar rápidamente de patch
      showToast(t('patches.loadedName', { name }));
    } catch (err) {
      log.error(' Error loading:', err);
      showToast(t('patches.errorLoading'), { level: 'error' });
    }
  }
  
  /** Carga el último que se ha guardado, también con la ventana cerrada. */
  async cargarElUltimo() {
    await this._loadPatches();
    const [ultimo] = this.patches;
    if (ultimo) await this._loadPatchById(ultimo.id, ultimo.name);
  }

  /**
   * Exporta el patch seleccionado a archivo.
   */
  async _handleExport() {
    if (!this.selectedPatchId) return;
    
    try {
      log.info(' Exporting patch ID:', this.selectedPatchId);
      const patch = await loadPatch(this.selectedPatchId);
      log.info(' Loaded patch:', patch ? patch.name : 'null');
      if (patch) {
        if (await exportPatchToFile(patch)) showToast(t('patches.exported'), { level: 'success' });
      } else {
        log.warn(' Patch not found in IndexedDB');
        showToast(t('patches.errorExporting'), { level: 'error' });
      }
    } catch (err) {
      log.error(' Error exporting:', err);
      showToast(t('patches.errorExporting'), { level: 'error' });
    }
  }
  
  /**
   * Renombra el patch seleccionado.
   */
  async _handleRename() {
    if (!this.selectedPatchId) return;
    
    const patch = this.patches.find(p => p.id === this.selectedPatchId);
    if (!patch) return;
    
    const result = await InputDialog.show({
      title: t('patches.renamePrompt'),
      placeholder: patch.name,
      defaultValue: patch.name,
      confirmText: t('patches.rename'),
      cancelText: t('common.cancel')
    });
    
    if (!result.confirmed || !result.value || result.value === patch.name) return;
    
    try {
      await renamePatch(this.selectedPatchId, result.value);
      // Actualizar el input de nombre si el patch renombrado está seleccionado
      this.nameInput.value = result.value;
      await this._loadPatches();
      this._render();
      showToast(t('patches.renamed'), { level: 'success' });
    } catch (err) {
      log.error(' Error renaming:', err);
      showToast(t('patches.errorRenaming'), { level: 'error' });
    }
  }
  
  /**
   * Importa un patch desde archivo.
   */
  async _handleImport() {
    try {
      const patch = await importPatchFromFile();
      if (!patch) return;
      
      // Guardar en la base de datos
      await savePatch(patch);
      await this._loadPatches();
      this._render();
      showToast(t('patches.imported'), { level: 'success' });
    } catch (err) {
      log.error(' Error importing:', err);
      showToast(t('patches.errorImporting'), { level: 'error' });
    }
  }
  
  /**
   * Elimina el patch seleccionado.
   */
  async _handleDelete() {
    if (!this.selectedPatchId) return;
    
    const patch = this.patches.find(p => p.id === this.selectedPatchId);
    if (!patch) return;
    
    const result = await ConfirmDialog.show({
      title: t('patches.confirmDelete', { name: patch.name }),
      confirmText: t('common.yes'),
      cancelText: t('common.no')
    });
    if (!result.confirmed) return;
    
    try {
      await deletePatch(this.selectedPatchId);
      this.selectedPatchId = null;
      this.nameInput.value = t('patches.defaultName');
      await this._loadPatches();
      this._render();
      this._updateActionButtons();
      this._updateSaveButtons();
      showToast(t('patches.deleted'), { level: 'success' });
    } catch (err) {
      log.error(' Error deleting:', err);
    }
  }
  
  /**
   * Actualiza los textos para i18n.
   */
  _updateTexts() {
    if (this.titleElement) {
      this.titleElement.textContent = t('patches.title');
    }
    
    if (this.saveNewBtn) {
      this.saveNewBtn.querySelector('span').textContent = t('patches.saveNew');
    }
    
    if (this.overwriteBtn) {
      this.overwriteBtn.querySelector('span').textContent = t('patches.overwrite');
    }
    
    if (this.importBtn) {
      this.importBtn.querySelector('span').textContent = t('patches.import');
    }
    
    if (this.includeVisualLabel) {
      this.includeVisualLabel.textContent = t('patches.includeVisual');
    }
    
    if (this.nameInput) {
      this.nameInput.placeholder = t('patches.defaultName');
    }
    
    if (this.searchInput) {
      this.searchInput.placeholder = t('patches.search');
    }
    
    if (this.loadBtn) {
      this.loadBtn.textContent = t('patches.load');
    }
    
    if (this.exportBtn) {
      this.exportBtn.textContent = t('patches.export');
    }
    
    if (this.renameBtn) {
      this.renameBtn.textContent = t('patches.rename');
    }
    
    if (this.deleteBtn) {
      this.deleteBtn.textContent = t('patches.delete');
    }
    
    // Close button aria-label
    const closeBtn = this.modal?.querySelector('.patch-browser__close');
    if (closeBtn) {
      closeBtn.setAttribute('aria-label', t('patches.close'));
    }
    
    // Re-render si está abierto
    if (this.isOpen) {
      this._render();
    }
  }
  
  /**
   * Limpieza.
   */
  destroy() {
    if (this._unsubscribeLocale) this._unsubscribeLocale();
    window.removeEventListener('resize', this._alCambiarTamano);
    if (this.modal?.parentNode) {
      this.modal.parentNode.removeChild(this.modal);
    }
  }
}
