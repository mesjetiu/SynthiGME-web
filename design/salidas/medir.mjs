// Mide los canales de salida en Chromium, con la aplicación entera:
//   node design/salidas/medir.mjs <carpeta compilada, p. ej. docs> [otra para comparar…]
import { abrir } from '../caza-bugs-2026-12/banco.mjs';

const CONTAR = () => {
  const n = window.__nodos = { worklets: 0 };
  for (const m of ['createGain', 'createWaveShaper', 'createAnalyser']) {
    const real = BaseAudioContext.prototype[m];
    BaseAudioContext.prototype[m] = function () { const k = m.slice(6); n[k] = (n[k] || 0) + 1; return real.call(this); };
  }
  const Real = window.AudioWorkletNode;
  window.AudioWorkletNode = class extends Real { constructor(c, nombre, o) { super(c, nombre, o); n.worklets++; n[nombre] = (n[nombre] || 0) + 1; } };
};

/** Pone un patch desde cero. oscs: [n, frecuencia del dial, nivel del seno]; pines: [matriz, de, a, color] */
const poner = (p, { oscs = [], pines = [], canales = {} }) => p.evaluate(async ({ oscs, pines, canales }) => {
  const app = window._synthApp; const e = app._serializeCurrentState();
  const busca = (m, f) => { for (const [i, v] of m) if (Object.entries(f).every(([k, x]) => v[k] === x)) return i; };
  for (const [n, frec, niv, rango = 'hi'] of oscs) {
    e.modules.oscillators[`panel3-osc-${n}`].knobs = [0, 0.5, niv, 0.5, 0, 0, frec];
    e.modules.oscillators[`panel3-osc-${n}`].rangeState = rango;
  }
  e.modules.outputFaders.channels.forEach((c, i) => Object.assign(c, { level: 0, power: true, pan: 0, filter: 0 }, canales[i + 1]));
  const de = { audio: app._panel3Routing, control: app._panel6Routing };
  for (const m of ['audio', 'control']) {
    e.modules[m === 'audio' ? 'matrixAudio' : 'matrixControl'].connections = pines.filter(x => x[0] === m)
      .map(([, a, b, color]) => { const f = busca(de[m].sourceMap, a), c = busca(de[m].destMap, b);
        if (f === undefined || c === undefined) throw new Error('no hay ' + JSON.stringify([m, a, b])); return [f, c, color]; });
  }
  await app._applyPatch(e);
  await new Promise(r => setTimeout(r, 2000));
}, { oscs, pines, canales });

/** Lo que pasa por un nodo: pico, y dB de la frecuencia más fuerte y de sus vecinas. */
const escuchar = (p, bus) => p.evaluate(async (bus) => {
  const { engine } = window._synthApp; const ctx = engine.audioCtx; const b = engine.outputBuses[bus - 1];
  const grupo = engine.stereoBuses[bus < 5 ? 'A' : 'B'];
  const leer = async (nodo) => {
    const a = ctx.createAnalyser(); a.fftSize = 32768; a.smoothingTimeConstant = 0; nodo.connect(a);
    await new Promise(r => setTimeout(r, 900));
    const d = new Float32Array(a.fftSize); a.getFloatTimeDomainData(d); nodo.disconnect(a);
    let pico = 0, media = 0; for (const x of d) { pico = Math.max(pico, Math.abs(x)); media += x / d.length; }
    return { pico: +pico.toFixed(4), media: +media.toFixed(4), sana: d.every(Number.isFinite) };
  };
  return { salida: await leer(b.outputNode ?? b.dcBlockerOut), vuelta: await leer(b.postVcaNode), izq: await leer(grupo.outputL), der: await leer(grupo.outputR) };
}, bus);

const seno = (n) => ({ kind: 'panel3Osc', oscIndex: n - 1, channelId: 'sineSaw' });
const out = (bus) => ({ kind: 'outputBus', bus });
const corto = (r) => Object.entries(r).map(([k, v]) => `${k} ${v.pico}${Math.abs(v.media) > 0.001 ? ` (cc ${v.media})` : ''}${v.sana ? '' : ' ¡NaN!'}`).join('  ');

for (const carpeta of process.argv.slice(2)) {
  console.log('\n===', carpeta);
  const { p, consola, cerrar } = await abrir(carpeta, { antes: CONTAR });
  console.log('nodos al arrancar', JSON.stringify(await p.evaluate(() => window.__nodos)));
  console.log('matrices', JSON.stringify(await p.evaluate(() => {
    const k = (m) => [...new Set([...m.values()].map(v => v.kind))].join(' ');
    const { _panel6Routing: c } = window._synthApp; return { fuentes: k(c.sourceMap), destinos: k(c.destMap) };
  })));

  const tono = { oscs: [[1, 5, 5]], pines: [['audio', seno(1), out(1), 'WHITE']] };
  for (const filter of [-5, 0, 5]) for (const frec of [2, 5, 9]) {
    await poner(p, { ...tono, oscs: [[1, frec, 5]], canales: { 1: { level: 10, filter } } });
    console.log(`filtro ${filter}, dial de frecuencia ${frec}:`, corto(await escuchar(p, 1)));
  }
  for (const pan of [-1, -0.5, 1]) {
    await poner(p, { ...tono, canales: { 1: { level: 10, pan } } });
    console.log(`panorama ${pan}:`, corto(await escuchar(p, 1)));
  }
  await poner(p, { ...tono, canales: { 1: { level: 10, power: false } } });
  console.log('apagado:', corto(await escuchar(p, 1)));
  await poner(p, { ...tono, canales: { 1: { level: 5 } } });
  console.log('fader en 5:', corto(await escuchar(p, 1)));
  for (const color of ['WHITE', 'GREEN']) {
    await poner(p, { ...tono, pines: [...tono.pines, ['audio', out(1), out(1), color]], canales: { 1: { level: 10 } } });
    console.log(`sobre sí mismo, pin ${color}:`, corto(await escuchar(p, 1)));
  }
  // Out 2 (un oscilador) por la columna de control del nivel de Out 1
  for (const [nombre, frec, rango] of [['lento', 5, 'lo'], ['de audio', 4, 'hi']]) for (const level of [0, 5]) {
    await poner(p, { oscs: [[1, 7, 5], [2, frec, 8, rango]], canales: { 1: { level }, 2: { level: 10 } },
      pines: [['audio', seno(1), out(1), 'WHITE'], ['audio', seno(2), out(2), 'WHITE'], ['control', { kind: 'outputBus', bus: 2 }, { kind: 'outputLevelCV', busIndex: 0 }, 'WHITE']] })
      .then(async () => console.log(`control ${nombre} al nivel, fader en ${level}:`, corto(await escuchar(p, 1))),
        (e) => console.log('control:', e.message.split('\n')[0]));
  }
  await poner(p, tono.pines && { ...tono, canales: { 1: { level: 10 } } });
  console.log('voltímetro 1:', JSON.stringify(await p.evaluate(() => {
    const el = document.querySelector('.voltmeter .voltmeter__needle'); return el?.getAttribute('transform');
  })));
  await poner(p, {});
  console.log('sin pines, dormidos:', await p.evaluate(() => window._synthApp.engine.outputBuses.map(b => +b._isDormant).join('')));
  await poner(p, { ...tono, canales: { 1: { level: 10 } } });
  console.log('y al volver:', corto(await escuchar(p, 1)));
  console.log('consola', [...new Set(consola)].slice(0, 5));
  await cerrar();
}
