/**
 * Un solo secuenciador para toda la sala: varios Synthis con su módulo y su
 * worklet de verdad, la sesión y el enlace, sobre la red de mentira y con el
 * tiempo simulado. Lo lleva el máster; los demás dan sus pasos.
 */
import { describe, it, beforeEach, afterEach, mock } from 'node:test';
import assert from 'node:assert/strict';
import '../mocks/localStorage.mock.js';

global.window ??= { addEventListener() {}, removeEventListener() {} };
global.document ??= { dispatchEvent() {}, addEventListener() {}, removeEventListener() {} };
const { secuenciador, ENTRADA } = await import('../mocks/secuenciador.mock.js');
const { EnlaceSynthi } = await import('../../src/assets/js/sala/enlaceSynthi.js');
const { SesionSala, MS_HOLA, MS_CALLADO } = await import('../../src/assets/js/sala/sesion.js');
const { Pulsados } = await import('../../src/assets/js/core/pulsados.js');
const { UndoRedoManager } = await import('../../src/assets/js/state/undoRedoManager.js');
const { RelojSimulado, RedEnMemoria, azarDe } = await import('../mocks/salaEnMemoria.mock.js');

const A = 2;
const TODAS = { voltageA: 10, voltageB: 10, voltageC: 10, voltageD: 10, voltageE: 10, voltageF: 10, key1: 5, key2: 5, key3: 5, key4: 5 };

let reloj, red, as;
beforeEach(() => {
  reloj = new RelojSimulado();
  red = new RedEnMemoria(reloj, { azar: azarDe(3), retardo: [1, 10] });
  as = [];
  mock.timers.enable({ apis: ['setInterval', 'setTimeout'] });
  mock.method(performance, 'now', () => reloj.t);
});
afterEach(() => { for (const a of as) a.enlace.detener(); mock.timers.reset(); mock.restoreAll(); });

function aparato(id, { audio = true, cable = true } = {}) {
  const s = secuenciador({ audio });
  for (const [k, v] of Object.entries(TODAS)) s.sec.setKnob(k, v);
  s.sec.setClockRate(7); // unos 8 pasos por segundo
  const visor = [];
  s.sec.onCounterChange = (paso) => visor.push(paso);
  s.sec.onReset = (paso) => visor.push(paso);
  s.sec.onOverflow = () => visor.push('ofof');
  s.sec.onTestMode = () => visor.push('CAll');
  s.cable = cable;
  const pulsados = new Pulsados();
  pulsados.registrar('boton', { pulsar: (b) => s.sec.pressButton(b) });
  const app = { engine: {}, _sequencerModule: s.sec, _sequencerSwitchUIs: Object.fromEntries(Object.keys(s.sec.switches).map(k => [k, { setState() {} }])) };
  // El reloj interno, con una perilla de mentira: solo viaja lo que tiene mando
  const knob = { getValue: () => s.sec.values.clockRate / 10, setValue: (v) => s.sec.setClockRate(v * 10) };
  app._sequencerKnobs = { clockRate: knob };
  const enlace = new EnlaceSynthi(app, { historial: new UndoRedoManager(), pulsados });
  const sesion = new SesionSala({
    id, nombre: id, reloj, transporte: red.transporte(id), estado: enlace.leer(),
    alCambiar: (c) => enlace.aplicar(c), alSustituir: () => enlace.sustituir(), alGesto: (...g) => enlace.gesto(...g),
    alMaestro: (soy) => enlace.maestro(soy), alMarcha: (d) => enlace.marcha(d)
  });
  const a = { id, ...s, s, visor, enlace, sesion, parado: false, toque: (b) => pulsados.toque(`boton/${b}`) };
  Object.defineProperty(a, 'contador', { get: () => s.sec.workletNode.procesador._counter });
  a.memoria = () => s.sec.workletNode.procesador._eventMemory;
  enlace.iniciar(sesion);
  sesion.entrar();
  as.push(a);
  return a;
}

/** Pasan unos ms: suena, se mira, se manda y llega. Tres bloques son 8 ms justos. */
function pasar(ms) {
  for (let t = 0; t < ms; t += 8) {
    for (const a of as) if (!a.parado) { a.s.bloques(3); a.s.entregar(); }
    reloj.avanzar(8);
    mock.timers.tick(8);
  }
}
const dos = (o1, o2) => { const a = aparato('a', o1); pasar(3000); const b = aparato('b', o2); pasar(1000); return [a, b]; };
/** Una rampa grabada en A: el paso n, a n/10 V. */
function rampa(s, n = 60) {
  const otro = secuenciador();
  otro.sec.setSwitch('abKey1', true);
  otro.sec.pressButton('runForward');
  for (let i = 1; i <= n; i++) { otro.poner(ENTRADA.ace, i / 10); otro.bloques(); otro.pulso(); }
  otro.entregar();
  s.sec.setMemoria(otro.sec.getMemoria());
}
const voltios = (a) => Math.round(a.s.sale(A) * 10) / 10;

describe('Sala: un solo secuenciador', () => {
  it('el botón se aprieta en cualquiera, lo ejecuta el máster, y los demás dan sus pasos', () => {
    const [a, b] = dos();
    rampa(a);
    pasar(500);
    b.toque('runForward');
    pasar(3000);
    assert.ok(a.contador > 15, `va por el ${a.contador}`);
    assert.ok(Math.abs(b.contador - a.contador) <= 1, 'como mucho, el que va de camino');
    b.toque('stop');
    pasar(200);
    const aqui = a.contador;
    pasar(2000);
    assert.deepEqual([a.contador, b.contador], [aqui, aqui]);
    assert.deepEqual([voltios(a), voltios(b)], [aqui / 10, aqui / 10], 'sacado de su copia de la memoria');
    assert.equal(b.visor.at(-1), aqui);
    assert.deepEqual([...new Set(b.visor.filter(p => p))], Array.from({ length: aqui }, (_, i) => i + 1), 'sin saltarse ninguno');
  });

  it('quien sigue no corre su reloj ni hace caso a sus entradas, y no graba', () => {
    const [a, b] = dos({ cable: false }, { cable: false });
    const antes = b.s.pulsos;
    b.toque('runForward');
    b.s.sec.setSwitch('abKey1', true);
    pasar(200);
    assert.equal(b.s.pulsos, antes);
    b.s.poner(ENTRADA.ace, 5);
    for (const e of ['reloj', 'reset', 'atras', 'parar']) { b.s.poner(ENTRADA[e], 5); pasar(100); b.s.poner(ENTRADA[e], 0); pasar(100); }
    assert.equal(b.contador, 0);
    assert.equal(b.s.sec.getMemoria(), '');
    // Las del máster sí
    a.s.poner(ENTRADA.ace, 3);
    for (let i = 0; i < 4; i++) { a.s.poner(ENTRADA.reloj, 5); pasar(48); a.s.poner(ENTRADA.reloj, 0); pasar(48); }
    assert.deepEqual([a.contador, b.contador], [4, 4]);
  });

  it('lo que graba el máster lo tienen todos, al llegar a ese paso', () => {
    const [a, b] = dos();
    a.s.sec.setClockRate(9.6);
    b.s.sec.setSwitch('abKey1', true);
    pasar(100);
    b.toque('runForward');
    for (let i = 0; i < 40; i++) {
      a.s.poner(ENTRADA.ace, (i % 14) / 2);
      pasar(40);
      assert.ok(Math.abs(voltios(a) - voltios(b)) < 0.05 || a.contador !== b.contador, `paso ${a.contador}`);
    }
    b.toque('stop');
    pasar(300);
    assert.notEqual(a.s.sec.getMemoria(), '');
    assert.deepEqual(b.memoria(), a.memoria());
  });

  it('con un oscilador de fuera a 500 pasos por segundo: pocos mensajes, y acaban en el mismo', () => {
    const [a, b] = dos({ cable: false }, { cable: false });
    a.s.oscilador = 500;
    rampa(a);
    pasar(200);
    const antes = red.enviados;
    a.toque('runForward');
    pasar(1200);
    const van = red.enviados - antes;
    assert.ok(a.contador > 500, `van ${a.contador}`);
    assert.ok(van < 60, `${van} mensajes en 1,2 s`);
    assert.ok(Math.abs(a.contador - b.contador) < 40, `${a.contador} y ${b.contador}`);
    a.toque('stop');
    pasar(200);
    assert.equal(b.contador, a.contador);
  });

  it('los pasos que llegan juntos se dan repartidos, con su pulso en la fila 88', () => {
    const [a, b] = dos();
    a.s.sec.setClockRate(10); // 50 por segundo
    pasar(200);
    a.toque('runForward');
    pasar(500);
    const seguidos = [];
    const antes = [b.contador, b.s.pulsos];
    for (let i = 0; i < 125; i++) {
      pasar(8);
      seguidos.push(b.contador);
    }
    const saltos = seguidos.slice(1).map((v, i) => v - seguidos[i]);
    assert.ok(Math.max(...saltos) <= 2 && Math.min(...saltos) === 0, saltos.join());
    assert.ok(b.contador - antes[0] > 40, `${b.contador - antes[0]} pasos`);
    assert.equal(b.s.pulsos - antes[1], b.contador - antes[0], 'un pulso por paso');
  });

  it('Reset, Master Reset, Test y el final se ven y suenan igual', () => {
    const [a, b] = dos({ cable: false }, { cable: false });
    rampa(a);
    pasar(300);
    const iguales = (texto) => {
      pasar(100);
      assert.equal(b.contador, a.contador, texto);
      assert.equal(b.visor.at(-1), a.visor.at(-1), texto);
      for (let c = 0; c < 12; c++) assert.equal(b.s.sale(c), a.s.sale(c), `${texto}, canal ${c}`);
    };
    for (const boton of ['stepForward', 'stepForward', 'stepReverse', 'testOP', 'stop', 'stepForward', 'masterReset', 'stepForward', 'resetSequence', 'stepReverse']) {
      b.toque(boton);
      iguales(boton);
    }
    a.s.sec.setMemoria('');
    for (let i = 0; i < 1030; i++) { a.toque('stepForward'); if (i % 50 === 0) pasar(8); }
    iguales('el final');
    assert.deepEqual([b.contador, b.visor.at(-1)], [1023, 'ofof']);
    a.toque('stepReverse');
    iguales('y de vuelta');
    assert.equal(b.visor.at(-1), 1022);
  });

  it('quien entra tarde recibe lo grabado y por dónde va, aunque tenga lo suyo', () => {
    const a = aparato('a');
    rampa(a);
    a.toque('runForward');
    pasar(4000);
    const b = aparato('b');
    b.s.sec.setMemoria('');
    b.toque('runReverse');
    pasar(600);
    assert.deepEqual(b.memoria(), a.memoria());
    assert.ok(a.contador > 20 && Math.abs(b.contador - a.contador) <= 1, `${a.contador} y ${b.contador}`);
  });

  it('sin audio también se ve por dónde va, y al arrancarlo suena desde ahí', () => {
    const [a, b] = dos({}, { audio: false });
    rampa(a);
    a.toque('runForward');
    pasar(2000);
    assert.ok(Math.abs(b.visor.at(-1) - a.contador) <= 1);
    a.toque('stop');
    pasar(200);
    b.s.arrancar();
    for (const [k, v] of Object.entries(TODAS)) b.s.sec.setKnob(k, v);
    pasar(100);
    assert.equal(b.contador, a.contador);
    assert.equal(voltios(b), voltios(a));
  });

  it('otro se hace máster con la secuencia en marcha: sigue desde el último paso', () => {
    const [a, b] = dos();
    a.toque('runForward');
    pasar(2000);
    const iba = a.contador;
    b.sesion.tomarMaestro();
    pasar(200);
    assert.ok(b.contador >= iba && b.contador <= iba + 3, `${iba} → ${b.contador}`);
    pasar(2000);
    assert.ok(b.contador > iba + 10, 'sigue');
    assert.ok(Math.abs(a.contador - b.contador) <= 1, 'y ahora sigue el otro');
    const pasos = a.visor.slice(a.visor.lastIndexOf(iba));
    assert.ok(pasos.every((p, i) => !i || p - pasos[i - 1] <= 1), `sin saltos: ${pasos}`);
  });

  it('si cae el que lo lleva, otro lo continúa', () => {
    const a = aparato('a'); pasar(3000);
    const b = aparato('b'); pasar(3000);
    const c = aparato('c'); pasar(MS_HOLA * 2);
    rampa(a);
    a.toque('runForward');
    pasar(2000);
    const iba = a.contador;
    // Desaparece: ni suena, ni habla, ni avisa
    a.parado = true;
    a.sesion._parar();
    a.enlace._sesion = null;
    red.nodos.delete('a');
    pasar(MS_CALLADO + MS_HOLA * 2);
    assert.equal(b.sesion.maestro().soy, true);
    assert.ok(b.contador > iba, `de ${iba} a ${b.contador}`);
    assert.ok(Math.abs(c.contador - b.contador) <= 1);
    const pasos = b.visor.filter(p => p);
    assert.ok(pasos.every((p, i) => !i || p - pasos[i - 1] === 1), 'desde el último paso');
  });

  it('al salir de la sala cada uno sigue con el suyo, con lo que había', () => {
    const [a, b] = dos();
    rampa(a);
    a.toque('runForward');
    pasar(1500);
    b.enlace.detener();
    b.sesion.salir();
    const iba = b.contador;
    pasar(2000);
    assert.ok(b.contador > iba + 10);
    b.s.sec.pressButton('stop');
    pasar(100);
    const queda = b.contador;
    pasar(500);
    assert.equal(b.contador, queda, 'sus botones vuelven a ser suyos');
    assert.deepEqual(b.memoria(), a.memoria());
  });

  it('con la red mala todo acaba igual', () => {
    for (let s = 1; s <= 6; s++) {
      for (const x of as.splice(0)) { x.enlace.detener(); x.sesion.salir(); }
      const azar = azarDe(s);
      red = new RedEnMemoria(reloj, { azar, retardo: [1, 150] });
      const grupo = ['a', 'b', 'c'].map(id => { const x = aparato(id); pasar(2400); return x; });
      pasar(MS_HOLA * 2);
      Object.assign(red, { perdida: 0.3, repeticion: 0.2 });
      grupo[0].s.sec.setClockRate(10);
      grupo[0].s.sec.setSwitch('cdKey2', true);
      for (let i = 0; i < 40; i++) {
        const x = grupo[Math.floor(azar() * 3)];
        const que = azar();
        if (que < 0.15) x.sesion.tomarMaestro();
        else if (que < 0.6) x.toque(['runForward', 'runReverse', 'stop', 'resetSequence', 'stepForward'][Math.floor(azar() * 5)]);
        for (const y of grupo) y.s.poner(ENTRADA.ace, azar() * 7);
        pasar(8 * Math.ceil(azar() * 40));
      }
      const maestro = () => grupo.find(x => x.sesion.maestro().soy);
      maestro().toque('stop');
      pasar(MS_HOLA * 12);
      const m = maestro();
      for (const x of grupo) {
        assert.equal(x.contador, m.contador, `semilla ${s}`);
        assert.deepEqual(x.memoria(), m.memoria(), `semilla ${s}: ${x.id}`);
        assert.equal(voltios(x), voltios(m));
      }
    }
  });

  it('lo disparatado no se sigue', () => {
    const [a, b] = dos();
    const bien = { pasos: [5], ms: 0, transporte: 0, desborde: false, salida: 0, vista: 0 };
    for (const mal of [null, 7, {}, { ...bien, pasos: [] }, { ...bien, pasos: [1024] }, { ...bien, pasos: [1.5] }, { ...bien, pasos: Array(65).fill(1) },
      { ...bien, ms: -1 }, { ...bien, ms: 1e9 }, { ...bien, transporte: 4 }, { ...bien, desborde: 1 }, { ...bien, salida: 3 }, { ...bien, vista: '1' }]) a.sesion.marchar(mal);
    pasar(100);
    assert.equal(b.contador, 0);
    a.sesion.marchar(bien);
    pasar(100);
    assert.equal(b.contador, 5);
  });
});
