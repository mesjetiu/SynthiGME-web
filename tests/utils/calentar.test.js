/**
 * Calentar el motor al girar la llave (utils/calentar.js): se hace una vez por contexto, no toca la aplicación, se corta con
 * cualquier cosa que se haga y no deja nada corriendo. Y las copias han de llevar las opciones de los módulos de verdad.
 */
import { getEventListeners } from 'node:events';
import { afterEach, beforeEach, describe, it, mock } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import '../mocks/localStorage.mock.js';

const RAIZ = new URL('../../src/assets/js/', import.meta.url);
const leer = (f) => readFileSync(new URL(f, RAIZ), 'utf8');

globalThis.document = Object.assign(new EventTarget(), { body: { classList: { toggle() {} } } });
globalThis.window = new EventTarget();
let nodos;
class Nodo {
  constructor(ctx, ...resto) {
    this.opciones = resto.at(-1); this.cables = []; this.suelto = false; nodos.push(this);
  }
  connect(a) { this.cables.push(a); }
  /** Con destino, quita ese cable; sin él, los quita todos, y es lo único que cuenta como soltarlo. */
  disconnect(a) {
    if (a) this.cables = this.cables.filter(c => c !== a); else { this.suelto = true; this.cables = []; }
  }
}
globalThis.AudioParam = class {};
for (const n of ['GainNode', 'DelayNode', 'ChannelSplitterNode']) globalThis[n] = class extends Nodo {};
globalThis.AudioWorkletNode = class extends Nodo {
  constructor(ctx, nombre, opciones) {
    super(ctx, opciones);
    this.nombre = nombre; this.mensajes = [];
    this.port = { postMessage: (m) => this.mensajes.push(m) };
    this.parameters = { get: () => this.param ??= Object.assign(new AudioParam(), { setValueAtTime() {}, setTargetAtTime() {} }) };
  }
};
const { CADA_UNA_MS, HUECO_MS, calentar, calentarCuando, dejarDeCalentar } = await import('../../src/assets/js/utils/calentar.js');
const { abrirApagado, calentarAlSonar, encender, iniciarEncendido, setEncenderAlAbrir } = await import('../../src/assets/js/encendido.js');
const { isEncendido, setEncendido } = await import('../../src/assets/js/utils/corriente.js');

const contexto = (state = 'running') => ({ state, destination: {} });
const worklets = () => nodos.filter(n => n.nombre);
const todoSuelto = () => nodos.every(n => n.suelto) && worklets().every(n => n.mensajes.at(-1).type === 'stop');
/** Cuántas escuchas tiene puestas en la pantalla y en la aplicación. */
const escuchas = () => ['pointerdown', 'pointerup', 'pointercancel', 'keydown'].reduce((n, t) => n + getEventListeners(window, t).length, 0)
  + ['synth:userInteraction', 'synth:sonidos', 'synth:patchPuesto'].reduce((n, t) => n + getEventListeners(document, t).length, 0);
/** Los cables puestos entre los nodos. */
const cables = () => nodos.reduce((n, x) => n + x.cables.length, 0);
const tocar = (tipo, datos) => window.dispatchEvent(Object.assign(new Event(tipo), datos));
/** Un toque: `que` es el selector de lo que hay debajo, o nada si es la vista pelada. */
const pulsar = (que) => {
  const e = new Event('pointerdown');
  Object.defineProperty(e, 'target', { value: { closest: (s) => (que && s.split(',').includes(que) ? {} : null) } });
  window.dispatchEvent(e);
};

beforeEach(() => { nodos = []; mock.timers.enable({ apis: ['setTimeout'] }); });
afterEach(() => { dejarDeCalentar(); mock.timers.reset(); });

describe('Calentar', () => {
  it('monta un sonido, pasa al otro con los mismos módulos, y al acabar no queda nada', async () => {
    const acaba = calentar(contexto());
    const primeros = worklets();
    assert.deepEqual([...new Set(primeros.map(n => n.nombre))].sort(),
      ['envelope-shaper', 'noise-generator', 'output-channel', 'sequencer', 'synth-oscillator', 'synthi-filter']);
    mock.timers.tick(CADA_UNA_MS);
    mock.timers.tick(HUECO_MS);
    assert.ok(primeros.every(n => !n.suelto && !n.mensajes.some(m => m.type === 'stop')), 'los del primero siguen: son los mismos');
    assert.deepEqual(worklets().slice(primeros.length).map(n => n.nombre).sort(), ['echo-adl', 'synth-oscillator'], 'y solo nacen los que faltaban');
    mock.timers.tick(CADA_UNA_MS);
    assert.equal(await acaba, 'hecho');
    assert.ok(todoSuelto());
    assert.equal(escuchas(), 0);
  });

  it('solo llega a la salida por una ganancia a cero', () => {
    const ctx = contexto();
    calentar(ctx);
    const llegan = nodos.filter(n => n.cables.includes(ctx.destination));
    assert.equal(llegan.length, 1);
    assert.equal(llegan[0].opciones.gain, 0);
  });

  it('lo que diga tarde una que ya acabó no toca a la siguiente', async () => {
    const dicho = mock.method(console, 'error', () => {});
    try {
      calentar(contexto());
      const vieja = worklets()[0];
      dejarDeCalentar();
      const cuantos = nodos.length;
      calentar(contexto());
      vieja.onprocessorerror();
      assert.ok(nodos.slice(cuantos).length > 0 && nodos.slice(cuantos).every(n => !n.suelto), 'la nueva sigue');
      dejarDeCalentar();
      assert.ok(todoSuelto(), 'y se deja cortar');
    } finally { dicho.mock.restore(); }
  });

  it('una vez por contexto', async () => {
    const ctx = contexto(), acaba = calentar(ctx);
    mock.timers.tick(CADA_UNA_MS); mock.timers.tick(CADA_UNA_MS);
    await acaba;
    const cuantos = nodos.length;
    assert.equal(await calentar(ctx), 'no');
    assert.equal(nodos.length, cuantos);
    calentar(contexto());
    assert.ok(nodos.length > cuantos, 'otro contexto, otra vez');
  });

  it('con el motor parado no hace nada, y no lo da por hecho', async () => {
    const ctx = contexto('suspended');
    assert.equal(await calentar(ctx), 'no');
    ctx.state = 'running';
    calentar(ctx);
    assert.ok(nodos.length > 0);
  });

  const cortes = {
    'una tecla del ordenador': () => tocar('keydown', { key: 'a' }),
    'un mando': () => pulsar('.knob'),
    'un pin': () => pulsar('.pin-btn'),
    'el teclado del mueble': () => pulsar('#tecladoEnMueble'),
    'un botón o un menú': () => pulsar('button'),
    'algo que se ha movido': () => document.dispatchEvent(new Event('synth:userInteraction')),
    'un sonido que se abre': () => document.dispatchEvent(new Event('synth:sonidos')),
    'MIDI, OSC, la sala, un patch o la llave': dejarDeCalentar
  };
  for (const [que, hacer] of Object.entries(cortes)) {
    // Antes del paso de un sonido al otro, a mitad (sin pines y todo dormido), y después
    for (const [cuando, tics, eco] of [['el primero', [100], 0], ['el paso', [CADA_UNA_MS, HUECO_MS / 2], 0], ['el segundo', [CADA_UNA_MS, HUECO_MS, 100], 1]]) {
      it(`lo corta en el acto ${que}, en ${cuando}`, async () => {
        const acaba = calentar(contexto());
        for (const ms of tics) mock.timers.tick(ms);
        assert.equal(worklets().filter(n => n.nombre === 'echo-adl').length, eco, 'está donde dice');
        hacer();
        assert.ok(todoSuelto());
        assert.equal(cables(), 0);
        assert.equal(escuchas(), 0);
        assert.equal(await acaba, 'cortado');
        const cuantos = nodos.length, dichos = worklets().map(n => n.mensajes.length);
        for (const ms of [HUECO_MS, CADA_UNA_MS, 5 * CADA_UNA_MS]) mock.timers.tick(ms);
        assert.equal(nodos.length, cuantos, 'y no vuelve');
        assert.equal(cables(), 0);
        assert.deepEqual(worklets().map(n => n.mensajes.length), dichos, 'ni les dice nada más');
      });
    }
  }

  it('pasear la vista, o la repetición de una tecla que ya estaba, no lo cortan', () => {
    calentar(contexto());
    pulsar(null);
    tocar('keydown', { repeat: true });
    assert.ok(nodos.every(n => !n.suelto));
  });

  it('si algo falla al montar, suelta lo que hubiera', async () => {
    const De = globalThis.ChannelSplitterNode;
    globalThis.ChannelSplitterNode = class { constructor() { throw new Error('no'); } };
    try { assert.equal(await calentar(contexto()), 'no'); } finally { globalThis.ChannelSplitterNode = De; }
    assert.ok(todoSuelto());
  });

  it('si falla en el paso, o se para un módulo, lo suelta todo y lo dice en el registro', async () => {
    const dicho = mock.method(console, 'error', () => {});
    try {
      const De = globalThis.AudioWorkletNode;
      let acaba = calentar(contexto());
      mock.timers.tick(CADA_UNA_MS);
      globalThis.AudioWorkletNode = class { constructor() { throw new Error('sin eco'); } };
      try { mock.timers.tick(HUECO_MS); } finally { globalThis.AudioWorkletNode = De; }
      assert.equal(await acaba, 'no');
      assert.ok(todoSuelto());
      assert.equal(dicho.mock.callCount(), 1);
      nodos = [];
      acaba = calentar(contexto());
      worklets()[0].onprocessorerror();
      assert.equal(await acaba, 'no');
      assert.ok(todoSuelto());
      assert.equal(dicho.mock.callCount(), 2);
    } finally { dicho.mock.restore(); }
  });
});

describe('Mientras arranca el sonido', () => {
  const arranca = () => {
    const ctx = contexto('suspended');
    let listo;
    const acaba = calentarCuando(new Promise(r => { listo = r; }), () => ctx);
    return { acaba, suena: async () => { ctx.state = 'running'; listo(); await null; await null; } };
  };

  it('no monta nada hasta que suena, y entonces sí', async () => {
    const { suena } = arranca();
    assert.equal(nodos.length, 0);
    await suena();
    assert.ok(worklets().length > 0);
  });

  it('el toque en un botón que lo despierta no lo quita', async () => {
    const { suena } = arranca();
    pulsar('button');
    window.dispatchEvent(new Event('pointerup'));
    await suena();
    assert.ok(worklets().length > 0);
  });

  for (const [que, hacer] of Object.entries({
    'un dedo que sigue en un mando': () => pulsar('.knob'),
    'una tecla': () => tocar('keydown', { key: 'a' }),
    'un sonido que se abre': () => document.dispatchEvent(new Event('synth:sonidos')),
    'MIDI, OSC, la sala, un patch o la llave': dejarDeCalentar
  })) {
    it(`si hay ${que}, no se empieza`, async () => {
      const { acaba, suena } = arranca();
      hacer();
      await suena();
      assert.equal(await acaba, 'cortado');
      assert.equal(nodos.length, 0);
      assert.equal(escuchas(), 0);
    });
  }

  it('si el sonido no arranca, no queda nada esperando', async () => {
    assert.equal(await calentarCuando(Promise.reject(new Error('sin audio')), () => null), 'no');
    assert.equal(escuchas(), 0);
  });
});

describe('Al encender', () => {
  /** El Synthi con el motor parado, como lo deja el navegador hasta el primer toque: `toque()` lo despierta. */
  const synthi = () => {
    const audioCtx = contexto('suspended');
    let toque;
    const despierta = new Promise(r => { toque = r; });
    const engine = { audioCtx, workletReady: true, seguirLaLlave() {}, despertar: () => { if (isEncendido()) toque(); } };
    const app = { engine, ensureAudio: async () => { await despierta; audioCtx.state = 'running'; return true; } };
    iniciarEncendido(app);
    return { app, engine };
  };
  const vueltas = async () => { for (let i = 0; i < 10; i++) await null; };
  const primerToque = async ({ engine }, que) => {
    pulsar(que);
    window.dispatchEvent(new Event('pointerup'));
    engine.despertar();
    await vueltas();
  };
  beforeEach(() => { localStorage.clear(); });

  it('girando la llave, una vez aunque se quite y se vuelva a poner', async () => {
    const { app } = synthi();
    abrirApagado();
    calentarAlSonar(app.ensureAudio());
    assert.equal(escuchas(), 0, 'apagado no hay nada que esperar');
    await encender();
    await vueltas();
    const cuantos = nodos.length;
    assert.ok(cuantos > 0);
    for (let i = 0; i < 3; i++) mock.timers.tick(CADA_UNA_MS);
    setEncendido(false);
    const todos = nodos.length;
    await encender();
    await vueltas();
    assert.equal(nodos.length, todos);
  });

  for (const que of [null, 'button']) {
    it(`«Encender al abrir»: calienta con el primer toque, ${que ? 'también en un botón' : 'en cualquier sitio'}, y se corta igual`, async () => {
      setEncenderAlAbrir(true);
      const s = synthi();
      abrirApagado();
      calentarAlSonar(s.app.ensureAudio());
      await vueltas();
      assert.equal(nodos.length, 0, 'sin tocar, el navegador no deja sonar');
      await primerToque(s, que);
      assert.ok(worklets().length > 0);
      assert.ok(!worklets()[0].suelto);
      pulsar('.knob');
      assert.ok(todoSuelto());
      const cuantos = nodos.length;
      calentarAlSonar(s.app.ensureAudio());
      await vueltas();
      assert.equal(nodos.length, cuantos, 'una vez por contexto');
    });
  }

  it('«Encender al abrir»: si el primer toque abre un sonido, no se pone en medio', async () => {
    setEncenderAlAbrir(true);
    const s = synthi();
    abrirApagado();
    calentarAlSonar(s.app.ensureAudio());
    dejarDeCalentar();   // lo primero que hace applyPatch, antes de esperar al sonido
    await primerToque(s, 'button');
    assert.equal(nodos.length, 0);
  });

  for (const matriz of ['largeMatrixAudio', 'largeMatrixControl']) {
    it(`con pines puestos (${matriz}) no calienta: el retraso caería encima de la primera nota`, async () => {
      const { app } = synthi();
      let pines = [];
      app.largeMatrixAudio = app.largeMatrixControl = { pinesPuestos: () => [] };
      app[matriz] = { pinesPuestos: () => pines };
      abrirApagado();
      const girando = encender();
      pines = [[0, 0, 'WHITE']];   // la sesión llega con la llave ya girada: se mira al ir a empezar
      await girando;
      await vueltas();
      assert.equal(nodos.length, 0);
      assert.equal(escuchas(), 0, 'y no se queda esperando');
      // Quitados, la próxima vez sí
      pines = [];
      setEncendido(false);
      await encender();
      await vueltas();
      assert.ok(worklets().length > 0);
    });

    it(`«Encender al abrir», con pines puestos (${matriz}): tampoco`, async () => {
      setEncenderAlAbrir(true);
      const s = synthi();
      s.app.largeMatrixAudio = s.app.largeMatrixControl = { pinesPuestos: () => [] };
      s.app[matriz] = { pinesPuestos: () => [[0, 0, 'WHITE']] };
      abrirApagado();
      calentarAlSonar(s.app.ensureAudio());
      await primerToque(s, 'button');
      assert.equal(nodos.length, 0);
    });
  }

  it('si falla al calentar, se enciende como siempre y queda dicho', async () => {
    const { engine } = synthi(), dicho = mock.method(console, 'error', () => {}), De = globalThis.AudioWorkletNode;
    abrirApagado();
    globalThis.AudioWorkletNode = class { constructor() { throw new Error('no hay'); } };
    try {
      await encender();
      await vueltas();
    } finally { globalThis.AudioWorkletNode = De; dicho.mock.restore(); }
    assert.equal(isEncendido(), true);
    assert.equal(engine.audioCtx.state, 'running');
    assert.equal(dicho.mock.callCount(), 1);
    assert.ok(nodos.every(n => n.suelto));
  });

  it('la aplicación lo pide al abrir, con su propio arranque', () => {
    assert.match(leer('app.js'), /const sonando = window\._synthApp\.ensureAudio\(\);\s+calentarAlSonar\(sonando\);/);
  });
});

describe('Lo que lo corta desde fuera de la pantalla', () => {
  for (const [f, donde] of [['osc/oscBridge.js', '  recibir(address, value, from) {'], ['midi/midiAccess.js', '_onMIDIMessage(event) {'], ['sala/puenteSynthi.js', '_avisar() {'],
    ['stateSerializer.js', 'export async function applyPatch('], ['encendido.js', 'export async function apagar(']]) {
    it(f, () => {
      const texto = leer(f), i = texto.indexOf(donde);
      assert.ok(i > 0);
      assert.match(texto.slice(i, i + 700), /dejarDeCalentar\(\);/);
    });
  }
  it('no pasa por la aplicación: ni motor, ni estado, ni sesión', () => {
    const traidos = [...leer('utils/calentar.js').matchAll(/^import .* from '(.+)';/gm)].map(m => m[1]);
    assert.deepEqual(traidos, ['../configs/index.js', '../core/memoriaSecuenciador.js', '../sonidos/catalogo.js', '../sonidos/memoria.js', './filtroD100.js', './logger.js']);
  });
});

describe('Las copias, como los módulos de verdad', () => {
  /** Las claves de un objeto escrito en el código, por encima: las de su primer nivel. */
  const claves = (texto, desde) => {
    let i = texto.indexOf('{', desde), hondo = 0, llano = '';
    do { const c = texto[i++]; if ('{[('.includes(c)) hondo++; else if ('}])'.includes(c)) hondo--; else if (hondo === 1) llano += c; } while (hondo);
    return llano.replace(/\/\/.*$/gm, '').split(',').map(t => t.split(':')[0].trim()).filter(k => /^\w+$/.test(k)).sort();
  };
  const MODULOS = {
    'synth-oscillator': ['core/engine.js', "outputChannelCount: [1, 1]"], 'noise-generator': ['modules/noise.js'], 'synthi-filter': ['modules/synthiFilter.js'],
    'envelope-shaper': ['modules/envelopeShaper.js'], 'output-channel': ['core/engine.js'], sequencer: ['modules/sequencerModule.js'], 'echo-adl': ['modules/echoADL.js']
  };
  const PONEN = ['numberOfInputs', 'numberOfOutputs', 'outputChannelCount', 'channelCount', 'channelCountMode', 'processorOptions'];
  const copias = () => {
    calentar(contexto()); mock.timers.tick(CADA_UNA_MS); mock.timers.tick(HUECO_MS);
    return new Map(worklets().map(n => [n.nombre, n.opciones]));
  };
  for (const [nombre, [fichero, marca]] of Object.entries(MODULOS)) {
    it(`${nombre}: las mismas opciones que en ${fichero}`, () => {
      const copia = copias().get(nombre), texto = leer(fichero);
      const crea = [...texto.matchAll(new RegExp(`new AudioWorkletNode\\([\\w.]+, '${nombre}', `, 'g'))].map(m => m.index)
        .find(i => !marca || texto.slice(i, i + 500).includes(marca));
      assert.ok(crea > 0, 'ya no se crea ahí: mirar utils/calentar.js');
      const suyas = claves(texto, crea).filter(k => k !== 'parameterData');
      assert.deepEqual(Object.keys(copia).filter(k => PONEN.includes(k)).sort(), suyas);
      const i = texto.indexOf('processorOptions: {', crea);
      if (i > 0 && i - crea < 900) assert.deepEqual(Object.keys(copia.processorOptions).sort(), claves(texto, i));
      for (const v of Object.values(copia.processorOptions)) assert.notEqual(v, undefined);
      // Los parámetros que se le ponen han de existir en su worklet
      const fuente = readFileSync(new URL(`worklets/${{ sequencer: 'sequencer' }[nombre] ?? nombre.replace(/-(adl|.)/g, (_, l) => l.toUpperCase())}.worklet.js`, RAIZ), 'utf8');
      for (const k of Object.keys(copia.parameterData ?? {})) assert.ok(fuente.includes(`'${k}'`), `${k} ya no es de ${nombre}`);
    });
  }

  it('los mensajes que se les mandan los entienden, y todos saben parar', () => {
    calentar(contexto()); mock.timers.tick(CADA_UNA_MS); mock.timers.tick(HUECO_MS); dejarDeCalentar();
    for (const n of worklets()) {
      const fuente = leer(`worklets/${n.nombre.replace(/-(adl|.)/g, (_, l) => l.toUpperCase())}.worklet.js`);
      for (const { type } of n.mensajes) assert.ok(fuente.includes(`'${type}'`), `${n.nombre} no entiende ${type}`);
    }
  });

  it('las tomas del secuenciador son las de su worklet', () => {
    const fuente = leer('worklets/sequencer.worklet.js'), copia = leer('utils/calentar.js');
    for (const [k, n] of [['voltageA', 2], ['voltageB', 3], ['voltageC', 5], ['key1', 4], ['key2', 7], ['key3', 10], ['key4', 11]]) assert.ok(fuente.includes(`['${k}', ${n}]`), k);
    assert.match(copia, /PISTA = \{ A: 2, B: 3, C: 5 \}, LLAVE = \{ 1: 4, 2: 7, 3: 10, 4: 11 \}, RELOJ = 12;/);
    assert.match(fuente, /const CH_CLOCK = 12;/);
  });
});
