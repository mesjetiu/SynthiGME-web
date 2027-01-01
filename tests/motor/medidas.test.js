// Las agujas y las luces con el motor en C++: lo que miden, y que la web lo entiende tal cual.
// Las agujas son los medidores de los ocho canales (plano D100-13 C1: C1 16 µ y D2 OA47 fijan la onda por abajo, y el aparato lee su media; en DC, ±2,5 V).
// Lo que tardan, 0,85 y 0,75 de lo de antes cada 0,1 s, es decisión nuestra: el plano no dice qué aparato es. Las luces de las clavijas no están en el
// Synthi: sus escalones, a −60, −36, −20 y −8 dB del tope, cada 0,1 s y bajando de uno en uno, son también decisión nuestra.
import { after, before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { JSDOM } from 'jsdom';
import '../mocks/localStorage.mock.js';
import { azar, compilar, enC, FRECUENCIAS, ruido, salta, seno } from './modulo.comparar.mjs';
import { ventana } from './ventana.mjs';

const dom = new JSDOM('<!DOCTYPE html><body></body>', { url: 'https://ejemplo.test/' });
for (const k of ['window', 'document', 'CustomEvent']) globalThis[k] = k === 'window' ? dom.window : dom.window[k];
const { outputChannelConfig } = await import('../../src/assets/js/configs/index.js');
const { Voltmeter } = await import('../../src/assets/js/ui/voltmeter.js');
const { Niveles } = await import('../../src/assets/js/regleta/niveles.js');
const { FrequencyMeterModule } = await import('../../src/assets/js/modules/frequencyMeter.js');

const N = 128, V = 4, CANAL = { nombre: 'output-channel', entradas: 2, salidas: [1, 1, 1, 1], mezcla: { canales: 1, explicita: true } };
const { vca, medidor } = outputChannelConfig.circuito, GANA = vca.ganancia;   // con el fader arriba; los voltios de aquí, a la salida, que es donde está el medidor
const cerca = (a, b, t, que = '') => assert.ok(Math.abs(a - b) <= t, `${que}: ${a}, y no ${b} ± ${t}`);

describe('las agujas, con el motor en C++', { skip: salta }, () => {
  let programa; before(() => { programa = compilar({ asan: !!process.env.ASAN }); });
  /** Una aguja ante una onda que entra en el segundo 0 y se suelta en `suelta`: lo que marca tras cada medida, de 0 a 1 (en DC, de −1 a 1), y las medidas */
  const aguja = (fs, modo, onda, { segundos = 4, suelta } = {}) => {
    const vm = new Voltmeter({}); vm.deserialize({ mode: modo });
    const gestos = [{ b: 0, valor: ['fader', 0] }, { b: 0, mensaje: { type: 'enableMeter' } }, { b: 0, enchufa: [0, 0] }, ...(suelta ? [{ b: Math.round(suelta * fs / N), suelta: [0, 0] }] : [])];
    const medidas = enC(programa, CANAL, { fs, bloques: Math.ceil(segundos * fs / N), opciones: outputChannelConfig.circuito, señales: [[onda.map(x => x / GANA)]], gestos }).avisos.filter(a => a.type === 'meter');
    return { medidas, marca: medidas.map(m => { vm.updateMeter(m); return { s: (m.b + 1) * N / fs, x: vm._smoothedValue }; }) };
  };
  const llega = (marca, cuando) => marca.find(m => cuando(m.x)).s;

  for (const fs of FRECUENCIAS) {
    it(`en SIG, a ${fs}: un seno de 2,7 V p-p llega al 10 (menos en los graves, que C1 se descarga), la mitad marca lo que le toca, y una continua, nada`, () => {
      for (const hz of [100, 1000, 5000]) {
        const { medidas, marca } = aguja(fs, 'signal', seno(fs, hz, 1.35 / V)), m = medidas.at(-1); cerca(10 * marca.at(-1).x, hz < 1000 ? 10 * (1.35 - medidor.diodo) / 1.1 / (1 + 1 / hz / 2 / medidor.c1 / medidor.carga) : 10, 0.35, `${hz} Hz`);
        cerca(V * m.peak, 1.35, 0.03, 'pico'); cerca(V * m.rms, 1.35 / Math.SQRT2, 0.02, 'eficaz'); cerca(m.dc, 0, hz < 1000 ? 0.01 : 0.003);
      }
      cerca(10 * aguja(fs, 'signal', seno(fs, 1000, 0.675 / V)).marca.at(-1).x, 10 * (0.675 - medidor.diodo) / 1.1, 0.4, 'la mitad, menos el diodo');
      cerca(10 * aguja(fs, 'signal', Float32Array.of(-1 / V), { segundos: 5 }).marca.at(-1).x, 0, 0.1, 'una continua: C1 no la deja pasar');
      assert.equal(aguja(fs, 'signal', seno(fs, 1000, 2)).marca.at(-1).x > 0.99, true, 'de más, al tope');
    });
    it(`en DC, a ${fs}: ±2,5 V de lado a lado, y de un seno, el centro`, () => {
      for (const v of [-2.5, -1, 0.5, 2, 2.5]) cerca(2.5 * aguja(fs, 'control', Float32Array.of(v / V)).marca.at(-1).x, v, 0.05, `${v} V`);
      cerca(aguja(fs, 'control', seno(fs, 440, 0.4)).marca.at(-1).x, 0, 0.005);
    });
    it(`lo que tarda, a ${fs}: en subir nueve décimos, 1,5 s en SIG y 0,9 en DC; en bajarlos, lo mismo; y llega a cero`, () => {
      for (const [modo, onda, tarda] of [['signal', seno(fs, 1000, 0.3), 1.5], ['control', Float32Array.of(0.5), 0.9]]) {
        const { marca } = aguja(fs, modo, onda, { segundos: 9, suelta: 4 }), fin = marca.findLast(m => m.s < 4).x;
        cerca(llega(marca, x => x >= 0.9 * fin), tarda, 0.11, `${modo}, subir`); cerca(llega(marca.filter(m => m.s > 4), x => x <= 0.1 * fin) - 4, tarda, 0.16, `${modo}, bajar`); cerca(marca.at(-1).x, 0, 0.005);
        for (let i = 1; i < marca.length; i++) cerca(marca[i].s - marca[i - 1].s, 0.1, N / fs + 1e-9, 'una medida cada 0,1 s');
      }
    });
  }
});

describe('la ventana y el motor, de punta a punta', { skip: salta }, () => {
  let v; before(() => { v = ventana(); }); after(() => v.cerrar());

  for (const fs of FRECUENCIAS) it(`el analizador, a ${fs}: la señal de verdad, muestra a muestra, de lo más reciente, con su tamaño y en mono`, async () => {
    const { ctx, anda, continua } = await v.abrir(fs), [fuente, a, b, c] = [ctx.createGain(), ctx.createAnalyser(), ctx.createAnalyser(), ctx.createAnalyser()];
    a.fftSize = 2048; b.fftSize = 32; fuente.connect(a); fuente.connect(b);
    const k = continua(fuente, 0), junta = ctx.createChannelMerger(2), otra = ctx.createGain(); k.connect(junta, 0, 0); continua(otra, 0.5); otra.connect(junta, 0, 1); junta.connect(c);
    k.offset.setTargetAtTime(1, 0.1, 0.1);   // una subida que se conoce: 1 − e^(−(t − 0,1)/0,1)
    const x = new Float32Array(2048).fill(9), y = new Float32Array(40).fill(9), z = new Float32Array(2048), lee = () => { a.getFloatTimeDomainData(x); b.getFloatTimeDomainData(y); c.getFloatTimeDomainData(z); };
    lee(); assert.ok(x.every(q => q === 0), 'sin nada todavía, silencio'); assert.equal(y[31], 0); assert.equal(y[32], 9, 'lo que sobra de la lista no se toca');
    for (let i = 1; i <= 4; i++) {
      const dichos = anda(0.1); lee(); const t = ctx.currentTime, suya = (q) => 0.1 * (1 - Math.log(1 - q));
      if (i < 2) continue;
      for (const [que, largo] of [[a, 2048], [b, 32], [c, 2048]]) assert.deepEqual(dichos.filter(d => d.id === que.id).map(d => Buffer.from(d.muestras.f32, 'base64').length / 4), [largo]);
      if (i > 2) cerca(suya(y[31]), suya(x[2047]), 1e-4, 'los dos, hasta la misma muestra');
      const fin = suya(x[2047]); assert.ok(fin <= t + 1e-3 && fin > t - 0.05, `a los ${t} s, lo de ${fin}`);
      for (const q of [0, 500, 1000, 1500]) cerca(suya(x[q]), fin - (2047 - q) / fs, 2e-4); cerca(suya(y[31]) - suya(y[0]), 31 / fs, 1e-4);
      cerca(z[2047], (x[2047] + 0.5) / 2, 2e-3, 'de estéreo, la media');
    }
  });
  it('sin mirarlo no manda nada, y la primera vez que se vuelve a mirar ya no da lo viejo más que una vez', async () => {
    const { ctx, anda, continua } = await v.abrir(48000), a = ctx.createAnalyser(), k = continua(a, 0.25), x = new Float32Array(2048), lee = () => { a.getFloatTimeDomainData(x); return x[2047]; };
    assert.equal(anda(1).length, 0); lee(); assert.equal(anda(0.1).length, 1); assert.equal(lee(), 0.25); anda(0.1); assert.equal(anda(1).length, 0);
    k.offset.value = 0.75; anda(1); lee(); anda(0.1); assert.equal(lee(), 0.75);
  });
  it('mirado más deprisa de lo que se llena, sigue dando lo último que se ha llenado', async () => {
    const { ctx, anda, continua } = await v.abrir(48000), a = ctx.createAnalyser(), k = continua(a, 0), x = new Float32Array(2048); k.offset.setTargetAtTime(1, 0, 0.3);
    for (let i = 0; i < 20; i++) { a.getFloatTimeDomainData(x); anda(0.02); if (i > 5) { const t = -0.3 * Math.log(1 - x[2047]); assert.ok(t > ctx.currentTime - 0.12 && t <= ctx.currentTime, `a los ${ctx.currentTime}, lo de ${t}`); } }
  });
  it('analizadores que nacen, se enchufan, se miran y se sueltan al azar: lo leído es siempre de la señal, sin pedir memoria en el sonido ni dejarla', async () => {
    for (let n = 1; n <= +(process.env.SEMILLAS ?? 2); n++) {
      const a = azar(n), fs = FRECUENCIAS[n % 2], { ctx, anda, continua } = await v.abrir(fs), fuentes = [0.25, -0.5, 1].map(x => { const g = ctx.createGain(); continua(g, x); return g; }), suyos = []; let leidas = 0;
      for (let i = 0; i < 40; i++) {
        for (let k = 0; k < 4; k++) {
          const q = suyos[a() * suyos.length | 0], f = fuentes[a() * 3 | 0];
          if (!q || a() < 0.15) { const nodo = ctx.createAnalyser(); nodo.fftSize = 32 << (a() * 11 | 0); suyos.push({ nodo, van: new Set() }); }
          else if (a() < 0.3) { if (q.van.delete(f)) f.disconnect(q.nodo); else { q.van.add(f); f.connect(q.nodo); } }
          else { const x = new Float32Array(1 << (5 + a() * 11 | 0)); q.nodo.getFloatTimeDomainData(x); assert.ok(x.every(y => Math.abs(y) <= 1.25 && Number.isInteger(4 * y))); leidas += x.some(y => y); }
        }
        anda(a() * 0.1);
      }
      assert.ok(leidas > 5, `${n}: ${leidas}`);
    }
  });
  it('lo que no puede ser, error', async () => {
    const { ctx } = await v.abrir(48000), a = ctx.createAnalyser(); for (const mal of [0, 31, 1000, 65536, NaN]) assert.throws(() => { a.fftSize = mal; }, /fftSize/);
  });

  it('las luces de las clavijas: cada una en su escalón, encendidas a las dos miradas y apagándose de una en una', async () => {
    const { ctx, anda, continua } = await v.abrir(48000), luces = {}, db = [-61, -59, -37, -35, -21, -19, -9, -7], fuentes = db.map(() => ctx.createGain());
    const app = { engine: { audioCtx: ctx, outputBuses: fuentes.map(outputNode => ({ outputNode })) } }, puestos = db.map((_, i) => ({ id: i, clase: 'out', indice: i }));
    const niveles = new Niveles({ app, conexiones: { escuchar() {} }, puestos: () => puestos, alCambiar: (e, luz) => { luces[e.id] = luz; } });
    clearInterval(niveles._reloj);   // el reloj, a mano: cada mirada, 0,1 s de sonido
    const mira = () => { anda(0.1); niveles.medir(); return db.map((_, i) => luces[i] ?? 0); };
    niveles.medir(); mira(); mira(); const k = db.map((d, i) => continua(fuentes[i], (i % 2 ? -1 : 1) * 10 ** (d / 20)));
    mira(); assert.deepEqual(mira(), [0, 1, 1, 2, 2, 3, 3, 4]);
    k.forEach(x => x.stop()); let l = mira(), antes = [0, 1, 1, 2, 2, 3, 3, 4];
    for (let i = 0; i < 6; i++) { l.forEach((x, j) => assert.ok(x === antes[j] || x === Math.max(0, antes[j] - 1))); antes = l; l = mira(); }
    assert.deepEqual(l, [0, 0, 0, 0, 0, 0, 0, 0]);
    puestos.length = 0; niveles.medir(); anda(0.1); assert.equal(anda(1).length, 0, 'sin clavijas, nada');
  });

  for (const fs of FRECUENCIAS) it(`el frecuencímetro de la web, a ${fs}: lee, cambia de función, duerme y despierta`, async () => {
    const { ctx, anda, continua } = await v.abrir(fs); await ctx.audioWorklet.addModule('./assets/js/worklets/frequencyMeter.worklet.js');
    const vistas = [], m = new FrequencyMeterModule({ audioCtx: ctx }, 'frequency-meter'); m.onReading = (r) => vistas.push(r); m.start();
    const k = continua(m.inputGain, 0); anda(0.2); assert.deepEqual(vistas.at(-1), { count: 0, overflow: false });
    m.setFunction(4); for (let i = 0; i < 5; i++) { k.offset.value = 0.5; anda(0.05); k.offset.value = 0; anda(0.05); } assert.deepEqual(vistas.at(-1), { count: 5, overflow: false });
    m.setFunction(5); m.setRange(3); anda(10.1); assert.deepEqual(vistas.at(-1), { count: 0, overflow: true });
    m.setRange(2); m.setDormant(true); assert.equal(anda(1.5).length, 0); m.setDormant(false); anda(1.1); assert.deepEqual(vistas.at(-1), { count: 1e7, overflow: false }); m.setDormant(true); m.stop();
  });
});
