/**
 * Tests para la clase Knob
 * 
 * Verifica el comportamiento de los knobs: conversión de valores,
 * escala de display estilo Synthi 100, y formateo.
 */
import { describe, it, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { JSDOM } from 'jsdom';

// Configurar entorno DOM
const dom = new JSDOM('<!DOCTYPE html><html><body></body></html>');
global.window = dom.window;
global.document = dom.window.document;
global.CustomEvent = dom.window.CustomEvent;
global.requestAnimationFrame = (cb) => setTimeout(cb, 0);
global.cancelAnimationFrame = (id) => clearTimeout(id);

// Mock para shouldBlockInteraction
const mockInput = {
  shouldBlockInteraction: () => false
};

// Importar después de configurar el entorno
const { Knob } = await import('../../src/assets/js/ui/knob.js');

describe('Knob - Conversión de escala', () => {
  let container, knobEl, innerEl;

  beforeEach(() => {
    container = document.createElement('div');
    knobEl = document.createElement('div');
    knobEl.className = 'knob';
    innerEl = document.createElement('div');
    innerEl.className = 'knob-inner';
    knobEl.appendChild(innerEl);
    container.appendChild(knobEl);
    document.body.appendChild(container);
  });

  afterEach(() => {
    document.body.removeChild(container);
  });

  it('escala unipolar 0-10 por defecto', () => {
    const knob = new Knob(knobEl, {
      min: 0,
      max: 1,
      initial: 0.5
    });
    
    // Valor interno 0.5 → escala 5.0
    const scaleValue = knob._getScaleValue();
    assert.strictEqual(scaleValue, 5.0);
  });

  it('escala bipolar -5 a +5', () => {
    const knob = new Knob(knobEl, {
      min: 0,
      max: 1,
      initial: 0.5,
      scaleMin: -5,
      scaleMax: 5
    });
    
    // Valor interno 0.5 → escala 0.0 (centro)
    assert.strictEqual(knob._getScaleValue(), 0.0);
    
    // Valor interno 0 → escala -5
    knob.value = 0;
    assert.strictEqual(knob._getScaleValue(), -5.0);
    
    // Valor interno 1 → escala +5
    knob.value = 1;
    assert.strictEqual(knob._getScaleValue(), 5.0);
  });

  it('escala con rango interno diferente', () => {
    const knob = new Knob(knobEl, {
      min: -1,
      max: 1,
      initial: 0,
      scaleMin: -5,
      scaleMax: 5
    });
    
    // Valor interno 0 → escala 0 (centro)
    assert.strictEqual(knob._getScaleValue(), 0.0);
    
    // Valor interno -1 → escala -5
    knob.value = -1;
    assert.strictEqual(knob._getScaleValue(), -5.0);
    
    // Valor interno 1 → escala +5
    knob.value = 1;
    assert.strictEqual(knob._getScaleValue(), 5.0);
  });

  it('formateo con decimales configurables', () => {
    const knob = new Knob(knobEl, {
      min: 0,
      max: 1,
      initial: 0.333,
      scaleMin: 0,
      scaleMax: 10,
      scaleDecimals: 2
    });
    
    // 0.333 → 3.33 (2 decimales)
    assert.strictEqual(knob._formatScaleValue(), '3.33');
  });

  it('formateo sin decimales', () => {
    const knob = new Knob(knobEl, {
      min: 0,
      max: 1,
      initial: 0.7,
      scaleMin: 0,
      scaleMax: 10,
      scaleDecimals: 0
    });
    
    // 0.7 → 7 (sin decimales)
    assert.strictEqual(knob._formatScaleValue(), '7');
  });
});

describe('Knob - Elemento de valor', () => {
  let container, knobEl, innerEl, valueEl;

  beforeEach(() => {
    container = document.createElement('div');
    knobEl = document.createElement('div');
    knobEl.className = 'knob';
    innerEl = document.createElement('div');
    innerEl.className = 'knob-inner';
    knobEl.appendChild(innerEl);
    
    valueEl = document.createElement('div');
    valueEl.className = 'knob-value';
    
    container.appendChild(knobEl);
    container.appendChild(valueEl);
    document.body.appendChild(container);
  });

  afterEach(() => {
    document.body.removeChild(container);
  });

  it('actualiza el elemento de valor con la escala', () => {
    const knob = new Knob(knobEl, {
      min: 0,
      max: 1,
      initial: 0.8,
      scaleMin: 0,
      scaleMax: 10,
      scaleDecimals: 1,
      valueElement: valueEl
    });
    
    // El valor inicial debe mostrarse
    assert.strictEqual(valueEl.textContent, '8.0');
    
    // Cambiar valor
    knob.setValue(0.3);
    assert.strictEqual(valueEl.textContent, '3.0');
  });

  it('muestra valores bipolares correctamente', () => {
    const knob = new Knob(knobEl, {
      min: 0,
      max: 1,
      initial: 0.2,
      scaleMin: -5,
      scaleMax: 5,
      scaleDecimals: 1,
      valueElement: valueEl
    });
    
    // 0.2 → -3.0
    assert.strictEqual(valueEl.textContent, '-3.0');
    
    knob.setValue(0.9);
    // 0.9 → 4.0
    assert.strictEqual(valueEl.textContent, '4.0');
  });
});

describe('Knob - Comportamiento básico', () => {
  let container, knobEl, innerEl;

  beforeEach(() => {
    container = document.createElement('div');
    knobEl = document.createElement('div');
    knobEl.className = 'knob';
    innerEl = document.createElement('div');
    innerEl.className = 'knob-inner';
    knobEl.appendChild(innerEl);
    container.appendChild(knobEl);
    document.body.appendChild(container);
  });

  afterEach(() => {
    document.body.removeChild(container);
  });

  it('respeta valores min/max', () => {
    const knob = new Knob(knobEl, {
      min: 0,
      max: 1,
      initial: 0.5
    });
    
    // Intentar establecer valor fuera de rango
    knob.setValue(1.5);
    assert.strictEqual(knob.getValue(), 1.0);
    
    knob.setValue(-0.5);
    assert.strictEqual(knob.getValue(), 0.0);
  });

  it('llama al callback onChange', () => {
    let callbackValue = null;
    
    const knob = new Knob(knobEl, {
      min: 0,
      max: 1,
      initial: 0.5,
      onChange: (value) => {
        callbackValue = value;
      }
    });
    
    knob.setValue(0.7);
    assert.strictEqual(callbackValue, 0.7);
  });

  it('el valor inicial se establece correctamente', () => {
    const knob = new Knob(knobEl, {
      min: 0,
      max: 100,
      initial: 42
    });
    
    assert.strictEqual(knob.getValue(), 42);
  });
});

describe('Knob - Casos especiales del Synthi 100', () => {
  let container, knobEl, innerEl;

  beforeEach(() => {
    container = document.createElement('div');
    knobEl = document.createElement('div');
    knobEl.className = 'knob';
    innerEl = document.createElement('div');
    innerEl.className = 'knob-inner';
    knobEl.appendChild(innerEl);
    container.appendChild(knobEl);
    document.body.appendChild(container);
  });

  afterEach(() => {
    document.body.removeChild(container);
  });

  it('oscilador pulse level: 0-10', () => {
    const knob = new Knob(knobEl, {
      min: 0,
      max: 1,
      initial: 0,
      scaleMin: 0,
      scaleMax: 10
    });
    
    assert.strictEqual(knob._getScaleValue(), 0);
    knob.setValue(1);
    assert.strictEqual(knob._getScaleValue(), 10);
  });

  it('oscilador shape: -5 a +5 (bipolar)', () => {
    const knob = new Knob(knobEl, {
      min: 0,
      max: 1,
      initial: 0.5,
      scaleMin: -5,
      scaleMax: 5
    });
    
    // Centro (0.5) debe mostrar 0
    assert.strictEqual(knob._getScaleValue(), 0);
    
    // Mínimo debe mostrar -5
    knob.setValue(0);
    assert.strictEqual(knob._getScaleValue(), -5);
    
    // Máximo debe mostrar +5
    knob.setValue(1);
    assert.strictEqual(knob._getScaleValue(), 5);
  });

  it('output channel filter: -5 a +5', () => {
    const knob = new Knob(knobEl, {
      min: -1,
      max: 1,
      initial: 0,
      scaleMin: -5,
      scaleMax: 5
    });
    
    // Centro en 0
    assert.strictEqual(knob._getScaleValue(), 0);
    
    // Full lowpass
    knob.setValue(-1);
    assert.strictEqual(knob._getScaleValue(), -5);
    
    // Full highpass
    knob.setValue(1);
    assert.strictEqual(knob._getScaleValue(), 5);
  });
});

// ═══════════════════════════════════════════════════════════════════════════
// TESTS: Tooltips con info extra (getTooltipInfo callback)
// ═══════════════════════════════════════════════════════════════════════════

describe('Knob - Tooltip content con getTooltipInfo', () => {
  let container, knobEl, innerEl;

  beforeEach(() => {
    container = document.createElement('div');
    knobEl = document.createElement('div');
    knobEl.className = 'knob';
    innerEl = document.createElement('div');
    innerEl.className = 'knob-inner';
    knobEl.appendChild(innerEl);
    container.appendChild(knobEl);
    document.body.appendChild(container);
  });

  afterEach(() => {
    document.body.removeChild(container);
  });

  it('genera contenido básico sin getTooltipInfo', () => {
    const knob = new Knob(knobEl, {
      min: 0,
      max: 1,
      initial: 0.5,
      scaleMin: 0,
      scaleMax: 10,
      scaleDecimals: 1
    });
    
    const content = knob._generateTooltipContent();
    assert.strictEqual(content, '5.0');
  });

  it('incluye info extra cuando getTooltipInfo retorna string', () => {
    const knob = new Knob(knobEl, {
      min: 0,
      max: 1,
      initial: 0.5,
      scaleMin: 0,
      scaleMax: 10,
      scaleDecimals: 1,
      getTooltipInfo: (value, scaleValue) => `${(scaleValue * 100).toFixed(0)} Hz`
    });
    
    const content = knob._generateTooltipContent();
    assert.ok(content.includes('5.0'), 'Debe incluir valor de escala');
    assert.ok(content.includes('500 Hz'), 'Debe incluir info extra');
    assert.ok(content.includes('knob-tooltip__main'), 'Usa clase main');
    assert.ok(content.includes('knob-tooltip__info'), 'Usa clase info');
  });

  it('no incluye info extra cuando getTooltipInfo retorna null', () => {
    const knob = new Knob(knobEl, {
      min: 0,
      max: 1,
      initial: 0.5,
      scaleMin: 0,
      scaleMax: 10,
      scaleDecimals: 1,
      getTooltipInfo: () => null
    });
    
    const content = knob._generateTooltipContent();
    assert.strictEqual(content, '5.0');
    assert.ok(!content.includes('knob-tooltip__info'));
  });

  it('no incluye info extra cuando getTooltipInfo retorna string vacío', () => {
    const knob = new Knob(knobEl, {
      min: 0,
      max: 1,
      initial: 0.5,
      scaleMin: 0,
      scaleMax: 10,
      scaleDecimals: 1,
      getTooltipInfo: () => ''
    });
    
    const content = knob._generateTooltipContent();
    assert.strictEqual(content, '5.0');
  });

  it('getTooltipInfo recibe value y scaleValue correctos', () => {
    let receivedValue, receivedScaleValue;
    
    const knob = new Knob(knobEl, {
      min: 0,
      max: 1,
      initial: 0.3,
      scaleMin: -5,
      scaleMax: 5,
      scaleDecimals: 1,
      getTooltipInfo: (value, scaleValue) => {
        receivedValue = value;
        receivedScaleValue = scaleValue;
        return 'test';
      }
    });
    
    knob._generateTooltipContent();
    
    assert.strictEqual(receivedValue, 0.3);
    // 0.3 en rango [0,1] → escala [-5,5] → -5 + 0.3*10 = -2
    assert.strictEqual(receivedScaleValue, -2);
  });
});

// ═══════════════════════════════════════════════════════════════════════════
// TESTS: Indicador de modificadores (Ctrl/Shift) - Badge visual
// ═══════════════════════════════════════════════════════════════════════════

describe('Knob - Indicador de modificadores (badge)', () => {
  let container, knobEl, innerEl;

  beforeEach(() => {
    container = document.createElement('div');
    knobEl = document.createElement('div');
    knobEl.className = 'knob';
    innerEl = document.createElement('div');
    innerEl.className = 'knob-inner';
    knobEl.appendChild(innerEl);
    container.appendChild(knobEl);
    document.body.appendChild(container);
  });

  afterEach(() => {
    // Limpiar badges del body
    document.querySelectorAll('.knob-mod-badge').forEach(el => el.remove());
    document.body.removeChild(container);
  });

  it('inicializa modifierState en "none"', () => {
    const knob = new Knob(knobEl, {
      min: 0,
      max: 1,
      initial: 0.5
    });
    
    assert.strictEqual(knob.modifierState, 'none');
  });

  it('crea modBadge element bajo demanda (no en constructor)', () => {
    const knob = new Knob(knobEl, {
      min: 0,
      max: 1,
      initial: 0.5
    });
    
    // Badge no existe aún (lazy)
    assert.ok(!knob.modBadge, 'modBadge no debería existir al construir');
    
    // Se crea al primer uso de _setModifierVisual
    knob._setModifierVisual('fast');
    assert.ok(knob.modBadge, 'modBadge debería existir tras _setModifierVisual');
    assert.ok(knob.modBadge.classList.contains('knob-mod-badge'), 'Tiene clase correcta');
  });

  it('_setModifierVisual("fast") muestra "10x" con clase is-fast', () => {
    const knob = new Knob(knobEl, {
      min: 0,
      max: 1,
      initial: 0.5
    });
    
    knob._setModifierVisual('fast');
    
    assert.strictEqual(knob.modifierState, 'fast');
    assert.strictEqual(knob.modBadge.textContent, '10x');
    assert.ok(knob.modBadge.classList.contains('is-fast'));
    assert.ok(knob.modBadge.classList.contains('is-active'));
  });

  it('_setModifierVisual("slow") muestra "0.1x" con clase is-slow', () => {
    const knob = new Knob(knobEl, {
      min: 0,
      max: 1,
      initial: 0.5
    });
    
    knob._setModifierVisual('slow');
    
    assert.strictEqual(knob.modifierState, 'slow');
    assert.strictEqual(knob.modBadge.textContent, '0.1x');
    assert.ok(knob.modBadge.classList.contains('is-slow'));
    assert.ok(knob.modBadge.classList.contains('is-active'));
  });

  it('transición fast → none muestra "1x" temporalmente', () => {
    const knob = new Knob(knobEl, {
      min: 0,
      max: 1,
      initial: 0.5
    });
    
    knob._setModifierVisual('fast');
    knob._setModifierVisual('none');
    
    assert.strictEqual(knob.modifierState, 'none');
    assert.strictEqual(knob.modBadge.textContent, '1x');
    // Debería tener is-active por el timer
    assert.ok(knob.modBadge.classList.contains('is-active'));
    // No debería tener clases de color
    assert.ok(!knob.modBadge.classList.contains('is-fast'));
    assert.ok(!knob.modBadge.classList.contains('is-slow'));
  });

  it('transición slow → none muestra "1x" temporalmente', () => {
    const knob = new Knob(knobEl, {
      min: 0,
      max: 1,
      initial: 0.5
    });
    
    knob._setModifierVisual('slow');
    knob._setModifierVisual('none');
    
    assert.strictEqual(knob.modBadge.textContent, '1x');
  });

  it('transición none → none no activa el badge', () => {
    const knob = new Knob(knobEl, {
      min: 0,
      max: 1,
      initial: 0.5
    });
    
    // El estado inicial es none, así que esto no debería activar el badge
    knob._setModifierVisual('none');
    
    assert.ok(!knob.modBadge.classList.contains('is-active'));
  });
});

// ═══════════════════════════════════════════════════════════════════════════
// TESTS: la etiqueta de velocidad se apaga al terminar el arrastre, termine
// como termine (tablet, 13-dic-2026: «1.1x» fija en pantalla para siempre)
// ═══════════════════════════════════════════════════════════════════════════

describe('Knob - La etiqueta de velocidad no se queda encendida', () => {
  let container, knobEl;
  const fotograma = () => new Promise((r) => setTimeout(r, 5));

  /** Evento de puntero de un dedo (jsdom no trae PointerEvent). */
  const puntero = (tipo, x, y, extra = {}) => {
    const ev = new window.MouseEvent(tipo, { bubbles: true, cancelable: true, clientX: x, clientY: y, buttons: tipo === 'pointerup' ? 0 : 1 });
    Object.defineProperty(ev, 'pointerId', { value: extra.pointerId ?? 7 });
    Object.defineProperty(ev, 'pointerType', { value: 'touch' });
    return ev;
  };

  /** Perilla con el dedo puesto y arrastrada un poco a la derecha (1.1x), ya pintada. */
  async function arrastrada() {
    const knob = new Knob(knobEl, { min: 0, max: 1, initial: 0.5 });
    knobEl.setPointerCapture = () => {};
    knobEl.releasePointerCapture = () => {};
    knobEl.dispatchEvent(puntero('pointerdown', 100, 100));
    knobEl.dispatchEvent(puntero('pointermove', 108, 80));
    await fotograma();
    assert.equal(knob.modBadge.textContent, '1.1x');
    assert.ok(knob.modBadge.classList.contains('is-active'));
    return knob;
  }
  const encendida = (knob) => knob.modBadge.classList.contains('is-active');

  beforeEach(() => {
    container = document.createElement('div');
    knobEl = document.createElement('div');
    knobEl.className = 'knob';
    knobEl.appendChild(document.createElement('div')).className = 'knob-inner';
    container.appendChild(knobEl);
    document.body.appendChild(container);
  });

  afterEach(() => {
    document.querySelectorAll('.knob-mod-badge').forEach(el => el.remove());
    container.remove();
  });

  it('el último movimiento y el soltar en el mismo fotograma: se apaga', async () => {
    const knob = await arrastrada();
    knobEl.dispatchEvent(puntero('pointermove', 110, 70));
    knobEl.dispatchEvent(puntero('pointerup', 110, 70));
    await fotograma();
    assert.equal(knob.modifierState, 'none');
    assert.equal(knob.modBadge.textContent, '1x', 'el «1x» de salida, no la velocidad');
    knob.modBadgeNeutralDuration = 0;
    knob._setModifierVisual('progressive', 1.5);
    knob._setModifierVisual('none');
    await fotograma();
    assert.equal(encendida(knob), false);
  });

  it('perder la captura del puntero termina el arrastre', async () => {
    const knob = await arrastrada();
    knobEl.dispatchEvent(puntero('lostpointercapture', 108, 80));
    assert.equal(knob.dragging, false);
    assert.equal(knob.modifierState, 'none');
  });

  it('el pointerup fuera de la perilla también la apaga', async () => {
    const knob = await arrastrada();
    document.body.dispatchEvent(puntero('pointerup', 300, 300));
    assert.equal(knob.dragging, false);
    assert.equal(knob.modifierState, 'none');
  });

  it('un pointerup de otro dedo no termina el arrastre', async () => {
    const knob = await arrastrada();
    document.body.dispatchEvent(puntero('pointerup', 300, 300, { pointerId: 99 }));
    assert.equal(knob.dragging, true);
  });

  it('si la perilla sale del documento a medio arrastre, la etiqueta se apaga ya', async () => {
    const knob = await arrastrada();
    knobEl.dispatchEvent(puntero('pointermove', 112, 60));
    container.remove();                 // se cierra su PiP
    await fotograma();                  // el fotograma pendiente no la enciende
    assert.equal(encendida(knob), false);
    document.dispatchEvent(puntero('lostpointercapture', 0, 0));  // el navegador suelta la captura en document
    assert.equal(knob.dragging, false);
    assert.equal(encendida(knob), false, 'sin «1x» de salida suelto en la pantalla');
    document.body.appendChild(container);  // para el afterEach
  });

  it('terminado el arrastre, deja de escuchar en el document', async () => {
    const knob = await arrastrada();
    knobEl.dispatchEvent(puntero('pointerup', 108, 80));
    knob.dragging = true;               // si siguiera escuchando, este pointerup la terminaría
    document.body.dispatchEvent(puntero('pointerup', 0, 0));
    assert.equal(knob.dragging, true);
  });
});

// ═══════════════════════════════════════════════════════════════════════════
// TESTS: Auto-hide de tooltip táctil
// ═══════════════════════════════════════════════════════════════════════════

describe('Knob - Tooltip auto-hide', () => {
  let container, knobEl, innerEl;

  beforeEach(() => {
    container = document.createElement('div');
    knobEl = document.createElement('div');
    knobEl.className = 'knob';
    innerEl = document.createElement('div');
    innerEl.className = 'knob-inner';
    knobEl.appendChild(innerEl);
    container.appendChild(knobEl);
    document.body.appendChild(container);
  });

  afterEach(() => {
    // Limpiar tooltips y badges
    document.querySelectorAll('.knob-tooltip, .knob-mod-badge').forEach(el => el.remove());
    document.body.removeChild(container);
  });

  it('tooltipAutoHideDelay tiene valor por defecto de 3000ms', () => {
    const knob = new Knob(knobEl, {
      min: 0,
      max: 1,
      initial: 0.5
    });
    
    assert.strictEqual(knob.tooltipAutoHideDelay, 3000);
  });

  it('tooltipAutoHideDelay es configurable', () => {
    const knob = new Knob(knobEl, {
      min: 0,
      max: 1,
      initial: 0.5,
      tooltipAutoHideDelay: 5000
    });
    
    assert.strictEqual(knob.tooltipAutoHideDelay, 5000);
  });

  it('_showTooltip crea elemento tooltip', () => {
    const knob = new Knob(knobEl, {
      min: 0,
      max: 1,
      initial: 0.5
    });
    
    knob._showTooltip();
    
    assert.ok(knob.tooltip, 'tooltip debería existir');
    assert.ok(knob.tooltip.classList.contains('knob-tooltip'));
  });

  it('_hideTooltip elimina el tooltip', (t, done) => {
    const knob = new Knob(knobEl, {
      min: 0,
      max: 1,
      initial: 0.5
    });
    
    knob._showTooltip();
    assert.ok(knob.tooltip);
    
    knob._hideTooltip();
    
    // El tooltip se elimina después de la transición (150ms)
    setTimeout(() => {
      assert.strictEqual(knob.tooltip, null);
      done();
    }, 200);
  });

  it('_showTooltip no crea duplicados', () => {
    const knob = new Knob(knobEl, {
      min: 0,
      max: 1,
      initial: 0.5
    });
    
    knob._showTooltip();
    const firstTooltip = knob.tooltip;
    
    knob._showTooltip(); // Segunda llamada
    
    assert.strictEqual(knob.tooltip, firstTooltip, 'No debería crear nuevo tooltip');
  });

  it('_updateTooltip actualiza contenido', () => {
    const knob = new Knob(knobEl, {
      min: 0,
      max: 1,
      initial: 0.5,
      scaleMin: 0,
      scaleMax: 10,
      scaleDecimals: 1
    });
    
    knob._showTooltip();
    assert.ok(knob.tooltip.innerHTML.includes('5.0'));
    
    knob.value = 0.8;
    knob._updateTooltip();
    
    assert.ok(knob.tooltip.innerHTML.includes('8.0'));
  });
});
