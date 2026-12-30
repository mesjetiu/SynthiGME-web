// `listo` dice el bloque que pide la tarjeta. Con JACK, y un PipeWire que lo tenga forzado, no es el que se le ha pedido:
// aquí, con una biblioteca de JACK de mentira que contesta 128 y luego pide 1024.
import { it } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const deVerdad = ['/usr/lib/x86_64-linux-gnu', '/usr/lib/aarch64-linux-gnu', '/usr/lib64'].some(d => existsSync(`${d}/pipewire-0.3/jack/libjack.so.0`));
const salta = process.platform !== 'linux' ? 'solo en Linux'
  : spawnSync('g++', ['--version']).status !== 0 ? 'no hay g++ en este ordenador'
    : deVerdad ? 'aquí hay un PipeWire de verdad, y el programa lo busca antes' : false;

it('el bloque que dice es el que hay, no el pedido', { skip: salta }, () => {
  const d = mkdtempSync(join(tmpdir(), 'synthi-bloque-'));
  try {
    execFileSync('bash', ['nativo/compilar.sh', 'linux', d]);
    execFileSync('g++', ['-std=c++17', '-shared', '-fPIC', '-pthread', 'tests/nativo/jackDeMentira.cpp', '-o', join(d, 'libjack.so.0')]);
    const dice = (opciones, env = {}) => spawnSync(join(d, 'synthigme-sonido'), ['--bloque', '128', ...opciones],
      { input: 'cuentas\nfin\n', encoding: 'utf8', env: { ...process.env, LD_LIBRARY_PATH: d, ...env } }).stdout.trim().split('\n').map(l => JSON.parse(l));

    const [{ listo }, { cuentas }] = dice(['--salida', 'jack']);
    assert.deepEqual([listo.por, listo.bloque, cuentas.bloque], ['JACK', 1024, 1024]);

    const [{ aviso }, parado] = dice(['--salida', 'jack'], { JACK_PARADO: '1' });
    assert.match(aviso, /no ha pedido sonido/);
    assert.equal(parado.listo.bloque, 128);

    assert.equal(dice(['--salida', 'nada'])[0].listo.bloque, 128);
  } finally {
    rmSync(d, { recursive: true, force: true });
  }
});
