// El programa nativo (nativo/), por dentro y sin tarjeta: las órdenes, el generador y el recuento. Necesita g++; sin él, se salta y lo dice.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const hayCompilador = spawnSync('g++', ['--version']).status === 0;
test('nativo: órdenes, generador, cola y recuento', { skip: hayCompilador ? false : 'no hay g++ en este ordenador' }, () => {
  const d = mkdtempSync(join(tmpdir(), 'nativo-'));
  try {
    execFileSync('bash', ['nativo/compilar.sh', 'prueba', d]);
    const r = spawnSync(join(d, 'prueba'), { encoding: 'utf8' });
    assert.equal(r.status, 0, r.stdout);
  } finally { rmSync(d, { recursive: true, force: true }); }
});
