// Componente Knob reutilizable para parámetros continuos en la interfaz
import { shouldBlockInteraction, isNavGestureActive } from '../utils/input.js';
import { registerTooltipHideCallback, hideOtherTooltips, sitioDelRotulo } from './tooltipManager.js';
import { ponerDibujo, repintarDibujo, pedirDibujo, quitarDibujo } from './rotuloDibujado.js';
import { seguirCables, pedirCables, reponerCables, dejarCables } from './rotuloConCables.js';
import { flashGlow, seMueve } from './glowManager.js';
import { iluminar } from './brilloMando.js';
import { seMueveSolo } from './mandoSolo.js';
import { registrarMando, esperaDeApagado } from '../utils/mandosAlTacto.js';
import { conTeclas, valorTrasTecla } from './porTeclado.js';
import { aSuCapa, deSuCapa } from '../utils/capaDeMando.js';
import { ponerRotulos, rotuloTocado } from './zonasDeRotulo.js';
import { hayRotulos, htmlDelRotulo, lineasDelRotulo, showDrawingTooltip } from '../utils/tooltipUtils.js';

// Detectar si el dispositivo tiene capacidad táctil (puede tener ambos: táctil y ratón)
const hasTouchCapability = () => 'ontouchstart' in window || navigator.maxTouchPoints > 0;

export class Knob {
  constructor(rootEl, options = {}) {
    this.rootEl = rootEl;
    this.innerEl = rootEl.querySelector('.knob-inner');

    const {
      valueElement = null,
      min = 0,
      max = 1,
      initial = 0,
      onChange = null,
      format = (v => v),
      pixelsForFullRange = 150,
      // Escala de display (estilo Synthi 100)
      scaleMin = 0,
      scaleMax = 10,
      scaleDecimals = 1,
      // Función opcional para generar info adicional del tooltip
      // Recibe (value, scaleValue) y retorna string o null
      getTooltipInfo = null,
      // El dibujo de lo que hace, para el rótulo (ui/dibujosDeMandos.js)
      getDibujo = null,
      // Por dónde va de verdad lo dibujado (utils/mirilla.js)
      mirilla = null,
      // Lo que le hacen los cables de la matriz (ui/rotuloConCables.js)
      cables = null,
      // Tiempo de auto-ocultado del tooltip en móvil (ms)
      tooltipAutoHideDelay = 3000,
      // Offset angular para SVGs con rotación interna (ej: knob-0-center.svg = -150)
      angleOffset = 0,
      // Ángulos explícitos opcionales (selector: arco reducido 120° en vez de 300°)
      minAngle: optMinAngle,
      maxAngle: optMaxAngle,
      // Cuantización: número de posiciones discretas (ej: 5 para selector de modos)
      // Si se define, el knob «snap» entre N posiciones equidistantes.
      steps = 0,
      // Labels para cada posición (ej: ['Gated F/R', 'Free Run', ...])
      stepLabels = null,
      // Dónde está el rótulo de cada posición, que también se toca (ui/zonasDeRotulo.js)
      rotulos = null
    } = options;

    this.valueEl = valueElement;
    this.min = min;
    this.max = max;
    this.value = initial;
    this.initialValue = initial;
    this.onChange = onChange;
    this.format = format;
    this.pixelsForFullRange = pixelsForFullRange;
    
    // Escala de display
    this.scaleMin = scaleMin;
    this.scaleMax = scaleMax;
    this.scaleDecimals = scaleDecimals;
    
    // Función para info adicional en tooltip
    this.getTooltipInfo = getTooltipInfo;
    this.getDibujo = getDibujo;
    this.mirilla = mirilla;
    this.cables = cables;

    // Label para mostrar en tooltip (ej: "LEVEL: 4.09")
    // Si no se proporciona, se intenta leer del DOM automáticamente.
    this.tooltipLabel = options.tooltipLabel || null;
    
    // Configuración de tooltip táctil
    this.tooltipAutoHideDelay = tooltipAutoHideDelay;
    this._tooltipAutoHideTimer = null;
    this._touchTooltipTimer = null;

    this.dragging = false;
    this.startY = 0;
    this.lastY = 0;   // Para cálculo incremental del movimiento vertical
    this.startX = 0;  // Para precisión progresiva horizontal
    this.startValue = this.value;
    
    // Configuración de precisión progresiva por desplazamiento horizontal
    // A 200px de distancia horizontal se alcanza el factor máximo/mínimo
    this.maxPxForSpeedEffect = 200;
    
    // Encendida: bajo el ratón, agarrada, o elegida con el dedo. Con su brillo y, si en Ajustes hay algo que enseñar, su rótulo
    this.encendida = false;
    // Tooltip element
    this.tooltip = null;
    // Indicador visual de modificadores (Ctrl/Shift)
    this.modBadge = null;
    this.modifierState = 'none';
    this._modBadgeHideTimer = null;
    this.modBadgeNeutralDuration = 1000; // ms que se muestra el estado 1x
    
    // RAF para actualizaciones visuales fluidas
    this._rafId = null;
    this._pendingValue = null;
    /** @type {string} Último valor formateado (evita escrituras DOM redundantes) */
    this._lastFormattedValue = '';

    // Rango de rotación: por defecto 300° (10/12 circunferencia).
    // Offset de 150° para orientar el "0" abajo-izquierda (posición original del Synthi).
    // rotate(150deg) = valor 0, rotate(450deg) = valor 10.
    // angleOffset compensa SVGs con rotación interna (knob-0-center.svg tiene 150° interno).
    // minAngle/maxAngle opcionales permiten arcos personalizados (ej: selector 120°).
    this.minAngle = optMinAngle ?? (150 + angleOffset);
    this.maxAngle = optMaxAngle ?? (450 + angleOffset);

    // Cuantización para selectores discretos
    this.steps = steps;
    this.stepLabels = stepLabels;
    ponerRotulos(this.rootEl, rotulos);
    
    // Registrar callback de ocultación de tooltip para eventos globales (zoom/pan, tap fuera)
    this._tooltipHideCallback = () => {
      if (!this.dragging) {
        this._hideTooltip();
      }
    };
    this._unregisterTooltipHide = registerTooltipHideCallback(this._tooltipHideCallback, () => this._rehacerRotulo());
    
    // Al tacto, en la vista general del modo zoom, el primer toque solo la enciende
    registrarMando(this.rootEl, {
      encendido: () => this.encendida,
      encender: () => this._showTooltipWithAutoHide(),
      apagar: () => this._tooltipHideCallback()
    });
    
    this._attach();
    this._updateVisual();
    this._ponerTeclado();
  }
  
  /** Para el teclado y los lectores de pantalla. El nombre se lo pone ui/nombresDeMandos.js. */
  _ponerTeclado() {
    const el = this.rootEl;
    el.setAttribute('role', 'slider');
    el.tabIndex = 0;
    el.setAttribute('aria-valuemin', String(this.scaleMin));
    el.setAttribute('aria-valuemax', String(this.scaleMax));
    this._anunciar();
    conTeclas(el, (ev) => {
      const valor = valorTrasTecla(ev, this);
      if (valor === null) return false;
      window._synthApp?.ensureAudio?.();
      this.setValue(valor, { avisar: false });
      this._showTooltipWithAutoHide();
      return true;
    }, () => document.dispatchEvent(new CustomEvent('synth:userInteraction')));
  }
  
  /** Lo que marca, para quien no lo ve. Mientras se arrastra no: al soltar. */
  _anunciar() {
    const marca = this._formatScaleValue();
    if (marca === this._anunciado) return;
    this._anunciado = marca;
    this.rootEl.setAttribute('aria-valuenow', this.stepLabels ? String(Math.round(this._getScaleValue())) : marca);
    if (this.stepLabels) this.rootEl.setAttribute('aria-valuetext', marca);
  }
  
  /**
   * Calcula el valor de display en la escala configurada (ej: 0-10 o -5 a +5)
   * @returns {number}
   */
  _getScaleValue() {
    const t = (this.value - this.min) / (this.max - this.min);
    return this.scaleMin + t * (this.scaleMax - this.scaleMin);
  }
  
  /**
   * Formatea el valor de escala para mostrar
   * @returns {string}
   */
  _formatScaleValue() {
    if (this.stepLabels) {
      const idx = Math.round(this._getScaleValue());
      return this.stepLabels[idx] ?? `${idx}`;
    }
    return this._getScaleValue().toFixed(this.scaleDecimals);
  }
  
  /**
   * Lo que dice el rótulo ahora, o null si no queda nada que decir
   * @returns {{ principal: string, info: string }|null}
   */
  _lineas() {
    if (!hayRotulos()) return null;
    return lineasDelRotulo(this._getTooltipLabel(), this._formatScaleValue(), this.getTooltipInfo?.(this.value, this._getScaleValue()));
  }

  /**
   * Genera el contenido HTML del tooltip
   * @returns {string}
   */
  _generateTooltipContent() {
    return htmlDelRotulo(this._lineas());
  }

  /**
   * Obtiene el label para el tooltip. Prioridad:
   * 1. tooltipLabel explícito
   * 2. Lectura automática del DOM (.knob-label o *__knob-label)
   * @returns {string|null}
   */
  _getTooltipLabel() {
    if (this.tooltipLabel) return this.tooltipLabel;
    const parent = this.rootEl.parentElement;
    if (!parent) return null;
    const labelEl = parent.querySelector('.knob-label, [class*="__knob-label"]');
    return labelEl?.textContent?.trim() || null;
  }
  
  /**
   * Enciende la perilla y, si hay algo que decir, muestra su tooltip
   */
  _showTooltip() {
    if (this.encendida) return;
    
    // Ocultar otros tooltips (knobs, matrix, sliders) para evitar superposición
    hideOtherTooltips(this._tooltipHideCallback);
    
    this.encendida = true;
    this._crearRotulo();
    
    // Añadir clase de iluminación al knob
    iluminar(this.rootEl, 'is-tooltip-active', true);
  }
  
  _crearRotulo() {
    const lineas = this._lineas();
    if (!lineas && !(this.getDibujo && showDrawingTooltip())) {
      ponerDibujo(null, this.rootEl, this.getDibujo);
      return;
    }
    this.tooltip = document.createElement('div');
    this.tooltip.className = 'knob-tooltip';
    this.tooltip.innerHTML = htmlDelRotulo(lineas);
    ponerDibujo(this.tooltip, this.rootEl, this.getDibujo, this.mirilla);
    document.body.appendChild(this.tooltip);
    seguirCables(this.tooltip, this.rootEl, this.cables, () => this._positionTooltip());
    this._positionTooltip();
    
    // Forzar reflow para activar transición
    this.tooltip.offsetHeight;
    this.tooltip.classList.add('is-visible');
  }
  
  /** Ha cambiado en Ajustes lo que dicen los rótulos: con la perilla encendida, se hace otra vez. */
  _rehacerRotulo() {
    if (!this.encendida) return;
    dejarCables(this.rootEl);
    if (this.getDibujo) quitarDibujo(this.rootEl);
    this.tooltip?.remove();
    this.tooltip = null;
    this._crearRotulo();
  }
  
  /**
   * Posiciona el tooltip encima del knob
   */
  _positionTooltip() {
    if (!this.tooltip) return;
    
    // Usar rect cacheado durante drag para evitar forced layout
    const rect = this._cachedRect || this.rootEl.getBoundingClientRect();
    const tooltipRect = this.tooltip.getBoundingClientRect();
    
    const { left, top } = sitioDelRotulo(rect, tooltipRect);
    
    this.tooltip.style.left = `${left}px`;
    this.tooltip.style.top = `${top}px`;
  }
  
  /**
   * Actualiza el contenido del tooltip
   */
  _updateTooltip() {
    if (!this.encendida) return;
    
    const lineas = this._lineas();
    // Lo que decir ha aparecido o se ha acabado al girar
    if (!!this.tooltip !== !!(lineas || (this.getDibujo && showDrawingTooltip()))) {
      this._rehacerRotulo();
      return;
    }
    if (!this.tooltip) {
      if (this.getDibujo) repintarDibujo();
      return;
    }
    
    // Ruta rápida: si el tooltip ya tiene la estructura de 2 divs,
    // actualizar textContent directamente (evita innerHTML + reflow)
    const mainEl = this.tooltip.querySelector('.knob-tooltip__main');
    const infoEl = this.tooltip.querySelector('.knob-tooltip__info');
    
    if (infoEl && lineas?.info && !!mainEl === !!lineas.principal) {
      if (mainEl) mainEl.textContent = lineas.principal;
      infoEl.textContent = lineas.info;
      if (this.getDibujo) repintarDibujo(this.tooltip);
      return; // Sin reposicionar: el tamaño no cambia significativamente
    }
    
    // Ruta rápida para tooltips simples (sin sub-divs)
    if (!mainEl && !this.getTooltipInfo && !this.getDibujo) {
      this.tooltip.textContent = lineas?.principal ?? '';
      return;
    }
    
    // Fallback: reconstruir con innerHTML (solo si la estructura cambió)
    this.tooltip.innerHTML = htmlDelRotulo(lineas);
    if (this.getDibujo) repintarDibujo(this.tooltip);
    reponerCables();
    this._positionTooltip();
  }
  
  /**
   * Apaga la perilla y elimina su tooltip
   */
  _hideTooltip() {
    // Limpiar timer de tooltip retrasado (táctil)
    if (this._touchTooltipTimer) {
      clearTimeout(this._touchTooltipTimer);
      this._touchTooltipTimer = null;
    }
    // Solo la que se agarra o se enciende está ahí, y no más de lo que dura encendida
    deSuCapa(this.rootEl);
    
    if (!this.encendida) return;
    this.encendida = false;
    
    // Limpiar timer de auto-ocultado
    if (this._tooltipAutoHideTimer) {
      clearTimeout(this._tooltipAutoHideTimer);
      this._tooltipAutoHideTimer = null;
    }
    
    const tooltip = this.tooltip;
    dejarCables(this.rootEl);
    if (this.getDibujo) quitarDibujo(this.rootEl);
    tooltip?.classList.remove('is-visible');
    
    // Quitar clase de iluminación del knob
    iluminar(this.rootEl, 'is-tooltip-active', false);
    
    // Eliminar después de la transición
    setTimeout(() => {
      tooltip?.remove();
    }, 150);
    
    this.tooltip = null;
  }
  
  /**
   * Muestra el tooltip con auto-ocultado para dispositivos táctiles
   */
  _showTooltipWithAutoHide() {
    this._showTooltip();
    
    // Limpiar timer previo si existe
    if (this._tooltipAutoHideTimer) {
      clearTimeout(this._tooltipAutoHideTimer);
    }
    
    // Configurar auto-ocultado
    this._tooltipAutoHideTimer = setTimeout(() => {
      if (!this.dragging) {
        this._hideTooltip();
      }
    }, esperaDeApagado(this.rootEl, this.tooltipAutoHideDelay));
  }

  _ensureModifierBadge() {
    if (this.modBadge) return;
    const badge = document.createElement('div');
    badge.className = 'knob-mod-badge';
    badge.textContent = '1x';
    document.body.appendChild(badge);
    this.modBadge = badge;
  }

  _positionModifierBadge() {
    if (!this.modBadge) return;
    // Usar rect cacheado del pointerdown para evitar forced layout durante drag
    const rect = this._cachedRect || this.rootEl.getBoundingClientRect();
    const left = rect.right - 8;
    const top = rect.top + rect.height / 2;
    this.modBadge.style.left = `${left}px`;
    this.modBadge.style.top = `${top}px`;
  }

  _setModifierVisual(state, factor = 1) {
    this._ensureModifierBadge();
    const prevState = this.modifierState;
    // Una perilla que ya no está en la página (su PiP se cerró, se rehízo el
    // panel) no enseña velocidad, ni el «1x» de salida: la etiqueta cuelga de
    // body y se quedaría sola.
    if (this.rootEl && !this.rootEl.isConnected) {
      this._apagarIndicador();
      return;
    }
    
    // Para estado progresivo, verificar si el factor cambió significativamente
    if (state === 'progressive') {
      // Mostrar badge solo si el factor se desvía más del 5% de 1x
      const isNearNeutral = factor > 0.95 && factor < 1.05;
      
      if (isNearNeutral) {
        // Cerca de 1x - comportarse como 'none'
        state = 'none';
      } else {
        // Actualizar el badge con el factor actual
        this._positionModifierBadge();
        this.modBadge.classList.remove('is-fast', 'is-slow');
        
        // Formatear el factor para mostrar
        let factorText;
        if (factor >= 10) {
          factorText = '10x';
        } else if (factor >= 1) {
          factorText = `${factor.toFixed(1)}x`;
        } else if (factor <= 0.1) {
          factorText = '0.1x';
        } else {
          factorText = `${factor.toFixed(2)}x`;
        }
        
        this.modBadge.textContent = factorText;
        
        // Colorear según velocidad
        if (factor > 1) {
          this.modBadge.classList.add('is-fast');
        } else {
          this.modBadge.classList.add('is-slow');
        }
        this.modBadge.classList.add('is-active');
        this.modifierState = 'progressive';
        return;
      }
    }
    
    // Si el estado no cambió, solo reposicionar
    if (this.modifierState === state) {
      this._positionModifierBadge();
      return;
    }
    
    this.modifierState = state;
    this._positionModifierBadge();
    
    // Limpiar timer previo de 1x
    if (this._modBadgeHideTimer) {
      clearTimeout(this._modBadgeHideTimer);
      this._modBadgeHideTimer = null;
    }
    
    // Quitar clases de color previas
    this.modBadge.classList.remove('is-fast', 'is-slow');
    
    if (state === 'fast') {
      this.modBadge.textContent = '10x';
      this.modBadge.classList.add('is-fast', 'is-active');
    } else if (state === 'slow') {
      this.modBadge.textContent = '0.1x';
      this.modBadge.classList.add('is-slow', 'is-active');
    } else {
      // Solo mostrar 1x si venimos de un estado rápido/lento/progresivo
      if (prevState === 'fast' || prevState === 'slow' || prevState === 'progressive') {
        this.modBadge.textContent = '1x';
        this.modBadge.classList.add('is-active');
        this._modBadgeHideTimer = setTimeout(() => {
          if (this.modifierState === 'none') {
            this.modBadge.classList.remove('is-active');
          }
          this._modBadgeHideTimer = null;
        }, this.modBadgeNeutralDuration);
      } else {
        this.modBadge.classList.remove('is-active');
      }
    }
  }

  /** Apaga la etiqueta de velocidad ya, sin el «1x» de salida. */
  _apagarIndicador() {
    this.modifierState = 'none';
    this._pendingModState = undefined;
    if (this._modBadgeHideTimer) {
      clearTimeout(this._modBadgeHideTimer);
      this._modBadgeHideTimer = null;
    }
    this.modBadge?.classList.remove('is-active', 'is-fast', 'is-slow');
  }

  /**
   * La etiqueta que pidió un pointermove, en su fotograma. Solo mientras dura
   * el arrastre: al tacto, el último pointermove y el pointerup llegan en el
   * mismo fotograma, y la etiqueta que se pintaba después del fin del
   * arrastre se quedaba en pantalla para siempre («1.1x» en la tablet).
   */
  _pintarIndicadorPendiente() {
    if (this._pendingModState === undefined) return;
    const estado = this._pendingModState;
    this._pendingModState = undefined;
    if (!this.dragging) return;
    if (!this.rootEl.isConnected) {
      this._apagarIndicador();
      return;
    }
    this._setModifierVisual(estado, this._pendingModFactor);
  }

  _attach() {
    const hasTouch = hasTouchCapability();
    // Badge se crea bajo demanda en el primer drag (no en construcción)
    // para evitar 150+ divs huérfanos en document.body
    
    // ─────────────────────────────────────────────────────────────────────
    // Prevenir menú contextual nativo del navegador pero permitir propagación
    // para que el contextMenuManager del panel reciba el evento.
    // ─────────────────────────────────────────────────────────────────────
    this.rootEl.addEventListener('contextmenu', (e) => {
      e.preventDefault();
      // NO stopPropagation: el evento debe burbujear al panel
    });
    
    // ─────────────────────────────────────────────────────────────────────
    // HOVER: mostrar tooltip al pasar el ratón (siempre registrado)
    // Solo actúa si el pointer NO es touch
    // ─────────────────────────────────────────────────────────────────────
    this.rootEl.addEventListener('pointerenter', (ev) => {
      // Ignorar eventos touch - se manejan con tap
      if (ev.pointerType === 'touch') return;
      this._showTooltip();
    });
    
    this.rootEl.addEventListener('pointerleave', (ev) => {
      // Ignorar eventos touch
      if (ev.pointerType === 'touch') return;
      if (!this.dragging) {
        this._hideTooltip();
      }
    });

    // El cierre de tooltip por viewport animation/zoom se gestiona via
    // tooltipManager (registerTooltipHideCallback en constructor), que ya
    // escucha synth:dismissTooltips. No añadir listener directo aquí.
    
    // ─────────────────────────────────────────────────────────────────────
    // TÁCTIL: tap para mostrar tooltip con auto-hide
    // Solo se registra si el dispositivo tiene capacidad táctil
    // ─────────────────────────────────────────────────────────────────────
    // El dedo no es de la perilla: es de la vista, o de un gesto
    let dedoAjeno = false;
    if (hasTouch) {
      // Detectar tap simple (sin drag)
      let tapStartTime = 0;
      let tapStartY = 0;
      let wasTap = false;
      
      this.rootEl.addEventListener('touchstart', (ev) => {
        tapStartTime = Date.now();
        tapStartY = ev.touches[0]?.clientY ?? 0;
        // Solo es tap si es un solo dedo (no parte de gesto de pan/zoom)
        wasTap = ev.touches.length === 1;
      }, { passive: true });
      
      this.rootEl.addEventListener('touchmove', (ev) => {
        // Si hay múltiples toques (gesto de pan/zoom), no es un tap
        if (ev.touches.length > 1) {
          wasTap = false;
          return;
        }
        // Si se movió más de 10px, no es un tap
        const currentY = ev.touches[0]?.clientY ?? 0;
        if (Math.abs(currentY - tapStartY) > 10) {
          wasTap = false;
        }
      }, { passive: true });
      
      this.rootEl.addEventListener('touchend', () => {
        const tapDuration = Date.now() - tapStartTime;
        // Si fue un tap corto (< 200ms), sin drag y sin gesto de navegación activo
        if (wasTap && tapDuration < 200 && !dedoAjeno && !this.dragging && !isNavGestureActive()) {
          // Mostrar tooltip con autoHide
          this._showTooltipWithAutoHide();
        }
        wasTap = false;
      }, { passive: true });
    }
    
    // ─────────────────────────────────────────────────────────────────────
    // DRAG (común para ambos)
    // ─────────────────────────────────────────────────────────────────────
    let lastPointerType = 'mouse';

    // El fin del arrastre, también si no llega a la perilla: si la perilla
    // sale del documento a medio arrastre (se cierra o guarda su PiP, se
    // rehace el panel), el navegador suelta la captura en el document y el
    // pointerup va a otro elemento. Se escucha en el document, en captura
    // (antes de que nadie lo pare), solo mientras dura el arrastre.
    let dedoArrastre = null;
    const alSoltarFuera = ev => {
      if (ev.pointerId === dedoArrastre) end(ev);
    };
    const TIPOS_FIN = ['pointerup', 'pointercancel', 'lostpointercapture'];
    const escucharFinFuera = (pointerId) => {
      dejarDeEscucharFuera();
      dedoArrastre = pointerId;
      for (const t of TIPOS_FIN) document.addEventListener(t, alSoltarFuera, true);
    };
    const dejarDeEscucharFuera = () => {
      if (dedoArrastre === null) return;
      dedoArrastre = null;
      for (const t of TIPOS_FIN) document.removeEventListener(t, alSoltarFuera, true);
    };
    
    this.rootEl.addEventListener('pointerdown', ev => {
      dedoAjeno = shouldBlockInteraction(ev);
      if (dedoAjeno) return;
      if (window._synthApp && window._synthApp.ensureAudio) {
        window._synthApp.ensureAudio();
      }
      
      // ─────────────────────────────────────────────────────────────────
      // SELECTOR: click-to-select por posición angular
      // En vez de arrastrar, el usuario clica en la posición deseada
      // del disco y el knob gira a la posición discreta más cercana.
      // ─────────────────────────────────────────────────────────────────
      if (this.steps > 1) {
        if (ev.button === 2) return;   // el botón derecho abre el menú, no gira
        const rect = this.rootEl.getBoundingClientRect();
        const cx = rect.left + rect.width / 2;
        const cy = rect.top + rect.height / 2;
        const dx = ev.clientX - cx;
        const dy = ev.clientY - cy;
        
        // Fuera del círculo, el rótulo que se toca; dentro, y sin rótulo, el ángulo
        const rotulo = Math.hypot(dx, dy) > rect.width / 2 ? rotuloTocado(ev) : null;
        const t = rotulo !== null ? Number(rotulo) / (this.steps - 1) : this._tDelAngulo(dx, dy);
        const rawValue = this.min + t * (this.max - this.min);
        const newValue = this._quantize(rawValue);
        
        if (newValue !== this.value) {
          this.value = newValue;
          this._updateVisual();
          this._anunciar();
          if (this.onChange) this.onChange(this.value);
          flashGlow(this.rootEl);
          document.dispatchEvent(new CustomEvent('synth:userInteraction'));
        }
        
        // Tooltip: mostrar o actualizar instantáneamente
        this._showTooltip();
        this._updateTooltip();
        if (ev.pointerType === 'touch') {
          this._showTooltipWithAutoHide();
        }
        lastPointerType = ev.pointerType;
        return; // No iniciar drag
      }
      
      this.dragging = true;
      this.startY = ev.clientY;
      this.lastY = ev.clientY;  // Inicializar lastY para cálculo incremental
      this.startX = ev.clientX;  // Guardar posición X inicial para precisión progresiva
      this.startValue = this.value;
      // Cachear rect al inicio del drag para evitar forced layout en pointermove
      this._cachedRect = this.rootEl.getBoundingClientRect();
      this.rootEl.setPointerCapture(ev.pointerId);
      escucharFinFuera(ev.pointerId);
      // Si no lo estaba ya: al tacto, desde que se enciende. Hasta que se apague (_hideTooltip)
      aSuCapa(this.rootEl);
      lastPointerType = ev.pointerType;
      
      // Mostrar tooltip durante drag
      if (ev.pointerType === 'touch') {
        // En táctil, retrasar tooltip para evitar flash durante gestos de pan/zoom
        // Si un segundo dedo llega (gesto), el timer se cancela
        if (this._touchTooltipTimer) clearTimeout(this._touchTooltipTimer);
        this._touchTooltipTimer = setTimeout(() => {
          this._touchTooltipTimer = null;
          if (this.dragging && !isNavGestureActive()) {
            this._showTooltip();
          }
        }, 80);
        // Limpiar el timer de autoHide durante drag
        if (this._tooltipAutoHideTimer) {
          clearTimeout(this._tooltipAutoHideTimer);
          this._tooltipAutoHideTimer = null;
        }
      } else {
        this._showTooltip();
      }
      // Resetear indicador de modificador al inicio del drag
      this._setModifierVisual('none');
      this._positionModifierBadge();
    });

    this.rootEl.addEventListener('pointermove', ev => {
      if (!this.dragging) return;
      if (shouldBlockInteraction(ev)) {
        // Gesto de navegación detectado durante drag táctil: cancelar drag
        this.dragging = false;
        dejarDeEscucharFuera();
        this._setModifierVisual('none');
        this._hideTooltip();
        try { this.rootEl.releasePointerCapture(ev.pointerId); } catch (_) { /* ignore */ }
        return;
      }
      
      // Delta incremental: solo el movimiento vertical desde el último frame
      const deltaY = this.lastY - ev.clientY;
      this.lastY = ev.clientY;
      
      // Desplazamiento horizontal desde el punto inicial (para factor de velocidad)
      const dx = ev.clientX - this.startX;
      
      // ─────────────────────────────────────────────────────────────────────
      // PRECISIÓN PROGRESIVA
      // El desplazamiento horizontal determina el factor de velocidad:
      //   - Derecha (+dx): más rápido (hasta 10x)
      //   - Izquierda (-dx): más lento/preciso (hasta 0.1x)
      //   - Centro (dx≈0): velocidad normal (1x)
      // 
      // Fórmula: factor = 10^(normalizedDx) donde normalizedDx ∈ [-1, 1]
      // Esto da: 0.1x ← 1x → 10x de forma progresiva y simétrica
      // ─────────────────────────────────────────────────────────────────────
      
      // Calcular factor base por desplazamiento horizontal
      const normalizedDx = Math.max(-1, Math.min(1, dx / this.maxPxForSpeedEffect));
      let speedFactor = Math.pow(10, normalizedDx);  // 0.1 a 10, pasando por 1
      
      // Los modificadores de teclado pueden forzar valores discretos (desktop)
      let modifierState = 'progressive';
      let effectiveSpeedFactor = speedFactor;
      
      if (ev.ctrlKey || ev.metaKey) {
        // Forzar 10x rápido con Ctrl/Cmd
        effectiveSpeedFactor = 10;
        modifierState = 'fast';
      } else if (ev.shiftKey) {
        // Forzar 0.1x lento con Shift
        effectiveSpeedFactor = 0.1;
        modifierState = 'slow';
      }
      
      // Aplazar actualización del badge al RAF (evita getBoundingClientRect sincrónico
      // en cada pointermove — Firefox no coalesciona como Chrome y dispara 100-125Hz)
      this._pendingModState = modifierState;
      this._pendingModFactor = effectiveSpeedFactor;
      
      // Calcular sensibilidad basada en el factor
      // factor > 1 = más rápido = más sensible
      // factor < 1 = más lento = menos sensible
      const baseSens = (this.max - this.min) / this.pixelsForFullRange;
      const sens = baseSens * effectiveSpeedFactor;
      
      // Se suma a lo que ya espera al fotograma, si lo hay: Firefox puede dar varios movimientos en uno, y
      // contando desde `value`, que no cambia hasta entonces, solo valdría el último
      const desde = this._pendingValue ?? this.value;
      let newValue = Math.min(this.max, Math.max(this.min, desde + deltaY * sens));
      
      // Cuantizar a posiciones discretas si es un selector
      if (this.steps > 1) {
        newValue = this._quantize(newValue);
      }
      
      // Solo actualizar si el valor realmente cambia
      if (newValue === desde) {
        // Aun sin cambio de valor, la posición horizontal puede haber cambiado:
        // programar RAF solo para el badge si hay uno pendiente
        if (this._pendingModState !== undefined && !this._rafId) {
          this._rafId = requestAnimationFrame(() => {
            this._rafId = null;
            this._pintarIndicadorPendiente();
          });
        }
        return;
      }
      
      // Programar actualización visual con RAF para fluidez
      this._pendingValue = newValue;
      if (!this._rafId) {
        this._rafId = requestAnimationFrame(() => {
          this._rafId = null;
          // Actualizar badge visual en el RAF (no en pointermove)
          this._pintarIndicadorPendiente();
          const pendiente = this._pendingValue;
          this._pendingValue = null;
          if (pendiente !== null && pendiente !== this.value) {
            this.value = pendiente;
            this._updateVisualFast();
            this._updateTooltip();
            seMueve(this.rootEl);
            if (this.onChange) this.onChange(this.value);
          }
        });
      }
    });

    const end = ev => {
      if (!this.dragging) return;
      this.dragging = false;
      dejarDeEscucharFuera();
      this._cachedRect = null;
      this._pendingModState = undefined;
      this._setModifierVisual('none');
      
      // Aplicar valor final si hay pendiente
      const pendiente = this._pendingValue;
      this._pendingValue = null;
      if (pendiente !== null && pendiente !== this.value) {
        this.value = pendiente;
        this._updateVisualFast();
        seMueve(this.rootEl);
        if (this.onChange) this.onChange(this.value);
      }
      
      this._anunciar();
      // Notificar interacción al soltar (no durante drag)
      document.dispatchEvent(new CustomEvent('synth:userInteraction'));
      
      try { this.rootEl.releasePointerCapture(ev.pointerId); } catch (error) {
        // ignore release errors
      }
      
      // En desktop ocultar inmediatamente, en táctil usar autoHide
      if (lastPointerType === 'touch') {
        // Reiniciar el timer de autoHide después del drag
        if (this._tooltipAutoHideTimer) {
          clearTimeout(this._tooltipAutoHideTimer);
        }
        this._tooltipAutoHideTimer = setTimeout(() => {
          this._hideTooltip();
        }, esperaDeApagado(this.rootEl, this.tooltipAutoHideDelay));
      } else {
        this._hideTooltip();
      }
    };

    this.rootEl.addEventListener('pointerup', end);
    this.rootEl.addEventListener('pointercancel', end);
    // Perder la captura también termina el arrastre (otro elemento la toma,
    // el navegador se lleva el gesto).
    this.rootEl.addEventListener('lostpointercapture', end);
  }

  /**
   * Selector: a qué parte de su arco (0-1) apunta un punto, desde el centro del mando.
   * @private
   */
  _tDelAngulo(dx, dy) {
    // Ángulo CSS: 0° = 12 en punto, sentido horario
    const clickAngle = ((Math.atan2(dx, -dy) * 180 / Math.PI) + 360) % 360;
    
    // Mapear al arco del selector [minAngle, maxAngle]
    const arcSpan = this.maxAngle - this.minAngle;
    const minAngleNorm = ((this.minAngle % 360) + 360) % 360;
    let relAngle = ((clickAngle - minAngleNorm) + 360) % 360;
    
    // Si fuera del arco, clampear al extremo más cercano
    if (relAngle > arcSpan) {
      const deadZone = 360 - arcSpan;
      relAngle = (relAngle - arcSpan) <= deadZone / 2 ? arcSpan : 0;
    }
    return relAngle / arcSpan;
  }

  /**
   * Actualización visual rápida (solo rotación y texto)
   * Sin disparar eventos, para uso durante drag
   */
  _updateVisualFast() {
    const t = (this.value - this.min) / (this.max - this.min);
    const angle = this.minAngle + t * (this.maxAngle - this.minAngle);
    this.innerEl.style.transform = `rotate(${angle}deg)`;
    if (this.valueEl) {
      const formatted = this._formatScaleValue();
      if (formatted !== this._lastFormattedValue) {
        this.valueEl.textContent = formatted;
        this._lastFormattedValue = formatted;
      }
    }
    // Reposicionar badge si está visible para seguir el knob
    if (this.modBadge && this.modBadge.classList.contains('is-active')) {
      this._positionModifierBadge();
    }
  }

  _updateVisual() {
    this._updateVisualFast();
  }

  /** Lo que dice el rótulo, si está a la vista, puesto al día en el próximo fotograma. */
  _pedirRotulo() {
    if (!this.encendida || this._rotuloPedido) return;
    this._rotuloPedido = requestAnimationFrame(() => {
      this._rotuloPedido = null;
      this._updateTooltip();
    });
  }

  /**
   * @param {number} value
   * @param {{ avisar?: boolean }} [opciones] - avisar: false si el cambio no es
   *   un gesto de aquí (lo movió otro aparato de la sala): ni destello ni
   *   synth:userInteraction, que lo apuntaría en el historial de deshacer.
   */
  setValue(value, { avisar = true } = {}) {
    let newValue = Math.min(this.max, Math.max(this.min, value));
    if (this.steps > 1) {
      newValue = this._quantize(newValue);
    }
    if (newValue === this.value) return;
    
    this.value = newValue;
    if (!this.dragging) seMueveSolo(this.rootEl);
    this._updateVisual();
    this._anunciar();
    if (this.onChange) this.onChange(this.value);
    pedirDibujo();
    pedirCables();
    if (!avisar) {
      this._updateTooltip();
      return;
    }
    // Con el rótulo a la vista, lo que diga ha de ser verdad también si lo gira MIDI u otro aparato
    this._pedirRotulo();
    // Flash de glow para cambios programáticos (patch, OSC, reset)
    if (!this.dragging) {
      flashGlow(this.rootEl);
      document.dispatchEvent(new CustomEvent('synth:userInteraction'));
    }
  }

  /** Lleva un valor al sonido sin moverse: lo que se entrega antes de su hora (utils/aSuHora.js). */
  sonar(value) {
    const valor = Math.min(this.max, Math.max(this.min, value));
    this.onChange?.(this.steps > 1 ? this._quantize(valor) : valor);
  }

  getValue() {
    return this.value;
  }

  /**
   * Reinicia el knob a su valor inicial.
   */
  resetToDefault() {
    this.setValue(this.initialValue);
  }

  /**
   * Cuantiza un valor a la posición discreta más cercana.
   * @param {number} value - Valor continuo
   * @returns {number} Valor discreto
   */
  _quantize(value) {
    const t = (value - this.min) / (this.max - this.min);
    const step = Math.round(t * (this.steps - 1));
    return this.min + step * (this.max - this.min) / (this.steps - 1);
  }
}
