// Grabar a fichero, con el programa de verdad y sin tarjeta: cada pista, muestra a muestra, lo que da el motor a pasos; y el disco que se atasca, el que se llena y el programa
// matado a medias. Compilado con VIGILAR (memoria en el hilo del sonido: aborta), con una cola de 1,4 s y ficheros de 2 MB, para verlos llenarse. Lo largo: node nativo/grabar.mjs.
import { after, before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { leerWav, ordenes, probar } from '../../nativo/grabar.mjs';
import { tocar } from '../../nativo/vivo.mjs';

const salta = process.platform !== 'linux' ? 'solo en Linux' : spawnSync('g++', ['--version']).status !== 0 ? 'no hay g++ en este ordenador' : false;

describe('grabar a fichero', { skip: salta }, () => {
  let d, programa, grabar, freno;
  before(() => {
    d = mkdtempSync(join(tmpdir(), 'synthi-grabar-')); programa = join(d, 'synthigme-sonido'); grabar = join(d, 'grabar'); freno = join(d, 'freno.so');
    execFileSync('bash', ['nativo/compilar.sh', 'linux', d], { env: { ...process.env, OPCIONES: '-DVIGILAR -DCABEN_GRABANDO=(1u<<20) -DMAXIMO_GRABADO=2000000ull' } });
    execFileSync('g++', ['-std=c++17', '-O2', '-Wall', '-Wextra', '-Werror', '-ffp-contract=off', 'tests/motor/grabar.prueba.cpp', '-o', grabar, '-pthread']);
    execFileSync('gcc', ['-shared', '-fPIC', '-O2', 'tests/nativo/freno.c', '-o', freno, '-ldl']);
  });
  after(() => rmSync(d, { recursive: true, force: true }));
  const carpeta = () => mkdtempSync(join(d, 'va-'));

  it('dieciséis pistas: lo que sale por cada una, sin perder ni una muestra, aunque pase a otro fichero; y lo que suena, igual que sin grabar', async () => {
    const r = await probar(programa, grabar, carpeta(), 2);
    assert.equal(r.codigo, 0, r.mal);
    assert.deepEqual([r.pistas, r.hz, r.bits, r.partes, r.fin.partes], [16, 48000, 16, 2, 2]);
    assert.ok(r.picos.every(x => x > 300) && r.picos[15] === 32768, `hay pistas mudas: ${r.picos}`);
    assert.ok(r.muestras > 1.5 * 48000 && r.muestras === r.fin.muestras, `${r.muestras}`);
    assert.deepEqual([r.distintas, r.calladas, r.fin.faltan, r.suenaDistinto, r.avisos.length], [0, 0, 0, 0, 0]);
  });

  it('la comparación avisa de un solo bit cambiado', async () => assert.equal((await probar(programa, grabar, carpeta(), 1, { estropear: true })).distintas, 1));

  it('con el disco atascado el sonido sigue, se dice cuántas faltan, y lo demás queda en su sitio', async () => {
    const c = carpeta(), f = join(c, 'freno'); setTimeout(() => writeFileSync(f, ''), 1500); setTimeout(() => rmSync(f), 4500);
    const r = await probar(programa, grabar, c, 6, { env: { LD_PRELOAD: freno, FRENO: f } });
    assert.ok(r.fin.faltan > 48000 && r.fin.faltan < 3.5 * 48000, `faltan ${r.fin.faltan}`);
    assert.ok(r.graba.some(x => x.faltan && !x.fin), 'no se ha dicho mientras pasaba');
    assert.deepEqual([r.calladas, r.distintas, r.suenaDistinto], [r.fin.faltan, 0, 0]);
  });

  it('con el disco lleno se dice, y lo que ha cabido se abre', async () => {
    const r = await probar(programa, grabar, carpeta(), 2, { env: { LD_PRELOAD: freno, LLENO: '1000000' } });
    assert.match(r.fin.mal, /space/i); assert.deepEqual([r.distintas, r.calladas, r.suenaDistinto, r.codigo], [0, 0, 0, 0]);
    assert.ok(r.muestras > 20000 && r.muestras === r.fin.muestras, `${r.muestras}`);
  });

  it('matado a medias, el fichero se abre, y le falta menos de un segundo', async () => {
    const c = carpeta(), wav = join(c, 'pistas.wav'); let mato = 0, empezo = 0;
    await tocar(programa, ordenes(wav, 9999), 9999, { cada: (_, __, pid) => { const t = setInterval(() => { if (!empezo) { if (readdirSync(c).length) empezo = Date.now(); } else if (Date.now() - empezo > 2500) { mato = Date.now(); process.kill(pid, 'SIGKILL'); clearInterval(t); } }, 5); } });
    const { m } = leerWav(wav), falta = (mato - empezo) / 1000 - m.length / 16 / 48000;
    assert.ok(mato && falta < 1 && falta > -0.2, `faltan ${falta} s`);
  });

  it('lo que no puede ser, se dice: un fichero que ya está, y otra grabación a la vez', () => {
    const f = join(carpeta(), 'a.wav'); writeFileSync(f, 'mío');
    const dice = (input) => spawnSync(programa, ['--grafo', '--salida', 'nada'], { input, encoding: 'utf8' }).stdout.trim().split('\n').map(x => JSON.parse(x)).filter(x => x.graba !== undefined);
    assert.match(dice(`! graba 2 ${f}\n`)[0].porque, /exist/i);
    const r = dice(`! graba 2 ${f}.wav\n! graba 2 ${f}.2.wav\n`); assert.ok(r.some(x => x.porque === 'ya se está grabando')); assert.equal(r.at(-1).graba.muestras, 0);
  });
});
