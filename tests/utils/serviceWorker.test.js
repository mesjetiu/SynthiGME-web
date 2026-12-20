import { describe, it, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { registerServiceWorker } from '../../src/assets/js/utils/serviceWorker.js';

describe('registerServiceWorker: solo donde hace falta', () => {
  const antes = {};
  let registros;

  beforeEach(() => {
    for (const k of ['window', 'navigator']) antes[k] = Object.getOwnPropertyDescriptor(globalThis, k);
    registros = [];
    const serviceWorker = {
      addEventListener() {},
      register: async (url) => { registros.push(url); return { addEventListener() {} }; }
    };
    Object.defineProperty(globalThis, 'navigator', { configurable: true, value: { serviceWorker } });
    Object.defineProperty(globalThis, 'window', { configurable: true, value: {} });
  });

  afterEach(() => {
    for (const k of ['window', 'navigator']) {
      if (antes[k]) Object.defineProperty(globalThis, k, antes[k]);
      else delete globalThis[k];
    }
  });

  it('en la web se registra', () => {
    registerServiceWorker();
    assert.deepEqual(registros, ['./sw.js']);
  });

  it('en Electron no', () => {
    window.oscAPI = {};
    registerServiceWorker();
    assert.deepEqual(registros, []);
  });

  it('dentro del envoltorio de Android no', () => {
    window.Capacitor = { isNativePlatform: () => true };
    registerServiceWorker();
    assert.deepEqual(registros, []);
  });

  it('con Capacitor cargado en un navegador corriente, sí', () => {
    window.Capacitor = { isNativePlatform: () => false };
    registerServiceWorker();
    assert.deepEqual(registros, ['./sw.js']);
  });
});
