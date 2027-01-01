// El programa con el grafo dentro (`--grafo`), sin tarjeta: lo que suena en directo es, muestra a muestra, lo apuntado tocado a pasos por el lector, que
// ya está comparado con Chromium. Compilado con VIGILAR: si el hilo del sonido pide memoria, aborta. Lo largo: node nativo/vivo.mjs, y con OPCIONES, los vigilantes.
import { after, before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { comprobar } from '../../nativo/vivo.mjs';
import { grabacion } from '../../motor/apunta/grabacion.js';

const salta = process.platform !== 'linux' ? 'solo en Linux' : spawnSync('g++', ['--version']).status !== 0 ? 'no hay g++ en este ordenador' : false;

describe('el programa con el grafo', { skip: salta }, () => {
  let d, programa, lector;
  before(() => {
    d = mkdtempSync(join(tmpdir(), 'synthi-vivo-')); programa = join(d, 'synthigme-sonido'); lector = join(d, 'lector');
    execFileSync('bash', ['nativo/compilar.sh', 'linux', d], { env: { ...process.env, OPCIONES: '-DVIGILAR' } });
    execFileSync('bash', ['motor/compilar.sh', 'lector', d]);
  });
  after(() => rmSync(d, { recursive: true, force: true }));
  const dice = (input, ...mas) => { const r = spawnSync(programa, ['--grafo', '--salida', 'nada', ...mas], { input, encoding: 'utf8' }); return { codigo: r.status, l: r.stdout.trim().split('\n').map(x => JSON.parse(x)) }; };

  // El primer sonido de dos-voces empieza hacia el bloque 1500: cuatro segundos y medio. 441, que no es múltiplo de 128
  for (const [bloque, cerrar] of [[256, true], [441, false]]) it(`suena en directo lo mismo que a pasos, con bloque de ${bloque}${cerrar ? '' : ' y sin cerrar las tandas'}`, async () => {
    const r = await comprobar(programa, lector, grabacion('dos-voces'), { bloque, cerrar, hasta: 1700 });
    assert.deepEqual([r.codigo, r.mal, r.avisos], [0, '', []]);
    assert.equal(r.dif.distintas, 0); assert.ok(r.dif.pico > .01, `pico ${r.dif.pico}`);
    assert.ok(r.enteras, 'lo apuntado no es lo mandado'); assert.equal(r.atras, 0, 'la hora ha ido hacia atrás');
    assert.equal(r.dice[0].listo.hz, 48000); assert.equal(r.cuentas.bloque, bloque);
    assert.equal(r.dice.findLast(x => x.faltan)?.faltan, undefined, 'con el secuenciador puesto no falta ningún módulo');
    assert.ok(r.dice.some(x => x.id && x.type), 'ningún módulo ha avisado de nada');
  });

  it('la comparación avisa si a lo apuntado le falta una orden', async () => {
    const r = await comprobar(programa, lector, grabacion('dos-voces'), { hasta: 1700, como: 'quitar' });
    assert.ok(r.dif.distintas > 0);
  });

  it('lo que no entiende lo dice, y sigue; y sin salto al final, también vale', () => {
    const { codigo, l } = dice('motor 1 44100 10\nhola\n! hola\n@ 0\nn 1 GainNode\n+ 1 0 7 0\n! cuentas\n! fin');
    assert.equal(codigo, 0);
    assert.deepEqual(l.filter(x => x.aviso).map(x => /otra frecuencia|orden desconocida: hola|no entiendo: ! hola|\+ 1 0 7 0/.exec(x.aviso)?.[0]), ['otra frecuencia', 'orden desconocida: hola', 'no entiendo: ! hola', '+ 1 0 7 0']);
    assert.equal(l.findLast(x => x.cuentas).cuentas.piezas, 2);   // la salida y la ganancia
  });

  it('si falta un módulo, dice cuál', async () => {
    const r = await comprobar(programa, lector, grabacion('dos-voces').replace(/ worklet keyboard /g, ' worklet no-hay '), { hasta: 400 });
    assert.deepEqual(r.dice.findLast(x => x.faltan)?.faltan, ['no-hay']);
  });

  it('al cerrarse la tubería sale con 0; y apuntar sin el grafo no se puede', () => {
    assert.equal(dice('').codigo, 0);
    assert.equal(spawnSync(programa, ['--salida', 'nada', '--apunta', join(d, 'x')], { input: '' }).status, 2);
  });
});
