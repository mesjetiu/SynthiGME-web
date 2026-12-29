// La voz del programa nativo (nativo/voz.h) frente a los worklets de verdad: módulo a módulo, la diferencia a −120 dB del pico o menos. Necesita g++; sin él, se salta y lo dice.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { CASOS, EN_COMUN, MODULOS, TROZOS, comparar, largo, programa, web } from '../../nativo/igual.mjs';
import { control, fabrica } from '../../nativo/fabrica.mjs';

const salta = spawnSync('g++', ['--version']).status === 0 ? false : 'no hay g++ en este ordenador';
test('nativo: la voz suena igual que la web, y en trozos de cualquier tamaño', { skip: salta }, async (t) => {
  const d = mkdtempSync(join(tmpdir(), 'voz-')), bin = join(d, 'igual');
  try {
    execFileSync('bash', ['nativo/compilar.sh', 'igual', d]);
    for (const [nombre, [s, ordenes]] of Object.entries(CASOS)) {
      await t.test(nombre, () => {
        const deWeb = web(ordenes, largo(s)), todos = comparar(deWeb, programa(bin, ordenes, largo(s)));
        assert.ok(todos.at(-1).pico > 0.3, 'no ha sonado nada: así no se compara');
        const mal = todos.find((x) => x.desde >= 0);
        assert.equal(mal, undefined, mal && `el primero que se separa es ${mal.nombre}: ${mal.dB.toFixed(0)} dB, desde la muestra ${mal.desde}`);
      });
    }
    await t.test('en trozos', () => {
      const n = largo(EN_COMUN[0]), entera = programa(bin, EN_COMUN[1], n).filter((_, i) => i % MODULOS.length === MODULOS.length - 1);
      for (const trozo of TROZOS) assert.deepEqual(programa(bin, EN_COMUN[1], n, trozo), entera, `en trozos de ${trozo}, otra cosa`);
    });
  } finally { rmSync(d, { recursive: true, force: true }); }
});
test('nativo: fabrica.h está al día con los números de la web', () => {
  assert.equal(readFileSync('nativo/fabrica.h', 'utf8'), fabrica(), 'node nativo/fabrica.mjs > nativo/fabrica.h');
  // voz.h va en línea recta del 0 al 10 del corte: si la web cambia esa curva, hay que cambiarla allí
  for (const dial of [1, 4.2, 7]) assert.ok(Math.abs(control(dial) - (control(0) + (control(10) - control(0)) * dial / 10)) < 1e-12);
});
