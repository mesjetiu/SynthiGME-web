// El lector de órdenes del motor en C++ (motor/lector.h): entiende las grabaciones de la web, dice lo que falta, y rechaza lo que no puede ser diciendo cuál.
// Lo largo: compilar con motor/compilar.sh lector-asan <carpeta> y <carpeta>/lector-asan <grabación.txt> estropear 7 500
import { after, before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { noiseConfig } from '../../src/assets/js/configs/index.js';
import { leer } from '../../motor/apunta/formato.js';
import { grabacion } from '../../motor/apunta/grabacion.js';
import { recorrer } from '../../motor/apunta/uniones.mjs';

const salta = spawnSync('g++', ['--version']).status !== 0 ? 'no hay g++ en este ordenador' : false;
const plano = (o, ruta = '') => Object.entries(o).flatMap(([k, v]) => (typeof v === 'object' ? plano(v, `${ruta}${k}.`) : [`${ruta}${k}=${JSON.stringify(v)}`]));

describe('el lector de órdenes en C++', { skip: salta }, () => {
  let carpeta;
  before(() => {
    carpeta = mkdtempSync(join(tmpdir(), 'synthi-lector-'));
    const { status, stderr } = spawnSync('bash', [new URL('../../motor/compilar.sh', import.meta.url).pathname, 'lector', carpeta], { encoding: 'utf8' });
    assert.equal(status, 0, stderr);
  });
  after(() => rmSync(carpeta, { recursive: true, force: true }));
  const tocar = (texto, ...mas) => {
    const f = join(carpeta, 'ordenes.txt'); writeFileSync(f, texto);
    const { status, stdout, stderr } = spawnSync(join(carpeta, 'lector'), [f, ...mas], { encoding: 'utf8' });
    assert.equal(status, 0, stderr);
    return { ...JSON.parse(stdout), dice: stderr.split('\n').filter(Boolean) };
  };

  it('sabe lo que mide cada módulo que hay: sin eso no lo crea, y un sonido que lo use se queda a medias', () => {
    const lee = (f) => readFileSync(new URL(`../../motor/${f}`, import.meta.url), 'utf8'), fichas = new Map(readdirSync(new URL('../../motor/', import.meta.url)).filter(f => f.endsWith('.h')).flatMap(f => [...lee(f).matchAll(/static const Ficha (\w+) = \{"([^"]+)"/g)].map(m => [m[1], m[2]])));
    const puestos = [...lee('modulos.h').matchAll(/^ {2}&(\w+),/gm)].map(m => fichas.get(m[1])), formas = [...lee('lector.h').matchAll(/^ {2}\{"([^"]+)", \d/gm)].map(m => m[1]);
    assert.ok(puestos.length > 13 && !puestos.includes(undefined)); assert.deepEqual(formas.sort(), puestos.sort());
  });

  // Al añadir un módulo a modulos.h, se quita de aquí
  const FALTAN = { organo: [], 'dos-voces': [], viento: [], batalla: [], secuencia: [] };
  for (const cual of Object.keys(FALTAN)) it(`entiende entera la grabación de ${cual}, y dice qué módulos faltan`, () => {
    const texto = grabacion(cual), r = tocar(texto);
    const datos = texto.split('\n').filter(l => l.startsWith('d ')).length;
    assert.deepEqual(r.dice, []);
    assert.equal(r.hechas + r.calladas, leer(texto).tandas.reduce((n, t) => n + t.ordenes.length, 0) + datos);
    assert.deepEqual([r.raros, r.citasPerdidas], [0, 0]);
    assert.deepEqual(Object.entries(r.faltas).filter(([, [, llegan]]) => llegan).map(([k]) => k).sort(), FALTAN[cual]);
    assert.ok(recorrer(texto).fotos.length);
  });

  // La huella (SHA-256) de los dos canales que da Chromium al repetirla con motor/apunta/repetir.mjs. `ruidos` la graba lector.grabar.mjs
  const CHROMIUM = {
    ruidos: ['91f21a1cf5fde36d86aa3d1d4ee28fff72407402ef22a8407723f656bae174a7', new URL('./lector.ruidos.txt.gz', import.meta.url).pathname],
    'dos-voces': ['8fc1bdfaab0a018b6790e343446db8dd0dd0765692b09cdac4bb3e137990ce68', 'dos-voces']
  };
  for (const [cual, [huella, donde]] of Object.entries(CHROMIUM)) it(`${cual} suena idéntico a Chromium, muestra a muestra`, () => {
    const f = join(carpeta, `${cual}.f32`), r = tocar(grabacion(donde), f);
    assert.deepEqual(r.dice, []);
    assert.equal(createHash('sha256').update(readFileSync(f)).digest('hex'), huella, 'ya no: para ver cuánto, repetir.mjs y `comparar`, de motor/apunta/grabacion.js');
  });

  // Aviso, no listón (MOTOR-NATIVO.md, «El plan de pruebas»): los dos filtros y el banco de octavas sonando. Una de cada 41 muestras de Chromium, en enteros de 16
  // bits; entera, el motor queda a −140 dB (1-ene-2027). La graba lector.grabar.mjs
  it('los filtros y el banco de octavas no se apartan de la web más de −60 dB', () => {
    const f = join(carpeta, 'filtros.f32'), r = tocar(grabacion(new URL('./lector.filtros.txt.gz', import.meta.url).pathname), f);
    assert.deepEqual(r.dice, []);
    const b = new Uint8Array(readFileSync(f)), va = new Float32Array(b.buffer), w = new Uint8Array(gunzipSync(readFileSync(new URL('./lector.filtros.web.gz', import.meta.url)))), web = new Int16Array(w.buffer, w.byteOffset, w.length / 2);
    assert.equal(web.length, Math.ceil(va.length / 41));
    let dif = 0, todo = 0; web.forEach((v, i) => { dif += (va[i * 41] - v / 32767) ** 2; todo += (v / 32767) ** 2; });
    const dB = 10 * Math.log10(dif / todo); assert.ok(todo > 1 && dB < -60, `${dB.toFixed(1)} dB: mirar por qué`);
  });

  // Aquí Chromium no se repite: dos pasadas suyas se separan −130,0 dB, y esta huella, la nuestra, queda a eso mismo de las dos (30-dic-2026)
  it('organo, entero, suena como cuando se midió a −130 dB de Chromium', () => {
    const f = join(carpeta, 'organo.f32'), r = tocar(grabacion('organo'), f);
    assert.deepEqual(r.dice, []);
    assert.equal(createHash('sha256').update(readFileSync(f)).digest('hex'), '51d1588fb13d5707003b98ddce504f9387b104b0e5d18e6cd7924b3b570b260e', 'ya no: medirlo otra vez con repetir.mjs y `comparar`, de motor/apunta/grabacion.js');
  });

  // Con un lazo, Chromium da un resultado u otro según por dónde lo corte, y no siempre por el mismo sitio (doce pasadas, 30-dic-2026). El motor da el
  // primero, y con los cables barajados (semilla 2), el otro: los dos, muestra a muestra. Las graba lazos.comparar.mjs
  const LAZOS = {
    envolvente: ['9d00b341744a0727a3eb3c48a3766e3acbfdf28097f51ba6688c36462515901e', 'fb1150b8defe420636e487bf1ba4ba35b19e5f2688287716c16736bcddf0e771'],
    'pone-y-quita': ['91183e16113b4b8d5cff32b4af5bd1fcb2e51db38b8eb724edcfd45988b6052e', 'a293859d6e707329e1c0cce52450335a353cf33aabb209907c184004d9dc7c80']
  };
  for (const [cual, huellas] of Object.entries(LAZOS)) it(`el lazo de ${cual} suena idéntico a Chromium, por los dos sitios por donde lo corta`, () => {
    const texto = grabacion(new URL(`./lector.lazo-${cual}.txt.gz`, import.meta.url).pathname), f = join(carpeta, 'lazo.f32');
    assert.ok(recorrer(texto).lazos.length, 'no hay ningún lazo');
    huellas.forEach((huella, i) => {
      assert.deepEqual(tocar(texto, f, String(i * 2)).dice, []);
      assert.equal(createHash('sha256').update(readFileSync(f)).digest('hex'), huella, `corte ${i + 1}: para ver cuánto, lazos.comparar.mjs`);
    });
  });

  const BIEN = ['n 1 GainNode', 'n 2 ConstantSourceNode', '+ 2 0 1 0', '+ 1 0 0 0', 's 2 start 0', 'p 1.gain 0.5'];
  const con = (...l) => tocar(['motor 1 48000 8', '@ 0', ...BIEN, ...l].join('\n'));
  it('una orden mal escrita, cortada o desconocida se rechaza diciendo cuál, y las demás siguen', () => {
    const MALAS = ['n 1 GainNode', 'n 9 PannerNode', 'n 9', 'n x GainNode', 'n 9 GainNode gain', 'n 9 ChannelMergerNode numberOfInputs=99', 'p 1.gain', 'p 1.gai 1', 'p 1.gain 1x', 'p 1.gain 0x10', 'p 1.gain NaN', 'p 1.gain 1e300', 'p 7.gain 1',
      'e 1.gain setValueAtTime 1', 'e 1.gain setValueAtTime 1 -1', 'e 1.gain linearRampToValueAtTime 1 1', 'e 1.gain setTargetAtTime 1 1 -1', '+ 1 0 0', '+ 1 3 0 0', '+ 1 0 0 5', '- 2 0 0 0', 's 1 start 0', 's 2 start 0', 'm 1 type="stop"',
      'v 1 curve null', 'v 1 channelCount 99', 'v 1 channelCountMode "clamped-max"', 'd 1 f32 AAA', 'd 1 f16 AAAA', 'd 1 f32 AAAA', 'k sleep', 'x 0', 'x 7', 'hola', '@ -1', 'p  1.gain 1', 'n 9 worklet keyboard 0 1 1', 'n 9 worklet envelope-shaper 2 2 1,1'];
    const r = con(...MALAS, 'p 1.gain 0.25');
    assert.equal(r.dice.length, MALAS.length, r.dice.join('\n'));
    MALAS.forEach((l, i) => assert.ok(r.dice[i].startsWith(`línea ${i + 9}: `) && r.dice[i].endsWith(l), `${l} → ${r.dice[i]}`));
    assert.equal(r.hechas, BIEN.length + 1);
  });
  it('un módulo que no puede nacer con lo que le dan no se queda a medias en el grafo', () => {
    const r = con('n 3 worklet envelope-shaper 8 2 1,1 logBase=100');
    assert.match(r.dice.join(), /no nace con esas opciones/);
    assert.deepEqual([r.hechas, r.piezas], [BIEN.length, 3]);   // con la salida
  });
  it('lo que se tira deja de existir, y los demás siguen en su sitio', () => {
    const muchos = Array.from({ length: 300 }, (_, i) => `n ${i + 10} GainNode`), tira = muchos.filter((_, i) => i % 3).map(l => `x ${l.split(' ')[1]}`), quedan = muchos.filter((_, i) => i % 3 === 0).map(l => `p ${l.split(' ')[1]}.gain 0.5`);
    const r = con(...muchos, ...tira, ...quedan, 'p 11.gain 1');
    assert.deepEqual([r.dice.length, r.piezas], [1, 103]); assert.match(r.dice[0], /no ha nacido: p 11/);
  });
  it('lo que ordena es lo que suena: la constante, por su ganancia', () => {
    const f = join(carpeta, 'sale.f32'), texto = ['motor 1 48000 4', '@ 0', ...BIEN, '@ 2', 'p 1.gain 0.25'].join('\n');
    tocar(texto, f);
    const b = readFileSync(f), x = new Float32Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.length));
    assert.deepEqual([x.length, x[0], x[255], x[257], x[512], x[1023]], [1024, 0.5, 0.5, 0.25, 0.5, 0.25]);
  });
  it('cada ruido tira sus dados, y siempre los mismos', () => {
    const opciones = plano({ circuito: noiseConfig.circuito }).join(' '), f = join(carpeta, 'ruido.f32');
    const ruido = (id) => [`n ${id} worklet noise-generator 0 1 1 ${opciones}`, `p ${id}.level 1`];
    const suena = (cual) => { tocar(['motor 1 48000 40', '@ 0', ...ruido(1), ...ruido(2), `+ ${cual} 0 0 0`].join('\n'), f); return readFileSync(f); };
    assert.ok(!suena(1).equals(suena(2))); assert.ok(suena(1).equals(suena(1)));
  });
  it('estropeada al azar, ni se cae ni pide memoria sonando', () => {
    const f = join(carpeta, 'ordenes.txt'); writeFileSync(f, grabacion('dos-voces'));
    const { status, stdout, stderr } = spawnSync(join(carpeta, 'lector'), [f, 'estropear', '3', '20'], { encoding: 'utf8' });
    assert.equal(status, 0, stderr); assert.ok(JSON.parse(stdout).rechazadas > 100);
  });
});
