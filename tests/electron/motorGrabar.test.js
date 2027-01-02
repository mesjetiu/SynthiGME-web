/**
 * Grabar con el motor en C++, desde el botón de siempre: el grabador de la web tal cual es (core/recordingEngine.js), la ventana (motor/ventana.js)
 * y quien pone el fichero y el diálogo (electron/grabarMotor.cjs), con un programa de mentira que escribe ficheros de verdad. Sonando, motor/grabar.probar.mjs.
 */
import { describe, it, before, beforeEach, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { VENTANA } from '../../motor/ventana.js';
import { CONTEXTO } from '../../motor/contexto.js';

const require = createRequire(import.meta.url), { GrabarMotor, sinRutas } = require('../../electron/grabarMotor.cjs'), { Motor } = require('../../electron/motor.cjs');
const espera = (ms) => new Promise(r => setTimeout(r, ms)), guardado = new Map();
const hasta = async (f) => { for (let i = 0; !f(); i++) { if (i > 400) throw new Error(`no llega: ${f}`); await espera(5); } };
const raiz = fs.mkdtempSync(path.join(tmpdir(), 'synthi-graba-')); let carpeta, di, caer, web, g, ordenes, letreros, finales, avisos, elige, programa, ctx;
const hay = () => fs.readdirSync(carpeta).sort();

/** El programa: abre, escribe cien muestras al parar, y lo dice. `programa` cambia cómo le va */
function oye(texto) {
  for (const l of texto.split('\n')) {
    const m = /^! graba (\d+) (.+)$/.exec(l); ordenes.push(l);
    if (m) {
      if (programa.porque) { setTimeout(() => g.oir(false, { graba: false, porque: programa.porque }), 2); continue; }
      programa.ruta = m[2]; programa.pistas = +m[1]; fs.writeFileSync(m[2], Buffer.alloc(44), { flag: 'wx' }); setTimeout(() => g.oir(m[2], { graba: m[2], hz: 48000 }), 2);
    } else if (l === '! graba no') setTimeout(() => acaba(), programa.tarda ?? 2);
  }
}
const acaba = (mas = {}) => { const n = programa.muestras ?? 100, { ruta, pistas } = programa; fs.appendFileSync(ruta, Buffer.alloc(n * pistas * 2, 7)); g.oir({ fin: ruta, partes: 1, muestras: n, faltan: 0, ...programa.fin, ...mas }); };

before(async () => {
  const w = globalThis; w.window = w; w.document = { baseURI: new URL('../../src/index.html', import.meta.url).href, body: null, addEventListener() {} };
  Object.defineProperty(w, 'localStorage', { configurable: true, value: { getItem: (k) => guardado.get(k) ?? null, setItem: (k, v) => guardado.set(k, String(v)), removeItem: (k) => guardado.delete(k) } });
  Object.defineProperty(w, 'navigator', { configurable: true, value: { userAgent: 'node' } });
  w.MediaRecorder = class { static isTypeSupported() { return true; } constructor() { throw new Error('el del navegador'); } };
  for (const k of ['AudioContext', 'AudioWorkletNode', 'GainNode']) w[k] = class { constructor() { throw new Error(`${k} del navegador`); } };
  VENTANA(CONTEXTO, { hz: 48000, bloque: 256, alDecir: (f) => { di = f; }, alCaer: (f) => { caer = f; }, mandar: (t) => oye(sinRutas(t)), graba: (n, cual) => g.empezar(n, cual) });
  ctx = new w.AudioContext({ latencyHint: 'interactive' }); await ctx.resume();
});
beforeEach(async () => {
  guardado.clear(); carpeta = fs.mkdtempSync(path.join(raiz, 'x')); ordenes = []; letreros = []; finales = []; avisos = []; programa = {}; elige = (n) => path.join(carpeta, `mia-${n}`);
  g = new GrabarMotor({ carpeta: () => carpeta, mandar: oye, alAcabar: (graba) => setTimeout(() => di([{ graba }])), letrero: (t) => letreros.push(t), preguntar: async (n) => elige(n), lento: 30 });
  const { RecordingEngine } = await import('../../src/assets/js/core/recordingEngine.js'), salida = () => ({ outputNode: ctx.createGain() });
  const engine = { audioCtx: ctx, outputChannels: 8, stereoBuses: { A: { outputL: ctx.createGain(), outputR: ctx.createGain() }, B: { outputL: ctx.createGain(), outputR: ctx.createGain() } }, outputBuses: Array.from({ length: 8 }, salida) };
  web = new RecordingEngine(engine); window._synthApp = { _recordingEngine: web };
  web.onRecordingStart = () => avisos.push('empieza'); web.onRecordingStop = (n) => avisos.push(n);
  // La descarga, como la ve electron/main.cjs: de qué tipo es y cómo se llama
  web._downloadBlob = async (blob, nombre) => { finales.push(g.esSuya(blob.type) ? await g.guardar(nombre) : 'la de siempre'); };
});
after(() => fs.rmSync(raiz, { recursive: true, force: true }));
const graba = async () => { await web.startRecording(); await espera(15); await web.stopRecording(); };

describe('grabar con el motor nuevo', () => {
  it('de serie, WebM elegido: un WAV de dos pistas, con el nombre de siempre, y donde diga el diálogo', async () => {
    assert.equal(web.format, 'webm-opus'); await graba(); await hasta(() => finales.length);
    assert.deepEqual(finales, ['completed']); assert.match(avisos[1], /^synthigme-\d{4}-\d\d-\d\dT\d\d-\d\d-\d\d\.wav$/); assert.deepEqual(hay(), [`mia-${avisos[1]}`]);
    assert.match(ordenes.find(x => x.startsWith('! graba 2 ')), /^! graba 2 .+\/synthigme-[\dT-]+\.wav$/); assert.deepEqual(letreros, []);
    const i = ordenes.findIndex(x => /^m \d+ .*stop/.test(x)); assert.ok(i > 0, ordenes.filter(x => x[0] === 'm').join()); assert.equal(ordenes.indexOf('! graba no'), i + 1, 'parar, detrás del «stop» y en su tanda');
  });
  it('en WAV, las pistas que estén puestas', async () => { web.format = 'wav'; web.trackCount = 12; await graba(); await hasta(() => finales.length); assert.equal(programa.pistas, 12); });
  it('cancelar el diálogo no borra nada, y se dice dónde está', async () => {
    elige = () => null; await graba(); await hasta(() => finales.length);
    assert.deepEqual(finales, ['cancelled']); assert.equal(hay().length, 1); assert.equal(letreros.length, 1); assert.ok(letreros[0].includes(programa.ruta));
  });
  it('la página no puede decir dónde se escribe', () => {
    for (const x of ['! graba 2 /x', '!graba 2 /x', '! graba 2 no', '!\tgraba 2/x', '! graba no ']) assert.equal(sinRutas(`a 1\n${x}\n! ya\n`), 'a 1\n! ya\n');
    assert.equal(sinRutas('! graba no\n! ya\n'), '! graba no\n! ya\n'); assert.equal(sinRutas('! gra'), '! gra\n', 'ni en dos veces');
    g.empezar('2 /otro/sitio.wav', 1); g.empezar(17, 2); assert.equal(ordenes.length, 0); assert.equal(letreros.length, 2);
  });
  it('sin permiso o sin sitio al empezar: se dice, la web deja de grabar, y a la siguiente se puede', async () => {
    programa.porque = 'Permission denied'; await web.startRecording(); await hasta(() => avisos.length === 2); await espera(120);
    assert.equal(web.isRecording, false); assert.equal(avisos[1], null); assert.deepEqual(finales, []); assert.match(letreros[0], /^No se puede grabar: no hay permiso/); assert.deepEqual(hay(), []);
    programa = {}; await graba(); await hasta(() => finales.length); assert.deepEqual(finales, ['completed']);
  });
  it('el disco que se llena a medias: la web para sola, se dice, y lo que ha cabido se guarda', async () => {
    await web.startRecording(); await espera(15); acaba({ mal: 'No space left on device' }); await hasta(() => finales.length);
    assert.equal(web.isRecording, false); assert.deepEqual(finales, ['completed']); assert.match(letreros[0], /no queda sitio en el disco/); assert.equal(hay().length, 1);
  });
  it('el disco que no da abasto: se dice una vez, y al acabar cuánto falta', async () => {
    await web.startRecording(); await espera(15); g.oir({ faltan: 128 }); g.oir({ faltan: 256 }); programa.fin = { faltan: 72000 }; await web.stopRecording(); await hasta(() => finales.length);
    assert.equal(letreros.length, 2); assert.match(letreros[1], /faltan 1,5 s/);
  });
  it('parar enseguida, sin nada grabado: lo de siempre, y no queda un fichero vacío', async () => {
    programa.muestras = 0; await web.startRecording(); await web.stopRecording(); await espera(130); assert.deepEqual(avisos, ['empieza', null]); assert.deepEqual(hay(), []); assert.deepEqual(finales, []);
    programa = {}; await graba(); await hasta(() => finales.length); assert.deepEqual(finales, ['completed']);
  });
  it('dos pulsaciones seguidas, como en la web: al empezar, una grabación; al parar, se guarda y empieza otra, y no se pisan', async () => {
    await Promise.all([web.toggle(), web.toggle()]); assert.equal(ordenes.filter(x => /^! graba \d/.test(x)).length, 1); await espera(15); await Promise.all([web.toggle(), web.toggle()]); await hasta(() => finales.length);
    assert.equal(web.isRecording, true); elige = (n) => path.join(carpeta, `otra-${n}`); await espera(15); await web.toggle(); await hasta(() => finales.length === 2);
    assert.deepEqual(finales, ['completed', 'completed']); assert.equal(web.isRecording, false); assert.equal(hay().length, 2); assert.deepEqual(letreros, []);
  });
  it('si el disco tarda en cerrar, el diálogo le espera, y se dice; y otra a la vez no se puede', async () => {
    programa.tarda = 1700; await graba(); await web.startRecording(); await hasta(() => letreros.length >= 2 && finales.length);
    assert.ok(letreros.some(x => /anterior todavía/.test(x))); assert.ok(letreros.some(x => /va despacio/.test(x))); assert.deepEqual(finales, ['completed']); assert.equal(web.isRecording, false); assert.equal(hay().length, 1);
  });
  it('donde no se puede guardar, o ya hay otro por el que no se ha preguntado: se dice, y no se pierde ninguno', async () => {
    elige = () => path.join(carpeta, 'no-esta', 'x.wav'); await graba(); await hasta(() => finales.length); assert.deepEqual(finales, ['interrupted']); assert.ok(fs.existsSync(programa.ruta)); assert.ok(letreros[0].includes(programa.ruta));
    fs.writeFileSync(path.join(carpeta, 'x.wav'), 'otro'); elige = () => path.join(carpeta, 'x'); await graba(); await hasta(() => finales.length === 2);
    assert.equal(finales[1], 'interrupted'); assert.equal(fs.readFileSync(path.join(carpeta, 'x.wav'), 'utf8'), 'otro'); assert.ok(fs.existsSync(programa.ruta));
  });
  it('las partes de más de 4 GB van juntas', async () => {
    programa.fin = { partes: 2 }; await web.startRecording(); await espera(15); fs.writeFileSync(programa.ruta.replace('.wav', '-2.wav'), 'dos'); elige = () => path.join(carpeta, 'largo.wav');
    await web.stopRecording(); await hasta(() => finales.length); assert.deepEqual(hay(), ['largo-2.wav', 'largo.wav']);
  });
  it('cerrar la ventana o volver a cargarla grabando: se cierra y se dice dónde está, una vez', async () => {
    await web.startRecording(); await espera(15); fs.appendFileSync(programa.ruta, 'algo'); g.cortar(); const dice = g.sinGuardar();
    assert.ok(dice.includes(programa.ruta)); assert.equal(g.sinGuardar(), null); assert.ok(fs.existsSync(programa.ruta)); await hasta(() => !web.isRecording);
  });
  it('el motor que se suelta lo dice antes que el motivo, y lo de la grabación no va a la página', () => {
    const va = [], m = new Motor({ env: {}, alDecir: (d) => va.push(d), alGrabar: (x) => va.push(['graba', x]), alSoltar: () => va.push('suelta'), alCaer: () => va.push('cae') }), este = { responder() {} }; m.actual = este;
    m._oir(este, '{"graba":false,"porque":"x"}'); m._alAcabarTrozo(); m._caer(este, 'x'); assert.deepEqual(va, [['graba', false], 'suelta', 'cae']);
  });
  it('y si se cae grabando, lo escrito sale al diálogo', async () => {
    await web.startRecording(); await espera(15); fs.appendFileSync(programa.ruta, 'algo'); assert.equal(g.cortar(), programa.ruta); caer('se ha cerrado solo'); await hasta(() => finales.length);
    assert.deepEqual(finales, ['completed']); assert.equal(web.isRecording, false); assert.equal(hay().length, 1);
  });
});
