/**
 * Matrix Pin Tooltip System
 * 
 * Provides informative tooltips for matrix pins showing source → destination labels.
 * Supports both desktop (hover) and mobile (tap to show, tap again to toggle) interactions.
 * 
 * @module ui/matrixTooltip
 * 
 * ─────────────────────────────────────────────────────────────────────────────
 * ARCHITECTURE
 * ─────────────────────────────────────────────────────────────────────────────
 * 
 * This module provides:
 * 
 * 1. Label Generation (getLabelForSource, getLabelForDest):
 *    Converts source/dest objects from blueprints into human-readable strings.
 *    Uses i18n keys from translations.yaml for eventual translation support.
 * 
 * 2. Tooltip Component (MatrixTooltip class):
 *    A singleton floating tooltip positioned near the hovered/tapped pin.
 *    Auto-positions to stay within viewport bounds.
 * 
 * 3. Event Integration:
 *    - Desktop: mouseenter/mouseleave on pins
 *    - Mobile: first tap shows tooltip + pulse, second tap (while visible) toggles pin
 *      (Ajustes → Manejo → «Pines con un solo toque»: el primero ya lo pone)
 *    - Auto-hide: 5s timeout OR tap outside
 * 
 * ─────────────────────────────────────────────────────────────────────────────
 * USAGE
 * ─────────────────────────────────────────────────────────────────────────────
 * 
 *   import { MatrixTooltip, getLabelForSource, getLabelForDest } from './matrixTooltip.js';
 *   
 *   const tooltip = new MatrixTooltip();
 *   tooltip.attachToMatrix(matrixTable, { sourceMap, destMap, rowBase, colBase });
 * 
 * ─────────────────────────────────────────────────────────────────────────────
 */

import { t } from '../i18n/index.js';
import { partesDelPin } from './pinColorMenu.js';
import { hayRotulos, showAudioTooltip, showVoltageTooltip } from '../utils/tooltipUtils.js';
import { registerTooltipHideCallback, hideOtherTooltips } from './tooltipManager.js';
import { pinFromEvent } from './largeMatrix.js';
import { iluminar } from './brilloMando.js';
import { STORAGE_KEYS } from '../utils/constants.js';
import { enConcierto } from '../utils/modoConcierto.js';

// ═══════════════════════════════════════════════════════════════════════════════
// LABEL GENERATION
// ═══════════════════════════════════════════════════════════════════════════════

/**
 * Converts a source object from a blueprint into a human-readable label.
 * 
 * @param {Object} source - Source descriptor from blueprint (e.g., { kind: 'panel3Osc', oscIndex: 0, channelId: 'sineSaw' })
 * @returns {string} Human-readable label (e.g., "Osc 1 (sin+saw)")
 * 
 * Supported source kinds:
 * - inputAmp:   { kind: 'inputAmp', channel: 0-7 }     → "Input 1"
 * - outputBus:  { kind: 'outputBus', bus: 1-8 }        → "Out Bus 1"
 * - noiseGen:   { kind: 'noiseGen', index: 0-1 }       → "Noise 1"
 * - panel3Osc:  { kind: 'panel3Osc', oscIndex: 0-11, channelId: 'sineSaw'|'triPulse' } → "Osc 1 (sin+saw)"
 * - joystick:   { kind: 'joystick', side: 'left'|'right', axis: 'x'|'y' } → "Joystick L Y"
 */
export function getLabelForSource(source) {
  if (!source || !source.kind) return null;
  
  switch (source.kind) {
    case 'inputAmp':
      // channel is 0-indexed, display as 1-indexed
      return t('matrix.source.inputAmp', { channel: (source.channel ?? 0) + 1 });
    
    case 'outputBus':
      // bus is already 1-indexed in the blueprint
      return t('matrix.source.outputBus', { bus: source.bus ?? 1 });
    
    case 'noiseGen':
      // index is 0-indexed, display as 1-indexed
      return t('matrix.source.noiseGen', { index: (source.index ?? 0) + 1 });
    
    case 'panel3Osc': {
      // oscIndex is 0-indexed, display as 1-indexed
      const oscNum = (source.oscIndex ?? 0) + 1;
      const channelId = source.channelId || 'sineSaw';
      const key = channelId === 'triPulse' 
        ? 'matrix.source.panel3Osc.triPulse' 
        : 'matrix.source.panel3Osc.sineSaw';
      return t(key, { osc: oscNum });
    }
    
    case 'joystick': {
      // side: 'left' | 'right', axis: 'x' | 'y'
      const sideKey = source.side === 'right' ? 'R' : 'L';
      const axisKey = (source.axis || 'y').toUpperCase();
      return t('matrix.source.joystick', { side: sideKey, axis: axisKey });
    }
    
    case 'randomCV': {
      // output: 'key' | 'voltage1' | 'voltage2'
      const outputKey = source.output || 'key';
      return t(`matrix.source.randomCV.${outputKey}`);
    }
    
    case 'keyboardUpper': {
      const kbOutput = source.output || 'pitch';
      return t(`matrix.source.keyboardUpper.${kbOutput}`);
    }
    
    case 'keyboardLower': {
      const kbOutput = source.output || 'pitch';
      return t(`matrix.source.keyboardLower.${kbOutput}`);
    }

    case 'filterLP':
      return t('matrix.source.filterLP', { index: (source.index ?? 0) + 1 });

    case 'filterHP':
      return t('matrix.source.filterHP', { index: (source.index ?? 0) + 1 });

    case 'reverberation':
      return t('matrix.source.reverberation');

    case 'echo':
      return t('matrix.source.echo');

    case 'octaveFilterBank':
      return t('matrix.source.octaveFilterBank');

    case 'ringModulator':
      return t('matrix.source.ringModulator', { index: (source.index ?? 0) + 1 });

    case 'envelopeShaper':
      return t('matrix.source.envelopeShaper', { index: (source.index ?? 0) + 1 });

    case 'sequencer':
      return t(`matrix.source.sequencer.${source.output}`);

    case 'pitchToVoltageConverter':
      return t('matrix.source.pitchToVoltageConverter');

    case 'slewLimiter':
      return t('matrix.source.slewLimiter', { index: (source.index ?? 0) + 1 });

    case 'envelopeFollower':
      return t('matrix.source.envelopeFollower', { index: (source.index ?? 0) + 1 });

    case 'invertorBuffer':
      return t('matrix.source.invertorBuffer');

    case 'treatmentReturn':
      return t('matrix.source.treatmentReturn', { index: (source.index ?? 0) + 1 });
    
    default:
      return null;
  }
}

/**
 * Converts a destination object from a blueprint into a human-readable label.
 * 
 * @param {Object} dest - Destination descriptor from blueprint (e.g., { kind: 'outputBus', bus: 1 })
 * @returns {string} Human-readable label (e.g., "Out 1")
 * 
 * Supported destination kinds:
 * - outputBus:   { kind: 'outputBus', bus: 1-8 }        → "Out 1"
 * - oscilloscope: { kind: 'oscilloscope', channel: 'X'|'Y' } → "Scope Y"
 * - oscFreqCV:   { kind: 'oscFreqCV', oscIndex: 0-11 }  → "Osc 1 Freq CV"
 */
export function getLabelForDest(dest) {
  if (!dest || !dest.kind) return null;
  
  switch (dest.kind) {
    case 'outputBus':
      // bus is already 1-indexed
      return t('matrix.dest.outputBus', { bus: dest.bus ?? 1 });
    
    case 'oscilloscope': {
      const channel = dest.channel || 'Y';
      const key = `matrix.dest.oscilloscope.${channel}`;
      return t(key);
    }
    
    case 'oscFreqCV':
      // oscIndex is 0-indexed, display as 1-indexed
      return t('matrix.dest.oscFreqCV', { osc: (dest.oscIndex ?? 0) + 1 });
    
    case 'oscSync':
      // Hard sync input - resets oscillator phase on positive edge
      // oscIndex is 0-indexed, display as 1-indexed
      return t('matrix.dest.oscSync', { osc: (dest.oscIndex ?? 0) + 1 });
    
    case 'oscPWM':
      // Pulse Width Modulation input - modulates duty cycle via CEM 3340
      // oscIndex is 0-indexed, display as 1-indexed
      return t('matrix.dest.oscPWM', { osc: (dest.oscIndex ?? 0) + 1 });
    
    case 'outputLevelCV':
      // busIndex is 0-indexed, display as 1-indexed
      return t('matrix.dest.outputLevelCV', { bus: (dest.busIndex ?? 0) + 1 });

    case 'filterLPInput':
      return t('matrix.dest.filterLPInput', { index: (dest.index ?? 0) + 1 });

    case 'filterHPInput':
      return t('matrix.dest.filterHPInput', { index: (dest.index ?? 0) + 1 });

    case 'filterLPCutoffCV':
      return t('matrix.dest.filterLPCutoffCV', { index: (dest.index ?? 0) + 1 });

    case 'filterHPCutoffCV':
      return t('matrix.dest.filterHPCutoffCV', { index: (dest.index ?? 0) + 1 });

    case 'reverbInput':
      return t('matrix.dest.reverbInput');

    case 'reverbMixCV':
      return t('matrix.dest.reverbMixCV');

    case 'echoInput':
      return t('matrix.dest.echoInput');

    case 'echoMixCV':
      return t('matrix.dest.echoMixCV');

    case 'echoDelayCV':
      return t('matrix.dest.echoDelayCV');

    case 'ringModInputA':
      return t('matrix.dest.ringModInputA', { index: (dest.index ?? 0) + 1 });

    case 'ringModInputB':
      return t('matrix.dest.ringModInputB', { index: (dest.index ?? 0) + 1 });

    case 'envelopeShaperSignalInput':
      return t('matrix.dest.envelopeShaperSignalInput', { index: (dest.index ?? 0) + 1 });

    case 'envelopeShaperTriggerInput':
      return t('matrix.dest.envelopeShaperTriggerInput', { index: (dest.index ?? 0) + 1 });

    case 'envelopeShaperKeyCV':
      return t('matrix.dest.envelopeShaperKeyCV', { index: (dest.index ?? 0) + 1 });

    case 'envelopeShaperDelayCV':
      return t('matrix.dest.envelopeShaperDelayCV', { index: (dest.index ?? 0) + 1 });

    case 'envelopeShaperAttackCV':
      return t('matrix.dest.envelopeShaperAttackCV', { index: (dest.index ?? 0) + 1 });

    case 'envelopeShaperDecayCV':
      return t('matrix.dest.envelopeShaperDecayCV', { index: (dest.index ?? 0) + 1 });

    case 'envelopeShaperSustainCV':
      return t('matrix.dest.envelopeShaperSustainCV', { index: (dest.index ?? 0) + 1 });

    case 'envelopeShaperReleaseCV':
      return t('matrix.dest.envelopeShaperReleaseCV', { index: (dest.index ?? 0) + 1 });

    case 'sequencerControl':
      return t(`matrix.dest.sequencerControl.${dest.controlType || 'clock'}`);

    case 'sequencerInput':
      return t(`matrix.dest.sequencerInput.${dest.inputType || 'voltageACE'}`);

    case 'pitchToVoltageConverterInput':
      return t('matrix.dest.pitchToVoltageConverterInput');

    case 'slewLimiterInput':
      return t('matrix.dest.slewLimiterInput', { index: (dest.index ?? 0) + 1 });

    case 'slewLimiterControl':
      return t('matrix.dest.slewLimiterControl', { index: (dest.index ?? 0) + 1 });

    case 'invertorBufferInput':
      return t('matrix.dest.invertorBufferInput');

    case 'envelopeFollowerInput':
      return t('matrix.dest.envelopeFollowerInput', { index: (dest.index ?? 0) + 1 });

    case 'treatmentSendInput':
      return t('matrix.dest.treatmentSendInput', { index: (dest.index ?? 0) + 1 });

    case 'frequencyMeterInput':
      return t('matrix.dest.frequencyMeterInput');

    case 'octaveFilterBankInput':
      return t('matrix.dest.octaveFilterBankInput');

    default:
      return null;
  }
}

// ═══════════════════════════════════════════════════════════════════════════════
// TOOLTIP COMPONENT
// ═══════════════════════════════════════════════════════════════════════════════

/** Un clic de un dedo que no se apoyó en la matriz en este tiempo: cayó cuando su panel aún no oía. */
const SIN_OIR_MS = 1000;
/** Más separados que esto, dos clics ya no son un doble clic (en los sistemas, lo más es 900). */
const SEGUIDOS_MS = 1000;

/**
 * Floating tooltip component for matrix pins.
 * 
 * Creates a single reusable tooltip element that positions itself near the
 * hovered/tapped pin. Handles viewport boundary detection to avoid clipping.
 * 
 * Mobile behavior:
 * - First tap: show tooltip + pulse effect (prevents pin toggle)
 * - Second tap on same pin while tooltip visible: toggle pin (hides tooltip)
 * - Tap on different pin: show new tooltip (prevents pin toggle)
 * - Tap outside or timeout: hide tooltip
 * 
 * Desktop behavior:
 * - Hover: show tooltip
 * - Mouse leave: hide tooltip
 */
export class MatrixTooltip {
  /**
   * @param {Object} options
   * @param {number} [options.autoHideDelay=5000] - Auto-hide delay in ms (mobile only)
   * @param {number} [options.tapMaxDuration=300] - Max duration in ms for a touch to be considered a tap
   * @param {number} [options.tapMaxDistance=10] - Max movement in px for a touch to be considered a tap
   */
  constructor({ autoHideDelay = 5000, tapMaxDuration = 300, tapMaxDistance = 10 } = {}) {
    this.autoHideDelay = autoHideDelay;
    this.tapMaxDuration = tapMaxDuration;
    this.tapMaxDistance = tapMaxDistance;
    
    // State
    this._element = null;
    this._hideTimeout = null;
    this._isVisible = false;
    this._currentPinBtn = null; // Track current pin for pulse effect
    
    // Touch tracking state for distinguishing taps from gestures (pinch/pan)
    this._touchStartTime = 0;
    this._touchStartPos = null;
    this._touchStartTarget = null;
    this._wasSingleFinger = false;
    this._ultimoToque = -Infinity; // cuándo se apoyó el último dedo en una matriz
    
    // Click blocking state (prevents synthetic click after showing tooltip)
    this._blockNextClick = false;
    this._clickBlockTimeout = null;
    /** Los clics de un doble clic que han llegado a un pin: con el ratón, los dos; al tacto, a veces solo el segundo. */
    this._seguidos = { btn: null, n: 0, t: -Infinity };
    
    // Bound handlers (for cleanup)
    this._onMouseEnter = this._handleMouseEnter.bind(this);
    this._onMouseLeave = this._handleMouseLeave.bind(this);
    this._onTouchStart = this._handleTouchStart.bind(this);
    this._onTouchEnd = this._handleTouchEnd.bind(this);
    this._onDocumentTap = this._handleDocumentTap.bind(this);
    this._onMatrixClick = this._handleMatrixClick.bind(this);
    this._onMatrixDblClick = this._handleMatrixDblClick.bind(this);
    
    // Attached matrices tracking
    this._attachedMatrices = new Map(); // table -> { sourceMap, destMap, rowBase, colBase }
    
    // Registrar callback de ocultación para eventos globales (zoom/pan, tap fuera)
    this._tooltipHideCallback = () => {
      this.hide();
    };
    this._unregisterTooltipHide = registerTooltipHideCallback(this._tooltipHideCallback, () => this._rehacer());
  }
  
  /**
   * Gets or creates the tooltip DOM element.
   * Lazily created on first use.
   * @returns {HTMLElement}
   */
  get element() {
    if (!this._element) {
      this._element = document.createElement('div');
      this._element.className = 'matrix-tooltip';
      this._element.setAttribute('role', 'tooltip');
      this._element.setAttribute('aria-hidden', 'true');
      document.body.appendChild(this._element);
    }
    return this._element;
  }
  
  /**
   * Attaches tooltip functionality to a matrix table.
   * 
   * @param {HTMLTableElement} table - The matrix table element
   * @param {Object} options
   * @param {Map<number, Object>} options.sourceMap - Row index → source object
   * @param {Map<number, Object>} options.destMap - Col index → dest object
   * @param {number} [options.rowBase=67] - Row base for Synthi numbering
   * @param {number} [options.colBase=1] - Column base for Synthi numbering
   */
  attachToMatrix(table, { sourceMap, destMap, rowBase = 67, colBase = 1 }) {
    if (!table) return;
    
    // Store maps for this matrix
    this._attachedMatrices.set(table, { sourceMap, destMap, rowBase, colBase });
    
    // Desktop: hover events (only for devices with fine pointer)
    if (window.matchMedia('(hover: hover) and (pointer: fine)').matches) {
      table.addEventListener('mouseover', this._onMouseEnter);
      table.addEventListener('mouseout', this._onMouseLeave);
    }
    
    // Mobile: use touchstart + touchend to detect real taps (not pinch/pan)
    // touchstart records initial state, touchend validates it was a real tap
    table.addEventListener('touchstart', this._onTouchStart, { passive: true });
    table.addEventListener('touchend', this._onTouchEnd, { passive: false });
    
    // Intercept clicks to block synthetic clicks after showing tooltip
    // Must be in capture phase to run before largeMatrix's click handler
    table.addEventListener('click', this._onMatrixClick, { capture: true });
    
    // Intercept dblclick to treat it as a single click (prevents interference with rapid taps)
    table.addEventListener('dblclick', this._onMatrixDblClick, { capture: true });
  }
  
  /**
   * Detaches tooltip from a matrix table.
   * @param {HTMLTableElement} table
   */
  detachFromMatrix(table) {
    if (!table) return;
    
    this._attachedMatrices.delete(table);
    table.removeEventListener('mouseover', this._onMouseEnter);
    table.removeEventListener('mouseout', this._onMouseLeave);
    table.removeEventListener('touchstart', this._onTouchStart);
    table.removeEventListener('touchend', this._onTouchEnd);
    table.removeEventListener('click', this._onMatrixClick, { capture: true });
    table.removeEventListener('dblclick', this._onMatrixDblClick, { capture: true });
  }
  
  /**
   * Shows the tooltip near a pin button.
   * 
   * @param {HTMLButtonElement} pinBtn - The pin button element
   * @param {{text: string, pinInfo: string|null}|string} content - Tooltip content (object with text and pinInfo, or legacy string)
   * @param {Object} [options] - Show options
   * @param {boolean} [options.autoHide=true] - Whether to auto-hide after autoHideDelay (true for mobile, false for desktop hover)
   */
  show(pinBtn, content, { autoHide = true } = {}) {
    if (!pinBtn || !content) return;
    
    // Ocultar otros tooltips (knobs, sliders) para evitar superposición
    hideOtherTooltips(this._tooltipHideCallback);
    
    // Remove pulse from previous pin if different
    if (this._currentPinBtn && this._currentPinBtn !== pinBtn) {
      iluminar(this._currentPinBtn, 'is-tooltip-target', false);
    }
    
    // Add pulse effect to current pin
    this._currentPinBtn = pinBtn;
    iluminar(pinBtn, 'is-tooltip-target', true);
    
    this._pintar(pinBtn, content);
    // Con el pin elegido basta: el segundo toque lo pone también sin rótulo
    this._isVisible = true;
    
    // Set up auto-hide timeout (only for mobile/touch interactions)
    this._clearHideTimeout();
    if (autoHide) {
      this._hideTimeout = setTimeout(() => this.hide(), this.autoHideDelay);
      // Listen for taps outside to hide
      document.addEventListener('touchstart', this._onDocumentTap, { passive: true, once: true });
    }
  }
  
  /** Ha cambiado en Ajustes lo que dicen los rótulos. */
  _rehacer() {
    const btn = this._currentPinBtn;
    const maps = btn && this._getMapsForTable(btn.closest('table'));
    if (maps) this._pintar(btn, this._getTooltipText(parseInt(btn.dataset.row, 10), parseInt(btn.dataset.col, 10), maps, btn));
    else if (!hayRotulos()) this._quitarElemento();
  }
  
  _quitarElemento() {
    this._element?.remove();
    this._element = null;
  }
  
  /** Pone el rótulo junto a su pin; o lo quita, si no se quieren rótulos. */
  _pintar(pinBtn, content) {
    if (!hayRotulos()) {
      this._quitarElemento();
      return;
    }
    const tooltip = this.element;
    
    // Handle both new object format and legacy string format
    if (typeof content === 'string') {
      tooltip.textContent = content;
    } else {
      const { text, pinInfo } = content;
      if (pinInfo) {
        tooltip.innerHTML = `<div class="matrix-tooltip__route">${this._escapeHtml(text)}</div><div class="matrix-tooltip__pin-info">${this._escapeHtml(pinInfo)}</div>`;
      } else {
        tooltip.textContent = text;
      }
    }
    
    tooltip.setAttribute('aria-hidden', 'false');
    
    // Position calculation
    const pinRect = pinBtn.getBoundingClientRect();
    const tooltipRect = tooltip.getBoundingClientRect();
    
    // Calculate initial position (above the pin, centered)
    let left = pinRect.left + (pinRect.width / 2) - (tooltipRect.width / 2);
    let top = pinRect.top - tooltipRect.height - 8; // 8px gap above
    
    // Viewport boundary checks
    const viewport = {
      width: window.innerWidth,
      height: window.innerHeight
    };
    const margin = 8; // Minimum distance from viewport edges
    
    // Horizontal bounds
    if (left < margin) {
      left = margin;
    } else if (left + tooltipRect.width > viewport.width - margin) {
      left = viewport.width - tooltipRect.width - margin;
    }
    
    // Vertical bounds: if not enough space above, show below
    if (top < margin) {
      top = pinRect.bottom + 8; // 8px gap below
    }
    
    // If still not enough space below, show to the side
    if (top + tooltipRect.height > viewport.height - margin) {
      top = Math.max(margin, viewport.height - tooltipRect.height - margin);
      // Shift horizontally to avoid the pin
      left = pinRect.right + 8;
      if (left + tooltipRect.width > viewport.width - margin) {
        left = pinRect.left - tooltipRect.width - 8;
      }
    }
    
    tooltip.style.left = `${left}px`;
    tooltip.style.top = `${top}px`;
    tooltip.classList.add('is-visible');
  }
  
  /**
   * Hides the tooltip.
   */
  hide() {
    if (!this._element && !this._isVisible) return;
    
    // Remove pulse effect from pin
    if (this._currentPinBtn) {
      iluminar(this._currentPinBtn, 'is-tooltip-target', false);
      this._currentPinBtn = null;
    }
    
    this._element?.classList.remove('is-visible');
    this._element?.setAttribute('aria-hidden', 'true');
    this._isVisible = false;
    this._clearHideTimeout();
  }
  
  /**
   * Destroys the tooltip, removing the element from DOM.
   */
  destroy() {
    this.hide();
    this._attachedMatrices.forEach((_, table) => this.detachFromMatrix(table));
    this._attachedMatrices.clear();
    
    // Desregistrar callback de ocultación global
    if (this._unregisterTooltipHide) {
      this._unregisterTooltipHide();
      this._unregisterTooltipHide = null;
    }
    
    if (this._element && this._element.parentNode) {
      this._element.parentNode.removeChild(this._element);
    }
    this._element = null;
  }
  
  // ─────────────────────────────────────────────────────────────────────────────
  // PRIVATE METHODS
  // ─────────────────────────────────────────────────────────────────────────────
  
  _clearHideTimeout() {
    if (this._hideTimeout) {
      clearTimeout(this._hideTimeout);
      this._hideTimeout = null;
    }
  }
  
  /**
   * Generates tooltip text for a pin given its row/col and the matrix's maps.
   * @param {number} row - 0-based row index
   * @param {number} col - 0-based column index
   * @param {Object} maps - { sourceMap, destMap, rowBase, colBase }
   * @param {HTMLButtonElement} [pinBtn] - Optional pin button to check if active and get color
   * @returns {{text: string, pinInfo: string|null}|null} Tooltip data or null if no info available
   */
  _getTooltipText(row, col, maps, pinBtn = null) {
    const { sourceMap, destMap, rowBase, colBase } = maps;
    
    const source = sourceMap?.get(row);
    const dest = destMap?.get(col);
    
    // Only show tooltip if at least one of source/dest is defined
    if (!source && !dest) return null;
    
    const sourceLabel = source 
      ? getLabelForSource(source) 
      : t('matrix.tooltip.unknownSource', { row: row + rowBase });
    
    const destLabel = dest 
      ? getLabelForDest(dest) 
      : t('matrix.tooltip.unknownDest', { col: col + colBase });
    
    const text = t('matrix.tooltip.format', { source: sourceLabel, dest: destLabel });
    
    // If pin is active, get pin info (resistance + gain)
    let pinInfo = null;
    if (pinBtn && pinBtn.classList.contains('active')) {
      const pinColor = this._getPinColorFromButton(pinBtn);
      if (pinColor) {
        const [resistencia, ganancia] = partesDelPin(pinColor);
        pinInfo = [showVoltageTooltip() && resistencia, showAudioTooltip() && ganancia].filter(Boolean).join(' · ') || null;
      }
    }
    
    return { text, pinInfo };
  }
  
  /**
   * Extracts the pin color from a pin button's class list.
   * @param {HTMLButtonElement} pinBtn - The pin button element
   * @returns {string|null} Pin color (uppercase) or null
   */
  _getPinColorFromButton(pinBtn) {
    const pinColorClasses = ['pin-white', 'pin-grey', 'pin-green', 'pin-red', 'pin-blue', 'pin-yellow', 'pin-cyan', 'pin-purple'];
    for (const cls of pinColorClasses) {
      if (pinBtn.classList.contains(cls)) {
        return cls.replace('pin-', '').toUpperCase();
      }
    }
    // Default to WHITE if active but no specific class
    return 'WHITE';
  }
  
  /**
   * Escapes HTML special characters to prevent XSS.
   * @param {string} text - Raw text to escape
   * @returns {string} Escaped HTML
   */
  _escapeHtml(text) {
    const div = document.createElement('div');
    div.textContent = text;
    return div.innerHTML;
  }
  
  /**
   * Finds the matrix maps for a given table element.
   * @param {HTMLElement} table
   * @returns {Object|null}
   */
  _getMapsForTable(table) {
    return this._attachedMatrices.get(table) || null;
  }
  
  // ─────────────────────────────────────────────────────────────────────────────
  // EVENT HANDLERS
  // ─────────────────────────────────────────────────────────────────────────────
  
  /**
   * Desktop: mouseenter on pin - show tooltip
   */
  _handleMouseEnter(ev) {
    const btn = pinFromEvent(ev);
    if (!btn || btn.classList.contains('is-hidden-pin')) return;
    
    const table = btn.closest('table');
    const maps = this._getMapsForTable(table);
    if (!maps) return;
    
    const row = parseInt(btn.dataset.row, 10);
    const col = parseInt(btn.dataset.col, 10);
    
    const content = this._getTooltipText(row, col, maps, btn);
    if (content) {
      this.show(btn, content, { autoHide: false });
    }
  }
  
  /**
   * Desktop: mouseleave - hide tooltip
   */
  _handleMouseLeave(ev) {
    const btn = ev.target?.closest?.('button.pin-btn');
    if (btn) {
      this.hide();
    }
  }
  
  /**
   * Mobile: touchstart - record initial touch state.
   * We only record here; actual tooltip logic happens in touchend to filter out gestures.
   * This prevents tooltips from appearing during pinch-zoom or pan gestures.
   */
  _handleTouchStart(ev) {
    this._ultimoToque = ev.timeStamp;
    // If multi-touch (pinch/pan), invalidate any pending tap
    if (ev.touches.length > 1) {
      this._wasSingleFinger = false;
      this._touchStartTarget = null;
      return;
    }
    
    const btn = pinFromEvent(ev);
    if (!btn || btn.classList.contains('is-hidden-pin') || btn.disabled) {
      this._touchStartTarget = null;
      return;
    }
    
    // Record touch start state for validation in touchend
    this._wasSingleFinger = true;
    this._touchStartTime = Date.now();
    this._touchStartPos = { x: ev.touches[0].clientX, y: ev.touches[0].clientY };
    this._touchStartTarget = btn;
  }
  
  /**
   * Mobile: touchend - validate tap and show tooltip or allow toggle.
   * Only triggers if: single finger, short duration, minimal movement.
   * This filters out pinch-zoom and pan gestures.
   * 
   * Behavior:
   * - First tap on pin: show tooltip + pulse effect (prevents toggle)
   * - Second tap on SAME pin while tooltip visible: allow toggle (hides tooltip)
   * - Tap on DIFFERENT pin: show new tooltip (prevents toggle)
   */
  _handleTouchEnd(ev) {
    const btn = this._touchStartTarget;
    
    // Must have started on a valid pin with single finger
    if (!btn || !this._wasSingleFinger) {
      this._resetTouchState();
      return;
    }
    
    // Check duration - reject long presses (those might be drags)
    const duration = Date.now() - this._touchStartTime;
    if (duration > this.tapMaxDuration && !enConcierto(btn)) {
      this._resetTouchState();
      return;
    }
    
    // Check movement - reject if finger moved too much (pan gesture)
    if (ev.changedTouches.length > 0) {
      const endPos = { x: ev.changedTouches[0].clientX, y: ev.changedTouches[0].clientY };
      const distance = Math.hypot(endPos.x - this._touchStartPos.x, endPos.y - this._touchStartPos.y);
      if (distance > this.tapMaxDistance) {
        this._resetTouchState();
        return;
      }
    }
    
    if (this._elegirPin(btn)) {
      ev.preventDefault();
      
      // Block the synthetic click event that will follow this touchend
      this._blockNextClick = true;
      if (this._clickBlockTimeout) clearTimeout(this._clickBlockTimeout);
      this._clickBlockTimeout = setTimeout(() => {
        this._blockNextClick = false;
      }, 500); // 500ms should be more than enough for synthetic click
    } else {
      // IMPORTANT: Clear any pending click block to ensure this click goes through
      this._blockNextClick = false;
      if (this._clickBlockTimeout) {
        clearTimeout(this._clickBlockTimeout);
        this._clickBlockTimeout = null;
      }
    }
    
    this._resetTouchState();
  }
  
  /**
   * Un toque en un pin. El primero enseña su cartelito, y con «Pines con un solo toque» o en modo
   * concierto (utils/modoConcierto.js) además lo pone; el segundo, con el cartelito a la vista, lo pone.
   * @returns {boolean} true si el toque se queda en enseñarlo
   */
  _elegirPin(btn) {
    if (this._isVisible && this._currentPinBtn === btn) {
      // Restart the auto-hide timer to give user more time
      this._clearHideTimeout();
      this._hideTimeout = setTimeout(() => this.hide(), this.autoHideDelay);
      return false;
    }
    const maps = this._getMapsForTable(btn.closest('table'));
    const content = maps && this._getTooltipText(parseInt(btn.dataset.row, 10), parseInt(btn.dataset.col, 10), maps, btn);
    if (content) this.show(btn, content);
    return localStorage.getItem(STORAGE_KEYS.SINGLE_TAP_PINS) !== 'true' && !enConcierto(btn);
  }
  
  /**
   * Resets touch tracking state after a touch sequence completes.
   */
  _resetTouchState() {
    this._touchStartTime = 0;
    this._touchStartPos = null;
    this._touchStartTarget = null;
    this._wasSingleFinger = false;
  }
  
  /**
   * Document tap: hide tooltip if tapping outside
   */
  _handleDocumentTap(ev) {
    if (!this._isVisible) return;
    
    const tooltip = this._element;
    const target = ev.target;
    
    // If tap is on the tooltip itself, don't hide
    if (tooltip && tooltip.contains(target)) {
      // Re-add listener for next tap
      document.addEventListener('touchstart', this._onDocumentTap, { passive: true, once: true });
      return;
    }
    
    // If tap is on a pin button, the pin's handler will manage visibility
    const isOnPin = pinFromEvent(ev);
    if (!isOnPin) {
      this.hide();
    }
  }
  
  /**
   * Intercepts click events on matrix to block synthetic clicks after showing tooltip.
   * Must run in capture phase before largeMatrix's click handler.
   */
  _handleMatrixClick(ev) {
    // Un toque que cayó cuando su panel aún no oía llega solo como clic (ui/vistaHibrida.js)
    if (ev.pointerType === 'touch' && ev.timeStamp - this._ultimoToque > SIN_OIR_MS) {
      const btn = pinFromEvent(ev);
      if (btn && !btn.disabled && !btn.classList.contains('is-hidden-pin') && this._elegirPin(btn)) ev.stopImmediatePropagation();
      else this._contarClic(ev);
      return;
    }
    if (this._blockNextClick) {
      // Solo se bloquea el clic que sigue a un toque: toda la celda cuenta.
      const btn = pinFromEvent(ev, { tactil: true });
      if (btn) {
        ev.preventDefault();
        ev.stopPropagation();
        ev.stopImmediatePropagation();
        this._blockNextClick = false;
        if (this._clickBlockTimeout) {
          clearTimeout(this._clickBlockTimeout);
          this._clickBlockTimeout = null;
        }
        return;
      }
    }
    this._contarClic(ev);
  }

  /** Un clic que sí llega a la matriz y cambia su pin. */
  _contarClic(ev) {
    const btn = pinFromEvent(ev);
    const { btn: antes, n, t } = this._seguidos;
    this._seguidos = { btn, n: btn === antes && ev.detail !== 1 && ev.timeStamp - t < SEGUIDOS_MS ? n + 1 : 1, t: ev.timeStamp };
  }
  
  /**
   * Un doble clic cuenta como uno. Con el ratón, sus dos clics ponen y quitan el pin, y falta otro para dejarlo cambiado.
   * Al tacto, el primer toque solo enseña el cartelito y no llega como clic: el pin ya está cambiado con el segundo.
   */
  _handleMatrixDblClick(ev) {
    const btn = pinFromEvent(ev);
    if (btn) {
      // Prevent default dblclick behavior
      ev.preventDefault();
      ev.stopPropagation();
      ev.stopImmediatePropagation();
      
      if (this._seguidos.btn === btn && this._seguidos.n % 2 === 0) btn.click();
      this._seguidos = { btn: null, n: 0, t: -Infinity };
    }
  }
}

// ═══════════════════════════════════════════════════════════════════════════════
// SINGLETON INSTANCE
// ═══════════════════════════════════════════════════════════════════════════════

/**
 * Shared singleton instance of MatrixTooltip.
 * Use this for most cases to avoid multiple tooltip elements.
 */
let _sharedInstance = null;

/**
 * Gets the shared MatrixTooltip instance, creating it if necessary.
 * @returns {MatrixTooltip}
 */
export function getSharedTooltip() {
  if (!_sharedInstance) {
    _sharedInstance = new MatrixTooltip();
  }
  return _sharedInstance;
}
