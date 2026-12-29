// Bajar miniaudio en nativo/compilar.sh, con un curl y un g++ de mentira: dos compilaciones a la vez no se pisan, y si
// falla sale con error y no deja restos.
import { it, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const linux = process.platform === 'linux';
const guion = readFileSync(new URL('../../nativo/compilar.sh', import.meta.url), 'utf8');
let carpeta;
beforeEach(() => { carpeta = mkdtempSync(join(tmpdir(), 'synthi-compilar-')); mkdirSync(join(carpeta, 'bin')); });
afterEach(() => rmSync(carpeta, { recursive: true, force: true }));

const programa = (nombre, cuerpo) => writeFileSync(join(carpeta, 'bin', nombre), `#!/bin/sh\n${cuerpo}\n`, { mode: 0o755 });
/** Lo que baja el curl de mentira, y si acaba bien */
function preparar(cuerpo) {
  writeFileSync(join(carpeta, 'compilar.sh'), guion.replace(/SUMA=\w+/, `SUMA=${createHash('sha256').update('entero').digest('hex')}`));
  programa('g++', 'exit 0');
  programa('curl', cuerpo);
}
const compilar = () => new Promise(r => {
  const p = spawn('bash', [join(carpeta, 'compilar.sh'), 'linux'], { env: { ...process.env, PATH: `${join(carpeta, 'bin')}:${process.env.PATH}` } });
  let dicho = '';
  p.stderr.on('data', (d) => { dicho += d; });
  p.on('close', (codigo) => r({ codigo, dicho }));
});
const terceros = () => readdirSync(join(carpeta, 'terceros'));

it('dos a la vez acaban bien las dos', { skip: !linux }, async () => {
  // La primera en llegar espera a que la otra también esté bajando
  preparar('printf ent > "$3"; : > "$3.aqui"; n=0; while [ "$(ls "$(dirname "$3")" | grep -c aqui)" -lt 2 ] && [ $n -lt 50 ]; do sleep 0.1; n=$((n+1)); done; sleep 0.2; rm -f "$3.aqui"; printf ero >> "$3"');
  for (const r of await Promise.all([compilar(), compilar()])) assert.deepEqual(r, { codigo: 0, dicho: '' });
  assert.deepEqual(terceros(), ['miniaudio.h']);
});

it('si se corta, o no es lo que tenía que ser, sale con error y sin restos', { skip: !linux }, async () => {
  preparar('printf medio > "$3"; exit 22');
  const cortado = await compilar();
  assert.equal(cortado.codigo, 1);
  assert.match(cortado.dicho, /No se ha podido bajar miniaudio/);
  assert.deepEqual(terceros(), []);
  preparar('printf otro > "$3"');
  assert.notEqual((await compilar()).codigo, 0);
  assert.deepEqual(terceros(), []);
  assert.ok(!existsSync(join(carpeta, 'salida', 'synthigme-sonido')));
});
