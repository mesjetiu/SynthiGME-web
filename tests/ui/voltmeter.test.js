/**
 * Tests para Voltmeter — Medidor analógico de aguja para Output Channels
 * 
 * Verifica:
 * - Constructor y valores por defecto
 * - Creación de DOM (SVG, escalas, aguja, toggle)
 * - Modos de operación (Signal/Control)
 * - Conexión/desconexión (no-op / reset)
 * - Recepción de datos de metering vía updateMeter()
 * - Balística de la aguja (smoothing)
 * - Equivalencias de unidades reales (Vp-p, dBm, V)
 * - Tooltips con información técnica
 * - Serialización/deserialización del modo
 * - Limpieza de recursos (dispose)
 * 
 * @module tests/ui/voltmeter.test
 */

import { describe, it, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { JSDOM } from 'jsdom';
import { createMockAudioContext } from '../mocks/audioContext.mock.js';
import '../mocks/localStorage.mock.js';

// ── Configurar JSDOM antes de importar el componente ───────────────────────
const dom = new JSDOM('<!DOCTYPE html><html><body></body></html>');
global.window = dom.window;
global.document = dom.window.document;
global.CustomEvent = dom.window.CustomEvent;
global.requestAnimationFrame = (cb) => setTimeout(cb, 0);
global.cancelAnimationFrame = (id) => clearTimeout(id);
global.SVGElement = dom.window.SVGElement || class SVGElement {};

const { Voltmeter } = await import('../../src/assets/js/ui/voltmeter.js');

// ── Helpers ────────────────────────────────────────────────────────────────

/**
 * Crea un mock de nodo fuente de audio con context que soporta createAnalyser.
 * Simula el postVcaNode del engine.
 */
function createMockSourceNode() {
  const mockCtx = createMockAudioContext();
  return {
    context: mockCtx,
    connect(dest) { return dest; },
    disconnect() {}
  };
}

/**
 * Crea un Voltmeter con opciones mínimas para testing.
 */
function createTestVoltmeter(options = {}) {
  return new Voltmeter({
    id: options.id || 'test-voltmeter',
    channelIndex: options.channelIndex ?? 0,
    onChange: options.onChange || null
  });
}

// ═══════════════════════════════════════════════════════════════════════════
// TESTS
// ═══════════════════════════════════════════════════════════════════════════

describe('Voltmeter - Constructor y valores por defecto', () => {

  it('estado inicial del modo es "signal"', () => {
    const vm = createTestVoltmeter();
    assert.strictEqual(vm._mode, 'signal');
  });

  it('channelIndex se asigna correctamente', () => {
    const vm = createTestVoltmeter({ channelIndex: 5 });
    assert.strictEqual(vm.channelIndex, 5);
  });

  it('channelIndex por defecto es 0', () => {
    const vm = new Voltmeter({});
    assert.strictEqual(vm.channelIndex, 0);
  });

  it('id se asigna desde opciones', () => {
    const vm = createTestVoltmeter({ id: 'voltmeter7' });
    assert.strictEqual(vm.id, 'voltmeter7');
  });

  it('genera id automático si no se proporciona', () => {
    const vm = new Voltmeter({});
    assert.ok(vm.id.startsWith('voltmeter-'));
  });

  it('valor suavizado inicial es 0', () => {
    const vm = createTestVoltmeter();
    assert.strictEqual(vm._smoothedValue, 0);
  });

  it('no tiene propiedades de audio legacy', () => {
    const vm = createTestVoltmeter();
    assert.strictEqual(vm._analyser, undefined);
    assert.strictEqual(vm._timeDomainData, undefined);
    assert.strictEqual(vm._intervalId, undefined);
  });

  it('no tiene elemento DOM antes de createElement', () => {
    const vm = createTestVoltmeter();
    assert.strictEqual(vm.element, null);
  });

  it('callback onChange se almacena', () => {
    const fn = () => {};
    const vm = createTestVoltmeter({ onChange: fn });
    assert.strictEqual(vm.onChange, fn);
  });
});

describe('Voltmeter - createElement()', () => {

  let vm;

  beforeEach(() => {
    document.body.innerHTML = '';
    vm = createTestVoltmeter();
  });

  it('retorna un elemento DOM', () => {
    const el = vm.createElement();
    assert.ok(el instanceof dom.window.HTMLElement);
  });

  it('elemento tiene clase "voltmeter"', () => {
    const el = vm.createElement();
    assert.ok(el.classList.contains('voltmeter'));
  });

  it('elemento tiene el id correcto', () => {
    const el = vm.createElement();
    assert.strictEqual(el.id, 'test-voltmeter');
  });

  it('almacena referencia al elemento', () => {
    const el = vm.createElement();
    assert.strictEqual(vm.element, el);
  });

  it('contiene un SVG del dial', () => {
    const el = vm.createElement();
    const svg = el.querySelector('svg');
    assert.ok(svg, 'debe contener un elemento SVG');
  });

  it('SVG tiene la clase voltmeter__dial', () => {
    const el = vm.createElement();
    const svg = el.querySelector('svg');
    assert.ok(svg.classList.contains('voltmeter__dial'));
  });

  it('contiene la aguja (needle)', () => {
    const el = vm.createElement();
    const needle = el.querySelector('.voltmeter__needle');
    assert.ok(needle, 'debe contener el elemento de aguja');
  });

  it('la aguja parte del punto de pivote (38, 44.75), medido sobre la foto', () => {
    const el = vm.createElement();
    const needle = el.querySelector('.voltmeter__needle');
    assert.strictEqual(needle.getAttribute('x1'), '38');
    assert.strictEqual(needle.getAttribute('y1'), '44.75');
  });

  it('pivote visual oculto por defecto (blueprint)', () => {
    const el = vm.createElement();
    const svg = el.querySelector('svg');
    const circles = svg.querySelectorAll('circle');
    assert.strictEqual(circles.length, 0, 'pivote oculto por blueprint');
  });

  it('contiene escala Signal (AC)', () => {
    const el = vm.createElement();
    const scaleSignal = el.querySelector('.voltmeter__scale-signal');
    assert.ok(scaleSignal, 'debe contener grupo de escala Signal');
  });

  it('contiene escala Control (DC)', () => {
    const el = vm.createElement();
    const scaleControl = el.querySelector('.voltmeter__scale-control');
    assert.ok(scaleControl, 'debe contener grupo de escala Control');
  });

  it('escalas ocultas por defecto (blueprint visible=false)', () => {
    const el = vm.createElement();
    const scaleSignal = el.querySelector('.voltmeter__scale-signal');
    const scaleControl = el.querySelector('.voltmeter__scale-control');
    assert.strictEqual(scaleSignal.style.display, 'none');
    assert.strictEqual(scaleControl.style.display, 'none');
  });

  it('contiene un toggle switch', () => {
    const el = vm.createElement();
    const toggle = el.querySelector('.synth-toggle');
    assert.ok(toggle, 'debe contener un Toggle Switch');
  });

  it('toggle sin labels visibles (serigrafiados en panel)', () => {
    const el = vm.createElement();
    const labels = el.querySelectorAll('.synth-toggle__label');
    for (const label of labels) {
      assert.strictEqual(label.textContent.trim(), '', 'label debe ser invisible (espacio)');
    }
  });

  it('aguja color negro (blueprint)', () => {
    const el = vm.createElement();
    const needle = el.querySelector('.voltmeter__needle');
    assert.strictEqual(needle.getAttribute('stroke'), '#000000');
  });
});

describe('Voltmeter - Escala AC (Signal Levels)', () => {

  it('grupo de escala Signal existe pero sin contenido (blueprint visible=false)', () => {
    const vm = createTestVoltmeter();
    const el = vm.createElement();
    const scaleGroup = el.querySelector('.voltmeter__scale-signal');
    assert.ok(scaleGroup, 'grupo de escala Signal debe existir');
    const texts = scaleGroup.querySelectorAll('text');
    assert.strictEqual(texts.length, 0, 'sin textos cuando blueprint.scaleAC.visible=false');
  });
});

describe('Voltmeter - Escala DC (Control Voltages)', () => {

  it('grupo de escala Control existe pero sin contenido (blueprint visible=false)', () => {
    const vm = createTestVoltmeter();
    const el = vm.createElement();
    const scaleGroup = el.querySelector('.voltmeter__scale-control');
    assert.ok(scaleGroup, 'grupo de escala Control debe existir');
    const texts = scaleGroup.querySelectorAll('text');
    assert.strictEqual(texts.length, 0, 'sin textos cuando blueprint.scaleDC.visible=false');
  });
});

describe('Voltmeter - Cambio de modo (Toggle)', () => {

  let vm;

  beforeEach(() => {
    document.body.innerHTML = '';
    vm = createTestVoltmeter();
    vm.createElement();
  });

  it('al cambiar toggle a "a" (arriba), modo pasa a "control" (CV)', () => {
    vm._toggle.toggle(); // b → a
    assert.strictEqual(vm._mode, 'control');
  });

  it('al cambiar toggle a "b" (abajo), modo vuelve a "signal"', () => {
    vm._toggle.toggle(); // b → a
    vm._toggle.toggle(); // a → b
    assert.strictEqual(vm._mode, 'signal');
  });

  it('en modo control, ambas escalas ocultas (blueprint visible=false)', () => {
    vm._toggle.toggle(); // → control
    assert.strictEqual(vm._scaleSignal.style.display, 'none');
    assert.strictEqual(vm._scaleControl.style.display, 'none');
  });

  it('reset smoothedValue al cambiar de modo', () => {
    vm._smoothedValue = 0.75;
    vm._toggle.toggle();
    assert.strictEqual(vm._smoothedValue, 0);
  });

  it('llama a onChange callback con el nuevo modo', () => {
    let receivedMode = null;
    const vm2 = new Voltmeter({
      id: 'test-cb',
      onChange: (mode) => { receivedMode = mode; }
    });
    vm2.createElement();
    vm2._toggle.toggle(); // b→a = control
    assert.strictEqual(receivedMode, 'control');
  });
});

describe('Voltmeter - connect()', () => {

  let vm;

  beforeEach(() => {
    document.body.innerHTML = '';
    vm = createTestVoltmeter();
    vm.createElement();
  });

  it('connect() es un no-op (no crea nodos de audio)', () => {
    const source = createMockSourceNode();
    vm.connect(source);
    assert.strictEqual(vm._analyser, undefined);
  });

  it('connect(null) no falla', () => {
    assert.doesNotThrow(() => vm.connect(null));
  });

  it('connect({}) no falla', () => {
    assert.doesNotThrow(() => vm.connect({ connect() {} }));
  });
});

describe('Voltmeter - disconnect()', () => {

  let vm;

  beforeEach(() => {
    document.body.innerHTML = '';
    vm = createTestVoltmeter();
    vm.createElement();
  });

  it('resetea _smoothedValue a 0', () => {
    vm._smoothedValue = 0.8;
    vm.disconnect();
    assert.strictEqual(vm._smoothedValue, 0);
  });

  it('resetea _rawValue a 0', () => {
    vm._rawValue = 0.5;
    vm.disconnect();
    assert.strictEqual(vm._rawValue, 0);
  });

  it('resetea _rawPeak y _rawRms a 0', () => {
    vm._rawPeak = 0.9;
    vm._rawRms = 0.7;
    vm.disconnect();
    assert.strictEqual(vm._rawPeak, 0);
    assert.strictEqual(vm._rawRms, 0);
  });

  it('es seguro llamar sin haber conectado', () => {
    assert.doesNotThrow(() => vm.disconnect());
  });

  it('es seguro llamar múltiples veces', () => {
    assert.doesNotThrow(() => {
      vm.disconnect();
      vm.disconnect();
    });
  });
});

// Las lecturas llegan en unidades de la página: 1 = 4 V
const lectura = (l) => ({ peak: 0, rms: 0, signal: 0, dc: 0, ...l });

describe('Voltmeter - la aguja', () => {

  let vm;
  /** Deja la aguja quieta con esta lectura y devuelve su ángulo. */
  const marca = (l) => { for (let i = 0; i < 80; i++) vm.updateMeter(lectura(l)); return vm._currentAngle; };
  const cerca = (a, b) => assert.ok(Math.abs(a - b) < 0.01, `${a}°, y no ${b}°`);

  beforeEach(() => {
    document.body.innerHTML = '';
    vm = createTestVoltmeter();
    vm.createElement();
  });

  it('Signal: cero a la izquierda y, a fondo, 1,1 V de media rectificada', () => {
    cerca(marca({}), -50);
    cerca(marca({ signal: 0.55 / 4 }), 0);
    cerca(marca({ signal: 1.1 / 4 }), 50);
    cerca(marca({ signal: 1 }), 50);
  });

  it('Signal no se entera de la continua', () => {
    cerca(marca({ dc: 1 }), -50);
  });

  it('Control: cero en el centro y ±2,5 V a los lados, con tope', () => {
    vm._toggle.toggle();
    cerca(marca({}), 0);
    cerca(marca({ dc: 2.5 / 4 }), 50);
    cerca(marca({ dc: -1.25 / 4 }), -25);
    cerca(marca({ dc: -3 }), -50);
  });

  it('Control responde antes que Signal', () => {
    const dc = createTestVoltmeter({ id: 'vm-dc' });
    dc.createElement();
    dc._toggle.toggle();
    vm.updateMeter(lectura({ signal: 1, dc: 1 }));
    dc.updateMeter(lectura({ signal: 1, dc: 1 }));
    assert.ok(dc._smoothedValue > vm._smoothedValue);
  });

  it('cambiar el conmutador empieza de cero, sin arrastrar la lectura del otro lado', () => {
    marca({ peak: 1, rms: 0.7, signal: 1, dc: 1 });
    vm._toggle.toggle();
    assert.deepEqual([vm._smoothedValue, vm._rawValue, vm._rawPeak, vm._rawRms, vm._rawDC], [0, 0, 0, 0, 0]);
  });
});


describe('Voltmeter - Ángulo de la aguja', () => {

  it('en modo signal con silencio, aguja a la izquierda (-50°)', () => {
    const vm = createTestVoltmeter();
    vm.createElement();
    // Verificar posición inicial
    const needle = vm._needle;
    const transform = needle.getAttribute('transform');
    assert.ok(transform.includes('-50'), 'aguja debe estar en ángulo mínimo (-50°)');
  });

  it('_setNeedleAngle actualiza el transform de la aguja', () => {
    const vm = createTestVoltmeter();
    vm.createElement();
    vm._setNeedleAngle(25);
    const transform = vm._needle.getAttribute('transform');
    assert.ok(transform.includes('25'), 'transform debe incluir el ángulo 25');
    assert.ok(transform.includes('38, 44.75'), 'rotación debe ser sobre el pivote (38, 44.75)');
  });

  it('_currentAngle se actualiza en _setNeedleAngle', () => {
    const vm = createTestVoltmeter();
    vm.createElement();
    vm._setNeedleAngle(30);
    assert.strictEqual(vm._currentAngle, 30);
  });
});

describe('Voltmeter - serialize()', () => {

  it('retorna objeto con modo actual', () => {
    const vm = createTestVoltmeter();
    vm.createElement();
    const data = vm.serialize();
    assert.deepStrictEqual(data, { mode: 'signal' });
  });

  it('serializa modo "control" correctamente', () => {
    const vm = createTestVoltmeter();
    vm.createElement();
    vm._toggle.toggle(); // b→a = control
    const data = vm.serialize();
    assert.deepStrictEqual(data, { mode: 'control' });
  });
});

describe('Voltmeter - deserialize()', () => {

  let vm;

  beforeEach(() => {
    document.body.innerHTML = '';
    vm = createTestVoltmeter();
    vm.createElement();
  });

  it('restaura modo "control"', () => {
    vm.deserialize({ mode: 'control' });
    assert.strictEqual(vm._mode, 'control');
  });

  it('restaura modo "signal"', () => {
    vm._toggle.toggle(); // → control
    vm.deserialize({ mode: 'signal' });
    assert.strictEqual(vm._mode, 'signal');
  });

  it('actualiza visibilidad de escalas al deserializar', () => {
    vm.deserialize({ mode: 'control' });
    // Con blueprint visible=false, ambas escalas permanecen ocultas
    assert.strictEqual(vm._scaleSignal.style.display, 'none');
    assert.strictEqual(vm._scaleControl.style.display, 'none');
  });

  it('actualiza estado del toggle al deserializar (control=a)', () => {
    vm.deserialize({ mode: 'control' });
    assert.strictEqual(vm._toggle.getState(), 'a');
  });

  it('ignora datos null', () => {
    assert.doesNotThrow(() => vm.deserialize(null));
    assert.strictEqual(vm._mode, 'signal'); // no cambia
  });

  it('ignora modo inválido', () => {
    vm.deserialize({ mode: 'invalid' });
    assert.strictEqual(vm._mode, 'signal'); // no cambia
  });

  it('ignora datos sin propiedad mode', () => {
    vm.deserialize({ foo: 'bar' });
    assert.strictEqual(vm._mode, 'signal'); // no cambia
  });
});

describe('Voltmeter - dispose()', () => {

  it('limpia todas las referencias', () => {
    const vm = createTestVoltmeter();
    vm.createElement();
    vm.dispose();
    assert.strictEqual(vm._toggle, null);
    assert.strictEqual(vm._needle, null);
    assert.strictEqual(vm.element, null);
  });

  it('resetea valores raw tras dispose', () => {
    const vm = createTestVoltmeter();
    vm.createElement();
    vm.updateMeter({ peak: 0.5, rms: 0.4, meanAbs: 0.3, meanDC: 0.1 });
    vm.dispose();
    assert.strictEqual(vm._rawValue, 0);
    assert.strictEqual(vm._rawPeak, 0);
    assert.strictEqual(vm._rawRms, 0);
  });

  it('es seguro llamar sin haber creado el elemento', () => {
    const vm = createTestVoltmeter();
    assert.doesNotThrow(() => vm.dispose());
  });
});

describe('Voltmeter - Marcas de graduación (ticks)', () => {

  it('ticks ocultos por defecto (blueprint visible=false)', () => {
    const vm = createTestVoltmeter();
    const el = vm.createElement();
    const svg = el.querySelector('svg');
    const allLines = svg.querySelectorAll('line');
    // Solo la aguja (1 line), sin ticks
    assert.strictEqual(allLines.length, 1, `solo la aguja, sin ticks: tiene ${allLines.length}`);
  });
});

describe('Voltmeter - Múltiples instancias', () => {

  it('8 voltímetros pueden coexistir independientemente', () => {
    const voltmeters = [];
    for (let i = 0; i < 8; i++) {
      const vm = new Voltmeter({ id: `voltmeter${i + 1}`, channelIndex: i });
      vm.createElement();
      voltmeters.push(vm);
    }
    
    // Verificar que cada uno tiene su propio estado
    voltmeters[0]._toggle.toggle(); // b→a = control
    assert.strictEqual(voltmeters[0]._mode, 'control');
    assert.strictEqual(voltmeters[1]._mode, 'signal'); // no afectado
    
    // Verificar IDs únicos
    const ids = voltmeters.map(vm => vm.id);
    assert.strictEqual(new Set(ids).size, 8, 'todos los IDs deben ser únicos');
    
    voltmeters.forEach(vm => vm.dispose());
  });
});


describe('Voltmeter - lo que dice el tooltip', () => {

  let vm;
  const dice = (l) => { vm.updateMeter(lectura(l)); return vm.getReadingInfo(); };

  beforeEach(() => {
    document.body.innerHTML = '';
    localStorage.clear();
    vm = createTestVoltmeter();
    vm.createElement();
  });

  it('Signal: la cifra de la escala, los V p-p del pico y los dBm en 600 Ω', () => {
    // 1 V de pico = 0,707 V eficaces = −0,8 dBm
    const { scaleValue, parts } = dice({ peak: 0.25, rms: 0.25 * Math.SQRT1_2, signal: 0.55 / 4 });
    assert.ok(Math.abs(scaleValue - 5) < 1e-9);
    assert.deepEqual(parts, ['2.0 Vp-p', '-0.8 dBm']);
  });

  it('en silencio no hay dBm', () => {
    assert.deepEqual(dice({}).parts, ['0.0 Vp-p']);
  });

  it('Control: medio voltio por división, y la tensión se dice aunque la aguja esté en el tope', () => {
    vm._toggle.toggle();
    const uno = dice({ dc: 1.5 / 4 });
    assert.ok(Math.abs(uno.scaleValue - 3) < 1e-9);
    assert.deepEqual(uno.parts, ['+1.50 V']);
    const tope = dice({ dc: -1 });
    assert.equal(tope.scaleValue, -5);
    assert.deepEqual(tope.parts, ['-4.00 V']);
  });

  it('es la lectura de ahora, no la de la aguja, que va detrás', () => {
    assert.equal(dice({ signal: 1 }).scaleValue, 10);
    assert.ok(vm._smoothedValue < 0.5);
  });

  it('cada parte se puede quitar en Ajustes', () => {
    const l = { peak: 0.25, rms: 0.2, signal: 0.1 };
    localStorage.setItem('synthigme-tooltip-show-voltage', 'false');
    assert.ok(!dice(l).parts.some(p => p.includes('Vp-p')));
    localStorage.setItem('synthigme-tooltip-show-audio-values', 'false');
    assert.deepEqual(dice(l).parts, []);
  });
});


describe('Voltmeter - _generateTooltipContent()', () => {

  let vm;

  beforeEach(() => {
    document.body.innerHTML = '';
    localStorage.clear();
    vm = createTestVoltmeter();
    vm.createElement();
  });

  it('modo Signal muestra escala X / 10', () => {
    vm._rawValue = 0.7;
    const html = vm._generateTooltipContent();
    assert.ok(html.includes('7.0 / 10'), `debe mostrar 7.0 / 10, got: ${html}`);
  });

  it('modo Control muestra escala X / ±5', () => {
    vm._toggle.toggle(); // → control
    vm._rawValue = 0.6;
    const html = vm._generateTooltipContent();
    assert.ok(html.includes('+3.0 / ±5'), `debe mostrar +3.0 / ±5, got: ${html}`);
  });

  it('modo Control negativo muestra signo -', () => {
    vm._toggle.toggle(); // → control
    vm._rawValue = -0.4;
    const html = vm._generateTooltipContent();
    assert.ok(html.includes('-2.0 / ±5'), `debe mostrar -2.0 / ±5, got: ${html}`);
  });

  it('incluye div con clase knob-tooltip__info si hay info técnica', () => {
    vm._rawValue = 0.5; vm._rawPeak = 0.5; vm._rawRms = 0.5;
    const html = vm._generateTooltipContent();
    assert.ok(html.includes('knob-tooltip__info'), 'debe incluir contenedor de info técnica');
  });

  it('incluye div con clase knob-tooltip__main', () => {
    vm._rawValue = 0.5; vm._rawPeak = 0.5; vm._rawRms = 0.5;
    const html = vm._generateTooltipContent();
    assert.ok(html.includes('knob-tooltip__main'), 'debe incluir contenedor principal');
  });
});

describe('Voltmeter - Tooltip DOM (_showTooltip / _hideTooltip)', () => {

  let vm;

  beforeEach(() => {
    document.body.innerHTML = '';
    localStorage.clear();
    vm = createTestVoltmeter();
    vm.createElement();
    document.body.appendChild(vm.element);
  });

  afterEach(() => {
    vm.dispose();
  });

  it('_showTooltip crea un elemento tooltip en el body', () => {
    vm._showTooltip();
    const tooltips = document.querySelectorAll('.knob-tooltip');
    assert.strictEqual(tooltips.length, 1, 'debe crear un tooltip');
  });

  it('_showTooltip no duplica si ya existe', () => {
    vm._showTooltip();
    vm._showTooltip();
    const tooltips = document.querySelectorAll('.knob-tooltip');
    assert.strictEqual(tooltips.length, 1, 'no debe duplicar');
  });

  it('_hideTooltip elimina el tooltip', () => {
    vm._showTooltip();
    vm._hideTooltip();
    const tooltips = document.querySelectorAll('.knob-tooltip');
    assert.strictEqual(tooltips.length, 0, 'debe eliminar el tooltip');
  });

  it('_hideTooltip es seguro sin tooltip activo', () => {
    assert.doesNotThrow(() => vm._hideTooltip());
  });

  it('tooltip contiene info técnica del modo actual', () => {
    vm._rawValue = 0.5; vm._rawPeak = 0.5; vm._rawRms = 0.5;
    vm._showTooltip();
    const tooltip = document.querySelector('.knob-tooltip');
    assert.ok(tooltip.innerHTML.includes('Vp-p'), 'debe incluir Vp-p en modo Signal');
  });

  it('dispose limpia tooltip activo', () => {
    vm._showTooltip();
    vm.dispose();
    const tooltips = document.querySelectorAll('.knob-tooltip');
    assert.strictEqual(tooltips.length, 0, 'dispose debe limpiar tooltip');
  });
});
