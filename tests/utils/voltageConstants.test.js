/**
 * @fileoverview Tests para el módulo voltageConstants.js
 * 
 * Ejecutar con: npm test -- tests/utils/voltageConstants.test.js
 */

import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import '../mocks/localStorage.mock.js';

import {
  // Constantes globales
  DIGITAL_TO_VOLTAGE,
  MAX_VOLTAGE_PP,
  VOLTS_PER_OCTAVE,
  KEYBOARD_MAX_VOLTAGE,
  SUPPLY_VOLTAGE,
  
  // El fader de los canales
  VCA_DB_PER_VOLT,
  VCA_FADER_MIN,
  vcaDialToVoltage,
  vcaVoltageToGain,
  vcaGainToVoltage,
  faderToGain,
  
  // Resistencias de pin
  PIN_RESISTANCES,
  
  // Resistencia de realimentación
  STANDARD_FEEDBACK_RESISTANCE,
  
  // Límites
  DEFAULT_OUTPUT_LEVEL,
  
  // Funciones
  digitalToVoltage,
  voltageToDigital,
  calculatePinGain,
  calculateMatrixPinGain,
  applyResistanceTolerance,
  semillaDePin,
  
  // Defaults
  VOLTAGE_DEFAULTS
} from '../../src/assets/js/utils/voltageConstants.js';

// Importar config de osciladores para verificar integración

// ─────────────────────────────────────────────────────────────────────────────
// Constantes Globales
// ─────────────────────────────────────────────────────────────────────────────

describe('voltageConstants - Constantes Globales', () => {
  
  it('tiene factor de conversión correcto (1.0 digital = 4V)', () => {
    assert.equal(DIGITAL_TO_VOLTAGE, 4.0);
  });
  
  it('tiene voltaje p-p máximo de 8V', () => {
    assert.equal(MAX_VOLTAGE_PP, 8.0);
  });
  
  it('usa estándar 1V/Octava', () => {
    assert.equal(VOLTS_PER_OCTAVE, 1.0);
  });
  
  it('tiene voltaje de alimentación de 12V', () => {
    assert.equal(SUPPLY_VOLTAGE, 12.0);
  });
  
  it('tiene voltaje máximo de teclado de 5V', () => {
    assert.equal(KEYBOARD_MAX_VOLTAGE, 5.0);
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// Resistencias de Pin
// ─────────────────────────────────────────────────────────────────────────────

describe('voltageConstants - Resistencias de Pin', () => {
  
  it('tiene pin blanco con 100kΩ y tolerancia 10%', () => {
    assert.equal(PIN_RESISTANCES.WHITE.value, 100000);
    assert.equal(PIN_RESISTANCES.WHITE.tolerance, 0.10);
  });
  
  it('tiene pin gris con 100kΩ y tolerancia 0.5%', () => {
    assert.equal(PIN_RESISTANCES.GREY.value, 100000);
    assert.equal(PIN_RESISTANCES.GREY.tolerance, 0.005);
  });
  
  it('tiene pin rojo con 2.7kΩ', () => {
    assert.equal(PIN_RESISTANCES.RED.value, 2700);
  });
  
  it('tiene pin verde con 68kΩ', () => {
    assert.equal(PIN_RESISTANCES.GREEN.value, 68000);
  });
  
  it('tiene pin naranja marcado como peligroso', () => {
    assert.equal(PIN_RESISTANCES.ORANGE.value, 0);
    assert.equal(PIN_RESISTANCES.ORANGE.dangerous, true);
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// Funciones de Conversión
// ─────────────────────────────────────────────────────────────────────────────

describe('voltageConstants - digitalToVoltage()', () => {
  
  it('convierte 1.0 → 4.0V', () => {
    assert.equal(digitalToVoltage(1.0), 4.0);
  });
  
  it('convierte -1.0 → -4.0V', () => {
    assert.equal(digitalToVoltage(-1.0), -4.0);
  });
  
  it('convierte 0.5 → 2.0V', () => {
    assert.equal(digitalToVoltage(0.5), 2.0);
  });
  
  it('convierte 0 → 0V', () => {
    assert.equal(digitalToVoltage(0), 0);
  });
});

describe('voltageConstants - voltageToDigital()', () => {
  
  it('convierte 4.0V → 1.0', () => {
    assert.equal(voltageToDigital(4.0), 1.0);
  });
  
  it('convierte -4.0V → -1.0', () => {
    assert.equal(voltageToDigital(-4.0), -1.0);
  });
  
  it('convierte 2.0V → 0.5', () => {
    assert.equal(voltageToDigital(2.0), 0.5);
  });
  
  it('es inversa de digitalToVoltage', () => {
    const original = 0.75;
    assert.equal(voltageToDigital(digitalToVoltage(original)), original);
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// Cálculo de Ganancia de Pin
// ─────────────────────────────────────────────────────────────────────────────

describe('voltageConstants - calculatePinGain()', () => {
  
  it('calcula ganancia unitaria con pin blanco y Rf estándar', () => {
    const gain = calculatePinGain(100000, 100000);
    assert.equal(gain, 1.0);
  });
  
  it('calcula ganancia ~37× con pin rojo y Rf estándar', () => {
    const gain = calculatePinGain(100000, 2700);
    assert.ok(Math.abs(gain - 37.037) < 0.01);
  });
  
  it('calcula ganancia ~1.47× con pin verde y Rf estándar', () => {
    const gain = calculatePinGain(100000, 68000);
    assert.ok(Math.abs(gain - 1.47) < 0.01);
  });
  
  it('devuelve Infinity con pin de 0Ω (cortocircuito)', () => {
    const gain = calculatePinGain(100000, 0);
    assert.equal(gain, Infinity);
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// Ganancia de Pin de Matriz (high-level)
// ─────────────────────────────────────────────────────────────────────────────

describe('voltageConstants - calculateMatrixPinGain()', () => {
  
  it('calcula ganancia unitaria con pin gris y Rf estándar', () => {
    const gain = calculateMatrixPinGain('GREY');
    assert.equal(gain, 1.0);
  });
  
  it('calcula ganancia unitaria con pin blanco y Rf estándar', () => {
    const gain = calculateMatrixPinGain('WHITE');
    assert.equal(gain, 1.0);
  });
  
  it('calcula ganancia ~37× con pin rojo', () => {
    const gain = calculateMatrixPinGain('RED');
    assert.ok(Math.abs(gain - 37.037) < 0.01);
  });
  
  it('calcula ganancia ~1.47× con pin verde', () => {
    const gain = calculateMatrixPinGain('GREEN');
    assert.ok(Math.abs(gain - 1.47) < 0.01);
  });
  
  it('usa Rf personalizada cuando se especifica', () => {
    // Pin blanco (100k) con Rf = 200k → ganancia 2.0
    const gain = calculateMatrixPinGain('WHITE', 200000);
    assert.equal(gain, 2.0);
  });
  
  it('aplica tolerancia reproducible con mismo seed', () => {
    const gain1 = calculateMatrixPinGain('WHITE', 100000, { applyTolerance: true, seed: 42 });
    const gain2 = calculateMatrixPinGain('WHITE', 100000, { applyTolerance: true, seed: 42 });
    assert.equal(gain1, gain2);
  });
  
  it('produce ganancias diferentes con seeds diferentes', () => {
    const gain1 = calculateMatrixPinGain('WHITE', 100000, { applyTolerance: true, seed: 42 });
    const gain2 = calculateMatrixPinGain('WHITE', 100000, { applyTolerance: true, seed: 43 });
    assert.notEqual(gain1, gain2);
  });
  
  it('pin gris tiene menor variación que pin blanco con tolerancia', () => {
    // GREY: ±0.5%, WHITE: ±10%
    // Con 100 seeds, la desviación de GREY debe ser ~20× menor que WHITE
    let greyMin = Infinity, greyMax = -Infinity;
    let whiteMin = Infinity, whiteMax = -Infinity;
    
    for (let seed = 0; seed < 100; seed++) {
      const grey = calculateMatrixPinGain('GREY', 100000, { applyTolerance: true, seed });
      const white = calculateMatrixPinGain('WHITE', 100000, { applyTolerance: true, seed });
      greyMin = Math.min(greyMin, grey);
      greyMax = Math.max(greyMax, grey);
      whiteMin = Math.min(whiteMin, white);
      whiteMax = Math.max(whiteMax, white);
    }
    
    const greyRange = greyMax - greyMin;
    const whiteRange = whiteMax - whiteMin;
    
    // La variación de white debe ser al menos 5× mayor que grey
    assert.ok(whiteRange > greyRange * 5, 
      `White range (${whiteRange.toFixed(4)}) debería ser >5× grey range (${greyRange.toFixed(4)})`);
  });
  
  it('devuelve fallback seguro para pin ORANGE (peligroso)', () => {
    const gain = calculateMatrixPinGain('ORANGE');
    assert.equal(gain, 1.0);
  });
  
  it('devuelve ganancia de GREY para tipo de pin desconocido', () => {
    const gain = calculateMatrixPinGain('UNKNOWN');
    assert.equal(gain, 1.0);
  });
  
  it('sin tolerancia, gris y blanco dan mismo resultado', () => {
    const grey = calculateMatrixPinGain('GREY', 100000, { applyTolerance: false });
    const white = calculateMatrixPinGain('WHITE', 100000, { applyTolerance: false });
    assert.equal(grey, white);
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// Tolerancia de Resistencia
// ─────────────────────────────────────────────────────────────────────────────

describe('voltageConstants - applyResistanceTolerance()', () => {
  
  it('aplica tolerancia reproducible con el mismo seed', () => {
    const result1 = applyResistanceTolerance(100000, 0.10, 12345);
    const result2 = applyResistanceTolerance(100000, 0.10, 12345);
    assert.equal(result1, result2);
  });
  
  it('produce valores diferentes con seeds diferentes', () => {
    const result1 = applyResistanceTolerance(100000, 0.10, 12345);
    const result2 = applyResistanceTolerance(100000, 0.10, 12346);
    assert.notEqual(result1, result2);
  });
  
  it('mantiene el valor dentro de la tolerancia especificada', () => {
    const nominal = 100000;
    const tolerance = 0.10;
    
    for (let seed = 0; seed < 100; seed++) {
      const result = applyResistanceTolerance(nominal, tolerance, seed);
      const minExpected = nominal * (1 - tolerance);
      const maxExpected = nominal * (1 + tolerance);
      assert.ok(result >= minExpected, `seed ${seed}: ${result} < ${minExpected}`);
      assert.ok(result <= maxExpected, `seed ${seed}: ${result} > ${maxExpected}`);
    }
  });
  
  it('se reparte alrededor del nominal: la mayoría, cerca; casi ninguna, en el borde', () => {
    const errores = Array.from({ length: 5000 }, (_, seed) => applyResistanceTolerance(1, 0.1, seed) - 1);
    const media = errores.reduce((a, b) => a + b) / errores.length;
    const cerca = errores.filter((e) => Math.abs(e) < 0.1 / 3).length / errores.length;
    assert.ok(Math.abs(media) < 0.002, `media ${media}`);
    assert.ok(Math.abs(cerca - 0.683) < 0.03, `a una desviación, ${cerca}`);
  });

  it('dos cruces vecinos no se parecen: ni en la fila ni en la columna', () => {
    const errores = (paso) => Array.from({ length: 60 }, (_, n) =>
      applyResistanceTolerance(1, 1, semillaDePin('audio', 91 + n * paso, 36 + n * (1 - paso), 'WHITE')) - 1);
    for (const paso of [0, 1]) {
      const e = errores(paso);
      const saltos = e.slice(1).map((x, i) => Math.abs(x - e[i]));
      const salto = saltos.reduce((a, b) => a + b) / saltos.length;
      assert.ok(salto > 0.25 && salto < 0.55, `salto medio entre vecinos: ${salto} (normal: 0,376)`);
    }
  });

  it('un pin es otra resistencia en la otra matriz, y si cambia de color', () => {
    const semillas = new Set([
      semillaDePin('audio', 91, 36, 'WHITE'), semillaDePin('control', 91, 36, 'WHITE'),
      semillaDePin('audio', 91, 36, 'GREY'), semillaDePin('audio', 36, 91, 'WHITE')
    ]);
    assert.equal(semillas.size, 4);
  });

  it('con tolerancia 0, devuelve valor nominal exacto', () => {
    const result = applyResistanceTolerance(100000, 0, 12345);
    assert.equal(result, 100000);
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// oscillator.config.js - Configuración de Voltaje de Osciladores
// ─────────────────────────────────────────────────────────────────────────────
//
// Basado en el esquema electrónico D100-02 C1 y Manual Técnico de Datanomics (1982).
// Los valores finales en la matriz dependen de la ganancia del amplificador de suma:
// - I/C 6 (Rf=100k): Seno + Sierra → ganancia ×1.0
// - I/C 7 (Rf=300k): Pulso + Triángulo → ganancia ×3.0
//
// ─────────────────────────────────────────────────────────────────────────────

// ─────────────────────────────────────────────────────────────────────────────
// VOLTAGE_DEFAULTS
// ─────────────────────────────────────────────────────────────────────────────

describe('VOLTAGE_DEFAULTS - Configuración por defecto', () => {
  
  it('tiene tolerancia de pin activada por defecto', () => {
    assert.equal(VOLTAGE_DEFAULTS.applyPinTolerance, true);
  });
});


describe('voltageConstants - el fader de los canales de salida', () => {
  const dB = (g) => 20 * Math.log10(g);
  const cerca = (a, b) => assert.ok(Math.abs(a - b) < 1e-9, `${a}, y no ${b}`);

  it('es una tensión: −12 V abajo y 0 V arriba, sin salirse', () => {
    assert.deepEqual([-5, 0, 2.5, 5, 10, 15].map(d => vcaDialToVoltage(d) + 0), [-12, -12, -9, -6, 0, 0]);
  });

  it('el CEM 3330 da 9 dB por voltio, sin codo por encima de 0', () => {
    for (const v of [-12, -6, 0, 1, 4]) cerca(dB(vcaVoltageToGain(v)), 9 * v);
    assert.equal(VCA_DB_PER_VOLT, 9);
  });

  it('de ganancia a tensión y vuelta; lo que no llega, al tope del fader', () => {
    for (const g of [1, 0.5, 0.01, 0.0001]) cerca(vcaVoltageToGain(vcaGainToVoltage(g)), g);
    assert.equal(vcaGainToVoltage(0), VCA_FADER_MIN);
    assert.equal(vcaGainToVoltage(1e-9), VCA_FADER_MIN);
    assert.equal(vcaGainToVoltage(2), 0);
  });

  it('con la respuesta lineal, medio recorrido es media amplitud; con la real, −54 dB', () => {
    assert.equal(faderToGain(5, true), 0.5);
    cerca(dB(faderToGain(5, false)), -54);
    assert.equal(faderToGain(10, true), 1);
    assert.equal(faderToGain(10, false), 1);
  });
});
