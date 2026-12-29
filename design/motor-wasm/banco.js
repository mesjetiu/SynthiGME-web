// Lo común a Node y a los navegadores: cargar un worklet fuera del suyo, los casos, y dar un bloque.
export const FS = 48000;
export const cargar = (texto) => {
  const clases = {};
  new Function('AudioWorkletProcessor', 'registerProcessor', 'sampleRate', texto)(class { constructor() { this.port = { postMessage() {} }; } }, (n, c) => { clases[n] = c; }, FS);
  return clases;
};
const azar = (s) => () => { s = (s + 0x6D2B79F5) >>> 0; let t = Math.imul(s ^ (s >>> 15), s | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const seno = (hz, v) => (n) => v * Math.sin(2 * Math.PI * hz * n / FS);
const ruido = (v) => { const r = azar(5); return () => v * (2 * r() - 1); };
const F = (o) => ({ que: 'filtro', cutoffControl: 0, response: 5, level: 1, ...o });
const O = (o) => ({ que: 'oscilador', frequency: 440, minFrequency: 1, maxFrequency: 20000, detune: 0, pulseWidth: 0.5, symmetry: 0.5, gain: 1, sineLevel: 1, sawLevel: 1, triLevel: 1, pulseLevel: 1, ...o });
/** Un número es un valor quieto; una función, uno por muestra. `oscila`: ahí se comparan nivel y altura. */
export const CASOS = {
  'seno': F({ entra: seno(220, 0.5) }),
  'ruido': F({ entra: ruido(0.5) }),
  'barrido del corte': F({ entra: ruido(0.5), cutoffControl: seno(0.7, 1.2), response: 4 }),
  'corte a ritmo de audio': F({ entra: ruido(0.5), cutoffControl: seno(440, 1.2), response: 6 }),
  'resonancia alta': F({ entra: ruido(0.5), response: 7 }),
  'seno fuerte, con topes': F({ entra: seno(220, 4), cutoffControl: 1, response: 8 }),
  'silencio': F({ entra: () => 0 }),
  'paso alto, ruido': F({ alto: true, entra: ruido(0.5) }),
  'paso alto, barrido': F({ alto: true, entra: ruido(0.5), cutoffControl: seno(0.7, 1.2), response: 4 }),
  'oscila solo': F({ response: 10, oscila: true }),
  'paso alto, oscila solo': F({ alto: true, response: 10, oscila: true }),
  'cuatro ondas': O({}),
  'cuatro ondas, vibrato': O({ detune: seno(5, 200) }),
  'FM a ritmo de audio': O({ detune: seno(97, 2400), pulseWidth: seno(3, 0.8) }),
  'sincronizado': O({ frequency: 700, entra: (n) => ((n * 220 / FS) % 1 < 0.5 ? 1 : -1) }),
  'girando la altura': O({ frequency: (n) => 200 + 100 * Math.floor(n / 6000) }),
  'solo el seno': O({ sawLevel: 0, triLevel: 0, pulseLevel: 0 }),
};
const POR_BLOQUE = { response: 1, minFrequency: 1, maxFrequency: 1, frequency: 1, symmetry: 1, gain: 1, sineLevel: 1, sawLevel: 1, triLevel: 1, pulseLevel: 1, level: 1 };
/** Un segundo largo de entradas ya hechas, que se repite; así no se mide el prepararlas. */
export function preparar(caso, bloques = 400) {
  const { que, alto, oscila, entra, ...params } = caso;
  const lista = Array.from({ length: bloques }, (_, b) => {
    const llena = (f) => Float32Array.from({ length: 128 }, (_, i) => f(b * 128 + i));
    // El corte, la altura y el ancho llegan de la matriz: con sus 128 muestras aunque estén quietos
    const de = (k, f) => (POR_BLOQUE[k] ? new Float32Array([typeof f === 'function' ? f(b * 128) : f]) : llena(typeof f === 'function' ? f : () => f));
    return { inputs: [entra ? [llena(entra)] : []], parameters: Object.fromEntries(Object.entries(params).map(([k, f]) => [k, de(k, f)])) };
  });
  return lista;
}
export const crear = (clases, cual, caso, { opciones, wasm }) => {
  const filtro = caso.que === 'filtro';
  const processorOptions = { ...(filtro ? opciones[caso.alto ? 'alto' : 'bajo'] : { mode: 'multi' }), wasm };
  return new clases[cual === 'wasm' ? (filtro ? 'filtro-wasm' : 'oscilador-wasm') : (filtro ? 'synthi-filter' : 'synth-oscillator')]({ processorOptions });
};
export const salidas = (caso) => (caso.que === 'filtro' ? [[new Float32Array(128)]] : [[new Float32Array(128)], [new Float32Array(128)]]);
