/**
 * RecordingEngine de verdad, con el contexto y el worklet de mentira: que lo que se graba
 * llegue entero al fichero pase lo que pase al parar.
 */
import { describe, it, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import '../mocks/localStorage.mock.js';
import { createMockAudioContext } from '../mocks/audioContext.mock.js';
import { RecordingEngine } from '../../src/assets/js/core/recordingEngine.js';

let nodos;
const NodoDeSerie = globalThis.AudioWorkletNode;
beforeEach(() => {
  localStorage.clear(); nodos = [];
  globalThis.AudioWorkletNode = class {
    constructor(ctx, nombre, op) {
      this.canales = op.channelCount; this.recibidos = []; nodos.push(this);
      this.port = { onmessage: null, postMessage: m => this.recibidos.push(m.command) };
    }
    connect() {} disconnect() {} addEventListener() {}
    bloque(...valores) { this.port.onmessage?.({ data: { type: 'samples', channels: valores.map(v => new Float32Array(128).fill(v)) } }); }
    confirmar() { this.port.onmessage?.({ data: { type: 'stopped' } }); }
  };
});
afterEach(() => { globalThis.AudioWorkletNode = NodoDeSerie; });

function preparar({ pistas = 2, addModule = async () => {} } = {}) {
  localStorage.setItem('synthigme-recording-format', 'wav');
  localStorage.setItem('synthigme-recording-tracks', String(pistas));
  const ctx = createMockAudioContext(); ctx.state = 'running'; ctx.audioWorklet = { addModule };
  const nodo = () => ({ destinos: [], connect(d) { this.destinos.push(d); } });
  const engine = { audioCtx: ctx, outputChannels: 8, stereoBuses: {},
    outputBuses: Array.from({ length: 8 }, () => ({ postVcaNode: nodo(), outputNode: nodo() })) };
  const r = new RecordingEngine(engine);
  const avisos = []; let blob = null;
  r.onRecordingStop = f => avisos.push(f);
  r._downloadBlob = b => { blob = b; };
  return { r, engine, ctx, avisos, fichero: async () => {
    await new Promise(s => setTimeout(s, 120));
    return blob && Buffer.from(await blob.arrayBuffer());
  } };
}

describe('grabación WAV', () => {
  it('cabecera, canales entrelazados y redondeo', async () => {
    const { r, fichero } = preparar();
    await r.startRecording();
    nodos[0].bloque(0.5, -0.5); nodos[0].bloque(2, -2);
    const parada = r.stopRecording(); nodos[0].confirmar(); await parada;
    const b = await fichero();
    assert.equal(b.length, 44 + 256 * 2 * 2);
    assert.equal(b.toString('latin1', 0, 4) + b.toString('latin1', 8, 12), 'RIFFWAVE');
    assert.equal(b.readUInt32LE(4), b.length - 8);
    assert.equal(b.readUInt32LE(40), b.length - 44);
    assert.equal(b.readUInt16LE(22), 2);
    assert.deepEqual([b.readInt16LE(44), b.readInt16LE(46)], [16384, -16384]);
    assert.deepEqual([b.readInt16LE(44 + 512), b.readInt16LE(46 + 512)], [32767, -32768], 'recorta, no da la vuelta');
  });

  it('si el navegador no sabe comprimir, se graba en WAV en vez de fallar', async () => {
    const { MediaRecorder: deSerie } = globalThis;
    for (const suyo of [undefined, class { static isTypeSupported = () => false; }]) {
      globalThis.MediaRecorder = suyo;
      try {
        nodos = [];
        const { r, avisos, fichero } = preparar();
        r.format = 'webm-opus';
        assert.equal(r.format, 'webm-opus');
        await r.startRecording();
        assert.equal(r.isRecording, true);
        nodos[0].bloque(0.5, -0.5);
        const parada = r.stopRecording(); nodos[0].confirmar(); await parada;
        assert.equal((await fichero()).toString('latin1', 0, 4), 'RIFF');
        assert.match(avisos[0], /\.wav$/);
      } finally { globalThis.MediaRecorder = deSerie; }
    }
  });

  it('las muestras que venían de camino al parar no se pierden', async () => {
    const { r, fichero } = preparar();
    await r.startRecording();
    nodos[0].bloque(0.1, 0.1);
    const parada = r.stopRecording();
    nodos[0].bloque(0.2, 0.2); // ya estaba en la cola
    nodos[0].confirmar(); await parada;
    assert.equal((await fichero()).length, 44 + 256 * 4);
  });

  it('si el worklet no contesta (contexto parado por el sistema), se guarda igual', async () => {
    const espera = RecordingEngine.ESPERA_PARADA; RecordingEngine.ESPERA_PARADA = 10;
    try {
      const { r, avisos, fichero } = preparar();
      await r.startRecording(); nodos[0].bloque(0.1, 0.1);
      await r.stopRecording();
      assert.equal(avisos.length, 1); assert.match(avisos[0], /\.wav$/);
      assert.equal((await fichero()).length, 44 + 128 * 4);
    } finally { RecordingEngine.ESPERA_PARADA = espera; }
  });

  it('cambiar las pistas a media grabación no toca el fichero que se está haciendo', async () => {
    const { r, fichero } = preparar();
    await r.startRecording(); nodos[0].bloque(0.1, 0.2);
    r.trackCount = 4;
    const parada = r.stopRecording(); nodos[0].confirmar(); await parada;
    const b = await fichero();
    assert.equal(b.readUInt16LE(22), 2); assert.equal(b.length, 44 + 128 * 4);
  });

  it('dos toques seguidos no montan dos grabadoras', async () => {
    const { r } = preparar();
    await Promise.all([r.toggle(), r.toggle()]);
    assert.equal(nodos.length, 1);
    assert.equal(r.isRecording, true);
  });

  it('si falla la descarga del worklet, el siguiente intento la repite con otra dirección', async () => {
    const urls = [];
    const { r } = preparar({ addModule: async u => { urls.push(u); if (urls.length === 1) throw new Error('sin red'); } });
    await assert.rejects(r.startRecording());
    await r.startRecording();
    assert.equal(r.isRecording, true);
    assert.notEqual(urls[0], urls[1]);
  });

  it('las pistas individuales se toman de la salida del canal, como los altavoces', async () => {
    const { r, engine } = preparar();
    await r.startRecording();
    assert.ok(engine.outputBuses.every(b => b.outputNode.destinos.length === 2 && b.postVcaNode.destinos.length === 0));
  });

  it('al acabar suelta el procesador: no se queda uno por grabación', async () => {
    const { r } = preparar();
    await r.startRecording(); nodos[0].bloque(0, 0);
    const parada = r.stopRecording(); nodos[0].confirmar(); await parada;
    assert.deepEqual(nodos[0].recibidos, ['start', 'stop', 'dispose']);
  });

  it('al llegar al límite de 4 GB de un WAV, guarda en vez de estropearlo', async () => {
    const { r } = preparar();
    await r.startRecording();
    r._wav.bytes = r._wav.maximo;
    nodos[0].bloque(0, 0);
    assert.equal(r.isRecording, false);
    assert.ok(nodos[0].recibidos.includes('stop'));
    nodos[0].confirmar();
  });

  it('el nombre lleva la hora del aparato, no la de Greenwich', () => {
    const { r } = preparar();
    const d = new Date(2026, 11, 23, 0, 30, 5);
    assert.equal(r._nombreFichero('wav', d), 'synthigme-2026-12-23T00-30-05.wav');
  });
});

describe('grabación comprimida', () => {
  function conMediaRecorder(soportados) {
    const creados = [];
    globalThis.MediaRecorder = class {
      static isTypeSupported = m => soportados.includes(m);
      constructor(s, { mimeType }) { this.mimeType = mimeType; this.state = 'inactive'; creados.push(this); }
      start() { this.state = 'recording'; }
      stop() { this.state = 'inactive'; this.onstop(); }
    };
    const todo = preparar();
    localStorage.setItem('synthigme-recording-format', 'webm-opus');
    todo.r.format = 'webm-opus';
    todo.ctx.createMediaStreamDestination = () => ({ stream: {}, disconnect() {} });
    return { ...todo, creados };
  }
  afterEach(() => { delete globalThis.MediaRecorder; });

  it('en un Safari sin WebM graba en .m4a en vez de no grabar', async () => {
    const { r, avisos, creados } = conMediaRecorder(['audio/mp4']);
    await r.startRecording();
    creados[0].ondataavailable({ data: new Blob(['x']) });
    await r.stopRecording();
    assert.match(avisos[0], /\.m4a$/);
  });

  it('un error a medias guarda lo grabado y avisa una vez', async () => {
    const { r, avisos, creados } = conMediaRecorder(['audio/webm;codecs=opus']);
    await r.startRecording();
    creados[0].ondataavailable({ data: new Blob(['x']) });
    creados[0].onerror({ error: new Error('se acabó') });
    creados[0].stop();
    assert.equal(avisos.length, 1); assert.match(avisos[0], /\.webm$/);
    assert.equal(r.isRecording, false);
  });
});
