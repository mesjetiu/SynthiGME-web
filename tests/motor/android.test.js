// La prueba de Android (motor/android/prueba.h), en el PC: la misma grabación tocada en directo, con el taller en su hilo y una salida de mentira
// que pide de 192 en 192. Al paso suena como el lector; deprisa, con tres copias y en bucle, ni pide memoria al sonar ni se la deja.
import { after, before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { grabacion } from '../../motor/apunta/grabacion.js';

const salta = spawnSync('g++', ['--version']).status !== 0 ? 'no hay g++ en este ordenador' : false;

describe('la prueba de Android, en el PC', { skip: salta }, () => {
  let carpeta, organo;
  before(() => {
    carpeta = mkdtempSync(join(tmpdir(), 'synthi-android-'));
    const { status, stderr } = spawnSync('bash', [new URL('../../motor/compilar.sh', import.meta.url).pathname, 'android', carpeta], { encoding: 'utf8' });
    assert.equal(status, 0, stderr);
    organo = join(carpeta, 'organo.txt'); writeFileSync(organo, grabacion('organo'));
  });
  after(() => rmSync(carpeta, { recursive: true, force: true }));
  const tocar = (...mas) => {
    const { status, stdout, stderr } = spawnSync(join(carpeta, 'android'), [organo, ...mas], { encoding: 'utf8' });
    assert.equal(status, 0, stderr);
    return JSON.parse(stdout);
  };

  // La huella es la del lector (lector.test.js): cada tanda entra en su bloque, ni antes ni después. Saboteada (un bloque tarde), +4,5 dB
  it('al paso, organo entero suena como en el lector, muestra a muestra', () => {
    const f = join(carpeta, 'paso.f32'), r = tocar('1', '16', '0', f);
    assert.equal(r.tardePeor, 0); assert.equal(r.fugas, 0);
    const juntos = new Float32Array(readFileSync(f).buffer.slice(0)), n = juntos.length / 2, uno = new Float32Array(2 * n);
    for (let i = 0; i < n; i++) { uno[i] = juntos[2 * i]; uno[n + i] = juntos[2 * i + 1]; }
    assert.equal(createHash('sha256').update(Buffer.from(uno.buffer)).digest('hex'), '51d1588fb13d5707003b98ddce504f9387b104b0e5d18e6cd7924b3b570b260e');
  });

  it('tres copias en bucle, ocho veces más deprisa que el reloj: sin pedir memoria al sonar, sin perder cuentas ni memoria', () => {
    const r = tocar('3', '40', '8');
    assert.equal(r.vueltas, 9, 'cada copia empieza dos veces más después de la primera');
    assert.equal(r.perdidas, 0); assert.equal(r.fugas, 0);
    assert.ok(r.ordenes > 1000, `${r.ordenes} tandas`);
    assert.ok(r.pico > 0 && r.pico < 3e-4, `pico ${r.pico}: tres copias a −80 dB`);
  });
});
