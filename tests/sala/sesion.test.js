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
  const a = { id, synthi, sustituciones: 0, errores: [], gestos: [], manos: new Map(), toques: 0, maestros: [], marchas: [] };
  a.sesion = new SesionSala({
    id, nombre: id, reloj: red.reloj, transporte: red.transporte(id, opciones), estado: synthi,
    alCambiar: (claves) => { for (const k of claves) synthi.set(k, a.sesion.doc.valor(k)); },
    alSustituir: () => {
      a.sustituciones++;
      synthi.clear();
      for (const k of a.sesion.doc.claves()) synthi.set(k, a.sesion.doc.valor(k));
    },
    alError: (e) => a.errores.push(e),
    alMaestro: (soy) => a.maestros.push(soy),
    alMarcha: (d) => { if (d !== null) a.marchas.push(d); },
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

const foto = (a) => Object.fromEntries([...a.synthi].filter(([k, v]) => v !== null && !k.startsWith('sala/')).sort(([x], [y]) => (x < y ? -1 : 1)));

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

/** Alguien que sabe el nombre de la sala y manda lo que quiere, no lo que debe. */
describe('Sala: un aparato ajeno', () => {
  const conIntruso = () => {
    const { reloj, red } = montar();
    const a = aparato(red, 'a', { m: 1, 'audio/1/1': 'RED' });
    reloj.avanzar(5000);
    const b = aparato(red, 'b', { m: 2 });
    reloj.avanzar(ASENTADO);
    const oye = [];
    const x = red.transporte('x');
    x.entrar({ alMensaje: (m) => oye.push(m), alLlegar() {}, alMarchar() {} });
    reloj.avanzar(50);
    const raiz = a.sesion.raiz;
    const hola = (mas) => ({ t: 'hola', p: PROTOCOLO, id: 'x', nombre: 'x', raiz, edad: 1, h: '', g: 0, m: [], s: 1, yo: 1, ve: null, ma: null, d: false, q: null, ...mas });
    x.enviar(hola());
    reloj.avanzar(50);
    const siguen = (de) => {
      for (const [quien, v] of [[a, 'uno'], [b, 'dos']]) {
        quien.tocar('m', v);
        reloj.avanzar(MS_HOLA * 2);
        for (const o of [a, b]) assert.equal(o.synthi.get('m'), v, `${de}: lo que toca ${quien.id} llega a ${o.id}`);
      }
      assert.equal(a.synthi.get('audio/1/1'), 'RED', `${de}: y el pin sigue`);
      assert.equal(b.synthi.get('audio/1/1'), 'RED');
    };
    return { reloj, red, a, b, x, oye, raiz, hola, siguen };
  };

  it('una versión en el tope del contador no deja a nadie sin poder tocar', () => {
    const { reloj, x, raiz, a, b, siguen } = conIntruso();
    for (const n of [2 ** 50, 2 ** 50 - 1, 2 ** 40]) x.enviar({ t: 'cambios', raiz, e: [['m', 'intruso', n, 'x']] });
    reloj.avanzar(50);
    siguen('a los dos');
    // Si solo le llega a uno, y luego la pisa: el otro no se queda atrás
    a.sesion._recibir({ t: 'cambios', raiz, e: [['m', 'intruso', 2 ** 32, 'x']] }, 'x');
    siguen('a uno');
    assert.equal(a.sesion.doc.resumen(), b.sesion.doc.resumen());
  });

  it('un documento sin nada dentro no sustituye al de la sala', () => {
    const { reloj, x, siguen } = conIntruso();
    for (const e of [undefined, null, 'no', [], [[1, 2]], [['m', {}, 1, 'x']]]) x.enviar({ t: 'estado', raiz: { peso: 9e15, id: 'x' }, e });
    reloj.avanzar(50);
    siguen('vacío');
  });

  it('quien se presenta mal, o con el nombre de otro, no entra en la lista', () => {
    const { reloj, a, b, hola, red, siguen } = conIntruso();
    const y = red.transporte('y');
    y.entrar({ alMensaje() {}, alLlegar() {}, alMarchar() {} });
    reloj.avanzar(50);
    for (const id of [undefined, null, 7, {}, ['b'], '', 'x'.repeat(65)]) y.enviar(hola({ id }));
    a.sesion._recibir(hola({ id: 'a' }), 'y');
    reloj.avanzar(50);
    assert.deepEqual(a.sesion.aparatos().map(o => o.id), ['b', 'x', null]);
    for (const nombre of [{ toString: 1 }, ['<b>'], 7, null]) y.enviar(hola({ id: 'y', nombre }));
    reloj.avanzar(50);
    for (const o of a.sesion.aparatos()) assert.equal(typeof o.nombre, 'string');
    assert.equal(a.sesion.aparatos().at(-1).nombre, '');
    siguen('mal presentado');
  });

  it('veinte mil claves de más no dejan fuera un pin nuevo', () => {
    const { reloj, x, raiz, a, b, siguen } = conIntruso();
    x.enviar({ t: 'cambios', raiz, e: [...Array(25000).keys()].map(i => [`basura/${i}`, 1, 1, 'x']) });
    reloj.avanzar(50);
    assert.ok(a.sesion.doc.tamano <= 20000);
    a.tocar('audio/5/5', 'CYAN');
    reloj.avanzar(50);
    assert.equal(b.synthi.get('audio/5/5'), 'CYAN');
    siguen('lleno');
  });

  it('pedir mil veces lo mismo, o decir que tiene claves imposibles, no hace mandar de más', () => {
    const { reloj, x, raiz, oye, siguen } = conIntruso();
    oye.length = 0;
    x.enviar({ t: 'pide', raiz, k: Array(5000).fill('m') });
    x.enviar({ t: 'versiones', raiz, v: [['k'.repeat(1e6), 5, 'x']] });
    reloj.avanzar(50);
    for (const m of oye) assert.ok(JSON.stringify(m).length < 1000, m.t);
    siguen('pedigüeño');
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

describe('Sala: el máster', () => {
  /** Los que cada uno tiene por máster: ha de ser uno solo, y con el mismo candado. */
  const maestros = (...as) => [...new Set(as.map(a => { const { id, candado } = a.sesion.maestro(); return candado ? `${id}*` : id; }))];
  const sala = (ids, opciones) => {
    const { reloj, red } = montar(opciones);
    const as = {};
    for (const id of ids) { as[id] = aparato(red, id); reloj.avanzar(5000); }
    reloj.avanzar(ASENTADO);
    return { reloj, red, ...as };
  };
  /** Un móvil bloqueado: su página no hace nada mientras tanto. */
  const dormir = (a, reloj, ms) => {
    a.sesion._parar();
    const { _recibir } = a.sesion;
    a.sesion._recibir = () => {};
    reloj.avanzar(ms);
    delete a.sesion._recibir;
    assert.equal(a.sesion._recibir, _recibir);
    a.sesion._parar = reloj.cada(() => a.sesion._latido(), MS_HOLA);
    a.sesion._latido();
  };

  it('es el primero de la sala, y cualquiera puede serlo cuando quiera', () => {
    const { reloj, z, a, m } = sala(['z', 'a', 'm']);
    assert.deepEqual(maestros(z, a, m), ['z']);
    assert.deepEqual([z.maestros, a.maestros], [[], [false]]);
    assert.deepEqual(a.sesion.aparatos().map(x => [x.id, x.maestro]), [['z', true], ['m', false]]);
    assert.equal(m.sesion.tomarMaestro(), true);
    assert.equal(m.sesion.maestro().soy, true, 'sin esperar a nadie');
    reloj.avanzar(10);
    assert.deepEqual(maestros(z, a, m), ['m']);
    assert.deepEqual([z.maestros, m.maestros], [[false], [false, true]]);
  });

  it('con candado no se coge, hasta que lo quita él', () => {
    const { reloj, a, b } = sala(['a', 'b']);
    b.sesion.ponerCandado(true);
    assert.equal(b.sesion.maestro().candado, false, 'solo lo echa el máster');
    a.sesion.ponerCandado(true);
    reloj.avanzar(10);
    assert.deepEqual(maestros(a, b), ['a*']);
    assert.equal(b.sesion.tomarMaestro(), false);
    a.sesion.ponerCandado(false);
    reloj.avanzar(10);
    assert.equal(b.sesion.tomarMaestro(), true);
    reloj.avanzar(10);
    assert.deepEqual(maestros(a, b), ['b']);
  });

  it('varios a la vez, o con el candado a la vez: todos acaban viendo al mismo', () => {
    for (let s = 1; s <= 60; s++) {
      const azar = azarDe(s);
      const { reloj, red, ...as } = sala(['a', 'b', 'c', 'd'], { azar, retardo: [1, 200] });
      Object.assign(red, { perdida: 0.3, repeticion: 0.2 });
      for (let i = 0; i < 12; i++) {
        const { sesion } = as['abcd'[Math.floor(azar() * 4)]];
        if (azar() < 0.3) sesion.ponerCandado(azar() < 0.5);
        else sesion.tomarMaestro();
        reloj.avanzar(azar() * 150);
      }
      reloj.avanzar(MS_HOLA * 20);
      assert.equal(maestros(...Object.values(as)).length, 1, `semilla ${s}`);
      iguales(...Object.values(as));
    }
  });

  for (const candado of [false, true]) {
    it(`si se va, pasa al más antiguo${candado ? ', y sin el candado' : ''}; si vuelve, no lo recupera`, () => {
      const { reloj, red, z, m, a } = sala(['z', 'm', 'a']);
      z.sesion.ponerCandado(candado);
      reloj.avanzar(10);
      z.sesion.salir();
      reloj.avanzar(100);
      assert.deepEqual(maestros(m, a), ['m']);
      const otra = aparato(red, 'z2');
      reloj.avanzar(ASENTADO);
      assert.deepEqual(maestros(m, a, otra), ['m']);
    });
  }

  it('si se cae sin despedirse, se nota al callar', () => {
    const { reloj, red, z, m, a } = sala(['z', 'm', 'a']);
    z.sesion._parar();
    red.nodos.delete('z');
    reloj.avanzar(MS_CALLADO + MS_HOLA * 2);
    assert.deepEqual(maestros(m, a), ['m']);
  });

  it('un corte de la red no se lo quita a nadie: quien estuvo solo lo devuelve al volver', () => {
    for (const cortado of ['a', 'b', 'c']) {
      const { reloj, red, a, b, c } = sala(['a', 'b', 'c']);
      b.sesion.tomarMaestro();
      b.sesion.ponerCandado(true);
      reloj.avanzar(10);
      for (const o of 'abc') if (o !== cortado) red.cortar(cortado, o);
      reloj.avanzar(60000);
      assert.equal({ a, b, c }[cortado].sesion.maestro().soy, true, 'solo, lo lleva él');
      for (const o of 'abc') if (o !== cortado) red.conectar(cortado, o);
      reloj.avanzar(ASENTADO);
      // El cortado era el máster: los otros dos siguieron sin él, con el más antiguo
      assert.deepEqual(maestros(a, b, c), [cortado === 'b' ? 'a' : 'b*']);
    }
  });

  it('un móvil que se duerme no se lo quita a nadie al despertar, y si era el máster ya no lo es', () => {
    for (const conexion of ['viva', 'perdida']) {
      for (const [duerme, queda] of [['b', 'a'], ['a', 'b']]) {
        const s = sala(['a', 'b']);
        const { reloj, red, a, b } = s;
        if (conexion === 'perdida') {
          // Al despertar se entera de golpe de que se cortó
          const { alMarchar } = red.nodos.get(duerme);
          const avisos = [];
          red.nodos.get(duerme).alMarchar = (c) => avisos.push(c);
          reloj.en(5000, () => red.cortar('a', 'b'));
          dormir(s[duerme], reloj, 60000);
          red.nodos.get(duerme).alMarchar = alMarchar;
          avisos.forEach(alMarchar);
          reloj.avanzar(1000);
          red.conectar('a', 'b');
        } else dormir(s[duerme], reloj, 60000);
        assert.equal(s[queda].sesion.maestro().soy, true);
        reloj.avanzar(ASENTADO);
        assert.deepEqual(maestros(a, b), [queda], `${duerme} duerme, conexión ${conexion}`);
      }
    }
  });

  it('por dónde va llega en orden, y quien entra lo recibe', () => {
    const { reloj, red, a, b } = sala(['a', 'b']);
    b.sesion.marchar('no soy yo');
    a.sesion.marchar('uno');
    reloj.avanzar(10);
    a.sesion.marchar('varios', 'queda');
    reloj.avanzar(10);
    assert.deepEqual([a.marchas, b.marchas], [[], ['uno', 'varios']]);
    const c = aparato(red, 'c');
    reloj.avanzar(100);
    assert.deepEqual(c.marchas, ['queda'], 'sin esperar al siguiente paso');
  });

  it('con pérdida y desorden nunca va hacia atrás, y acaba en el último', () => {
    for (let s = 1; s <= 40; s++) {
      const { reloj, red, a, b, c } = sala(['a', 'b', 'c'], { azar: azarDe(s), retardo: [1, 120] });
      Object.assign(red, { perdida: 0.4, repeticion: 0.3 });
      for (let i = 1; i <= 100; i++) { a.sesion.marchar(i); reloj.avanzar(25); }
      reloj.avanzar(MS_HOLA * 15);
      for (const x of [b, c]) {
        assert.ok(x.marchas.every((v, i) => !i || v >= x.marchas[i - 1]), `semilla ${s}: ${x.marchas}`);
        assert.equal(x.marchas.at(-1), 100);
      }
    }
  });

  it('quien no ve al máster lo sigue por un tercero, y no se lo quita', () => {
    const { reloj, red } = montar();
    const [a, b, c, d] = ['a', 'b', 'c', 'd'].map(id => aparato(red, id, {}, { conectar: false }));
    reloj.avanzar(3000);
    for (const par of ['ab', 'bc', 'cd']) { red.conectar(...par); reloj.avanzar(MS_HOLA * 3); }
    const de = maestros(a, b, c, d);
    assert.equal(de.length, 1);
    a.sesion.tomarMaestro();
    reloj.avanzar(MS_HOLA * 4);
    for (const x of [b, c, d]) x.marchas.length = 0;
    const antes = red.enviados;
    a.sesion.marchar(7);
    reloj.avanzar(20);
    assert.deepEqual([b, c, d].map(x => x.marchas), [[7], [7], [7]]);
    assert.ok(red.enviados - antes <= 5, 'ni se queda dando vueltas');
    const cambios = [a, b, c, d].map(x => x.maestros.length);
    reloj.avanzar(120000);
    assert.deepEqual(maestros(a, b, c, d), ['a']);
    assert.deepEqual([a, b, c, d].map(x => x.maestros.length), cambios);
    red.cortar('a', 'b');
    reloj.avanzar(MS_CALLADO + MS_HOLA * 4);
    assert.equal(maestros(b, c, d).length, 1);
    assert.notEqual(maestros(b, c, d)[0], 'a', 'y si falta de verdad, se nota también de lejos');
  });

  it('con la red mala, gente que entra y sale y máster cambiante, siempre acaba habiendo uno', () => {
    for (let s = 1; s <= 80; s++) {
      const azar = azarDe(s);
      const { reloj, red } = montar({ azar, perdida: 0.3, repeticion: 0.2, retardo: [1, 400] });
      let n = 0;
      const nuevo = () => aparato(red, `${'qwertyuiop'[Math.floor(azar() * 10)]}${n++}`);
      const as = [nuevo(), nuevo()];
      for (let i = 0; i < 60; i++) {
        const a = as[Math.floor(azar() * as.length)];
        const x = azar();
        if (x < 0.15 && as.length < 5) as.push(nuevo());
        else if (x < 0.3 && as.length > 1) as.splice(as.indexOf(a), 1)[0].sesion.salir();
        else if (x < 0.5) a.sesion.tomarMaestro();
        else if (x < 0.6) a.sesion.ponerCandado(azar() < 0.5);
        else a.sesion.marchar(i);
        reloj.avanzar(azar() * 3000);
      }
      reloj.avanzar(MS_HOLA * 40);
      iguales(...as);
      const [id] = maestros(...as);
      assert.equal(maestros(...as).length, 1, `semilla ${s}`);
      assert.ok(as.some(a => a.id === id.replace('*', '')), `semilla ${s}: ${id} está en la sala`);
      assert.equal(as.filter(a => a.sesion.maestro().soy).length, 1);
    }
  });

  it('la basura no rompe nada', () => {
    const { reloj, a, b } = sala(['a', 'b']);
    const raiz = a.sesion.raiz;
    for (const q of [null, 7, [], ['a', 1, 'x'], ['b'], ['b', 0, 'x'], ['b', 1.5, 'x'], ['', 1, 'x'], [7, 1, 'x']]) b.sesion._recibir({ t: 'marcha', raiz, q }, 'a');
    for (let i = 0; i < 100; i++) b.sesion._recibir({ t: 'marcha', raiz, q: [`x${i}`, 1, 'x'] }, 'a');
    assert.ok(b.sesion._marchas.size <= 20);
    b.sesion._recibir({ t: 'marcha', raiz: { peso: 9e9, id: 'otra' }, q: ['a', 9e6, 'x'] }, 'a');
    assert.deepEqual(b.marchas, [], 'solo vale la del máster, más nueva y del mismo documento');
    for (const v of [7, null, true, '*', '']) {
      a.sesion.escribir([['sala/maestro', v]]);
      reloj.avanzar(MS_HOLA * 4);
      assert.equal(maestros(a, b).length, 1);
      assert.ok(['a', 'b'].includes(maestros(a, b)[0]), `${v}: se nombra a alguien que está`);
    }
  });
});
