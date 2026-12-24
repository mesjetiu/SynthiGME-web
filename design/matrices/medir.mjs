// Mide en Chromium, con la aplicación entera, lo que hacen las matrices y los techos:
//   node design/matrices/medir.mjs <carpeta compilada, p. ej. docs> [otra para comparar…]
import { abrir } from '../caza-bugs-2026-12/banco.mjs';

const CONTAR = () => {
  const n = window.__nodos = {};
  for (const m of ['createGain', 'createBiquadFilter', 'createWaveShaper']) {
    const real = BaseAudioContext.prototype[m];
    BaseAudioContext.prototype[m] = function () {
      const nodo = real.call(this); const k = m.slice(6); n[k] = (n[k] || 0) + 1; return nodo;
    };
  }
};

/** Pone el patch y mide `bus` durante un segundo. oscs: [n, frecuencia 0-10, nivel 0-10]; pines: [de, a, color] */
const medir = (p, { oscs = [], pines, nivel = 10, bus = 1, espera = 1500, ajuste }) => p.evaluate(async ({ oscs, pines, nivel, bus, espera, ajuste }) => {
  const app = window._synthApp; const e = app._serializeCurrentState();
  const { sourceMap, destMap } = app._panel3Routing;
  const busca = (m, f) => { for (const [i, v] of m) if (Object.entries(f).every(([k, x]) => v[k] === x)) return i; };
  for (const [n, frec, niv] of oscs) e.modules.oscillators[`panel3-osc-${n}`].knobs = [0, 0.5, niv, 0.5, 0, 0, frec];
  for (const [n] of oscs) e.modules.oscillators[`panel3-osc-${n}`].rangeState = 'hi';
  for (const c of e.modules.outputFaders.channels) Object.assign(c, { level: nivel, power: true, pan: 0 });
  e.modules.matrixAudio.connections = pines.map(([de, a, color]) => [busca(sourceMap, de), busca(destMap, a), color]);
  await app._applyPatch(e);
  if (ajuste === 'banco') { const b = app.octaveFilterBank; for (let i = 0; i < 8; i++) b.setBandLevel?.(i, 10); }
  await new Promise(r => setTimeout(r, espera));
  const { engine } = app; const ctx = engine.audioCtx;
  const leer = async (nodo) => {
    const a = ctx.createAnalyser(); a.fftSize = 32768; a.smoothingTimeConstant = 0; nodo.connect(a);
    await new Promise(r => setTimeout(r, 900));
    const d = new Float32Array(a.fftSize); a.getFloatTimeDomainData(d);
    nodo.disconnect(a);
    let pico = 0, cuad = 0; for (const x of d) { pico = Math.max(pico, Math.abs(x)); cuad += x * x; }
    return { pico: +pico.toFixed(4), cresta: +(pico / Math.sqrt(cuad / d.length)).toFixed(3), sana: d.every(Number.isFinite) };
  };
  const b = engine.outputBuses[bus - 1];
  return { salida: await leer(b.outputNode ?? b.dcBlockerOut), reentrada: await leer(b.postVcaNode) };
}, { oscs, pines, nivel, bus, espera, ajuste });

const seno = (n) => ({ kind: 'panel3Osc', oscIndex: n - 1, channelId: 'sineSaw' });
const out = (bus) => ({ kind: 'outputBus', bus });

for (const carpeta of process.argv.slice(2)) {
  console.log('\n===', carpeta);
  const { p, consola, cerrar } = await abrir(carpeta, { antes: CONTAR });
  const antes = await p.evaluate(() => ({ ...window.__nodos }));
  console.log('nodos al arrancar', JSON.stringify(antes));

  for (const color of ['WHITE', 'CYAN', 'PURPLE']) {
    const r = await medir(p, { oscs: [[1, 8.6, 5]], pines: [[seno(1), out(1), color]] });
    console.log('un oscilador agudo por un pin', color, JSON.stringify(r));
  }
  for (const nivel of [10, 9, 8]) {
    const r = await medir(p, { oscs: [[1, 5, 10], [2, 5.2, 10], [3, 5.4, 10], [4, 5.6, 10]], pines: [1, 2, 3, 4].map(n => [seno(n), out(1), 'WHITE']), nivel });
    console.log('cuatro osciladores a tope, fader', nivel, JSON.stringify(r));
  }
  const previo = await p.evaluate(() => ({ ...window.__nodos }));
  const treinta = [1, 2, 3, 4, 5, 6].flatMap(n => [1, 2, 3, 4, 5].map(b => [seno(n), out(b), 'WHITE']));
  await medir(p, { pines: treinta });
  const luego = await p.evaluate(() => ({ ...window.__nodos }));
  console.log('nodos por 30 pines', JSON.stringify(Object.fromEntries(Object.keys(luego).map(k => [k, luego[k] - (previo[k] || 0)]))));

  const lazos = {
    'la propia salida': [[out(1), out(1), 'GREEN']],
    'banco de octavas': [[{ kind: 'octaveFilterBank' }, { kind: 'octaveFilterBankInput' }, 'GREEN'], [{ kind: 'octaveFilterBank' }, out(1), 'WHITE'], [seno(1), { kind: 'octaveFilterBankInput' }, 'WHITE']],
    'paso bajo': [[{ kind: 'filterLP', index: 0 }, { kind: 'filterLPInput', index: 0 }, 'GREEN'], [{ kind: 'filterLP', index: 0 }, out(1), 'WHITE'], [seno(1), { kind: 'filterLPInput', index: 0 }, 'WHITE']],
    'paso alto': [[{ kind: 'filterHP', index: 0 }, { kind: 'filterHPInput', index: 0 }, 'GREEN'], [{ kind: 'filterHP', index: 0 }, out(1), 'WHITE'], [seno(1), { kind: 'filterHPInput', index: 0 }, 'WHITE']]
  };
  for (const [nombre, pines] of Object.entries(lazos)) {
    const r = await medir(p, { oscs: [[1, 5, 5]], pines: [[seno(1), out(1), 'WHITE'], ...pines], nivel: 10, espera: 3000, ajuste: nombre.startsWith('banco') ? 'banco' : null });
    console.log('realimentado con un pin verde:', nombre, JSON.stringify(r));
  }
  console.log('consola', [...new Set(consola)].slice(0, 5));
  await cerrar();
}
