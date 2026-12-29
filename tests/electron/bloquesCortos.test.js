/**
 * Los bloques de sonido cortos en el proceso principal (electron/bloquesCortos.cjs): apagados de fábrica, solo en
 * Linux, y sin que un fichero roto impida abrir la aplicación.
 */
import { describe, it, beforeEach, afterEach, mock } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const { BloquesCortos } = createRequire(import.meta.url)('../../electron/bloquesCortos.cjs');

let carpeta, fichero;
beforeEach(() => {
  carpeta = mkdtempSync(join(tmpdir(), 'synthi-bloques-'));
  fichero = join(carpeta, 'bloques-cortos.json');
  mock.method(console, 'error', () => {});
});
afterEach(() => { mock.restoreAll(); rmSync(carpeta, { recursive: true, force: true }); });

/** Con qué se abre Chromium, dado lo que ya traía la línea de órdenes. */
function alAbrir(plataforma = 'linux', dadas = {}) {
  const opciones = { ...dadas };
  new BloquesCortos({ fichero, plataforma }).arrancar({
    hasSwitch: (o) => o in opciones, appendSwitch: (o, v) => { opciones[o] = v; }
  });
  return opciones;
}
const nuevo = (plataforma = 'linux') => new BloquesCortos({ fichero, plataforma });

describe('Los bloques de sonido cortos, al arrancar', () => {
  it('de fábrica, apagados: se abre como siempre, y sin quejarse', () => {
    assert.deepEqual(nuevo().estado(), { posible: true, activo: false });
    assert.deepEqual(alAbrir(), {});
    assert.equal(console.error.mock.callCount(), 0);
  });

  it('pedidos, la próxima vez se abre con 128; quitados, como siempre', () => {
    assert.equal(nuevo().poner(true), '');
    assert.deepEqual(nuevo().estado(), { posible: true, activo: true });
    assert.deepEqual(alAbrir(), { 'audio-buffer-size': '128' });
    assert.equal(nuevo().poner(false), '');
    assert.deepEqual(alAbrir(), {});
  });

  it('con el fichero roto o con basura, como siempre', () => {
    for (const basura of ['', '{"activo":tr', 'null', '[]', '128', '"true"', '{}', '{"activo":"true"}', '{"activo":1}', '\0\x01\xff']) {
      writeFileSync(fichero, basura);
      assert.deepEqual(alAbrir(), {}, JSON.stringify(basura));
      assert.equal(nuevo().estado().activo, false);
    }
    assert.ok(console.error.mock.callCount() > 0, 'lo que no se entiende queda dicho');
    assert.equal(nuevo().poner(true), '');
    assert.deepEqual(alAbrir(), { 'audio-buffer-size': '128' }, 'y se puede volver a pedir');
  });

  it('manda lo que se dé por la línea de órdenes', () => {
    nuevo().poner(true);
    assert.deepEqual(alAbrir('linux', { 'audio-buffer-size': '512' }), { 'audio-buffer-size': '512' });
  });

  it('solo en Linux, aunque el fichero lo pida', () => {
    nuevo().poner(true);
    for (const otra of ['win32', 'darwin']) {
      assert.deepEqual(alAbrir(otra), {});
      assert.deepEqual(nuevo(otra).estado(), { posible: false, activo: false });
      assert.notEqual(nuevo(otra).poner(true), '');
    }
  });

  it('si no se puede apuntar, dice por qué', () => {
    mkdirSync(fichero);
    assert.match(nuevo().poner(true), /EISDIR/);
  });
});

it('en main.cjs va antes de que Electron esté listo', () => {
  const main = readFileSync(new URL('../../electron/main.cjs', import.meta.url), 'utf8');
  const puesto = main.indexOf('bloquesCortos.arrancar(app.commandLine)');
  assert.ok(puesto > 0 && puesto < main.indexOf('app.whenReady()'));
});
