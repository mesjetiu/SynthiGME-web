/**
 * Un escalón de tensión por la matriz, y en cuánto manda del todo: para ver que a lo que llega por un pin no lo frena el
 * suavizado de los mandos, que es solo para la mano. Todo el Synthi, con sus módulos y sus worklets (motorDeAudio.js).
 *
 * Casi todo se mide con tres Synthis iguales: a uno la tensión le llega de golpe, otro la tiene puesta desde el principio y
 * otro no la tiene. El primero suena como el tercero y acaba sonando como el segundo: cuenta lo que tarda.
 */
import { synthiQueSuena, azarFijo, FS } from './motorDeAudio.js';

const MS = FS / 1000;
const nodo = (s, nombre, n = 0) => s.ctx.worklets.filter(w => w.nombre === nombre)[n];
const osc = (n, resto) => Object.fromEntries(Object.entries(resto).map(([k, v]) => [`osc/${n}/${k}`, v]));
/** Sierra de unos 500 Hz: tiene de todo. */
const ONDA = osc(1, { frequency: 7, sineLevel: 0, sawtoothLevel: 1 });
const ENVOLVENTE = { 'env/1/mode': 2, 'env/1/envelopeLevel': 5, 'env/1/delay': 0, 'env/1/attack': 0, 'env/1/decay': 0, 'env/1/sustain': 5, 'env/1/release': 0 };
const deEnvolvente = (mandos, extra = {}) => ({ mandos: { ...ENVOLVENTE, ...mandos }, pines: [], oir: (s) => nodo(s, 'envelope-shaper'), alDarlo: (s) => s.modulos('env', 1).setGate(true), ...extra });
/** Lo alta que va una sierra: su pendiente en cada milisegundo, que con el salto de cada vuelta no se confunde por ser la mediana. */
const pendiente = (x) => Float32Array.from({ length: x.length / MS | 0 }, (_, k) => {
  const p = Array.from({ length: MS - 1 }, (_, i) => Math.abs(x[k * MS + i + 1] - x[k * MS + i])).sort((a, b) => a - b);
  return p[p.length >> 1];
});

/**
 * Las tensiones que admite el Synthi, por el nombre que tienen en la matriz (`dest.kind`).
 *   pin: a dónde va · mandos, pines: lo demás · oir: qué se escucha · voltios · mira: qué se compara de lo que suena
 *   tecla: a dónde va, además, un escalón de 4 V a la vez y en los tres (el botón de la envolvente se salta su retardo)
 *   ms: lo más que puede tardar en estar al 95 %, y de qué componente es
 */
export const TENSIONES = {
  oscFreqCV: { pin: 'osc/2/frequency', mandos: osc(2, { frequency: 4, sineLevel: 0, sawtoothLevel: 1 }), pines: [['audio', 'osc/2/sineSaw', 'salida/1']], oir: (s) => s.app._panelAudios[3].nodes[1].multiOsc, voltios: 1, mira: pendiente, ms: 1 },
  filterLPCutoffCV: { pin: 'lp/1/frequency', mandos: { ...ONDA, 'lp/1/frequency': 6, 'lp/1/response': 0, 'lp/1/level': 10 }, pines: [['audio', 'osc/1/sineSaw', 'lp/1'], ['audio', 'lp/1', 'salida/1']], oir: (s) => s.app._panel1FilterModules.flp1.getOutputNode(), voltios: 2, ms: 2 },
  filterHPCutoffCV: { pin: 'hp/1/frequency', mandos: { ...ONDA, 'hp/1/frequency': 7, 'hp/1/response': 0, 'hp/1/level': 8 }, pines: [['audio', 'osc/1/sineSaw', 'hp/1'], ['audio', 'hp/1', 'salida/1']], oir: (s) => s.app._panel1FilterModules.fhp1.getOutputNode(), voltios: -2, ms: 2 },
  outputLevelCV: { pin: 'salida/1/level', mandos: { ...ONDA, 'salida/1/level': 8 }, pines: [['audio', 'osc/1/sineSaw', 'salida/1']], oir: (s) => s.engine.outputBuses[0].channelNode, voltios: 1, ms: 1 },
  reverbMixCV: { pin: 'reverb/mix', mandos: { ...ONDA, 'reverb/mix': 3, 'reverb/level': 8 }, pines: [['audio', 'osc/1/sineSaw', 'reverb'], ['audio', 'reverb', 'salida/1']], oir: (s) => s.app._panel1ReverbModule.getOutputNode(), voltios: 1, ms: 2 },
  echoMixCV: { pin: 'eco/mix', mandos: { ...ONDA, 'eco/mix': 5, 'eco/level': 8, 'eco/feedback': 0 }, pines: [['audio', 'osc/1/sineSaw', 'eco'], ['audio', 'eco', 'salida/1']], oir: (s) => s.app._panel1EchoModule.getOutputNode(), voltios: 2, ms: 2 },
  echoDelayCV: { pin: 'eco/delay', mandos: { ...ONDA, 'eco/mix': 10, 'eco/delay': 3, 'eco/level': 8, 'eco/feedback': 0 }, pines: [['audio', 'osc/1/sineSaw', 'eco'], ['audio', 'eco', 'salida/1']], oir: (s) => s.app._panel1EchoModule.getOutputNode(), voltios: -2, ms: 35 },
  slewLimiterControl: { pin: 'slew/1/rate', mandos: { 'slew/1/rate': 5 }, pines: [['control', 'slew/1', 'osc/3/frequency']], tecla: 'slew/1', oir: (s) => s.modulos('slew', 1).getOutputNode(), voltios: 2, ms: 1 },
  envelopeShaperDelayCV: { pin: 'env/1/delay', voltios: 2, ms: 1, ...deEnvolvente({}, { alDarlo: undefined, tecla: 'env/1/key' }) },
  envelopeShaperAttackCV: { pin: 'env/1/attack', voltios: 2, ms: 1, ...deEnvolvente({ 'env/1/attack': 4 }) },
  envelopeShaperDecayCV: { pin: 'env/1/decay', voltios: 2, ms: 1, ...deEnvolvente({ 'env/1/decay': 4 }) },
  envelopeShaperSustainCV: { pin: 'env/1/sustain', voltios: 1, ms: 1, ...deEnvolvente({}) },
  envelopeShaperReleaseCV: { pin: 'env/1/release', voltios: 2, ms: 1, ...deEnvolvente({ 'env/1/release': 4 }, { alEmpezar: (s) => s.modulos('env', 1).setGate(true), alDarlo: (s) => s.modulos('env', 1).setGate(false) }) },
  invertorBufferInput: { pin: 'invertor', origen: 'seguidor/1', mandos: { 'invertor/gain': 5 }, pines: [['control', 'invertor', 'osc/3/frequency']], oir: (s) => s.app._invertorBufferModule.getOutputNode(), voltios: 1, ms: 1 },
  slewLimiterInput: { pin: 'slew/1', origen: 'seguidor/1', mandos: { 'slew/1/rate': 0 }, pines: [['control', 'slew/1', 'osc/3/frequency']], oir: (s) => s.modulos('slew', 1).getOutputNode(), voltios: 1, ms: 15 },
  envelopeShaperKeyCV: { pin: 'env/1/key', voltios: 3, ms: 5, ...deEnvolvente({}, { alDarlo: undefined }) },
  oscPWM: { matriz: 'audio', origen: 'env/2', pin: 'osc/2/pulseWidth', mandos: osc(2, { frequency: 9.5, pulseLevel: 1, pulseWidth: 0.5 }), pines: [['audio', 'osc/2/triPulse', 'salida/1']], oir: (s) => [s.app._panelAudios[3].nodes[1].multiOsc, 1], voltios: 1, ms: 5 }
};

/** Dónde se mete el escalón: a la salida del módulo de cuya fila sale el pin. */
const FUENTES = { invertor: (s) => s.app._invertorBufferModule.getOutputNode(), 'seguidor/1': (s) => s.modulos('seguidor', 1).getOutputNode(), 'env/2': (s) => s.modulos('env', 2).getOutputNode?.('audio') };

/** Uno de los tres: `cuando`, el segundo en que le llega la tensión (null, nunca). */
async function uno(caso, cuando, segundos) {
  const s = await synthiQueSuena(), origen = caso.origen ?? 'invertor';
  await s.montar({ mandos: { 'invertor/gain': 5, ...caso.mandos }, pines: [...caso.pines, [caso.matriz ?? 'control', origen, caso.pin, 'GREY'], ...(caso.tecla ? [['control', 'seguidor/1', caso.tecla, 'GREY']] : [])] });
  const escalon = (quien, voltios, t) => {
    const fuente = s.ctx.createConstantSource();
    fuente.offset.value = 0;
    fuente.offset.setValueAtTime(voltios / 4, t);
    fuente.connect(FUENTES[quien](s));
    fuente.start();
  };
  if (cuando !== null) escalon(origen, caso.voltios, cuando);
  if (caso.tecla) escalon('seguidor/1', 4, 1);
  azarFijo(7);
  caso.alEmpezar?.(s);
  s.ctx.pasar(1);
  caso.alDarlo?.(s);
  return s.ctx.pasar(segundos, { x: caso.oir(s) }).x;
}

/** Lo más que se separan dos señales en cada milisegundo. */
const separacion = (a, b, n) => {
  return Array.from({ length: a.length / n | 0 }, (_, k) => { let m = 0; for (let i = k * n; i < (k + 1) * n; i++) m = Math.max(m, Math.abs(a[i] - b[i])); return m; });
};

/** ms que tarda esa tensión en mandar al 95 %. Falla si no hace nada, que entonces no se está midiendo. */
export async function tardaLaTension(caso, segundos = 0.5) {
  const mira = caso.mira ?? ((x) => x);
  const [ya, siempre, nunca] = [mira(await uno(caso, 1, segundos)), mira(await uno(caso, 0, segundos)), mira(await uno(caso, null, segundos))];
  const n = caso.mira ? 1 : MS;         // lo mirado ya viene por milisegundos
  const falta = separacion(ya, siempre, n), hace = Math.max(...separacion(siempre, nunca, n));
  if (process.env.VER) console.log(hace, falta.slice(0, 40).map(v => +(v / hace).toFixed(2)).join(' '));
  if (hace < 1e-4 || hace < 0.05 * Math.max(...siempre)) throw new Error(`${caso.pin}: la tensión no hace nada (${hace})`);
  let k = falta.length; while (k > 0 && falta[k - 1] < 0.05 * hace) k--;
  return k;
}
