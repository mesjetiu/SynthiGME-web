/**
 * El color de un pin es su resistencia, y con ella cuánto deja pasar: ×37 el
 * rojo, ×1,47 el verde, ×0,1 el morado… Al sacar el ruteo de app.js los
 * delegadores se quedaron sin pasar el color, y todos los pines sonaban como
 * el blanco. app.js no se puede cargar en Node (levanta la aplicación entera):
 * aquí se ejecutan sus delegadores, sacados del fuente.
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import './mocks/localStorage.mock.js';

if (typeof globalThis.window === 'undefined') globalThis.window = { ontouchstart: undefined };

const { getPanel5PinGain, getPanel6PinGain } = await import('../src/assets/js/panelRouting.js');
const leer = (f) => readFileSync(new URL(`../src/assets/js/${f}`, import.meta.url), 'utf8');

function delegador(nombre) {
  const linea = leer('app.js').match(new RegExp(`^  (${nombre}\\(.*\\})$`, 'm'));
  assert.ok(linea, `${nombre} sigue siendo un delegador de una línea en app.js`);
  return new Function('getPanel5PinGain', 'getPanel6PinGain', `return { ${linea[1]} };`)(getPanel5PinGain, getPanel6PinGain);
}

const GANANCIA = { WHITE: 1, GREY: 1, GREEN: 1.47, RED: 37, BLUE: 10, YELLOW: 4.5, CYAN: 0.4, PURPLE: 0.1 };

describe('El color del pin llega a la ganancia', () => {
  for (const nombre of ['_getPanel5PinGain', '_getPanel6PinGain']) {
    for (const [color, esperada] of Object.entries(GANANCIA)) {
      it(`${nombre}: ${color} deja pasar ×${esperada}`, () => {
        const g = delegador(nombre)[nombre](3, 4, {}, color);
        // Los pines llevan su tolerancia de fábrica: hasta un ±10 %
        assert.ok(g > esperada / 1.13 && g < esperada * 1.13, `ganancia ${g}`);
      });
    }

    it(`${nombre}: la resistencia de realimentación del destino también cuenta`, () => {
      const d = delegador(nombre);
      const g = d[nombre](3, 4, { rf: 50000 }, 'GREY');
      assert.ok(Math.abs(g - 0.5) < 0.005, `ganancia ${g}`);
    });
  }
});

describe('Pines sin color apuntado (patches antiguos)', () => {
  it('en la matriz de control son grises: un verde desafinaría el 1 V/octava', () => {
    const color = leer('panelAssembler.js')
      .match(/largeMatrixControl = new LargeMatrix\([\s\S]*?defaultPinColor: '(\w+)'/)?.[1];
    const g = getPanel6PinGain(3, 4, {}, {}, color);
    assert.ok(Math.abs(g - 1) < 0.006, `ganancia ${g}`);
  });
});
