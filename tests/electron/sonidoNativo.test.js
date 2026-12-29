/**
 * El puente con el programa que suena (electron/sonidoNativo.cjs), con uno de mentira. Pase lo que pase se
 * sabe el motivo, se dice una sola vez y no queda nada vivo.
 */
import { describe, it, before, after, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { createRequire } from 'node:module';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { PassThrough } from 'node:stream';

const { SonidoNativo } = createRequire(import.meta.url)('../../electron/sonidoNativo.cjs');
const espera = (ms) => new Promise(r => setTimeout(r, ms));
const LISTO = '{"listo":{"por":"nada","hz":48000,"bloque":128}}\n';

/** Un programa de mentira. Con `terco`, no se va aunque se le pida. */
function deMentira({ terco = false } = {}) {
  const p = Object.assign(new EventEmitter(), {
    pid: 999999999, vivo: true, recibido: '', stdin: new PassThrough(), stdout: new PassThrough(),
    di: (t) => p.stdout.write(t),
    morir(codigo, senal = null) {
      if (!p.vivo) return;
      p.vivo = false;
      p.emit('exit', codigo, senal);
      p.stdout.end();
      setImmediate(() => p.emit('close', codigo, senal));
    },
    kill: (senal) => { p.matado = senal; p.morir(null, senal); }
  });
  p.stdin.on('data', (d) => { p.recibido += d; if (!terco && /^fin$/m.test(p.recibido)) p.morir(0); });
  return p;
}

let carpeta, programa, errores;
before(() => {
  carpeta = mkdtempSync(join(tmpdir(), 'synthi-sonido-'));
  programa = join(carpeta, 'synthigme-sonido');
  writeFileSync(programa, '');
});
after(() => rmSync(carpeta, { recursive: true, force: true }));
beforeEach(() => { errores = console.error; console.error = () => {}; });
afterEach(() => { console.error = errores; });

function puente({ env = {}, terco, ...opciones } = {}) {
  const caidas = [], lanzados = [];
  const s = new SonidoNativo({
    env: { SYNTHIGME_SONIDO: programa, ...env }, plataforma: 'linux', recursos: carpeta, plazo: 60, gracia: 40,
    alCaer: (m) => caidas.push(m),
    spawn: (...args) => { const p = deMentira({ terco }); lanzados.push(Object.assign(p, { args })); return p; },
    ...opciones
  });
  return { s, caidas, lanzados };
}
async function enMarcha(opciones) {
  const x = puente(opciones);
  const encendido = x.s.encender();
  x.lanzados[0].di(LISTO);
  assert.equal(await encendido, true);
  return { ...x, p: x.lanzados[0] };
}

describe('Dónde está el programa', () => {
  it('fuera de Linux, o si no está, no se puede; y encenderlo dice por qué', async () => {
    assert.deepEqual(puente({ plataforma: 'win32' }).s.estado(), { posible: false });
    const { s, caidas, lanzados } = puente({ env: { SYNTHIGME_SONIDO: join(carpeta, 'otro') } });
    assert.deepEqual(s.estado(), { posible: false });
    assert.equal(await s.encender(), false);
    assert.deepEqual([caidas, lanzados], [['no está el programa'], []]);
  });

  it('el de SYNTHIGME_SONIDO y, si no, el que va con la aplicación', () => {
    assert.equal(puente().s.programa, programa);
    const recursos = join(carpeta, 'recursos');
    mkdirSync(join(recursos, 'nativo'), { recursive: true });
    const suyo = join(recursos, 'nativo', 'synthigme-sonido');
    writeFileSync(suyo, '');
    assert.equal(puente({ env: { SYNTHIGME_SONIDO: undefined }, recursos }).s.programa, suyo);
  });

  it('se lanza con el entorno que se le dio, sin las bibliotecas del AppImage, y con sus opciones', async () => {
    const { s, p } = await enMarcha({ env: { LD_LIBRARY_PATH: '/x', PULSE_SERVER: 'el-suyo', SYNTHIGME_SONIDO_OPCIONES: '--salida  nada' } });
    const [que, args, { env }] = p.args;
    assert.deepEqual([que, args], [programa, ['--bloque', '128', '--salida', 'nada']]);
    assert.deepEqual([env.PULSE_SERVER, 'LD_LIBRARY_PATH' in env], ['el-suyo', false]);
    s.parar();
  });
});

describe('En marcha', () => {
  it('hasta que no dice listo no recibe nada; luego, la voz del Synthi y las órdenes en su orden', async () => {
    const { s, lanzados: [p], ...x } = (() => { const y = puente(); y.promesa = y.s.encender(); return y; })();
    s.ordenar('nota 60 100');
    p.di(LISTO.slice(0, 9));
    p.di(LISTO.slice(9));
    assert.equal(await x.promesa, true);
    s.ordenar('nota 62 100');
    s.ordenar('fuera 62');
    s.ordenar('nota 1\nfin');
    assert.equal(p.recibido, 'motor synthi\nnota 62 100\nfuera 62\n');
    s.parar();
  });

  it('pedirlo dos veces no arranca dos', async () => {
    const { s, lanzados } = await enMarcha();
    assert.equal(await s.encender(), true);
    assert.equal(lanzados.length, 1);
    s.parar();
  });
});

describe('Cuando algo va mal, se dice una vez y no queda nada vivo', () => {
  const comprobar = async ({ s, caidas, p }, motivo) => {
    await espera(80);
    assert.equal(caidas.length, 1, `se dice una vez: ${caidas}`);
    assert.match(caidas[0], motivo);
    assert.equal(p.vivo, false);
    s.ordenar('nota 60 100');
    assert.doesNotMatch(p.recibido, /nota/);
  };

  it('no contesta a tiempo', async () => {
    const x = puente({ terco: true });
    assert.equal(await x.s.encender(), false);
    await comprobar({ ...x, p: x.lanzados[0] }, /a tiempo/);
    assert.equal(x.lanzados[0].matado, 'SIGKILL');
  });

  it('contesta error: el motivo es el suyo, no el código con que sale', async () => {
    const x = puente();
    const encendido = x.s.encender();
    x.lanzados[0].di('{"error":"no se abre la tarjeta"}\n');
    x.lanzados[0].morir(2);
    assert.equal(await encendido, false);
    await comprobar({ ...x, p: x.lanzados[0] }, /^no se abre la tarjeta$/);
  });

  it('no se puede ejecutar', async () => {
    const x = puente();
    const encendido = x.s.encender();
    const [p] = x.lanzados;
    p.pid = undefined;
    p.vivo = false;
    p.emit('error', new Error('spawn EACCES'));
    assert.equal(await encendido, false);
    await comprobar({ ...x, p }, /EACCES/);
    const y = puente({ spawn: () => { throw new Error('spawn EMFILE'); } });
    assert.equal(await y.s.encender(), false);
    assert.deepEqual(y.caidas, ['spawn EMFILE']);
  });

  it('se cae a mitad', async () => {
    const x = await enMarcha();
    x.p.morir(null, 'SIGSEGV');
    await comprobar(x, /SIGSEGV/);
  });

  it('pierde la tarjeta a mitad', async () => {
    const x = await enMarcha();
    x.p.di('{"error":"la tarjeta se ha ido"}\n');
    x.p.morir(3);
    await comprobar(x, /la tarjeta se ha ido/);
  });

  it('EPIPE: se remata, y si dejó dicho el motivo, vale el suyo', async () => {
    const x = await enMarcha();
    x.p.stdin.emit('error', Object.assign(new Error('write EPIPE'), { code: 'EPIPE' }));
    await comprobar(x, /EPIPE/);
    const y = await enMarcha();
    y.p.stdout.write('{"error":"la tarjeta se ha ido"}\n');
    y.p.stdin.emit('error', Object.assign(new Error('write EPIPE'), { code: 'EPIPE' }));
    await comprobar(y, /la tarjeta se ha ido/);
  });

  it('tras caerse, se puede volver a encender', async () => {
    const { s, p, lanzados } = await enMarcha();
    p.morir(1);
    await espera(10);
    const otra = s.encender();
    lanzados[1].di(LISTO);
    assert.equal(await otra, true);
    s.parar();
  });
});

describe('Pararlo no es caerse', () => {
  it('se va por las buenas', async () => {
    const { s, p, caidas } = await enMarcha();
    s.parar();
    await espera(60);
    assert.deepEqual([p.vivo, p.matado, caidas], [false, undefined, []]);
    assert.match(p.recibido, /\nfin\n$/);
  });

  it('y si no se va, se le mata', async () => {
    const { s, p, caidas } = await enMarcha({ terco: true });
    s.parar();
    assert.equal(p.vivo, true);
    await espera(80);
    assert.deepEqual([p.vivo, p.matado, caidas], [false, 'SIGKILL', []]);
  });

  it('mientras arranca, también', async () => {
    const { s, lanzados, caidas } = puente();
    const encendido = s.encender();
    s.parar();
    assert.equal(await encendido, false);
    await espera(10);
    assert.deepEqual([lanzados[0].vivo, caidas], [false, []]);
  });

  for (const suceso of ['did-navigate', 'render-process-gone']) {
    it(`la ventana: ${suceso}`, async () => {
      const { s, p, caidas } = await enMarcha();
      const ventana = new EventEmitter();
      s.seguirA(ventana);
      ventana.emit(suceso);
      await espera(10);
      assert.deepEqual([p.vivo, caidas], [false, []]);
    });
  }
});

describe('Al salir de la aplicación no se sigue hasta que se ha ido', { skip: process.platform !== 'linux' }, () => {
  const sigue = (pid) => { try { process.kill(pid, 0); return true; } catch { return false; } };
  for (const [como, cuerpo] of [['obediente', 'while read x; do [ "$x" = fin ] && exit 0; done'], ['terco', 'while :; do sleep 0.02; done']]) {
    it(`un programa ${como}, de verdad`, async () => {
      const suyo = join(carpeta, como);
      writeFileSync(suyo, `#!/bin/sh\necho '${LISTO.trim()}'\n${cuerpo}\n`, { mode: 0o755 });
      const caidas = [];
      const s = new SonidoNativo({ env: { ...process.env, SYNTHIGME_SONIDO: suyo }, gracia: 1000, alCaer: (m) => caidas.push(m) });
      assert.equal(await s.encender(), true);
      const { pid } = s.actual.proceso;
      const antes = Date.now();
      s.pararYa();
      assert.equal(Date.now() - antes < 990, como === 'obediente');
      await espera(100);
      assert.deepEqual([sigue(pid), caidas], [false, []]);
    });
  }
});
