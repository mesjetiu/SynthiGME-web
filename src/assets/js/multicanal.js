/**
 * Multicanal sin programa nativo: dieciséis salidas y doce entradas, cada una con su toma.
 *
 * En Linux, la aplicación de escritorio pone las tarjetas virtuales del Synthi
 * (electron/multicanal.cjs) y aquí se usan como cualquier otra: Out 1-8 por la primera, y las
 * mezclas estéreo y los envíos por la segunda, en un segundo contexto que «cruce» mantiene clavado
 * con el del Synthi. Las entradas no pasan por la captura de Chromium: vienen de fuera y entran
 * por un worklet.
 *
 * @see /MULTICANAL-WEB.md
 */

import { createLogger } from './utils/logger.js';
import { attachProcessorErrorHandler, latenciaElegida } from './utils/audio.js';

const log = createLogger('Multicanal');

const PANORAMICAS = ['Pan 1-4 L', 'Pan 1-4 R', 'Pan 5-8 L', 'Pan 5-8 R'];
const numeradas = (nombre, n) => Array.from({ length: n }, (_, i) => `${nombre}${i + 1}`);

const NATIVO = { salidas: [...PANORAMICAS, ...numeradas('Out ', 8)], entradas: numeradas('input_amp_', 8) };
const PROPIO = {
  salidas: [...NATIVO.salidas, ...numeradas('Send ', 4)],
  entradas: [...NATIVO.entradas, ...numeradas('Return_', 4)]
};

// Los mismos nombres que en electron/multicanal.cjs
const CANALES = 'SynthiGME Out 1-8';
const MEZCLAS = 'SynthiGME Pan+Send';
/** Qué salida va a cada toma: Out 1-8 por la primera tarjeta, el resto por la segunda. */
const ORDEN = [4, 5, 6, 7, 8, 9, 10, 11, 0, 1, 2, 3, 12, 13, 14, 15];
const MEMORIA = 8 + 256 * 8 + 8 * 32768 * 4; // la de cruce.worklet.js

/** ¿Las tarjetas las pone la aplicación, sin programa nativo? */
export const sinNativo = () => !!window.multicanalAPI?.posible;

/** Los nombres de las tomas, según quién las ponga. */
export const tomas = () => sinNativo() ? PROPIO : NATIVO;

export const esTarjetaNuestra = (etiqueta) => [CANALES, MEZCLAS, 'SynthiGME Input', 'SynthiGME Return'].includes(etiqueta);

/** Los identificadores de unas tarjetas. Al arrancar tardan un momento en aparecer. */
async function buscarTarjetas(nombres) {
  for (let vez = 0; vez < 20; vez++) {
    const todas = (await navigator.mediaDevices.enumerateDevices()).filter(d => d.kind === 'audiooutput');
    const ids = nombres.map(nombre => todas.find(d => d.label === nombre)?.deviceId);
    if (ids.every(Boolean)) return ids;
    await new Promise(r => setTimeout(r, 150));
  }
  throw new Error(`no aparecen las tarjetas: ${nombres.join(', ')}`);
}

/** Los ocho canales de la tarjeta, cada uno a su toma. */
function abrirDestino({ destination }) {
  if (destination.maxChannelCount < 8) throw new Error(`la tarjeta solo da ${destination.maxChannelCount} canales`);
  destination.channelCount = 8;
  destination.channelInterpretation = 'discrete';
}

/** @returns {Promise<{success: boolean, error?: string}>} */
export async function activarSalidas(app) {
  // Elegido en otra sesión y sin poner al abrir esta
  if (!window.multicanalAPI.activo) return { success: false, error: 'las tarjetas no están puestas' };
  const { engine } = app;
  const ctx = engine.audioCtx;
  let otro = null;
  try {
    const [canales, mezclas] = await buscarTarjetas([CANALES, MEZCLAS]);
    await ctx.setSinkId(canales);
    otro = new AudioContext({ sinkId: mezclas, latencyHint: latenciaElegida(), sampleRate: ctx.sampleRate });
    await otro.resume();
    for (const c of [ctx, otro]) {
      abrirDestino(c);
      await c.audioWorklet.addModule('./assets/js/worklets/cruce.worklet.js');
    }
    const processorOptions = { memoria: new SharedArrayBuffer(MEMORIA), orden: ORDEN };
    const sale = new AudioWorkletNode(ctx, 'cruce-sale', {
      outputChannelCount: [8], channelCount: 16, channelCountMode: 'explicit', channelInterpretation: 'discrete', processorOptions
    });
    const entra = new AudioWorkletNode(otro, 'cruce-entra', { numberOfInputs: 0, outputChannelCount: [8], processorOptions });
    attachProcessorErrorHandler(sale, 'cruce-sale');
    attachProcessorErrorHandler(entra, 'cruce-entra');

    engine.forcePhysicalChannels(16, PROPIO.salidas, true);
    engine.merger.connect(sale);
    sale.connect(ctx.destination);
    entra.connect(otro.destination);
    app._multicanal = { otro, sale, entra, entradas: [] };
    app._multichannelActive = true;
    log.info('16 salidas en marcha');
    return { success: true };
  } catch (e) {
    log.error('No se han podido abrir las salidas:', e);
    await otro?.close().catch(() => {});
    engine.forcePhysicalChannels(2, ['L', 'R'], false);
    // Que la próxima vez no se intente así
    window.multicanalAPI.fallo(e.message);
    window.multicanalAPI.posible = false;
    return { success: false, error: e.message };
  }
}

/** Suelta la segunda tarjeta. La primera la cambia quien ponga el dispositivo elegido. */
export async function pararSalidas(app) {
  const { otro, sale, entra } = app._multicanal;
  app._multicanal = null;
  for (const nodo of [sale, entra]) nodo.port.postMessage('parar');
  sale.disconnect();
  await otro.close();
  window.multicanalAPI.dejar();
}

/**
 * Abre las doce entradas.
 * @returns {Promise<{splitter: ChannelSplitterNode, nodos: AudioWorkletNode[]}>} Una salida por toma
 */
export async function abrirEntradas(ctx) {
  await ctx.audioWorklet.addModule('./assets/js/worklets/entradasMulticanal.worklet.js');
  const grupos = await window.multicanalAPI.abrirEntradas();
  const juntas = ctx.createChannelMerger(12);
  let toma = 0;
  const nodos = grupos.map(({ canales, puerto }) => {
    const nodo = new AudioWorkletNode(ctx, 'entradas-multicanal', {
      numberOfInputs: 0, outputChannelCount: [canales],
      processorOptions: { canales, tiron: Math.ceil(ctx.baseLatency * ctx.sampleRate) }
    });
    attachProcessorErrorHandler(nodo, 'entradas-multicanal');
    nodo.port.postMessage({ puerto }, [puerto]);
    const sueltas = ctx.createChannelSplitter(canales);
    nodo.connect(sueltas);
    for (let c = 0; c < canales; c++) sueltas.connect(juntas, c, toma++);
    return nodo;
  });
  const splitter = ctx.createChannelSplitter(12);
  juntas.connect(splitter);
  return { splitter, nodos };
}

export function pararEntradas(app) {
  window.multicanalAPI.cerrarEntradas();
  for (const nodo of app._multicanal.entradas) {
    nodo.port.postMessage('parar');
    nodo.disconnect();
  }
}
