/**
 * Los rótulos de los selectores, que también se tocan (ui/zonasDeRotulo.js): cada uno lleva a su
 * posición, dentro del círculo manda el ángulo, y las zonas no se pisan.
 */
import { describe, it, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { JSDOM } from 'jsdom';

const dom = new JSDOM('<!DOCTYPE html><html><body></body></html>');
global.window = dom.window;
global.document = dom.window.document;
global.CustomEvent = dom.window.CustomEvent;
global.requestAnimationFrame = (cb) => setTimeout(cb, 0);
global.cancelAnimationFrame = (id) => clearTimeout(id);

const { Knob } = await import('../../src/assets/js/ui/knob.js');
const { RotarySwitch } = await import('../../src/assets/js/ui/rotarySwitch.js');
const panel1 = (await import('../../src/assets/js/panelBlueprints/panel1.blueprint.js')).default;
const panel2 = (await import('../../src/assets/js/panelBlueprints/panel2.blueprint.js')).default;
const panel4 = (await import('../../src/assets/js/panelBlueprints/panel4.blueprint.js')).default;
const { ENV_MODE_NAMES } = await import('../../src/assets/js/configs/modules/envelopeShaper.config.js');

const env = panel1.layout.envelopeShapers;
const { frequencyMeter, oscilloscope } = panel2.layout;
const SELECTORES = {
  'Mode de las envolventes': { size: env.knobSize, minAngle: 300, maxAngle: 420, rotulos: env.modeRotulos, n: ENV_MODE_NAMES.length },
  MODE: { ...oscilloscope.selectors.mode, n: 5 },
  FUNCTION: { ...frequencyMeter.selectors.function, size: frequencyMeter.knobSize, n: 6 },
  RANGE: { ...frequencyMeter.selectors.range, size: frequencyMeter.knobSize, n: 4 }
};
const RETRIGGERS = ['upperKeyboard', 'lowerKeyboard'].map((t) => panel4.layout[t].switches[0]);

/** Un selector con el centro en el (0, 0), y cómo se toca. */
function montar({ size, minAngle, maxAngle, rotulos, n }, escala = 1) {
  const root = document.createElement('div');
  const inner = document.createElement('div');
  inner.className = 'knob-inner';
  root.appendChild(inner);
  document.body.appendChild(root);
  const lado = size * escala;
  root.getBoundingClientRect = () => ({ left: -lado / 2, top: -lado / 2, width: lado, height: lado });
  const dados = [];
  const knob = new Knob(root, { min: 0, max: n - 1, initial: 0, minAngle, maxAngle, steps: n, rotulos, onChange: (v) => dados.push(v) });
  const tocar = (x, y, el = root) => {
    const ev = new dom.window.MouseEvent('pointerdown', { bubbles: true, clientX: x * escala, clientY: y * escala });
    Object.defineProperty(ev, 'pointerType', { value: 'mouse' });
    el.dispatchEvent(ev);
    return knob.getValue();
  };
  return { root, knob, dados, tocar, zonas: [...root.querySelectorAll('.zona-de-rotulo')] };
}
const centro = ([x0, y0, x1, y1]) => [(x0 + x1) / 2, (y0 + y1) / 2];

describe('los rótulos de los selectores', () => {
  beforeEach(() => { document.body.innerHTML = ''; });

  for (const [nombre, sel] of Object.entries(SELECTORES)) {
    it(`${nombre}: cada rótulo lleva a su posición, a cualquier escala`, () => {
      assert.equal(sel.rotulos.length, sel.n, 'uno por posición');
      for (const escala of [0.4, 1, 3]) {
        const { zonas, tocar, dados } = montar(sel, escala);
        for (let i = sel.n - 1; i >= 0; i--) assert.equal(tocar(...centro(sel.rotulos[i]), zonas[i]), i);
        assert.equal(dados.length, sel.n, 'y avisa una vez de cada cambio');
      }
    });

    it(`${nombre}: van en el orden en que gira el mando`, () => {
      const giros = sel.rotulos.map(centro).map(([x, y]) => Math.atan2(x, -y));
      assert.deepEqual(giros, giros.toSorted((a, b) => a - b));
    });
  }

  it('dentro del círculo manda el ángulo, aunque haya un rótulo encima', () => {
    const sel = SELECTORES['Mode de las envolventes'];
    const { zonas, tocar } = montar(sel);
    assert.equal(tocar(0, -20, zonas[4]), 2);
  });

  it('un selector sin rótulos no lleva zonas', () => {
    assert.equal(montar({ ...SELECTORES.MODE, rotulos: undefined }).zonas.length, 0);
  });

  it('el Retrigger: arriba, Key Release; abajo, Key Release or New Pitch; en el mando, a la otra', () => {
    for (const { labelA, labelB, rotulos } of RETRIGGERS) {
      assert.deepEqual([labelA, labelB], ['Key Release or New Pitch', 'Key Release']);
      assert.ok(rotulos.b[3] < 0 && rotulos.a[1] > 0);
      const dados = [];
      const sw = new RotarySwitch({ labelA, labelB, rotulos, onChange: (s) => dados.push(s) });
      const el = sw.createElement();
      const zona = (p) => el.querySelector(`[data-posicion="${p}"]`);
      const clic = (en) => en.dispatchEvent(new dom.window.MouseEvent('click', { bubbles: true }));
      clic(zona('a')); assert.deepEqual(dados, []);
      clic(zona('b')); clic(zona('b')); assert.deepEqual(dados, ['b']);
      clic(zona('a')); assert.deepEqual(dados, ['b', 'a']);
      clic(el.querySelector('.rotary-switch__body')); assert.deepEqual(dados, ['b', 'a', 'b']);
    }
  });

  it('las zonas no se pisan, y asoman todas fuera del círculo', () => {
    const todos = { ...SELECTORES, Retrigger: { size: 32, rotulos: Object.values(RETRIGGERS[0].rotulos) } };
    for (const [nombre, { size, rotulos }] of Object.entries(todos)) {
      rotulos.forEach((a, i) => {
        assert.ok(a[0] < a[2] && a[1] < a[3], `${nombre} ${i}`);
        assert.ok(Math.hypot(...centro(a)) > size / 2, `${nombre} ${i}: el centro, fuera del círculo`);
        for (const b of rotulos.slice(i + 1)) {
          assert.ok(a[2] <= b[0] || b[2] <= a[0] || a[3] <= b[1] || b[3] <= a[1], `${nombre}: ${a} y ${b}`);
        }
      });
    }
  });
});
