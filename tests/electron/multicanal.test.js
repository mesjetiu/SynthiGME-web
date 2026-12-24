/**
 * El multicanal sin programa nativo: el servidor de sonido que arranca la aplicación
 * (electron/multicanal.cjs), con un pipewire-pulse de mentira, y las tomas que ve la página.
 */
import { describe, it, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const { Multicanal, configuracion } = createRequire(import.meta.url)('../../electron/multicanal.cjs');
const hasta = async (f) => { for (let i = 0; i < 100; i++) { if (f()) return true; await new Promise(r => setTimeout(r, 20)); } return false; };

describe('El servidor de sonido del multicanal', { skip: process.platform !== 'linux' }, () => {
  let sitio, viejo, errores;
  const aqui = () => readdirSync(sitio).filter(n => n.startsWith('synthigme-'));
  const nuevo = (opciones) => new Multicanal({ fichero: join(sitio, 'multicanal.json'), version: '1', ...opciones });
  /** Un programa que hace de pipewire-pulse: `cuerpo` recibe la carpeta en $D. */
  const programa = (cuerpo) => writeFileSync(join(sitio, 'pipewire-pulse'), `#!/bin/sh\nD=$(dirname "$2")\n${cuerpo}\n`, { mode: 0o755 });

  beforeEach(() => {
    sitio = mkdtempSync(join(tmpdir(), 'synthi-pw-'));
    viejo = { ...process.env };
    Object.assign(process.env, { PATH: `${sitio}:${process.env.PATH}`, PIPEWIRE_RUNTIME_DIR: sitio });
    writeFileSync(join(sitio, 'pipewire-0'), '');
    programa(': > "$D/pulse"; exec sleep 30');
    errores = console.error;
    console.error = () => {};
  });
  afterEach(() => {
    console.error = errores;
    for (const k of ['PATH', 'PIPEWIRE_RUNTIME_DIR', 'PULSE_SERVER']) {
      if (viejo[k] === undefined) delete process.env[k]; else process.env[k] = viejo[k];
    }
    rmSync(sitio, { recursive: true, force: true });
  });

  it('si no se ha pedido, no arranca nada ni le cambia el sonido a Chromium', () => {
    const m = nuevo();
    assert.equal(m.arrancar(), false);
    assert.deepEqual([m.estado(), aqui(), process.env.PULSE_SERVER], [{ posible: true, activo: false }, [], viejo.PULSE_SERVER]);
  });

  it('pedido, arranca antes de seguir; y al parar no queda nada', async () => {
    const m = nuevo();
    m.pedir(true);
    assert.equal(m.arrancar(), true);
    const [carpeta] = aqui();
    assert.equal(process.env.PULSE_SERVER, `unix:${join(sitio, carpeta, 'pulse')}`);
    assert.deepEqual(m.estado(), { posible: true, activo: true });
    m.parar();
    assert.ok(await hasta(() => !aqui().length), 'la carpeta se borra cuando el servidor ha muerto');
  });

  it('si el servidor se para solo, avisa', async () => {
    programa(': > "$D/pulse"; sleep 0.2');
    let caido = false;
    const m = nuevo({ alCaer: () => { caido = true; } });
    m.pedir(true);
    m.arrancar();
    assert.ok(await hasta(() => caido));
    assert.equal(m.estado().activo, false);
  });

  it('si no sirve, no se vuelve a intentar hasta la próxima versión', () => {
    const m = nuevo();
    m.pedir(true);
    m.fallo('no aparecen las tarjetas');
    assert.deepEqual([nuevo().estado().posible, nuevo().arrancar()], [false, false]);
    assert.equal(nuevo({ version: '2' }).estado().posible, true);
  });

  it('sin PipeWire no se ofrece', () => {
    rmSync(join(sitio, 'pipewire-0'));
    assert.equal(nuevo().estado().posible, false);
  });
});

describe('Las tomas del multicanal', () => {
  it('la configuración pone las dieciséis salidas y las doce entradas, y las tarjetas que busca la página', async () => {
    const texto = configuracion('/x');
    const listas = [...texto.matchAll(/node\.channel-names=?\s*=?\s*\\?"\[ ([^\]]+) \]/g)].map(m => m[1].split(', '));
    assert.deepEqual(listas.map(l => l.length).sort(), [4, 8, 8, 8].sort());
    assert.equal(new Set(listas.flat()).size, 28);
    const pagina = readFileSync(new URL('../../src/assets/js/multicanal.js', import.meta.url), 'utf8');
    for (const [, nombre] of pagina.matchAll(/'(SynthiGME [^']+)'/g)) assert.ok(texto.includes(nombre), nombre);
  });
});
