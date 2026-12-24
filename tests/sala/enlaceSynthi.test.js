/**
 * El enlace de la sala con el Synthi (sala/enlaceSynthi.js), con los
 * osciladores y las matrices de verdad: lo que llega mueve el mando y cambia
 * el audio, no se reenvía, y no se le arranca a nadie del dedo.
 */
import { describe, it, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { JSDOM } from 'jsdom';

const dom = new JSDOM('<!DOCTYPE html><html><body></body></html>', { pretendToBeVisual: true });
global.window = dom.window;
global.document = dom.window.document;
global.CustomEvent = dom.window.CustomEvent;
global.HTMLElement = dom.window.HTMLElement;
global.MutationObserver = dom.window.MutationObserver;
global.getComputedStyle = dom.window.getComputedStyle;
global.requestAnimationFrame = (fn) => setTimeout(fn, 0);
global.cancelAnimationFrame = (id) => clearTimeout(id);
global.localStorage = { getItem: () => null, setItem() {}, removeItem() {} };

const { SGME_Oscillator } = await import('../../src/assets/js/ui/sgmeOscillator.js');
const { LargeMatrix } = await import('../../src/assets/js/ui/largeMatrix.js');
const { UndoRedoManager } = await import('../../src/assets/js/state/undoRedoManager.js');
const { EnlaceSynthi, leerPin } = await import('../../src/assets/js/sala/enlaceSynthi.js');
const { ponerPinEnEstado } = await import('../../src/assets/js/state/pinEnEstado.js');
const { PARAMETROS, ponerEnRuta } = await import('../../src/assets/js/sala/mandos.js');
const { KeyboardModule } = await import('../../src/assets/js/modules/keyboard.js');
const { Pulsados, AQUI } = await import('../../src/assets/js/core/pulsados.js');
const { SesionSala } = await import('../../src/assets/js/sala/sesion.js');
const { RelojSimulado, RedEnMemoria, azarDe } = await import('../mocks/salaEnMemoria.mock.js');

const espera = (ms = 5) => new Promise(r => setTimeout(r, ms));
const abiertos = [];
afterEach(() => { for (const a of abiertos.splice(0)) a.enlace.detener(); document.body.innerHTML = ''; });

/** Un Synthi con sus 12 osciladores y sus dos matrices, y un audio que solo apunta. */
function synthi({ conexionLenta = 0, teclados = false } = {}) {
  const audio = [];
  const conectados = new Set();
  const app = { engine: { dspEnabled: true, ensureWorkletReady: async () => true }, _oscillatorUIs: {} };
  for (let n = 1; n <= 12; n++) {
    const ui = new SGME_Oscillator({
      id: `panel3-osc-${n}`,
      knobOptions: PARAMETROS.map((p) => ({
        min: 0, max: p === 'frequency' ? 10 : 1, initial: p === 'frequency' ? 5 : 0,
        onChange: v => audio.push([`osc/${n}/${p}`, v])
      })),
      onRangeChange: r => audio.push([`osc/${n}/range`, r])
    });
    document.body.appendChild(ui.createElement());
    app._oscillatorUIs[ui.id] = ui;
  }
  const matriz = (nombre, defecto) => {
    const marco = document.createElement('div');
    marco.className = 'matrix-container';
    const tabla = document.createElement('table');
    marco.appendChild(tabla);
    document.body.appendChild(marco);
    const mapa = new Map([...Array(6).keys()].map(i => [i, {}]));
    const m = new LargeMatrix(tabla, {
      rows: 8, cols: 8, box: { x: 0, y: 0, w: 96, h: 96 }, hiddenRows: [7], sourceMap: mapa, destMap: mapa, defaultPinColor: defecto,
      onToggle: async (r, c, activo, btn, color) => {
        if (activo && conexionLenta) await espera(conexionLenta);
        if (activo) conectados.add(`${nombre}/${r}/${c}`); else conectados.delete(`${nombre}/${r}/${c}`);
        audio.push([`${nombre}/${r}/${c}`, activo ? color : null]);
        return true;
      }
    });
    m.onPinColorChange = (r, c, color) => audio.push([`${nombre}/${r}/${c}`, color]);
    m.build();
    return m;
  };
  if (teclados) app._keyboardModules = { upper: new KeyboardModule(app.engine, 'u', 'upper'), lower: new KeyboardModule(app.engine, 'l', 'lower') };
  app.largeMatrixAudio = matriz('audio', 'WHITE');
  app.largeMatrixControl = matriz('control', 'GREEN');
  return { app, audio, conectados };
}

/** Varios Synthis en la misma sala. */
function sala(n, opciones) {
  const reloj = new RelojSimulado();
  const red = new RedEnMemoria(reloj);
  const as = [...Array(n).keys()].map(i => ({ ...synthi(opciones), id: 'abc'[i] }));
  for (const a of as) {
    a.historial = new UndoRedoManager();
    a.oido = [];
    a.pulsados = new Pulsados();
    for (const tipo of ['tecla', 'gate', 'boton']) {
      a.pulsados.registrar(tipo, { pulsar: (k, v) => a.oido.push(`+${tipo}/${k}:${v}`), soltar: (k) => a.oido.push(`-${tipo}/${k}`) });
    }
    a.enlace = new EnlaceSynthi(a.app, { historial: a.historial, pulsados: a.pulsados });
    a.sesion = new SesionSala({
      id: a.id, reloj, transporte: red.transporte(a.id), estado: a.enlace.leer(),
      alCambiar: (claves) => a.enlace.aplicar(claves), alSustituir: () => a.enlace.sustituir(),
      alGesto: (...g) => a.enlace.gesto(...g)
    });
    a.osc = (k) => a.app._oscillatorUIs[`panel3-osc-${k}`];
    a.enlace.iniciar(a.sesion);
    clearInterval(a.enlace._reloj); // el muestreo lo lleva la prueba
    abiertos.push(a);
  }
  const pasar = (ms = 40) => { for (const a of as) a.enlace.muestrear(); reloj.avanzar(ms); };
  return { as, red, reloj, pasar, entrar: (i) => { as[i].sesion.entrar(); reloj.avanzar(7000); } };
}

const clic = (m, r, c) => {
  const btn = m.getPinElement(r, c);
  btn.dispatchEvent(new window.MouseEvent('click', { bubbles: true }));
};

describe('Sala: claves', () => {
  it('los pines, y nada que no lo sea', () => {
    assert.deepEqual(leerPin('control/3/65'), { matriz: 'control', r: 3, c: 65 });
    for (const k of ['osc/1/range', 'audio/-1/2', 'audio/1/200', 'audio/1', 'filtro/1/2', '']) assert.equal(leerPin(k), null, k);
    const estado = { modules: { matrixAudio: { connections: [[2, 2, 'RED']] } } };
    ponerPinEnEstado(estado, leerPin('audio/1/5'), 'CYAN');
    ponerPinEnEstado(estado, leerPin('audio/2/2'), null);
    ponerPinEnEstado(estado, leerPin('control/2/2'), 'RED');
    assert.deepEqual(estado.modules, { matrixAudio: { connections: [[1, 5, 'CYAN']] } });
  });
});

describe('Sala: de un Synthi a otro', () => {
  it('un giro mueve el mando del otro, cambia su audio y no vuelve', () => {
    const { as: [a, b], entrar, pasar, red } = sala(2);
    entrar(0); entrar(1);
    b.audio.length = 0;
    const antes = red.enviados;
    a.osc(3).knobs[2].setValue(0.42);
    pasar();
    assert.equal(b.osc(3).knobs[2].getValue(), 0.42);
    assert.deepEqual(b.audio, [['osc/3/sineLevel', 0.42]]);
    for (let i = 0; i < 10; i++) pasar(10);
    assert.equal(red.enviados - antes, 1, 'ni eco ni repetición');
  });

  it('el rango cambia la palanca y el audio, aunque no se toque la frecuencia', () => {
    const { as: [a, b], entrar, pasar } = sala(2);
    entrar(0); entrar(1);
    b.audio.length = 0;
    a.osc(1)._rangeEl.click();
    pasar();
    assert.equal(b.osc(1).rangeState, 'lo');
    assert.equal(b.osc(1)._rangeEl.getAttribute('data-state'), 'lo');
    assert.deepEqual(b.audio, [['osc/1/range', 'lo']]);
  });

  it('poner, cambiar de color y quitar un pin, sin tocar los demás', async () => {
    const { as: [a, b], entrar, pasar } = sala(2);
    entrar(0); entrar(1);
    clic(b.app.largeMatrixAudio, 0, 0);
    pasar();
    b.audio.length = 0;
    clic(a.app.largeMatrixAudio, 1, 2);
    const color = a.app.largeMatrixAudio.getPinColor(1, 2);
    pasar(); await espera();
    assert.deepEqual(b.audio, [['audio/1/2', color]]);
    a.app.largeMatrixAudio._handleColorSelection(1, 2, 'CYAN', true, a.app.largeMatrixAudio.getPinElement(1, 2));
    pasar(); await espera();
    assert.deepEqual(b.audio.at(-1), ['audio/1/2', 'CYAN']);
    assert.ok(b.app.largeMatrixAudio.getPinElement(1, 2).classList.contains('pin-cyan'));
    clic(b.app.largeMatrixAudio, 1, 2);
    pasar(); await espera();
    assert.deepEqual(a.conectados, new Set(['audio/0/0']));
    assert.deepEqual(b.conectados, new Set(['audio/0/0']));
    assert.equal(b.audio.length, 3, 'el pin 0:0 no se ha vuelto a conectar');
  });

  it('un patch entero viaja: lo que pone y lo que quita', async () => {
    const { as: [a, b], entrar, pasar } = sala(2);
    entrar(0); entrar(1);
    clic(b.app.largeMatrixControl, 4, 4);
    pasar();
    a.osc(1).deserialize({ knobs: [0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 7], rangeState: 'lo' });
    a.app.largeMatrixControl.deserialize({ connections: [[1, 1], [2, 2, 'RED']] });
    pasar(); await espera();
    assert.deepEqual(b.osc(1).serialize(), a.osc(1).serialize());
    assert.deepEqual(b.app.largeMatrixControl.pinesPuestos().sort(), [[1, 1, 'GREEN'], [2, 2, 'RED']]);
    assert.deepEqual(b.conectados, new Set(['control/1/1', 'control/2/2']));
  });

  it('quien entra tarde se queda con lo de la sala, y pierde sus pines', async () => {
    const { as: [a, b], entrar, pasar } = sala(2);
    a.osc(5).knobs[6].setValue(3.3);
    clic(a.app.largeMatrixAudio, 2, 3);
    b.osc(5).knobs[0].setValue(1);
    clic(b.app.largeMatrixAudio, 5, 5);
    pasar();
    entrar(0);
    entrar(1);
    pasar(); await espera();
    assert.deepEqual(b.osc(5).serialize(), a.osc(5).serialize());
    assert.equal(b.osc(5).knobs[6].getValue(), 3.3);
    assert.deepEqual([...b.conectados], ['audio/2/3']);
    assert.deepEqual([...a.conectados], ['audio/2/3'], 'y al que estaba no le cambia nada');
  });

  it('un mando cogido no se le arranca del dedo: al soltar, la versión mayor', () => {
    const { as: [a, b], entrar, pasar } = sala(2);
    entrar(0); entrar(1);
    const mio = a.osc(2).knobs[0];
    mio.dragging = true;
    mio.setValue(0.3);
    pasar();
    b.osc(2).knobs[0].setValue(0.8);
    pasar(); pasar();
    assert.equal(mio.getValue(), 0.3, 'mientras lo tengo, no se mueve');
    assert.equal(b.osc(2).knobs[0].getValue(), 0.8, 'y tenerlo quieto no pisa al otro');
    mio.dragging = false;
    pasar();
    assert.equal(mio.getValue(), 0.8);

    mio.dragging = true;
    b.osc(2).knobs[0].setValue(0.1);
    pasar();
    mio.setValue(0.6);
    pasar();
    mio.dragging = false;
    pasar(); pasar();
    assert.equal(mio.getValue(), 0.6);
    assert.equal(b.osc(2).knobs[0].getValue(), 0.6, 'el último en moverlo fui yo');
  });

  it('quitar un pin antes de que acabe de conectarse no lo deja sonando', async () => {
    const { as: [a, b], entrar, pasar } = sala(2, { conexionLenta: 15 });
    entrar(0); entrar(1);
    clic(a.app.largeMatrixAudio, 1, 1);
    pasar();
    clic(a.app.largeMatrixAudio, 1, 1);
    pasar();
    await espera(60);
    assert.deepEqual([...b.conectados], []);
    // Y si lo quita quien lo está recibiendo
    clic(a.app.largeMatrixAudio, 2, 2);
    pasar(); await espera(2);
    clic(b.app.largeMatrixAudio, 2, 2);
    await espera(60);
    assert.deepEqual([...b.conectados], []);
  });

  it('lo disparatado no se aplica', () => {
    const { as: [a, b], entrar, pasar } = sala(2);
    entrar(0); entrar(1);
    b.audio.length = 0;
    a.sesion.escribir([['osc/1/frequency', 'x'], ['osc/1/range', 'medio'], ['audio/1/1', 'un color'], ['audio/50/50', 'RED'],
      ['audio/7/1', 'RED'], ['audio/6/1', 'RED'], ['futuro/1', 5], ['osc/2/sineLevel', 99]]);
    pasar(); pasar();
    assert.deepEqual(b.audio, [['osc/2/sineLevel', 1]], 'solo el que se puede, en su tope');
    assert.equal(b.sesion.doc.valor('futuro/1'), 5, 'lo que no se entiende se guarda para pasarlo');
  });
});

describe('Sala: teclas, gates y botones', () => {
  it('lo que se pulsa en uno suena en el otro, una vez y sin volver', () => {
    const { as: [a, b], entrar, pasar, red } = sala(2);
    entrar(0); entrar(1);
    const antes = red.enviados;
    a.pulsados.pulsar('tecla/upper/60', 90);
    pasar();
    a.pulsados.soltar('tecla/upper/60');
    pasar();
    a.pulsados.toque('boton/stop');
    pasar();
    assert.deepEqual(b.oido, ['+tecla/upper/60:90', '-tecla/upper/60', '+boton/stop:true']);
    assert.deepEqual(a.oido, b.oido);
    assert.equal(red.enviados - antes, 3);
  });

  it('un mando movido justo antes del botón llega antes que él', () => {
    const { as: [a, b], entrar, reloj, red } = sala(2);
    entrar(0); entrar(1);
    // Aquí importa en qué orden se mandan, no el desorden de la red
    red.retardo = [2, 2];
    const orden = [];
    b.pulsados.registrar('boton', { pulsar: () => orden.push(b.osc(1).knobs[0].getValue()) });
    a.osc(1).knobs[0].setValue(0.9);
    a.pulsados.toque('boton/runForward');
    reloj.avanzar(50);
    assert.deepEqual(orden, [0.9]);
  });

  it('salir de la sala suelta lo de los demás, en los dos lados, y lo mío sigue', async () => {
    const { as: [a, b], entrar, pasar } = sala(2);
    entrar(0); entrar(1);
    a.pulsados.pulsar('tecla/upper/60', 90);
    b.pulsados.pulsar('gate/2');
    pasar();
    a.enlace.detener();
    await a.sesion.salir();
    assert.deepEqual(a.oido.at(-1), '-gate/2');
    assert.deepEqual(b.oido.at(-1), '-tecla/upper/60');
    assert.ok(a.pulsados.esta('tecla/upper/60') && b.pulsados.esta('gate/2'));
    a.pulsados.soltar('tecla/upper/60');
  });

  it('lo que ya se tenía pulsado al entrar también suena en los demás', () => {
    const { as: [a, b], entrar } = sala(2);
    a.enlace.detener();
    a.pulsados.pulsar('tecla/lower/48', 70);
    a.enlace.iniciar(a.sesion); clearInterval(a.enlace._reloj);
    entrar(0); entrar(1);
    assert.deepEqual(b.oido, ['+tecla/lower/48:70']);
  });

  it('una pulsación disparatada no se hace', () => {
    const { as: [a, b], entrar, pasar } = sala(2);
    entrar(0); entrar(1);
    for (const [k, v] of [['tecla/upper/60', 900], ['tecla/upper/999', 1], ['gate/7', true], ['loquesea', true]]) a.sesion.gesto(k, 'pulsar', v);
    pasar();
    assert.deepEqual(b.oido, []);
  });
});

describe('Sala: la nota que retiene el teclado', () => {
  /** Una sala con teclados de verdad, sin audio: la altura que llevaría el worklet está en el módulo. */
  function conTeclados(n, red) {
    const s = sala(n, { teclados: true });
    Object.assign(s.red, red);
    for (const a of s.as) {
      a.pulsados.registrar('tecla', {
        pulsar: (r, v, quien) => { const [l, nota] = r.split('/'); a.app._keyboardModules[l].noteOn(Number(nota), v, { ajena: quien !== AQUI }); },
        soltar: (r, _, quien) => { const [l, nota] = r.split('/'); a.app._keyboardModules[l].noteOff(Number(nota), { ajena: quien !== AQUI }); }
      });
      a.altura = (l = 'upper') => { const k = a.app._keyboardModules[l]; return `${k._nota}/${k._velocidad}/${k._teclas.size}`; };
    }
    return s;
  }

  it('quien entra tarde la recibe, la de cada teclado', () => {
    const { as: [a, b], entrar, pasar } = conTeclados(2);
    entrar(0);
    a.pulsados.pulsar('tecla/upper/60', 90); a.pulsados.soltar('tecla/upper/60');
    a.pulsados.pulsar('tecla/lower/40', 20); a.pulsados.soltar('tecla/lower/40');
    b.pulsados.pulsar('tecla/upper/90', 1); b.pulsados.soltar('tecla/upper/90');
    pasar();
    entrar(1);
    assert.equal(b.altura(), '60/90/0');
    assert.equal(b.altura('lower'), '40/20/0');
    assert.equal(a.altura(), '60/90/0', 'lo que traía quien entra no cuenta');
  });

  it('dos que sueltan a la vez se quedan con la misma, y tocar la nota no cuesta más mensajes de la cuenta', () => {
    const { as: [a, b], entrar, pasar, red } = conTeclados(2);
    entrar(0); entrar(1);
    const antes = red.enviados;
    a.pulsados.pulsar('tecla/upper/60', 90);
    b.pulsados.pulsar('tecla/upper/64', 50);
    pasar();
    a.pulsados.soltar('tecla/upper/60');
    b.pulsados.soltar('tecla/upper/64');
    pasar(); pasar();
    assert.equal(a.altura(), b.altura());
    assert.match(a.altura(), /^(60|64)\/50\/0$/, 'una de las dos, y la pulsación, la misma en los dos');
    for (let i = 0; i < 10; i++) pasar(10);
    assert.equal(red.enviados - antes, 8, 'cuatro gestos y las cuatro veces que cambia la nota o su pulsación, sin eco');
  });

  it('tocando tres a la vez por una red mala, al callarse todos tienen la misma', () => {
    for (let s = 1; s <= 25; s++) {
      const azar = azarDe(s);
      const { as, entrar, pasar, red, reloj } = conTeclados(3);
      entrar(0); entrar(1); entrar(2);
      Object.assign(red, { azar, perdida: 0.15, repeticion: 0.2, retardo: [1, 90] });
      const teclas = as.map(() => new Set());
      for (let i = 0; i < 120; i++) {
        const n = Math.floor(azar() * 3), k = `tecla/upper/${60 + Math.floor(azar() * 5)}`;
        if (teclas[n].delete(k)) as[n].pulsados.soltar(k);
        else { teclas[n].add(k); as[n].pulsados.pulsar(k, 1 + Math.floor(azar() * 127)); }
        pasar(azar() * 50);
      }
      for (const [n, suyas] of teclas.entries()) for (const k of suyas) as[n].pulsados.soltar(k);
      red.perdida = 0;
      pasar(); reloj.avanzar(12000); pasar();
      assert.equal(new Set(as.map(a => a.altura())).size, 1, `semilla ${s}: ${as.map(a => a.altura())}`);
      assert.match(as[0].altura(), /\/0$/);
      for (const a of as) a.enlace.detener();
    }
  });
});

describe('Matriz: un pin a medio conectar', () => {
  it('quitarlo, cambiarle el color o cargar otro patch entretanto no deja nada suelto', async () => {
    const { app, audio, conectados } = synthi({ conexionLenta: 10 });
    const m = app.largeMatrixAudio;
    clic(m, 1, 1);
    clic(m, 1, 1);
    clic(m, 2, 2);
    m._handleColorSelection(2, 2, 'CYAN', true, m.getPinElement(2, 2));
    clic(m, 3, 3);
    m.deserialize({ connections: [[4, 4]] });
    m.deserialize({ connections: [[3, 3, 'RED']] });
    for (let i = 0; i < 200 && m._turnos.size; i++) await espera(10);
    assert.deepEqual([...conectados], ['audio/3/3']);
    assert.deepEqual(m.pinesPuestos(), [[3, 3, 'RED']]);
    const del2 = audio.filter(([k]) => k === 'audio/2/2').map(([, v]) => v);
    assert.deepEqual(del2.slice(1), ['CYAN', null], 'el color, después de conectar; y luego se quita');
    assert.equal(m._turnos.size, 0);
  });
});

describe('Sala: deshacer', () => {
  it('lo de otro aparato no abre paso en el historial, y deshacer solo quita lo mío', () => {
    const { as: [a, b], entrar, pasar } = sala(2);
    entrar(0); entrar(1);
    const foto = () => ({
      modules: {
        oscillators: Object.fromEntries(Object.entries(a.app._oscillatorUIs).map(([id, ui]) => [id, ui.serialize()])),
        matrixAudio: a.app.largeMatrixAudio.serialize(), matrixControl: a.app.largeMatrixControl.serialize()
      }
    });
    const historial = a.historial;
    historial.init(foto, (e) => {
      for (const [id, d] of Object.entries(e.modules.oscillators)) a.app._oscillatorUIs[id].deserialize(d);
      a.app.largeMatrixAudio.deserialize(e.modules.matrixAudio);
    });
    const gesto = () => historial.commitInteraction();
    document.addEventListener('synth:userInteraction', gesto);
    try {
      historial.clear();
      a.osc(1).knobs[0].setValue(0.5); // mío: un paso
      pasar();
      assert.equal(historial.undoCount, 1);
      b.app._oscillatorUIs['panel3-osc-2'].knobs[0].value = 0.9; // del otro, sin pasar por el historial común
      clic(b.app.largeMatrixAudio, 3, 3);
      historial.clear(); // el clic de b comparte document con a en esta prueba
      a.osc(1).knobs[0].setValue(0.7);
      pasar();
      assert.equal(historial.undoCount, 1, 'lo que llega no cuenta');
      assert.equal(a.osc(2).knobs[0].getValue(), 0.9);
      historial.undo();
      assert.equal(a.osc(1).knobs[0].getValue(), 0.5, 'lo mío se deshace');
      assert.equal(a.osc(2).knobs[0].getValue(), 0.9, 'lo del otro se queda');
      assert.deepEqual(a.app.largeMatrixAudio.pinesPuestos().map(p => p.slice(0, 2)), [[3, 3]]);
      pasar();
      assert.equal(b.osc(1).knobs[0].getValue(), 0.5, 'y deshacer viaja');
    } finally {
      document.removeEventListener('synth:userInteraction', gesto);
    }
  });

  it('un cambio ajeno entra en todas las fotos, una vez y con su último valor', () => {
    const m = new UndoRedoManager();
    let estado = { modules: { oscillators: { 'panel3-osc-1': { knobs: [0, 0, 0, 0, 0, 0, 5], rangeState: 'hi' } } } };
    const mando = (i, v) => { estado = structuredClone(estado); estado.modules.oscillators['panel3-osc-1'].knobs[i] = v; };
    m.init(() => estado, (e) => { estado = e; });
    mando(0, 1); m.commitInteraction();
    for (const v of [3, 4]) { mando(6, v); m.registrarAjeno('osc/1/frequency', (e) => ponerEnRuta(e, ['oscillators', 'panel3-osc-1', 'knobs', 6], v)); }
    m.commitInteraction();
    assert.equal(m.undoCount, 1);
    m.undo();
    assert.deepEqual(estado.modules.oscillators['panel3-osc-1'].knobs, [0, 0, 0, 0, 0, 0, 4]);
    m.redo();
    assert.deepEqual(estado.modules.oscillators['panel3-osc-1'].knobs, [1, 0, 0, 0, 0, 0, 4]);
  });
});
