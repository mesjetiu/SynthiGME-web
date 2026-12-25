/**
 * Los cables con lo que hay abierto en el sistema (electron/patchbay.cjs), contra un PipeWire de mentira que cuenta sus cambios
 * como `pw-dump -m` y obedece a `pw-link`. Con uno de verdad: design/multicanal/aplicacion/cables.mjs.
 */
import { afterEach, beforeEach, describe, it, mock } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { TOMAS as DE_LA_PAGINA } from '../../src/assets/js/multicanal.js';

const require = createRequire(import.meta.url);
const { Patchbay, lectorDeListas } = require('../../electron/patchbay.cjs');
const { TOMAS } = require('../../electron/multicanal.cjs');

/** Lo que haría PipeWire. */
class PipeWire {
  constructor() { this.n = 30; this.nodos = new Map(); this.puertos = new Map(); this.cables = new Map(); this.ordenes = []; this.oye = () => {}; }
  /** @param {{entran?: string[], salen?: string[], monitores?: string[]}} puertos */
  abrir(nombre, props, { entran = [], salen = [], monitores = [] }) {
    const id = this.n++;
    const lista = [{ id, type: 'PipeWire:Interface:Node', info: { props: { 'node.name': nombre, ...props } } }];
    const mios = [];
    const poner = (nombres, sale, monitor) => nombres.forEach((p, i) => {
      const num = this.n++;
      mios.push(num);
      this.puertos.set(num, `${nombre}:${p}`);
      lista.push({ id: num, type: 'PipeWire:Interface:Port', info: { direction: sale ? 'output' : 'input', props: { 'node.id': id, 'port.name': p, 'port.id': i, 'format.dsp': '32 bit float mono audio', ...(monitor && { 'port.monitor': true }) } } });
    });
    poner(entran, false);
    poner(salen, true);
    poner(monitores, true, true);
    this.nodos.set(id, mios);
    this.oye(lista);
    return id;
  }
  cerrar(id) {
    const mios = this.nodos.get(id);
    for (const [c, [de, a]] of [...this.cables]) if (mios.includes(de) || mios.includes(a)) { this.cables.delete(c); this.oye([{ id: c, info: null }]); }
    for (const p of [...mios, id]) { this.puertos.delete(p); this.oye([{ id: p, info: null }]); }
  }
  num(nombre) { return [...this.puertos].findLast(([, n]) => n === nombre)?.[0]; }
  unir(de, a) {
    const c = this.n++;
    this.cables.set(c, [de, a]);
    this.oye([{ id: c, type: 'PipeWire:Interface:Link', info: { 'output-port-id': de, 'input-port-id': a } }]);
  }
  soltar(de, a) {
    const c = [...this.cables].find(([, x]) => x[0] === de && x[1] === a)?.[0];
    if (!c) throw new Error('no hay tal cable');
    this.cables.delete(c);
    this.oye([{ id: c, info: null }]);
  }
  orden = async (programa, ...args) => {
    assert.equal(programa, 'pw-link');
    this.ordenes.push(args.join(' '));
    if (args[0] === '-d') this.soltar(+args[1], +args[2]); else this.unir(+args[0], +args[1]);
  };
  porDefecto(sink, source) {
    this.oye([{ id: 5, type: 'PipeWire:Interface:Metadata', metadata: [
      { key: 'default.audio.sink', value: { name: sink } }, ...(source ? [{ key: 'default.audio.source', value: { name: source } }] : [])] }]);
  }
  /** Los cables, por nombre. */
  get hay() { return [...this.cables.values()].map(([de, a]) => `${this.puertos.get(de)} > ${this.puertos.get(a)}`).sort(); }
}

let pw, bay, guardado, estados;
const abrirSynthi = () => {
  pw.abrir('SynthiGME-Out-1-8', { 'media.class': 'Audio/Sink' }, { entran: ['playback_Out_1'], monitores: Array.from({ length: 8 }, (_, i) => `monitor_Out_${i + 1}`) });
  pw.abrir('SynthiGME-Pan-Send', { 'media.class': 'Audio/Sink' }, { monitores: ['Pan_1-4_L', 'Pan_1-4_R', 'Pan_5-8_L', 'Pan_5-8_R', 'Send_1', 'Send_2', 'Send_3', 'Send_4'].map(x => `monitor_${x}`) });
  pw.abrir('SynthiGME-Input', { 'media.class': 'Stream/Input/Audio' }, { entran: Array.from({ length: 8 }, (_, i) => `input_input_amp_${i + 1}`) });
  pw.abrir('SynthiGME-Mic', { 'media.class': 'Stream/Input/Audio' }, { entran: ['input_Mic_1', 'input_Mic_2'] });
};
const altavoces = () => pw.abrir('altavoces', { 'media.class': 'Audio/Sink', 'node.description': 'Altavoces' }, { entran: ['playback_FL', 'playback_FR'], monitores: ['monitor_FL', 'monitor_FR'] });
const micro = () => pw.abrir('micro', { 'media.class': 'Audio/Source', 'node.description': 'Micrófono' }, { salen: ['capture_FL', 'capture_FR'] });
const ardour = () => pw.abrir('Ardour', { 'application.name': 'Ardour' }, { entran: ['audio 1/in', 'audio 2/in'], salen: ['master/out 1'] });
const nuevo = (elegidos) => {
  bay = new Patchbay({ tomas: TOMAS, elegidos, guardar: (e) => { guardado = structuredClone(e); }, alCambiar: (e) => estados.push(e), orden: pw.orden, esNuestro: (pid) => pid === 77 });
  pw.oye = (lista) => bay.apuntar(lista);
};
/** Que pase el rato en que el sistema se queda quieto, varias veces. */
const calma = async () => { for (let i = 0; i < 4; i++) { mock.timers.tick(400); for (let j = 0; j < 30; j++) await Promise.resolve(); } };

beforeEach(() => {
  mock.timers.enable({ apis: ['setTimeout'] });
  pw = new PipeWire();
  guardado = null;
  estados = [];
  nuevo();
});
afterEach(() => { bay.parar(); mock.timers.reset(); });

const DE_SERIE = [
  'SynthiGME-Pan-Send:monitor_Pan_1-4_L > altavoces:playback_FL', 'SynthiGME-Pan-Send:monitor_Pan_1-4_R > altavoces:playback_FR',
  'micro:capture_FL > SynthiGME-Input:input_input_amp_1', 'micro:capture_FR > SynthiGME-Input:input_input_amp_2'
];
const todo = async () => { altavoces(); micro(); pw.porDefecto('altavoces', 'micro'); abrirSynthi(); await calma(); };

describe('Los cables con el sistema', () => {
  it('las tomas son las de la página, por el mismo nombre', () => {
    assert.deepEqual(TOMAS.filter(t => t.sale).map(t => t.toma), DE_LA_PAGINA.salidas.map(x => x.replace(/ /g, '_')));
    assert.deepEqual(TOMAS.filter(t => !t.sale).map(t => t.toma), DE_LA_PAGINA.entradas);
  });

  it('lee las listas aunque lleguen partidas', () => {
    const leidas = [];
    const leer = lectorDeListas((l) => leidas.push(l));
    const texto = `${JSON.stringify([{ id: 1, a: [1, 2] }], null, 2)}\n${JSON.stringify([{ id: 2, info: null }], null, 2)}\n`;
    for (let i = 0; i < texto.length; i += 7) leer(texto.slice(i, i + 7));
    assert.deepEqual(leidas, [[{ id: 1, a: [1, 2] }], [{ id: 2, info: null }]]);
  });

  it('de serie, a la tarjeta por defecto, y su micrófono a los INPUT; y eso no se apunta como elegido', async () => {
    await todo();
    assert.deepEqual(pw.hay, DE_SERIE);
    assert.equal(guardado, null);
  });

  it('dice qué tarjetas y programas hay, sin lo del propio Synthi', async () => {
    await todo();
    ardour();
    pw.abrir('electron', { 'media.class': 'Stream/Output/Audio', 'application.process.id': 77 }, { salen: ['output_FL'] });
    await calma();
    const e = estados.at(-1);
    assert.deepEqual(e.salidas.map(g => [g.nombre, g.clase, g.sitios.length]), [['Altavoces', 'tarjeta', 2], ['Ardour', 'programa', 2]]);
    assert.deepEqual(e.entradas.map(g => [g.nombre, g.clase, g.sitios.length]), [['Micrófono', 'tarjeta', 2], ['Ardour', 'programa', 1]]);
    assert.deepEqual(e.tomas['Pan_1-4_L'], { unidos: ['altavoces:playback_FL'], quiere: ['altavoces:playback_FL'], elegido: null });
  });

  it('une, separa y vuelve a lo de serie; y se recuerda', async () => {
    await todo();
    ardour();
    await calma();
    await bay.poner('Out_3', ['Ardour:audio 1/in']);
    await calma();
    assert.ok(pw.hay.includes('SynthiGME-Out-1-8:monitor_Out_3 > Ardour:audio 1/in'));
    assert.deepEqual(guardado, { Out_3: ['Ardour:audio 1/in'] });
    await bay.poner('Pan_1-4_L', []);
    await calma();
    assert.ok(!pw.hay.some(c => c.includes('Pan_1-4_L')), 'y no vuelve sola');
    await bay.poner('Pan_1-4_L', null);
    await bay.poner('Out_3', null);
    await calma();
    assert.deepEqual(pw.hay, DE_SERIE);
    assert.deepEqual(guardado, {});
  });

  it('al cerrar un programa no se olvida, y al volver a abrirlo se enlaza solo', async () => {
    await todo();
    const id = ardour();
    await calma();
    await bay.poner('Out_3', ['Ardour:audio 1/in']);
    await calma();
    pw.cerrar(id);
    await calma();
    assert.deepEqual(guardado, { Out_3: ['Ardour:audio 1/in'] });
    assert.deepEqual(pw.hay, DE_SERIE);
    ardour();
    await calma();
    assert.ok(pw.hay.includes('SynthiGME-Out-1-8:monitor_Out_3 > Ardour:audio 1/in'));
  });

  it('lo que se cambie desde fuera se ve y se recuerda, y no se pelea con nadie', async () => {
    await todo();
    ardour();
    await calma();
    pw.unir(pw.num('SynthiGME-Out-1-8:monitor_Out_1'), pw.num('Ardour:audio 2/in'));
    pw.soltar(pw.num('SynthiGME-Pan-Send:monitor_Pan_1-4_L'), pw.num('altavoces:playback_FL'));
    pw.ordenes.length = 0;
    await calma();
    assert.deepEqual(guardado, { 'Pan_1-4_L': [], Out_1: ['Ardour:audio 2/in'] });
    assert.deepEqual(pw.ordenes, []);
    assert.deepEqual(estados.at(-1).tomas.Out_1.unidos, ['Ardour:audio 2/in']);
  });

  it('al abrir vuelve lo de la otra vez', async () => {
    bay.parar();
    nuevo({ Out_3: ['Ardour:audio 1/in'], 'Pan_1-4_L': ['altavoces:playback_FR'] });
    ardour();
    await todo();
    assert.deepEqual(pw.hay, ['SynthiGME-Out-1-8:monitor_Out_3 > Ardour:audio 1/in', 'SynthiGME-Pan-Send:monitor_Pan_1-4_L > altavoces:playback_FR', ...DE_SERIE.slice(1)].sort());
    assert.equal(guardado, null);
  });

  it('si no está nada de lo elegido, suena por la tarjeta por defecto hasta que vuelva', async () => {
    bay.parar();
    const lejos = Object.fromEntries(TOMAS.filter(t => t.sale).map(t => [t.toma, t.orden < 2 ? [`interfaz:playback_AUX${t.orden}`] : []]));
    nuevo(lejos);
    await todo();
    assert.deepEqual(pw.hay, DE_SERIE);
    pw.abrir('interfaz', { 'media.class': 'Audio/Sink' }, { entran: ['playback_AUX0', 'playback_AUX1'] });
    await calma();
    assert.deepEqual(pw.hay.filter(c => c.startsWith('SynthiGME')), ['SynthiGME-Pan-Send:monitor_Pan_1-4_L > interfaz:playback_AUX0', 'SynthiGME-Pan-Send:monitor_Pan_1-4_R > interfaz:playback_AUX1']);
    assert.equal(guardado, null);
  });

  it('al cambiar la tarjeta por defecto, lo de serie se va con ella', async () => {
    await todo();
    pw.abrir('cascos', { 'media.class': 'Audio/Sink' }, { entran: ['playback_FL', 'playback_FR'] });
    pw.porDefecto('cascos', 'micro');
    await calma();
    assert.deepEqual(pw.hay.filter(c => c.startsWith('SynthiGME')).map(c => c.split(' > ')[1]), ['cascos:playback_FL', 'cascos:playback_FR']);
    assert.equal(guardado, null);
  });

  it('un cable que el sistema no quiere poner no se intenta sin parar, ni se olvida', async () => {
    await todo();
    const intentos = [];
    bay.orden = async (...a) => { intentos.push(a); throw new Error('no se puede'); };
    const error = mock.method(console, 'error', () => {});
    ardour();
    await calma();
    await bay.poner('Out_2', ['Ardour:audio 1/in']);
    await calma();
    await calma();
    error.mock.restore();
    assert.equal(intentos.length, 1);
    assert.deepEqual(guardado, { Out_2: ['Ardour:audio 1/in'] });
  });

  it('dos ventanas del mismo programa no se confunden', async () => {
    await todo();
    for (let i = 0; i < 2; i++) pw.abrir('Firefox', { 'application.name': 'Firefox', 'media.class': 'Stream/Output/Audio' }, { salen: ['output_FL', 'output_FR'] });
    await calma();
    const suyos = estados.at(-1).entradas.filter(g => g.nombre === 'Firefox').flatMap(g => g.sitios.map(s => s.id));
    assert.equal(new Set(suyos).size, 4);
  });

  it('solo se hace caso de tomas suyas y de listas de nombres', async () => {
    await todo();
    await assert.rejects(bay.poner('otra', []));
    await assert.rejects(bay.poner('Out_1', 'altavoces'));
    await assert.rejects(bay.poner('Out_1', [3]));
  });

  it('si pw-dump se para, se dice y se vuelve a intentar', async () => {
    const procesos = [];
    bay.lanzar = () => {
      const p = { stdout: { setEncoding() {}, on(_, f) { p.dato = f; } }, on(que, f) { p[que] = f; }, kill() { p.muerto = true; } };
      procesos.push(p);
      return p;
    };
    const error = mock.method(console, 'error', () => {});
    bay.arrancar();
    procesos[0].dato('[\n]\n');
    await calma();
    assert.equal(estados.at(-1).vivo, true);
    procesos[0].exit(1);
    mock.timers.tick(60);
    assert.equal(estados.at(-1).vivo, false);
    mock.timers.tick(2000);
    assert.equal(procesos.length, 2);
    bay.parar();
    assert.ok(procesos[1].muerto);
    error.mock.restore();
  });
});
