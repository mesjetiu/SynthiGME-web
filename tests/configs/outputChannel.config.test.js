/**
 * Tests para outputChannel.config.js
 * Verifican la estructura y valores de configuración de los Output Channels.
 */

import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import { outputChannelConfig } from '../../src/assets/js/configs/index.js';
import { SUAVIZADO_MANDO_S } from '../../src/assets/js/configs/suavizado.js';

describe('Output Channel Config', () => {
  
  describe('estructura básica', () => {
    it('debe tener schemaVersion 2 (cambio de escala fader)', () => {
      assert.equal(outputChannelConfig.schemaVersion, 2);
    });
    
    it('debe tener count = 8', () => {
      assert.equal(outputChannelConfig.count, 8);
    });
  });
  
  describe('knobs', () => {
    it('debe tener configuración de filter', () => {
      const filter = outputChannelConfig.knobs.filter;
      assert.ok(filter);
      assert.equal(filter.min, -5);
      assert.equal(filter.max, 5);
      assert.equal(filter.initial, 0);
      assert.equal(filter.pixelsForFullRange, 900);
    });
    
    it('debe tener configuración de pan', () => {
      const pan = outputChannelConfig.knobs.pan;
      assert.ok(pan);
      assert.equal(pan.min, -1);
      assert.equal(pan.max, 1);
      assert.equal(pan.initial, 0);
      assert.equal(pan.pixelsForFullRange, 900);
    });
  });
  
  describe('faders', () => {
    it('debe tener configuración de level con escala 0-10', () => {
      const level = outputChannelConfig.faders.level;
      assert.ok(level);
      assert.equal(level.min, 0);
      assert.equal(level.max, 10, 'El fader debe usar escala 0-10 como el dial físico');
      assert.equal(level.initial, 0);
      assert.equal(level.step, 0.01, 'Paso de 0.01 para 1000 posiciones (mayor resolución)');
    });
  });
  
  describe('switches', () => {
    it('debe tener configuración de power', () => {
      const power = outputChannelConfig.switches.power;
      assert.ok(power);
      assert.equal(power.initial, false);
    });
  });
  
  it('los mandos llegan con rampa', () => {
    assert.deepEqual(outputChannelConfig.audio.ramps, { level: SUAVIZADO_MANDO_S, filter: SUAVIZADO_MANDO_S, pan: SUAVIZADO_MANDO_S });
  });

  // Los valores de los planos D100-08 y D100-20: si cambian, que sea a propósito
  it('el circuito es el de las placas', () => {
    const { vca, topes, filtro, salida, pan } = outputChannelConfig.circuito;
    assert.equal(vca.dbPorVoltio, 9);
    assert.equal(vca.ganancia, 0.9);
    assert.deepEqual(topes, { ic5: 10.5, ic6: 10 });
    assert.deepEqual(filtro, { resistencia: 2700, condensador: 47e-9, mando: 10000 });
    assert.deepEqual(salida, { c10: 10e-6, c14: 22e-6, carga: 3600 });
    assert.deepEqual(pan, { rama: 10000, mando: 10000, realimentacion: 33000 });
  });
});
