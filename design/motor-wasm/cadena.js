// La cadena, y cómo se monta de las tres maneras (en la página). Es `ritmo` sin el secuenciador ni las tres envolventes, que no están en C++: en su sitio,
// dos osciladores más, uno de ellos lento, que mueve la altura y los dos cortes. Lo que gastan los módulos queda parecido: 205 µs por bloque, y en `ritmo` 210 a 220.
import { filterConfig, noiseConfig, outputChannelConfig } from '/src/assets/js/configs/index.js';
import { opcionesDelWorklet } from '/src/assets/js/utils/filtroD100.js';

const ORDEN = ['frequency', 'minFrequency', 'maxFrequency', 'detune', 'pulseWidth', 'symmetry', 'gain', 'sineLevel', 'sawLevel', 'triLevel', 'pulseLevel'];
const osc = (id, p) => ({ id, que: 'oscilador', worklet: 'synth-oscillator', entradas: 1, salidas: 2, orden: ORDEN, opciones: { mode: 'multi', frequency: p.frequency },
  params: { minFrequency: 0.01, maxFrequency: 20000, detune: 0, pulseWidth: 0.5, symmetry: 0.5, gain: 1, sineLevel: 1, sawLevel: 1, triLevel: 1, pulseLevel: 1, ...p } });
const ruido = (id, params) => { const c = noiseConfig.circuito, { colour: f, salida: s, acoplos: a, agc: g } = c;
  return { id, que: 'ruido', worklet: 'noise-generator', entradas: 0, salidas: 1, opciones: { circuito: c }, params,
    numeros: [f.resistencia, f.condensador, f.mando, s.tope, s.ganancia, a.c3, a.c4, a.c7, g.carga, g.descarga, g.arranque, g.nivel, params.colour, params.level].map((v, i) => (i > 11 ? Math.fround(v) : v)) }; };
const filtro = (id, banco, params) => { const o = opcionesDelWorklet(banco), c = o.circuito, f = c.frecuencia, r = c.resonancia;
  return { id, que: 'filtro', worklet: 'synthi-filter', entradas: 1, salidas: 1, opciones: o, params,
    numeros: [c.tope.alto, c.tope.bajo, f.voltiosPorOctava, f.poloUnidad, f.gananciaEnCero, f.gananciaMaxima, f.codo, r.mando, r.divisor, r.pendiente, r.codo, r.resistencia,
      c.chip.celda, c.chip.etapa, c.chip.ruido, c.salida.tauChip, c.salida.tauNivel, c.salida.ganancia, o.mode === 'highpass' ? 1 : 0, o.resistenciaDeResponse, o.entradaDeEtapa, o.oscila, o.realimentacionCritica, o.reposo].map(Number) }; };
const canal = (id, pan) => { const c = outputChannelConfig.circuito, params = { fader: -3, filtro: 0, abierto: 1, pan };
  return { id, que: 'canal', worklet: 'output-channel', entradas: 2, salidas: 4, opciones: c, params,
    numeros: [c.vca.ganancia, c.vca.dbPorVoltio, c.topes.ic5, c.topes.ic6, c.filtro.resistencia, c.filtro.condensador, c.filtro.mando, c.salida.c10, c.salida.c14, c.salida.carga,
      c.pan.rama, c.pan.mando, c.pan.realimentacion, params.fader, params.filtro, Math.fround(pan)] }; };

/** Ganancias seguidas en cada cable: con seis salen 103 nodos, y `ritmo` tiene 114. */
const SEGUIDAS = 6;
const cable = (de, sale, a, entra, por) => ({ de, sale, a, entra, n: SEGUIDAS, g: Math.fround(por ** (1 / SEGUIDAS)) });
export const CADENA = {
  modulos: [osc('lento', { frequency: 2, sawLevel: 0, triLevel: 0, pulseLevel: 0 }), osc('grave', { frequency: 52 }), osc('agudo', { frequency: 220 }),
    ruido('ruido1', { colour: 0, level: 0.7 }), ruido('ruido2', { colour: 0.6, level: 0.7 }),
    filtro('bajo', filterConfig.lowPass, { cutoffControl: 0.5, response: 3, level: 0.7 }), filtro('alto', filterConfig.highPass, { cutoffControl: 1.5, response: 2, level: 0.8 }),
    canal('uno', 0), canal('dos', -0.2), canal('tres', 0.4)],
  cables: [cable('lento', 0, 'grave', 'detune', 600), cable('lento', 0, 'bajo', 'cutoffControl', 0.5), cable('lento', 0, 'alto', 'cutoffControl', 0.4),
    cable('ruido1', 0, 'bajo', 0, 0.9), cable('ruido2', 0, 'alto', 0, 0.9),
    cable('grave', 0, 'uno', 0, 0.5), cable('agudo', 1, 'uno', 0, 0.2), cable('bajo', 0, 'dos', 0, 0.8), cable('alto', 0, 'tres', 0, 0.8)],
  buses: [2, 3].map((sale) => ['uno', 'dos', 'tres'].map((de) => cable(de, sale, null, 0, 0.3)))
};
export const sembrada = () => ({ ...CADENA, modulos: CADENA.modulos.map((m, i) => ({ ...m, semilla: i + 1 })) });

const texto = fetch('/design/motor-wasm/cadena.wasm').then((r) => r.arrayBuffer());
export const octetos = await texto, modulo = await WebAssembly.compile(octetos);
export const WORKLETS = ['synthOscillator', 'noiseGenerator', 'synthiFilter', 'outputChannel'].map((n) => `/src/assets/js/worklets/${n}.worklet.js`);

/** Lo que cada manera necesita cargado. `iguales`: con los dados sembrados. */
export async function cargar(ctx, modo, iguales) {
  if (modo === 'A' && iguales) await ctx.audioWorklet.addModule('/dados.js');
  for (const f of modo === 'A' ? WORKLETS : modo === 'vacio' ? [] : [modo === 'C' ? '/junto.js' : '/design/motor-wasm/cadena.worklet.js']) await ctx.audioWorklet.addModule(f);
}
/** Monta la cadena y la enchufa a la salida. Devuelve los nodos, para que nadie los recoja. */
export function montar(ctx, modo, cadena = CADENA) {
  if (modo === 'vacio') return [];
  if (modo !== 'A') {
    const crear = (m) => new AudioWorkletNode(ctx, modo === 'C' ? 'cadena-js' : 'cadena-wasm', { numberOfInputs: 0, outputChannelCount: [2], processorOptions: { cadena, dados: cadena.modulos[0].semilla && octetos, ...(modo !== 'C' && { modulo: m }) } });
    let n;
    try { n = crear(modo === 'O' ? octetos : modulo); } catch (e) { console.warn(`el módulo no se puede pasar hecho: ${e.message}`); n = crear(octetos); }
    n.onprocessorerror = (e) => { window.fallo = `se ha parado ${modo}: ${e.message}`; };
    n.connect(ctx.destination);
    return [n];
  }
  const nodos = {}, todos = [];
  const pasar = (c, a, entra) => {
    let de = nodos[c.de], sale = c.sale;
    for (let i = 0; i < c.n; i++) { const g = new GainNode(ctx, { gain: c.g }); todos.push(g); de.connect(g, sale); de = g; sale = 0; }
    if (a instanceof AudioParam) de.connect(a); else de.connect(a, 0, entra);
  };
  for (const m of cadena.modulos) {
    const n = nodos[m.id] = new AudioWorkletNode(ctx, m.worklet, { ...(m.que !== 'ruido' && { channelCount: 1, channelCountMode: 'explicit' }), numberOfInputs: m.entradas, numberOfOutputs: m.salidas,
      outputChannelCount: Array(m.salidas).fill(1), parameterData: m.params, processorOptions: { ...m.opciones, semilla: m.semilla, dados: m.semilla && octetos } });
    n.onprocessorerror = (e) => { window.fallo = `se ha parado ${m.id}: ${e.message}`; };
    for (const c of cadena.cables.filter((c) => c.a === m.id)) pasar(c, typeof c.entra === 'string' ? n.parameters.get(c.entra) : n, c.entra);
  }
  const junta = new ChannelMergerNode(ctx, { numberOfInputs: 2 });
  cadena.buses.forEach((b, k) => { for (const c of b) pasar(c, junta, k); });
  junta.connect(ctx.destination);
  return [...todos, ...Object.values(nodos), junta];
}
/** Lo que suena, sin tarjeta, y lo que tarda (ms). */
export async function sinConexion(modo, segundos, iguales) {
  const ctx = new OfflineAudioContext(2, segundos * 48000, 48000);
  await cargar(ctx, modo, iguales);
  window.guardados = montar(ctx, modo, iguales ? sembrada() : CADENA);
  const t = performance.now(), b = await ctx.startRendering(), tarda = performance.now() - t;
  if (window.fallo) throw new Error(window.fallo);
  return { tarda, canales: [b.getChannelData(0), b.getChannelData(1)] };
}
