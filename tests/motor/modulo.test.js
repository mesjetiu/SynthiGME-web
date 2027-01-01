// Lo que comparten las pruebas de los módulos del motor (modulo.comparar.mjs)
import { it } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, rmSync, symlinkSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { compilar, salta } from './modulo.comparar.mjs';

it('compila aunque otra prueba quite o renombre su carpeta mientras se mira qué sobra', { skip: salta }, () => {
  const casa = path.join(tmpdir(), 'synthi-modulos'), ya = path.join(casa, `no-esta-${process.pid}`);
  mkdirSync(casa, { recursive: true }); symlinkSync('ya-no-esta', ya);   // sale en la lista y al mirarlo no está
  try { assert.ok(existsSync(compilar({ sabotaje: ['sequencer.h', '#pragma once', `#pragma once\n// ${process.pid}`] }))); } finally { rmSync(ya, { force: true }); }
});
