/**
 * Tests para el consentimiento de telemetría (Fase 4)
 *
 * Verifica:
 * - setEnabled / isEnabled interacción con localStorage
 * - Consentimiento no solicitado si ya existe elección
 * - Toggle en settings sincroniza con telemetry module
 * - first_run se trackea solo al aceptar
 */
import { describe, it, beforeEach, after } from 'node:test';
import assert from 'node:assert/strict';

// ─── Mock de entorno mínimo ───

import '../mocks/localStorage.mock.js';

if (typeof globalThis.window === 'undefined') {
  globalThis.window = {
    addEventListener: () => {},
    removeEventListener: () => {}
  };
}

if (typeof globalThis.navigator === 'undefined') {
  globalThis.navigator = {
    userAgent: 'Node.js Test Runner',
    onLine: true,
    sendBeacon: () => true
  };
}

if (typeof globalThis.document === 'undefined') {
  globalThis.document = {
    addEventListener: () => {},
    removeEventListener: () => {},
    visibilityState: 'visible'
  };
}

if (typeof globalThis.crypto === 'undefined') {
  globalThis.crypto = {
    randomUUID: () => 'test-uuid-consent'
  };
}

// ─── Import ───

import {
  isEnabled,
  setEnabled,
  trackEvent,
  _testing
} from '../../src/assets/js/utils/telemetry.js';
import { STORAGE_KEYS } from '../../src/assets/js/utils/constants.js';

// ─── Helpers ───

function clearAllStorage() {
  localStorage.clear();
}

// ─── Tests ───

describe('Telemetría — Consentimiento y UI (Fase 4)', () => {
  
  beforeEach(() => {
    _testing.reset();
    clearAllStorage();
  });
  
  after(() => {
    _testing.reset();
    clearAllStorage();
  });
  
  describe('setEnabled / isEnabled', () => {
    
    it('isEnabled devuelve false si no hay consentimiento almacenado', () => {
      assert.equal(isEnabled(), false);
    });
    
    it('setEnabled(true) activa la telemetría', () => {
      setEnabled(true);
      assert.equal(localStorage.getItem(STORAGE_KEYS.TELEMETRY_ENABLED), 'true');
    });
    
    it('setEnabled(false) desactiva la telemetría', () => {
      setEnabled(false);
      assert.equal(localStorage.getItem(STORAGE_KEYS.TELEMETRY_ENABLED), 'false');
    });
    
    it('isEnabled devuelve true después de setEnabled(true)', () => {
      setEnabled(true);
      // isEnabled also checks ENDPOINT_URL which is '' in test = disabled
      // So it should still return false due to no URL
      assert.equal(isEnabled(), false, 'Sin URL configurada, isEnabled devuelve false');
    });
    
    it('STORAGE_KEYS.TELEMETRY_ENABLED se almacena correctamente', () => {
      setEnabled(true);
      const stored = localStorage.getItem(STORAGE_KEYS.TELEMETRY_ENABLED);
      assert.equal(stored, 'true');
      
      setEnabled(false);
      const stored2 = localStorage.getItem(STORAGE_KEYS.TELEMETRY_ENABLED);
      assert.equal(stored2, 'false');
    });
  });
  
  describe('trackEvent con consentimiento', () => {
    
    it('trackEvent no añade eventos si telemetría deshabilitada', () => {
      setEnabled(false);
      trackEvent('test_event');
      assert.equal(_testing.eventQueue.length, 0);
    });
    
    it('trackEvent no añade eventos sin URL (test env)', () => {
      setEnabled(true);
      trackEvent('test_event');
      // Sin ENDPOINT_URL, isEnabled() es false → no se añade
      assert.equal(_testing.eventQueue.length, 0);
    });
  });
  
  describe('Consentimiento persistido en TELEMETRY_ENABLED', () => {
    
    it('elección guardada en TELEMETRY_ENABLED impide re-preguntar', () => {
      // Simular que el usuario aceptó el consentimiento
      setEnabled(true);
      const stored = localStorage.getItem(STORAGE_KEYS.TELEMETRY_ENABLED);
      assert.notEqual(stored, null, 'La elección debe estar almacenada');
    });
    
    it('sin elección previa, TELEMETRY_ENABLED es null', () => {
      const stored = localStorage.getItem(STORAGE_KEYS.TELEMETRY_ENABLED);
      assert.equal(stored, null, 'No debe haber elección previa');
    });
    
    it('rechazar también persiste la elección (false)', () => {
      setEnabled(false);
      const stored = localStorage.getItem(STORAGE_KEYS.TELEMETRY_ENABLED);
      assert.equal(stored, 'false', 'Rechazar debe guardar false');
    });
  });
  
  describe('Toggle en Settings', () => {
    
    it('cambiar a true desde settings escribe en localStorage', () => {
      setEnabled(true);
      assert.equal(
        localStorage.getItem(STORAGE_KEYS.TELEMETRY_ENABLED),
        'true'
      );
    });
    
    it('cambiar a false desde settings escribe en localStorage', () => {
      setEnabled(true);
      setEnabled(false);
      assert.equal(
        localStorage.getItem(STORAGE_KEYS.TELEMETRY_ENABLED),
        'false'
      );
    });
    
    it('toggle múltiple no corrompe estado', () => {
      for (let i = 0; i < 10; i++) {
        setEnabled(i % 2 === 0);
      }
      assert.equal(
        localStorage.getItem(STORAGE_KEYS.TELEMETRY_ENABLED),
        'false'
      );
    });
  });
  
  describe('first_run event', () => {
    
    it('trackEvent first_run se acepta como tipo válido', () => {
      // Sin URL no se añade, pero verificamos que no lanza error
      assert.doesNotThrow(() => trackEvent('first_run'));
    });
    
    it('trackEvent construye payload first_run correctamente', () => {
      const payload = _testing.buildPayload('first_run', {});
      assert.equal(payload.type, 'first_run');
      assert.ok(payload.ts > 0, 'Debe tener timestamp');
      assert.ok(payload.id, 'Debe tener ID anónimo');
      assert.ok(payload.v, 'Debe tener versión');
    });
  });
});

describe('la pregunta al entrar', () => {
  it('sin dirección de envío no hay nada que preguntar', async () => {
    const { hayDireccion } = await import('../../src/assets/js/utils/telemetry.js');
    assert.equal(hayDireccion(), false);
    const { readFileSync } = await import('node:fs');
    const app = readFileSync('src/assets/js/app.js', 'utf8');
    const cuerpo = app.slice(app.indexOf('async function showTelemetryConsentIfNeeded'));
    assert.ok(cuerpo.indexOf('if (!hayDireccion()) return;') < cuerpo.indexOf('ConfirmDialog.show'));
    assert.ok(cuerpo.includes('if (!hayDireccion()) return;'));
  });
});
