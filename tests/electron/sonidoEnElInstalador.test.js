/**
 * El programa de sonido, dentro de los instaladores de Linux y solo de ellos: donde lo busca la aplicación, y compilado
 * antes de empaquetar. Si falta, electron-builder solo avisa.
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { cpSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { compilarSonido, esParaLinux } from '../../scripts/compilar-sonido.mjs';

const { SonidoNativo } = createRequire(import.meta.url)('../../electron/sonidoNativo.cjs');
const { build } = JSON.parse(readFileSync('package.json', 'utf8'));
const args = (texto) => texto.split(' ').filter(Boolean);

/** Un `spawnSync` de mentira: apunta lo que se le pide y falla en lo que se le diga. */
const deMentira = (falla) => {
  const pedido = [];
  return { pedido, spawn: (que, con) => { pedido.push([que, ...con].join(' ')); return { status: que === falla ? 1 : 0 }; } };
};

describe('el programa de sonido en los instaladores', () => {
  it('va en los de Linux, y en ningún otro', () => {
    assert.equal(build.linux.extraResources.length, 1);
    for (const otro of [build, build.win, build.mac]) assert.doesNotMatch(JSON.stringify(otro.extraResources ?? ''), /sonido/);
  });

  it('sale de donde lo deja compilar.sh, y queda donde lo busca la aplicación', () => {
    const [{ from, to }] = build.linux.extraResources;
    assert.equal(from, 'nativo/salida/synthigme-sonido');
    assert.match(readFileSync('nativo/compilar.sh', 'utf8'), /\$aqui\/salida\}.*[\s\S]*linux\) .*"\$fuera\/synthigme-sonido"/);
    const recursos = mkdtempSync(join(tmpdir(), 'recursos-'));
    try {
      cpSync('package.json', join(recursos, to));
      assert.equal(new SonidoNativo({ env: {}, recursos, plataforma: 'linux' }).programa, join(recursos, to));
    } finally { rmSync(recursos, { recursive: true, force: true }); }
  });

  it('se sabe cuándo hay algo para Linux', () => {
    for (const si of ['--linux', '--linux --win', '--linux deb', '-l', '-wl', '']) assert.ok(esParaLinux(args(si), 'linux'), si);
    for (const no of ['--win', '-w', '--mac']) assert.ok(!esParaLinux(args(no), 'linux'), no);
    assert.ok(!esParaLinux([], 'win32'));
  });

  it('se compila antes de empaquetar; para Windows, nada', () => {
    const linux = deMentira(), win = deMentira();
    assert.equal(compilarSonido(['--linux'], { plataforma: 'linux', arch: 'x64', spawn: linux.spawn }), true);
    assert.equal(linux.pedido.at(-1), 'bash nativo/compilar.sh linux');
    assert.equal(compilarSonido(['--win'], { plataforma: 'linux', arch: 'x64', spawn: win.spawn }), false);
    assert.deepEqual(win.pedido, []);
    const guion = readFileSync('scripts/electron-build.mjs', 'utf8');
    const compila = guion.indexOf('compilarSonido(process.argv'), empaqueta = guion.indexOf('npx electron-builder');
    assert.ok(compila > 0 && compila < empaqueta);
  });

  it('si no se puede compilar, la construcción falla y dice por qué', () => {
    const con = (falla, args = ['--linux'], plataforma = 'linux') => () => compilarSonido(args, { plataforma, arch: 'x64', spawn: deMentira(falla).spawn });
    assert.throws(con('g++'), /no hay g\+\+/);
    assert.throws(con('bash'), /no se ha podido compilar/);
    assert.throws(con(null, ['--linux', '--arm64']), /se ha pedido --arm64/);
    assert.throws(con(null, ['--linux'], 'darwin'), /solo se compila desde Linux/);
  });
});
