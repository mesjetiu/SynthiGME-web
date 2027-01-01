// Lo que entra de fuera: la cola y la pieza (motor/entrada.h, en entrada.prueba.cpp), y por la ventana, con los módulos y el cableado de la web tal cual están.
// Lo que tienen que dar los amplificadores de entrada y los retornos es lo del plano D100-12 C1 y el cableado W1/1: LEVEL de 10K LOG, ×(1 + 12K/4K7) detrás,
// y topa a ±10,5 V; pasa la continua. Ningún plano dice cuánto vale el 1,0 de la tarjeta: es decisión nuestra, +16 dBu, lo más que pide el manual a la
// entrada (6,9 V de pico); ni la curva del LOG: la de todos los LEVEL, base 100. La matriz va en unidades de 4 V.
//   SEMILLAS=50 GASTO=1 node --test tests/motor/entrada.test.js      y con ASAN=1 o TSAN=1
import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { JSDOM } from 'jsdom';
import '../mocks/localStorage.mock.js';

const hay = spawnSync('g++', ['--version']).status === 0, skip = hay ? false : 'no hay g++', FS = [48000, 44100], SEMILLAS = Number(process.env.SEMILLAS ?? 10);
const ENTRA = 6.9, PLACA = 1 + 12 / 4.7, TOPE = 10.5, UNIDAD = 4, log = (d) => (100 ** (d / 10) - 1) / 99, TOLERA = 0.1;   // dB
const dB = (x) => 20 * Math.log10(x);
let carpeta, programa, v, web;

before(async () => {
  if (!hay) return;
  const que = process.env.TSAN ? 'entrada-tsan' : process.env.ASAN ? 'entrada-asan' : 'entrada';
  carpeta = mkdtempSync(path.join(tmpdir(), 'synthi-entrada-')); programa = path.join(carpeta, que);
  const r = spawnSync('bash', [path.join(import.meta.dirname, '../../motor/compilar.sh'), que, carpeta], { encoding: 'utf8' });
  assert.equal(r.status, 0, r.stderr); assert.equal(r.stderr, '', 'sin quejas del compilador');
  const dom = new JSDOM('<!DOCTYPE html><body></body>'); globalThis.window ??= dom.window; globalThis.document ??= dom.window.document; globalThis.HTMLElement ??= dom.window.HTMLElement;
  globalThis.CustomEvent = dom.window.CustomEvent; globalThis.requestAnimationFrame ??= (f) => setTimeout(f, 0);
  web = { ...await import('../../src/assets/js/audioSetup.js'), ...await import('../../src/assets/js/modules/inputAmplifier.js'), ...await import('../../src/assets/js/modules/treatment.js') };
  v = (await import('./ventana.mjs')).ventana();
});
after(() => { v?.cerrar(); if (carpeta) rmSync(carpeta, { recursive: true, force: true }); });

const corre = (...a) => { const b = a.map(String), r = process.env.TSAN ? spawnSync('setarch', ['-R', programa, ...b], { encoding: 'utf8' }) : spawnSync(programa, b, { encoding: 'utf8' });   /* TSAN no va con las direcciones al azar */ if (process.env.MIRA || process.env.GASTO) console.log(r.stdout); assert.equal(r.status, 0, r.stdout.split('\n').filter(l => l.startsWith('MAL')).join('\n') + r.stderr.slice(0, 2000)); };
for (const fs of FS) test(`la cola y la pieza, a ${fs}: igual, sin cruzarse, con su retraso; y cada percance, sin chasquido y contado`, { skip }, () => corre('casos', fs));
for (const fs of FS) test(`la cola y la pieza, a ${fs}, ${SEMILLAS} semillas de todo a la vez`, { skip }, () => corre('azar', fs, SEMILLAS));
test('la tarjeta y el sonido, cada uno en su hilo', { skip }, () => corre('hilos', 1));
if (process.env.GASTO) test('lo que gasta', { skip }, () => corre('gasto'));

/** La web con sus ocho amplificadores y sus cuatro retornos, y el micrófono por ensureSystemAudioInput. Salen por 12 canales: 8 amplificadores y 4 retornos */
async function synthi(fs, entra, { deFuera = entra.length, sale = true } = {}) {
  const w = await v.abrir(fs, { canales: 12, entra }), engine = { audioCtx: w.ctx }, pista = { getSettings: () => ({ channelCount: deFuera }), addEventListener() {}, stop() {} };
  Object.defineProperty(globalThis, 'navigator', { configurable: true, value: { mediaDevices: { getUserMedia: async () => ({ getTracks: () => [pista], getAudioTracks: () => [pista] }) } } });
  const app = { engine, _generateInputLabels: () => [], inputAmplifiers: new web.InputAmplifierModule(engine, 'amp'), _treatmentReturnModules: [0, 1, 2, 3].map(i => new web.TreatmentReturnModule(engine, `ret${i}`, i)) };
  await app.inputAmplifiers.start(); app._treatmentReturnModules.forEach(r => r.start());
  const junta = w.ctx.createChannelMerger(12), nodos = [...Array(8).keys()].map(i => app.inputAmplifiers.getOutputNode(i)).concat(app._treatmentReturnModules.map(r => r.getOutputNode()));
  if (sale) { nodos.forEach((n, i) => n.connect(junta, 0, i)); junta.connect(w.ctx.destination); }
  await web.ensureSystemAudioInput(app); assert.equal(app._systemAudioConnected, true, 'la web no ha conectado el micrófono');
  const rutea = (e, fila) => { web.setRoutingRowGains(w.ctx, app._inputRoutingGains[e], fila.slice(0, 8)); web.setRoutingRowGains(w.ctx, app._treatmentReturnRoutingGains[e], fila.slice(8)); };
  const nivel = (i, d) => (i < 8 ? app.inputAmplifiers.setLevel(i, d) : app._treatmentReturnModules[i - 8].setLevel(d));
  return { ...w, app, nodos, junta, rutea, nivel };
}
const SI = Array(12).fill(1), NO = Array(12).fill(0), par = (i) => (i % 2 ? 1 : 0);
const onda = (fs, hz, alto, s) => Float32Array.from({ length: Math.round(s * fs) }, (_, i) => alto * Math.sin(2 * Math.PI * hz * i / fs));
/** Cuánto hay de `hz` en los últimos `s` segundos */
const altura = (x, fs, hz, s = 0.1) => { const n = Math.round(s * fs), de = x.length - n; let a = 0, b = 0; for (let i = 0; i < n; i++) { const p = 2 * Math.PI * hz * i / fs; a += x[de + i] * Math.cos(p); b += x[de + i] * Math.sin(p); } return 2 * Math.hypot(a, b) / n; };

for (const fs of FS) {
  test(`cada entrada, por los ocho amplificadores y los cuatro retornos, a ${fs}: su nivel en todo el mando, y sin cruzarse`, { skip }, async () => {
    const HZ = [1000, 1700], s = await synthi(fs, HZ.map(h => onda(fs, h, 0.1, 9)));
    for (const e of [0, 1]) s.rutea(e, SI.map((_, i) => +(par(i) === e)));
    for (let d = 0; d <= 10; d += 0.5) {
      for (let i = 0; i < 12; i++) s.nivel(i, d);
      s.anda(0.35);
      s.suena().forEach((x, i) => {
        const debe = 0.1 * ENTRA * PLACA * log(d) / UNIDAD, sale = altura(x, fs, HZ[par(i)]), otra = altura(x, fs, HZ[1 - par(i)]);
        if (!d) assert.ok(sale < 1e-6, `${i}: con el mando a 0 suena ${sale}`); else assert.ok(Math.abs(dB(sale / debe)) < TOLERA, `salida ${i}, mando a ${d}: ${sale}, y debe ${debe}`);
        assert.ok(otra < 0.1 * ENTRA * PLACA / UNIDAD * 1e-4, `salida ${i}: se le cruza la otra entrada, ${otra}`);
      });
    }
    // Uno solo abierto: los demás, callados
    for (let i = 0; i < 12; i++) s.nivel(i, i === 5 ? 10 : 0);
    s.anda(0.35); s.suena().forEach((x, i) => assert.equal(altura(x, fs, HZ[par(i)]) > 1e-6, i === 5, `el mando 5 mueve el ${i}`));
  });

  test(`topa a ±10,5 V, pasa la continua y va en fase, a ${fs}`, { skip }, async () => {
    const s = await synthi(fs, [onda(fs, 200, 1, 1), new Float32Array(fs).fill(-0.05)]);
    s.rutea(0, SI.map((_, i) => +!par(i))); s.rutea(1, SI.map((_, i) => par(i)));
    for (let i = 0; i < 12; i++) s.nivel(i, 10);
    s.anda(0.6); const t = s.suena();
    for (let i = 0; i < 12; i++) {
      const fin = t[i].subarray(-fs / 10), mas = Math.max(...fin), menos = Math.min(...fin);
      if (par(i)) assert.ok(Math.abs(mas + 0.05 * ENTRA * PLACA / UNIDAD) < 1e-3 && Math.abs(mas - menos) < 1e-3, `continua: de ${menos} a ${mas}`);
      else { assert.ok(Math.abs(mas - TOPE / UNIDAD) < 1e-6 && Math.abs(menos + TOPE / UNIDAD) < 1e-6, `tope: de ${menos} a ${mas}`); const de = t[i].length - fin.length; assert.ok(fin.reduce((a, y, j) => a + y * Math.sin(2 * Math.PI * 200 * (de + j) / fs), 0) > 0, 'del revés'); }
    }
  });

  test(`girando, durmiendo, quitando y poniendo la entrada, a ${fs}: no chasquea, y vuelve`, { skip }, async () => {
    const s = await synthi(fs, [new Float32Array(4 * fs).fill(0.1)]); s.rutea(0, SI); s.nivel(0, 5); s.nivel(8, 5); s.anda(0.3);
    let x = 7; for (let k = 0; k < 40; k++) { x = (x * 48271) % 2147483647; s.nivel(0, x % 11); s.nivel(8, (x >> 8) % 11); s.anda(0.02); }
    const pleno = 0.1 * ENTRA * PLACA / UNIDAD, paso = pleno / (0.015 * fs);
    for (const k of [0, 8]) { const o = s.suena()[k]; let peor = 0; for (let i = Math.round(0.3 * fs); i < o.length; i++) peor = Math.max(peor, Math.abs(o[i] - o[i - 1])); assert.ok(peor < 1.05 * paso && peor > 0, `salta ${peor}, y el mando más deprisa da ${paso}`); }
    s.nivel(0, 10); s.nivel(8, 10); s.anda(0.2);
    const ahora = (k) => s.suena()[k].at(-1), cerca = (k, que) => assert.ok(Math.abs(ahora(k) / pleno - 1) < 0.01, `${que}: ${ahora(k)}, y debe ${pleno}`);
    cerca(0, 'a tope'); cerca(8, 'a tope');
    s.app.inputAmplifiers.setDormant(true); s.app._treatmentReturnModules[0].setDormant(true); s.anda(0.1); assert.equal(ahora(0), 0); assert.equal(ahora(8), 0);
    s.app.inputAmplifiers.setDormant(false); s.app._treatmentReturnModules[0].setDormant(false); s.anda(0.1); cerca(0, 'despierta'); cerca(8, 'despierta');
    s.app._systemAudioSource.disconnect(); s.anda(0.1); assert.equal(ahora(0), 0);
    s.app._systemAudioSource.connect(s.app._systemAudioSplitter); s.anda(0.1); cerca(0, 'vuelta a poner');
    // Como al cambiar de tarjeta en Ajustes: una entrada nueva, y la de antes, fuera
    s.app._systemAudioSource.disconnect(); s.app._systemAudioConnected = false; await web.ensureSystemAudioInput(s.app); s.rutea(0, SI); s.anda(0.3); cerca(0, 'con otra'); cerca(8, 'con otra');
  });

  test(`realimentada desde su salida, y con la entrada rota, a ${fs}: ni se dispara ni se queda muda`, { skip }, async () => {
    const mala = onda(fs, 300, 1, 2); for (let i = 0; i < fs / 2; i += 7) mala[i] = [NaN, Infinity, -1e38][i % 3];
    const s = await synthi(fs, [mala]); s.rutea(0, SI); for (let i = 0; i < 12; i++) s.nivel(i, 10);
    for (let i = 0; i < 12; i++) { const g = s.ctx.createGain(); g.gain.value = i % 2 ? 1 : -1; s.nodos[i].connect(g); g.connect(i < 8 ? s.app.inputAmplifiers.getInputNode((i + 1) % 8) : s.app._treatmentReturnModules[i - 8].getInputNode()); }
    s.anda(1.5);
    for (const x of s.suena()) { assert.ok(x.every(y => Math.abs(y) <= TOPE / UNIDAD + 1e-6), 'pasa del tope, o no es un número'); assert.ok(x.subarray(-fs / 10).some(y => Math.abs(y) > 0.1), 'muda'); }
    s.nodos.forEach(n => n.disconnect()); s.nodos.forEach((n, i) => n.connect(s.junta, 0, i)); s.anda(0.3);
    assert.ok(altura(s.suena()[3], fs, 300) > 2, 'sin el lazo no vuelve a lo suyo');
  });
}

test('un micrófono de un solo canal, y una tarjeta con otros que los dichos', { skip }, async () => {
  const s = await synthi(48000, [new Float32Array(48000).fill(0.1)], { deFuera: 2 }); s.rutea(0, SI.map((_, i) => +!par(i))); s.rutea(1, SI.map((_, i) => par(i)));
  for (let i = 0; i < 12; i++) s.nivel(i, 10);
  s.anda(0.4); s.suena().forEach((x, i) => assert.equal(Math.abs(x.at(-1)) > 0.1, !par(i)));
  assert.ok(s.lineas.some(l => /^n \d+ MediaStreamAudioSourceNode canales=2$/.test(l)));
});
test('sin nada enchufado, calla y lo dice', { skip }, async () => {
  const s = await synthi(48000, [], { deFuera: 1 }); s.rutea(0, SI); s.nivel(0, 10); s.anda(0.2); assert.ok(s.suena()[0].every(x => x === 0)); assert.match(s.dicho(), /calla MediaStreamAudioSourceNode/);
});
