/**
 * @fileoverview Tests para el módulo voltageConstants.js
 * 
 * Ejecutar con: npm test -- tests/utils/voltageConstants.test.js
 */

import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import '../mocks/localStorage.mock.js';
import { outputChannelConfig } from '../../src/assets/js/configs/index.js';

import {
  // Constantes globales
  DIGITAL_TO_VOLTAGE,
  MAX_VOLTAGE_PP,
  VOLTS_PER_OCTAVE,
  KEYBOARD_MAX_VOLTAGE,
  SUPPLY_VOLTAGE,
  
  // Constantes VCA CEM 3330
  VCA_DB_PER_VOLT,
  VCA_SLIDER_VOLTAGE_AT_MAX,
  VCA_SLIDER_VOLTAGE_AT_MIN,
  VCA_CUTOFF_DB,
  VCA_CUTOFF_VOLTAGE,
  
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
  techosDeSalida,
  
  // Funciones VCA
  vcaDialToVoltage,
  vcaVoltageToGain,
  vcaCalculateGain,
  
  // Funciones de respuesta lineal de faders
  sliderToDialLinear,
  vcaCalculateGainLinear,
  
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

// =============================================================================
// Techos de los canales de salida
// =============================================================================

describe('voltageConstants - techosDeSalida()', () => {

  it('salen del ajuste del manual: 8 V p-p en la matriz, +16 dBm en 600 Ω con el fader a tope', () => {
    const { gananciaVca, gananciaSalida } = outputChannelConfig.techos;
    const enCarga = 0.7746 * 10 ** (16 / 20) * Math.SQRT2;   // V de pico, entre los dos hilos
    const enVacio = enCarga * (600 + 2 * 100) / 600;         // dos patas de 100 Ω
    const pata = enVacio / 2;                                // salida equilibrada: IC6 y su inversor
    assert.ok(Math.abs(gananciaVca * gananciaSalida - pata / 4) < 0.01, `${pata} V con 4 V de entrada`);
  });

  it('la salida recorta a 8,6 V de suma y la re-entrada a 18 V, los dos por encima de un oscilador', () => {
    const { reentrada, salida } = techosDeSalida(outputChannelConfig.techos);
    assert.ok(Math.abs(salida * 4 - 8.64) < 0.05, `salida ${salida * 4} V`);
    assert.ok(Math.abs(reentrada * 4 - 18.13) < 0.05, `reentrada ${reentrada * 4} V`);
  });
});

// =============================================================================
// VCA CEM 3330 - Constantes (Output Channels versión Cuenca 1982)
// =============================================================================

describe('voltageConstants - Constantes VCA CEM 3330', () => {
  
  it('tiene sensibilidad de 10 dB por voltio', () => {
    assert.equal(VCA_DB_PER_VOLT, 10);
  });
  
  it('tiene voltaje 0V en posición máxima del dial (10)', () => {
    assert.equal(VCA_SLIDER_VOLTAGE_AT_MAX, 0);
  });
  
  it('tiene voltaje -12V en posición mínima del dial (0)', () => {
    assert.equal(VCA_SLIDER_VOLTAGE_AT_MIN, -12);
  });
  
  it('tiene umbral de corte en -120 dB', () => {
    assert.equal(VCA_CUTOFF_DB, -120);
  });
  
  it('tiene voltaje de corte en -12V', () => {
    assert.equal(VCA_CUTOFF_VOLTAGE, -12);
  });
  
  it('coherencia: 12V × 10 dB/V = 120 dB', () => {
    const dbRange = Math.abs(VCA_SLIDER_VOLTAGE_AT_MIN) * VCA_DB_PER_VOLT;
    assert.equal(dbRange, Math.abs(VCA_CUTOFF_DB));
  });
});

// =============================================================================
// VCA CEM 3330 - Función vcaDialToVoltage
// =============================================================================

describe('voltageConstants - vcaDialToVoltage', () => {
  
  it('posición 10 (máximo) → 0V', () => {
    const voltage = vcaDialToVoltage(10);
    assert.equal(voltage, 0);
  });
  
  it('posición 5 (centro) → -6V', () => {
    const voltage = vcaDialToVoltage(5);
    assert.equal(voltage, -6);
  });
  
  it('posición 0 (mínimo) → -12V', () => {
    const voltage = vcaDialToVoltage(0);
    assert.equal(voltage, -12);
  });
  
  it('posición 7.5 → -3V (interpolación lineal)', () => {
    const voltage = vcaDialToVoltage(7.5);
    assert.equal(voltage, -3);
  });
  
  it('posición 2.5 → -9V (interpolación lineal)', () => {
    const voltage = vcaDialToVoltage(2.5);
    assert.equal(voltage, -9);
  });
  
  it('clampea valores fuera de rango: -5 → -12V', () => {
    const voltage = vcaDialToVoltage(-5);
    assert.equal(voltage, -12);
  });
  
  it('clampea valores fuera de rango: 15 → 0V', () => {
    const voltage = vcaDialToVoltage(15);
    assert.equal(voltage, 0);
  });
  
  it('acepta configuración personalizada de voltajes', () => {
    const config = { voltageAtMax: 0, voltageAtMin: -10 };
    const voltage = vcaDialToVoltage(5, config);
    assert.equal(voltage, -5);  // Mitad del rango 0 a -10
  });
});

// =============================================================================
// VCA CEM 3330 - Función vcaVoltageToGain
// =============================================================================

describe('voltageConstants - vcaVoltageToGain', () => {
  
  // ─────────────────────────────────────────────────────────────────────────
  // Zona de corte total
  // ─────────────────────────────────────────────────────────────────────────
  
  it('voltaje ≤ -12V → ganancia 0 (corte total)', () => {
    assert.equal(vcaVoltageToGain(-12), 0);
    assert.equal(vcaVoltageToGain(-15), 0);
    assert.equal(vcaVoltageToGain(-100), 0);
  });
  
  // ─────────────────────────────────────────────────────────────────────────
  // Zona normal (logarítmica 10 dB/V)
  // ─────────────────────────────────────────────────────────────────────────
  
  it('voltaje 0V → ganancia 1.0 (0 dB, unidad)', () => {
    const gain = vcaVoltageToGain(0);
    assert.ok(
      Math.abs(gain - 1.0) < 0.001,
      `0V debe dar ganancia 1.0, obtenido: ${gain}`
    );
  });
  
  it('voltaje -6V → ganancia ~0.001 (-60 dB)', () => {
    // -60 dB = 10^(-60/20) = 10^-3 = 0.001
    const gain = vcaVoltageToGain(-6);
    const expectedGain = Math.pow(10, -60 / 20);  // 0.001
    assert.ok(
      Math.abs(gain - expectedGain) < 0.0001,
      `-6V debe dar ganancia ~0.001, obtenido: ${gain}`
    );
  });
  
  it('voltaje -3V → ganancia ~0.0316 (-30 dB)', () => {
    // -30 dB = 10^(-30/20) ≈ 0.0316
    const gain = vcaVoltageToGain(-3);
    const expectedGain = Math.pow(10, -30 / 20);
    assert.ok(
      Math.abs(gain - expectedGain) < 0.001,
      `-3V debe dar ganancia ~0.0316, obtenido: ${gain}`
    );
  });
  
  it('voltaje -11V → ganancia muy pequeña pero no cero', () => {
    // -110 dB = 10^(-110/20) ≈ 3.16e-6
    const gain = vcaVoltageToGain(-11);
    assert.ok(gain > 0, 'Debe ser mayor que 0');
    assert.ok(gain < 0.00001, `Debe ser muy pequeño: ${gain}`);
  });
  
  // ─────────────────────────────────────────────────────────────────────────
  // Zona de saturación (CV positivo)
  // ─────────────────────────────────────────────────────────────────────────
  
  it('voltaje +1V → ganancia > 1.0 (amplificación)', () => {
    const gain = vcaVoltageToGain(1);
    assert.ok(
      gain > 1.0,
      `+1V debe amplificar (ganancia > 1), obtenido: ${gain}`
    );
  });
  
  it('voltaje +2V → ganancia saturada (no llega a 10 dB × 2V)', () => {
    // Sin saturación: +20 dB = 10^(20/20) = 10.0
    // Con saturación debe ser significativamente menor
    const gain = vcaVoltageToGain(2);
    const unsaturatedGain = Math.pow(10, 20 / 20);  // 10.0
    
    assert.ok(gain > 1.0, 'Debe amplificar');
    assert.ok(
      gain < unsaturatedGain,
      `+2V debe saturar (ganancia < ${unsaturatedGain}), obtenido: ${gain}`
    );
  });
  
  it('voltaje +3V (hard limit) → ganancia máxima saturada', () => {
    const gain = vcaVoltageToGain(3);
    // No debe ser infinito ni excesivo
    assert.ok(Number.isFinite(gain), 'Debe ser finito');
    assert.ok(gain < 100, `Ganancia debe estar limitada: ${gain}`);
  });
  
  it('voltaje +10V → no explota, se mantiene en límite', () => {
    const gain = vcaVoltageToGain(10);
    const gainAt3V = vcaVoltageToGain(3);
    
    assert.ok(Number.isFinite(gain), 'Debe ser finito');
    // Ganancia a +10V no debe ser mucho mayor que a +3V (saturación)
    assert.ok(
      gain < gainAt3V * 2,
      `Saturación debe limitar: +10V=${gain}, +3V=${gainAt3V}`
    );
  });
  
  // ─────────────────────────────────────────────────────────────────────────
  // Configuración personalizada
  // ─────────────────────────────────────────────────────────────────────────
  
  it('acepta configuración personalizada de dbPerVolt', () => {
    const config = { dbPerVolt: 20 };  // 20 dB/V en vez de 10
    const gain = vcaVoltageToGain(-3, config);
    // -3V × 20 dB/V = -60 dB = 0.001
    const expectedGain = Math.pow(10, -60 / 20);
    assert.ok(
      Math.abs(gain - expectedGain) < 0.0001,
      `Config custom: -3V a 20dB/V debe dar ~0.001, obtenido: ${gain}`
    );
  });
});

// =============================================================================
// VCA CEM 3330 - Función vcaCalculateGain (función de alto nivel)
// =============================================================================

describe('voltageConstants - vcaCalculateGain', () => {
  
  // ─────────────────────────────────────────────────────────────────────────
  // Solo fader, sin CV externo
  // ─────────────────────────────────────────────────────────────────────────
  
  it('dial 10, sin CV → ganancia 1.0', () => {
    const gain = vcaCalculateGain(10);
    assert.ok(
      Math.abs(gain - 1.0) < 0.001,
      `Dial 10 debe dar ganancia 1.0, obtenido: ${gain}`
    );
  });
  
  it('dial 5, sin CV → ganancia ~0.001 (-60 dB)', () => {
    const gain = vcaCalculateGain(5);
    const expectedGain = Math.pow(10, -60 / 20);
    assert.ok(
      Math.abs(gain - expectedGain) < 0.0001,
      `Dial 5 debe dar ~0.001, obtenido: ${gain}`
    );
  });
  
  it('dial 0, sin CV → ganancia 0 (corte total)', () => {
    const gain = vcaCalculateGain(0);
    assert.equal(gain, 0);
  });
  
  // ─────────────────────────────────────────────────────────────────────────
  // Fader + CV externo
  // ─────────────────────────────────────────────────────────────────────────
  
  it('dial 5 + CV +3V → ganancia > dial 5 solo', () => {
    const gainWithoutCV = vcaCalculateGain(5, 0);
    const gainWithCV = vcaCalculateGain(5, 3);
    
    assert.ok(
      gainWithCV > gainWithoutCV,
      `CV positivo debe aumentar ganancia: sin=${gainWithoutCV}, con=${gainWithCV}`
    );
  });
  
  it('dial 5 + CV -3V → ganancia < dial 5 solo', () => {
    const gainWithoutCV = vcaCalculateGain(5, 0);
    const gainWithCV = vcaCalculateGain(5, -3);
    
    assert.ok(
      gainWithCV < gainWithoutCV,
      `CV negativo debe reducir ganancia: sin=${gainWithoutCV}, con=${gainWithCV}`
    );
  });
  
  it('dial 7 + CV +6V → satura en vez de ganancia lineal', () => {
    // dial 7 → -3.6V, +6V CV → suma = +2.4V
    // Sin saturación: +24 dB = ganancia ~16
    // Con saturación: debe ser significativamente menor
    const gain = vcaCalculateGain(7, 6);
    const unsaturatedGain = Math.pow(10, 24 / 20);  // ~15.85
    
    assert.ok(
      gain < unsaturatedGain,
      `Debe saturar: obtenido ${gain}, sin saturar sería ${unsaturatedGain}`
    );
  });
  
  // ─────────────────────────────────────────────────────────────────────────
  // CASO CRÍTICO: Corte mecánico en posición 0
  // El fader en posición 0 desconecta físicamente, ignorando CV
  // ─────────────────────────────────────────────────────────────────────────
  
  it('dial 0 + CV +5V → sigue siendo 0 (corte mecánico)', () => {
    const gain = vcaCalculateGain(0, 5);
    assert.equal(
      gain,
      0,
      'Dial en 0 debe ignorar CV externo (corte mecánico)'
    );
  });
  
  it('dial 0 + CV +100V → sigue siendo 0 (corte mecánico)', () => {
    const gain = vcaCalculateGain(0, 100);
    assert.equal(
      gain,
      0,
      'Dial en 0 debe ignorar cualquier CV (corte mecánico)'
    );
  });
  
  it('dial ligeramente > 0 + CV → funciona normal', () => {
    // dial 0.1 → voltaje ≈ -11.88V
    // Con CV +11V → suma ≈ -0.88V → ganancia pequeña pero no cero
    const gain = vcaCalculateGain(0.1, 11);
    assert.ok(
      gain > 0,
      'Dial > 0 debe permitir CV externo'
    );
  });
});

// =============================================================================
// sliderToDialLinear - Conversión UI lineal
// =============================================================================

describe('voltageConstants - sliderToDialLinear', () => {
  
  it('slider 10 → dial 10 (ganancia 1.0)', () => {
    const dial = sliderToDialLinear(10);
    assert.equal(dial, 10);
  });
  
  it('slider 0 → dial 0 (corte)', () => {
    const dial = sliderToDialLinear(0);
    assert.equal(dial, 0);
  });
  
  it('slider 5 produce dial que da ganancia ≈ 0.5', () => {
    // Con slider 5, queremos ganancia 0.5
    // La función debe devolver un dial que, al pasar por vcaCalculateGain(dial, 0),
    // produzca ganancia ≈ 0.5
    const dial = sliderToDialLinear(5);
    const gain = vcaCalculateGain(dial, 0);
    
    assert.ok(
      Math.abs(gain - 0.5) < 0.01,
      `Slider 5 debe dar ganancia ~0.5, obtenido: ${gain} (dial=${dial})`
    );
  });
  
  it('slider 1 produce dial que da ganancia ≈ 0.1', () => {
    const dial = sliderToDialLinear(1);
    const gain = vcaCalculateGain(dial, 0);
    
    assert.ok(
      Math.abs(gain - 0.1) < 0.01,
      `Slider 1 debe dar ganancia ~0.1, obtenido: ${gain} (dial=${dial})`
    );
  });
  
  it('slider 9 produce dial que da ganancia ≈ 0.9', () => {
    const dial = sliderToDialLinear(9);
    const gain = vcaCalculateGain(dial, 0);
    
    assert.ok(
      Math.abs(gain - 0.9) < 0.01,
      `Slider 9 debe dar ganancia ~0.9, obtenido: ${gain} (dial=${dial})`
    );
  });
  
  it('dial devuelto siempre está en rango [0, 10]', () => {
    for (let s = 0; s <= 10; s += 0.5) {
      const dial = sliderToDialLinear(s);
      assert.ok(dial >= 0 && dial <= 10, `slider ${s} → dial ${dial} fuera de rango`);
    }
  });
  
  it('slider > 10 se clampea a dial 10', () => {
    const dial = sliderToDialLinear(15);
    assert.equal(dial, 10);
  });
  
  it('slider < 0 se clampea a dial 0', () => {
    const dial = sliderToDialLinear(-5);
    assert.equal(dial, 0);
  });
});

// =============================================================================
// vcaCalculateGainLinear - Ganancia con respuesta lineal de UI
// =============================================================================

describe('voltageConstants - vcaCalculateGainLinear', () => {
  
  it('slider 10 sin CV → ganancia 1.0', () => {
    const gain = vcaCalculateGainLinear(10, 0);
    assert.ok(
      Math.abs(gain - 1.0) < 0.001,
      `Esperado 1.0, obtenido: ${gain}`
    );
  });
  
  it('slider 0 sin CV → ganancia 0 (corte)', () => {
    const gain = vcaCalculateGainLinear(0, 0);
    assert.equal(gain, 0);
  });
  
  it('slider 5 sin CV → ganancia ≈ 0.5', () => {
    const gain = vcaCalculateGainLinear(5, 0);
    assert.ok(
      Math.abs(gain - 0.5) < 0.01,
      `Slider 5 debe dar ganancia ~0.5, obtenido: ${gain}`
    );
  });
  
  it('CV externo aplica curva logarítmica normal', () => {
    // Slider 5 da ganancia 0.5 (dial ≈ 9.5)
    // Con +3V de CV debería aumentar la ganancia
    const gainBase = vcaCalculateGainLinear(5, 0);
    const gainWithCV = vcaCalculateGainLinear(5, 3);
    
    assert.ok(
      gainWithCV > gainBase,
      `CV positivo debe aumentar ganancia: sin=${gainBase}, con=${gainWithCV}`
    );
  });
  
  it('corte mecánico (slider=0) ignora CV', () => {
    const gain = vcaCalculateGainLinear(0, 10);
    assert.equal(gain, 0, 'Slider 0 debe ignorar CV');
  });
  
  it('respuesta es más lineal que modo logarítmico', () => {
    // En modo logarítmico, slider 5 da ganancia ~0.001
    // En modo lineal, slider 5 da ganancia ~0.5
    const gainLog = vcaCalculateGain(5, 0);
    const gainLin = vcaCalculateGainLinear(5, 0);
    
    assert.ok(
      gainLin > gainLog * 100,  // Lineal da mucho más volumen a mitad
      `Lineal (${gainLin}) debe ser >> log (${gainLog})`
    );
  });
});