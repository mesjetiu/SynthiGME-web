/** Lo que un paso puede pedir y no es un mando: teclas, pulsadores, botones, la vista, quitar un pin y varias cosas a la vez. */
import { describe, it, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { synthiDeFabrica } from './comun.js';
import { Metas } from '../../src/assets/js/tutoriales/metas.js';
import { Guia } from '../../src/assets/js/tutoriales/guia.js';
import { pulsados, OSC } from '../../src/assets/js/core/pulsados.js';
import { pulsarTecla, soltarTecla, teclasBajadas } from '../../src/assets/js/core/teclasDeAqui.js';
import { cajaDeTecla } from '../../src/assets/js/utils/volumenTeclado.js';

const PIN = ['control', 'teclado/upper/pitch', 'osc/1/frequency'];
let s, metas;
beforeEach(() => { localStorage.clear(); s = synthiDeFabrica(); metas = new Metas(s.app, s.vista); });
afterEach(() => { metas.quitar(); for (const t of teclasBajadas()) soltarTecla(t, 'yo'); });

const baja = (nota, fuerza = 100, lado = 'upper') => pulsarTecla(`tecla/${lado}/${nota}`, fuerza, 'yo');
const sube = (nota, lado = 'upper') => soltarTecla(`tecla/${lado}/${nota}`, 'yo');
const toca = (nota, fuerza, lado) => { baja(nota, fuerza, lado); sube(nota, lado); };

describe('Tutoriales: pulsar', () => {
  it('cualquier tecla: cuentan las distintas, y solo desde que empieza el paso', () => {
    const meta = { pulsa: 'tecla/upper', veces: 2 };
    toca(60);
    const base = metas.leer(meta);
    toca(62);
    toca(62);
    toca(64, 100, 'lower');
    assert.equal(metas.hecho(meta, base), false);
    toca(64);
    assert.equal(metas.hecho(meta, base), true);
  });

  it('una tecla concreta, las veces que diga', () => {
    const meta = { pulsa: 'tecla/upper/60', veces: 2 };
    toca(60);
    toca(61);
    assert.equal(metas.hecho(meta, 0), false);
    toca(60);
    assert.equal(metas.hecho(meta, 0), true);
  });

  it('con la fuerza que se pide', () => {
    const floja = { pulsa: 'tecla/upper', fuerza: [1, 50] };
    toca(60, 90);
    assert.equal(metas.hecho(floja, 0), false);
    toca(60, 20);
    assert.equal(metas.hecho(floja, 0), true);
  });

  it('ligar es bajar una sin haber soltado la otra', () => {
    const ligar = { pulsa: 'tecla/upper', veces: 2, juntas: 2 };
    for (const n of [60, 62, 64]) toca(n);
    baja(48, 100, 'lower');
    assert.equal(metas.hecho(ligar, 0), false, 'sueltas, o con el otro teclado');
    sube(48, 'lower');
    baja(60); baja(62); sube(60); baja(64); sube(62); sube(64);
    assert.equal(metas.hecho(ligar, 0), true);
  });

  it('con una tecla del otro teclado bajada', () => {
    const meta = { pulsa: 'tecla/upper', con: 'tecla/lower/48' };
    toca(48, 100, 'lower');
    toca(60);
    assert.equal(metas.hecho(meta, 0), false);
    baja(50, 100, 'lower');
    toca(60);
    assert.equal(metas.hecho(meta, 0), true);
    sube(50, 'lower');
  });

  it('un pulsador y un botón; lo que llega de otro no cuenta', () => {
    const [gate, boton] = [{ pulsa: 'gate/1' }, { pulsa: 'boton/runForward' }];
    pulsados.pulsar('gate/1', true, OSC);
    assert.equal(metas.hecho(gate, 0), false);
    pulsados.soltar('gate/1');
    for (const meta of [gate, boton]) {
      assert.ok(metas.existe(meta));
      metas.hacer(meta);
      assert.equal(metas.hecho(meta, 0), true, meta.pulsa);
    }
    assert.equal(metas.existe({ pulsa: 'tecla/upper/20' }), false);
  });

  it('tenerlo pulsado los segundos que pida; y «Hazlo por mí», que lo hace de golpe, cuenta', (t) => {
    let ahora = 1000;
    t.mock.method(performance, 'now', () => ahora);
    for (const [clave, bajar, soltar] of [
      ['gate/1', () => pulsados.pulsar('gate/1', true), () => pulsados.soltar('gate/1')],
      ['tecla/upper/60', () => baja(60), () => sube(60)]
    ]) {
      const meta = { pulsa: clave, dura: 1 };
      const base = metas.leer(meta);
      bajar(); ahora += 700; soltar();
      ahora += 5000;
      assert.equal(metas.hecho(meta, base), false, 'suelto demasiado pronto');
      bajar(); ahora += 999;
      assert.equal(metas.hecho(meta, base), false);
      ahora += 2;
      assert.equal(metas.hecho(meta, base), true, 'sin esperar a que lo suelte');
      soltar();
      assert.equal(metas.hecho(meta, base), true);
      const otra = metas.leer(meta);
      metas.hacer(meta);
      assert.equal(metas.hecho(meta, otra), true, clave);
    }
  });

  it('«Hazlo por mí» no deja ninguna tecla bajada', () => {
    metas.hacer({ pulsa: 'tecla/upper', veces: 3, juntas: 2, toca: [60, 62, 64, 65] });
    metas.hacer({ pulsa: 'tecla/upper', con: 'tecla/lower/48' });
    assert.deepEqual(teclasBajadas(), []);
  });
});

describe('Tutoriales: varias cosas en un paso', () => {
  const tutorial = {
    id: 'x', version: 1, monta: [{ pin: PIN }],
    pasos: [
      { id: 'uno', meta: [{ sinPin: PIN }, { mando: 'teclado/upper/velocityLevel', entre: [1, 3], poner: 2 }, { pulsa: 'tecla/upper' }] },
      { id: 'dos', meta: { vista: 'teclados' } }
    ]
  };
  const nueva = () => new Guia({ tutorial, metas, leer: s.leer, poner: s.poner, fabrica: s.fabrica });

  it('en cualquier orden; manda la primera que falta', async () => {
    const guia = nueva();
    await guia.empezar();
    toca(60);
    guia.comprobar();
    assert.deepEqual([guia.parte, guia.cumplido], [0, false]);
    metas.hacer({ sinPin: PIN });
    guia.comprobar();
    assert.deepEqual([guia.parte, guia.cumplido], [1, false], 'la tecla ya estaba tocada, pero falta el mando');
    s.mandos.get('teclado/upper/velocityLevel').poner(2);
    guia.comprobar();
    assert.equal(guia.cumplido, true);
    assert.deepEqual(guia.rotos, [], 'el pin montado se ha quitado queriendo');
  });

  it('un mando que se vuelve atrás antes de acabar deja de contar; una tecla, no', async () => {
    const guia = nueva();
    await guia.empezar();
    metas.hacer({ sinPin: PIN });
    s.mandos.get('teclado/upper/velocityLevel').poner(2);
    guia.comprobar();
    s.mandos.get('teclado/upper/velocityLevel').poner(0);
    toca(60);
    guia.comprobar();
    assert.deepEqual([guia.parte, guia.cumplido], [1, false]);
  });

  it('un pin quitado que vuelve a ponerse se avisa, y Reponer lo quita', async () => {
    const guia = nueva();
    await guia.empezar();
    for (const m of guia.metasDelPaso) { metas.hacer(m); guia.comprobar(); }
    await guia.siguiente();
    metas.hacer({ pin: PIN });
    guia.comprobar();
    assert.deepEqual(guia.rotos.map(r => [r.id, r.parte]), [['uno', 0]]);
    guia.reponer();
    assert.deepEqual([guia.rotos, s.app.largeMatrixControl.pinesPuestos()], [[], []]);
  });

  it('seguir otro día sin foto rehace lo que queda puesto, y ni toca teclas ni mueve la vista', async () => {
    const guia = nueva();
    const antes = metas.leer({ pulsa: 'tecla/upper' });
    await guia.empezar({ paso: 'dos', version: 0 });
    assert.equal(metas.leer({ pulsa: 'tecla/upper' }), antes);
    assert.equal(guia.cumplido, false);
    assert.equal(s.mandos.get('teclado/upper/velocityLevel').leer(), 2);
    assert.deepEqual(s.app.largeMatrixControl.pinesPuestos(), []);
    metas.hacer({ vista: 'teclados' });
    guia.comprobar();
    assert.equal(guia.cumplido, true);
  });
});

it('cada tecla que se señala está donde la pinta el dibujo de los teclados', () => {
  const svg = readFileSync(new URL('../../src/assets/panels/keyboards.svg', import.meta.url), 'utf8');
  const NOMBRES = ['C', 'Cs', 'D', 'Ds', 'E', 'F', 'Fs', 'G', 'Gs', 'A', 'As', 'B'];
  for (const lado of ['upper', 'lower']) for (let n = 36; n <= 96; n++) {
    const id = `${lado}-${NOMBRES[n % 12]}${Math.floor(n / 12) - 1}`;
    // Las blancas son un trazado; las negras, un grupo que empieza por su rectángulo
    const donde = svg.match(new RegExp(`id="${id}" class="(?:white-key" d="M([\\d.]+),([\\d.]+)|black-key"><rect x="([\\d.]+)" y="([\\d.]+)")`));
    assert.ok(donde, id);
    const [x, y] = donde.slice(1).filter(Boolean).map(Number);
    const caja = cajaDeTecla(lado, n);
    assert.ok(Math.abs(caja.x - x) < 2 && Math.abs(caja.y - y) < 2, `${id}: ${caja.x},${caja.y} y el dibujo ${x},${y}`);
  }
});
