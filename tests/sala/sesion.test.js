/**
 * El protocolo de la sala (sala/sesion.js) sobre una red de mentira que pierde,
 * repite, desordena y retrasa. Pase lo que pase, al callarse todos acaban igual.
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { SesionSala, compararRaiz, PROTOCOLO, MS_HOLA, MS_CALLADO } from '../../src/assets/js/sala/sesion.js';
import { RelojSimulado, RedEnMemoria, azarDe } from '../mocks/salaEnMemoria.mock.js';

/** Para que todos se conozcan, aun con la presentación desordenada, y fuera de un latido. */
const ASENTADO = MS_HOLA * 2 + 500;

/** Un aparato: la sesión y el Synthi de mentira que la sigue. */
function aparato(red, id, estado = {}, opciones = {}) {
  const synthi = new Map(Object.entries(estado));
  const a = { id, synthi, sustituciones: 0, errores: [], gestos: [], manos: new Map(), toques: 0 };
  a.sesion = new SesionSala({
    id, nombre: id, reloj: red.reloj, transporte: red.transporte(id, opciones), estado: synthi,
    alCambiar: (claves) => { for (const k of claves) synthi.set(k, a.sesion.doc.valor(k)); },
    alSustituir: () => {
      a.sustituciones++;
      synthi.clear();
      for (const k of a.sesion.doc.claves()) synthi.set(k, a.sesion.doc.valor(k));
    },
    alError: (e) => a.errores.push(e),
    alGesto: (quien, clave, accion, valor) => {
      a.gestos.push([quien, clave, accion, valor]);
      const suyas = a.manos.get(quien) ?? a.manos.set(quien, new Map()).get(quien);
      if (accion === 'toque') return a.toques++;
      if (accion === 'pulsar') return suyas.set(clave, valor);
      assert.ok(suyas.delete(clave), `${id}: ${quien} suelta ${clave} sin tenerla`);
    }
  });
  a.tocar = (k, v) => { synthi.set(k, v); a.sesion.escribir([[k, v]]); };
  a.sesion.entrar();
  return a;
}

const foto = (a) => Object.fromEntries([...a.synthi].filter(([, v]) => v !== null).sort(([x], [y]) => (x < y ? -1 : 1)));

function iguales(...as) {
  for (const a of as.slice(1)) {
    assert.deepEqual(foto(a), foto(as[0]), `${a.id} y ${as[0].id} difieren`);
    assert.equal(compararRaiz(a.sesion.raiz, as[0].sesion.raiz), 0, 'raíces distintas');
    assert.equal(a.sesion.doc.resumen(), as[0].sesion.doc.resumen());
  }
}

function montar(opciones) {
  const reloj = new RelojSimulado();
  return { reloj, red: new RedEnMemoria(reloj, opciones) };
}

describe('Sala: quién aporta el estado', () => {
  for (const [primero, segundo] of [['a', 'b'], ['b', 'a']]) {
    it(`el primero que abre aporta el suyo y sustituye al que entra (${primero} primero)`, () => {
      const { reloj, red } = montar();
      const uno = aparato(red, primero, { mando: 0.7, pin: 'WHITE' });
      reloj.avanzar(60000);
      uno.tocar('mando', 0.9);
      const dos = aparato(red, segundo, { mando: 0.1, otroPin: 'RED' });
      reloj.avanzar(200);
      iguales(uno, dos);
      assert.deepEqual(foto(dos), { mando: 0.9, pin: 'WHITE' }, 'lo que traía quien entra desaparece');
      assert.equal(uno.sustituciones, 0);
      assert.equal(dos.sustituciones, 1);
    });
  }

  it('quien abrió hace rato no pierde lo suyo aunque dos recién llegados se vean antes entre ellos', () => {
    const { reloj, red } = montar();
    const viejo = aparato(red, 'm', { x: 'viejo' }, { conectar: false });
    reloj.avanzar(300000);
    const b = aparato(red, 'b', { x: 'b' }, { conectar: false });
    const z = aparato(red, 'z', { x: 'z' }, { conectar: false });
    reloj.avanzar(500);
    red.conectar('b', 'z');
    reloj.avanzar(1000);
    iguales(b, z);
    red.conectar('m', 'b');
    reloj.avanzar(2000);
    red.conectar('m', 'z');
    reloj.avanzar(MS_HOLA * 3);
    iguales(viejo, b, z);
    assert.equal(foto(z).x, 'viejo');
    assert.equal(viejo.sustituciones, 0);
  });

  it('un grupo con historia gana a quien llevaba un rato esperando solo', () => {
    const { reloj, red } = montar();
    const a = aparato(red, 'a', { x: 'grupo' });
    reloj.avanzar(100);
    const b = aparato(red, 'b', { x: 'b' });
    reloj.avanzar(60000);
    const c = aparato(red, 'c', { x: 'c' }, { conectar: false });
    reloj.avanzar(20000);
    red.conectar('c', 'b');
    red.conectar('c', 'a');
    reloj.avanzar(MS_HOLA * 2);
    iguales(a, b, c);
    assert.equal(foto(c).x, 'grupo');
  });

  it('el retardo no le da la vuelta a quién abrió antes', () => {
    for (let s = 1; s <= 60; s++) {
      const { reloj, red } = montar({ azar: azarDe(s), retardo: [50, 250] });
      const [p, q] = s % 2 ? ['a', 'b'] : ['b', 'a'];
      const uno = aparato(red, p, { x: 'primero' });
      reloj.avanzar(300);
      const dos = aparato(red, q, { x: 'segundo' });
      reloj.avanzar(MS_HOLA * 4);
      iguales(uno, dos);
      assert.equal(foto(dos).x, 'primero', `semilla ${s}`);
    }
  });

  it('abrir a la vez: todos acaban con el de uno de ellos, sin mezclas', () => {
    for (let s = 1; s <= 40; s++) {
      const { reloj, red } = montar({ azar: azarDe(s), retardo: [1, 80] });
      const as = ['c', 'a', 'd', 'b'].map(id => aparato(red, id, { quien: id, [`de-${id}`]: 1 }));
      reloj.avanzar(MS_HOLA * 6);
      iguales(...as);
      const { quien } = foto(as[0]);
      assert.deepEqual(foto(as[0]), { [`de-${quien}`]: 1, quien }, `semilla ${s}`);
    }
  });
});

describe('Sala: tocar', () => {
  it('lo que toca uno llega a todos y no vuelve', () => {
    const { reloj, red } = montar();
    const as = ['a', 'b', 'c'].map(id => aparato(red, id, { m: 0 }));
    reloj.avanzar(ASENTADO);
    const antes = red.enviados;
    as[1].tocar('m', 0.5);
    reloj.avanzar(50);
    iguales(...as);
    assert.equal(foto(as[2]).m, 0.5);
    assert.equal(red.enviados - antes, 2, 'un mensaje a cada uno de los otros dos, y ninguno de vuelta');
  });

  it('dos en el mismo mando: gana el último, el mismo en todos', () => {
    for (let s = 1; s <= 30; s++) {
      const { reloj, red } = montar({ azar: azarDe(s), retardo: [1, 60] });
      const as = ['a', 'b', 'c'].map(id => aparato(red, id, { m: 0 }));
      reloj.avanzar(MS_HOLA * 2);
      for (let i = 0; i < 40; i++) {
        as[i % 2].tocar('m', i);
        reloj.avanzar(10);
      }
      reloj.avanzar(500);
      iguales(...as);
      as[0].tocar('m', 'final');
      reloj.avanzar(100);
      iguales(...as);
      assert.equal(foto(as[1]).m, 'final');
    }
  });

  it('dos pinchan a la vez pines distintos: quedan los dos', () => {
    const { reloj, red } = montar();
    const a = aparato(red, 'a');
    const b = aparato(red, 'b');
    reloj.avanzar(ASENTADO);
    a.tocar('pin1', 'WHITE');
    b.tocar('pin2', 'RED');
    reloj.avanzar(50);
    iguales(a, b);
    assert.deepEqual(foto(a), { pin1: 'WHITE', pin2: 'RED' });
    b.tocar('pin1', null);
    reloj.avanzar(50);
    assert.deepEqual(foto(a), { pin2: 'RED' }, 'quitar también viaja');
  });
});

describe('Sala: red mala', () => {
  it('con pérdida, repetición, desorden y retardo, converge siempre', () => {
    for (let s = 1; s <= 150; s++) {
      const azar = azarDe(s);
      const { reloj, red } = montar({ azar, perdida: 0.3, repeticion: 0.2, retardo: [1, 400] });
      const ids = ['a', 'b', 'c', 'd', 'e'];
      const as = ids.slice(0, 2 + s % 3).map(id => aparato(red, id, { m1: 0, m2: 0, [`pin-${id}`]: 'WHITE' }));
      for (let i = 0; i < 120; i++) {
        const a = as[Math.floor(azar() * as.length)];
        const pin = azar() < 0.4;
        a.tocar(pin ? `pin-${Math.floor(azar() * 8)}` : `m${1 + Math.floor(azar() * 4)}`, pin ? (azar() < 0.5 ? null : 'RED') : azar());
        reloj.avanzar(azar() * 120);
        // A mitad, uno que entra tarde; y más tarde, uno que se va
        if (i === 60) as.push(aparato(red, 'tarde', { m1: 99, 'pin-ajeno': 'BLUE' }));
        if (i === 90) as.shift().sesion.salir();
      }
      // Se callan; la red sigue igual de mala
      reloj.avanzar(MS_HOLA * 40);
      iguales(...as);
      assert.ok(!('pin-ajeno' in foto(as[0])) || foto(as[0]).m1 === 99, 'nada de mezclar dos orígenes');
    }
  });

  it('un corte y los dos siguen tocando: al volver se juntan los cambios', () => {
    const { reloj, red } = montar();
    const a = aparato(red, 'a', { m: 0, n: 0 });
    const b = aparato(red, 'b', {});
    reloj.avanzar(ASENTADO);
    red.cortar('a', 'b');
    a.tocar('m', 1);
    b.tocar('n', 2);
    b.tocar('m', 3);
    b.tocar('m', 4);
    reloj.avanzar(30000);
    assert.equal(a.sesion.aparatos().length, 0);
    red.conectar('a', 'b');
    reloj.avanzar(200);
    iguales(a, b);
    assert.deepEqual(foto(a), { m: 4, n: 2 });
  });

  it('dos que no se ven entre sí se ponen al día por un tercero', () => {
    const { reloj, red } = montar();
    const as = ['a', 'b', 'c'].map(id => aparato(red, id, { m: 0 }, { conectar: false }));
    red.conectar('a', 'b');
    red.conectar('b', 'c');
    reloj.avanzar(MS_HOLA * 3);
    as[0].tocar('m', 5);
    reloj.avanzar(MS_HOLA * 3);
    iguales(...as);
    assert.equal(foto(as[2]).m, 5);
  });

  it('si quien abrió la sala se va, el resto sigue y quien entra recibe el estado', () => {
    const { reloj, red } = montar();
    const a = aparato(red, 'a', { m: 1 });
    const b = aparato(red, 'b', { m: 2 });
    reloj.avanzar(ASENTADO);
    a.sesion.salir();
    b.tocar('m', 7);
    const c = aparato(red, 'c', { m: 3 });
    reloj.avanzar(ASENTADO);
    iguales(b, c);
    assert.equal(foto(c).m, 7);
    assert.equal(foto(a).m, 1, 'a quien salió ya no le llega nada');
  });
});

describe('Sala: presencia y desconfianza', () => {
  it('dice quién está, y quién ha dejado de dar señales', () => {
    const { reloj, red } = montar();
    const a = aparato(red, 'a');
    const b = aparato(red, 'b');
    reloj.avanzar(100);
    assert.deepEqual(a.sesion.aparatos().map(x => [x.nombre, x.callado]), [['b', false]]);
    red.perdida = 1;
    reloj.avanzar(MS_CALLADO + MS_HOLA * 2);
    assert.equal(a.sesion.aparatos()[0].callado, true);
    red.perdida = 0;
    reloj.avanzar(MS_HOLA * 2);
    assert.equal(a.sesion.aparatos()[0].callado, false);
    b.sesion.salir();
    assert.deepEqual(a.sesion.aparatos(), []);
  });

  it('con otra versión del protocolo no se mezcla nada, y se sabe', () => {
    const { reloj, red } = montar();
    const a = aparato(red, 'a', { m: 1 });
    red.transporte('raro').entrar({ alMensaje() {}, alLlegar() {}, alMarchar() {} });
    reloj.avanzar(50);
    red.transporte('raro').enviar({ t: 'hola', p: 99, id: 'raro', nombre: 'raro', raiz: { peso: 9e9, id: 'z' }, edad: 9e9, h: '' });
    red.transporte('raro').enviar({ t: 'estado', raiz: { peso: 9e9, id: 'z' }, e: [['m', 5, 9, 'z']] });
    reloj.avanzar(1000);
    assert.equal(a.sesion.aparatos()[0].otraVersion, true);
    assert.deepEqual(foto(a), { m: 1 });
  });

  it('la basura no rompe nada', () => {
    const { reloj, red } = montar();
    const a = aparato(red, 'a', { m: 1 });
    red.transporte('x').entrar({ alMensaje() {}, alLlegar() {}, alMarchar() {} });
    reloj.avanzar(50);
    const raiz = a.sesion.raiz;
    for (const m of [null, 7, 'hola', [], {}, { t: 'hola' }, { t: 'hola', p: 1 }, { t: 'hola', p: 1, id: 'x', raiz: { peso: -1, id: 'x' } },
      { t: 'cambios', raiz, e: 'no' }, { t: 'cambios', raiz, e: [[1, 2]] }, { t: 'versiones', raiz, v: 3 }, { t: 'pide', raiz, k: {} },
      { t: 'pide', raiz, k: [null, 'no-existe'] }, { t: 'nadie', raiz }]) red.transporte('x').enviar(m);
    reloj.avanzar(1000);
    assert.deepEqual(foto(a), { m: 1 });
  });
});

describe('Sala: gestos', () => {
  const dos = (opciones) => {
    const { reloj, red } = montar(opciones);
    const a = aparato(red, 'a');
    reloj.avanzar(5000);
    const b = aparato(red, 'b');
    reloj.avanzar(ASENTADO);
    return { reloj, red, a, b };
  };
  const tiene = (b, quien = 'a') => Object.fromEntries(b.manos.get(quien) ?? []);

  it('pulsar, soltar y tocar, en cuanto pasan', () => {
    const { reloj, a, b } = dos();
    a.sesion.gesto('t1', 'pulsar', 80);
    reloj.avanzar(10);
    assert.deepEqual(tiene(b), { t1: 80 });
    a.sesion.gesto('t1', 'soltar');
    a.sesion.gesto('b1', 'toque', true);
    reloj.avanzar(10);
    assert.deepEqual(tiene(b), {});
    assert.equal(b.toques, 1);
    reloj.avanzar(MS_HOLA * 3);
    assert.equal(b.gestos.length, 3, 'los «hola» no repiten nada');
  });

  it('quien llega oye lo que se tiene pulsado', () => {
    const { reloj, red, a } = dos();
    a.sesion.gesto('t1', 'pulsar', 80);
    const c = aparato(red, 'c');
    reloj.avanzar(ASENTADO);
    assert.deepEqual(tiene(c), { t1: 80 });
  });

  it('a quien se corta se le suelta todo; si vuelve sin haber soltado, suena otra vez', () => {
    const { reloj, red, a, b } = dos();
    a.sesion.gesto('t1', 'pulsar', 80);
    reloj.avanzar(10);
    red.cortar('a', 'b');
    assert.deepEqual(tiene(b), {});
    red.conectar('a', 'b');
    reloj.avanzar(ASENTADO);
    assert.deepEqual(tiene(b), { t1: 80 });
  });

  it('quien deja de dar señales no deja una nota colgada, y si vuelve a darlas, sigue', () => {
    const { reloj, red, a, b } = dos();
    a.sesion.gesto('t1', 'pulsar', 80);
    reloj.avanzar(10);
    red.perdida = 1;
    reloj.avanzar(MS_CALLADO + MS_HOLA * 2);
    assert.deepEqual(tiene(b), {});
    red.perdida = 0;
    reloj.avanzar(MS_HOLA * 2);
    assert.deepEqual(tiene(b), { t1: 80 });
    a.sesion.gesto('t1', 'soltar');
    reloj.avanzar(10);
    assert.deepEqual(tiene(b), {});
  });

  it('con pérdida, repetición y desorden, nada se queda colgado ni se toca dos veces', () => {
    for (let semilla = 1; semilla <= 40; semilla++) {
      const azar = azarDe(semilla);
      const { reloj, red, a, b } = dos({ azar, retardo: [1, 60] });
      Object.assign(red, { perdida: 0.25, repeticion: 0.3 });
      const pulsadas = new Map();
      let toques = 0;
      for (let i = 0; i < 200; i++) {
        const k = `t${Math.floor(azar() * 5)}`;
        if (azar() < 0.2) { a.sesion.gesto('boton', 'toque', true); toques++; }
        else if (pulsadas.has(k)) { a.sesion.gesto(k, 'soltar'); pulsadas.delete(k); }
        else { a.sesion.gesto(k, 'pulsar', i); pulsadas.set(k, i); }
        reloj.avanzar(azar() * 80);
      }
      assert.ok(b.toques <= toques, `semilla ${semilla}: ${b.toques} toques de ${toques}`);
      red.perdida = 0;
      reloj.avanzar(MS_HOLA * 3);
      assert.deepEqual(tiene(b), Object.fromEntries(pulsadas), `semilla ${semilla}`);
    }
  });

  it('entre dos que aún no tienen el mismo documento no se pulsa', () => {
    const { reloj, a, b } = dos();
    a.sesion._recibir({ t: 'gesto', raiz: { peso: 5, id: 'otra' }, g: 900, k: 't1', a: 'pulsar', v: 1 }, 'b');
    reloj.avanzar(10);
    assert.deepEqual(a.gestos, []);
    assert.deepEqual(b.gestos, []);
  });

  it('la basura no rompe nada', () => {
    const { red, a } = dos();
    const raiz = a.sesion.raiz;
    for (const g of [{ g: 0, k: 'x', a: 'pulsar' }, { g: 1.5, k: 'x', a: 'pulsar' }, { g: 1, k: '', a: 'pulsar' }, { g: 1, k: 7, a: 'pulsar' },
      { g: 1, k: 'x', a: 'romper' }, { g: 1, k: 'y'.repeat(99), a: 'pulsar' }]) a.sesion._recibir({ t: 'gesto', raiz, ...g }, 'b');
    const hola = { t: 'hola', p: PROTOCOLO, id: 'b', nombre: 'b', raiz, edad: 1, h: a.sesion.doc.resumen() };
    for (const m of [null, 'x', [null, 7, [], ['k'], ['k', 1, 'x']]]) a.sesion._recibir({ ...hola, g: 5, m }, 'b');
    assert.deepEqual(a.gestos, []);
    for (let i = 1; i < 2000; i++) a.sesion._recibir({ t: 'gesto', raiz, g: 10 + i, k: `k${i}`, a: 'pulsar', v: 1 }, 'b');
    assert.ok(a.manos.get('b').size <= 512);
    red.cortar('a', 'b');
    assert.equal(a.manos.get('b').size, 0, 'y al irse se limpia');
  });
});
