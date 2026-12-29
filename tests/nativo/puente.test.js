// El programa de verdad, sin tarjeta, manejado por el puente de la aplicación (electron/sonidoNativo.cjs).
import { it } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const { SonidoNativo } = createRequire(import.meta.url)('../../electron/sonidoNativo.cjs');
const salta = process.platform !== 'linux' ? 'solo en Linux' : spawnSync('g++', ['--version']).status === 0 ? false : 'no hay g++ en este ordenador';
const espera = (ms) => new Promise(r => setTimeout(r, ms));
const sigue = (pid) => { try { process.kill(pid, 0); return true; } catch { return false; } };

it('arranca, toca dos notas con la voz del Synthi, y no queda nada', { skip: salta }, async () => {
  const d = mkdtempSync(join(tmpdir(), 'synthi-puente-'));
  const errores = console.error, dicho = [], caidas = [];
  console.error = (...a) => dicho.push(a.join(' '));
  try {
    execFileSync('bash', ['nativo/compilar.sh', 'linux', d]);
    const env = { ...process.env, SYNTHIGME_SONIDO: join(d, 'synthigme-sonido'), SYNTHIGME_SONIDO_OPCIONES: '--salida nada' };
    const s = new SonidoNativo({ env, alCaer: (m) => caidas.push(m) });
    for (const parar of ['parar', 'pararYa']) {
      assert.equal(await s.encender(), true, caidas.join());
      const { pid, stdout } = s.actual.proceso;
      let oido = '';
      stdout.on('data', (t) => { oido += t; });
      for (const orden of ['nivel 0', 'nivel 0.2', 'nota 60 100', 'nota 64 100', 'fuera 60', 'fuera 64', 'cuentas']) s.ordenar(orden);
      for (let i = 0; i < 100 && !oido.includes('cuentas'); i++) await espera(20);
      assert.match(oido, /"cuentas"/);
      s[parar]();
      for (let i = 0; i < 100 && sigue(pid); i++) await espera(20);
      assert.equal(sigue(pid), false);
    }
    assert.deepEqual([dicho, caidas], [[], []], 'ni un aviso: entiende todo lo que se le manda');

    const mal = new SonidoNativo({ env: { ...env, SYNTHIGME_SONIDO_OPCIONES: '--salida ninguna' }, alCaer: (m) => caidas.push(m) });
    assert.equal(await mal.encender(), false);
    assert.deepEqual(caidas, ['la salida es sola, jack, mini o nada']);
  } finally {
    console.error = errores;
    rmSync(d, { recursive: true, force: true });
  }
});
