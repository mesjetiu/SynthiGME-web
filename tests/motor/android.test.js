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
import { margen } from '../../motor/android/aparato.mjs';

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

  const simples = (f) => new Float32Array(readFileSync(f).buffer.slice(0));

  it('desde la mitad suena lo mismo que tocada desde el principio', () => {
    const [todo, trozo] = ['todo.f32', 'trozo.f32'].map(f => join(carpeta, f)); tocar('1', '12', '0', todo);
    const r = tocar('1', '4', '0', trozo, '3000'), a = simples(todo).subarray(2 * 128 * 3000), b = simples(trozo);
    assert.equal(r.tardePeor, 0);
    assert.deepEqual(Buffer.from(b.buffer), Buffer.from(a.slice(0, b.length).buffer)); assert.ok(b.some(x => x), 'suena algo');
  });

  it('quieta, sigue sonando sin más órdenes; y la carga entra, se entiende y suena', () => {
    const [sola, cargada] = ['sola.f32', 'cargada.f32'].map(f => join(carpeta, f));
    const a = tocar('1', '4', '0', sola, '2000', '2100'), b = tocar('1', '4', '0', cargada, '2000', '2100', '3');
    assert.equal(a.cargada, 0); assert.equal(b.cargada, 3); assert.equal(b.rechazadas, 0); assert.equal(b.fugas, 0);
    const x = simples(sola), y = simples(cargada), cola = x.length - 48000; let suena = 0, mas = 0;
    for (let i = cola; i < x.length; i++) { assert.ok(Number.isFinite(y[i])); suena += x[i] ** 2; mas += (y[i] - x[i]) ** 2; }
    assert.ok(suena > 0, 'quieta, sigue sonando'); assert.ok(mas > 0, 'la carga llega a la salida');
  });

  it('tres copias en bucle, ocho veces más deprisa que el reloj: sin pedir memoria al sonar, sin perder cuentas ni memoria', () => {
    const r = tocar('3', '40', '8');
    assert.equal(r.vueltas, 9, 'cada copia empieza dos veces más después de la primera');
    assert.equal(r.perdidas, 0); assert.equal(r.fugas, 0);
    assert.ok(r.ordenes > 1000, `${r.ordenes} tandas`);
    assert.ok(r.pico > 0 && r.pico < 3e-4, `pico ${r.pico}: tres copias a −80 dB`);
  });

  it('pieza a pieza, la cuenta da lo que gasta el bloque entero, y todas tienen nombre', () => {
    const { status, stderr } = spawnSync('bash', [new URL('../../motor/compilar.sh', import.meta.url).pathname, 'piezas', carpeta], { encoding: 'utf8' }); assert.equal(status, 0, stderr);
    const x = spawnSync(join(carpeta, 'piezas'), [organo, '1000', '2000'], { encoding: 'utf8' }); assert.equal(x.status, 0, x.stderr);
    const r = JSON.parse(x.stdout), suma = Object.values(r.us).reduce((s, [us]) => s + us, 0);
    assert.equal(r.bloques, 1000); assert.ok(r.us['synth-oscillator'][1] >= 1); assert.ok(!('?' in r.us), Object.keys(r.us).join());
    assert.ok(suma > r.total * 0.6 && suma < r.total * 1.4, `${suma} de ${r.total}`);
  });
});

describe('el margen de la prueba de carga', () => {
  const e = (carga, huecos, bloqueUs) => ({ carga, huecos, bloqueUs });
  it('el último escalón sin huecos antes del primero que corta', () => {
    assert.deepEqual(margen([e(0, 0, 1000), e(1, 0, 1100), e(2, 1, 1200), e(3, 0, 1300)]), { corta: 2, aguanta: 1, mas: 10 });
    assert.deepEqual(margen([e(0, 3, 1000)]), { corta: 0, aguanta: null, mas: null });
    assert.deepEqual(margen([e(0, 0, 0), e(2, 0, 90)]), { corta: null, aguanta: 2, mas: null });
  });
});

describe('el guion de la carga, con el aparato bloqueado', () => {
  it('se para, lo dice, y no toca el aparato', () => {
    const d = mkdtempSync(join(tmpdir(), 'synthi-bloqueado-'));
    try {
      // Un adb de mentira, que apunta lo que le piden
      writeFileSync(join(d, 'adb'), `#!/bin/sh\necho "$*" >> '${d}/pedido'\ncase "$*" in *"dumpsys window"*) echo isKeyguardShowing=true;; esac\n`, { mode: 0o755 });
      const r = spawnSync(process.execPath, [new URL('../../motor/android/carga.mjs', import.meta.url).pathname, 'ninguno', d, join(d, 'sale.jsonl')], { encoding: 'utf8', timeout: 60000, env: { ...process.env, ADB: join(d, 'adb'), TURNOS: 'trozo-2', GRABACION: '', CIEGA: '', DEJAR: '' } });
      assert.equal(r.status, 1); assert.match(r.stderr, /apagada o bloqueada/); assert.match(r.stdout, /no se ha tocado/);
      assert.deepEqual(readFileSync(join(d, 'pedido'), 'utf8').trim().split('\n').filter(l => !/^-s ninguno shell dumpsys (window|power)$/.test(l)), []);
    } finally { rmSync(d, { recursive: true, force: true }); }
  });
});
