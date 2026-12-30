/**
 * La consola del navegador deja vivo lo que se le escribe: sus últimos mil mensajes, o todos si hay un guion conectado.
 * Con el registro de desarrollo, abrir un sonido o deshacer escribe el patch entero, y el mono (design/mono) vio subir la memoria sin parar.
 * Lo publicado solo escribe errores, y el mono ha de medir eso mismo.
 */
import { describe, it, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createLogger, LogLevel } from '../../src/assets/js/utils/logger.js';
import { VIGILAR } from '../../design/mono/dentro.mjs';

describe('Lo que se queda en la consola', () => {
  const nombres = ['window', 'AudioNode', 'addEventListener'], antes = nombres.map(k => Object.getOwnPropertyDescriptor(globalThis, k)), { log, warn, error } = console;
  after(() => {
    Object.assign(console, { log, warn, error });
    nombres.forEach((k, i) => (antes[i] ? Object.defineProperty(globalThis, k, antes[i]) : delete globalThis[k]));
  });

  it('lo publicado, la web y el escritorio, se compila para escribir solo los errores', async () => {
    const lee = (f) => readFile(new URL(`../../scripts/${f}`, import.meta.url), 'utf8');
    assert.equal((await lee('build.mjs')).match(/__LOG_LEVEL__: '(\d)'/)?.[1], String(LogLevel.ERROR));
    assert.match(await lee('electron-build.mjs'), /scripts\/build\.mjs/);
  });

  it('el mono mide con ese registro: un patch no llega a la consola, y un error sí', () => {
    globalThis.window = { AudioWorkletNode: class {} };
    globalThis.AudioNode = class { connect() {} };
    globalThis.addEventListener = () => {};
    VIGILAR();
    const escrito = [];
    console.log = console.warn = (...x) => escrito.push(x);
    console.error = (...x) => escrito.push(x);
    const registro = createLogger('Prueba');
    registro.info('applyPatch called with:', { modules: {} });
    registro.warn('aviso', { modules: {} });
    assert.equal(escrito.length, 0);
    registro.error('un error');
    assert.equal(escrito.length, 1);
  });
});
