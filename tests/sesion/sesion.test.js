/**
 * Grabar una sesión, guardarla, abrirla y reproducirla (sesion/), con osciladores, matriz, teclado y joystick de verdad:
 * lo que se toca vuelve a pasar, a su hora, y sin que se vaya acumulando retraso.
 */
import { describe, it, beforeEach, afterEach, mock } from 'node:test';
import assert from 'node:assert/strict';
import { JSDOM } from 'jsdom';

const dom = new JSDOM('<!DOCTYPE html><html><body></body></html>', { pretendToBeVisual: true });
for (const k of ['document', 'CustomEvent', 'Event', 'HTMLElement', 'MutationObserver', 'getComputedStyle']) global[k] = dom.window[k];
global.window = dom.window;
global.requestAnimationFrame = (fn) => setTimeout(fn, 0);
global.cancelAnimationFrame = (id) => clearTimeout(id);
global.localStorage = { getItem: () => null, setItem() {}, removeItem() {} };

const { SGME_Oscillator } = await import('../../src/assets/js/ui/sgmeOscillator.js');
const { LargeMatrix } = await import('../../src/assets/js/ui/largeMatrix.js');
const { UndoRedoManager } = await import('../../src/assets/js/state/undoRedoManager.js');
const { KeyboardModule } = await import('../../src/assets/js/modules/keyboard.js');
const { JoystickModule } = await import('../../src/assets/js/modules/joystick.js');
const { Pulsados, AQUI, OSC } = await import('../../src/assets/js/core/pulsados.js');
const { desde } = await import('../../src/assets/js/core/origen.js');
const { serializeCurrentState, applyPatch } = await import('../../src/assets/js/stateSerializer.js');
const { PARAMETROS } = await import('../../src/assets/js/sala/mandos.js');
const { Grabadora } = await import('../../src/assets/js/sesion/grabadora.js');
const { Reproductor, momentos } = await import('../../src/assets/js/sesion/reproductor.js');
const { leerSesion, escribirSesion } = await import('../../src/assets/js/sesion/fichero.js');
const { leerSeq, pareceSeq } = await import('../../src/assets/js/sesion/seq.js');

let reloj = 0;
/** Pasa el tiempo, de poco en poco y con los turnos de las promesas. */
async function pasar(ms, paso = 5) {
  for (let t = 0; t < ms; t += paso) {
    const d = Math.min(paso, ms - t);
    reloj += d;
    mock.timers.tick(d);
    for (let i = 0; i < 12; i++) await Promise.resolve();
  }
}

function synthi() {
  const app = { engine: null, _oscillatorUIs: {} };
  for (const n of [1, 2]) {
    const ui = new SGME_Oscillator({
      id: `panel3-osc-${n}`,
      knobOptions: PARAMETROS.map(() => ({ min: 0, max: 1, initial: 0 }))
    });
    document.body.appendChild(ui.createElement());
    app._oscillatorUIs[ui.id] = ui;
  }
  const marco = document.createElement('div');
  const tabla = marco.appendChild(document.createElement('table'));
  document.body.appendChild(marco);
  const mapa = new Map([...Array(6).keys()].map(i => [i, {}]));
  app.largeMatrixAudio = new LargeMatrix(tabla, {
    rows: 8, cols: 8, box: { x: 0, y: 0, w: 96, h: 96 }, sourceMap: mapa, destMap: mapa, defaultPinColor: 'WHITE', onToggle: async () => true
  });
  app.largeMatrixAudio.build();
  app._keyboardModules = { upper: new KeyboardModule({}, 'u', 'upper') };
  app._joystickModules = { left: new JoystickModule({}, 'j', 'left') };
  app._serializeCurrentState = (o) => serializeCurrentState(app, o);
  app._applyPatch = (p, o) => applyPatch(p, app, o);
  app.pulsados = new Pulsados();
  app.sonado = [];
  for (const tipo of ['tecla', 'gate', 'boton']) {
    app.pulsados.registrar(tipo, {
      pulsar: (r, v) => app.sonado.push([reloj, `${tipo}/${r}`, v]), soltar: (r) => app.sonado.push([reloj, `${tipo}/${r}`, null])
    });
  }
  app.historial = new UndoRedoManager();
  app.historial.init(() => serializeCurrentState(app), (p) => applyPatch(p, app, { soloDiferencias: true }));
  app.knob = (n, p = 'sineLevel') => app._oscillatorUIs[`panel3-osc-${n}`].knobs[PARAMETROS.indexOf(p)];
  app.pines = () => app.largeMatrixAudio.pinesPuestos();
  app.grabadora = new Grabadora(app, { pulsados: app.pulsados, reloj: () => reloj });
  app.osc = [];
  app.reproductor = new Reproductor(app, {
    historial: app.historial, pulsados: app.pulsados, reloj: () => reloj, osc: { recibir: (...m) => app.osc.push([reloj, ...m]) }
  });
  return app;
}

const de = (s, clave) => s.eventos.filter(e => s.claves[e[1]] === clave);
const idaYVuelta = (s) => leerSesion(escribirSesion({ nombre: 'x', ...s }));

beforeEach(() => { reloj = 1000; mock.timers.enable({ apis: ['setTimeout', 'setInterval'] }); });
afterEach(() => { mock.timers.reset(); document.body.innerHTML = ''; });

describe('sesión: grabar, guardar, abrir y reproducir', () => {
  it('cada clase de cosa que se toca vuelve a pasar, a su hora', async () => {
    const a = synthi();
    a.knob(1).setValue(0.25);
    a.grabadora.empezar();
    await pasar(500);
    a.knob(1).setValue(0.75);
    await pasar(500);
    a._oscillatorUIs['panel3-osc-2'].ponerRango('lo');
    a.largeMatrixAudio.ponerPin(2, 3, 'RED');
    await pasar(500);
    a.pulsados.pulsar('tecla/upper/60', 100);
    a._joystickModules.left.setPosition(0.5, -0.25);
    await pasar(300);
    a.pulsados.soltar('tecla/upper/60');
    a.pulsados.pulsar('gate/1');
    a.pulsados.soltar('gate/1');
    a.pulsados.toque('boton/runForward');
    a.largeMatrixAudio.ponerPin(2, 3, null);
    a._keyboardModules.upper.ponerRetenida('62/100');
    await pasar(200);
    const s = idaYVuelta(a.grabadora.parar());
    assert.equal(s.duracion, 2000);

    document.body.innerHTML = '';
    const b = synthi();
    b.knob(2).setValue(0.9);
    b.reproductor.cargar(s);
    const cero = reloj;
    b.reproductor.tocar();
    await pasar(100);
    assert.equal(b.knob(1).getValue(), 0.25, 'empieza por el patch');
    assert.equal(b.knob(2).getValue(), 0, 'entero: lo que había de antes no queda');
    await pasar(500);
    assert.equal(b.knob(1).getValue(), 0.75);
    assert.equal(b.pines().length, 0);
    await pasar(500);
    assert.equal(b._oscillatorUIs['panel3-osc-2'].rangeState, 'lo');
    assert.deepEqual(b.pines(), [[2, 3, 'RED']]);
    await pasar(1000);
    assert.equal(b.pines().length, 0);
    assert.deepEqual([b._joystickModules.left.getX(), b._joystickModules.left.getY()], [0.5, -0.25]);
    assert.equal(b._keyboardModules.upper.retenida, a._keyboardModules.upper.retenida);
    assert.deepEqual(b.sonado.map(([, ...r]) => r), a.sonado.map(([, ...r]) => r));
    b.sonado.forEach(([t], i) => assert.ok(Math.abs((t - cero) - (a.sonado[i][0] - 1000)) <= 10, 'a su hora'));
    assert.equal(b.reproductor.estado, 'parado');
  });

  it('lo que ya estaba pulsado al empezar suena desde el principio', async () => {
    const a = synthi();
    a.pulsados.pulsar('tecla/upper/60', 90);
    a.grabadora.empezar();
    assert.deepEqual(de(a.grabadora.parar(), 'tecla/upper/60'), [[0, 0, 90]]);
  });

  it('abrir un patch a mitad es un solo evento, y se reproduce', async () => {
    const a = synthi();
    const otro = a._serializeCurrentState();
    otro.modules.oscillators['panel3-osc-1'].knobs[2] = 0.6;
    a.grabadora.empezar();
    await pasar(100);
    await a._applyPatch(otro);
    await pasar(100);
    a.knob(2).setValue(0.3);
    await pasar(100);
    const s = idaYVuelta(a.grabadora.parar());
    assert.deepEqual(s.eventos.map(e => s.claves[e[1]]), ['patch', 'osc/2/sineLevel']);
    const b = synthi();
    b.reproductor.cargar(s);
    b.reproductor.tocar();
    await pasar(400);
    assert.deepEqual([b.knob(1).getValue(), b.knob(2).getValue()], [0.6, 0.3]);
  });

  it('dice de dónde vino cada cosa, aunque lleguen mezcladas', async () => {
    const a = synthi();
    a.grabadora.empezar();
    a.knob(1).setValue(0.2);
    desde('midi', () => a.knob(1, 'frequency').setValue(0.5));
    desde('osc', () => a.knob(2).setValue(0.4));
    document.dispatchEvent(new Event('pointerdown'));
    a.largeMatrixAudio.ponerPin(1, 1, 'WHITE');
    document.dispatchEvent(new CustomEvent('synth:userInteraction'));
    a.pulsados.pulsar('tecla/upper/50', 80, OSC);
    a.pulsados.pulsar('tecla/upper/52', 80, 'sala:abc');
    desde('midi', () => a.pulsados.pulsar('tecla/upper/54', 80, AQUI));
    const s = a.grabadora.parar();
    assert.deepEqual(Object.fromEntries(s.eventos.map(e => [s.claves[e[1]], e[3] ?? 'mano'])), {
      'osc/1/sineLevel': 'mano', 'osc/1/frequency': 'midi', 'osc/2/sineLevel': 'osc', 'audio/1/1': 'mano',
      'tecla/upper/50': 'osc', 'tecla/upper/52': 'sala', 'tecla/upper/54': 'midi'
    });
  });

  it('un arrastre no llena el fichero: treinta por segundo como mucho, y el último valor siempre', async () => {
    const a = synthi();
    a.grabadora.empezar();
    for (let i = 1; i <= 2000; i++) { a.knob(1).setValue(i / 2000 * 0.777777); await pasar(1, 1); }
    const s = a.grabadora.parar();
    assert.ok(s.eventos.length <= 62, `${s.eventos.length} eventos en 2 s`);
    assert.equal(s.eventos.at(-1)[2], 0.777777);
  });
});

describe('sesión: el momento', () => {
  it('no se va acumulando el retraso, aunque cada despertar llegue tarde', async () => {
    const a = synthi();
    const n = 6000;
    const s = { duracion: n * 100, inicio: null, claves: ['boton/reset'], eventos: Array.from({ length: n }, (_, i) => [i * 100, 0, true]) };
    a.reproductor.cargar(s);
    const cero = reloj;
    a.reproductor.tocar();
    // De siete en siete: ninguno cae justo
    await pasar(n * 100 + 50, 7);
    assert.equal(a.sonado.length, n);
    const tarde = a.sonado.map(([t], i) => t - cero - i * 100);
    assert.ok(Math.min(...tarde) >= 0 && Math.max(...tarde) <= 7, `entre ${Math.min(...tarde)} y ${Math.max(...tarde)} ms`);
  });

  it('las esperas largas se recortan, y solo ellas', () => {
    const s = { duracion: 20000, eventos: [[0], [500], [10500], [10600]] };
    assert.deepEqual(momentos(s, 2000), { total: 4600, cuando: [0, 500, 2500, 2600] });
    assert.deepEqual(momentos(s).cuando, [0, 500, 10500, 10600]);
  });

  it('recortarlas mientras suena sigue por donde iba', async () => {
    const a = synthi();
    a.reproductor.cargar({ duracion: 60000, inicio: null, claves: ['boton/stop'], eventos: [[0, 0, true], [50000, 0, true]] });
    a.reproductor.tocar();
    await pasar(5000);
    a.reproductor.ponerEspera(2000);
    await pasar(10);
    assert.equal(a.sonado.length, 2);
  });
});

describe('sesión: parar, seguir y tocar encima', () => {
  const larga = () => ({
    duracion: 3000, inicio: null, claves: ['osc/1/sineLevel', 'tecla/upper/60', 'osc/2/sineLevel'],
    eventos: [[0, 0, 0.1], [100, 1, 100], [1000, 0, 0.5], [2000, 1, null], [2500, 2, 0.8]]
  });

  it('en pausa se calla la tecla y no avanza; al seguir vuelve a como estaba', async () => {
    const a = synthi();
    a.reproductor.cargar(larga());
    a.reproductor.tocar();
    await pasar(1500);
    a.reproductor.pausar();
    assert.equal(a.pulsados.esta('tecla/upper/60'), false);
    a.knob(1).setValue(0.9);
    await pasar(5000);
    assert.equal(a.reproductor.posicion, 1500);
    await a.reproductor.tocar();
    assert.equal(a.knob(1).getValue(), 0.5);
    assert.equal(a.pulsados.esta('tecla/upper/60'), true);
    await pasar(600);
    assert.equal(a.pulsados.esta('tecla/upper/60'), false);
    await pasar(1000);
    assert.equal(a.reproductor.estado, 'parado');
  });

  it('manda el dedo mientras tiene el mando; al soltarlo, va donde lo llevó la sesión', async () => {
    const a = synthi();
    a.reproductor.cargar(larga());
    a.reproductor.tocar();
    await pasar(500);
    a.knob(1).dragging = true;
    a.knob(1).setValue(0.95);
    await pasar(1000);
    assert.equal(a.knob(1).getValue(), 0.95);
    a.knob(1).dragging = false;
    await pasar(100);
    assert.equal(a.knob(1).getValue(), 0.5);
  });

  it('al principio, y al parar no se queda ninguna tecla sonando', async () => {
    const a = synthi();
    a.reproductor.cargar(larga());
    a.reproductor.tocar();
    await pasar(1500);
    await a.reproductor.alPrincipio();
    assert.ok(a.reproductor.posicion < 20);
    await pasar(500);
    a.reproductor.parar();
    assert.equal(a.pulsados.bajadas().length, 0);
  });

  it('un solo deshacer devuelve lo que había antes de la sesión, aunque se haya tocado encima', async () => {
    const a = synthi();
    const inicio = { patch: a._serializeCurrentState(), marcha: null, retenidas: {} };
    a.knob(1).setValue(0.33);
    a.historial.commitInteraction();
    a.reproductor.cargar({ ...larga(), inicio });
    a.reproductor.tocar();
    await pasar(1500);
    a.knob(2).setValue(0.7);
    a.historial.commitInteraction();
    assert.equal(a.reproductor.deshecha, false);
    a.historial.undo();
    await pasar(20);
    assert.deepEqual([a.knob(1).getValue(), a.knob(2).getValue()], [0.5, 0], 'primero, lo tocado encima');
    a.historial.undo();
    await pasar(20);
    assert.equal(a.knob(1).getValue(), 0.33);
    assert.equal(a.reproductor.deshecha, true);
  });
});

describe('sesión: las partes de una demo', () => {
  it('se avisa de cada una a su hora, sigue en la pausa, y al parar no hay ninguna', async () => {
    const app = synthi();
    const vistas = [];
    app.reproductor._alCambiar = () => { if (app.reproductor.parte !== vistas.at(-1)?.[1]) vistas.push([reloj, app.reproductor.parte]); };
    app.reproductor.cargar({ duracion: 900, inicio: null, claves: ['parte', 'osc/1/sineLevel'], eventos: [[0, 0, 1], [300, 0, 2], [300, 1, 0.5], [600, 0, 3]] });
    const cero = reloj;
    await app.reproductor.tocar();
    await pasar(400);
    app.reproductor.pausar();
    assert.equal(app.reproductor.parte, 2);
    assert.equal(app.knob(1).getValue(), 0.5);
    await pasar(1000);
    await app.reproductor.tocar();
    await pasar(600);
    assert.deepEqual(vistas.map(([ms, n]) => [Math.round((ms - cero) / 50) * 50, n]), [[0, 0], [0, 1], [300, 2], [1600, 3], [1900, 0]]);
  });
});

describe('sesión: lo que no vale se rechaza diciendo por qué', () => {
  const buena = { nombre: 'x', duracion: 10, inicio: null, claves: ['gate/1'], eventos: [[1, 0, true]] };
  const codigo = (texto) => { try { leerSesion(texto); return null; } catch (e) { return e.codigo; } };
  const con = (cambio) => codigo(JSON.stringify({ ...JSON.parse(escribirSesion(buena)), ...cambio }));
  it('la buena entra', () => assert.equal(con({}), null));
  it('cada fallo, el suyo', () => {
    assert.equal(codigo('hola'), 'ilegible');
    assert.equal(codigo('{"modules":{}}'), 'patch');
    assert.equal(codigo('[1]'), 'otro');
    assert.equal(con({ version: 2 }), 'version');
    for (const mal of [
      { eventos: [[5, 0, true], [1, 0, true]] }, { eventos: [[1, 7, true]] }, { eventos: [[11, 0, true]] }, { eventos: [[1, 0, {}]] },
      { eventos: [[1, 0, true, 'nadie']] }, { claves: [3] }, { duracion: 'x' }, { inicio: {} }, { duracion: 1e12 }
    ]) assert.equal(con(mal), 'roto', JSON.stringify(mal));
  });
});

describe('sesión: los .seq de SuperCollider', () => {
  it('oscBridge.recibir los entrega a quien escucha esa dirección, con el prefijo que haya', async () => {
    const { oscBridge } = await import('../../src/assets/js/osc/oscBridge.js');
    const llega = [];
    const baja = oscBridge.on('osc/2/trianglelevel', v => llega.push(v));
    oscBridge.recibir('osc/2/trianglelevel', 0.5);
    baja();
    assert.deepEqual(llega, [0.5]);
  });

  const seq = '0.0 /osc/2/triangle/level 0.5 \n0.25 /patchA/89/19 1.0 \n0.1 /keyboard/1/midiEvent [  ] \n0.5 /keyboard/1/midiEvent [ 48.0, 100.0, 1.0 ] \n1 /keyboard/1/midiEvent [ 48.0, 0.0, 0.0 ] \n';
  it('se convierten en mensajes OSC con los nombres de aquí', async () => {
    assert.ok(pareceSeq(seq) && !pareceSeq('{"a":1}'));
    const a = synthi();
    a.reproductor.cargar(idaYVuelta(leerSeq(seq)));
    a.reproductor.tocar();
    await pasar(2000);
    assert.deepEqual(a.osc.map(([, ...m]) => m), [['osc/2/trianglelevel', 0.5], ['audio/89/19', 1],
      ['keyboard/upper/noteOn', [48, 100]], ['keyboard/upper/noteOff', 48]]);
    assert.throws(() => leerSeq('0.0 /a 1\nbasura'), { codigo: 'roto' });
  });
});
