/**
 * Los cables con lo que hay abierto en el sistema (electron/patchbay.cjs), contra un PipeWire de mentira que cuenta sus cambios
 * como `pw-dump -m` y obedece a `pw-link`. Con uno de verdad: design/multicanal/aplicacion/cables.mjs.
 */
import { afterEach, beforeEach, describe, it, mock } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { TOMAS as DE_LA_PAGINA } from '../../src/assets/js/multicanal.js';

const require = createRequire(import.meta.url);
const { Patchbay, lectorDeListas } = require('../../electron/patchbay.cjs');
const { TOMAS, TOMAS_DEL_MOTOR } = require('../../electron/multicanal.cjs');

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

/**
 * Con el motor en C++ (motor.cjs) las tomas son de un solo nodo y nacen y se van con la aplicación abierta. Y el programa las une él
 * solo a la tarjeta al crearlas (nativo/salida_jack.h): eso no lo ha elegido nadie.
 */
describe('Los cables de las tomas del motor', () => {
  const SALEN = TOMAS_DEL_MOTOR.filter(t => t.sale).map(t => t.puerto.split(':')[1]);
  let dicho, avisos, synthi;
  /** Lo que contaría `pw-dump` si empezara ahora. */
  const volcado = () => {
    const hay = new Map();
    for (const cosa of dicho) if (cosa.info === null) hay.delete(cosa.id); else hay.set(cosa.id, cosa);
    return [...hay.values()];
  };
  /** El programa, como nace: en estéreo, con sus dos salidas unidas a la tarjeta. Las dieciséis, aparte. */
  const programa = (nombre = 'SynthiGME') => { synthi = { nombre, id: pw.abrir(nombre, {}, { salen: ['salida_1', 'salida_2'] }) }; };
  /** Las crea y, antes de decir nada, las une por orden a las tomas de la tarjeta. */
  const crear = (tarjeta = 'altavoces', salen = SALEN) => {
    const antes = pw.nodos.get(synthi.id).length;
    const lista = salen.map((p, i) => {
      const num = pw.n++;
      pw.nodos.get(synthi.id).push(num);
      pw.puertos.set(num, `${synthi.nombre}:${p}`);
      return { id: num, type: 'PipeWire:Interface:Port', info: { direction: 'output', props: { 'node.id': synthi.id, 'port.name': p, 'port.id': antes + i, 'format.dsp': '32 bit float mono audio' } } };
    });
    pw.oye(lista);
    const entran = [...pw.puertos].filter(([, n]) => n.startsWith(`${tarjeta}:playback_`));
    entran.slice(0, salen.length).forEach(([a], i) => pw.unir(lista[i].id, a));
  };
  const quitar = () => {
    for (const num of pw.nodos.get(synthi.id).splice(2)) {
      for (const [de, a] of [...pw.cables.values()]) if (de === num || a === num) pw.soltar(de, a);
      pw.puertos.delete(num);
      pw.oye([{ id: num, info: null }]);
    }
  };
  /** Como lo hace multicanal.cjs: cada vez, otro, con lo recordado, y empieza cuando ya están puestas. */
  const poner = (elegidos = guardado ?? {}) => {
    bay = new Patchbay({
      tomas: TOMAS_DEL_MOTOR, elegidos, vanYVienen: true, guardar: (e) => { guardado = structuredClone(e); }, alCambiar: (e) => estados.push(e),
      orden: pw.orden, alFaltar: (m) => avisos.push(m)
    });
    bay.apuntar(volcado());
  };
  const delSynthi = () => pw.hay.filter(c => c.startsWith('SynthiGME:') && !c.includes('salida_'));
  const A_LOS_ALTAVOCES = ['SynthiGME:Pan 1-4 L > altavoces:playback_FL', 'SynthiGME:Pan 1-4 R > altavoces:playback_FR'];

  beforeEach(() => {
    bay.parar();
    bay = { apuntar() {}, parar() {} };
    dicho = [];
    avisos = [];
    pw.oye = (lista) => { dicho.push(...structuredClone(lista)); bay.apuntar(lista); };
    altavoces();
    micro();
    pw.porDefecto('altavoces', 'micro');
    programa();
  });

  it('se llaman como las crea el programa, y cada una es la misma de siempre', () => {
    const enC = readFileSync(new URL('../../nativo/tomas.h', import.meta.url), 'utf8');
    const suyas = (cual) => [...enC.match(new RegExp(`${cual}\\[\\w+\\] = \\{(.*)\\}`))[1].matchAll(/"([^"]+)"/g)].map(m => `SynthiGME:${m[1]}`);
    assert.deepEqual(TOMAS_DEL_MOTOR.filter(t => t.sale).map(t => t.puerto), suyas('TOMAS_SALEN'));
    assert.deepEqual(TOMAS_DEL_MOTOR.filter(t => !t.sale).map(t => t.puerto), suyas('TOMAS_ENTRAN'));
    assert.deepEqual(TOMAS_DEL_MOTOR.map(({ puerto, ...t }) => t), TOMAS.map(({ puerto, ...t }) => t));
  });

  describe('la tarjeta que se va sonando y vuelve', () => {
    let cuenta;
    const grande = () => pw.abrir('grande', { 'media.class': 'Audio/Sink', 'node.description': 'Grande' }, { entran: Array.from({ length: 16 }, (_, k) => `playback_AUX${k}`) });
    const aLa = (de, k) => `SynthiGME:${de} > grande:playback_AUX${k}`;
    /** Como pw-dump 1.0.5: la tarjeta por defecto que cambia se la calla hasta que alguien pregunta algo */
    const defecto = (cual) => { const { oye } = pw; let callado = []; pw.oye = (l) => { callado = l; }; pw.porDefecto(cual, 'micro'); pw.oye = oye; cuenta = () => { oye(callado); callado = []; }; };
    const poner16 = (elegidos = {}) => {
      cuenta = () => {};
      bay = new Patchbay({ tomas: TOMAS_DEL_MOTOR, elegidos, vanYVienen: true, guardar: (e) => { guardado = structuredClone(e); }, alCambiar: () => {}, alTarjeta: (x) => letreros.push(x),
        orden: async (programa, ...args) => { if (programa === 'pw-metadata') { cuenta(); return ''; } return pw.orden(programa, ...args); } });
      bay.apuntar(volcado());
    };
    let letreros, id;
    const reposo = async () => { for (let i = 0; i < 4; i++) await calma(); };
    beforeEach(async () => { letreros = []; id = grande(); pw.porDefecto('grande', 'micro'); crear(); poner16(); await reposo(); });
    const seVa = async () => { pw.cerrar(id?.id ?? id); defecto('altavoces'); await reposo(); }, vuelve = async () => { id = grande(); defecto('grande'); await reposo(); };

    it('sin que nadie pregunte nada: a la que queda mientras falta, y las dieciséis a la suya al volver; y se dice', async () => {
      const antes = delSynthi().sort(); assert.equal(antes.length, 16); assert.deepEqual(letreros, []);
      await seVa(); assert.deepEqual(delSynthi().sort(), [...A_LOS_ALTAVOCES].sort()); assert.deepEqual(letreros.splice(0), [{ esta: false, callado: false, nombre: 'Grande' }]);
      await vuelve(); assert.deepEqual(delSynthi().sort(), antes); assert.deepEqual(letreros, [{ esta: true, callado: false, nombre: 'Grande' }]);
    });
    it('sin otra tarjeta, dice que no se oye', async () => {
      pw.cerrar([...pw.nodos.keys()].find(n => volcado().some(x => x.id === n && x.info?.props?.['node.name'] === 'altavoces'))); await reposo();
      await seVa(); assert.deepEqual(delSynthi(), []); assert.deepEqual(letreros.splice(0), [{ esta: false, callado: true, nombre: 'Grande' }]);
      await vuelve(); assert.equal(delSynthi().length, 16); assert.deepEqual(letreros, [{ esta: true, callado: false, nombre: 'Grande' }]);
    });
    it('lo elegido mientras falta vale al volver', async () => {
      await seVa(); await bay.poner('Out_3', ['grande:playback_AUX15']); await bay.poner('Out_4', []); await vuelve();
      assert.ok(delSynthi().includes(aLa('Out 3', 15)) && !delSynthi().includes(aLa('Out 3', 6)) && !delSynthi().some(x => x.startsWith('SynthiGME:Out 4'))); assert.equal(delSynthi().length, 15);
    });
    it('todas quitadas desde la caja: es lo que se ha pedido, y no se dice nada', async () => {
      for (const t of TOMAS_DEL_MOTOR.filter(x => x.sale)) await bay.poner(t.toma, []);
      await reposo(); assert.deepEqual(delSynthi(), []); assert.deepEqual(letreros, []);
    });
  });

  it('lo que el programa une él solo al nacer no se apunta como elegido, y no se toca', async () => {
    crear();
    poner();
    await calma();
    assert.deepEqual(delSynthi(), A_LOS_ALTAVOCES);
    assert.equal(guardado, null);
    assert.deepEqual(pw.ordenes, []);
    assert.deepEqual(estados.at(-1).tomas['Pan_1-4_L'], { unidos: ['altavoces:playback_FL'], quiere: ['altavoces:playback_FL'], elegido: null });
  });

  it('si se pide, deja dicho cada cable que se pone o se quita, sea suyo o del programa', async () => {
    const lineas = [];
    poner();
    bay.registro = (l) => lineas.push(l);
    crear();
    await calma();
    await bay.poner('Pan_1-4_L', ['altavoces:playback_FR']);
    await calma();
    quitar();
    const cables = lineas.filter(l => l.includes('Pan 1-4 L'));
    assert.deepEqual(cables, [
      'toma + SynthiGME:Pan 1-4 L', 'se ve + SynthiGME:Pan 1-4 L > altavoces:playback_FL',
      'pide  + SynthiGME:Pan 1-4 L > altavoces:playback_FR', 'se ve + SynthiGME:Pan 1-4 L > altavoces:playback_FR',
      'pide  - SynthiGME:Pan 1-4 L > altavoces:playback_FL', 'se ve - SynthiGME:Pan 1-4 L > altavoces:playback_FL',
      'se ve - SynthiGME:Pan 1-4 L > altavoces:playback_FR', 'toma - SynthiGME:Pan 1-4 L'
    ]);
  });

  it('unirlas no espera a que el sistema calle en lo que no son cables: otro programa que entra y sale sin parar, o un nodo que despierta', async () => {
    guardado = { 'Pan_1-4_L': ['altavoces:playback_FR'] };
    poner();
    await calma();
    crear();
    const nodo = structuredClone(volcado().find(c => c.id === synthi.id));
    for (let t = 0; t < 1000; t += 100) {
      bay.apuntar([{ id: 9000, type: 'PipeWire:Interface:Client', info: { props: { 'application.name': 'pw-link' } } }]);
      bay.apuntar([{ id: 9000, info: null }]);
      bay.apuntar([{ ...nodo, info: { ...nodo.info, state: t % 200 ? 'running' : 'idle' } }]);
      mock.timers.tick(100);
      for (let j = 0; j < 30; j++) await Promise.resolve();
    }
    assert.deepEqual(delSynthi()[0], 'SynthiGME:Pan 1-4 L > altavoces:playback_FR');
  });

  it('enseña tarjetas y programas, y nada del propio Synthi, tampoco sus dos salidas de estéreo', async () => {
    crear();
    poner();
    ardour();
    await calma();
    const e = estados.at(-1);
    assert.equal(e.vivo, true);
    assert.deepEqual(e.salidas.map(g => [g.nombre, g.clase, g.sitios.length]), [['Altavoces', 'tarjeta', 2], ['Ardour', 'programa', 2]]);
    assert.equal(Object.keys(e.tomas).length, 30);
  });

  it('une, separa y vuelve a lo de serie', async () => {
    crear();
    poner();
    ardour();
    await calma();
    await bay.poner('Out_3', ['Ardour:audio 1/in']);
    await bay.poner('Pan_1-4_L', []);
    await calma();
    assert.deepEqual(delSynthi(), ['SynthiGME:Out 3 > Ardour:audio 1/in', A_LOS_ALTAVOCES[1]]);
    assert.deepEqual(guardado, { Out_3: ['Ardour:audio 1/in'], 'Pan_1-4_L': [] });
    await bay.poner('Out_3', null);
    await bay.poner('Pan_1-4_L', null);
    await calma();
    assert.deepEqual(delSynthi(), A_LOS_ALTAVOCES);
    assert.deepEqual(guardado, {});
  });

  it('lo elegido sigue intacto tras ponerlas y quitarlas, una vez y otra', async () => {
    pw.abrir('interfaz', { 'media.class': 'Audio/Sink' }, { entran: Array.from({ length: 16 }, (_, i) => `playback_AUX${i}`) });
    pw.porDefecto('interfaz', 'micro');
    ardour();
    const suyo = { Out_3: ['Ardour:audio 1/in'], 'Pan_1-4_L': [], Out_1: ['interfaz:playback_AUX0', 'interfaz:playback_AUX4'], Send_4: ['no está:in'] };
    guardado = structuredClone(suyo);
    for (let vez = 0; vez < 3; vez++) {
      crear('interfaz');
      assert.equal(delSynthi().length, 16);
      poner();
      await calma();
      const hay = delSynthi();
      assert.deepEqual(guardado, suyo, `a la ${vez + 1}.ª`);
      assert.deepEqual(hay.filter(c => /Out 3|Pan 1-4 L|Out 1|Send 4/.test(c)), ['SynthiGME:Out 1 > interfaz:playback_AUX0', 'SynthiGME:Out 1 > interfaz:playback_AUX4', 'SynthiGME:Out 3 > Ardour:audio 1/in']);
      assert.equal(hay.length, 15, 'las demás, a donde las puso el programa');
      bay.parar();
      quitar();
      await calma();
    }
  });

  it('si se van antes de soltarlas, porque el programa se ha caído, tampoco se olvida nada', async () => {
    ardour();
    guardado = { Out_3: ['Ardour:audio 1/in'] };
    crear();
    poner();
    await calma();
    quitar();
    await calma();
    assert.deepEqual(guardado, { Out_3: ['Ardour:audio 1/in'] });
  });

  it('lo que se cambie desde fuera, después, sí se recuerda', async () => {
    crear();
    poner();
    ardour();
    await calma();
    pw.unir(pw.num('SynthiGME:Out 1'), pw.num('Ardour:audio 2/in'));
    pw.soltar(pw.num('SynthiGME:Pan 1-4 L'), pw.num('altavoces:playback_FL'));
    await calma();
    assert.deepEqual(guardado, { 'Pan_1-4_L': [], Out_1: ['Ardour:audio 2/in'] });
    assert.deepEqual(pw.ordenes, []);
  });

  it('y si pw-dump se para y vuelve, lo hecho entretanto desde fuera no es cosa del programa', async () => {
    crear();
    poner({ 'Pan_1-4_L': [] });
    await calma();
    bay._nuevo();
    dicho = volcado();
    const oye = pw.oye;
    pw.oye = (lista) => dicho.push(...lista);
    pw.unir(pw.num('SynthiGME:Pan 1-4 L'), pw.num('altavoces:playback_FL'));
    pw.oye = oye;
    bay.apuntar(volcado());
    await calma();
    assert.deepEqual(guardado, { 'Pan_1-4_L': ['altavoces:playback_FL'] });
    assert.deepEqual(delSynthi(), A_LOS_ALTAVOCES);
  });

  it('al cambiar la tarjeta por defecto, lo de serie se va con ella', async () => {
    crear();
    poner();
    await calma();
    pw.abrir('cascos', { 'media.class': 'Audio/Sink' }, { entran: ['playback_FL', 'playback_FR'] });
    pw.porDefecto('cascos', 'micro');
    await calma();
    assert.deepEqual(delSynthi().map(c => c.split(' > ')[1]), ['cascos:playback_FL', 'cascos:playback_FR']);
    assert.equal(guardado, null);
  });

  it('también las que ya se habían quitado y vuelto a poner, y las que no tenían sitio en la de antes', async () => {
    guardado = { 'Pan_1-4_L': [], Out_1: ['grande:playback_AUX9'] };
    pw.abrir('grande', { 'media.class': 'Audio/Sink' }, { entran: Array.from({ length: 16 }, (_, i) => `playback_AUX${i}`) });
    crear();
    poner();
    await calma();
    pw.porDefecto('grande', 'micro');
    await calma();
    assert.equal(delSynthi().length, 15);
    assert.ok(delSynthi().every(c => c.includes('> grande:')));
    assert.deepEqual(guardado, { 'Pan_1-4_L': [], Out_1: ['grande:playback_AUX9'] });
  });

  it('si el sistema no dice cuál es la tarjeta por defecto, se quedan donde las puso el programa', async () => {
    dicho = dicho.filter(c => !c.metadata);
    crear();
    poner();
    await calma();
    assert.deepEqual(delSynthi(), A_LOS_ALTAVOCES);
    assert.equal(guardado, null);
  });

  it('mientras no haya entradas, no se ofrece a qué unirlas, y unir una falla diciéndolo', async () => {
    guardado = { input_amp_1: ['micro:capture_FR'] };
    crear();
    poner();
    await calma();
    assert.deepEqual(estados.at(-1).entradas, []);
    for (const a of [[], null, ['micro:capture_FL']]) await assert.rejects(bay.poner('input_amp_1', a), /input_amp_1/);
    assert.deepEqual(guardado, { input_amp_1: ['micro:capture_FR'] });
    assert.deepEqual(avisos, []);
  });

  it('cuando las haya, el micrófono que les pone el programa no es elegido, y se ven', async () => {
    guardado = { input_amp_2: [] };
    crear();
    const num = [1, 2].map(() => pw.n++);
    num.forEach((id, i) => { pw.nodos.get(synthi.id).push(id); pw.puertos.set(id, `SynthiGME:input_amp_${i + 1}`); });
    pw.oye(num.map((id, i) => ({ id, type: 'PipeWire:Interface:Port', info: { direction: 'input', props: { 'node.id': synthi.id, 'port.name': `input_amp_${i + 1}`, 'port.id': i, 'format.dsp': '32 bit float mono audio' } } })));
    ['FL', 'FR'].forEach((x, i) => pw.unir(pw.num(`micro:capture_${x}`), num[i]));
    poner();
    await calma();
    assert.deepEqual(pw.hay.filter(c => c.startsWith('micro')), ['micro:capture_FL > SynthiGME:input_amp_1']);
    assert.deepEqual(guardado, { input_amp_2: [] });
    assert.deepEqual(estados.at(-1).entradas.map(g => g.nombre), ['Micrófono']);
  });

  it('con la caja ya abierta, las catorce entradas salen solas al ponerlas, se unen, y se van al quitarlas, diez veces', async () => {
    const ENTRAN = TOMAS_DEL_MOTOR.filter(t => !t.sale).map(t => t.puerto.split(':')[1]), cable = ['micro:capture_FL > SynthiGME:input_amp_3'];
    const delMicro = () => pw.hay.filter(c => c.startsWith('micro'));
    /** Las crea el programa, y une el micrófono a los primeros INPUT */
    const abrirlas = () => {
      const num = ENTRAN.map((p, i) => { const id = pw.n++; pw.nodos.get(synthi.id).push(id); pw.puertos.set(id, `SynthiGME:${p}`); return { id, type: 'PipeWire:Interface:Port', info: { direction: 'input', props: { 'node.id': synthi.id, 'port.name': p, 'port.id': 50 + i, 'format.dsp': '32 bit float mono audio' } } }; });
      pw.oye(num); ['FL', 'FR'].forEach((x, i) => pw.unir(pw.num(`micro:capture_${x}`), num[i].id));
      return () => { for (const { id } of num) { for (const [de, a] of [...pw.cables.values()]) if (a === id) pw.soltar(de, a); pw.nodos.get(synthi.id).pop(); pw.puertos.delete(id); pw.oye([{ id, info: null }]); } };
    };
    crear(); poner(); await calma(); assert.deepEqual(estados.at(-1).entradas, []);
    for (let vez = 0; vez < 10; vez++) {
      const cuantos = estados.length, cerrarlas = abrirlas(); await calma();
      assert.ok(estados.length > cuantos, 'nadie ha tocado nada, y se ha dicho'); const e = estados.at(-1);
      assert.deepEqual(e.entradas.map(g => [g.nombre, g.sitios.length]), [['Micrófono', 2]]); assert.equal(Object.keys(e.tomas).length, 30);
      assert.deepEqual(e.tomas.input_amp_1, { unidos: ['micro:capture_FL'], quiere: ['micro:capture_FL'], elegido: null });
      // Lo elegido la primera vez vuelve solo las demás
      if (!vez) { await bay.poner('input_amp_3', ['micro:capture_FL']); await calma(); }
      assert.deepEqual(delMicro(), ['micro:capture_FL > SynthiGME:input_amp_1', ...cable, 'micro:capture_FR > SynthiGME:input_amp_2'].sort());
      cerrarlas(); await calma(); assert.deepEqual(estados.at(-1).entradas, []); assert.equal(estados.at(-1).vivo, true);
      assert.deepEqual(guardado, { input_amp_3: ['micro:capture_FL'] });
    }
    assert.deepEqual(delSynthi(), A_LOS_ALTAVOCES); assert.deepEqual(avisos, []);
  });

  it('si no están, o el sistema las llama de otra manera, se dice una vez, y no se ofrece unirlas', async () => {
    for (const nombre of ['SynthiGME', 'SynthiGME-01']) {
      avisos = [];
      pw.cerrar(synthi.id);
      programa(nombre);
      if (nombre !== 'SynthiGME') crear();
      poner();
      await calma();
      pw.porDefecto('altavoces', 'micro');
      await calma();
      assert.deepEqual(estados.at(-1), { vivo: false });
      assert.equal(avisos.length, 1, nombre);
      await assert.rejects(bay.poner('Out_1', ['altavoces:playback_FL']), /Out_1/);
      assert.equal(guardado, null);
      bay.parar();
    }
  });

  it('si tardan un momento en verse, no se da la alarma', async () => {
    poner();
    mock.timers.tick(200);
    crear();
    await calma();
    assert.deepEqual(avisos, []);
    assert.equal(estados.at(-1).vivo, true);
    assert.equal(guardado, null);
  });

  it('una vez parado, lo que aún llegue no cuenta', async () => {
    crear();
    poner();
    await calma();
    bay.parar();
    estados.length = 0;
    bay.apuntar(volcado());
    await calma();
    assert.deepEqual(estados, []);
  });

  it('si pw-dump no va, se dice', async () => {
    const p = { stdout: { setEncoding() {}, on() {} }, on(que, f) { p[que] = f; }, kill() {} };
    const error = mock.method(console, 'error', () => {});
    poner();
    bay.lanzar = () => p;
    for (let i = 0; i < 3; i++) { bay.arrancar(); p.exit(1); }
    error.mock.restore();
    assert.equal(avisos.length, 1);
  });

  it('en la aplicación de siempre, el programa de la voz suelta se sigue viendo', async () => {
    nuevo();
    bay.apuntar(volcado());
    pw.oye = (lista) => bay.apuntar(lista);
    abrirSynthi();
    await calma();
    assert.ok(estados.at(-1).entradas.some(g => g.id === 'SynthiGME'));
  });
});
