// ═══════════════════════════════════════════════════════════════════════════
// Voltmeter — Voltímetro analógico de aguja para Output Channels
// ═══════════════════════════════════════════════════════════════════════════
//
// El QUAD METER AMPLIFIER de los planos D100-13 C1 y W1: cada aparato cuelga de la
// salida del VCA que vuelve a la matriz, delante del filtro y del silencio.
//
//   Signal Levels — escala 0..10, cero a la izquierda. Un condensador y un diodo
//     suben la onda hasta que apoya en 0 V, y la aguja marca su media. Una
//     tensión continua no la mueve, y por debajo de 0,2 V de pico no marca.
//     A fondo de escala, un seno de 2,7 V p-p.
//
//   Control Voltages — centro-cero, la tensión tal cual. A fondo, ±2,5 V: las
//     cifras de la escala no son voltios, cada una son 0,5 V.
//
// La cuenta la hace el worklet del canal (outputChannel.worklet.js), en unidades
// de la página (1 = 4 V).
//
// ═══════════════════════════════════════════════════════════════════════════

import { Toggle } from './toggle.js';
import { flashGlow } from './glowManager.js';
import { esperaDelCartel, hideOtherTooltips, registerTooltipHideCallback, tieneCartel } from './tooltipManager.js';
import { hayRotulos, htmlDelRotulo, lineasDelRotulo, showPositionTooltip, showVoltageTooltip, showAudioTooltip } from '../utils/tooltipUtils.js';
import outputChannelConfig from '../configs/modules/outputChannel.config.js';
import { DIGITAL_TO_VOLTAGE } from '../utils/voltageConstants.js';
import panel4Blueprint from '../panelBlueprints/panel4.blueprint.js';

// ── Constantes desde config ────────────────────────────────────────────────

const VM = outputChannelConfig.voltmeter;
const BP = panel4Blueprint.layout.voltmeter;

const NEEDLE_ANGLE_MIN = VM.needleAngleMin;
const NEEDLE_ANGLE_MAX = VM.needleAngleMax;
const NEEDLE_ANGLE_RANGE = NEEDLE_ANGLE_MAX - NEEDLE_ANGLE_MIN;

const SMOOTHING_AC = VM.smoothingAC;
const SMOOTHING_DC = VM.smoothingDC;

const DC_FULL_SCALE = VM.dcFullScale / DIGITAL_TO_VOLTAGE;
const SIGNAL_FULL_SCALE = VM.signalFullScale / DIGITAL_TO_VOLTAGE;
const DBM_REF_IMPEDANCE = VM.dbmRefImpedance;


export class Voltmeter {
  /**
   * @param {Object} options
   * @param {string} options.id - ID único (ej: 'voltmeter1')
   * @param {number} options.channelIndex - Índice del canal 0-7
   * @param {Function} [options.onChange] - Callback al cambiar modo
   */
  constructor(options = {}) {
    this.id = options.id || `voltmeter-${Date.now()}`;
    this.channelIndex = options.channelIndex ?? 0;
    this.onChange = options.onChange || null;

    // Estado
    this._mode = 'signal';  // 'signal' (AC) o 'control' (DC)
    this._olvidarLectura();
    this._currentAngle = NEEDLE_ANGLE_MIN;
    this._animFrameId = null;

    // DOM
    this.element = null;
    this._needle = null;
    this._toggle = null;
    this._scaleSignal = null;
    this._scaleControl = null;
    this._encendido = false; // con o sin tooltip, según Ajustes
    this._tooltip = null;
    this._tooltipTimer = null;
  }

  /** @private */
  _olvidarLectura() {
    this._smoothedValue = 0;
    this._rawValue = 0;
    this._rawPeak = 0;
    this._rawRms = 0;
    this._rawDC = 0;
  }

  /**
   * Crea el elemento DOM completo del voltímetro.
   * @returns {HTMLElement}
   */
  createElement() {
    const root = document.createElement('div');
    root.className = 'voltmeter';
    root.id = this.id;

    // ── SVG del medidor ──────────────────────────────────────────────
    const meterWindow = document.createElement('div');
    meterWindow.className = 'voltmeter__window';
    this._applyWindowLayout(meterWindow);
    const meterSvg = this._createMeterSVG();
    meterWindow.appendChild(meterSvg);
    root.appendChild(meterWindow);

    // ── Toggle CV/Signal ─────────────────────────────────────────────
    // Posición A (arriba) = CV (Control Voltages)
    // Posición B (abajo)  = Signal Levels
    // Labels visuales vacíos (están serigrafiados en el panel de fondo).
    // El tooltip se actualiza manualmente vía _updateToggleTitle().
    this._toggle = new Toggle({
      id: `${this.id}-toggle`,
      labelA: ' ',
      labelB: ' ',
      initial: 'b',
      onChange: (state) => {
        this._mode = state === 'a' ? 'control' : 'signal';
        this._updateScaleVisibility();
        this._olvidarLectura();
        if (this.onChange) this.onChange(this._mode);
        this._updateToggleTitle();
      }
    });
    const toggleEl = this._toggle.createElement();
    this._updateToggleTitle();
    toggleEl.dataset.switchName = 'mode';
    this._applyToggleLayout(toggleEl);
    root.appendChild(toggleEl);

    // ── Eventos de tooltip ────────────────────────────────────────────
    // El interruptor va dentro y tiene el suyo: sobre él, el de la lectura no sale
    const enLaEsfera = (ev) => !toggleEl.contains(ev.target);
    tieneCartel(root);
    this._quitarCartel = () => this._hideTooltip();
    registerTooltipHideCallback(this._quitarCartel, () => this._updateTooltip());
    root.addEventListener('pointerover', (ev) => { if (enLaEsfera(ev)) this._showTooltip(); });
    root.addEventListener('pointerleave', (ev) => {
      // El dedo se va al levantarse: el cartel se queda lo que dure su espera
      if (ev.pointerType !== 'touch') this._hideTooltip();
    });
    root.addEventListener('pointerdown', (ev) => { if (enLaEsfera(ev)) this._showTooltipWithAutoHide(); });

    this.element = root;
    return root;
  }

  /** El interruptor que elige qué mide. */
  get toggleEl() { return this._toggle?.element ?? null; }

  _applyWindowLayout(windowEl) {
    const win = BP.window || {};
    windowEl.style.position = 'absolute';
    windowEl.style.left = `${win.left ?? 0}px`;
    windowEl.style.top = `${win.top ?? 0}px`;
    windowEl.style.width = `${win.width ?? 90}px`;
    windowEl.style.height = `${win.height ?? 82}px`;
    windowEl.style.overflow = win.overflow ?? 'hidden';
    windowEl.style.boxSizing = 'border-box';
    windowEl.style.border = win.debugBorder
      ? `${win.debugBorderWidth ?? 1}px solid ${win.debugBorderColor ?? 'cyan'}`
      : 'none';
  }

  _applyToggleLayout(toggleEl) {
    const toggle = BP.toggle || {};
    toggleEl.style.position = 'absolute';
    toggleEl.style.left = '50%';
    toggleEl.style.top = `${toggle.top ?? 0}px`;
    const transforms = ['translateX(-50%)'];
    if (toggle.scale != null && toggle.scale !== 1) {
      transforms.push(`scale(${toggle.scale})`);
    }
    toggleEl.style.transform = transforms.join(' ');
    toggleEl.style.transformOrigin = 'top center';
  }

  /**
   * Crea el SVG del medidor de aguja.
   * @returns {SVGElement}
   */
  _createMeterSVG() {
    const ns = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(ns, 'svg');
    const vb = BP.viewBox;
    svg.setAttribute('viewBox', `${vb.x} ${vb.y} ${vb.width} ${vb.height}`);
    svg.setAttribute('class', 'voltmeter__dial');
    svg.setAttribute('aria-hidden', 'true');

    // ── Fondo del medidor ───────────────────────────────────────────
    if (BP.background.visible) {
      const bg = document.createElementNS(ns, 'rect');
      bg.setAttribute('x', '2');
      bg.setAttribute('y', '2');
      bg.setAttribute('width', String(vb.width - 4));
      bg.setAttribute('height', String(vb.height - 4));
      bg.setAttribute('rx', String(BP.background.rx));
      bg.setAttribute('fill', BP.background.fill);
      bg.setAttribute('stroke', BP.background.stroke);
      bg.setAttribute('stroke-width', String(BP.background.strokeWidth));
      svg.appendChild(bg);
    }

    // ── Arco de fondo (área de lectura) ─────────────────────────────
    if (BP.arc.visible) {
      const arcBg = document.createElementNS(ns, 'path');
      const { cx, cy } = BP.pivot;
      const arcPath = this._describeArc(cx, cy, BP.arc.radius, NEEDLE_ANGLE_MIN, NEEDLE_ANGLE_MAX);
      arcBg.setAttribute('d', arcPath);
      arcBg.setAttribute('fill', 'none');
      arcBg.setAttribute('stroke', BP.arc.stroke);
      arcBg.setAttribute('stroke-width', String(BP.arc.strokeWidth));
      svg.appendChild(arcBg);
    }

    // ── Escala Signal Levels (AC) ───────────────────────────────────
    this._scaleSignal = document.createElementNS(ns, 'g');
    this._scaleSignal.setAttribute('class', 'voltmeter__scale-signal');
    if (BP.scaleAC.visible) {
      this._createACScale(this._scaleSignal, ns);
    }
    this._scaleSignal.style.display = this._mode === 'signal' && BP.scaleAC.visible ? '' : 'none';
    svg.appendChild(this._scaleSignal);

    // ── Escala Control Voltages (DC) ────────────────────────────────
    this._scaleControl = document.createElementNS(ns, 'g');
    this._scaleControl.setAttribute('class', 'voltmeter__scale-control');
    if (BP.scaleDC.visible) {
      this._createDCScale(this._scaleControl, ns);
    }
    this._scaleControl.style.display = this._mode === 'control' && BP.scaleDC.visible ? '' : 'none';
    svg.appendChild(this._scaleControl);

    // ── Marcas de graduación ────────────────────────────────────────
    if (BP.ticks.visible) {
      this._createTicks(svg, ns);
    }

    // ── Aguja ───────────────────────────────────────────────────────
    const needleGroup = document.createElementNS(ns, 'g');
    needleGroup.setAttribute('class', 'voltmeter__needle-group');

    const { cx, cy } = BP.pivot;
    const needleLen = BP.needle.length;

    this._needle = document.createElementNS(ns, 'line');
    this._needle.setAttribute('x1', String(cx));
    this._needle.setAttribute('y1', String(cy));
    this._needle.setAttribute('x2', String(cx));
    this._needle.setAttribute('y2', String(cy - needleLen));
    this._needle.setAttribute('class', 'voltmeter__needle');
    this._needle.setAttribute('stroke', BP.needle.color);
    this._needle.setAttribute('stroke-width', String(BP.needle.strokeWidth));
    this._needle.setAttribute('stroke-linecap', BP.needle.lineCap);
    needleGroup.appendChild(this._needle);

    // Pivote central
    if (BP.pivotDot.visible) {
      const pivot = document.createElementNS(ns, 'circle');
      pivot.setAttribute('cx', String(cx));
      pivot.setAttribute('cy', String(cy));
      pivot.setAttribute('r', String(BP.pivotDot.radius));
      pivot.setAttribute('fill', BP.pivotDot.fill);
      pivot.setAttribute('stroke', BP.pivotDot.stroke);
      pivot.setAttribute('stroke-width', String(BP.pivotDot.strokeWidth));
      needleGroup.appendChild(pivot);
    }

    svg.appendChild(needleGroup);

    // Posición inicial
    this._setNeedleAngle(NEEDLE_ANGLE_MIN);

    return svg;
  }

  /**
   * Crea las marcas de graduación del medidor.
   */
  _createTicks(svg, ns) {
    const { cx, cy } = BP.pivot;
    const t = BP.ticks;
    const r = t.radius;
    const tickCount = t.count;

    for (let i = 0; i <= tickCount - 1; i++) {
      const fraction = i / (tickCount - 1);
      const angle = NEEDLE_ANGLE_MIN + fraction * NEEDLE_ANGLE_RANGE;
      const rad = (angle - 90) * Math.PI / 180;

      const isMajor = i % 2 === 0;
      const innerR = isMajor ? r - t.majorLength : r - t.minorLength;
      const outerR = r;

      const x1 = cx + innerR * Math.cos(rad);
      const y1 = cy + innerR * Math.sin(rad);
      const x2 = cx + outerR * Math.cos(rad);
      const y2 = cy + outerR * Math.sin(rad);

      const tick = document.createElementNS(ns, 'line');
      tick.setAttribute('x1', String(x1));
      tick.setAttribute('y1', String(y1));
      tick.setAttribute('x2', String(x2));
      tick.setAttribute('y2', String(y2));
      tick.setAttribute('stroke', t.stroke);
      tick.setAttribute('stroke-width', isMajor ? String(t.majorStrokeWidth) : String(t.minorStrokeWidth));
      svg.appendChild(tick);
    }
  }

  /**
   * Crea numeración de la escala AC (0-10).
   */
  _createACScale(group, ns) {
    const { cx, cy } = BP.pivot;
    const r = BP.scaleAC.radius;
    const labels = ['0', '', '2', '', '4', '', '6', '', '8', '', '10'];

    for (let i = 0; i < labels.length; i++) {
      if (!labels[i]) continue;
      const fraction = i / (labels.length - 1);
      const angle = NEEDLE_ANGLE_MIN + fraction * NEEDLE_ANGLE_RANGE;
      const rad = (angle - 90) * Math.PI / 180;

      const x = cx + r * Math.cos(rad);
      const y = cy + r * Math.sin(rad);

      const text = document.createElementNS(ns, 'text');
      text.setAttribute('x', String(x));
      text.setAttribute('y', String(y));
      text.setAttribute('class', 'voltmeter__scale-text');
      text.setAttribute('text-anchor', 'middle');
      text.setAttribute('dominant-baseline', 'middle');
      text.setAttribute('fill', BP.scaleAC.fill);
      text.setAttribute('font-size', String(BP.scaleAC.fontSize));
      text.textContent = labels[i];
      group.appendChild(text);
    }
  }

  /**
   * Crea numeración de la escala DC (-5..+5, centro-cero).
   */
  _createDCScale(group, ns) {
    const { cx, cy } = BP.pivot;
    const r = BP.scaleDC.radius;
    const labels = ['-5', '', '-3', '', '-1', '0', '+1', '', '+3', '', '+5'];

    for (let i = 0; i < labels.length; i++) {
      if (!labels[i]) continue;
      const fraction = i / (labels.length - 1);
      const angle = NEEDLE_ANGLE_MIN + fraction * NEEDLE_ANGLE_RANGE;
      const rad = (angle - 90) * Math.PI / 180;

      const x = cx + r * Math.cos(rad);
      const y = cy + r * Math.sin(rad);

      const text = document.createElementNS(ns, 'text');
      text.setAttribute('x', String(x));
      text.setAttribute('y', String(y));
      text.setAttribute('class', 'voltmeter__scale-text');
      text.setAttribute('text-anchor', 'middle');
      text.setAttribute('dominant-baseline', 'middle');
      text.setAttribute('fill', BP.scaleDC.fill);
      text.setAttribute('font-size', String(BP.scaleDC.fontSize));
      text.textContent = labels[i];
      group.appendChild(text);
    }
  }

  /**
   * Genera un path de arco SVG.
   */
  _describeArc(cx, cy, r, startAngle, endAngle) {
    const startRad = (startAngle - 90) * Math.PI / 180;
    const endRad = (endAngle - 90) * Math.PI / 180;
    const x1 = cx + r * Math.cos(startRad);
    const y1 = cy + r * Math.sin(startRad);
    const x2 = cx + r * Math.cos(endRad);
    const y2 = cy + r * Math.sin(endRad);
    const largeArc = endAngle - startAngle > 180 ? 1 : 0;
    return `M ${x1} ${y1} A ${r} ${r} 0 ${largeArc} 1 ${x2} ${y2}`;
  }

  /**
   * Actualiza la visibilidad de las escalas según el modo.
   */
  _updateScaleVisibility() {
    if (this._scaleSignal) {
      this._scaleSignal.style.display = this._mode === 'signal' && BP.scaleAC.visible ? '' : 'none';
    }
    if (this._scaleControl) {
      this._scaleControl.style.display = this._mode === 'control' && BP.scaleDC.visible ? '' : 'none';
    }
  }

  /**
   * Actualiza el title del toggle para mostrar el modo actual.
   */
  _updateToggleTitle() {
    if (!this._toggle?._tooltip) return;
    const texto = this._mode === 'control' ? 'Mode: CV' : 'Mode: Signal';
    this._toggle._tooltip.update(texto, 'Mode');
    this._toggle.element.setAttribute('aria-label', `Voltmeter ${this.channelIndex + 1}: ${texto}`);
  }

  /**
   * Establece el ángulo de la aguja (grados).
   * @param {number} angle - Ángulo en grados
   */
  _setNeedleAngle(angle) {
    if (!this._needle) return;
    this._currentAngle = angle;
    const { cx, cy } = BP.pivot;
    this._needle.setAttribute(
      'transform',
      `rotate(${angle}, ${cx}, ${cy})`
    );
  }

  // ══════════════════════════════════════════════════════════════════════════
  // CONEXIÓN DE AUDIO
  // ══════════════════════════════════════════════════════════════════════════

  /**
   * Conecta el voltímetro a un nodo de audio del engine.
   * No hace nada: la lectura la manda el worklet del canal (uiInitializer.js,
   * conectarVoltimetros).
   * @param {AudioNode} _sourceNode - No se usa (compatibilidad)
   */
  connect(_sourceNode) {
    // El voltímetro recibe datos vía updateMeter().
  }

  /**
   * Desconecta el voltímetro del audio.
   */
  disconnect() {
    this._olvidarLectura();
    this._setNeedleAngle(this._mode === 'signal' ? NEEDLE_ANGLE_MIN : 0);
  }

  /**
   * Recibe la lectura del worklet del canal, en unidades de la página.
   * @param {{ peak: number, rms: number, signal: number, dc: number }} data
   */
  updateMeter(data) {
    const { peak, rms, signal, dc } = data;
    this._rawPeak = peak;
    this._rawRms = rms;
    this._rawDC = dc;

    let targetValue;
    if (this._mode === 'signal') {
      targetValue = Math.min(signal / SIGNAL_FULL_SCALE, 1);
    } else {
      targetValue = Math.max(-1, Math.min(1, dc / DC_FULL_SCALE));
    }
    this._rawValue = targetValue;

    // Balística de la aguja (smoothing para inercia visual)
    const smoothing = this._mode === 'signal' ? SMOOTHING_AC : SMOOTHING_DC;
    this._smoothedValue = this._smoothedValue * smoothing + targetValue * (1 - smoothing);

    // Convertir valor a ángulo
    let angle;
    if (this._mode === 'signal') {
      angle = NEEDLE_ANGLE_MIN + this._smoothedValue * NEEDLE_ANGLE_RANGE;
    } else {
      const normalized = (this._smoothedValue + 1) / 2;
      angle = NEEDLE_ANGLE_MIN + normalized * NEEDLE_ANGLE_RANGE;
    }

    this._setNeedleAngle(angle);
    this._updateTooltip();
  }

  // La aguja se actualiza directamente desde el callback de postMessage
  // del worklet del canal. No se necesita rAF ni setInterval.

  // ══════════════════════════════════════════════════════════════════════════
  // TOOLTIP CON EQUIVALENCIAS DE UNIDADES
  // ══════════════════════════════════════════════════════════════════════════

  /**
   * Calcula las equivalencias de unidades reales del valor actual.
   *
   * Usa valores instantáneos (_rawValue, _rawPeak, _rawRms), NO el valor
   * suavizado de la aguja. La aguja tiene inercia (smoothing), pero el
   * tooltip muestra la medición real sin inercia.
   *
   * Signal: V p-p del pico medido, y dBm en 600 Ω. Control: la tensión, que sigue
   * diciéndose cuando la aguja ya está en el tope.
   *
   * @returns {{ scaleValue: number, parts: string[] }}
   */
  getReadingInfo() {
    const parts = [];
    // Usar valores instantáneos (sin inercia de aguja) para tooltip
    const raw = this._rawValue;

    if (this._mode === 'signal') {
      const scaleValue = raw * 10;

      if (showVoltageTooltip()) {
        parts.push(`${(this._rawPeak * 2 * DIGITAL_TO_VOLTAGE).toFixed(1)} Vp-p`);
      }
      if (showAudioTooltip() && this._rawRms > 0.001) {
        const vrms = this._rawRms * DIGITAL_TO_VOLTAGE;
        parts.push(`${(10 * Math.log10(vrms * vrms / (DBM_REF_IMPEDANCE * 0.001))).toFixed(1)} dBm`);
      }

      return { scaleValue, parts };
    } else {
      const scaleValue = raw * 5;

      if (showVoltageTooltip()) {
        const v = this._rawDC * DIGITAL_TO_VOLTAGE;
        parts.push(`${v >= 0 ? '+' : ''}${v.toFixed(2)} V`);
      }

      return { scaleValue, parts };
    }
  }

  /**
   * Genera el HTML del tooltip.
   * @returns {string}
   */
  _generateTooltipContent() {
    if (!hayRotulos()) return '';
    const { scaleValue, parts } = this.getReadingInfo();
    const vmNumber = (this.channelIndex ?? 0) + 1;
    const modeLabel = this._mode === 'signal' ? 'Signal' : 'CV';

    // Línea principal: lo que marca la aguja, con el nombre del voltímetro y dónde está su interruptor
    const marca = this._mode === 'signal'
      ? `${scaleValue.toFixed(1)} / 10`
      : `${scaleValue >= 0 ? '+' : ''}${scaleValue.toFixed(1)} / \u00b15`;
    const nombre = `Voltmeter ${vmNumber}${showPositionTooltip() ? ` (${modeLabel})` : ''}`;
    return htmlDelRotulo(lineasDelRotulo(nombre, marca, parts.join(' · ')));
  }

  /**
   * Muestra el tooltip sobre el voltímetro.
   */
  _showTooltip() {
    if (this._encendido) return;
    hideOtherTooltips(this._quitarCartel);
    this._encendido = true;
    this._updateTooltip();
  }

  /** @private */
  _crearTooltip(html) {
    this._tooltip = document.createElement('div');
    this._tooltip.className = 'knob-tooltip';
    this._tooltip.innerHTML = html;
    document.body.appendChild(this._tooltip);
    this._positionTooltip();
    this._tooltip.offsetHeight; // reflow
    this._tooltip.classList.add('is-visible');
  }

  /**
   * Posiciona el tooltip encima del voltímetro.
   */
  _positionTooltip() {
    if (!this._tooltip || !this.element) return;
    const rect = this.element.getBoundingClientRect();
    const tooltipRect = this._tooltip.getBoundingClientRect();
    let left = rect.left + rect.width / 2 - tooltipRect.width / 2;
    let top = rect.top - tooltipRect.height - 8;
    if (left < 4) left = 4;
    if (left + tooltipRect.width > window.innerWidth - 4) {
      left = window.innerWidth - tooltipRect.width - 4;
    }
    if (top < 4) top = rect.bottom + 8;
    this._tooltip.style.left = `${left}px`;
    this._tooltip.style.top = `${top}px`;
  }

  /**
   * Actualiza el contenido del tooltip si se está sobre el voltímetro; lo pone o lo quita si hace falta.
   */
  _updateTooltip() {
    if (!this._encendido) return;
    const html = this._generateTooltipContent();
    if (!html) {
      this._tooltip?.remove();
      this._tooltip = null;
    } else if (this._tooltip) {
      this._tooltip.innerHTML = html;
    } else {
      this._crearTooltip(html);
    }
  }

  /**
   * Oculta y elimina el tooltip.
   */
  _hideTooltip() {
    if (this._tooltipTimer) {
      clearTimeout(this._tooltipTimer);
      this._tooltipTimer = null;
    }
    this._encendido = false;
    this._tooltip?.remove();
    this._tooltip = null;
  }

  /**
   * Muestra tooltip con auto-encubierto (para interacciones táctiles).
   */
  _showTooltipWithAutoHide() {
    this._showTooltip();
    if (this._tooltipTimer) clearTimeout(this._tooltipTimer);
    this._tooltipTimer = setTimeout(() => this._hideTooltip(), esperaDelCartel(this.element));
  }

  // ══════════════════════════════════════════════════════════════════════════
  // SERIALIZACIÓN
  // ══════════════════════════════════════════════════════════════════════════

  /**
   * Serializa el estado del voltímetro.
   * @returns {Object}
   */
  serialize() {
    return {
      mode: this._mode
    };
  }

  /**
   * Restaura el estado del voltímetro.
   * @param {Object} data
   */
  deserialize(data) {
    if (!data) return;
    if (data.mode === 'signal' || data.mode === 'control') {
      this._mode = data.mode;
      const toggleState = this._mode === 'control' ? 'a' : 'b';
      if (this._toggle) this._toggle.setState(toggleState);
      this._updateScaleVisibility();
      this._updateToggleTitle();
    }
  }

  /**
   * Limpia recursos al destruir.
   */
  dispose() {
    this.disconnect();
    this._hideTooltip();
    this._toggle = null;
    this._needle = null;
    this.element = null;
  }
}
